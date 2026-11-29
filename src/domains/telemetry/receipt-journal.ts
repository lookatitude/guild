/**
 * src/domains/telemetry/receipt-journal.ts
 *
 * MH-06 — the atomic receipt journal (the `observability` boundary of
 * runtime-boundary-contract.v1, public API id `guild.observability.v1`).
 *
 * WHAT THIS OWNS (per the frozen W0 contract, boundary `observability`):
 *   - a durable, ordered operation/lifecycle receipt trail;
 *   - monotonic sequence + checkpoint semantics;
 *   - operation / correlation / source / runtime / contract version binding;
 *   - observation-state semantics;
 *   - atomic append-failure semantics.
 *
 * WHAT THIS DOES NOT OWN (MH-02 / MH-03 / MH-04 territory — do not add here):
 *   - lifecycle transition decisions or policy evaluation;
 *   - host-native event acquisition;
 *   - transport mechanics;
 *   - human presentation rendering.
 *
 * THE CENTRAL RULE (BR-07 / CI-05): an absent observation or receipt is NEVER
 * success, cleanliness, support, or conformance. Every read path here defaults
 * to `not_observed`, and every write path either lands durably or returns an
 * explicit typed failure. There is no third answer.
 *
 * DURABILITY MODEL
 *   The journal is append-only JSONL. Each line is a self-contained record
 *   carrying `record_hash` over its own canonical body, so a torn tail is
 *   detectable by the reader instead of being silently accepted. A write is
 *   "durable" only when the line was appended AND fsync'd AND the checkpoint
 *   was atomically replaced. If any of those fails, `appendReceipt` returns
 *   `disposition: "failed"` — it never reports success without durable evidence.
 *
 *   Because an interrupted append can leave a newline-less partial line, a
 *   subsequent append onto that tail would concatenate into the partial line
 *   and destroy BOTH records. `appendReceipt` therefore refuses to append to a
 *   journal that is not `intact` or `absent`; the caller must run
 *   `reconcileReceiptJournal` first. Failing closed is the point.
 *
 * CONCURRENCY MODEL (MHRC-RCT-001 input pattern
 * `sequential_and_concurrent_operations`)
 *   Sequence assignment is a read-modify-write: scan the journal, take
 *   `last_sequence + 1`, append, replace the checkpoint. Run that unguarded from
 *   two processes and both read the same prior state, both write the same
 *   sequence, and BOTH report durable success — the journal then holds duplicate
 *   sequences and the checkpoint describes neither writer. An in-process mutex
 *   cannot fix this: the competing writers are separate OS processes.
 *
 *   The whole transaction therefore runs under a CROSS-PROCESS advisory lock —
 *   an `mkdir` on `<journal>.lock`, which is the one filesystem primitive that
 *   is atomic on every platform Guild targets (APFS, ext4, NFS, Windows).
 *   A writer that cannot take the lock within a bounded number of attempts
 *   returns `journal_lock_unavailable`; it never proceeds optimistically. The
 *   lock is released in a `finally`, so a typed failure never leaks it.
 *
 *   A lock only excludes writers that agree on its identity, so the identity is
 *   DERIVED, never chosen: `journalLockPath` canonicalizes the journal path and
 *   appends `.lock`. There is no caller-supplied override — a public API that let
 *   each caller pick its own lock path would let two writers hold "the" lock for
 *   one journal at the same time and both report durable success, which is the
 *   exact defect the lock exists to prevent.
 *
 *   Canonicalizing a NAME is not the same as identifying a FILE, and round 4
 *   proved the gap is exploitable both ways. Two hard links to one inode are two
 *   canonical names, so a name-keyed lock partitions them; and a symlinked parent
 *   swapped between lock derivation and the write sends the append to a
 *   destination whose own lock somebody else holds. Both are closed by
 *   `resolveJournalIdentity`, which binds the lock AND the write to the physical
 *   file: it refuses a journal that has more than one name at all, it re-derives
 *   under the lock and again before any durable claim, and every read and write of
 *   the guarded transaction goes through the canonical path the lock names rather
 *   than the caller's mutable spelling. Where a stable identity cannot be
 *   established, the operation fails closed BEFORE the append — it never guesses.
 *
 *   CHECKING AN IDENTITY IS NOT THE SAME AS HOLDING ONE (MH-06-R5-B1). Round 5
 *   re-derived the identity under the lock and then did everything else through a
 *   MUTABLE PATHNAME, so a link added after that check let the append and the
 *   checkpoint land while a second name's lock was held, and a renamed canonical
 *   parent carried the acquired lock away while the append, the checkpoint and the
 *   truncation went into a replacement directory whose own lock somebody else
 *   held — after which the release deleted THAT writer's lock by name. Authority
 *   is therefore RETAINED, not revisited: `acquireJournalAuthority` pins the
 *   physical journal with an open descriptor for the whole transaction, records
 *   the identity of the lock directory it actually created and of the directory
 *   holding both, and re-proves all of it before EVERY mutation and before the
 *   durable claim. The release is identity-bound too: a lock that is no longer the
 *   one this caller acquired is LEFT ALONE, because deleting a stranger's lock
 *   hands two writers one journal.
 *
 *   RETENTION IS ONLY AS GOOD AS WHERE IT STARTS AND WHERE IT ENDS (MH-06-R6-B1,
 *   MH-06-R6-B2, MH-06-R6-B3). Round 6 learned the lock's identity by `lstat`ing
 *   the pathname AFTER the acquiring call returned, so a directory substituted in
 *   that interval became this caller's own recorded identity — every later check
 *   agreed with it, the append landed, and the release deleted the substitute
 *   holder's exclusion. And it proved the domain one function call before each
 *   mutation, which left the entire seam invocation sitting between the proof and
 *   the syscall. Three things follow, and they are mechanical rather than diligent:
 *
 *     - the acquiring primitive NAMES what it created, with nothing in between,
 *       and that grant is the only identity the transaction will ever hold;
 *     - the LAST proof before a mutation happens inside the innermost seam, in the
 *       same call frame as `write(2)` / `ftruncate(2)` / the checkpoint
 *       replacement, and it refuses by throwing rather than by returning late;
 *     - the exclusion domain names the CHECKPOINT'S own parent as well, because a
 *       checkpoint is not required to live beside the journal and the journal's
 *       parent says nothing about a directory somewhere else.
 *
 *   Durability is then PROVEN, not assumed: after the append the journal is
 *   re-scanned for the exact sealed record, and after the checkpoint write the
 *   checkpoint file is re-read and compared field by field. A write that lands
 *   nothing, or lands something else, is `journal_append_unverified` /
 *   `checkpoint_write_unverified` — a typed failure, never success.
 *
 * DETERMINISM
 *   No Date.now(), no randomness. Every timestamp is supplied by the caller,
 *   so records and checkpoints are byte-reproducible from fixed inputs.
 *
 * Usage:
 *   import { appendReceipt, scanReceiptJournal } from "../../telemetry";
 *   const out = appendReceipt({ journal, checkpoint }, makeReceiptInput({...}));
 *   if (out.disposition !== "succeeded") { /* explicit typed failure *\/ }
 *
 * Owned by: tooling-engineer (scripts/ + src/modules scope per AGENTS.md).
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
// Cross-module import MUST target the state module's public index, never a
// private workflow path (module-ownership gate; contract BR-06 / CI-07).
import { atomicWrite } from "../state";

// ─────────────────────────────────────────────────────────────────────────────
// Closed vocabularies — verbatim from conformance-scenarios.v2.json (event names:
// v1's nineteen plus session.end, subagent.start and tool.batch)
// ─────────────────────────────────────────────────────────────────────────────

/** Public API id this module implements (runtime-boundary-contract.v1). */
export const RECEIPT_CONTRACT_VERSION = "guild.observability.v1";

export const RECEIPT_DISPOSITIONS = Object.freeze([
  "succeeded",
  "refused",
  "unsupported",
  "failed",
  "degraded",
] as const);
export type ReceiptDisposition = (typeof RECEIPT_DISPOSITIONS)[number];

export const OBSERVATION_STATES = Object.freeze([
  "checked_clean",
  "not_applicable",
  "not_observed",
  "observation_failed",
] as const);
export type ObservationState = (typeof OBSERVATION_STATES)[number];

export const RECEIPT_EVENT_NAMES = Object.freeze([
  "session.start",
  "prompt.submit",
  "tool.before",
  "tool.after",
  "context.compact",
  "task.dispatch",
  "task.collect",
  "run.resume",
  "run.stop",
  "session.end",
  "subagent.start",
  "tool.batch",
  "package.render",
  "package.install",
  "package.activate",
  "package.update",
  "runtime.verify",
  "receipt.append",
  "receipt.reconcile",
  "migration.shadow",
  "migration.cutover",
  "migration.rollback",
] as const);
export type ReceiptEventName = (typeof RECEIPT_EVENT_NAMES)[number];

export const RECEIPT_OUTCOME_TYPES = Object.freeze([
  "guild.lifecycle_outcome.v1",
  "guild.normalized_event_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.capability_outcome.v1",
  "guild.policy_outcome.v1",
  "guild.receipt_outcome.v1",
  "guild.reconciliation_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.version_compatibility_outcome.v1",
] as const);
export type ReceiptOutcomeType = (typeof RECEIPT_OUTCOME_TYPES)[number];

// ─────────────────────────────────────────────────────────────────────────────
// Record shape
// ─────────────────────────────────────────────────────────────────────────────

/** Version identities bound to every receipt (E-RECEIPT + acceptance 2). */
export interface ReceiptVersions {
  host_id: string;
  host_version: string;
  runtime_version: string;
  source_version: string;
  contract_version: string;
}

/** Inclusive sequence bounds an observation failure affects. */
export interface SequenceRange {
  from: number;
  to: number;
}

/** Caller-supplied receipt content. `sequence` is assigned by the journal. */
export interface ReceiptAppendInput {
  run_id: string;
  operation_id: string;
  correlation_id: string;
  event_id: string;
  causation_id: string | null;
  scenario_id: string | null;
  event_name: ReceiptEventName;
  outcome_type: ReceiptOutcomeType;
  disposition: ReceiptDisposition;
  observation_state: ObservationState;
  input_hash: string;
  output_hash: string | null;
  terminal: boolean;
  recorded_at: string;
  observed_at: string | null;
  versions: ReceiptVersions;
  affected_event_range: SequenceRange | null;
}

/** One durable, self-verifying journal record. */
export interface ReceiptRecordV1 extends ReceiptAppendInput {
  schema_version: "guild.receipt_record.v1";
  sequence: number;
  record_hash: string;
}

/**
 * Normalize caller input, filling the optional fields with their explicit
 * null defaults. Deliberately PERMISSIVE about values — validation happens in
 * `appendReceipt` so an invalid record produces a typed `invalid_record`
 * failure rather than a thrown exception at construction time.
 */
export function makeReceiptInput(
  input: Omit<ReceiptAppendInput, "causation_id" | "scenario_id" | "output_hash" | "observed_at" | "affected_event_range"> &
    Partial<Pick<ReceiptAppendInput, "causation_id" | "scenario_id" | "output_hash" | "observed_at" | "affected_event_range">>,
): ReceiptAppendInput {
  return {
    run_id: input.run_id,
    operation_id: input.operation_id,
    correlation_id: input.correlation_id,
    event_id: input.event_id,
    causation_id: input.causation_id ?? null,
    scenario_id: input.scenario_id ?? null,
    event_name: input.event_name,
    outcome_type: input.outcome_type,
    disposition: input.disposition,
    observation_state: input.observation_state,
    input_hash: input.input_hash,
    output_hash: input.output_hash ?? null,
    terminal: input.terminal,
    recorded_at: input.recorded_at,
    observed_at: input.observed_at ?? null,
    versions: input.versions,
    affected_event_range: input.affected_event_range ?? null,
  };
}

/** Deterministic, key-sorted JSON — the canonical form the hash is taken over. */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

function sha256(text: string): string {
  return `sha256:${crypto.createHash("sha256").update(text, "utf8").digest("hex")}`;
}

/**
 * Seal a record: attach `schema_version` and the integrity hash taken over the
 * canonical body (every field EXCEPT `record_hash` itself).
 *
 * Exported because reconciliation and recovery producers must be able to build
 * a verifiable record without going through the append path.
 */
export function sealReceiptRecord(input: ReceiptAppendInput & { sequence: number }): ReceiptRecordV1 {
  const body = {
    ...makeReceiptInput(input),
    schema_version: "guild.receipt_record.v1" as const,
    sequence: input.sequence,
  };
  return { ...body, record_hash: sha256(canonicalJson(body)) };
}

/** Recompute a record's hash and compare it to the stored one. */
export function verifyReceiptRecord(record: ReceiptRecordV1): boolean {
  const { record_hash, ...body } = record;
  return typeof record_hash === "string" && sha256(canonicalJson(body)) === record_hash;
}

// ─────────────────────────────────────────────────────────────────────────────
// Checkpoint
// ─────────────────────────────────────────────────────────────────────────────

export interface ReceiptCheckpointV1 {
  schema_version: "guild.receipt_checkpoint.v1";
  run_id: string;
  last_sequence: number;
  last_event_id: string | null;
  record_count: number;
  updated_at: string;
  contract_version: string;
}

/**
 * Full structural gate for a checkpoint.
 *
 * `schema_version` alone is NOT enough: a file carrying the right tag but a
 * missing `record_count`, a string `last_sequence`, or a forged
 * `contract_version` still parses, and treating it as a real checkpoint lets a
 * fabricated durability claim through the boundary (CI-05).
 */
export function isValidCheckpointShape(value: unknown): value is ReceiptCheckpointV1 {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  if (c.schema_version !== "guild.receipt_checkpoint.v1") return false;
  if (typeof c.run_id !== "string" || c.run_id.length === 0) return false;
  if (typeof c.last_sequence !== "number" || !Number.isInteger(c.last_sequence) || c.last_sequence < 0) return false;
  if (typeof c.record_count !== "number" || !Number.isInteger(c.record_count) || c.record_count < 0) return false;
  if (c.last_event_id !== null && (typeof c.last_event_id !== "string" || c.last_event_id.length === 0)) return false;
  if (typeof c.updated_at !== "string" || c.updated_at.length === 0) return false;
  if (typeof c.contract_version !== "string" || c.contract_version.length === 0) return false;
  return true;
}

/**
 * Three distinguishable outcomes. Collapsing `malformed` into `absent` hides the
 * difference between "no writer ever got here" and "a writer left damage", and
 * only the second one means the durable boundary was breached.
 */
export type CheckpointReadState = "absent" | "malformed" | "present";

export interface CheckpointReadResult {
  state: CheckpointReadState;
  checkpoint: ReceiptCheckpointV1 | null;
}

/** Read a checkpoint and say EXACTLY which of the three states it is in. */
export function readCheckpointState(
  checkpointPath: string,
  io: JournalIo = defaultJournalIo,
): CheckpointReadResult {
  const raw = io.readAll(checkpointPath);
  if (raw === null) return { state: "absent", checkpoint: null };
  // A zero-byte file is damage, not absence: something opened it and wrote nothing.
  if (raw.trim().length === 0) return { state: "malformed", checkpoint: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { state: "malformed", checkpoint: null };
  }
  if (!isValidCheckpointShape(parsed)) return { state: "malformed", checkpoint: null };
  return { state: "present", checkpoint: parsed };
}

/** Read a checkpoint, or null when absent/malformed (never a guessed value). */
export function readCheckpoint(
  checkpointPath: string,
  io: JournalIo = defaultJournalIo,
): ReceiptCheckpointV1 | null {
  return readCheckpointState(checkpointPath, io).checkpoint;
}

/**
 * Every concrete way an on-disk checkpoint can fail to describe the durable
 * journal beside it.
 *
 * `checkpoint_timestamp_mismatch` is the clock-free staleness test: the writer
 * sets `updated_at` to the `recorded_at` of the record it names, so a checkpoint
 * whose timestamp does not equal that record's is provably not the checkpoint
 * that record's append produced — no wall clock required.
 */
export type CheckpointAgreementCode =
  | "checkpoint_missing"
  | "checkpoint_malformed"
  | "checkpoint_run_mismatch"
  | "checkpoint_sequence_mismatch"
  | "checkpoint_count_mismatch"
  | "checkpoint_event_mismatch"
  | "checkpoint_timestamp_mismatch"
  | "checkpoint_contract_mismatch";

export interface CheckpointAgreement {
  code: CheckpointAgreementCode;
  /** What the authoritative side (the durable journal) says. */
  expected: string | number | null;
  /** What the disagreeing side (the checkpoint file) says. */
  actual: string | number | null;
}

/** Field-by-field checkpoint equality — the only sanctioned "same checkpoint". */
export function checkpointsIdentical(a: ReceiptCheckpointV1, b: ReceiptCheckpointV1): boolean {
  return (
    a.schema_version === b.schema_version &&
    a.run_id === b.run_id &&
    a.last_sequence === b.last_sequence &&
    a.last_event_id === b.last_event_id &&
    a.record_count === b.record_count &&
    a.updated_at === b.updated_at &&
    a.contract_version === b.contract_version
  );
}

/** The record a checkpoint names: the one carrying the highest sequence. */
export function highestSequenceRecord(records: ReceiptRecordV1[]): ReceiptRecordV1 | null {
  let best: ReceiptRecordV1 | null = null;
  for (const r of records) if (!best || r.sequence >= best.sequence) best = r;
  return best;
}

/**
 * Compare an on-disk checkpoint against the durable journal it claims to
 * describe. Shared by reconciliation and the debug bundle so both consumers
 * apply the SAME agreement test — MH-06-R1-B1 was only half-closed because they
 * did not (MH-06-R2-B3).
 */
export function compareCheckpointToJournal(
  read: CheckpointReadResult,
  scan: JournalScanResult,
  run_id: string,
): CheckpointAgreement[] {
  const journalLast = highestSequenceRecord(scan.records);

  if (read.state === "malformed") {
    return [{ code: "checkpoint_malformed", expected: run_id, actual: null }];
  }
  if (read.state === "absent" || read.checkpoint === null) {
    // Nothing durable and no checkpoint is the one coherent "nothing happened".
    if (scan.record_count === 0) return [];
    return [{ code: "checkpoint_missing", expected: scan.last_sequence, actual: null }];
  }

  const cp = read.checkpoint;
  const out: CheckpointAgreement[] = [];
  if (cp.run_id !== run_id) out.push({ code: "checkpoint_run_mismatch", expected: run_id, actual: cp.run_id });
  if (cp.contract_version !== RECEIPT_CONTRACT_VERSION) {
    out.push({ code: "checkpoint_contract_mismatch", expected: RECEIPT_CONTRACT_VERSION, actual: cp.contract_version });
  }
  if (cp.last_sequence !== scan.last_sequence) {
    out.push({ code: "checkpoint_sequence_mismatch", expected: scan.last_sequence, actual: cp.last_sequence });
  }
  if (cp.record_count !== scan.record_count) {
    out.push({ code: "checkpoint_count_mismatch", expected: scan.record_count, actual: cp.record_count });
  }
  if (cp.last_event_id !== (journalLast?.event_id ?? null)) {
    out.push({ code: "checkpoint_event_mismatch", expected: journalLast?.event_id ?? null, actual: cp.last_event_id });
  }
  if (journalLast && cp.updated_at !== journalLast.recorded_at) {
    out.push({ code: "checkpoint_timestamp_mismatch", expected: journalLast.recorded_at, actual: cp.updated_at });
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// IO seam — real fs by default, injectable so faults are testable
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A retained OS handle on ONE physical journal — the mechanical form of write
 * authority.
 *
 * A pathname can be repointed, replaced or given a second name at any moment; a
 * descriptor cannot. Everything the guarded transaction reads and writes goes
 * through this handle when the default IO seam is in use, so a rename of the
 * canonical parent redirects nothing, and the pinned `device`/`inode` make the
 * redirection DETECTABLE rather than merely unlikely.
 */
export interface JournalHandle {
  /** The canonical path this handle was opened through. */
  readonly path: string;
  /** The open descriptor pinning the physical file. */
  readonly fd: number;
  readonly device: number;
  readonly inode: number;
  /**
   * Whether this descriptor may be WRITTEN through. Pinning must never require
   * write permission — a journal this caller cannot write is still a journal
   * whose identity has to be held — so a read-only pin falls back to the path
   * for the write itself and the operation fails with its OWN errno rather than
   * being misreported as a moving name.
   */
  readonly writable: boolean;
  /**
   * Re-prove the retained exclusion domain INSIDE the call frame that performs
   * the mutation syscall, and THROW `JournalAuthorityDetachedError` when it is no
   * longer held (MH-06-R6-B2).
   *
   * Round 6 proved the domain one function call before each mutation, which left
   * the whole seam invocation — every wrapper, every scheduler slice, every
   * competing process — sitting between the proof and the write. The review put a
   * competing hard link in exactly that interval and the record still landed. A
   * gate the caller performs cannot close a window the caller does not occupy, so
   * the LAST proof belongs to the innermost implementation, immediately before
   * `write(2)` / `ftruncate(2)` / the checkpoint replacement.
   *
   * OPTIONAL, so any handle literal built outside this module still satisfies the
   * type and behaves exactly as it did before.
   */
  readonly guard?: ((stage: string) => void) | null;
}

/**
 * A descriptor value that pins NOTHING: the journal did not exist when authority
 * was acquired, so there is no inode to hold — but the mutation that is about to
 * create it still has to pass the gate. A binding carrying this fd offers only
 * `guard`, and every default seam falls back to the pathname for the IO itself.
 */
const UNPINNED_FD = -1;

/** Raised by `JournalHandle.guard` when the domain detached before a mutation. */
export class JournalAuthorityDetachedError extends Error {
  readonly failure: JournalIdentityFailure;
  constructor(failure: JournalIdentityFailure) {
    super(failure.message);
    this.name = "JournalAuthorityDetachedError";
    this.failure = failure;
  }
}

/**
 * The exact lock object an acquisition created, identified BY that acquisition
 * (MH-06-R6-B1).
 *
 * Round 6 took the lock and then `lstat`ed the pathname to learn what it had
 * taken. The review replaced the directory in between, and the replacement became
 * this caller's recorded identity: every later check agreed with it, the append
 * landed, and the release deleted the replacement holder's exclusion. An identity
 * sampled after the fact is not the identity of what was acquired — so the
 * primitive that creates the object is the only thing allowed to name it, and it
 * does so with no seam, no wrapper and no caller code in between.
 */
export interface JournalLockGrant {
  /** The pathname the lock was created at. */
  readonly path: string;
  /** Device/inode of the directory this call created. */
  readonly device: number;
  readonly inode: number;
  /**
   * A retained descriptor on that same directory, so the object stays reachable
   * as an OS reference rather than only as a name. `null` where a platform does
   * not permit opening a directory; the device/inode comparison still applies.
   */
  readonly fd: number | null;
}

/**
 * The out-of-band channel on which `defaultJournalIo.acquireLock` names what it
 * created, and the ONE acquisition invocation allowed to hear it.
 *
 * A seam wrapper that calls the default primitive and then returns a bare `true`
 * — discarding the grant — must not be able to erase the identity the default
 * captured, because that is the very trick MH-06-R6-B1 turns on. So the grant
 * travels beside the return value as well as in it. Round 8 parked it in a
 * module-level map keyed by the lock path, and A MAP OUTLIVES THE CALL THAT
 * FILLED IT: a wrapper could genuinely acquire through the primitive and then
 * answer `false`, leaving the grant behind for whoever asked next. Its own caller
 * was told `journal_lock_unavailable` while a later bare-`true` acquisition
 * claimed the abandoned identity, passed every lock check with it, appended
 * durably as sequence 2, and released a lock it had never taken (MH-06-R8-C1).
 *
 * The channel is therefore a WINDOW, not a store. It opens immediately before one
 * invocation of the acquiring primitive; it accepts a publication only from that
 * invocation, and only for the lock path that invocation was asked about; and it
 * closes the instant the invocation returns, however it returns. A grant nobody
 * claimed inside its own window is discarded rather than inherited, because
 * authority that outlives the call it was granted to is not authority — it is
 * residue. Nothing here reads a clock or a counter, so the scoping is structural
 * rather than time- or order-dependent.
 */
interface LockPublicationFrame {
  readonly lockPath: string;
  /** The frame this one suspended, so a re-entrant acquisition nests cleanly. */
  readonly outer: LockPublicationFrame | null;
  grant: JournalLockGrant | null;
  open: boolean;
}

let ACTIVE_LOCK_PUBLICATION: LockPublicationFrame | null = null;

/** Open the publication window for exactly one `acquireLock` invocation. */
function openLockPublication(lockPath: string): LockPublicationFrame {
  const frame: LockPublicationFrame = { lockPath, outer: ACTIVE_LOCK_PUBLICATION, grant: null, open: true };
  ACTIVE_LOCK_PUBLICATION = frame;
  return frame;
}

/**
 * Close it and hand back whatever that one invocation published. Nothing can
 * reach the grant afterwards, so an unclaimed one has exactly one owner: the
 * caller of this function, which must claim it or discard it.
 */
function closeLockPublication(frame: LockPublicationFrame): JournalLockGrant | null {
  frame.open = false;
  ACTIVE_LOCK_PUBLICATION = frame.outer;
  const grant = frame.grant;
  frame.grant = null;
  return grant;
}

/**
 * Hand the identity of a just-created lock to the acquisition that asked for it,
 * if one is asking. A publication with no open window for that path — a cleanup
 * helper, a release seam, a direct call, an acquisition reaching over to a
 * different journal's lock — names a real object, but it authorises nobody: its
 * only owner is whoever received the return value.
 */
function publishLockGrant(grant: JournalLockGrant): JournalLockGrant {
  const frame = ACTIVE_LOCK_PUBLICATION;
  if (frame === null || !frame.open || frame.lockPath !== grant.path) return grant;
  // One invocation that ran the primitive twice published twice; the earlier
  // object is not what this call ends up holding, so its descriptor goes now.
  const earlier = frame.grant;
  if (earlier !== null && earlier.fd !== null && earlier.fd !== grant.fd) closeQuietly(earlier.fd);
  frame.grant = grant;
  return grant;
}

export interface JournalIo {
  /**
   * Append EXACTLY `text` and make it durable (fsync). Throws on failure.
   *
   * `bound` is the retained handle for this journal when the caller holds one.
   * It is OPTIONAL and trailing so every existing two-parameter fake keeps
   * type-checking and keeps being called; a seam that ignores it simply writes
   * through the pathname, exactly as before.
   */
  appendLine(journalPath: string, text: string, bound?: JournalHandle | null): void;
  /** Full journal contents, or null when the file does not exist. */
  readAll(journalPath: string, bound?: JournalHandle | null): string | null;
  /**
   * Atomically replace the checkpoint file. Throws on failure.
   *
   * `bound` is the retained authority for this transaction, carried in on the
   * same OPTIONAL trailing convention the journal methods use — so every existing
   * two-parameter fake keeps type-checking and keeps firing. The default seam
   * uses it for one thing: the pre-mutation gate, immediately before the
   * replacement (MH-06-R6-B2 / MH-06-R6-B3).
   */
  writeCheckpoint(checkpointPath: string, content: string, bound?: JournalHandle | null): void;
  /** Shrink the journal to `size` bytes. Throws on failure. */
  truncate(journalPath: string, size: number, bound?: JournalHandle | null): void;
  /**
   * ATOMICALLY take the cross-process lock. Truthy when this caller now holds it,
   * `false` when another holder has it. Throws only on a real IO fault (which
   * must fail the operation closed, not be read as "not held").
   *
   * The default primitive returns a `JournalLockGrant` — the identity of the
   * object it just created — because an identity sampled after the call returns
   * is the identity of whatever is there NOW, not of what was acquired
   * (MH-06-R6-B1).
   *
   * A bare `true` still type-checks, and it still works for the wrapper that
   * calls the default primitive and throws the returned grant away, because that
   * primitive ALSO published the identity out of band — to THIS call, for the
   * duration of THIS call (MH-06-R8-C1). What a bare `true` cannot do is stand
   * alone. An acquisition that neither returns a grant nor publishes one of its
   * own named no object, and the name it was given cannot be asked afterwards —
   * the answer would be whatever is there now, which is exactly the substitution
   * MH-06-R6-B1 turns on. Such an acquisition fails closed before any mutation,
   * and the object at that name is left alone rather than deleted
   * (MH-06-R7-NB1).
   *
   * Optional so existing `JournalIo` fakes keep type-checking; the default
   * implementation is used whenever a seam does not supply one.
   */
  acquireLock?(lockPath: string): boolean | JournalLockGrant;
  /** Release a lock this caller holds. Must not throw when it is already gone. */
  releaseLock?(lockPath: string): void;
}

/** Write every byte of `text`, looping over a short write. */
function writeAllSync(fd: number, text: string): void {
  const buf = Buffer.from(text, "utf8");
  let written = 0;
  while (written < buf.length) {
    written += fs.writeSync(fd, buf, written, buf.length - written);
  }
}

/** Read the whole file behind a descriptor, from absolute offset 0. */
function readAllSync(fd: number): string {
  const size = fs.fstatSync(fd).size;
  if (size === 0) return "";
  const buf = Buffer.allocUnsafe(size);
  let read = 0;
  while (read < size) {
    const n = fs.readSync(fd, buf, read, size - read, read);
    if (n <= 0) break;
    read += n;
  }
  return buf.subarray(0, read).toString("utf8");
}

export const defaultJournalIo: JournalIo = {
  appendLine(journalPath, text, bound) {
    // THE LAST PROOF, IN THE SYSCALL'S OWN FRAME (MH-06-R6-B2). Nothing — no seam
    // wrapper, no competing process scheduled in between — can occupy the gap
    // between this line and the write below.
    bound?.guard?.("immediately before the append syscall");
    // A retained handle is opened O_APPEND, so this write lands at the end of the
    // PHYSICAL file the lock names — a rename of the parent cannot redirect it.
    if (bound && bound.writable && bound.fd >= 0) {
      writeAllSync(bound.fd, text);
      fs.fsyncSync(bound.fd);
      return;
    }
    fs.mkdirSync(path.dirname(journalPath), { recursive: true });
    const fd = fs.openSync(journalPath, "a");
    try {
      fs.writeSync(fd, text, null, "utf8");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  },
  readAll(journalPath, bound) {
    if (bound && bound.fd >= 0) {
      try {
        return readAllSync(bound.fd);
      } catch {
        return null;
      }
    }
    try {
      return fs.readFileSync(journalPath, "utf8");
    } catch {
      return null;
    }
  },
  writeCheckpoint(checkpointPath, content, bound) {
    // The checkpoint is the durability claim made visible, and it need not live
    // beside the journal — so the domain that covers ITS parent is re-proved here,
    // in the frame that replaces it (MH-06-R6-B2 / MH-06-R6-B3).
    bound?.guard?.("immediately before the checkpoint replacement");
    atomicWrite(checkpointPath, content);
  },
  truncate(journalPath, size, bound) {
    // A truncation is destructive and irreversible; its gate is in this frame.
    bound?.guard?.("immediately before the truncation syscall");
    if (bound && bound.writable && bound.fd >= 0) {
      fs.ftruncateSync(bound.fd, size);
      return;
    }
    fs.truncateSync(journalPath, size);
  },
  // `mkdir` is the portable atomic test-and-set: it either creates the
  // directory or fails EEXIST, with no window in between. `open(O_CREAT|O_EXCL)`
  // has the same guarantee locally but is famously unreliable over NFS, and
  // Guild journals can live on a shared volume.
  acquireLock(lockPath) {
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    try {
      fs.mkdirSync(lockPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw err;
    }
    // IDENTITY IS PART OF THE ACQUISITION (MH-06-R6-B1). The directory that
    // exists at this instant exists BECAUSE the `mkdir` above created it, so it
    // is named here — with nothing between — rather than looked up later by
    // whoever wanted to know what was taken. The descriptor is retained too, so
    // the object survives as an OS reference and not only as a name.
    let fd: number | null = null;
    try {
      fd = fs.openSync(lockPath, "r");
    } catch {
      fd = null; // platforms that refuse to open a directory keep dev/inode only
    }
    const stat = fd !== null ? fstatOrNull(fd) : lstatOrNull(lockPath);
    if (stat === null || !stat.isDirectory()) {
      if (fd !== null) closeQuietly(fd);
      throw new Error(
        `journal lock at ${lockPath} could not be identified immediately after it was created — ` +
          "refusing to hold an exclusion this writer cannot name",
      );
    }
    return publishLockGrant({ path: lockPath, device: stat.dev, inode: stat.ino, fd });
  },
  releaseLock(lockPath) {
    try {
      fs.rmdirSync(lockPath);
    } catch {
      /* already released — releasing twice is not an error */
    }
  },
};

export interface JournalPaths {
  journal: string;
  checkpoint: string;
}

/**
 * Bounded so a symlink cycle cannot spin. No real journal path is 32 links deep,
 * and one that is has a defect of its own — it gets a deterministic answer here,
 * never a hang.
 */
const CANONICAL_PATH_MAX_LINK_HOPS = 32;

function realpathOrNull(target: string): string | null {
  try {
    // `.native` resolves symlinks AND returns the on-disk spelling, so a
    // case-variant name on a case-insensitive volume lands on one identity.
    return (fs.realpathSync.native ?? fs.realpathSync)(target);
  } catch {
    return null;
  }
}

function readlinkOrNull(target: string): string | null {
  try {
    return fs.readlinkSync(target);
  } catch {
    return null;
  }
}

/**
 * The single canonical name of a journal — the identity everything about that
 * journal is keyed to.
 *
 * One file can be named many ways: relative or absolute, with `.` / `..` / `//`
 * segments, through a symlinked directory, through a symlink to the file itself,
 * or (on a case-insensitive volume) with different case. Every one of those must
 * produce the SAME identity, or two writers holding "the" lock for one journal is
 * a legal state.
 *
 * The derivation is: resolve to absolute, then `realpath` the longest existing
 * prefix and re-attach the segments that do not exist yet. A dangling symlink is
 * followed by hand, because a symlink to a not-yet-created journal still names
 * that journal. The unresolved segments are plain names, so creating them later
 * cannot change the answer — the derivation is stable over time, which matters:
 * a lock identity that changed the moment the journal was created would partition
 * the first writer from every later one.
 *
 * Never throws and reads no clock; an unresolvable path degrades to
 * `path.resolve`, which is still deterministic.
 */
export function canonicalJournalPath(journalPath: string): string {
  let current = path.resolve(journalPath);
  for (let hop = 0; hop < CANONICAL_PATH_MAX_LINK_HOPS; hop += 1) {
    const real = realpathOrNull(current);
    if (real !== null) return real;

    const link = readlinkOrNull(current);
    if (link !== null) {
      // A dangling symlink: resolve its target relative to the link's directory.
      const next = path.resolve(path.dirname(current), link);
      if (next === current) return current; // self-referential link
      current = next;
      continue;
    }

    const parent = path.dirname(current);
    if (parent === current) return current; // reached the root
    return path.join(canonicalJournalPath(parent), path.basename(current));
  }
  return current;
}

/**
 * Why a journal has no single lock identity.
 *
 * `journal_identity_ambiguous` — the physical file has MORE THAN ONE name (hard
 * links). Every name canonicalizes to itself, so a path-keyed lock gives each one
 * its own exclusion and neither excludes the other. No portable primitive keys a
 * lock to `(device, inode)`: a lock beside the canonical path partitions the
 * moment the links live in different directories, and a machine-global lock root
 * stops working the moment the journal lives on a shared volume. There is no
 * correct single answer, so the honest one is to refuse — before any durable
 * claim — rather than to invent one.
 *
 * `journal_identity_unstable` — the canonical name does not hold still, or does
 * not name a lockable regular file: a parent symlink was repointed, a symlink
 * appeared at the canonical name, or the physical file behind it was replaced.
 * Binding write authority to something that moves is how an append lands in a
 * journal whose own lock is held by somebody else.
 */
export type JournalIdentityFailureCode = "journal_identity_ambiguous" | "journal_identity_unstable";

export interface JournalIdentityFailure {
  code: JournalIdentityFailureCode;
  message: string;
}

/**
 * The physical journal an operation is authorised over: one canonical name, one
 * lock derived from it, and the filesystem identity of the file behind it.
 *
 * `device`/`inode` are null when the journal does not exist yet — that is a legal
 * state (the first writer creates it), and the canonical name is stable across
 * creation because its unresolved tail is a plain name under a fully resolved
 * parent. `links` is the hard-link count that made the identity admissible.
 */
export interface JournalIdentity {
  path: string;
  lock: string;
  device: number | null;
  inode: number | null;
  links: number | null;
}

export type JournalIdentityResult =
  | { ok: true; identity: JournalIdentity; failure: null }
  | { ok: false; identity: null; failure: JournalIdentityFailure };

/** Thrown by `journalLockPath` when a journal has no single lock identity. */
export class JournalIdentityError extends Error {
  readonly code: JournalIdentityFailureCode;
  constructor(failure: JournalIdentityFailure) {
    super(failure.message);
    this.name = "JournalIdentityError";
    this.code = failure.code;
  }
}

function lstatOrNull(target: string): fs.Stats | null {
  try {
    return fs.lstatSync(target);
  } catch {
    return null;
  }
}

/**
 * Resolve the PHYSICAL journal an operation may lock and write, or say exactly
 * why it cannot be resolved. Never throws, reads no clock.
 *
 * Three things are established, in this order:
 *
 *   1. the canonical name is a FIXED POINT — canonicalizing it again lands on
 *      itself. A name that resolves further on the second pass is a name that
 *      moved between the two derivations, and locking it would be locking a
 *      guess;
 *   2. the canonical name is not a symlink and is a regular file (or does not
 *      exist yet) — a symlink at the canonical name is another indirection that
 *      can be repointed after the lock is taken;
 *   3. the physical file has exactly ONE name. `nlink > 1` is refused, because a
 *      path-keyed advisory lock cannot serialise two names for one inode and
 *      pretending otherwise is what let two writers both report durable success.
 *
 * `appendReceipt`, `repairTornTail` and a durable reconciliation repair all call
 * this BEFORE taking the lock and again UNDER it; the append calls it once more
 * before it reports success.
 */
export function resolveJournalIdentity(journalPath: string): JournalIdentityResult {
  const refuse = (code: JournalIdentityFailureCode, message: string): JournalIdentityResult => ({
    ok: false,
    identity: null,
    failure: { code, message },
  });

  const canonical = canonicalJournalPath(journalPath);
  if (canonicalJournalPath(canonical) !== canonical) {
    return refuse(
      "journal_identity_unstable",
      `journal path "${journalPath}" canonicalizes to "${canonical}", which itself resolves further — ` +
        "the name is moving and cannot be bound to a lock",
    );
  }

  const stat = lstatOrNull(canonical);
  if (stat === null) {
    // Not created yet. The unresolved tail is a plain name under a fully resolved
    // parent, so the identity a writer computes now is the identity every later
    // writer computes — creating the file cannot change the answer.
    return { ok: true, identity: { path: canonical, lock: `${canonical}.lock`, device: null, inode: null, links: null }, failure: null };
  }
  if (stat.isSymbolicLink()) {
    return refuse(
      "journal_identity_unstable",
      `a symlink appeared at the canonical journal name "${canonical}" after it was resolved`,
    );
  }
  if (!stat.isFile()) {
    return refuse(
      "journal_identity_unstable",
      `canonical journal name "${canonical}" does not name a regular file`,
    );
  }
  if (stat.nlink > 1) {
    return refuse(
      "journal_identity_ambiguous",
      `journal at "${canonical}" is one physical file with ${stat.nlink} names (hard links) — ` +
        "a path-keyed lock cannot serialise writers that name it differently, so this operation is refused " +
        "(remove the extra link, or give each producer its own journal)",
    );
  }
  return {
    ok: true,
    identity: { path: canonical, lock: `${canonical}.lock`, device: stat.dev, inode: stat.ino, links: stat.nlink },
    failure: null,
  };
}

/**
 * Compare the identity a lock was taken over against the identity the caller's
 * path resolves to NOW. Returns the drift, or null when they are the same file.
 *
 * A null `inode` on the LOCKED side means the journal did not exist when the lock
 * was taken, so any file that has since appeared at that canonical name appeared
 * under our exclusion and is ours. The reverse — a locked inode that is now gone
 * or different — means the file we were authorised over was replaced.
 *
 * Exported so the append path and the reconciliation repair path apply the SAME
 * test. Two copies of this rule would drift apart, and the one that drifted would
 * be the one holding a lock over the wrong file.
 */
export function journalIdentityDrift(locked: JournalIdentity, current: JournalIdentity): string | null {
  if (current.path !== locked.path) {
    return (
      `the journal path now resolves to "${current.path}" while the lock is held on "${locked.path}" — ` +
      "refusing to write to a destination this writer does not hold"
    );
  }
  if (locked.inode !== null && (current.inode !== locked.inode || current.device !== locked.device)) {
    return (
      `the journal at "${locked.path}" was replaced under the lock ` +
      `(device/inode ${locked.device}/${locked.inode} → ${current.device}/${current.inode})`
    );
  }
  return null;
}

/**
 * Where the append/repair transaction serialises — DERIVED from the journal, never
 * supplied by the caller.
 *
 * `JournalPaths` deliberately carries no `lock` field. Round 3 found that a
 * caller-selected lock path partitions serialisation: twelve processes alternating
 * two legal overrides for one journal duplicated a sequence, left the journal
 * `order_violation`, and returned nine `durable: true` successes. A journal has
 * exactly one lock because it has exactly one canonical name.
 *
 * THROWS `JournalIdentityError` when the journal has no single lock identity.
 * Round 4 called this function on two hard links to one inode and got two lock
 * paths back, then held both at once. A function that cannot give a correct answer
 * must not give a wrong one, so this one refuses instead of returning a lock that
 * excludes nobody. Workflow paths use the non-throwing `resolveJournalIdentity`
 * and turn the same refusal into a typed failure.
 */
export function journalLockPath(paths: JournalPaths): string {
  const resolved = resolveJournalIdentity(paths.journal);
  if (!resolved.ok) throw new JournalIdentityError(resolved.failure);
  return resolved.identity.lock;
}

/** How long a writer waits for a contended journal before failing closed. */
export const JOURNAL_LOCK_MAX_ATTEMPTS = 600;
export const JOURNAL_LOCK_WAIT_MS = 20;

export interface JournalLockOptions {
  lock_max_attempts?: number;
  lock_wait_ms?: number;
}

/**
 * Sleep synchronously without reading a clock into any output. `Atomics.wait`
 * on a never-signalled SharedArrayBuffer is the only portable synchronous sleep
 * in Node; busy-spinning would burn a core per contending writer.
 */
function sleepSync(ms: number): void {
  if (ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export type LockFailureCode = "journal_lock_unavailable" | "journal_lock_failed";

export interface LockFailure {
  code: LockFailureCode;
  message: string;
}

/**
 * What an acquisition attempt yielded: the object it created, or why it did not.
 *
 * The two states are exclusive BY TYPE. There is no "held, but unnamed" value to
 * fall through with, so no caller can reach a mutation holding a lock it cannot
 * identify — round 7 recorded exactly that as `grant: null` and treated it as a
 * successful acquisition (MH-06-R7-NB1).
 */
type JournalLockAcquisition =
  | { grant: JournalLockGrant; failure: null }
  | { grant: null; failure: LockFailure };

/** Let go of a grant nobody retained, so a descriptor cannot outlive its use. */
function discardLockGrant(grant: JournalLockGrant | null): void {
  if (grant && grant.fd !== null) closeQuietly(grant.fd);
}

function lockRefusal(code: LockFailureCode, message: string): JournalLockAcquisition {
  return { grant: null, failure: { code, message } };
}

/**
 * The `JournalLockGrant` a seam actually returned, or null when what came back is
 * not one.
 *
 * Nothing here touches the filesystem. The identity has to come OUT of the
 * acquiring primitive, so a claim that is missing or malformed is rejected rather
 * than completed from an `lstat` of the pathname — that lookup would name
 * whatever occupies the name now, which is the substitution itself.
 */
function asLockGrant(value: boolean | JournalLockGrant, lockPath: string): JournalLockGrant | null {
  if (typeof value !== "object" || value === null) return null;
  const claim = value as Partial<JournalLockGrant>;
  if (claim.path !== lockPath) return null;
  if (typeof claim.device !== "number" || !Number.isFinite(claim.device)) return null;
  if (typeof claim.inode !== "number" || !Number.isFinite(claim.inode)) return null;
  if (claim.fd !== null && (typeof claim.fd !== "number" || !Number.isInteger(claim.fd) || claim.fd < 0)) return null;
  return {
    path: claim.path,
    device: claim.device,
    inode: claim.inode,
    fd: typeof claim.fd === "number" ? claim.fd : null,
  };
}

/** Do two grants name the same object? */
function sameLockObject(a: JournalLockGrant, b: JournalLockGrant): boolean {
  return a === b || (a.path === b.path && a.device === b.device && a.inode === b.inode);
}

/**
 * Close a duplicate grant's OWN descriptor without ever closing the retained
 * one's. A wrapper that copies a grant carries the same fd NUMBER, and closing it
 * would hand the OS a descriptor this transaction is still using.
 */
function discardDuplicateGrant(candidate: JournalLockGrant | null, retained: JournalLockGrant): void {
  if (candidate === null || candidate === retained) return;
  if (candidate.fd !== null && candidate.fd !== retained.fd) closeQuietly(candidate.fd);
}

/**
 * Take the journal lock, retrying a BOUNDED number of times, and RETURN THE
 * IDENTITY OF WHAT WAS TAKEN.
 *
 * The identity is whatever the acquiring primitive produced — never a later
 * observation of the pathname, which is the substitution MH-06-R6-B1 exploited.
 * The default primitive's out-of-band publication is authoritative when there is
 * one, because it was written inside the frame that ran the `mkdir` with no seam
 * in between; a wrapper may pass that same grant back, or discard it, but it may
 * not contradict it — and it may not bequeath it. The publication belongs to the
 * ONE invocation that produced it, so an attempt that ends in a refusal takes its
 * grant with it instead of leaving it for the next attempt or the next call
 * entirely (MH-06-R8-C1). A seam that never called the default primitive is
 * believed about the object it returns, since it IS the primitive.
 *
 * An acquisition that reports success and produces neither is refused
 * (MH-06-R7-NB1). Round 7 recorded that case as an identity of `null` and let the
 * transaction run with the lock checks switched off; there is no honest identity
 * to record, so there is no acquisition to hand back.
 */
function acquireJournalLockHeld(
  lockPath: string,
  io: JournalIo,
  options: JournalLockOptions,
): JournalLockAcquisition {
  const acquire = io.acquireLock ?? defaultJournalIo.acquireLock!;
  const attempts = Math.max(1, options.lock_max_attempts ?? JOURNAL_LOCK_MAX_ATTEMPTS);
  const wait = Math.max(0, options.lock_wait_ms ?? JOURNAL_LOCK_WAIT_MS);

  for (let i = 0; i < attempts; i += 1) {
    // ONE INVOCATION, ONE WINDOW (MH-06-R8-C1). The primitive may hand its grant
    // out of band only to the call that ran it, and only until that call returns,
    // so no attempt can inherit the identity another attempt was given.
    const publication = openLockPublication(lockPath);
    let got: boolean | JournalLockGrant;
    try {
      got = acquire(lockPath);
    } catch (err) {
      // A real IO fault on the lock itself is a durability failure, not a
      // reason to proceed unguarded.
      discardLockGrant(closeLockPublication(publication));
      return lockRefusal(
        "journal_lock_failed",
        `journal lock could not be evaluated at ${lockPath}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    const published = closeLockPublication(publication);
    if (got) {
      const returned = asLockGrant(got, lockPath);
      if (published !== null) {
        if (returned !== null && !sameLockObject(returned, published)) {
          // The seam called the default primitive and then named a DIFFERENT
          // object. One of those two is not what this call holds, and there is no
          // way to tell which, so neither is adopted and the name is left alone.
          discardDuplicateGrant(returned, published);
          discardLockGrant(published);
          return lockRefusal(
            "journal_lock_failed",
            `the acquisition of the journal lock at ${lockPath} returned a lock object that is not the one its own ` +
              "primitive created for this call — refusing to hold an exclusion whose identity the acquisition disputes",
          );
        }
        discardDuplicateGrant(returned, published);
        return { grant: published, failure: null };
      }
      if (returned !== null) return { grant: returned, failure: null };
      // HELD, BUT UNNAMED (MH-06-R7-NB1). Round 7 carried this on as `grant: null`
      // and read it as "an injected seam, skip the lock checks": the append and
      // the checkpoint landed under a directory this writer never created, and
      // the release then deleted it by pathname. The pathname cannot be consulted
      // to recover what was taken — it answers with whatever is there now — so
      // the only sound move is to refuse and to touch nothing at that name.
      return lockRefusal(
        "journal_lock_failed",
        `the journal lock at ${lockPath} was reported as taken by an acquisition that named no lock object — ` +
          "refusing to mutate under an exclusion this writer cannot identify, and leaving that lock in place " +
          "rather than deleting an object it cannot recognise as its own",
      );
    }
    // A REFUSED ACQUISITION AUTHORISES NOTHING (MH-06-R8-C1). Round 8's wrapper
    // really did take the lock through the default primitive and then answered
    // `false`: the grant stayed published, and the next bare-`true` acquisition —
    // one retry later, or one whole call later — claimed it, mutated durably and
    // released a lock it never took. So the publication dies here with the call
    // that produced it. Only the DESCRIPTOR is let go: the object at that name is
    // the seam's own doing and is left exactly where it is, because deleting a
    // lock this writer cannot claim to hold is how two writers come to share one
    // journal.
    discardLockGrant(published);
    if (i < attempts - 1) sleepSync(wait);
  }
  return lockRefusal(
    "journal_lock_unavailable",
    `journal lock at ${lockPath} is held by another writer after ${attempts} attempts — ` +
      "refusing to append without exclusive access (remove the lock only after confirming no writer is live)",
  );
}

/**
 * Take the journal lock, retrying a BOUNDED number of times.
 *
 * Returns `null` when the lock is HELD by this caller, or the typed reason it
 * could not be taken. Never returns "probably fine": a caller that cannot prove
 * exclusive access must fail closed.
 *
 * This boolean-shaped entry point retains no identity, so it releases the grant's
 * descriptor immediately; `acquireJournalAuthority` is the path that HOLDS one.
 * It still requires the acquisition to HAVE produced one, because a caller told
 * "held" about an object nobody can name goes on to release it by pathname —
 * which is how a replacement holder's exclusion gets deleted (MH-06-R7-NB1).
 */
export function acquireJournalLock(
  lockPath: string,
  io: JournalIo = defaultJournalIo,
  options: JournalLockOptions = {},
): LockFailure | null {
  const held = acquireJournalLockHeld(lockPath, io, options);
  discardLockGrant(held.grant);
  return held.failure;
}

/** Release the journal lock. Never throws. */
export function releaseJournalLock(lockPath: string, io: JournalIo = defaultJournalIo): void {
  const release = io.releaseLock ?? defaultJournalIo.releaseLock!;
  // Nothing to drain here: a publication never outlives the acquisition call it
  // was made to, so no grant for this path can be sitting around waiting to be
  // inherited by — or cleaned up on behalf of — anybody else (MH-06-R8-C1).
  try {
    release(lockPath);
  } catch {
    /* releasing must never mask the outcome of the guarded transaction */
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Retained authority — the exclusion domain HELD, not merely checked
// ─────────────────────────────────────────────────────────────────────────────

function statOrNull(target: string): fs.Stats | null {
  try {
    return fs.statSync(target);
  } catch {
    return null;
  }
}

function fstatOrNull(fd: number): fs.Stats | null {
  try {
    return fs.fstatSync(fd);
  } catch {
    return null;
  }
}

function closeQuietly(fd: number): void {
  try {
    fs.closeSync(fd);
  } catch {
    /* a descriptor that cannot be closed is already unusable */
  }
}

/** What the transaction is going to do to the journal it pins. */
export type JournalAccess = "append" | "truncate" | "read";

/**
 * `a+` is mandatory for the append path: O_APPEND makes every write land at the
 * end of the PHYSICAL file, so two writers can never overwrite each other's
 * bytes even if the advisory lock is broken by hand.
 */
const JOURNAL_ACCESS_FLAGS: Record<JournalAccess, string> = {
  append: "a+",
  truncate: "r+",
  read: "r",
};

export type JournalAuthorityFailureCode = JournalIdentityFailureCode | LockFailureCode;

export interface JournalAuthorityFailure {
  code: JournalAuthorityFailureCode;
  message: string;
}

/**
 * Exclusive, physically bound authority over one journal, held from acquisition
 * to release.
 *
 * Round 5 established the identity under the lock and then performed every
 * mutation through the caller's pathname, which is a name somebody else can
 * repoint. This object is the answer: it PINS the journal with a descriptor,
 * remembers the identity of the lock object the acquisition itself produced, of
 * the directory holding both, and of the checkpoint's own parent when that is
 * somewhere else, and offers one predicate — `verify` — that must be re-proved
 * before every mutation and before any durable or clean-close claim.
 *
 * `verify` is ALSO carried into the IO seam by `bind`, as `JournalHandle.guard`,
 * so the final proof runs in the frame that performs the syscall instead of one
 * call earlier (MH-06-R6-B2). Both gates are kept on purpose: the caller's gate
 * fixes the ORDER of refusals (identity denial outranks `repair_not_permitted`)
 * and covers seams that ignore the binding, while the seam's gate closes the
 * interval the caller cannot occupy.
 */
export interface RetainedJournalAuthority {
  /** The physical journal and the lock derived from it. */
  readonly identity: JournalIdentity;
  /** The pinned descriptor, or null while the journal does not exist yet. */
  readonly handle: JournalHandle | null;
  /**
   * An IO seam whose journal reads and writes carry the retained handle. A fake
   * that ignores the extra argument behaves exactly as it did before.
   */
  bind(io: JournalIo): JournalIo;
  /**
   * Re-prove the binding. Returns the typed loss, or null while authority is
   * still held. `stage` names the mutation the caller was about to perform, so a
   * failure says WHICH boundary refused.
   */
  verify(stage: string): JournalIdentityFailure | null;
  /**
   * Pin a journal that the first append has just created, then `verify`. A
   * journal that still does not exist is not an error — the append seam may be a
   * fake — and the append verification catches that on its own.
   */
  adopt(stage: string): JournalIdentityFailure | null;
  /** Close the handle, and release the lock ONLY if it is still the one held. */
  release(): void;
}

export type JournalAuthorityResult =
  | { ok: true; authority: RetainedJournalAuthority; identity: JournalIdentity; failure: null }
  | { ok: false; authority: null; identity: JournalIdentity | null; failure: JournalAuthorityFailure };

/**
 * Resolve the physical journal, take its lock, and PIN both for the duration of
 * the transaction. Never throws.
 *
 * The order matters and is the whole point: identity is resolved before the lock
 * (a lock is only exclusive over a resource it names uniquely), the lock is taken
 * AND NAMES ITSELF as it is taken, and only then is the physical file opened and
 * the rest of the exclusion domain recorded — so everything the caller does
 * afterwards is measured against what it actually holds rather than against what
 * a pathname currently means.
 *
 * `checkpointPath` is optional because not every transaction writes one: an
 * append and a durable repair do, a torn-tail repair does not. When it is given
 * and its parent is not the journal's, that directory joins the domain
 * (MH-06-R6-B3).
 *
 * On failure the lock is released before returning — unless the object at that
 * name is no longer the one this call created, in which case it is left alone —
 * so a refusal never wedges the journal for the next writer and never deletes a
 * stranger's exclusion.
 */
export function acquireJournalAuthority(
  journalPath: string,
  io: JournalIo = defaultJournalIo,
  lockOptions: JournalLockOptions = {},
  access: JournalAccess = "read",
  checkpointPath: string | null = null,
): JournalAuthorityResult {
  const resolved = resolveJournalIdentity(journalPath);
  if (!resolved.ok) return { ok: false, authority: null, identity: null, failure: resolved.failure };
  const identity = resolved.identity;

  const acquisition = acquireJournalLockHeld(identity.lock, io, lockOptions);
  if (acquisition.failure !== null) return { ok: false, authority: null, identity, failure: acquisition.failure };

  // The exclusion domain. The lock is the object the ACQUISITION named — round 6
  // sampled the pathname afterwards and adopted whatever replacement was sitting
  // there (MH-06-R6-B1). Reaching this line means such an object exists: an
  // acquisition that named none is a refusal above, not a grant of `null` that
  // silently turns the lock checks off (MH-06-R7-NB1).
  const grant: JournalLockGrant = acquisition.grant;
  const journalParent = path.dirname(identity.path);
  const parentStat = statOrNull(journalParent);
  const parentDevice = parentStat !== null ? parentStat.dev : null;
  const parentInode = parentStat !== null ? parentStat.ino : null;

  // THE CHECKPOINT'S OWN PARENT (MH-06-R6-B3). An append and a durable repair both
  // replace a checkpoint FILE, and nothing requires it to sit beside the journal.
  // Round 6 pinned only the journal's parent, so a caller that put its checkpoint
  // elsewhere could have that directory replaced and still be told the repair was
  // written, re-read and verified. When the checkpoint parent differs, it is held
  // in its own right — by descriptor where the platform allows one, and by
  // device/inode everywhere.
  //
  // The directory to hold is the one the WRITE lands in: `atomicWrite` creates a
  // temp file in `dirname(checkpointPath)` and `rename(2)`s it onto the name, so
  // it is the link's own directory that receives the bytes — a symlink AT the
  // checkpoint name is replaced, never followed. Canonicalizing the whole path
  // instead would pin a symlink TARGET's parent and hold the wrong directory.
  const checkpointParentPath = checkpointPath === null ? null : canonicalJournalPath(path.dirname(checkpointPath));
  const checkpointCanonical =
    checkpointParentPath === null || checkpointPath === null
      ? null
      : path.join(checkpointParentPath, path.basename(checkpointPath));
  const checkpointParent =
    checkpointParentPath === null || checkpointParentPath === journalParent ? null : checkpointParentPath;
  let checkpointParentPin: { device: number; inode: number; fd: number | null } | null = null;

  let handle: JournalHandle | null = null;
  let released = false;

  const unstable = (message: string): JournalIdentityFailure => ({ code: "journal_identity_unstable", message });
  const ambiguous = (message: string): JournalIdentityFailure => ({ code: "journal_identity_ambiguous", message });

  /** Pin the physical journal, if it exists yet. */
  const pin = (): JournalIdentityFailure | null => {
    const present = lstatOrNull(identity.path);
    if (present === null) return null; // the first writer creates it; nothing to pin
    if (present.isSymbolicLink() || !present.isFile()) {
      return unstable(`canonical journal name "${identity.path}" no longer names a regular file`);
    }
    let fd: number | null = null;
    let writable = false;
    try {
      fd = fs.openSync(identity.path, JOURNAL_ACCESS_FLAGS[access]);
      writable = access !== "read";
    } catch {
      fd = null;
    }
    if (fd === null) {
      // Pinning is about IDENTITY, not permission. A journal this caller may not
      // write is still pinned read-only, so the write fails with its own errno
      // (`journal_append_failed` / `repair_failed`) instead of being reported as
      // an unstable name.
      try {
        fd = fs.openSync(identity.path, "r");
        writable = false;
      } catch (err) {
        return unstable(
          `the journal at "${identity.path}" could not be opened for ${access}: ` +
            `${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    const st = fstatOrNull(fd);
    if (st === null || st.dev !== present.dev || st.ino !== present.ino) {
      closeQuietly(fd);
      return unstable(`the journal at "${identity.path}" was replaced while it was being opened`);
    }
    if (st.nlink > 1) {
      closeQuietly(fd);
      return ambiguous(
        `journal at "${identity.path}" is one physical file with ${st.nlink} names (hard links) — ` +
          "a path-keyed lock cannot serialise writers that name it differently, so this operation is refused",
      );
    }
    handle = { path: identity.path, fd, device: st.dev, inode: st.ino, writable };
    return null;
  };

  /**
   * Pin the checkpoint's own parent, once it exists. A directory that is not
   * there yet is not an error — `atomicWrite` creates it — and the first `verify`
   * that sees it adopts it, exactly as the journal's own pin is adopted after the
   * first append creates the file.
   */
  const pinCheckpointParent = (): void => {
    if (checkpointParent === null || checkpointParentPin !== null) return;
    let fd: number | null = null;
    try {
      fd = fs.openSync(checkpointParent, "r");
    } catch {
      fd = null; // platforms that refuse to open a directory keep dev/inode only
    }
    const st = fd !== null ? fstatOrNull(fd) : statOrNull(checkpointParent);
    if (st === null || !st.isDirectory()) {
      if (fd !== null) closeQuietly(fd);
      return;
    }
    checkpointParentPin = { device: st.dev, inode: st.ino, fd };
  };

  const verify = (stage: string): JournalIdentityFailure | null => {
    // 1. The descriptor still names the file it pinned, and that file still has
    //    exactly ONE name. This is the link-count race, caught by the handle
    //    itself rather than by re-reading a pathname.
    if (handle !== null) {
      const st = fstatOrNull(handle.fd);
      if (st === null) {
        return unstable(`the retained handle on "${identity.path}" can no longer be inspected ${stage}`);
      }
      if (st.dev !== handle.device || st.ino !== handle.inode) {
        return unstable(`the retained handle on "${identity.path}" no longer names the locked file ${stage}`);
      }
      if (st.nlink > 1) {
        return ambiguous(
          `the journal this writer holds gained a second name (${st.nlink} hard links) ${stage} — ` +
            "a path-keyed lock cannot serialise writers that name it differently, so this operation is refused " +
            "(remove the extra link, or give each producer its own journal)",
        );
      }
      if (st.nlink < 1) {
        return unstable(`the journal this writer holds was unlinked ${stage} — its canonical name is gone`);
      }
    }

    // 2. The canonical name still resolves to the file the handle pins.
    const named = lstatOrNull(identity.path);
    if (handle !== null) {
      if (named === null) return unstable(`canonical journal name "${identity.path}" disappeared ${stage}`);
      if (named.isSymbolicLink() || !named.isFile()) {
        return unstable(`canonical journal name "${identity.path}" no longer names a regular file ${stage}`);
      }
      if (named.dev !== handle.device || named.ino !== handle.inode) {
        return unstable(
          `canonical journal name "${identity.path}" now names a different physical file ${stage} ` +
            `(device/inode ${handle.device}/${handle.inode} → ${named.dev}/${named.ino})`,
        );
      }
    } else if (named !== null) {
      if (named.isSymbolicLink() || !named.isFile()) {
        return unstable(`canonical journal name "${identity.path}" no longer names a regular file ${stage}`);
      }
      if (named.nlink > 1) {
        return ambiguous(
          `the journal at "${identity.path}" has ${named.nlink} names ${stage} — ` +
            "a path-keyed lock cannot serialise writers that name it differently, so this operation is refused",
        );
      }
    }

    // 3. The directory holding the journal AND its lock is the same directory.
    //    A renamed canonical parent carries the acquired lock away with it, which
    //    is invisible to any test that only looks at the journal.
    if (parentInode !== null && parentDevice !== null) {
      const parentNow = statOrNull(path.dirname(identity.path));
      if (parentNow === null || parentNow.dev !== parentDevice || parentNow.ino !== parentInode) {
        return unstable(
          `the directory holding "${identity.path}" and its lock was replaced ${stage} — ` +
            "this writer's exclusion moved with the old directory and no longer covers this path",
        );
      }
    }

    // 4. The lock at the canonical name is still the EXACT object the acquisition
    //    created — compared against the identity that acquisition produced, not
    //    against a stat taken after it returned. This check is UNCONDITIONAL:
    //    round 7 skipped it whenever the acquisition supplied no identity, which
    //    made "supply no identity" the way past it (MH-06-R7-NB1).
    if (grant.fd !== null) {
      const heldLock = fstatOrNull(grant.fd);
      if (heldLock === null || heldLock.dev !== grant.device || heldLock.ino !== grant.inode) {
        return unstable(
          `the lock object this writer acquired at "${identity.lock}" can no longer be inspected ${stage}`,
        );
      }
    }
    const lockNow = lstatOrNull(identity.lock);
    if (lockNow === null || !lockNow.isDirectory() || lockNow.dev !== grant.device || lockNow.ino !== grant.inode) {
      return unstable(
        `the lock this writer acquired is no longer the lock at "${identity.lock}" ${stage} — ` +
          "another holder now owns that exclusion, so this operation is refused",
      );
    }

    // 5. The caller's own spelling still means this journal. A repointed parent
    //    symlink changes nothing physical, but it does mean the caller is asking
    //    about a different destination than the one being written.
    const current = resolveJournalIdentity(journalPath);
    if (!current.ok) return current.failure;
    const drift = journalIdentityDrift(identity, current.identity);
    if (drift) return unstable(`${drift} (${stage})`);

    // 6. The CHECKPOINT this transaction may replace. Its parent is pinned when
    //    it is not the one step 3 already covers — nothing else in this domain
    //    says anything about a directory somewhere else, and a repair that loses
    //    it writes durable state where it holds nothing (MH-06-R6-B3). Its
    //    canonical name is checked either way: a checkpoint reached through a
    //    symlink can be repointed OUT of a covered directory without any physical
    //    identity here changing at all.
    if (checkpointPath !== null) {
      pinCheckpointParent();
      const pinned = checkpointParentPin;
      if (checkpointParent !== null && pinned !== null) {
        if (pinned.fd !== null) {
          const heldDir = fstatOrNull(pinned.fd);
          if (heldDir === null || heldDir.dev !== pinned.device || heldDir.ino !== pinned.inode) {
            return unstable(
              `the directory holding the checkpoint "${checkpointCanonical}" can no longer be inspected ${stage}`,
            );
          }
        }
        const parentNow = statOrNull(checkpointParent);
        if (parentNow === null || parentNow.dev !== pinned.device || parentNow.ino !== pinned.inode) {
          return unstable(
            `the directory holding the checkpoint "${checkpointCanonical}" was replaced ${stage} — ` +
              "this writer's exclusion does not cover the checkpoint it was about to write",
          );
        }
      }
      const parentNamedNow = canonicalJournalPath(path.dirname(checkpointPath));
      if (parentNamedNow !== checkpointParentPath) {
        return unstable(
          `the checkpoint "${checkpointPath}" now resolves into "${parentNamedNow}" rather than ` +
            `"${checkpointParentPath}" ${stage} — this writer holds the directory it was granted, not that one`,
        );
      }
    }

    return null;
  };

  const release = (): void => {
    // Idempotent: closing a descriptor twice can close a NUMBER the OS has since
    // handed to somebody else's file, which is a data-loss bug wearing a cleanup
    // costume. A second call is a no-op, not a second close.
    if (released) return;
    released = true;
    if (handle !== null) {
      closeQuietly(handle.fd);
      handle = null;
    }
    const pinnedCheckpointParent = checkpointParentPin;
    if (pinnedCheckpointParent !== null && pinnedCheckpointParent.fd !== null) {
      closeQuietly(pinnedCheckpointParent.fd);
      checkpointParentPin = { ...pinnedCheckpointParent, fd: null };
    }
    // There is no "release whatever is at that name" branch left. An authority
    // only exists when its acquisition named the lock, so the release always has
    // something to compare against, and an unidentifiable acquisition never gets
    // this far to delete a stranger's directory by pathname (MH-06-R7-NB1).
    const lockNow = lstatOrNull(identity.lock);
    const stillOurs =
      lockNow !== null && lockNow.isDirectory() && lockNow.dev === grant.device && lockNow.ino === grant.inode;
    discardLockGrant(grant);
    if (stillOurs) {
      releaseJournalLock(identity.lock, io);
      return;
    }
    // The directory at that name is SOMEBODY ELSE'S exclusion — round 5 deleted it
    // by pathname and stranded its own, and round 6 could not even tell the
    // difference because it had adopted the replacement as its own identity.
    // Leaking a lock wedges this journal until an operator clears it; deleting a
    // stranger's hands two writers one journal. Leak.
  };

  const failClosed = (failure: JournalIdentityFailure): JournalAuthorityResult => {
    release();
    return { ok: false, authority: null, identity, failure };
  };

  const pinned = pin();
  if (pinned) return failClosed(pinned);

  // The caller's path may mean something else now than it did before the wait, and
  // the file may have been replaced while this writer queued for the lock.
  const held = verify("when the lock was taken");
  if (held) return failClosed(held);

  const authority: RetainedJournalAuthority = {
    identity,
    get handle() {
      return handle;
    },
    bind(target: JournalIo): JournalIo {
      /**
       * The gate the innermost seam runs in its own frame. A refusal here is a
       * refusal BEFORE the syscall, which is the only kind that counts: round 6
       * proved the domain one call earlier and the review simply stood in the
       * gap (MH-06-R6-B2).
       */
      const gate = (stage: string): void => {
        const failure = verify(stage);
        if (failure) throw new JournalAuthorityDetachedError(failure);
      };
      // `handle` is read at CALL time, not bind time: `adopt` can install one
      // half-way through the transaction, and every later read must use it. When
      // there is nothing to pin yet — the first append CREATES the journal — the
      // binding still carries the gate, so that mutation is gated too.
      const forPath = (p: string): JournalHandle | null => {
        if (p !== identity.path) return null;
        if (handle !== null) return { ...handle, guard: gate };
        return { path: identity.path, fd: UNPINNED_FD, device: -1, inode: -1, writable: false, guard: gate };
      };
      const checkpointBinding: JournalHandle = {
        path: checkpointCanonical ?? identity.path,
        fd: UNPINNED_FD,
        device: -1,
        inode: -1,
        writable: false,
        guard: gate,
      };
      return {
        ...target,
        readAll: (p: string) => target.readAll(p, forPath(p)),
        appendLine: (p: string, text: string) => target.appendLine(p, text, forPath(p)),
        truncate: (p: string, size: number) => target.truncate(p, size, forPath(p)),
        writeCheckpoint: (p: string, content: string) => target.writeCheckpoint(p, content, checkpointBinding),
      };
    },
    verify,
    adopt(stage: string): JournalIdentityFailure | null {
      if (handle === null) {
        const opened = pin();
        if (opened) return opened;
      }
      return verify(stage);
    },
    release,
  };
  return { ok: true, authority, identity, failure: null };
}

// ─────────────────────────────────────────────────────────────────────────────
// Scan / read path
// ─────────────────────────────────────────────────────────────────────────────

export type RejectionReason = "truncated" | "unparsable" | "schema_invalid" | "hash_mismatch";

export interface RejectedLine {
  line_number: number;
  reason: RejectionReason;
}

/**
 * `lineage_violation` covers the three ways a journal's IDENTITY graph can be
 * incoherent even though every individual record verifies: one correlation id
 * spanning more than one operation, one journal mixing more than one run, or
 * one event id reused across records.
 *
 * MHRC-RCT-001 asserts "all correlation ids resolve to one operation lineage",
 * so a split lineage is an integrity defect — reporting it while still returning
 * `intact` would be exactly the "exposes the defect, returns the clean shape"
 * failure BR-07 forbids. A reused event id is the same class of defect one level
 * down: event ids are the causal graph's NODE NAMES, so reusing one makes every
 * `causation_id` pointing at it ambiguous and lets ONE causal identity be
 * counted as TWO clean lifecycle effects (MHRC-RCT-005).
 */
export type JournalIntegrity =
  | "absent"
  | "intact"
  | "truncated_tail"
  | "corrupt"
  | "order_violation"
  | "lineage_violation";

export interface OrderViolation {
  event_id: string;
  sequence: number;
  reason: "cause_not_before_effect" | "cause_missing";
  causation_id: string;
  cause_sequence: number | null;
}

export interface Lineage {
  correlation_id: string;
  operation_ids: string[];
  event_ids: string[];
}

export interface JournalScanResult {
  schema_version: "guild.receipt_scan.v1";
  records: ReceiptRecordV1[];
  rejected: RejectedLine[];
  integrity: JournalIntegrity;
  observation_state: ObservationState;
  blocks_clean_close: boolean;
  last_sequence: number;
  record_count: number;
  duplicate_sequences: number[];
  regressing_sequences: number[];
  /** Event ids carried by more than one record — one causal node, two names. */
  duplicate_event_ids: string[];
  order_violations: OrderViolation[];
  lineages: Lineage[];
  split_lineages: string[];
  /** Distinct run ids present. More than one means the journal mixes runs. */
  run_ids: string[];
}

/**
 * The structural verdict over a SET OF RECORDS, independent of how they were
 * obtained (parsed from disk, or merged with side-channel recoveries).
 *
 * Exported because reconciliation must re-derive this over the MERGED lineage:
 * judging a recovery only by its own hash, and cleanliness only by the original
 * scan, is what let an invalid recovery close a gap (MHRC-RCT-003/004).
 */
export interface ReceiptRecordAnalysis {
  duplicate_sequences: number[];
  regressing_sequences: number[];
  duplicate_event_ids: string[];
  order_violations: OrderViolation[];
  lineages: Lineage[];
  split_lineages: string[];
  run_ids: string[];
  structural_integrity: "intact" | "order_violation" | "lineage_violation";
  observation_state: ObservationState;
}

/**
 * Derive sequence integrity, causal order, lineage coherence, and observation
 * state from records alone. Pure: no IO, no clock, order-stable.
 */
export function analyzeReceiptRecords(records: ReceiptRecordV1[]): ReceiptRecordAnalysis {
  // ── sequence integrity ──────────────────────────────────────────────────
  const seen = new Map<number, number>();
  const duplicate_sequences: number[] = [];
  const regressing_sequences: number[] = [];
  let prev = 0;
  for (const r of records) {
    seen.set(r.sequence, (seen.get(r.sequence) ?? 0) + 1);
    if ((seen.get(r.sequence) ?? 0) === 2) duplicate_sequences.push(r.sequence);
    if (r.sequence <= prev) regressing_sequences.push(r.sequence);
    prev = Math.max(prev, r.sequence);
  }

  // ── causal identity: an event id names exactly ONE node ─────────────────
  // Keeping the first sequence for a repeated name (and saying nothing) is what
  // let one identity be read as two clean effects — MH-06-R2-B5.
  const eventCounts = new Map<string, number>();
  const duplicate_event_ids: string[] = [];
  for (const r of records) {
    const n = (eventCounts.get(r.event_id) ?? 0) + 1;
    eventCounts.set(r.event_id, n);
    if (n === 2) duplicate_event_ids.push(r.event_id);
  }

  // ── causal order: a cause must sit strictly before its effect ───────────
  const bySequence = new Map<string, number>();
  for (const r of records) if (!bySequence.has(r.event_id)) bySequence.set(r.event_id, r.sequence);
  const order_violations: OrderViolation[] = [];
  for (const r of records) {
    if (!r.causation_id) continue;
    const causeSeq = bySequence.get(r.causation_id) ?? null;
    if (causeSeq === null) {
      order_violations.push({
        event_id: r.event_id,
        sequence: r.sequence,
        reason: "cause_missing",
        causation_id: r.causation_id,
        cause_sequence: null,
      });
    } else if (causeSeq >= r.sequence) {
      order_violations.push({
        event_id: r.event_id,
        sequence: r.sequence,
        reason: "cause_not_before_effect",
        causation_id: r.causation_id,
        cause_sequence: causeSeq,
      });
    }
  }

  // ── lineages: one correlation id resolves to ONE operation lineage ──────
  const lineageMap = new Map<string, Lineage>();
  const run_ids: string[] = [];
  for (const r of records) {
    if (!run_ids.includes(r.run_id)) run_ids.push(r.run_id);
    let l = lineageMap.get(r.correlation_id);
    if (!l) {
      l = { correlation_id: r.correlation_id, operation_ids: [], event_ids: [] };
      lineageMap.set(r.correlation_id, l);
    }
    if (!l.operation_ids.includes(r.operation_id)) l.operation_ids.push(r.operation_id);
    l.event_ids.push(r.event_id);
  }
  const lineages = [...lineageMap.values()];
  const split_lineages = lineages.filter((l) => l.operation_ids.length > 1).map((l) => l.correlation_id);

  // ── structural verdict (most severe wins) ──────────────────────────────
  let structural_integrity: ReceiptRecordAnalysis["structural_integrity"] = "intact";
  if (order_violations.length > 0 || duplicate_sequences.length > 0 || regressing_sequences.length > 0) {
    structural_integrity = "order_violation";
  } else if (split_lineages.length > 0 || run_ids.length > 1 || duplicate_event_ids.length > 0) {
    structural_integrity = "lineage_violation";
  }

  // ── observation state (BR-07: never infer cleanliness) ─────────────────
  let observation_state: ObservationState = "checked_clean";
  if (records.length === 0) observation_state = "not_observed";
  else if (records.some((r) => r.observation_state === "observation_failed")) observation_state = "observation_failed";
  else if (records.some((r) => r.observation_state === "not_observed")) observation_state = "not_observed";

  return {
    duplicate_sequences,
    regressing_sequences,
    duplicate_event_ids,
    order_violations,
    lineages,
    split_lineages,
    run_ids,
    structural_integrity,
    observation_state,
  };
}

const REQUIRED_STRING_FIELDS = [
  "run_id",
  "operation_id",
  "correlation_id",
  "event_id",
  "input_hash",
  "recorded_at",
] as const;

/**
 * Structural + closed-vocabulary gate for one record.
 *
 * Exported because `record_hash` verification is NOT a substitute: a producer
 * can seal a record carrying an out-of-vocabulary disposition and the hash will
 * verify perfectly. Any path that admits a record from outside the journal
 * (recovery, merge) must run this first.
 */
export function isValidReceiptRecordShape(value: unknown): value is ReceiptRecordV1 {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  if (r.schema_version !== "guild.receipt_record.v1") return false;
  if (typeof r.sequence !== "number" || !Number.isInteger(r.sequence) || r.sequence < 1) return false;
  for (const f of REQUIRED_STRING_FIELDS) {
    if (typeof r[f] !== "string" || (r[f] as string).length === 0) return false;
  }
  if (!RECEIPT_DISPOSITIONS.includes(r.disposition as ReceiptDisposition)) return false;
  if (!OBSERVATION_STATES.includes(r.observation_state as ObservationState)) return false;
  if (!RECEIPT_EVENT_NAMES.includes(r.event_name as ReceiptEventName)) return false;
  if (!RECEIPT_OUTCOME_TYPES.includes(r.outcome_type as ReceiptOutcomeType)) return false;
  const v = r.versions as Record<string, unknown> | undefined;
  if (!v || typeof v !== "object") return false;
  for (const f of ["host_id", "host_version", "runtime_version", "source_version", "contract_version"]) {
    if (typeof v[f] !== "string" || (v[f] as string).length === 0) return false;
  }
  return true;
}

/**
 * Parse the journal. A record is ACCEPTED only when it parses, matches the
 * schema, and its `record_hash` verifies. Everything else is reported in
 * `rejected` and excluded from `records` — a truncated or tampered record is
 * never accepted (MHRC-RCT-002).
 */
export function scanReceiptJournal(journalPath: string, io: JournalIo = defaultJournalIo): JournalScanResult {
  const raw = io.readAll(journalPath);

  const empty = (integrity: JournalIntegrity): JournalScanResult => ({
    schema_version: "guild.receipt_scan.v1",
    records: [],
    rejected: [],
    integrity,
    observation_state: "not_observed",
    blocks_clean_close: true,
    last_sequence: 0,
    record_count: 0,
    duplicate_sequences: [],
    regressing_sequences: [],
    duplicate_event_ids: [],
    order_violations: [],
    lineages: [],
    split_lineages: [],
    run_ids: [],
  });

  if (raw === null) return empty("absent");
  if (raw.length === 0) return empty("absent");

  const endsWithNewline = raw.endsWith("\n");
  const lines = raw.split("\n");
  if (endsWithNewline) lines.pop(); // trailing "" after the final newline

  const records: ReceiptRecordV1[] = [];
  const rejected: RejectedLine[] = [];

  lines.forEach((line, i) => {
    const lineNumber = i + 1;
    const isLast = i === lines.length - 1;
    // A final line with no terminating newline is a torn append, not a record.
    const isTornTail = isLast && !endsWithNewline;

    if (line.length === 0) {
      if (!isTornTail) rejected.push({ line_number: lineNumber, reason: "unparsable" });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      rejected.push({ line_number: lineNumber, reason: isTornTail ? "truncated" : "unparsable" });
      return;
    }
    if (!isValidReceiptRecordShape(parsed)) {
      rejected.push({ line_number: lineNumber, reason: isTornTail ? "truncated" : "schema_invalid" });
      return;
    }
    if (!verifyReceiptRecord(parsed)) {
      rejected.push({ line_number: lineNumber, reason: isTornTail ? "truncated" : "hash_mismatch" });
      return;
    }
    records.push(parsed);
  });

  // ── structure, lineage, causal order, observation (shared primitive) ──────
  const analysis = analyzeReceiptRecords(records);

  // ── integrity verdict (most severe wins) ──────────────────────────────────
  let integrity: JournalIntegrity = analysis.structural_integrity;
  if (rejected.some((r) => r.reason === "hash_mismatch" || r.reason === "unparsable" || r.reason === "schema_invalid")) {
    integrity = "corrupt";
  } else if (rejected.some((r) => r.reason === "truncated")) {
    integrity = "truncated_tail";
  }

  // ── observation state (BR-07: never infer cleanliness) ────────────────────
  const observation_state: ObservationState =
    analysis.observation_state === "checked_clean" && integrity !== "intact"
      ? "not_observed"
      : analysis.observation_state;

  return {
    schema_version: "guild.receipt_scan.v1",
    records,
    rejected,
    integrity,
    observation_state,
    blocks_clean_close: observation_state !== "checked_clean" || integrity !== "intact",
    last_sequence: records.reduce((m, r) => Math.max(m, r.sequence), 0),
    record_count: records.length,
    duplicate_sequences: analysis.duplicate_sequences,
    regressing_sequences: analysis.regressing_sequences,
    duplicate_event_ids: analysis.duplicate_event_ids,
    order_violations: analysis.order_violations,
    lineages: analysis.lineages,
    split_lineages: analysis.split_lineages,
    run_ids: analysis.run_ids,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Append path
// ─────────────────────────────────────────────────────────────────────────────

export type AppendFailureCode =
  | "invalid_record"
  | "duplicate_event_id"
  | "duplicate_operation_id"
  | "unknown_causation"
  | "journal_not_reconciled"
  | "journal_append_failed"
  | "journal_append_unverified"
  | "checkpoint_write_failed"
  | "checkpoint_write_unverified"
  | "correlation_lineage_split"
  | "foreign_run_id"
  | "journal_lock_unavailable"
  | "journal_lock_failed"
  | "journal_identity_ambiguous"
  | "journal_identity_unstable";

export interface ReceiptAppendOutcome {
  schema_version: "guild.receipt_outcome.v1";
  type: "guild.receipt_outcome.v1";
  disposition: ReceiptDisposition;
  event_id: string;
  operation_id: string;
  sequence: number | null;
  observation_state: ObservationState;
  durable: boolean;
  blocks_dependent_completion: boolean;
  checkpoint: ReceiptCheckpointV1 | null;
  record: ReceiptRecordV1 | null;
  failure: { code: AppendFailureCode; message: string } | null;
}

export interface ReceiptAppendOptions {
  /**
   * Refuse a second record for the same operation while the retained journal
   * authority is held. This is for producers whose operation is intrinsically
   * single-shot even when a retry races the first process.
   */
  readonly uniqueOperation?: boolean;
}

function validateInput(input: ReceiptAppendInput): string | null {
  for (const f of REQUIRED_STRING_FIELDS) {
    const v = (input as unknown as Record<string, unknown>)[f];
    if (typeof v !== "string" || v.length === 0) return `missing or empty field: ${f}`;
  }
  if (!RECEIPT_DISPOSITIONS.includes(input.disposition)) return `disposition outside closed vocabulary: ${String(input.disposition)}`;
  if (!OBSERVATION_STATES.includes(input.observation_state)) return `observation_state outside closed vocabulary: ${String(input.observation_state)}`;
  if (!RECEIPT_EVENT_NAMES.includes(input.event_name)) return `event_name outside closed vocabulary: ${String(input.event_name)}`;
  if (!RECEIPT_OUTCOME_TYPES.includes(input.outcome_type)) return `outcome_type outside closed vocabulary: ${String(input.outcome_type)}`;
  if (!input.versions || typeof input.versions !== "object") return "missing versions";
  for (const f of ["host_id", "host_version", "runtime_version", "source_version", "contract_version"] as const) {
    if (typeof input.versions[f] !== "string" || input.versions[f].length === 0) return `missing or empty versions.${f}`;
  }
  return null;
}

/** An outcome that reports NO durable evidence — the fail-closed shape. */
function failed(
  input: ReceiptAppendInput,
  code: AppendFailureCode,
  message: string,
  disposition: ReceiptDisposition = "failed",
): ReceiptAppendOutcome {
  return {
    schema_version: "guild.receipt_outcome.v1",
    type: "guild.receipt_outcome.v1",
    disposition,
    event_id: input.event_id,
    operation_id: input.operation_id,
    sequence: null,
    observation_state: "observation_failed",
    durable: false,
    blocks_dependent_completion: true,
    checkpoint: null,
    record: null,
    failure: { code, message },
  };
}

/**
 * Append one receipt atomically, or fail explicitly.
 *
 * Success requires ALL of: exclusive cross-process access for the whole
 * read-modify-write, the fsync'd journal line, a re-scan proving that exact
 * record is durable, the atomically replaced checkpoint, and a re-read proving
 * the checkpoint on disk is the one we wrote. Anything less returns
 * `disposition: "failed"` with `durable: false` — the operation cannot report
 * success without durable evidence (MHRC-RCT-002).
 *
 * Concurrency is real, not theoretical: MHRC-RCT-001's input pattern is
 * `sequential_and_concurrent_operations`, and its required outcome is that
 * sequence values are unique and strictly increasing. Two unguarded processes
 * break that while both reporting success, so the lock is part of the contract,
 * not an optimisation.
 *
 * IDENTITY IS ESTABLISHED BEFORE EXCLUSION, AND THEN RETAINED (MH-06-R4-B1,
 * MH-06-R5-B1). A lock is only exclusive over a resource it names uniquely, so
 * the physical journal is resolved before any lock is taken; the lock is taken;
 * and the journal is then PINNED with an open descriptor that the whole
 * transaction reads and writes through. Re-deriving the identity under the lock
 * was not enough on its own — round 5 did exactly that and still appended,
 * checkpointed and truncated through a pathname whose physical authority had
 * changed underneath it. So the retained authority is re-proved before the
 * append, before the checkpoint replacement and before the durable claim, and a
 * link-count change, a replaced parent or a replaced lock fails the operation
 * BEFORE the mutation rather than after it.
 *
 * AND "BEFORE" MEANS BEFORE THE SYSCALL, NOT BEFORE THE SEAM CALL (MH-06-R6-B2).
 * The default seam re-proves the same authority immediately before `write(2)` and
 * immediately before the checkpoint replacement, and throws when it is gone — so
 * a competitor that acts inside the seam invocation is refused with the journal
 * still byte-identical, instead of being reported after the record landed. The
 * checkpoint's own directory is part of that proof too (MH-06-R6-B3).
 */
export function appendReceipt(
  paths: JournalPaths,
  input: ReceiptAppendInput,
  io: JournalIo = defaultJournalIo,
  lockOptions: JournalLockOptions = {},
  options: ReceiptAppendOptions = {},
): ReceiptAppendOutcome {
  const invalid = validateInput(input);
  if (invalid) return failed(input, "invalid_record", invalid);

  // The checkpoint is named at acquisition, so its own directory is part of the
  // exclusion domain whenever it is not the journal's (MH-06-R6-B3).
  const acquired = acquireJournalAuthority(paths.journal, io, lockOptions, "append", paths.checkpoint);
  if (!acquired.ok) return failed(input, acquired.failure.code, acquired.failure.message);
  const authority = acquired.authority;
  try {
    // Write authority is bound to the physical journal we hold, so a swap AFTER
    // this point cannot redirect the bytes and cannot escape detection either.
    return appendLocked({ journal: authority.identity.path, checkpoint: paths.checkpoint }, input, io, authority, options);
  } finally {
    // A typed failure must never leak the lock and wedge every later writer —
    // and must never delete a lock this caller does not hold.
    authority.release();
  }
}

/**
 * The guarded transaction. Every read here is inside the lock and through the
 * retained handle, so the sequence this assigns cannot be assigned by anyone
 * else, and every mutation is preceded by a fresh proof that the exclusion
 * domain is still the one this writer acquired.
 */
function appendLocked(
  paths: JournalPaths,
  input: ReceiptAppendInput,
  io: JournalIo,
  authority: RetainedJournalAuthority,
  options: ReceiptAppendOptions,
): ReceiptAppendOutcome {
  const bound = authority.bind(io);
  const scan = scanReceiptJournal(paths.journal, bound);

  // Refuse to append onto a tail we cannot safely extend. Appending after a
  // torn (newline-less) line would concatenate into it and destroy both
  // records; reconciliation must resolve the journal first.
  if (scan.integrity !== "intact" && scan.integrity !== "absent") {
    return failed(
      input,
      "journal_not_reconciled",
      `journal integrity is "${scan.integrity}" — reconcile before appending`,
    );
  }

  if (scan.records.some((r) => r.event_id === input.event_id)) {
    return {
      ...failed(input, "duplicate_event_id", `event_id already present: ${input.event_id}`, "refused"),
      observation_state: input.observation_state,
      blocks_dependent_completion: false,
    };
  }

  if (options.uniqueOperation && scan.records.some((r) => r.operation_id === input.operation_id)) {
    return {
      ...failed(input, "duplicate_operation_id", `operation_id already present: ${input.operation_id}`, "refused"),
      observation_state: input.observation_state,
      blocks_dependent_completion: false,
    };
  }

  if (input.causation_id && !scan.records.some((r) => r.event_id === input.causation_id)) {
    return failed(input, "unknown_causation", `causation_id not present in journal: ${input.causation_id}`);
  }

  // A journal belongs to exactly ONE run. Mixing runs makes every downstream
  // identity binding (E-RECEIPT run_id, the checkpoint's run_id) ambiguous.
  const foreignRun = scan.records.find((r) => r.run_id !== input.run_id);
  if (foreignRun) {
    return failed(
      input,
      "foreign_run_id",
      `journal belongs to run "${foreignRun.run_id}" — refusing to append run "${input.run_id}"`,
    );
  }

  // MHRC-RCT-001: all correlation ids resolve to ONE operation lineage. Refuse
  // to CREATE the split rather than only reporting it after the fact — an
  // accepted split is a durable defect no reader can undo.
  const otherOperation = scan.records.find(
    (r) => r.correlation_id === input.correlation_id && r.operation_id !== input.operation_id,
  );
  if (otherOperation) {
    return failed(
      input,
      "correlation_lineage_split",
      `correlation_id "${input.correlation_id}" already resolves to operation "${otherOperation.operation_id}" — ` +
        `refusing to split it across "${input.operation_id}"`,
    );
  }

  const record = sealReceiptRecord({ ...input, sequence: scan.last_sequence + 1 });

  // AUTHORITY GATE — nothing is mutated until the exclusion domain is re-proved.
  // Round 5's link-count and parent-replacement races both land in this window,
  // and both must fail the operation HERE, before the append, not after it.
  const beforeAppend = authority.verify("before the append");
  if (beforeAppend) return failed(input, beforeAppend.code, beforeAppend.message);

  try {
    bound.appendLine(paths.journal, `${JSON.stringify(record)}\n`);
  } catch (err) {
    // A gate that fired INSIDE the seam refused before `write(2)` ran, so this is
    // a refusal, not a fault: the journal is byte-identical to what the gate above
    // planned against (MH-06-R6-B2).
    if (err instanceof JournalAuthorityDetachedError) {
      return failed(input, err.failure.code, err.failure.message);
    }
    return failed(input, "journal_append_failed", err instanceof Error ? err.message : String(err));
  }

  // The first append CREATES the journal, so this is where a not-yet-existing
  // journal becomes a pinned one — and where the pin is re-proved either way.
  const afterAppend = authority.adopt("after the append");
  if (afterAppend) return failed(input, afterAppend.code, afterAppend.message);

  // PROVE the line is durable rather than trusting the write call: re-scan and
  // demand this exact sealed record, at this exact sequence, in an intact
  // journal. A write that landed nothing, landed twice, or raced someone else
  // into the same sequence is caught here instead of being reported as success.
  const after = scanReceiptJournal(paths.journal, bound);
  const landed = after.records.find((r) => r.sequence === record.sequence && r.event_id === record.event_id);
  if (!landed || landed.record_hash !== record.record_hash) {
    return failed(
      input,
      "journal_append_unverified",
      `journal does not hold the sealed record for sequence ${record.sequence} after the append`,
    );
  }
  if (after.integrity !== "intact" || after.record_count !== scan.record_count + 1) {
    return failed(
      input,
      "journal_append_unverified",
      `journal reads "${after.integrity}" with ${after.record_count} records after appending sequence ${record.sequence} ` +
        `(expected "intact" with ${scan.record_count + 1})`,
    );
  }

  const checkpoint: ReceiptCheckpointV1 = {
    schema_version: "guild.receipt_checkpoint.v1",
    run_id: record.run_id,
    last_sequence: record.sequence,
    last_event_id: record.event_id,
    record_count: scan.record_count + 1,
    updated_at: record.recorded_at,
    contract_version: RECEIPT_CONTRACT_VERSION,
  };

  // AUTHORITY GATE — the checkpoint is the durability claim made visible, so it
  // must not be replaced under an exclusion domain this writer no longer holds.
  const beforeCheckpoint = authority.verify("before the checkpoint replacement");
  if (beforeCheckpoint) return failed(input, beforeCheckpoint.code, beforeCheckpoint.message);

  try {
    bound.writeCheckpoint(paths.checkpoint, `${JSON.stringify(checkpoint, null, 2)}\n`);
  } catch (err) {
    // A gate that fired inside the seam refused before the replacement, so the
    // checkpoint on disk is untouched — a different fact from a write that tried
    // and failed, and it keeps its own identity code.
    if (err instanceof JournalAuthorityDetachedError) {
      return failed(input, err.failure.code, err.failure.message);
    }
    // The line is on disk but the checkpoint is not. Reconciliation resolves
    // the disagreement; this operation must NOT claim success.
    return failed(input, "checkpoint_write_failed", err instanceof Error ? err.message : String(err));
  }

  // Same rule for the checkpoint: a write that returned is not a write that
  // landed. Re-read and compare, or fail closed.
  const persisted = readCheckpointState(paths.checkpoint, io);
  if (persisted.state !== "present" || !checkpointsIdentical(persisted.checkpoint!, checkpoint)) {
    return failed(
      input,
      "checkpoint_write_unverified",
      `checkpoint on disk reads "${persisted.state}" and does not match the checkpoint written for sequence ${record.sequence}`,
    );
  }

  // AUTHORITY GATE — last one, and the one BR-07 turns on: a durable claim is
  // only honest if the authority that produced it was held the whole way.
  const beforeClaim = authority.verify("before the durable claim");
  if (beforeClaim) return failed(input, beforeClaim.code, beforeClaim.message);

  const blocked =
    input.observation_state === "not_observed" || input.observation_state === "observation_failed";

  return {
    schema_version: "guild.receipt_outcome.v1",
    type: "guild.receipt_outcome.v1",
    disposition: input.disposition,
    event_id: record.event_id,
    operation_id: record.operation_id,
    sequence: record.sequence,
    observation_state: record.observation_state,
    durable: true,
    blocks_dependent_completion: blocked,
    checkpoint,
    record,
    failure: null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Explicit repair — the ONLY sanctioned mutation of an existing journal
// ─────────────────────────────────────────────────────────────────────────────

export interface TornTailRepairOutcome {
  schema_version: "guild.receipt_repair_outcome.v1";
  disposition: "succeeded" | "refused" | "failed";
  integrity_before: JournalIntegrity;
  integrity_after: JournalIntegrity;
  removed_bytes: number;
  failure: { code: TornTailRepairFailureCode; message: string } | null;
}

export type TornTailRepairFailureCode =
  | "repair_failed"
  | "not_repairable"
  | "journal_lock_unavailable"
  | "journal_lock_failed"
  | JournalIdentityFailureCode;

/**
 * Drop a torn (newline-less) trailing partial line so the journal can be
 * appended to again.
 *
 * This is the exact inverse of an interrupted append: it removes ONLY the bytes
 * after the last complete record and never touches a durable record. It is
 * deliberately narrow — a `corrupt` or `order_violation` journal is REFUSED,
 * because those need a reconciliation decision, not a byte truncation.
 *
 * Callers must run this consciously; `appendReceipt` will not self-heal.
 *
 * It mutates the journal, so it takes the SAME cross-process lock the append
 * transaction uses, over the SAME physical identity, and holds that identity by
 * DESCRIPTOR for the whole repair: truncating under a concurrent writer would
 * delete a record that writer just made durable and reported as success, and
 * truncating a file this caller does not hold the lock for is the same defect
 * through a different name (MH-06-R4-B1). Round 5 truncated a replacement journal
 * in a replacement directory and reported `succeeded`, so the authority is
 * re-proved immediately before the truncation as well (MH-06-R5-B1) — and once
 * more inside the seam, in `ftruncate`'s own frame, so a competitor cannot act in
 * the interval between that proof and the syscall (MH-06-R6-B2). This path writes
 * no checkpoint, so it names none at acquisition.
 */
export function repairTornTail(
  journalPath: string,
  io: JournalIo = defaultJournalIo,
  lockOptions: JournalLockOptions = {},
): TornTailRepairOutcome {
  const refused = (code: TornTailRepairFailureCode, message: string, target: string): TornTailRepairOutcome => {
    const integrity = scanReceiptJournal(target, io).integrity;
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "failed",
      integrity_before: integrity,
      integrity_after: integrity,
      removed_bytes: 0,
      failure: { code, message },
    };
  };

  const acquired = acquireJournalAuthority(journalPath, io, lockOptions, "truncate");
  if (!acquired.ok) {
    return refused(acquired.failure.code, acquired.failure.message, acquired.identity?.path ?? journalPath);
  }
  const authority = acquired.authority;
  try {
    // Truncation is bound to the pinned file, never to the spelling.
    return repairTornTailLocked(authority, io);
  } finally {
    authority.release();
  }
}

function repairTornTailLocked(authority: RetainedJournalAuthority, io: JournalIo): TornTailRepairOutcome {
  const journalPath = authority.identity.path;
  const bound = authority.bind(io);
  const before = scanReceiptJournal(journalPath, bound);

  if (before.integrity !== "truncated_tail") {
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "refused",
      integrity_before: before.integrity,
      integrity_after: before.integrity,
      removed_bytes: 0,
      failure: {
        code: "not_repairable",
        message: `journal integrity is "${before.integrity}" — only a torn tail is repairable here`,
      },
    };
  }

  const raw = bound.readAll(journalPath) ?? "";
  // `truncate(2)` takes a BYTE length, but lastIndexOf returns a UTF-16 CHARACTER
  // index. Converting is mandatory: a journal holding any non-ASCII field (a
  // run_id, operation_id, or scenario_id with a non-Latin character) would
  // otherwise be cut mid-record and a durable receipt destroyed.
  const keepChars = raw.lastIndexOf("\n") + 1; // 0 when there is no complete line at all
  const totalBytes = Buffer.byteLength(raw, "utf8");
  const keep = Buffer.byteLength(raw.slice(0, keepChars), "utf8");

  // AUTHORITY GATE — a truncation is destructive and irreversible, so it happens
  // only while the exclusion domain acquired for it is provably still held.
  const beforeTruncate = authority.verify("before the truncation");
  if (beforeTruncate) {
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "failed",
      integrity_before: before.integrity,
      integrity_after: before.integrity,
      removed_bytes: 0,
      failure: { code: beforeTruncate.code, message: beforeTruncate.message },
    };
  }

  try {
    bound.truncate(journalPath, keep);
  } catch (err) {
    // A gate that fired inside the seam refused before `ftruncate(2)`, so nothing
    // was removed — `removed_bytes: 0` is a measurement here, not a default.
    const detached = err instanceof JournalAuthorityDetachedError;
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "failed",
      integrity_before: before.integrity,
      integrity_after: before.integrity,
      removed_bytes: 0,
      failure: detached
        ? { code: err.failure.code, message: err.failure.message }
        : { code: "repair_failed", message: err instanceof Error ? err.message : String(err) },
    };
  }

  // …and only a repair that STILL holds it may report that it succeeded. The
  // bytes really did go, so they are reported as removed either way.
  const afterTruncate = authority.verify("before the repair is reported successful");
  if (afterTruncate) {
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "failed",
      integrity_before: before.integrity,
      integrity_after: scanReceiptJournal(journalPath, bound).integrity,
      removed_bytes: totalBytes - keep,
      failure: { code: afterTruncate.code, message: afterTruncate.message },
    };
  }

  return {
    schema_version: "guild.receipt_repair_outcome.v1",
    disposition: "succeeded",
    integrity_before: before.integrity,
    integrity_after: scanReceiptJournal(journalPath, bound).integrity,
    removed_bytes: totalBytes - keep,
    failure: null,
  };
}
