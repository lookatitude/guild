// Session state and session authority.
//
// Every session in a Guild root owns one run. Its state is one small file per
// session in the root's runtime area, with its own lock beside it:
//
//   <runtime>/sessions/<host>/<sha256(session key)>.json   guild.session_run.v1
//   <runtime>/sessions/<host>/<sha256(session key)>.lock   the session's lock
//   <runtime>/sessions/tokens/<sha256(token)>.json         pointer: the session file's name
//
// The file is changed only by a process holding the session's lock, always by a
// complete temporary file renamed into place, and read without the lock. It
// never holds a nonce: the nonce lives only in the run's binding.json.
//
// Lock order: the session's lock first, the run's lock second. A process that
// holds only a run's lock never touches a session file.
//
// A worker (GUILD_TASK_ID, GUILD_LANE_ID or GUILD_TASK_CELL_INSTANCE_ID set)
// never takes the session path: it holds no credential and writes only claims.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { writeContainedFile } from "../../../kernel";
import { createGuildStorage, durableGuildDir, processEnv } from "../../../state";
import { loadRunBinding, runBindingPath, type RunBindingRecord } from "../controller/run-binding";
import { makeCanonicalRunId } from "./run-lifecycle";
import { RUN_CLOSE_RECORD_FILE } from "./run-write";
import { StableLockTimeoutError, withExclusion, type WithStableLockOpts } from "../../../state";

export const SESSION_RUN_SCHEMA = "guild.session_run.v1" as const;
export const SESSION_TOKEN_POINTER_SCHEMA = "guild.session_token_pointer.v1" as const;
/** The quarantine container for partial run directories. Not a run. */
export const FAILED_START_DIR = "_failed-start" as const;
/** A session file keeps at most this many token hashes: the newest and the one before. */
export const SESSION_TOKEN_HASHES_KEPT = 2;
/** Closed session files older than this are removed by the sweep. */
export const SESSION_FILE_RETENTION_MS = 24 * 60 * 60 * 1000;

/** The three variables that make a process a worker (the canonical predicate). */
export const WORKER_ENV_VARS = Object.freeze(["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"] as const);

export type SessionState = "starting" | "ready" | "closed";

export interface SessionRunRecord {
  readonly schema_version: typeof SESSION_RUN_SCHEMA;
  readonly host_id: string;
  readonly session_key_sha256: string;
  readonly root_id: string;
  readonly state: SessionState;
  /** The run being started, or the run owned. Null only before the first start. */
  readonly run_id: string | null;
  /** sha256 of the session's tokens, newest first; at most two. */
  readonly token_sha256: readonly string[];
  readonly updated_at: string;
}

/** A session is named by the host and the host's session key. */
export interface SessionLocator {
  readonly root: string;
  readonly host_id: string;
  readonly session_key: string;
}

/** True when any worker variable is set: such a process never uses the session path. */
export function isWorkerProcess(env: Readonly<Record<string, string | undefined>> = processEnv()): boolean {
  return WORKER_ENV_VARS.some((k) => {
    const v = env[k];
    return typeof v === "string" && v.trim().length > 0;
  });
}

// ──────────────────────────────────────────────────────────────────────
// Paths
// ──────────────────────────────────────────────────────────────────────

function sha256(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function safeHost(hostId: string): string {
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(hostId)) throw new Error(`session-run: invalid host id ${JSON.stringify(hostId)}`);
  return hostId;
}

export interface SessionPaths {
  /** The root's sessions directory in its runtime area. */
  readonly dir: string;
  readonly file: string;
  readonly lock: string;
  /** The session file's name relative to `dir`, as the token pointer records it. */
  readonly name: string;
  readonly root_id: string;
}

function storageFor(root: string) {
  return createGuildStorage(root, { activeRoot: root, profile: "standalone" });
}

/** Where the root's session state lives. Comes from the storage module's per-root runtime accessor. */
export function sessionsDir(root: string): string {
  return storageFor(root).runtime("sessions");
}

export function sessionPaths(loc: SessionLocator): SessionPaths {
  const storage = storageFor(loc.root);
  const host = safeHost(loc.host_id);
  const key = sha256(loc.session_key);
  const dir = storage.runtime("sessions");
  return {
    dir,
    file: path.join(dir, host, `${key}.json`),
    lock: path.join(dir, host, `${key}.lock`),
    name: `${host}/${key}.json`,
    root_id: storage.rootId,
  };
}

function tokenPointerPath(root: string, tokenHash: string): string {
  return path.join(sessionsDir(root), "tokens", `${tokenHash}.json`);
}

function runDirOf(root: string, runId: string): string {
  return path.join(durableGuildDir(root), "runs", runId);
}

// ──────────────────────────────────────────────────────────────────────
// Session file: read without the lock, write by rename under it
// ──────────────────────────────────────────────────────────────────────

function parseSessionRecord(text: string): SessionRunRecord | null {
  let o: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    o = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  if (o["schema_version"] !== SESSION_RUN_SCHEMA) return null;
  const state = o["state"];
  if (state !== "starting" && state !== "ready" && state !== "closed") return null;
  const runId = o["run_id"];
  if (runId !== null && (typeof runId !== "string" || !/^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/.test(runId))) return null;
  const hashes = o["token_sha256"];
  if (!Array.isArray(hashes) || hashes.length > SESSION_TOKEN_HASHES_KEPT || !hashes.every((h) => typeof h === "string" && /^[a-f0-9]{64}$/.test(h))) return null;
  for (const k of ["host_id", "session_key_sha256", "root_id", "updated_at"] as const) if (typeof o[k] !== "string") return null;
  if (Object.prototype.hasOwnProperty.call(o, "binding_ref") || Object.prototype.hasOwnProperty.call(o, "nonce")) return null;
  return {
    schema_version: SESSION_RUN_SCHEMA,
    host_id: o["host_id"] as string,
    session_key_sha256: o["session_key_sha256"] as string,
    root_id: o["root_id"] as string,
    state,
    run_id: runId as string | null,
    token_sha256: Object.freeze([...(hashes as string[])]),
    updated_at: o["updated_at"] as string,
  };
}

function readRecordAt(file: string, rootId: string): SessionRunRecord | null {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const record = parseSessionRecord(text);
  // Session state for one root is never used in another.
  return record !== null && record.root_id === rootId ? record : null;
}

/** Read a session's state without the lock. Null when absent, unreadable, or another root's. */
export function readSessionRecord(loc: SessionLocator): SessionRunRecord | null {
  const p = sessionPaths(loc);
  return readRecordAt(p.file, p.root_id);
}

function writeRecord(p: SessionPaths, record: SessionRunRecord): void {
  fs.mkdirSync(path.dirname(p.file), { recursive: true, mode: 0o700 });
  const result = writeContainedFile(p.dir, p.file, Buffer.from(JSON.stringify(record, null, 2) + "\n", "utf8"), { policy: "physical" });
  if (!result.written) throw new Error(`session-run: session file write refused [${result.code}]: ${result.detail}`);
}

function nextRecord(p: SessionPaths, loc: SessionLocator, prev: SessionRunRecord | null, change: Partial<Pick<SessionRunRecord, "state" | "run_id" | "token_sha256">>, now: () => Date): SessionRunRecord {
  return {
    schema_version: SESSION_RUN_SCHEMA,
    host_id: loc.host_id,
    session_key_sha256: sha256(loc.session_key),
    root_id: p.root_id,
    state: change.state ?? prev?.state ?? "closed",
    run_id: change.run_id !== undefined ? change.run_id : prev?.run_id ?? null,
    token_sha256: Object.freeze([...(change.token_sha256 ?? prev?.token_sha256 ?? [])]),
    updated_at: now().toISOString(),
  };
}

/** Hold the session's lock for `fn`. A session found through its token is named by its paths. */
export function withSessionLock<T>(session: SessionLocator | SessionPaths, fn: (p: SessionPaths) => T, opts: WithStableLockOpts = {}): T {
  const p = "lock" in session ? session : sessionPaths(session);
  fs.mkdirSync(path.dirname(p.lock), { recursive: true, mode: 0o700 });
  return withExclusion(p.lock, () => fn(p), opts);
}

// ──────────────────────────────────────────────────────────────────────
// Tokens
// ──────────────────────────────────────────────────────────────────────

/** `gst_` followed by 32 random bytes in base64url. */
export const SESSION_TOKEN_PATTERN = /^gst_[A-Za-z0-9_-]{43}$/;

export function createSessionToken(): string {
  return `gst_${crypto.randomBytes(32).toString("base64url")}`;
}

export function sessionTokenHash(token: string): string {
  return sha256(token);
}

function writeTokenPointer(root: string, p: SessionPaths, tokenHash: string): void {
  const file = tokenPointerPath(root, tokenHash);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const body = JSON.stringify({ schema_version: SESSION_TOKEN_POINTER_SCHEMA, session_file: p.name }) + "\n";
  const result = writeContainedFile(p.dir, file, Buffer.from(body, "utf8"), { policy: "physical" });
  if (!result.written) throw new Error(`session-run: token pointer write refused [${result.code}]`);
}

function removeTokenPointer(root: string, tokenHash: string): void {
  try {
    fs.unlinkSync(tokenPointerPath(root, tokenHash));
  } catch {
    // absent
  }
}

/** Issue a token for the session: newest first, the one before kept, older dropped. */
function rotateTokens(root: string, p: SessionPaths, prev: readonly string[]): { token: string; hashes: string[] } {
  const token = createSessionToken();
  const hash = sessionTokenHash(token);
  const hashes = [hash, ...prev].slice(0, SESSION_TOKEN_HASHES_KEPT);
  for (const dropped of prev.filter((h) => !hashes.includes(h))) removeTokenPointer(root, dropped);
  writeTokenPointer(root, p, hash);
  return { token, hashes };
}

export interface TokenSession {
  readonly loc_name: string;
  readonly record: SessionRunRecord;
  readonly paths: SessionPaths;
}

/** The session a token names, or null when the token is unknown, retired, or from another root. */
export function resolveSessionToken(root: string, token: string): TokenSession | null {
  if (!SESSION_TOKEN_PATTERN.test(token)) return null;
  const hash = sessionTokenHash(token);
  let pointer: Record<string, unknown>;
  try {
    pointer = JSON.parse(fs.readFileSync(tokenPointerPath(root, hash), "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
  const name = pointer["session_file"];
  if (pointer["schema_version"] !== SESSION_TOKEN_POINTER_SCHEMA || typeof name !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}\/[a-f0-9]{64}\.json$/.test(name)) return null;
  const dir = sessionsDir(root);
  const rootId = storageFor(root).rootId;
  const file = path.join(dir, name);
  const record = readRecordAt(file, rootId);
  if (record === null || !record.token_sha256.includes(hash)) return null;
  const paths: SessionPaths = { dir, file, lock: file.replace(/\.json$/, ".lock"), name, root_id: rootId };
  return { loc_name: name, record, paths };
}

// ──────────────────────────────────────────────────────────────────────
// Starting a session run
// ──────────────────────────────────────────────────────────────────────

/** Starts a reserved run. Production: the thin start entry with the lightweight class. Must throw on failure. */
export type ReservedRunStarter = (reserved: { readonly run_id: string; readonly binding_ref: string }) => void;

export interface EnsureSessionRunOpts extends SessionLocator {
  readonly start: ReservedRunStarter;
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** How long to wait for the session lock. When it runs out the caller proceeds with no run. */
  readonly lockTimeoutMs?: number;
  readonly now?: () => Date;
  /** Test seams: called with the lock held. */
  readonly faults?: {
    readonly afterStarting?: (runId: string) => void;
    readonly beforeReady?: (runId: string) => void;
  };
}

export type EnsureSessionRunResult =
  | { readonly status: "ready"; readonly run_id: string; readonly created: boolean; readonly token: string | null; readonly recovered: readonly string[] }
  | { readonly status: "busy" }
  | { readonly status: "worker" }
  | { readonly status: "failed"; readonly error: string; readonly recovered: readonly string[] };

/** Move a partial run directory into runs/_failed-start/. Returns the new path, or null when there was none. */
export function quarantineFailedStart(root: string, runId: string): string | null {
  const from = runDirOf(root, runId);
  if (!fs.existsSync(from)) return null;
  const container = path.join(durableGuildDir(root), "runs", FAILED_START_DIR);
  fs.mkdirSync(container, { recursive: true });
  let to = path.join(container, runId);
  for (let i = 1; fs.existsSync(to); i++) to = path.join(container, `${runId}.${i}`);
  fs.renameSync(from, to);
  return to;
}

/** How many failed session starts sit in runs/_failed-start/. */
export function countFailedStarts(root: string): number {
  try {
    return fs.readdirSync(path.join(durableGuildDir(root), "runs", FAILED_START_DIR), { withFileTypes: true }).filter((e) => e.isDirectory()).length;
  } catch {
    return 0;
  }
}

function bindingOpen(root: string, runId: string): boolean {
  const b = loadRunBinding({ root, run_id: runId });
  return b !== null && b.state === "open" && !fs.existsSync(path.join(runDirOf(root, runId), RUN_CLOSE_RECORD_FILE));
}

function newSessionRunId(now: Date): string {
  return makeCanonicalRunId(now.toISOString(), `session-${crypto.randomBytes(4).toString("hex")}`);
}

/**
 * Make sure the session owns an open run, starting one when it has none.
 *
 * Under the session's lock, for the whole sequence: a ready file whose run is
 * open is used as it is; a starting file means the process that wrote it is
 * dead (it could not otherwise have released the lock), so its partial
 * directory moves to runs/_failed-start/; then a run id is written as starting,
 * the run is started with a nonce stored only in its binding, and ready is
 * written. A start that throws quarantines its directory and writes closed.
 * When the lock is not free within the budget the caller proceeds with no run.
 */
export function ensureSessionRun(opts: EnsureSessionRunOpts): EnsureSessionRunResult {
  if (isWorkerProcess(opts.env ?? processEnv())) return { status: "worker" };
  const now = opts.now ?? (() => new Date());
  try {
    return withSessionLock(opts, (p) => ensureUnderLock(opts, p, now), { timeoutMs: opts.lockTimeoutMs ?? 2_000 });
  } catch (err) {
    if (err instanceof StableLockTimeoutError) return { status: "busy" };
    throw err;
  }
}

function ensureUnderLock(opts: EnsureSessionRunOpts, p: SessionPaths, now: () => Date): EnsureSessionRunResult {
  const prev = readRecordAt(p.file, p.root_id);
  const recovered: string[] = [];
  if (prev?.state === "ready" && prev.run_id !== null && bindingOpen(opts.root, prev.run_id)) {
    return { status: "ready", run_id: prev.run_id, created: false, token: null, recovered };
  }
  if (prev?.state === "starting" && prev.run_id !== null) {
    const moved = quarantineFailedStart(opts.root, prev.run_id);
    if (moved !== null) recovered.push(moved);
  }
  const runId = newSessionRunId(now());
  const bindingRef = `rb-${crypto.randomBytes(16).toString("hex")}`;
  writeRecord(p, nextRecord(p, opts, prev, { state: "starting", run_id: runId }, now));
  opts.faults?.afterStarting?.(runId);
  try {
    opts.start({ run_id: runId, binding_ref: bindingRef });
    const minted = loadRunBinding({ root: opts.root, run_id: runId });
    if (minted === null || minted.binding_ref !== bindingRef || minted.state !== "open") {
      throw new Error(`session run ${runId} did not mint the reserved binding`);
    }
  } catch (err) {
    try {
      const moved = quarantineFailedStart(opts.root, runId);
      if (moved !== null) recovered.push(moved);
    } finally {
      writeRecord(p, nextRecord(p, opts, prev, { state: "closed", run_id: runId }, now));
    }
    return { status: "failed", error: err instanceof Error ? err.message : String(err), recovered };
  }
  opts.faults?.beforeReady?.(runId);
  const { token, hashes } = rotateTokens(opts.root, p, prev?.token_sha256 ?? []);
  writeRecord(p, nextRecord(p, opts, prev, { state: "ready", run_id: runId, token_sha256: hashes }, now));
  return { status: "ready", run_id: runId, created: true, token, recovered };
}

/**
 * Issue a replacement token after the model may have lost the old one
 * (compaction, a resumed session). The newest two stay valid.
 */
export function replaceSessionToken(loc: SessionLocator, opts: { now?: () => Date; lockTimeoutMs?: number } = {}): string | null {
  const now = opts.now ?? (() => new Date());
  try {
    return withSessionLock(loc, (p) => {
      const prev = readRecordAt(p.file, p.root_id);
      if (prev === null || prev.state !== "ready" || prev.run_id === null) return null;
      const { token, hashes } = rotateTokens(loc.root, p, prev.token_sha256);
      writeRecord(p, nextRecord(p, loc, prev, { token_sha256: hashes }, now));
      return token;
    }, { timeoutMs: opts.lockTimeoutMs ?? 2_000 });
  } catch (err) {
    if (err instanceof StableLockTimeoutError) return null;
    throw err;
  }
}

/** Point the session at another run it has just started. A run is never handed between sessions. */
export function moveSessionToRun(loc: SessionLocator, runId: string, opts: { now?: () => Date } = {}): void {
  const now = opts.now ?? (() => new Date());
  withSessionLock(loc, (p) => {
    const prev = readRecordAt(p.file, p.root_id);
    writeRecord(p, nextRecord(p, loc, prev, { state: "ready", run_id: runId }, now));
  });
}

export type ReplaceSessionRunResult =
  | { readonly status: "ready"; readonly run_id: string; readonly previous_run_id: string }
  | { readonly status: "moved"; readonly detail: string }
  | { readonly status: "busy" }
  | { readonly status: "failed"; readonly error: string; readonly recovered: readonly string[] };

export interface ReplaceSessionRunOpts {
  readonly root: string;
  /** The run the caller's token resolved to; refused when the session has moved on. */
  readonly expect_run_id: string;
  /** Slug part of the new run id. */
  readonly label: string;
  /** Starts the reserved run and completes it; must throw on failure. */
  readonly start: ReservedRunStarter;
  readonly now?: () => Date;
  readonly lockTimeoutMs?: number;
  /** Test seams: called with the lock held. */
  readonly faults?: { readonly afterStarting?: (runId: string) => void; readonly beforeReady?: (runId: string) => void };
}

/**
 * Point a session at a run it starts now, in place of the run it owns: used by
 * `guild run continue`. Under the session's lock the new id is written as
 * starting, the run is started, then ready is written; the session's tokens
 * carry over. A process that dies before ready leaves a starting file, and the
 * sweep (or the session's next ensure) moves the partial run aside. A start
 * that throws is moved aside at once and the session keeps its previous run.
 */
export function replaceSessionRun(session: TokenSession, opts: ReplaceSessionRunOpts): ReplaceSessionRunResult {
  const now = opts.now ?? (() => new Date());
  try {
    return withSessionLock(session.paths, (p) => {
      const prev = readRecordAt(p.file, p.root_id);
      if (prev === null || prev.state !== "ready" || prev.run_id !== opts.expect_run_id) {
        return { status: "moved", detail: "the session no longer owns the run its token named" } as const;
      }
      const runId = makeCanonicalRunId(now().toISOString(), `${opts.label}-${crypto.randomBytes(4).toString("hex")}`);
      const bindingRef = `rb-${crypto.randomBytes(16).toString("hex")}`;
      writeRecord(p, { ...prev, state: "starting", run_id: runId, updated_at: now().toISOString() });
      opts.faults?.afterStarting?.(runId);
      try {
        opts.start({ run_id: runId, binding_ref: bindingRef });
        const minted = loadRunBinding({ root: opts.root, run_id: runId });
        if (minted === null || minted.binding_ref !== bindingRef || minted.state !== "open") {
          throw new Error(`run ${runId} did not mint the reserved binding`);
        }
      } catch (err) {
        const recovered: string[] = [];
        try {
          const moved = quarantineFailedStart(opts.root, runId);
          if (moved !== null) recovered.push(moved);
        } finally {
          writeRecord(p, { ...prev, updated_at: now().toISOString() });
        }
        return { status: "failed", error: err instanceof Error ? err.message : String(err), recovered } as const;
      }
      opts.faults?.beforeReady?.(runId);
      writeRecord(p, { ...prev, state: "ready", run_id: runId, updated_at: now().toISOString() });
      return { status: "ready", run_id: runId, previous_run_id: prev.run_id } as const;
    }, { timeoutMs: opts.lockTimeoutMs ?? 2_000 });
  } catch (err) {
    if (err instanceof StableLockTimeoutError) return { status: "busy" };
    throw err;
  }
}

/** Under the session's lock, write closed only when the file still names `runId`. */
function closeIfNamesRunAt(root: string, p: SessionPaths, runId: string, now: () => Date, opts: WithStableLockOpts = {}): boolean {
  fs.mkdirSync(path.dirname(p.lock), { recursive: true, mode: 0o700 });
  return withExclusion(p.lock, () => {
    const prev = readRecordAt(p.file, p.root_id);
    if (prev === null || prev.run_id !== runId || prev.state === "closed") return false;
    writeRecord(p, { ...prev, state: "closed", updated_at: now().toISOString() });
    return true;
  }, opts);
}

/** Write closed for the session when, and only when, its file still names `runId`. */
export function closeSessionIfNamesRun(root: string, session: SessionLocator | SessionPaths, runId: string, opts: { now?: () => Date } = {}): boolean {
  const p = "lock" in session ? session : sessionPaths(session);
  return closeIfNamesRunAt(root, p, runId, opts.now ?? (() => new Date()));
}

// ──────────────────────────────────────────────────────────────────────
// Authority: who may load a run's nonce
// ──────────────────────────────────────────────────────────────────────

export type SessionAuthorityRefusal =
  | "worker"
  | "no-session"
  | "unknown-token"
  | "session-not-ready"
  | "binding-unreadable"
  | "binding-not-private"
  | "run-closed";

export type SessionAuthority =
  | { readonly ok: true; readonly run_id: string; readonly binding_ref: string; readonly session_file: string }
  | { readonly ok: false; readonly reason: SessionAuthorityRefusal; readonly run_id: string | null };

/** Read binding.json for a process acting for the run's own session; refuses a file others can read. */
function loadPrivateBinding(root: string, runId: string): RunBindingRecord | "unreadable" | "not-private" {
  const file = runBindingPath(root, runId);
  try {
    const st = fs.statSync(file);
    if (process.platform !== "win32" && (st.mode & 0o077) !== 0) return "not-private";
  } catch {
    return "unreadable";
  }
  return loadRunBinding({ root, run_id: runId }) ?? "unreadable";
}

function authorityFromRecord(root: string, p: SessionPaths, record: SessionRunRecord | null, now: () => Date): SessionAuthority {
  if (record === null) return { ok: false, reason: "no-session", run_id: null };
  if (record.state !== "ready" || record.run_id === null) return { ok: false, reason: "session-not-ready", run_id: record.run_id };
  const runId = record.run_id;
  const binding = loadPrivateBinding(root, runId);
  if (binding === "not-private") return { ok: false, reason: "binding-not-private", run_id: runId };
  const closed = binding === "unreadable" || binding.state !== "open" || fs.existsSync(path.join(runDirOf(root, runId), RUN_CLOSE_RECORD_FILE));
  if (closed) {
    // The session learns its run was closed by someone else: under its own
    // lock it writes closed, only while its file still names that run.
    try {
      closeIfNamesRunAt(root, p, runId, now, { timeoutMs: 1_000 });
    } catch {
      // Another holder is busy with this session; it will see the same thing.
    }
    return { ok: false, reason: binding === "unreadable" ? "binding-unreadable" : "run-closed", run_id: runId };
  }
  return { ok: true, run_id: runId, binding_ref: binding.binding_ref, session_file: p.name };
}

/** Authority for a hook acting for the session the host's session key names. */
export function resolveSessionAuthority(loc: SessionLocator, opts: { env?: Readonly<Record<string, string | undefined>>; now?: () => Date } = {}): SessionAuthority {
  if (isWorkerProcess(opts.env ?? processEnv())) return { ok: false, reason: "worker", run_id: null };
  const p = sessionPaths(loc);
  return authorityFromRecord(loc.root, p, readRecordAt(p.file, p.root_id), opts.now ?? (() => new Date()));
}

/** Authority for a command presenting a session token. */
export function resolveTokenAuthority(root: string, token: string, opts: { env?: Readonly<Record<string, string | undefined>>; now?: () => Date } = {}): SessionAuthority {
  if (isWorkerProcess(opts.env ?? processEnv())) return { ok: false, reason: "worker", run_id: null };
  const session = resolveSessionToken(root, token);
  if (session === null) return { ok: false, reason: "unknown-token", run_id: null };
  return authorityFromRecord(root, session.paths, session.record, opts.now ?? (() => new Date()));
}

// ──────────────────────────────────────────────────────────────────────
// Sweep: move aside the run of a start whose process died
// ──────────────────────────────────────────────────────────────────────

function sessionFiles(root: string): { file: string; lock: string; name: string }[] {
  const dir = sessionsDir(root);
  const out: { file: string; lock: string; name: string }[] = [];
  let hosts: string[] = [];
  try {
    hosts = fs.readdirSync(dir).filter((h) => h !== "tokens");
  } catch {
    return out;
  }
  for (const host of hosts) {
    let files: string[] = [];
    try {
      files = fs.readdirSync(path.join(dir, host)).filter((f) => /^[a-f0-9]{64}\.json$/.test(f));
    } catch {
      continue;
    }
    for (const f of files) out.push({ file: path.join(dir, host, f), lock: path.join(dir, host, f.replace(/\.json$/, ".lock")), name: `${host}/${f}` });
  }
  return out;
}

/**
 * A session file left starting with its lock free was written by a process
 * that died mid-start (the lock is held for the whole start). Its partial run
 * moves to runs/_failed-start/ and the session is written closed. A busy lock
 * is a start in progress and is skipped.
 */
export function sweepFailedStarts(root: string, opts: { now?: () => Date } = {}): string[] {
  const now = opts.now ?? (() => new Date());
  const rootId = storageFor(root).rootId;
  const moved: string[] = [];
  for (const s of sessionFiles(root)) {
    if (readRecordAt(s.file, rootId)?.state !== "starting") continue;
    try {
      withExclusion(s.lock, () => {
        const record = readRecordAt(s.file, rootId);
        if (record === null || record.state !== "starting") return;
        if (record.run_id !== null) {
          const to = quarantineFailedStart(root, record.run_id);
          if (to !== null) moved.push(to);
        }
        const p: SessionPaths = { dir: sessionsDir(root), file: s.file, lock: s.lock, name: s.name, root_id: rootId };
        writeRecord(p, { ...record, state: "closed", updated_at: now().toISOString() });
      }, { timeoutMs: 0 });
    } catch (err) {
      if (!(err instanceof StableLockTimeoutError)) throw err;
    }
  }
  return moved;
}

// ──────────────────────────────────────────────────────────────────────
// Sweep: remove the file of a closed session, under its lock
// ──────────────────────────────────────────────────────────────────────

export interface SessionSweepResult {
  readonly removed: readonly string[];
  readonly kept: readonly string[];
}

/**
 * Remove each session file whose run is closed and that is older than a day.
 * Each removal happens under that session's lock, so a session that is
 * starting is never removed. A busy lock is skipped, not waited on.
 */
export function sweepSessionFiles(root: string, opts: { now?: () => Date; retentionMs?: number; lockTimeoutMs?: number } = {}): SessionSweepResult {
  const now = opts.now ?? (() => new Date());
  const retention = opts.retentionMs ?? SESSION_FILE_RETENTION_MS;
  const dir = sessionsDir(root);
  const rootId = storageFor(root).rootId;
  const removed: string[] = [];
  const kept: string[] = [];
  let hosts: string[] = [];
  try {
    hosts = fs.readdirSync(dir).filter((h) => h !== "tokens");
  } catch {
    return { removed, kept };
  }
  for (const host of hosts) {
    let files: string[] = [];
    try {
      files = fs.readdirSync(path.join(dir, host)).filter((f) => /^[a-f0-9]{64}\.json$/.test(f));
    } catch {
      continue;
    }
    for (const f of files) {
      const file = path.join(dir, host, f);
      const lock = file.replace(/\.json$/, ".lock");
      try {
        const done = withExclusion(lock, () => {
          const record = readRecordAt(file, rootId);
          if (record === null) return false;
          const runClosed = record.run_id === null || !bindingOpen(root, record.run_id);
          const closed = record.state === "closed" || (record.state === "ready" && runClosed);
          const age = now().getTime() - Date.parse(record.updated_at);
          if (!closed || !(age > retention)) return false;
          for (const h of record.token_sha256) removeTokenPointer(root, h);
          fs.unlinkSync(file);
          return true;
        }, { timeoutMs: opts.lockTimeoutMs ?? 0 });
        (done ? removed : kept).push(`${host}/${f}`);
      } catch (err) {
        if (!(err instanceof StableLockTimeoutError)) throw err;
        kept.push(`${host}/${f}`);
      }
    }
  }
  return { removed, kept };
}
