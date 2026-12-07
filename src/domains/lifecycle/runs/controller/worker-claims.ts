// Worker claims: the one thing a dispatched worker writes into a run.
//
// A worker holds no nonce. What its commands need recorded (its assignment
// acknowledgement, retrieval evidence, tool runs) is written as a claim in its
// assignment's outbox, through one helper that takes the run's lock, checks
// that the attempt named by the assignment has not ended and that the run has
// no close record, and creates the claim file complete and exclusively. The
// claim carries its own timestamp, written here.
//
// An authorized writer publishes claims into the run's ledger: the controller
// before it records the cell settled, or the close for a controller that died.
// Everything published is derived from the claim's bytes, so publication gives
// the same result whoever does it and however often. Publication never
// advances an assignment's lifecycle; only the live controller consumes an
// acknowledgement.
//
//   runs/<run>/outbox/<instance>/ack-claim.json          the acknowledgement claim
//   runs/<run>/outbox/<instance>/claims/<kind>-<id>.json  other claims
//   runs/<run>/ledger/claims.jsonl                         published claim records
//   runs/<run>/ledger/retrieval.jsonl                      retrieval records

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { hasCloseRecord, runDirFor, withRunWrite, type RunWriteAuthority } from "../record/run-write";
import { withStableLock } from "../../../state";

export const WORKER_CLAIM_SCHEMA = "guild.worker_claim.v1" as const;
export const CLAIM_RECORD_SCHEMA = "guild.claim_record.v1" as const;
export const RETRIEVAL_RECORD_SCHEMA = "guild.retrieval_record.v1" as const;
export const ACK_CLAIM_FILE = "ack-claim.json" as const;
export const CLAIM_LEDGER_REL = path.join("ledger", "claims.jsonl");
export const RETRIEVAL_LEDGER_REL = path.join("ledger", "retrieval.jsonl");

export type WorkerClaimKind = "retrieval" | "tool_run";

/** Who a claim is attributed to: the assignment's run, task, attempt and worker. */
export interface ClaimContext {
  readonly run_id: string;
  readonly instance_id: string;
  readonly logical_task_id: string;
  readonly attempt: number;
  readonly worker_role: string;
}

export interface WorkerClaim extends ClaimContext {
  readonly schema_version: typeof WORKER_CLAIM_SCHEMA;
  readonly kind: WorkerClaimKind;
  readonly claimed_at: string;
  readonly payload: unknown;
}

/** One retrieval, attributed to a run and, for a worker, its task. */
export interface RetrievalRecord {
  readonly schema_version: typeof RETRIEVAL_RECORD_SCHEMA;
  readonly record_id: string;
  readonly run_id: string;
  readonly task_id: string | null;
  readonly worker: string | null;
  readonly at: string;
  readonly query: unknown;
  readonly results: unknown;
}

export type ClaimWriteResult =
  | { readonly ok: true; readonly path: string; readonly created: boolean }
  | { readonly ok: false; readonly reason: "attempt_ended" | "run_closed" | "claim_conflict" | "claim_path_refused" };

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;

export function outboxDir(root: string, runId: string, instanceId: string): string {
  if (!SAFE_SEGMENT.test(instanceId)) throw new Error(`worker-claims: invalid instance id ${JSON.stringify(instanceId)}`);
  return path.join(runDirFor(root, runId), "outbox", instanceId);
}

const sha256 = (b: string | Buffer): string => crypto.createHash("sha256").update(b).digest("hex");

/**
 * Create a claim file under the run's lock. `attemptEnded` is evaluated under
 * the lock; a claim for an ended attempt or a closed run is refused and nothing
 * is written. An identical existing claim is accepted; a different one is a
 * conflict.
 */
export function writeClaimFile(root: string, runId: string, instanceId: string, rel: string, bytes: string, attemptEnded: () => boolean): ClaimWriteResult {
  const dir = outboxDir(root, runId, instanceId);
  const abs = path.resolve(dir, rel);
  if (!abs.startsWith(dir + path.sep)) return { ok: false, reason: "claim_path_refused" };
  // The run lock without the binding: a worker never reads binding.json.
  const run = runDirFor(root, runId);
  if (!fs.existsSync(run)) return { ok: false, reason: "run_closed" };
  return withStableLock(run, (): ClaimWriteResult => {
    if (hasCloseRecord(root, runId)) return { ok: false, reason: "run_closed" };
    if (attemptEnded()) return { ok: false, reason: "attempt_ended" };
    fs.mkdirSync(path.dirname(abs), { recursive: true, mode: 0o700 });
    const tmp = `${abs}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, bytes, { mode: 0o600 });
    try {
      fs.linkSync(tmp, abs);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      return fs.readFileSync(abs, "utf8") === bytes ? { ok: true, path: abs, created: false } : { ok: false, reason: "claim_conflict" };
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    return { ok: true, path: abs, created: true };
  });
}

/** Write a worker's claim of `kind` into its assignment's outbox. */
export function writeWorkerClaim(
  root: string,
  ctx: ClaimContext,
  kind: WorkerClaimKind,
  payload: unknown,
  opts: { readonly attemptEnded: () => boolean; readonly now?: () => string },
): ClaimWriteResult & { readonly claim?: WorkerClaim } {
  const claim: WorkerClaim = {
    schema_version: WORKER_CLAIM_SCHEMA,
    kind,
    run_id: ctx.run_id,
    instance_id: ctx.instance_id,
    logical_task_id: ctx.logical_task_id,
    attempt: ctx.attempt,
    worker_role: ctx.worker_role,
    claimed_at: (opts.now ?? (() => new Date().toISOString()))(),
    payload,
  };
  const bytes = JSON.stringify(claim, null, 2) + "\n";
  const rel = path.join("claims", `${kind}-${sha256(bytes).slice(0, 24)}.json`);
  const r = writeClaimFile(root, ctx.run_id, ctx.instance_id, rel, bytes, opts.attemptEnded);
  return r.ok ? { ...r, claim } : r;
}

// ── Publication ──────────────────────────────────────────────────────────────

function readLedgerIds(file: string): Set<string> {
  const ids = new Set<string>();
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return ids;
  }
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    try {
      const id = (JSON.parse(line) as { record_id?: unknown }).record_id;
      if (typeof id === "string") ids.add(id);
    } catch {
      /* a torn line is not an id */
    }
  }
  return ids;
}

function appendNew<T extends { record_id: string }>(file: string, records: readonly T[]): number {
  const seen = readLedgerIds(file);
  const fresh = records.filter((r) => !seen.has(r.record_id) && (seen.add(r.record_id), true));
  if (fresh.length === 0) return 0;
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.appendFileSync(file, fresh.map((r) => JSON.stringify(r) + "\n").join(""), { mode: 0o600 });
  return fresh.length;
}

/**
 * The retrieval finalization function, shared by the session's own retrieval,
 * the post-tool spool move and claim publication. Call holding the run's lock.
 * Idempotent by record id.
 */
export function finalizeRetrievalRecordsHeld(runDir: string, records: readonly RetrievalRecord[]): number {
  return appendNew(path.join(runDir, RETRIEVAL_LEDGER_REL), records);
}

/** Finalize retrieval records into a run through the run-write helper. */
export function finalizeRetrievalRecords(auth: RunWriteAuthority, records: readonly RetrievalRecord[]): number {
  return withRunWrite(auth, (runDir) => finalizeRetrievalRecordsHeld(runDir, records));
}

interface ClaimRecord {
  readonly schema_version: typeof CLAIM_RECORD_SCHEMA;
  readonly record_id: string;
  readonly kind: WorkerClaimKind | "ack";
  readonly run_id: string;
  readonly instance_id: string;
  readonly task_id: string | null;
  readonly attempt: number | null;
  readonly worker: string | null;
  readonly at: string;
  readonly payload: unknown;
}

function claimFiles(runDir: string): string[] {
  const out: string[] = [];
  let instances: string[] = [];
  try {
    instances = fs.readdirSync(path.join(runDir, "outbox")).sort();
  } catch {
    return out;
  }
  for (const inst of instances) {
    const dir = path.join(runDir, "outbox", inst);
    if (fs.existsSync(path.join(dir, ACK_CLAIM_FILE))) out.push(path.join(dir, ACK_CLAIM_FILE));
    try {
      for (const n of fs.readdirSync(path.join(dir, "claims")).sort()) if (n.endsWith(".json")) out.push(path.join(dir, "claims", n));
    } catch {
      /* no claims */
    }
  }
  return out;
}

/** A published record derived from the claim's bytes alone, or null for a malformed claim. */
function recordOf(file: string, bytes: string, runId: string): ClaimRecord | null {
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(bytes) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (c["run_id"] !== runId || typeof c["instance_id"] !== "string" || typeof c["claimed_at"] !== "string") return null;
  const record_id = sha256(bytes);
  if (path.basename(file) === ACK_CLAIM_FILE) {
    return {
      schema_version: CLAIM_RECORD_SCHEMA, record_id, kind: "ack", run_id: runId, instance_id: c["instance_id"] as string,
      task_id: null, attempt: null, worker: null, at: c["claimed_at"] as string, payload: { assignment_sha256: c["assignment_sha256"] ?? null },
    };
  }
  if (c["schema_version"] !== WORKER_CLAIM_SCHEMA || (c["kind"] !== "retrieval" && c["kind"] !== "tool_run")) return null;
  return {
    schema_version: CLAIM_RECORD_SCHEMA, record_id, kind: c["kind"] as WorkerClaimKind, run_id: runId,
    instance_id: c["instance_id"] as string, task_id: (c["logical_task_id"] as string) ?? null, attempt: (c["attempt"] as number) ?? null,
    worker: (c["worker_role"] as string) ?? null, at: c["claimed_at"] as string, payload: c["payload"] ?? null,
  };
}

/**
 * Publish every outstanding claim of the run into its ledger. Call holding the
 * run's lock (the close does, inside its own lock). Returns the number of
 * newly published records. Retrieval claims also go through the retrieval
 * finalization function, attributed to the claim's task and worker.
 */
export function publishClaimsHeld(root: string, runId: string): number {
  const runDir = runDirFor(root, runId);
  const records: ClaimRecord[] = [];
  for (const file of claimFiles(runDir)) {
    const r = recordOf(file, fs.readFileSync(file, "utf8"), runId);
    if (r !== null) records.push(r);
  }
  const n = appendNew(path.join(runDir, CLAIM_LEDGER_REL), records);
  const retrieval: RetrievalRecord[] = records
    .filter((r) => r.kind === "retrieval")
    .map((r) => {
      const p = (r.payload ?? {}) as { query?: unknown; results?: unknown };
      return { schema_version: RETRIEVAL_RECORD_SCHEMA, record_id: r.record_id, run_id: runId, task_id: r.task_id, worker: r.worker, at: r.at, query: p.query ?? null, results: p.results ?? null };
    });
  finalizeRetrievalRecordsHeld(runDir, retrieval);
  return n;
}

/** The controller's publication, through the run-write helper. */
export function publishClaims(auth: RunWriteAuthority): number {
  return withRunWrite(auth, () => publishClaimsHeld(auth.root, auth.run_id));
}

