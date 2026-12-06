/**
 * retrieval-spool.ts — retrieval evidence for store queries made through MCP.
 * This is Guild's one retrieval spool: knowledge owns it so the server, the
 * hooks and the run close (all later in the import order) share it.
 *
 * An MCP server cannot tell which session called it, so it never writes into a
 * run. Three immutable files in the cache root, all named by one Guild-owned
 * retrieval id, carry a query to its run:
 *
 *   spool/bindings/<id>.json   written by the pre-tool handler BEFORE the call:
 *                              root, run, task, worker, session at that moment
 *   spool/envelopes/<id>.json  written by the server: scrubbed, ledger-equivalent
 *                              fields only (never the raw query or result text)
 *   spool/claims/<id>.json     written by whoever finishes the record, exclusively
 *
 * A binding plus its envelope is enough for one attributed record. The post-tool
 * handler, the sweep and the run close all call `finalizeRetrieval`, which is
 * safe to repeat and expects the run lock held: claim, write the v1 ledger record
 * (same bytes on a repeat), the sources sidecar and the attribution file, then
 * remove envelope, claim and binding. Nothing is removed before the ledger
 * record exists.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir, withStableLock, type GuildStorage } from "../../state";
import {
  isLedgerQueryId,
  prepareRetrievalEvidence,
  retrievalClockRef,
  retrievalDir,
  writeFixedRetrievalRecord,
  writeRunKnowledgeFileOnce,
  type DigestItem,
  type PreparedRetrievalEvidence,
  type RetrievalEntryPoint,
} from "./retrieval-ledger";

export const RETRIEVAL_BINDING_SCHEMA = "guild.retrieval_binding.v1" as const;
export const RETRIEVAL_ENVELOPE_SCHEMA = "guild.retrieval_envelope.v1" as const;
export const RETRIEVAL_CLAIM_SCHEMA = "guild.retrieval_claim.v1" as const;
export const RETRIEVAL_SOURCES_SCHEMA = "guild.retrieval_sources.v1" as const;
export const RETRIEVAL_ATTRIBUTION_SCHEMA = "guild.retrieval_attribution.v1" as const;

/** Unattributed envelopes are kept this long for knowledge_status, then swept. */
export const UNATTRIBUTED_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const RUN_ID_RE = /^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;
const ATTR_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

type SpoolKind = "bindings" | "envelopes" | "claims";

export function retrievalSpoolDir(storage: GuildStorage, kind?: SpoolKind): string {
  return kind ? storage.cache("knowledge", "spool", kind) : storage.cache("knowledge", "spool");
}

function spoolFile(storage: GuildStorage, kind: SpoolKind, id: string): string {
  return path.join(retrievalSpoolDir(storage, kind), `${id}.json`);
}

/** A fresh retrieval id: random, in the characters a ledger query id allows, never a host call id. */
export function allocateRetrievalId(): string {
  return `r-${crypto.randomBytes(16).toString("hex")}`;
}

export function isRetrievalId(v: unknown): v is string {
  return typeof v === "string" && /^r-[a-f0-9]{32}$/.test(v) && isLedgerQueryId(v);
}

// ── immutable files ──────────────────────────────────────────────────────────

/** Create `file` complete and exactly once (temp file, then hard link). False when it already exists. */
function createExclusive(file: string, value: unknown): boolean {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600, flag: "wx" });
  try {
    fs.linkSync(tmp, file);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw err;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

// ── binding ──────────────────────────────────────────────────────────────────

export interface CallBinding {
  schema_version: typeof RETRIEVAL_BINDING_SCHEMA;
  retrieval_id: string;
  root: string;
  run_id: string;
  task_id: string | null;
  worker_id: string | null;
  session_id: string | null;
  bound_at: string;
}

export interface CallBindingInput {
  retrieval_id: string;
  root: string;
  run_id: string;
  task_id?: string | null;
  worker_id?: string | null;
  session_id?: string | null;
  now?: string;
}

const attrId = (v: string | null | undefined): string | null => (typeof v === "string" && ATTR_ID_RE.test(v) ? v : null);

/** Write the immutable call binding. A second write for the same id keeps the first. */
export function writeCallBinding(storage: GuildStorage, input: CallBindingInput): CallBinding {
  if (!isRetrievalId(input.retrieval_id)) throw new Error(`invalid retrieval id ${JSON.stringify(input.retrieval_id)}`);
  if (!RUN_ID_RE.test(input.run_id)) throw new Error(`invalid run id ${JSON.stringify(input.run_id)}`);
  if (!path.isAbsolute(input.root)) throw new Error("binding root must be absolute");
  const binding: CallBinding = {
    schema_version: RETRIEVAL_BINDING_SCHEMA,
    retrieval_id: input.retrieval_id,
    root: path.resolve(input.root),
    run_id: input.run_id,
    task_id: attrId(input.task_id),
    worker_id: attrId(input.worker_id),
    session_id: attrId(input.session_id),
    bound_at: input.now ?? new Date().toISOString(),
  };
  const file = spoolFile(storage, "bindings", input.retrieval_id);
  if (createExclusive(file, binding)) return binding;
  const prior = readJson<CallBinding>(file);
  if (prior === null) throw new Error(`unreadable binding for ${input.retrieval_id}`);
  return prior;
}

export function readCallBinding(storage: GuildStorage, id: string): CallBinding | null {
  const b = readJson<CallBinding>(spoolFile(storage, "bindings", id));
  return b && b.schema_version === RETRIEVAL_BINDING_SCHEMA && b.retrieval_id === id && RUN_ID_RE.test(b.run_id) ? b : null;
}

// ── envelope ─────────────────────────────────────────────────────────────────

/** One entry of the sources sidecar: a store the query read. */
export type RetrievalSourceEntry = Record<string, unknown> & { kind: string };

export interface RetrievalEnvelope {
  schema_version: typeof RETRIEVAL_ENVELOPE_SCHEMA;
  retrieval_id: string;
  /** False when the server got no retrieval id and allocated its own: no binding can exist. */
  attributed: boolean;
  entry_point: RetrievalEntryPoint;
  mode: string;
  evidence: PreparedRetrievalEvidence;
  sources: RetrievalSourceEntry[];
  clock: { started_at: string; completed_at: string; start_ns: string; end_ns: string; clock_ref: string };
  written_at: string;
}

export interface RetrievalEnvelopeInput {
  storage: GuildStorage;
  /** The id the pre-tool handler patched in; null when the host could not apply the patch. */
  retrieval_id: string | null;
  /** Raw query: scrubbed and key-hashed here, before anything is written. */
  query: string;
  /** Returned items by id and content digest (`contentDigest(text)`). */
  items: readonly DigestItem[];
  sources: readonly RetrievalSourceEntry[];
  mode: string;
  entry_point?: RetrievalEntryPoint;
  capture_preview?: boolean;
  query_key?: Buffer;
  private_literals?: readonly string[];
  clock?: { started_at: string; completed_at: string; start_ns: bigint; end_ns: bigint };
}

/** The server's write: one envelope under the retrieval id. Returns the id (allocated when none was given). */
export function writeRetrievalEnvelope(input: RetrievalEnvelopeInput): string {
  const given = input.retrieval_id !== null && isRetrievalId(input.retrieval_id) ? input.retrieval_id : null;
  const id = given ?? allocateRetrievalId();
  // Prepared in memory first: the raw query never reaches the disk, even in a temp file.
  const evidence = prepareRetrievalEvidence(input.query, input.items, {
    capture_preview: input.capture_preview === true,
    ...(input.query_key ? { query_key: input.query_key } : {}),
    ...(input.private_literals ? { private_literals: input.private_literals } : {}),
  });
  const now = new Date().toISOString();
  const ns = process.hrtime.bigint();
  const c = input.clock ?? { started_at: now, completed_at: now, start_ns: ns, end_ns: ns };
  const envelope: RetrievalEnvelope = {
    schema_version: RETRIEVAL_ENVELOPE_SCHEMA,
    retrieval_id: id,
    attributed: given !== null,
    entry_point: input.entry_point ?? "mcp_wiki_search",
    mode: input.mode,
    evidence,
    sources: input.sources.map((s) => ({ ...s })),
    clock: { started_at: c.started_at, completed_at: c.completed_at, start_ns: c.start_ns.toString(), end_ns: c.end_ns.toString(), clock_ref: retrievalClockRef() },
    written_at: now,
  };
  if (!createExclusive(spoolFile(input.storage, "envelopes", id), envelope)) {
    throw new Error(`an envelope already exists for retrieval id ${id}`);
  }
  return id;
}

export function readRetrievalEnvelope(storage: GuildStorage, id: string): RetrievalEnvelope | null {
  const e = readJson<RetrievalEnvelope>(spoolFile(storage, "envelopes", id));
  return e && e.schema_version === RETRIEVAL_ENVELOPE_SCHEMA && e.retrieval_id === id ? e : null;
}

// ── claim and finalization ───────────────────────────────────────────────────

export interface RetrievalClaim {
  schema_version: typeof RETRIEVAL_CLAIM_SCHEMA;
  retrieval_id: string;
  root: string;
  run_id: string;
  task_id: string | null;
  worker_id: string | null;
  session_id: string | null;
  bound_at: string;
  claimed_at: string;
}

function readClaim(storage: GuildStorage, id: string): RetrievalClaim | null {
  const c = readJson<RetrievalClaim>(spoolFile(storage, "claims", id));
  return c && c.schema_version === RETRIEVAL_CLAIM_SCHEMA && c.retrieval_id === id && RUN_ID_RE.test(c.run_id) ? c : null;
}

export function runDirFor(root: string, runId: string): string {
  return path.join(durableGuildDir(root), "runs", runId);
}

/** The close record: once it exists, nothing more is written into the run. */
export function runHasCloseRecord(root: string, runId: string): boolean {
  return fs.existsSync(path.join(runDirFor(root, runId), "provenance.json"));
}

export type FinalizeStatus =
  | "written" // the record exists now (written or already there) and the spool files are gone
  | "incomplete" // binding or envelope missing: nothing to finish yet
  | "lost_evidence" // the claim's run is closed or gone: nothing written
  | "conflict"; // a different record holds this id: reported, files kept

export interface FinalizeResult {
  retrieval_id: string;
  status: FinalizeStatus;
  run_id: string | null;
  detail?: string;
}

/** Test seams: each throws to simulate a process killed at that point. */
export interface FinalizeFaults {
  afterBindingRead?: () => void;
  afterClaim?: () => void;
  afterLedgerWrite?: () => void;
  afterSidecars?: () => void;
}

export interface FinalizeOptions {
  now?: string;
  faults?: FinalizeFaults;
}

function removeSpool(storage: GuildStorage, id: string): void {
  // Order: envelope, claim, binding. A crash in between leaves a claim or a
  // binding whose record already exists, which the next caller cleans.
  for (const kind of ["envelopes", "claims", "bindings"] as const) fs.rmSync(spoolFile(storage, kind, id), { force: true });
}

function recordExists(runDir: string, id: string): boolean {
  return fs.existsSync(path.join(retrievalDir(runDir), `${id}.json`));
}

/**
 * Finish one retrieval record. EXPECTS the claim's run lock held by the caller
 * (the post-tool handler and the sweep take it; the close already holds it).
 * Safe to repeat at any point a previous attempt stopped.
 */
export function finalizeRetrieval(storage: GuildStorage, id: string, opts: FinalizeOptions = {}): FinalizeResult {
  if (!isRetrievalId(id)) return { retrieval_id: id, status: "incomplete", run_id: null, detail: "not a retrieval id" };
  let claim = readClaim(storage, id);
  if (claim === null) {
    const binding = readCallBinding(storage, id);
    const envelope = readRetrievalEnvelope(storage, id);
    if (binding === null || envelope === null) return { retrieval_id: id, status: "incomplete", run_id: binding?.run_id ?? null };
    opts.faults?.afterBindingRead?.();
    const fresh: RetrievalClaim = {
      schema_version: RETRIEVAL_CLAIM_SCHEMA,
      retrieval_id: id,
      root: binding.root,
      run_id: binding.run_id,
      task_id: binding.task_id,
      worker_id: binding.worker_id,
      session_id: binding.session_id,
      bound_at: binding.bound_at,
      claimed_at: opts.now ?? new Date().toISOString(),
    };
    // One winner: whoever loses reads the winner's immutable claim.
    createExclusive(spoolFile(storage, "claims", id), fresh);
    claim = readClaim(storage, id);
    if (claim === null) return { retrieval_id: id, status: "incomplete", run_id: binding.run_id, detail: "claim unreadable" };
  }
  opts.faults?.afterClaim?.();

  const runDir = runDirFor(claim.root, claim.run_id);
  const envelope = readRetrievalEnvelope(storage, id);
  if (envelope === null) {
    // The envelope goes first on removal: the record exists, finish the cleanup.
    if (recordExists(runDir, id)) {
      removeSpool(storage, id);
      return { retrieval_id: id, status: "written", run_id: claim.run_id };
    }
    return { retrieval_id: id, status: "incomplete", run_id: claim.run_id, detail: "claim without envelope or record" };
  }
  if (!fs.existsSync(runDir) || (runHasCloseRecord(claim.root, claim.run_id) && !recordExists(runDir, id))) {
    return { retrieval_id: id, status: "lost_evidence", run_id: claim.run_id, detail: "the claim's run is closed" };
  }

  const written = writeFixedRetrievalRecord({
    runDir,
    run_id: claim.run_id,
    query_id: id,
    task_id: claim.task_id,
    entry_point: envelope.entry_point,
    mode: envelope.mode,
    use_capture: "supported",
    launch_path: "non_stack",
    evidence: envelope.evidence,
    clock: envelope.clock,
    unbound_reason: "store query; the sources sidecar names what it read",
  });
  if (written.outcome !== "written" && written.outcome !== "identical") {
    return { retrieval_id: id, status: "conflict", run_id: claim.run_id, detail: `ledger write ${written.outcome}` };
  }
  opts.faults?.afterLedgerWrite?.();

  const sidecar = { schema_version: RETRIEVAL_SOURCES_SCHEMA, query_id: id, sources: envelope.sources };
  const attribution = {
    schema_version: RETRIEVAL_ATTRIBUTION_SCHEMA,
    query_id: id,
    run_id: claim.run_id,
    task_id: claim.task_id,
    worker_id: claim.worker_id,
    session_id: claim.session_id,
    bound_at: claim.bound_at,
  };
  for (const [folder, value] of [["retrieval-sources", sidecar], ["retrieval-attribution", attribution]] as const) {
    const out = writeRunKnowledgeFileOnce(runDir, folder, `${id}.json`, Buffer.from(JSON.stringify(value)));
    if (out !== "written" && out !== "identical") {
      return { retrieval_id: id, status: "conflict", run_id: claim.run_id, detail: `${folder} write ${out}` };
    }
  }
  opts.faults?.afterSidecars?.();
  removeSpool(storage, id);
  return { retrieval_id: id, status: "written", run_id: claim.run_id };
}

/** The run a pending id names: from its claim, else its binding. */
function pendingRunOf(storage: GuildStorage, id: string): { root: string; run_id: string } | null {
  const c = readClaim(storage, id);
  if (c) return { root: c.root, run_id: c.run_id };
  const b = readCallBinding(storage, id);
  return b ? { root: b.root, run_id: b.run_id } : null;
}

/** Finalize under the run lock (post-tool handler, sweep). A missing run is finished without a lock. */
export function finalizeRetrievalLocked(storage: GuildStorage, id: string, opts: FinalizeOptions = {}): FinalizeResult {
  const run = pendingRunOf(storage, id);
  if (run === null) return { retrieval_id: id, status: "incomplete", run_id: null };
  const dir = runDirFor(run.root, run.run_id);
  if (!fs.existsSync(dir)) return finalizeRetrieval(storage, id, opts);
  return withStableLock(dir, () => finalizeRetrieval(storage, id, opts));
}

/**
 * The server's own write when the main session passes its verified token as the
 * `session` argument on a host with no post-tool event: bind the call to that
 * session's run and finish the record at once. The caller verifies the token.
 */
export function finalizeWithSessionBinding(storage: GuildStorage, input: CallBindingInput): FinalizeResult {
  writeCallBinding(storage, input);
  return finalizeRetrievalLocked(storage, input.retrieval_id);
}

function idsIn(storage: GuildStorage, kind: SpoolKind): string[] {
  try {
    return fs
      .readdirSync(retrievalSpoolDir(storage, kind))
      .filter((n) => n.endsWith(".json"))
      .map((n) => n.slice(0, -".json".length))
      .filter(isRetrievalId)
      .sort();
  } catch {
    return [];
  }
}

/**
 * Finish what the run close owns. Called by the close WHILE it holds the run's
 * lock, before the close record is written: every claim and binding+envelope
 * naming the run is finished; a binding with no envelope belongs to a call that
 * never returned and is removed.
 */
export function finalizeRunClaims(storage: GuildStorage, root: string, runId: string): FinalizeResult[] {
  const out: FinalizeResult[] = [];
  const ids = new Set([...idsIn(storage, "claims"), ...idsIn(storage, "bindings")]);
  const want = path.resolve(root);
  for (const id of ids) {
    const run = pendingRunOf(storage, id);
    if (run === null || run.run_id !== runId || path.resolve(run.root) !== want) continue;
    if (readRetrievalEnvelope(storage, id) === null && readClaim(storage, id) === null) {
      fs.rmSync(spoolFile(storage, "bindings", id), { force: true });
      out.push({ retrieval_id: id, status: "incomplete", run_id: runId, detail: "call never returned; binding removed" });
      continue;
    }
    out.push(finalizeRetrieval(storage, id));
  }
  return out;
}

export interface SpoolEntry {
  retrieval_id: string;
  run_id: string | null;
  written_at?: string;
}

export interface SpoolStatus {
  /** Envelopes no binding can attribute: count for no acceptance. */
  unattributed: SpoolEntry[];
  /** Claims or bindings whose run already closed: evidence that cannot land. */
  lost_evidence: SpoolEntry[];
  /** Waiting for the post-tool handler, the sweep or the close. */
  pending: SpoolEntry[];
}

export function retrievalSpoolStatus(storage: GuildStorage): SpoolStatus {
  const status: SpoolStatus = { unattributed: [], lost_evidence: [], pending: [] };
  const seen = new Set<string>();
  for (const id of [...idsIn(storage, "claims"), ...idsIn(storage, "bindings")]) {
    if (seen.has(id)) continue;
    seen.add(id);
    const run = pendingRunOf(storage, id);
    if (run === null) continue;
    const closed = !fs.existsSync(runDirFor(run.root, run.run_id)) || runHasCloseRecord(run.root, run.run_id);
    (closed ? status.lost_evidence : status.pending).push({ retrieval_id: id, run_id: run.run_id });
  }
  for (const id of idsIn(storage, "envelopes")) {
    if (seen.has(id)) continue;
    const e = readRetrievalEnvelope(storage, id);
    status.unattributed.push({ retrieval_id: id, run_id: null, ...(e ? { written_at: e.written_at } : {}) });
  }
  return status;
}

export interface SweepResult {
  finalized: FinalizeResult[];
  lost_evidence: SpoolEntry[];
  unattributed: SpoolEntry[];
  /** Unattributed envelopes older than the limit, removed. */
  removed_unattributed: string[];
}

/**
 * The sweep: join every binding with its envelope and finish it under its run's
 * lock; remove claims whose run closed (reported as lost evidence); report
 * unattributed envelopes and remove those older than a day.
 */
export function sweepRetrievalSpool(
  storage: GuildStorage,
  opts: { now?: number; maxUnattributedAgeMs?: number } = {},
): SweepResult {
  const now = opts.now ?? Date.now();
  const maxAge = opts.maxUnattributedAgeMs ?? UNATTRIBUTED_MAX_AGE_MS;
  const result: SweepResult = { finalized: [], lost_evidence: [], unattributed: [], removed_unattributed: [] };
  const ids = new Set([...idsIn(storage, "claims"), ...idsIn(storage, "bindings")]);
  for (const id of ids) {
    const run = pendingRunOf(storage, id);
    if (run === null) continue;
    const dir = runDirFor(run.root, run.run_id);
    const closed = !fs.existsSync(dir) || runHasCloseRecord(run.root, run.run_id);
    if (closed) {
      if (fs.existsSync(dir) && recordExists(dir, id)) {
        // Record already landed before the close; only cleanup remains.
        removeSpool(storage, id);
        result.finalized.push({ retrieval_id: id, status: "written", run_id: run.run_id });
        continue;
      }
      result.lost_evidence.push({ retrieval_id: id, run_id: run.run_id });
      removeSpool(storage, id);
      continue;
    }
    if (readRetrievalEnvelope(storage, id) === null && readClaim(storage, id) === null) continue; // call still running
    result.finalized.push(finalizeRetrievalLocked(storage, id));
  }
  for (const id of idsIn(storage, "envelopes")) {
    if (ids.has(id)) continue;
    const e = readRetrievalEnvelope(storage, id);
    const entry: SpoolEntry = { retrieval_id: id, run_id: null, ...(e ? { written_at: e.written_at } : {}) };
    result.unattributed.push(entry);
    let written = e ? Date.parse(e.written_at) : NaN;
    if (Number.isNaN(written)) {
      try {
        written = fs.statSync(spoolFile(storage, "envelopes", id)).mtimeMs;
      } catch {
        written = now;
      }
    }
    if (now - written >= maxAge) {
      fs.rmSync(spoolFile(storage, "envelopes", id), { force: true });
      result.removed_unattributed.push(id);
    }
  }
  return result;
}

/**
 * Is this query's record usable as evidence for an acceptance? Only an attributed
 * record in the run's ledger: an unattributed envelope never reaches the ledger.
 */
export function isAcceptableRetrievalEvidence(runDir: string, queryId: string): boolean {
  if (!isLedgerQueryId(queryId)) return false;
  if (!recordExists(runDir, queryId)) return false;
  const a = readJson<Record<string, unknown>>(path.join(runDir, "knowledge", "retrieval-attribution", `${queryId}.json`));
  return a !== null && a["schema_version"] === RETRIEVAL_ATTRIBUTION_SCHEMA && a["query_id"] === queryId;
}
