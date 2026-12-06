/**
 * The embedding store: per model, immutable plain binary segment files, one per
 * embedding job, and a manifest listing them.
 *
 *   <cache>/knowledge/embeddings/<model dir>/MANIFEST          { segments, retired }
 *   <cache>/knowledge/embeddings/<model dir>/seg-<job>.vec     header · chunk hashes · Float32 vectors
 *
 * A vector is valid exactly when its chunk hash is in the snapshot being read and
 * it sits in a segment the model's manifest lists. The model is not part of the
 * snapshot key, so a new model starts with no vectors and no rebuild.
 *
 * Segments are plain files, not attached databases (SQLite attaches at most ten
 * per connection), loaded into memory by readers, which is where the scan runs.
 *
 * The manifest changes only under a per-model lock, re-read inside it: two jobs
 * and a compaction finishing together each add or replace their own entries
 * against the latest manifest, so no completed segment is dropped. Compaction
 * and reclamation go by the manifest, independent of snapshot reclamation: a
 * segment compaction replaced is removed a day after it was retired.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { withStableLock, type GuildStorage } from "../../state";

export const EMBEDDING_MANIFEST_SCHEMA = "guild.embedding_manifest.v1" as const;
/** Merge segments once a model has more than this many. */
export const SEGMENT_MERGE_THRESHOLD = 8;
/** Retired segments and orphaned files are removed after this age. */
export const SEGMENT_RECLAIM_AGE_MS = 24 * 60 * 60 * 1000;
const LOAD_ATTEMPTS = 3;
const MAGIC = Buffer.from("GVEC\x01\x00\x00\x00", "latin1");

export interface SegmentEntry {
  file: string;
  count: number;
  created_at: string;
}

export interface EmbeddingManifest {
  schema_version: typeof EMBEDDING_MANIFEST_SCHEMA;
  model: string;
  dimension: number | null;
  segments: SegmentEntry[];
  /** Segments a compaction replaced, removed once older than the reclaim age. */
  retired: Array<{ file: string; at: string }>;
}

export interface SegmentData {
  model: string;
  dimension: number;
  chunks: string[];
  vectors: Float32Array[];
}

/** Test seams: each is called at its step. */
export interface EmbeddingStoreFaults {
  /** A job: its segment is in place, before it takes the manifest lock. */
  beforeManifestLock?: () => void;
  /** Inside the manifest lock, after the manifest was re-read. */
  insideManifestLock?: () => void;
  /** A reader: after the manifest was read, before its segments are. */
  afterManifestRead?: () => void;
  /** A compaction: after it merged the segments it read, before the lock. */
  beforeCompactionLock?: () => void;
}

export class EmbeddingStoreUnavailableError extends Error {
  constructor(detail: string) {
    super(`embedding segments unavailable after ${LOAD_ATTEMPTS} attempts: ${detail}`);
    this.name = "EmbeddingStoreUnavailableError";
  }
}

/** The folder name for a model id: readable, and unique by a hash suffix. */
export function modelDirName(modelId: string): string {
  const readable = modelId.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 64);
  return `${readable}-${crypto.createHash("sha256").update(modelId).digest("hex").slice(0, 10)}`;
}

export function embeddingsRoot(storage: GuildStorage): string {
  return storage.cache("knowledge", "embeddings");
}

export function modelDir(storage: GuildStorage, modelId: string): string {
  return path.join(embeddingsRoot(storage), modelDirName(modelId));
}

function manifestFile(dir: string): string {
  return path.join(dir, "MANIFEST");
}

function emptyManifest(model: string): EmbeddingManifest {
  return { schema_version: EMBEDDING_MANIFEST_SCHEMA, model, dimension: null, segments: [], retired: [] };
}

export function readManifest(storage: GuildStorage, modelId: string): EmbeddingManifest {
  try {
    const doc = JSON.parse(fs.readFileSync(manifestFile(modelDir(storage, modelId)), "utf8")) as EmbeddingManifest;
    if (doc?.schema_version !== EMBEDDING_MANIFEST_SCHEMA || !Array.isArray(doc.segments)) return emptyManifest(modelId);
    return { ...doc, retired: Array.isArray(doc.retired) ? doc.retired : [] };
  } catch {
    return emptyManifest(modelId);
  }
}

function writeRenamed(file: string, data: Buffer | string): void {
  const tmp = path.join(path.dirname(file), `.tmp-${path.basename(file)}-${process.pid}-${crypto.randomBytes(4).toString("hex")}`);
  const fd = fs.openSync(tmp, "wx");
  try {
    fs.writeSync(fd, typeof data === "string" ? Buffer.from(data, "utf8") : data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

export function encodeSegment(seg: SegmentData): Buffer {
  if (seg.chunks.length !== seg.vectors.length) throw new Error("a segment needs one vector per chunk");
  for (const v of seg.vectors) if (v.length !== seg.dimension) throw new Error(`vector of dimension ${v.length} in a ${seg.dimension}-dimension segment`);
  const header = Buffer.from(JSON.stringify({ model: seg.model, dimension: seg.dimension, normalized: true, count: seg.chunks.length }), "utf8");
  const pad = (4 - ((MAGIC.length + 4 + header.length) % 4)) % 4;
  const len = Buffer.alloc(4);
  len.writeUInt32LE(header.length + pad, 0);
  const hashes = Buffer.concat(seg.chunks.map((h) => {
    const b = Buffer.from(h, "hex");
    if (b.length !== 32) throw new Error(`not a sha256 chunk hash: ${h}`);
    return b;
  }));
  const vecs = Buffer.alloc(seg.chunks.length * seg.dimension * 4);
  seg.vectors.forEach((v, i) => v.forEach((x, j) => vecs.writeFloatLE(x, (i * seg.dimension + j) * 4)));
  return Buffer.concat([MAGIC, len, header, Buffer.alloc(pad, 0x20), hashes, vecs]);
}

export function decodeSegment(buf: Buffer): SegmentData {
  if (buf.length < MAGIC.length + 4 || !buf.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("not an embedding segment");
  const hlen = buf.readUInt32LE(MAGIC.length);
  const start = MAGIC.length + 4;
  const header = JSON.parse(buf.subarray(start, start + hlen).toString("utf8").trimEnd()) as { model: string; dimension: number; count: number };
  const { dimension, count } = header;
  let off = start + hlen;
  if (buf.length !== off + count * 32 + count * dimension * 4) throw new Error("embedding segment is truncated");
  const chunks: string[] = [];
  for (let i = 0; i < count; i++, off += 32) chunks.push(buf.subarray(off, off + 32).toString("hex"));
  const vectors: Float32Array[] = [];
  for (let i = 0; i < count; i++) {
    const v = new Float32Array(dimension);
    for (let j = 0; j < dimension; j++, off += 4) v[j] = buf.readFloatLE(off);
    vectors.push(v);
  }
  return { model: header.model, dimension, chunks, vectors };
}

/** Write one job's segment, complete, under its final name. Returns the file name. */
export function writeSegment(storage: GuildStorage, seg: SegmentData, jobId: string = crypto.randomUUID()): SegmentEntry {
  const dir = modelDir(storage, seg.model);
  fs.mkdirSync(dir, { recursive: true });
  const file = `seg-${jobId}.vec`;
  writeRenamed(path.join(dir, file), encodeSegment(seg));
  return { file, count: seg.chunks.length, created_at: new Date().toISOString() };
}

/**
 * Change a model's manifest under its lock: the manifest is read again inside
 * the lock, `mutate` returns the new one, and it is published by rename.
 */
export function updateManifest(storage: GuildStorage, modelId: string, mutate: (m: EmbeddingManifest) => EmbeddingManifest, faults?: EmbeddingStoreFaults): EmbeddingManifest {
  const dir = modelDir(storage, modelId);
  const lockDir = path.join(dir, "manifest-lock");
  fs.mkdirSync(lockDir, { recursive: true });
  return withStableLock(lockDir, () => {
    const cur = readManifest(storage, modelId);
    faults?.insideManifestLock?.();
    const next = mutate(cur);
    writeRenamed(manifestFile(dir), JSON.stringify(next, null, 2) + "\n");
    return next;
  }, { timeoutMs: 60_000 });
}

/** Publish a job's segment: add it to the latest manifest. */
export function addSegment(storage: GuildStorage, modelId: string, entry: SegmentEntry, dimension: number, faults?: EmbeddingStoreFaults): EmbeddingManifest {
  faults?.beforeManifestLock?.();
  return updateManifest(storage, modelId, (m) => {
    if (m.dimension !== null && m.dimension !== dimension) throw new Error(`model ${modelId} has ${m.dimension}-dimension vectors; this job produced ${dimension}`);
    return { ...m, dimension, segments: [...m.segments.filter((s) => s.file !== entry.file), entry] };
  }, faults);
}

export interface LoadedVectors {
  model: string;
  dimension: number | null;
  /** chunk hash → unit vector. The same chunk in two segments is one entry. */
  vectors: Map<string, Float32Array>;
  segments: string[];
}

/**
 * Load every segment the manifest lists into memory. A segment missing between
 * the manifest read and the file read (a compaction and its reclamation ran in
 * between) starts the load again from the new manifest; three attempts at most.
 */
export function loadModelVectors(storage: GuildStorage, modelId: string, faults?: EmbeddingStoreFaults): LoadedVectors {
  const dir = modelDir(storage, modelId);
  let last = "";
  for (let attempt = 0; attempt < LOAD_ATTEMPTS; attempt++) {
    const m = readManifest(storage, modelId);
    faults?.afterManifestRead?.();
    const vectors = new Map<string, Float32Array>();
    try {
      for (const s of m.segments) {
        const seg = decodeSegment(fs.readFileSync(path.join(dir, s.file)));
        seg.chunks.forEach((c, i) => vectors.set(c, seg.vectors[i]!));
      }
      return { model: modelId, dimension: m.dimension, vectors, segments: m.segments.map((s) => s.file) };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      last = (err as Error).message;
    }
  }
  throw new EmbeddingStoreUnavailableError(last);
}

export interface CompactionResult {
  merged: string[];
  segment: string | null;
  kept_vectors: number;
  dropped_vectors: number;
}

/**
 * Merge the segments the manifest lists into one segment holding the vectors
 * whose chunks are in a retained snapshot. Inside the lock the manifest is read
 * again and only the entries this compaction merged are replaced, so a segment
 * a job published meanwhile stays listed. Merged segments are retired, not
 * removed: `reclaimSegments` removes them a day later.
 */
export function compactModel(storage: GuildStorage, modelId: string, retained: ReadonlySet<string>, opts: { faults?: EmbeddingStoreFaults; now?: () => Date } = {}): CompactionResult {
  const loaded = loadModelVectors(storage, modelId);
  const merged = loaded.segments;
  if (merged.length === 0 || loaded.dimension === null) return { merged: [], segment: null, kept_vectors: 0, dropped_vectors: 0 };
  const chunks: string[] = [];
  const vectors: Float32Array[] = [];
  let dropped = 0;
  for (const [c, v] of loaded.vectors) {
    if (retained.has(c)) {
      chunks.push(c);
      vectors.push(v);
    } else dropped++;
  }
  const entry = chunks.length > 0 ? writeSegment(storage, { model: modelId, dimension: loaded.dimension, chunks, vectors }, `compact-${crypto.randomUUID()}`) : null;
  opts.faults?.beforeCompactionLock?.();
  const at = (opts.now ?? (() => new Date()))().toISOString();
  updateManifest(storage, modelId, (m) => {
    const replaced = m.segments.filter((s) => merged.includes(s.file));
    const rest = m.segments.filter((s) => !merged.includes(s.file));
    return {
      ...m,
      segments: [...rest, ...(entry ? [entry] : [])],
      retired: [...m.retired, ...replaced.map((s) => ({ file: s.file, at }))],
    };
  }, opts.faults);
  return { merged, segment: entry?.file ?? null, kept_vectors: chunks.length, dropped_vectors: dropped };
}

/**
 * Remove retired segments older than the reclaim age, and files no manifest
 * entry names (a job that died before publishing) older than it. Listed
 * segments are never removed. A file that cannot be removed is left for the
 * next pass.
 */
export function reclaimSegments(storage: GuildStorage, modelId: string, opts: { now?: number; maxAgeMs?: number } = {}): string[] {
  const dir = modelDir(storage, modelId);
  if (!fs.existsSync(dir)) return [];
  const now = opts.now ?? Date.now();
  const maxAge = opts.maxAgeMs ?? SEGMENT_RECLAIM_AGE_MS;
  const removed: string[] = [];
  updateManifest(storage, modelId, (m) => {
    const listed = new Set(m.segments.map((s) => s.file));
    const retiredAt = new Map(m.retired.map((r) => [r.file, Date.parse(r.at)]));
    const keepRetired: Array<{ file: string; at: string }> = [];
    for (const r of m.retired) {
      if (listed.has(r.file)) continue;
      if (now - (retiredAt.get(r.file) ?? now) < maxAge) {
        keepRetired.push(r);
        continue;
      }
      try {
        fs.rmSync(path.join(dir, r.file), { force: true });
        removed.push(r.file);
      } catch {
        keepRetired.push(r);
      }
    }
    for (const name of fs.readdirSync(dir)) {
      if (listed.has(name) || retiredAt.has(name) || !(name.endsWith(".vec") || name.startsWith(".tmp-"))) continue;
      try {
        if (now - fs.statSync(path.join(dir, name)).mtimeMs < maxAge) continue;
        fs.rmSync(path.join(dir, name), { force: true });
        removed.push(name);
      } catch {
        /* next pass */
      }
    }
    return { ...m, retired: keepRetired };
  });
  return removed;
}
