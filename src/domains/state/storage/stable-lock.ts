// Per-run lock: a permanent lock file plus an exclusion file that exists exactly
// while the lock is held.
//
//   <dir>/logs/.lock                  permanent zero-byte inode, never removed
//   <dir>/logs/.lock.exclusion        the exclusion file; held while it exists
//   <dir>/logs/.lock.exclusion.break  the break file; held while a dead holder is cleared
//
// The exclusion file is created complete: the holder writes its identity (pid,
// host, process start time, acquisition time, a random token) to a private
// temporary file and hard-links it to the exclusion name. The link succeeds for
// exactly one process and the file is never seen empty. Release removes the
// file only while it still carries the releaser's token.
//
// A waiter that finds the holder dead takes the break file (created the same
// way), re-reads the exclusion file, removes it only if it still names the same
// dead holder, removes the break file, and competes again. A live holder is
// never displaced, however long it holds the lock. A holder whose liveness is
// unknown (no identity, another host, or a provider that cannot tell) and a
// break file left by a dead breaker are reported in the timeout error with the
// operator command that clears them, and never cleared automatically.
//
// On a filesystem without hard links the exclusion file is created exclusively
// and then written; a waiter that reads it without an identity treats the
// holder as unknown.
//
// The synchronous and asynchronous forms share one attempt function; only the
// wait between attempts differs.

import * as crypto from "node:crypto";
import {
  closeSync,
  existsSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { dirname, join } from "node:path";

import {
  type Liveness,
  currentHost,
  currentProcessStartedAt,
  holderLiveness,
} from "../io/process-liveness";

// ──────────────────────────────────────────────────────────────────────
// Paths
// ──────────────────────────────────────────────────────────────────────

/** The permanent zero-byte lock file. Never deleted, renamed, or truncated. */
export function stableLockPath(runDir: string): string {
  return join(runDir, "logs", ".lock");
}

/** The exclusion file: exists exactly while the lock is held. */
export function exclusionSentinelPath(runDir: string): string {
  return join(runDir, "logs", ".lock.exclusion");
}

/** The break file beside an exclusion file. */
export function breakFilePath(exclusionPath: string): string {
  return `${exclusionPath}.break`;
}

/** The operator command that clears a reported lock. */
export function clearLockCommand(exclusionPath: string): string {
  return `guild run-lock clear ${JSON.stringify(exclusionPath)}`;
}

/** Create the permanent lock file if absent. Idempotent. */
export function initStableLockfile(runDir: string): void {
  const path = stableLockPath(runDir);
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path)) return;
  try {
    closeSync(openSync(path, "wx"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== "EEXIST") throw err;
  }
}

// ──────────────────────────────────────────────────────────────────────
// Holder identity
// ──────────────────────────────────────────────────────────────────────

export const LOCK_HOLDER_SCHEMA = "guild.lock_holder.v1" as const;

export interface StableLockHolder {
  readonly schema_version: typeof LOCK_HOLDER_SCHEMA;
  readonly pid: number;
  readonly host: string;
  /** Holder process start time, epoch ms. */
  readonly started_at: number;
  /** When the lock was taken, epoch ms. */
  readonly acquired_at: number;
  /** Unique per acquisition; release and break compare it. */
  readonly token: string;
}

export type HolderRead =
  | { readonly state: "absent" }
  | { readonly state: "no-identity"; readonly text: string }
  | { readonly state: "held"; readonly holder: StableLockHolder };

function newHolder(): StableLockHolder {
  return {
    schema_version: LOCK_HOLDER_SCHEMA,
    pid: process.pid,
    host: currentHost(),
    started_at: currentProcessStartedAt(),
    acquired_at: Date.now(),
    token: crypto.randomBytes(12).toString("hex"),
  };
}

/** Parse a holder record; null when the text is not a complete identity. */
export function parseLockHolder(text: string): StableLockHolder | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (v === null || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o["schema_version"] !== LOCK_HOLDER_SCHEMA) return null;
  if (!Number.isInteger(o["pid"]) || (o["pid"] as number) <= 0) return null;
  if (typeof o["host"] !== "string" || o["host"] === "") return null;
  if (!Number.isFinite(o["started_at"]) || !Number.isFinite(o["acquired_at"])) return null;
  if (typeof o["token"] !== "string" || !/^[a-f0-9]{8,64}$/.test(o["token"])) return null;
  return {
    schema_version: LOCK_HOLDER_SCHEMA,
    pid: o["pid"] as number,
    host: o["host"],
    started_at: o["started_at"] as number,
    acquired_at: o["acquired_at"] as number,
    token: o["token"],
  };
}

/** Read the holder of an exclusion (or break) file. */
export function readLockHolder(path: string): HolderRead {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { state: "absent" };
    throw err;
  }
  const holder = parseLockHolder(text);
  return holder ? { state: "held", holder } : { state: "no-identity", text };
}

// ──────────────────────────────────────────────────────────────────────
// Options, errors, handles
// ──────────────────────────────────────────────────────────────────────

export interface StableLockFaults {
  /** Called after a waiter judged the holder dead and before it takes the break file. */
  afterDeadHolderSeen?: (holder: StableLockHolder) => void;
  /** Called while the break file is held, before the exclusion file is re-read. */
  whileBreakHeld?: () => void;
  /** Replaces linkSync, to exercise the filesystem-without-hard-links path. */
  link?: (existing: string, target: string) => void;
}

export interface WithStableLockOpts {
  /** Total wait ceiling; defaults to 5s. 0 makes exactly one attempt. */
  timeoutMs?: number;
  /** Per-attempt backoff schedule; clamped to last entry beyond length. */
  backoffMs?: readonly number[];
  /** Liveness judge; defaults to the platform provider. */
  liveness?: (holder: StableLockHolder) => Liveness;
  faults?: StableLockFaults;
}

/** Why a wait ended without the lock. */
export type StableLockBlockReason =
  | "live-holder"
  | "unknown-holder"
  | "other-host"
  | "no-identity"
  | "live-breaker"
  | "stuck-breaker";

/** Reasons the operator must clear: automatic recovery never clears them. */
export const REPORTED_LOCK_REASONS: readonly StableLockBlockReason[] = Object.freeze([
  "unknown-holder",
  "other-host",
  "no-identity",
  "stuck-breaker",
]);

export class StableLockTimeoutError extends Error {
  readonly code = "stable-lock-timeout" as const;
  constructor(
    readonly path: string,
    readonly timeoutMs: number,
    readonly reason: StableLockBlockReason,
    readonly holder: StableLockHolder | null,
    readonly clearCommand: string | null,
  ) {
    super(
      `v1.4-lock: timed out waiting for ${path} (${timeoutMs}ms): ${describeReason(reason, holder)}` +
        (clearCommand ? ` Reported, not cleared automatically. Once no process holds it, run: ${clearCommand}` : ""),
    );
    this.name = "StableLockTimeoutError";
  }
}

function describeReason(reason: StableLockBlockReason, holder: StableLockHolder | null): string {
  const who = holder ? `pid ${holder.pid} on ${holder.host}` : "an unidentified holder";
  switch (reason) {
    case "live-holder":
      return `held by live ${who}.`;
    case "unknown-holder":
      return `held by ${who} whose liveness cannot be determined.`;
    case "other-host":
      return `held by ${who}, another host.`;
    case "no-identity":
      return "the exclusion file carries no holder identity.";
    case "live-breaker":
      return `a dead holder is being cleared by live ${who}.`;
    case "stuck-breaker":
      return `a break file was left by ${who}, which is not alive.`;
  }
}

/** A held exclusion. */
export interface ExclusionHandle {
  readonly path: string;
  readonly holder: StableLockHolder;
}

const DEFAULT_BACKOFF_MS = [2, 5, 10, 25, 50, 100, 200] as const;
const DEFAULT_TIMEOUT_MS = 5_000;
/** How long an "alive" verdict for one holder is reused before asking the provider again. */
const ALIVE_CACHE_MS = 1_000;
const LINK_UNSUPPORTED = new Set(["EPERM", "ENOTSUP", "EOPNOTSUPP", "ENOSYS", "EXDEV", "EMLINK"]);

// ──────────────────────────────────────────────────────────────────────
// Create / release
// ──────────────────────────────────────────────────────────────────────

/** Create `path` holding `holder`, complete. False when it already exists. */
function createWithIdentity(path: string, holder: StableLockHolder, faults?: StableLockFaults): boolean {
  mkdirSync(dirname(path), { recursive: true });
  const body = JSON.stringify(holder) + "\n";
  const tmp = `${path}.${holder.pid}.${holder.token}.tmp`;
  const fd = openSync(tmp, "wx", 0o600);
  try {
    writeSync(fd, body);
  } finally {
    closeSync(fd);
  }
  try {
    (faults?.link ?? linkSync)(tmp, path);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code ?? "";
    if (code === "EEXIST") return false;
    if (!LINK_UNSUPPORTED.has(code)) throw err;
  } finally {
    try {
      unlinkSync(tmp);
    } catch {
      // already gone
    }
  }
  // No hard links here: create exclusively, then write. A reader may briefly
  // see it without an identity and treats the holder as unknown.
  let fd2: number;
  try {
    fd2 = openSync(path, "wx", 0o600);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw err;
  }
  try {
    writeSync(fd2, body);
  } finally {
    closeSync(fd2);
  }
  return true;
}

/** Remove `path` only while it carries `token`. True when removed. */
function removeIfToken(path: string, token: string): boolean {
  const read = readLockHolder(path);
  if (read.state !== "held" || read.holder.token !== token) return false;
  try {
    unlinkSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Release a held exclusion. Removes the file only while it still names this holder. */
export function releaseExclusion(handle: ExclusionHandle): boolean {
  try {
    return removeIfToken(handle.path, handle.holder.token);
  } catch {
    return false;
  }
}

/** Whether the exclusion file still names this handle's holder. */
export function exclusionHeldBy(handle: ExclusionHandle): boolean {
  try {
    const read = readLockHolder(handle.path);
    return read.state === "held" && read.holder.token === handle.holder.token;
  } catch {
    return false;
  }
}

// ──────────────────────────────────────────────────────────────────────
// One attempt (shared by the sync and async forms)
// ──────────────────────────────────────────────────────────────────────

interface AttemptState {
  readonly liveness: (holder: StableLockHolder) => Liveness;
  readonly faults?: StableLockFaults;
  readonly aliveSeen: Map<string, number>;
}

type Attempt =
  | { kind: "held"; handle: ExclusionHandle }
  | { kind: "retry" }
  | { kind: "wait"; reason: StableLockBlockReason; holder: StableLockHolder | null };

function judge(state: AttemptState, holder: StableLockHolder): Liveness {
  if (holder.host !== currentHost()) return "unknown";
  const seen = state.aliveSeen.get(holder.token);
  if (seen !== undefined && Date.now() - seen < ALIVE_CACHE_MS && holderPidExists(holder.pid)) return "alive";
  const verdict = state.liveness(holder);
  if (verdict === "alive") state.aliveSeen.set(holder.token, Date.now());
  else state.aliveSeen.delete(holder.token);
  return verdict;
}

function holderPidExists(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

function unknownReason(holder: StableLockHolder): StableLockBlockReason {
  return holder.host === currentHost() ? "unknown-holder" : "other-host";
}

/** Clear a dead holder under the break file. */
function breakDeadHolder(path: string, dead: StableLockHolder, state: AttemptState): Attempt {
  const breakPath = breakFilePath(path);
  const me = newHolder();
  if (!createWithIdentity(breakPath, me, state.faults)) {
    const b = readLockHolder(breakPath);
    if (b.state === "absent") return { kind: "retry" };
    if (b.state === "no-identity") return { kind: "wait", reason: "stuck-breaker", holder: null };
    return judge(state, b.holder) === "alive"
      ? { kind: "wait", reason: "live-breaker", holder: b.holder }
      : { kind: "wait", reason: "stuck-breaker", holder: b.holder };
  }
  try {
    state.faults?.whileBreakHeld?.();
    const again = readLockHolder(path);
    if (again.state === "held" && again.holder.token === dead.token) {
      try {
        unlinkSync(path);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      }
    }
  } finally {
    removeIfToken(breakPath, me.token);
  }
  return { kind: "retry" };
}

function attemptOnce(path: string, state: AttemptState): Attempt {
  const me = newHolder();
  if (createWithIdentity(path, me, state.faults)) return { kind: "held", handle: { path, holder: me } };
  const read = readLockHolder(path);
  if (read.state === "absent") return { kind: "retry" };
  if (read.state === "no-identity") return { kind: "wait", reason: "no-identity", holder: null };
  const verdict = judge(state, read.holder);
  if (verdict === "alive") return { kind: "wait", reason: "live-holder", holder: read.holder };
  if (verdict === "unknown") return { kind: "wait", reason: unknownReason(read.holder), holder: read.holder };
  state.faults?.afterDeadHolderSeen?.(read.holder);
  return breakDeadHolder(path, read.holder, state);
}

/** Bound on immediate retries (holder vanished or was just cleared) per acquire. */
const MAX_IMMEDIATE_RETRIES = 64;

function plan(opts: WithStableLockOpts): {
  state: AttemptState;
  timeoutMs: number;
  backoff: readonly number[];
} {
  return {
    state: { liveness: opts.liveness ?? ((h) => holderLiveness(h)), faults: opts.faults, aliveSeen: new Map() },
    timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    backoff: opts.backoffMs ?? DEFAULT_BACKOFF_MS,
  };
}

function timeoutError(path: string, timeoutMs: number, last: Extract<Attempt, { kind: "wait" }>): StableLockTimeoutError {
  const reported = REPORTED_LOCK_REASONS.includes(last.reason);
  return new StableLockTimeoutError(path, timeoutMs, last.reason, last.holder, reported ? clearLockCommand(path) : null);
}

const SLEEP_CELL = new Int32Array(new SharedArrayBuffer(4));

function sleepSyncMs(ms: number): void {
  Atomics.wait(SLEEP_CELL, 0, 0, ms);
}

/** Acquire an exclusion file, waiting up to the timeout. */
export function acquireExclusion(path: string, opts: WithStableLockOpts = {}): ExclusionHandle {
  const { state, timeoutMs, backoff } = plan(opts);
  const start = Date.now();
  let attempt = 0;
  let retries = 0;
  for (;;) {
    const r = attemptOnce(path, state);
    if (r.kind === "held") return r.handle;
    if (r.kind === "retry" && ++retries <= MAX_IMMEDIATE_RETRIES) continue;
    const last = r.kind === "wait" ? r : { kind: "wait" as const, reason: "live-holder" as const, holder: null };
    if (Date.now() - start >= timeoutMs) throw timeoutError(path, timeoutMs, last);
    sleepSyncMs(backoff[Math.min(attempt, backoff.length - 1)] as number);
    attempt += 1;
    retries = 0;
  }
}

/** Acquire an exclusion file without blocking the event loop while waiting. */
export async function acquireExclusionAsync(path: string, opts: WithStableLockOpts = {}): Promise<ExclusionHandle> {
  const { state, timeoutMs, backoff } = plan(opts);
  const start = Date.now();
  let attempt = 0;
  let retries = 0;
  for (;;) {
    const r = attemptOnce(path, state);
    if (r.kind === "held") return r.handle;
    if (r.kind === "retry" && ++retries <= MAX_IMMEDIATE_RETRIES) continue;
    const last = r.kind === "wait" ? r : { kind: "wait" as const, reason: "live-holder" as const, holder: null };
    if (Date.now() - start >= timeoutMs) throw timeoutError(path, timeoutMs, last);
    await new Promise((res) => setTimeout(res, backoff[Math.min(attempt, backoff.length - 1)] as number));
    attempt += 1;
    retries = 0;
  }
}

/**
 * Exclusion files this process holds through the synchronous `withExclusion`,
 * with their nesting depth. A synchronous critical section cannot interleave
 * with any other code in the process, so a nested `withExclusion` on a path
 * already held here runs `fn` directly instead of waiting on itself.
 */
const HELD_SYNC = new Map<string, number>();

/** Whether this process holds `path` through a synchronous `withExclusion` right now. */
export function holdsExclusionSync(path: string): boolean {
  return (HELD_SYNC.get(path) ?? 0) > 0;
}

/** Run `fn` holding the exclusion file at `path`. Re-entrant within one synchronous call. */
export function withExclusion<T>(path: string, fn: () => T, opts: WithStableLockOpts = {}): T {
  const depth = HELD_SYNC.get(path) ?? 0;
  if (depth > 0) {
    HELD_SYNC.set(path, depth + 1);
    try {
      return fn();
    } finally {
      HELD_SYNC.set(path, depth);
    }
  }
  const handle = acquireExclusion(path, opts);
  HELD_SYNC.set(path, 1);
  try {
    return fn();
  } finally {
    HELD_SYNC.delete(path);
    releaseExclusion(handle);
  }
}

/** Async form of `withExclusion`. */
export async function withExclusionAsync<T>(path: string, fn: () => Promise<T>, opts: WithStableLockOpts = {}): Promise<T> {
  const handle = await acquireExclusionAsync(path, opts);
  try {
    return await fn();
  } finally {
    releaseExclusion(handle);
  }
}

// ──────────────────────────────────────────────────────────────────────
// Per-run forms (the existing interface)
// ──────────────────────────────────────────────────────────────────────

/**
 * Acquire the per-run lock, run `fn`, release. The lock is released even if
 * `fn` throws. Throws StableLockTimeoutError when it cannot be taken in time.
 */
export function withStableLock<T>(runDir: string, fn: () => T, opts: WithStableLockOpts = {}): T {
  initStableLockfile(runDir);
  return withExclusion(exclusionSentinelPath(runDir), fn, opts);
}

/** Async form of `withStableLock`; waits without blocking the event loop. */
export async function withStableLockAsync<T>(
  runDir: string,
  fn: () => Promise<T>,
  opts: WithStableLockOpts = {},
): Promise<T> {
  initStableLockfile(runDir);
  return withExclusionAsync(exclusionSentinelPath(runDir), fn, opts);
}

// ──────────────────────────────────────────────────────────────────────
// Operator inspection and clearing
// ──────────────────────────────────────────────────────────────────────

export interface LockFileReport {
  readonly path: string;
  readonly state: "absent" | "no-identity" | "held";
  readonly holder: StableLockHolder | null;
  /** Liveness of the holder; null when there is none. */
  readonly liveness: Liveness | null;
}

export interface ExclusionReport {
  readonly exclusion: LockFileReport;
  readonly breaker: LockFileReport;
  /** True when a file exists that automatic recovery will not clear. */
  readonly needs_operator: boolean;
}

function reportOne(path: string, liveness: (h: StableLockHolder) => Liveness): LockFileReport {
  const read = readLockHolder(path);
  if (read.state === "absent") return { path, state: "absent", holder: null, liveness: null };
  if (read.state === "no-identity") return { path, state: "no-identity", holder: null, liveness: "unknown" };
  return { path, state: "held", holder: read.holder, liveness: liveness(read.holder) };
}

/** Inspect an exclusion file and its break file. */
export function inspectExclusion(
  exclusionPath: string,
  opts: { liveness?: (holder: StableLockHolder) => Liveness } = {},
): ExclusionReport {
  const liveness = opts.liveness ?? ((h: StableLockHolder) => holderLiveness(h));
  const exclusion = reportOne(exclusionPath, liveness);
  const breaker = reportOne(breakFilePath(exclusionPath), liveness);
  const stuck = (r: LockFileReport): boolean => r.state !== "absent" && r.liveness === "unknown";
  return { exclusion, breaker, needs_operator: stuck(exclusion) || (breaker.state !== "absent" && breaker.liveness !== "alive") };
}

export type ClearLockResult =
  | { readonly cleared: true; readonly removed: readonly string[] }
  | { readonly cleared: false; readonly refused: "live-holder"; readonly report: ExclusionReport };

/**
 * Operator clear: remove the exclusion file and its break file. Refuses while
 * either names a holder verified alive on this host.
 */
export function clearReportedLock(
  exclusionPath: string,
  opts: { liveness?: (holder: StableLockHolder) => Liveness } = {},
): ClearLockResult {
  const report = inspectExclusion(exclusionPath, opts);
  if (report.exclusion.liveness === "alive" || report.breaker.liveness === "alive") {
    return { cleared: false, refused: "live-holder", report };
  }
  const removed: string[] = [];
  for (const p of [exclusionPath, breakFilePath(exclusionPath)]) {
    try {
      unlinkSync(p);
      removed.push(p);
    } catch {
      // absent
    }
  }
  return { cleared: true, removed };
}

/**
 * Delete the per-run exclusion file unconditionally. For the operator command
 * and for startup before any writer exists: calling it while another process
 * holds the lock breaks mutual exclusion.
 */
export function clearStaleExclusionSentinel(runDir: string): void {
  const sentinel = exclusionSentinelPath(runDir);
  if (existsSync(sentinel)) {
    try {
      unlinkSync(sentinel);
    } catch {
      // Race with another cleanup is acceptable.
    }
  }
}
