/**
 * The local search snapshot: an immutable SQLite file per input key, in the
 * cache root.
 *
 *   <cache>/knowledge/search/snapshots/<key>.db   immutable once renamed into place
 *   <cache>/knowledge/search/CURRENT              { snapshot_key, built_at, inputs }
 *
 * Build: no build lock. Every input is read and hashed once, the whole snapshot is
 * built from those bytes into `.tmp-<key>-<pid>-<rand>.db`, checked, synced and
 * renamed to `<key>.db`. Two builders of one key produce equivalent files and the
 * last rename stays.
 *
 * Publish: CURRENT changes only under the pointer lock (the run lock's type, with
 * its dead-holder recovery), after the builder hashed the inputs AGAIN inside the
 * lock and found its key still current. A builder that paused can never move the
 * pointer back.
 *
 * Read: a verifying caller opens the snapshot of the key it computed; a hook
 * caller opens the one CURRENT names. Either way acquisition is a loop that starts
 * again when a file is missing, three attempts at most.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import type { DatabaseSync } from "node:sqlite";

import { withStableLock, type GuildStorage } from "../../state";
import { canonicalJson } from "../publish/source-basis";
import { openForBuild, openSnapshotReadOnly, type SqliteLoader } from "./store-sqlite";
import { CHUNKER_VERSION, knowledgeSources, sha256Hex, type KnowledgeSource, type SourceContext, type SourceRead } from "../sources/store-sources";

export const KNOWLEDGE_INDEX_SCHEMA = "guild.knowledge_snapshot.v1" as const;
export const KNOWLEDGE_CURRENT_SCHEMA = "guild.knowledge_current.v1" as const;
export const KNOWLEDGE_OUT_OF_DATE_SCHEMA = "guild.knowledge_out_of_date.v1" as const;
/** Attempts before acquisition fails with a named error. */
export const ACQUIRE_ATTEMPTS = 3;
/** Snapshots CURRENT does not name are reclaimed after this age. */
export const SNAPSHOT_RECLAIM_AGE_MS = 24 * 60 * 60 * 1000;

export class KnowledgeSnapshotUnavailableError extends Error {
  constructor(detail: string) {
    super(`knowledge snapshot unavailable after ${ACQUIRE_ATTEMPTS} attempts: ${detail}`);
    this.name = "KnowledgeSnapshotUnavailableError";
  }
}

export interface ManifestEntry {
  id: string;
  version: string;
  digest: string | null;
}

export interface SourceSet {
  reads: SourceRead[];
  manifest: ManifestEntry[];
  key: string;
}

export interface CurrentPointer {
  schema_version: typeof KNOWLEDGE_CURRENT_SCHEMA;
  snapshot_key: string;
  built_at: string;
  inputs: ManifestEntry[];
}

/** Test seams: each is called at its step; throwing (or exiting) simulates a crash there. */
export interface SnapshotFaults {
  afterSourcesRead?: () => void;
  afterTempCreated?: (tmp: string) => void;
  beforeRename?: (tmp: string) => void;
  afterRename?: (file: string) => void;
  beforePointerLock?: () => void;
  insidePointerLock?: () => void;
  afterPointerTemp?: () => void;
  /** Hook reader: after CURRENT was read, before the snapshot is opened. */
  afterReadCurrent?: (key: string) => void;
  /** Verifying reader: after the key was computed, before the snapshot is opened. */
  beforeOpen?: (key: string) => void;
}

export function searchDir(storage: GuildStorage): string {
  return storage.cache("knowledge", "search");
}

export function snapshotsDir(storage: GuildStorage): string {
  return path.join(searchDir(storage), "snapshots");
}

export function snapshotFile(storage: GuildStorage, key: string): string {
  return path.join(snapshotsDir(storage), `${key}.db`);
}

function currentFile(storage: GuildStorage): string {
  return path.join(searchDir(storage), "CURRENT");
}

function outOfDateFile(storage: GuildStorage): string {
  return path.join(searchDir(storage), "OUT_OF_DATE");
}

/** The snapshot key: a hash of the index schema, the chunker version, the root and the source manifest. */
export function snapshotKey(rootId: string, manifest: readonly ManifestEntry[]): string {
  return sha256Hex(canonicalJson({ index_schema: KNOWLEDGE_INDEX_SCHEMA, chunker_version: CHUNKER_VERSION, scopes: { root: rootId }, sources: manifest }));
}

/** Read every registered source once. The key is computed from exactly these bytes. */
export function readSources(ctx: SourceContext, sources: readonly KnowledgeSource[] = knowledgeSources()): SourceSet {
  const reads = sources.map((s) => s.read(ctx));
  const manifest = reads.map((r) => ({ id: r.id, version: r.version, digest: r.digest }));
  return { reads, manifest, key: snapshotKey(ctx.storage.rootId, manifest) };
}

function writeAtomic(file: string, body: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmp, body, { encoding: "utf8", flag: "wx" });
  fs.renameSync(tmp, file);
}

/** Resolve a `supersedes` reference to a wiki item id, the way wiki-supersede does. */
function supersedeTargets(reads: readonly SourceRead[]): Map<string, string> {
  const byRef = new Map<string, string>();
  const bySlug = new Map<string, string[]>();
  for (const r of reads) {
    for (const it of r.items) {
      if (!it.id.startsWith("wiki:")) continue;
      const rel = it.id.slice("wiki:".length);
      byRef.set(rel, it.id);
      byRef.set(`${rel}.md`, it.id);
      byRef.set(it.id, it.id);
      const slug = rel.split("/").pop()!;
      bySlug.set(slug, [...(bySlug.get(slug) ?? []), it.id]);
    }
  }
  for (const [slug, ids] of bySlug) if (ids.length === 1 && !byRef.has(slug)) byRef.set(slug, ids[0]!);
  return byRef;
}

function resolveSupersede(ref: string, byRef: Map<string, string>): string | undefined {
  let r = ref.replace(/\\/g, "/");
  if (r.startsWith("decision:")) r = `decisions/${r.slice("decision:".length)}`;
  r = r.replace(/^\.\//, "").replace(/^\.guild\/wiki\//, "").replace(/^wiki\//, "");
  return byRef.get(r) ?? byRef.get(r.replace(/\.md$/, "")) ?? byRef.get(r.split("/").pop()!.replace(/\.md$/, ""));
}

/**
 * Eligibility is recomputed in full on every build: supersede state is cross-page,
 * so a new page can supersede an unchanged one. Only active items supersede.
 */
export function computeEligibility(reads: readonly SourceRead[]): Map<string, { eligible: boolean; reason: string }> {
  const out = new Map<string, { eligible: boolean; reason: string }>();
  const byRef = supersedeTargets(reads);
  const superseded = new Set<string>();
  for (const r of reads) {
    for (const it of r.items) {
      if (it.status !== "active") continue;
      for (const ref of it.supersedes) {
        const target = resolveSupersede(ref, byRef);
        if (target && target !== it.id) superseded.add(target);
      }
    }
  }
  for (const r of reads) {
    for (const it of r.items) {
      if (it.status === "candidate") out.set(it.id, { eligible: false, reason: "candidate" });
      else if (it.status === "superseded" || superseded.has(it.id)) out.set(it.id, { eligible: false, reason: "superseded" });
      else out.set(it.id, { eligible: true, reason: "active" });
    }
  }
  return out;
}

const SCHEMA_SQL = `
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE items (id TEXT PRIMARY KEY, kind TEXT, scope TEXT, tier TEXT, status TEXT, channel TEXT, source_path TEXT, source_sha256 TEXT, title TEXT, frontmatter_text TEXT, supersedes TEXT, metadata TEXT);
CREATE TABLE chunks (chunk_sha256 TEXT PRIMARY KEY, item_id TEXT NOT NULL, source_path TEXT, source_sha256 TEXT, span_start INTEGER, span_end INTEGER, heading_path TEXT, text TEXT, chunker_version TEXT);
CREATE INDEX chunks_item ON chunks(item_id);
CREATE TABLE edges (src TEXT NOT NULL, dst TEXT NOT NULL, type TEXT, channel TEXT, tombstoned INTEGER NOT NULL);
CREATE INDEX edges_src ON edges(src);
CREATE INDEX edges_dst ON edges(dst);
CREATE TABLE eligibility (item_id TEXT PRIMARY KEY, eligible INTEGER NOT NULL, reason TEXT NOT NULL);
CREATE VIRTUAL TABLE chunks_fts USING fts5(text, title, chunk_sha256 UNINDEXED, tokenize = 'unicode61');
`;

/**
 * Build the snapshot for `set` and rename it into place. Returns its path. A
 * snapshot that already exists for the key is left as it is.
 */
export function buildSnapshot(storage: GuildStorage, set: SourceSet, opts: { faults?: SnapshotFaults; loader?: SqliteLoader; now?: () => string } = {}): string {
  const final = snapshotFile(storage, set.key);
  if (fs.existsSync(final)) return final;
  fs.mkdirSync(snapshotsDir(storage), { recursive: true });
  const tmp = path.join(snapshotsDir(storage), `.tmp-${set.key}-${process.pid}-${crypto.randomBytes(4).toString("hex")}.db`);
  const db = openForBuild(tmp, opts.loader);
  let closed = false;
  try {
    opts.faults?.afterTempCreated?.(tmp);
    db.exec("PRAGMA journal_mode = DELETE;");
    db.exec(SCHEMA_SQL);
    db.exec("BEGIN");
    const meta = db.prepare("INSERT INTO meta (k, v) VALUES (?, ?)");
    meta.run("snapshot_key", set.key);
    meta.run("index_schema", KNOWLEDGE_INDEX_SCHEMA);
    meta.run("chunker_version", CHUNKER_VERSION);
    meta.run("manifest", JSON.stringify(set.manifest));
    meta.run("built_at", (opts.now ?? (() => new Date().toISOString()))());
    for (const r of set.reads) if (r.meta) for (const [k, v] of Object.entries(r.meta)) meta.run(`${r.id}.${k}`, v ?? "");
    const insItem = db.prepare("INSERT OR REPLACE INTO items VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
    const insChunk = db.prepare("INSERT OR IGNORE INTO chunks VALUES (?,?,?,?,?,?,?,?,?)");
    const insFts = db.prepare("INSERT INTO chunks_fts (text, title, chunk_sha256) VALUES (?,?,?)");
    const insEdge = db.prepare("INSERT INTO edges VALUES (?,?,?,?,?)");
    const insElig = db.prepare("INSERT OR REPLACE INTO eligibility VALUES (?,?,?)");
    const titles = new Map<string, string>();
    for (const r of set.reads) {
      for (const it of r.items) {
        titles.set(it.id, it.title);
        insItem.run(it.id, it.kind, it.scope, it.tier, it.status, it.channel, it.source_path, it.source_sha256, it.title, it.frontmatter_text, JSON.stringify(it.supersedes), JSON.stringify(it.metadata));
      }
    }
    for (const r of set.reads) {
      for (const c of r.chunks) {
        const res = insChunk.run(c.chunk_sha256, c.item_id, c.source_path, c.source_sha256, c.span_start, c.span_end, c.heading_path, c.text, c.chunker_version);
        if (Number(res.changes) > 0) insFts.run(c.text, titles.get(c.item_id) ?? "", c.chunk_sha256);
      }
      for (const e of r.edges) insEdge.run(e.from, e.to, e.type, e.channel, e.tombstoned ? 1 : 0);
    }
    for (const [id, v] of computeEligibility(set.reads)) insElig.run(id, v.eligible ? 1 : 0, v.reason);
    db.exec("COMMIT");
    db.exec("INSERT INTO chunks_fts(chunks_fts) VALUES ('optimize')");
    const check = db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined;
    if (check?.integrity_check !== "ok") throw new Error(`snapshot integrity check failed: ${String(check?.integrity_check)}`);
    db.close();
    closed = true;
    const fd = fs.openSync(tmp, "r+");
    try {
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    opts.faults?.beforeRename?.(tmp);
    if (fs.existsSync(final)) {
      fs.rmSync(tmp, { force: true }); // an equivalent file is already in place
    } else {
      fs.renameSync(tmp, final);
    }
    opts.faults?.afterRename?.(final);
    return final;
  } catch (err) {
    if (!closed) {
      try {
        db.close();
      } catch {
        /* already failed */
      }
    }
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

export function readCurrent(storage: GuildStorage): CurrentPointer | null {
  try {
    const doc = JSON.parse(fs.readFileSync(currentFile(storage), "utf8")) as CurrentPointer;
    return doc?.schema_version === KNOWLEDGE_CURRENT_SCHEMA && typeof doc.snapshot_key === "string" ? doc : null;
  } catch {
    return null;
  }
}

/**
 * Point CURRENT at `key`, under the pointer lock, only if hashing the inputs
 * again inside the lock still gives `key`. Returns whether CURRENT moved.
 */
export function publishCurrent(storage: GuildStorage, set: SourceSet, rehash: () => string, opts: { faults?: SnapshotFaults; now?: () => string } = {}): boolean {
  opts.faults?.beforePointerLock?.();
  const lockDir = path.join(searchDir(storage), "pointer-lock");
  fs.mkdirSync(lockDir, { recursive: true });
  return withStableLock(lockDir, () => {
    opts.faults?.insidePointerLock?.();
    if (rehash() !== set.key) return false;
    if (!fs.existsSync(snapshotFile(storage, set.key))) return false;
    const pointer: CurrentPointer = { schema_version: KNOWLEDGE_CURRENT_SCHEMA, snapshot_key: set.key, built_at: (opts.now ?? (() => new Date().toISOString()))(), inputs: set.manifest };
    const file = currentFile(storage);
    const tmp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(pointer, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
    opts.faults?.afterPointerTemp?.();
    fs.renameSync(tmp, file);
    return true;
  }, { timeoutMs: 30_000 });
}

function leaseDir(file: string): string {
  return `${file}.readers`;
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Live reader leases on a snapshot; leases of dead processes are removed. */
function liveLeases(file: string): number {
  let names: string[];
  try {
    names = fs.readdirSync(leaseDir(file));
  } catch {
    return 0;
  }
  let live = 0;
  for (const n of names) {
    const pid = Number(n.split("-")[0]);
    if (Number.isInteger(pid) && pid > 0 && pidAlive(pid)) live++;
    else fs.rmSync(path.join(leaseDir(file), n), { force: true });
  }
  return live;
}

/**
 * Remove snapshots CURRENT does not name that are older than the reclaim age.
 *
 * TRAP: an open file is NOT always readable after unlink. Under Bun on macOS the
 * system SQLite fails every read of an unlinked file with a disk I/O error, so a
 * reader holds a lease and reclamation moves the file aside first, then looks
 * for leases, and puts the file back when it finds one. A reader verifies the
 * path after opening, so it either sees the move and starts again or is seen.
 * A file that cannot be removed (open on Windows) is left for the next pass.
 */
export function reclaimSnapshots(storage: GuildStorage, opts: { maxAgeMs?: number; now?: number; keep?: readonly string[] } = {}): string[] {
  const dir = snapshotsDir(storage);
  const current = readCurrent(storage)?.snapshot_key;
  const keep = new Set([...(opts.keep ?? []), ...(current ? [current] : [])]);
  const now = opts.now ?? Date.now();
  const maxAge = opts.maxAgeMs ?? SNAPSHOT_RECLAIM_AGE_MS;
  const removed: string[] = [];
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return removed;
  }
  for (const name of names) {
    const abs = path.join(dir, name);
    if (name.startsWith(".tmp-") || name.startsWith(".reclaim-")) {
      try {
        if (now - fs.statSync(abs).mtimeMs >= maxAge) {
          fs.unlinkSync(abs);
          removed.push(name);
        }
      } catch {
        /* next pass */
      }
      continue;
    }
    if (!name.endsWith(".db") || keep.has(name.slice(0, -3))) continue;
    try {
      if (now - fs.statSync(abs).mtimeMs < maxAge) continue;
      if (liveLeases(abs) > 0) continue;
      const aside = path.join(dir, `.reclaim-${name}-${process.pid}-${crypto.randomBytes(4).toString("hex")}`);
      fs.renameSync(abs, aside);
      if (liveLeases(abs) > 0) {
        if (!fs.existsSync(abs)) fs.renameSync(aside, abs);
        continue;
      }
      fs.unlinkSync(aside);
      fs.rmSync(leaseDir(abs), { recursive: true, force: true });
      removed.push(name);
    } catch {
      /* in use or already gone: next pass */
    }
  }
  return removed;
}

/** Mark the snapshot out of date (after-edit refresh). Hook readers report pending. */
export function markSnapshotOutOfDate(storage: GuildStorage, paths: readonly string[], now: () => string = () => new Date().toISOString()): string {
  const file = outOfDateFile(storage);
  writeAtomic(file, JSON.stringify({ schema_version: KNOWLEDGE_OUT_OF_DATE_SCHEMA, at: now(), paths: [...paths].slice(0, 200) }) + "\n");
  return file;
}

export function readOutOfDate(storage: GuildStorage): { at: string; paths: string[] } | null {
  try {
    const doc = JSON.parse(fs.readFileSync(outOfDateFile(storage), "utf8")) as { schema_version?: string; at?: string; paths?: string[] };
    return doc.schema_version === KNOWLEDGE_OUT_OF_DATE_SCHEMA && typeof doc.at === "string" ? { at: doc.at, paths: doc.paths ?? [] } : null;
  } catch {
    return null;
  }
}

export interface OpenSnapshot {
  db: DatabaseSync;
  key: string;
  file: string;
  built_at: string;
  meta: Record<string, string>;
  /** Close the database and drop this reader's lease. */
  close(): void;
}

function openKey(storage: GuildStorage, key: string, loader?: SqliteLoader): OpenSnapshot {
  const file = snapshotFile(storage, key);
  const missing = (): Error => {
    const err = new Error(`snapshot ${key} is missing`) as NodeJS.ErrnoException;
    err.code = "ENOENT";
    return err;
  };
  if (!fs.existsSync(file)) throw missing();
  const leases = leaseDir(file);
  fs.mkdirSync(leases, { recursive: true });
  const lease = path.join(leases, `${process.pid}-${crypto.randomBytes(6).toString("hex")}`);
  fs.writeFileSync(lease, "");
  const dropLease = (): void => fs.rmSync(lease, { force: true });
  let db: DatabaseSync;
  try {
    db = openSnapshotReadOnly(file, loader);
  } catch (err) {
    dropLease();
    throw err;
  }
  try {
    const meta: Record<string, string> = {};
    for (const row of db.prepare("SELECT k, v FROM meta").all() as Array<{ k: string; v: string }>) meta[row.k] = row.v;
    // Connect the full-text table now, while the file is surely present: under Bun
    // the virtual table cannot be constructed once the file has been unlinked.
    db.prepare("SELECT count(*) AS n FROM chunks_fts WHERE chunks_fts MATCH '\"guild\"'").get();
    // Moved aside by reclamation between our lease and our open: start again.
    if (!fs.existsSync(file)) throw missing();
    const handle = db;
    return {
      db: handle,
      key,
      file,
      built_at: meta["built_at"] ?? "",
      meta,
      close: () => {
        try {
          handle.close();
        } finally {
          dropLease();
        }
      },
    };
  } catch (err) {
    db.close();
    dropLease();
    throw err;
  }
}

const isMissing = (err: unknown): boolean => {
  const code = (err as NodeJS.ErrnoException)?.code;
  const msg = (err as Error)?.message ?? "";
  return code === "ENOENT" || /unable to open|no such file|SQLITE_CANTOPEN|is missing/i.test(msg);
};

export interface VerifiedAcquireOptions {
  ctx: SourceContext;
  sources?: readonly KnowledgeSource[];
  faults?: SnapshotFaults;
  loader?: SqliteLoader;
  now?: () => string;
  /** Reclaim age for the pass that follows a publish. */
  reclaimAgeMs?: number;
}

/**
 * A verifying caller: hash the inputs, open exactly that key, building and
 * publishing it first when it does not exist.
 */
export function acquireVerified(opts: VerifiedAcquireOptions): { snap: OpenSnapshot; set: SourceSet } {
  const storage = opts.ctx.storage;
  let last = "";
  for (let attempt = 0; attempt < ACQUIRE_ATTEMPTS; attempt++) {
    const set = readSources(opts.ctx, opts.sources);
    opts.faults?.afterSourcesRead?.();
    try {
      if (!fs.existsSync(snapshotFile(storage, set.key))) {
        buildSnapshot(storage, set, { faults: opts.faults, loader: opts.loader, now: opts.now });
        publishCurrent(storage, set, () => readSources({ ...opts.ctx, onFileRead: undefined }, opts.sources).key, { faults: opts.faults, now: opts.now });
        reclaimSnapshots(storage, { maxAgeMs: opts.reclaimAgeMs, keep: [set.key] });
      } else if (readCurrent(storage)?.snapshot_key !== set.key) {
        publishCurrent(storage, set, () => readSources({ ...opts.ctx, onFileRead: undefined }, opts.sources).key, { faults: opts.faults, now: opts.now });
      }
      opts.faults?.beforeOpen?.(set.key);
      return { snap: openKey(storage, set.key, opts.loader), set };
    } catch (err) {
      if (!isMissing(err)) throw err;
      last = (err as Error).message;
    }
  }
  throw new KnowledgeSnapshotUnavailableError(last);
}

/** A hook caller: open whatever CURRENT names, starting again when it is missing. Null when nothing is published. */
export function acquireCurrent(storage: GuildStorage, opts: { faults?: SnapshotFaults; loader?: SqliteLoader } = {}): OpenSnapshot | null {
  let last = "";
  for (let attempt = 0; attempt < ACQUIRE_ATTEMPTS; attempt++) {
    const cur = readCurrent(storage);
    if (!cur) return null;
    try {
      opts.faults?.afterReadCurrent?.(cur.snapshot_key);
      return openKey(storage, cur.snapshot_key, opts.loader);
    } catch (err) {
      if (!isMissing(err)) throw err;
      last = (err as Error).message;
    }
  }
  throw new KnowledgeSnapshotUnavailableError(last);
}

export function countSnapshots(storage: GuildStorage): number {
  try {
    return fs.readdirSync(snapshotsDir(storage)).filter((n) => n.endsWith(".db") && !n.startsWith(".tmp-")).length;
  } catch {
    return 0;
  }
}
