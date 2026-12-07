/**
 * transition-journal.ts — the path a marked run took through its class graphs.
 *
 * One JSONL file per marked run, appended through the run-write helper under
 * the run's lock. Two kinds of record share one sequence:
 *
 *   - routing: sequence 0 when the cursor is bound at the graph's entry, then
 *     one per routed decision, with the cursor before and after, the class it
 *     was routed in and that class graph's id and content hash, and the
 *     validation result. It is appended BEFORE the cursor file is replaced, so
 *     a process that dies between the two leaves the journal ahead, and the
 *     next step sets the cursor from the last routing record.
 *   - gate: one gate instance's outcome, with the routing sequence that was
 *     current when its evidence was gathered (its checkpoint). Gate records may
 *     follow the end.
 *
 * A run is complete exactly when its last ROUTING record is a transition to the
 * end, whatever gate records follow. The end absorbs: once there, routing
 * returns that record's result and appends nothing.
 *
 * A continuation binds at the entry of the class in the parked journal's first
 * record and replays its routing records up to the earliest checkpoint of a
 * gate instance that no longer holds, stopping early at a graph whose hash
 * changed or a record the router no longer accepts. Replay never enters the
 * end: the continuation completes on its own decision.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { guardRunWrite, withStableLock } from "../../../state";
import { isMarkedRun } from "../../runs/record/run-meta";
import { END_NODE_ID, WORKFLOW_CLASSES, type WorkflowClass, type WorkflowGraph } from "./workflow-graph-overlay";
import {
  bindWorkflowCursor,
  normalizeWorkflowDecision,
  readWorkflowCursor,
  routeWorkflowDecision,
  workflowCursorPath,
  type CursorBindSource,
  type RouteResult,
  type WorkflowCursor,
  type WorkflowDecision,
} from "./workflow-router";
import type { CloseGateReconciler } from "../../runs/record/run-lifecycle";

export const TRANSITION_JOURNAL_FILE = "transitions.jsonl" as const;
export const TRANSITION_RECORD_SCHEMA = "guild.transition_record.v1" as const;

export interface RoutingRecord {
  schema_version: typeof TRANSITION_RECORD_SCHEMA;
  kind: "routing";
  seq: number;
  run_id: string;
  /** The class the decision was routed in (the source class on a change of class). */
  class: WorkflowClass;
  graph_id: string;
  graph_hash: string;
  /** Null for the binding record at sequence 0. */
  decision: WorkflowDecision | null;
  cursor_before: WorkflowCursor | null;
  cursor_after: WorkflowCursor;
  /** True when this record put the cursor on a node: the binding, or a routed move. */
  entered: boolean;
  validation: { ok: boolean; rejection?: string; detail?: string };
  /** Set on a record a continuation replayed from its parked run. */
  replayed_from?: { run_id: string; seq: number };
  recorded_at: string;
}

export interface GateRecord {
  schema_version: typeof TRANSITION_RECORD_SCHEMA;
  kind: "gate";
  seq: number;
  run_id: string;
  /** The gate instance id. */
  gate: string;
  /** `passed` holds; anything else (failed, invalidated, ...) does not. */
  outcome: string;
  /** The routing sequence that was current when the gate's evidence was gathered. */
  checkpoint: number;
  digests?: Record<string, string>;
  reason?: string;
  /** Set on a gate a continuation passed by replay: the record that decided it, in its originating run. */
  inherited_from?: { run_id: string; seq: number };
  recorded_at: string;
}

export type TransitionRecord = RoutingRecord | GateRecord;

export function transitionJournalPath(runDir: string): string {
  return path.join(runDir, TRANSITION_JOURNAL_FILE);
}

/** Every whole record, in order. A torn or foreign line is skipped. */
export function readTransitionJournal(runDir: string): TransitionRecord[] {
  let text: string;
  try {
    text = fs.readFileSync(transitionJournalPath(runDir), "utf8");
  } catch {
    return [];
  }
  const out: TransitionRecord[] = [];
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    try {
      const r = JSON.parse(line) as TransitionRecord;
      if (r && r.schema_version === TRANSITION_RECORD_SCHEMA && (r.kind === "routing" || r.kind === "gate") && Number.isInteger(r.seq)) out.push(r);
    } catch {
      // a line cut short by a crash
    }
  }
  return out;
}

function routingOf(records: readonly TransitionRecord[]): RoutingRecord[] {
  return records.filter((r): r is RoutingRecord => r.kind === "routing");
}

/** The last routing record, or null when the run was never bound through the journal. */
export function lastRoutingRecord(runDir: string): RoutingRecord | null {
  const routing = routingOf(readTransitionJournal(runDir));
  return routing.length === 0 ? null : routing[routing.length - 1]!;
}

/** True when the last routing record is a transition to the end. */
export function journalEndsAtEnd(runDir: string): boolean {
  return lastRoutingRecord(runDir)?.cursor_after.node_id === END_NODE_ID;
}

/** The routing sequence evidence gathered now is checkpointed at, or null with no journal. */
export function currentRoutingSeq(runDir: string): number | null {
  return lastRoutingRecord(runDir)?.seq ?? null;
}

/**
 * The activation of `nodeId`: the sequence of the routing record that last put
 * the cursor on it, or null when the cursor is not there. A restart finds the
 * same record, so the same activation.
 */
export function nodeActivation(runDir: string, nodeId: string): number | null {
  const routing = routingOf(readTransitionJournal(runDir));
  const last = routing[routing.length - 1];
  if (last === undefined || last.cursor_after.node_id !== nodeId) return null;
  for (let i = routing.length - 1; i >= 0; i--) {
    const r = routing[i]!;
    if (r.entered && r.cursor_after.node_id === nodeId) return r.seq;
  }
  return null;
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v !== null && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

/** The content hash of a merged class graph. */
export function workflowGraphHash(graph: WorkflowGraph): string {
  return `sha256:${crypto.createHash("sha256").update(canonical(graph), "utf8").digest("hex")}`;
}

function nextSeq(records: readonly TransitionRecord[]): number {
  return records.reduce((m, r) => Math.max(m, r.seq), -1) + 1;
}

function append(runDir: string, record: TransitionRecord): void {
  const file = transitionJournalPath(runDir);
  guardRunWrite(file, () => {
    // A line torn by a crash is closed off so the new record stands alone.
    let lead = "";
    try {
      const size = fs.statSync(file).size;
      if (size > 0) {
        const fd = fs.openSync(file, "r");
        try {
          const b = Buffer.alloc(1);
          fs.readSync(fd, b, 0, 1, size - 1);
          if (b.toString("utf8") !== "\n") lead = "\n";
        } finally {
          fs.closeSync(fd);
        }
      }
    } catch {
      // no file yet
    }
    fs.appendFileSync(file, lead + JSON.stringify(record) + "\n", "utf8");
  });
}

/** Replace the cursor file by rename, through the run-write helper. */
function replaceCursor(runDir: string, cursor: WorkflowCursor): void {
  const target = workflowCursorPath(runDir);
  guardRunWrite(target, () => {
    const tmp = `${target}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cursor, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, target);
  });
}

function sameCursor(a: WorkflowCursor | null, b: WorkflowCursor): boolean {
  return a !== null && canonical(a) === canonical(b);
}

/** Set the cursor file from the last routing record when they disagree. Caller holds the lock. */
function recoverCursor(runDir: string, last: RoutingRecord): boolean {
  if (sameCursor(readWorkflowCursor(runDir), last.cursor_after)) return false;
  replaceCursor(runDir, last.cursor_after);
  return true;
}

export type GraphLoader = (klass: WorkflowClass) => WorkflowGraph;

export interface JournalFaults {
  /** Called after a routing record is appended and before the cursor is replaced. */
  afterJournalAppend?: () => void;
}

export interface BindJournaledInput {
  run_id: string;
  class: WorkflowClass;
  bound_from: CursorBindSource;
  loadGraph: GraphLoader;
  /** The parked run this one continues; its journal is replayed. */
  parkedRunDir?: string | null;
  /** Whether a parked gate record still holds; default: its outcome is `passed`. */
  gateHolds?: (record: GateRecord) => boolean;
  faults?: JournalFaults;
}

export interface BindJournaledResult {
  bound: boolean;
  cursor: WorkflowCursor;
  recovered: boolean;
  replay?: ReplayResult;
}

function now(): string {
  return new Date().toISOString();
}

function bindingRecord(runId: string, cursor: WorkflowCursor, graph: WorkflowGraph, seq = 0): RoutingRecord {
  return {
    schema_version: TRANSITION_RECORD_SCHEMA,
    kind: "routing",
    seq,
    run_id: runId,
    class: cursor.class,
    graph_id: cursor.graph_id,
    graph_hash: workflowGraphHash(graph),
    decision: null,
    cursor_before: null,
    cursor_after: cursor,
    entered: true,
    validation: { ok: true },
    recorded_at: now(),
  };
}

/**
 * Bind a marked run's cursor and write the journal's first record, before the
 * entry node does any work. A run already bound keeps its cursor (recovered
 * from the journal when they disagree); a run with a cursor but no journal has
 * that cursor recorded as its first record. With a parked run to continue, the
 * parked journal is replayed.
 */
export function bindJournaled(runDir: string, input: BindJournaledInput): BindJournaledResult {
  return withStableLock(runDir, () => {
    const last = lastRoutingRecord(runDir);
    if (last !== null) {
      const recovered = recoverCursor(runDir, last);
      return { bound: false, cursor: last.cursor_after, recovered };
    }
    const existing = readWorkflowCursor(runDir);
    if (existing !== null) {
      append(runDir, bindingRecord(input.run_id, existing, input.loadGraph(existing.class)));
      return { bound: false, cursor: existing, recovered: false };
    }
    const parked = input.parkedRunDir ? routingOf(readTransitionJournal(input.parkedRunDir)) : [];
    const klass = parked[0]?.class ?? (input.parkedRunDir ? readWorkflowCursor(input.parkedRunDir)?.class : undefined) ?? input.class;
    const graph = input.loadGraph(klass);
    const cursor = bindWorkflowCursor({ run_id: input.run_id, class: klass, graph, bound_from: input.bound_from });
    append(runDir, bindingRecord(input.run_id, cursor, graph));
    input.faults?.afterJournalAppend?.();
    replaceCursor(runDir, cursor);
    if (parked.length === 0) return { bound: true, cursor, recovered: false };
    const replay = replayParked(runDir, input.run_id, cursor, input.parkedRunDir!, input.loadGraph, input.gateHolds);
    return { bound: true, cursor: replay.cursor, recovered: false, replay };
  });
}

export interface ReplayResult {
  cursor: WorkflowCursor;
  /** Parked routing sequences replayed, in order. */
  replayed: number[];
  /** Why replay stopped where it did. */
  stopped: "checkpoint" | "graph-changed" | "router-refused" | "end" | "journal-end";
  /** The parked sequence replay stopped at, when a gate instance no longer holds. */
  checkpoint: number | null;
  /** The gate instances that no longer hold. */
  invalid_gates: string[];
}

/**
 * The earliest checkpoint among gate instances whose deciding (last) record no
 * longer holds, and those instances.
 */
export function invalidGateCheckpoint(
  records: readonly TransitionRecord[],
  gateHolds: (record: GateRecord) => boolean = (r) => r.outcome === "passed",
): { checkpoint: number | null; gates: string[] } {
  const deciding = new Map<string, GateRecord>();
  for (const r of records) if (r.kind === "gate") deciding.set(r.gate, r);
  let checkpoint: number | null = null;
  const gates: string[] = [];
  for (const [gate, r] of [...deciding.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (gateHolds(r)) continue;
    gates.push(gate);
    if (checkpoint === null || r.checkpoint < checkpoint) checkpoint = r.checkpoint;
  }
  return { checkpoint, gates };
}

/** Every class graph the loader can load, for a change of class during replay. */
function classGraphsOf(loadGraph: GraphLoader): Partial<Record<WorkflowClass, WorkflowGraph>> {
  const out: Partial<Record<WorkflowClass, WorkflowGraph>> = {};
  for (const k of WORKFLOW_CLASSES) {
    try {
      out[k] = loadGraph(k);
    } catch {
      // a class that fails to load cannot be the target of a replayed change
    }
  }
  return out;
}

function replayParked(
  runDir: string,
  runId: string,
  start: WorkflowCursor,
  parkedRunDir: string,
  loadGraph: GraphLoader,
  gateHolds?: (record: GateRecord) => boolean,
): ReplayResult {
  const parked = readTransitionJournal(parkedRunDir);
  const parkedRunId = routingOf(parked)[0]?.run_id ?? path.basename(parkedRunDir);
  const { checkpoint, gates } = invalidGateCheckpoint(parked, gateHolds);
  let cursor = start;
  const replayed: number[] = [];
  let stopped: ReplayResult["stopped"] = "journal-end";
  const classGraphs = classGraphsOf(loadGraph);
  for (const rec of routingOf(parked).slice(1)) {
    if (checkpoint !== null && rec.seq > checkpoint) {
      stopped = "checkpoint";
      break;
    }
    if (!rec.entered || rec.decision === null) continue; // an escalation moved nothing
    if (rec.cursor_after.node_id === END_NODE_ID) {
      stopped = "end";
      break;
    }
    let graph: WorkflowGraph;
    try {
      graph = loadGraph(rec.class);
    } catch {
      stopped = "graph-changed";
      break;
    }
    if (workflowGraphHash(graph) !== rec.graph_hash || rec.cursor_before?.node_id !== cursor.node_id || rec.class !== cursor.class) {
      stopped = "graph-changed";
      break;
    }
    const decision = { ...rec.decision, run_id: runId };
    const result = routeWorkflowDecision({ cursor, graph, decision, classGraphs });
    if (result.escalated || result.cursor.node_id !== rec.cursor_after.node_id || result.cursor.class !== rec.cursor_after.class) {
      stopped = "router-refused";
      break;
    }
    const records = readTransitionJournal(runDir);
    append(runDir, {
      schema_version: TRANSITION_RECORD_SCHEMA,
      kind: "routing",
      seq: nextSeq(records),
      run_id: runId,
      class: cursor.class,
      graph_id: cursor.graph_id,
      graph_hash: rec.graph_hash,
      decision: result.cursor.last_decision ?? normalizeWorkflowDecision(decision, runId),
      cursor_before: cursor,
      cursor_after: result.cursor,
      entered: true,
      validation: { ok: true },
      replayed_from: { run_id: parkedRunId, seq: rec.seq },
      recorded_at: now(),
    });
    replaceCursor(runDir, result.cursor);
    cursor = result.cursor;
    replayed.push(rec.seq);
  }
  if (stopped === "journal-end" && checkpoint !== null) stopped = "checkpoint";
  return { cursor, replayed, stopped, checkpoint, invalid_gates: gates };
}

export interface RouteJournaledInput {
  root: string;
  decision: unknown;
  loadGraph: GraphLoader;
  classGraphs?: Partial<Record<WorkflowClass, WorkflowGraph>>;
  /**
   * The protected gates of the class that have not passed. Run under the
   * run's lock before a transition to the end is appended; a non-empty answer
   * refuses the complete decision, naming the gates.
   */
  evaluateGates?: CloseGateReconciler;
  faults?: JournalFaults;
}

export interface JournaledRouteResult extends RouteResult {
  /** The routing record this result is (the recorded end record when absorbed). */
  seq: number;
  /** True when the cursor is on the end. */
  completed: boolean;
  /** True when the end absorbed the decision and nothing was appended. */
  absorbed: boolean;
  /** True when the cursor file was corrected from the journal first. */
  recovered: boolean;
}

/**
 * Route one decision for a marked run: under the run's lock, read the journal,
 * absorb at the end, correct the cursor from the last routing record, route,
 * check the protected gates before completing, append the routing record, and
 * only then replace the cursor.
 */
export function routeJournaled(runDir: string, input: RouteJournaledInput): JournaledRouteResult {
  return withStableLock(runDir, () => {
    let records = readTransitionJournal(runDir);
    let last = routingOf(records).at(-1) ?? null;
    if (last === null) {
      const at = readWorkflowCursor(runDir);
      if (at === null) {
        throw new Error("the run has no workflow cursor; bind a class first");
      }
      append(runDir, bindingRecord(at.run_id, at, input.loadGraph(at.class), nextSeq(records)));
      records = readTransitionJournal(runDir);
      last = routingOf(records).at(-1)!;
    }
    if (last.cursor_after.node_id === END_NODE_ID) {
      return { cursor: last.cursor_after, escalated: false, seq: last.seq, completed: true, absorbed: true, recovered: recoverCursor(runDir, last) };
    }
    const recovered = recoverCursor(runDir, last);
    const before = last.cursor_after;
    const graph = input.loadGraph(before.class);
    const result: RouteResult = routeWorkflowDecision({ cursor: before, graph, decision: input.decision, ...(input.classGraphs ? { classGraphs: input.classGraphs } : {}) });
    if (!result.escalated && result.cursor.node_id === END_NODE_ID && input.evaluateGates) {
      const blocked = input.evaluateGates({ root: input.root, run_id: before.run_id, run_dir: runDir, status: "closed" });
      // Refused before anything is written: no routing record, no cursor change.
      if (blocked.length > 0) {
        return {
          cursor: before,
          escalated: true,
          rejection: "completion-gates-blocked",
          detail: `complete refused: protected gate(s) not passed: ${blocked.join(", ")}`,
          seq: last.seq,
          completed: false,
          absorbed: false,
          recovered,
        };
      }
    }
    const seq = nextSeq(records);
    append(runDir, {
      schema_version: TRANSITION_RECORD_SCHEMA,
      kind: "routing",
      seq,
      run_id: before.run_id,
      class: before.class,
      graph_id: before.graph_id,
      graph_hash: workflowGraphHash(graph),
      decision: result.cursor.last_decision ?? normalizeWorkflowDecision(input.decision, before.run_id),
      cursor_before: before,
      cursor_after: result.cursor,
      entered: !result.escalated,
      validation: result.escalated
        ? { ok: false, ...(result.rejection ? { rejection: result.rejection } : {}), ...(result.detail ? { detail: result.detail } : {}) }
        : { ok: true },
      recorded_at: now(),
    });
    input.faults?.afterJournalAppend?.();
    replaceCursor(runDir, result.cursor);
    return { ...result, seq, completed: !result.escalated && result.cursor.node_id === END_NODE_ID, absorbed: false, recovered };
  });
}

export interface GateRecordInput {
  run_id: string;
  gate: string;
  outcome: string;
  /** Default: the current routing sequence. */
  checkpoint?: number;
  digests?: Record<string, string>;
  reason?: string;
  inherited_from?: { run_id: string; seq: number };
}

/** Append one gate record under the run's lock; allowed after the end, refused after the close. */
export function appendGateRecord(runDir: string, input: GateRecordInput, faults?: JournalFaults): GateRecord {
  return withStableLock(runDir, () => {
    const records = readTransitionJournal(runDir);
    const checkpoint = input.checkpoint ?? routingOf(records).at(-1)?.seq;
    if (checkpoint === undefined) throw new Error("a gate record needs a bound journal");
    const record: GateRecord = {
      schema_version: TRANSITION_RECORD_SCHEMA,
      kind: "gate",
      seq: nextSeq(records),
      run_id: input.run_id,
      gate: input.gate,
      outcome: input.outcome,
      checkpoint,
      ...(input.digests ? { digests: input.digests } : {}),
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.inherited_from ? { inherited_from: input.inherited_from } : {}),
      recorded_at: now(),
    };
    append(runDir, record);
    faults?.afterJournalAppend?.();
    return record;
  });
}

/** True when this run is journaled: marked, so it keeps a transition journal. */
export function isJournaledRun(runDir: string): boolean {
  return isMarkedRun(runDir);
}
