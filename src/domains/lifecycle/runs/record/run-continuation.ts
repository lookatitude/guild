/**
 * run-continuation.ts — `guild run continue`: a new run that names a parked one.
 *
 * The continuing start runs under the calling session's lock (replaceSessionRun):
 * the new run is started with the parked run's id as its `continues` option, so
 * its run meta file names the parent from the moment the run exists; the
 * continuation is initialized; the continuation marker is created; and only
 * then is the session written ready. A process that dies before that leaves a
 * starting session file, and the sweep moves the partial run aside and removes
 * its marker. The parked run is read in place and never written or locked.
 *
 * What the new run takes from the parked one:
 *   - fresh: run id, binding, capability baseline, workflow invocation state,
 *     counters and budgets (none of the parked run's files are copied);
 *   - by value: run kind (a parked session run is continued by a session run,
 *     with no cursor) and initiative attachment;
 *   - workflow position: the cursor binds at the entry of the class in the
 *     parked journal's first record and the journal is replayed, stopping at
 *     the earliest checkpoint of a gate instance that no longer holds;
 *   - gates the replay passed: recorded as inherited, citing their deciding
 *     record in the originating run;
 *   - completed lanes: recorded as inherited, with a pointer to the receipt in
 *     the originating run, unless the receipt changed after a gate read it;
 *   - resumable lanes: re-entered (pending) in the new run;
 *   - approval: asked again, with the plan, spec and team files that changed
 *     since the parked run's gates read them.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { readLifetimePolicy } from "../../../config";
import { locateRunDir, readScalarField } from "../../../state";
import {
  changedEvidence,
  decidingGateRecords,
  digestBytes,
  gateRecordHolds,
  inheritedReceiptProblem,
  planLaneDigest,
  sameDigest,
} from "../../phases/gate-evidence";
import { finishOrParkRun } from "../lifetime/lifetime-sweep";
import { scanResumableLanes } from "./resume-lanes";
import { createContinuationMarker, runViewById } from "./run-index";
import { readRunMeta } from "./run-meta";
import { RUN_DISPOSITION_FILE } from "./run-view";
import { loadRunState, upsertLane, type LaneInheritance } from "./run-state";
import { replaceSessionRun, resolveSessionToken, resolveTokenAuthority } from "./session-run";
import { bindCursorAtRun } from "../queue/t0-queue";
import { appendGateRecord, readTransitionJournal, type ReplayResult, type RoutingRecord } from "../../workflows/graphs/transition-journal";
import { readWorkflowCursor, type WorkflowCursor } from "../../workflows/graphs/workflow-router";
import { WORKFLOW_CLASSES, type WorkflowClass } from "../../workflows/graphs/workflow-graph-overlay";

export const CONTINUATION_INIT_SCHEMA = "guild.continuation_init.v1" as const;

/** Effective states a run may be continued from. */
const CONTINUABLE = new Set(["parked", "stale", "continued"]);

export type ContinuationKind = "full" | "session";

export interface ContinuationInit {
  readonly schema_version: typeof CONTINUATION_INIT_SCHEMA;
  readonly run_id: string;
  readonly continues: string;
  readonly kind: ContinuationKind;
  /** Null for a session run, and for a full run whose parent never bound a class. */
  readonly cursor: WorkflowCursor | null;
  readonly replay: ReplayResult | null;
  readonly inherited_gates: readonly string[];
  readonly inherited_lanes: readonly { readonly lane_id: string; readonly from_run: string; readonly receipt: string }[];
  /** Completed lanes of the parked run that must be worked again, and why. */
  readonly rerun_lanes: readonly { readonly lane_id: string; readonly reason: string }[];
  readonly resumable_lanes: readonly string[];
  readonly approval: { readonly required: boolean; readonly changed: readonly string[] };
}

function runClassOf(dir: string): ContinuationKind {
  try {
    return readScalarField(fs.readFileSync(path.join(dir, "run.yaml"), "utf8"), "run_class") === "lightweight" ? "session" : "full";
  } catch {
    return "full";
  }
}

function initiativeOf(dir: string): string | null {
  try {
    const v = readScalarField(fs.readFileSync(path.join(dir, "run.yaml"), "utf8"), "initiative_attachment");
    return v === undefined || v === "" || v === "null" || v === "~" ? null : v.replace(/^["']|["']$/g, "");
  } catch {
    return null;
  }
}

function parkedClass(dir: string): WorkflowClass | null {
  const first = readTransitionJournal(dir).find((r): r is RoutingRecord => r.kind === "routing");
  const k = first?.class ?? readWorkflowCursor(dir)?.class ?? null;
  return k !== null && (WORKFLOW_CLASSES as readonly string[]).includes(k) ? k : null;
}

const SPEC_PLAN_TEAM = /^\.guild\/(spec|plan|team)\//;

/** The receipt keys any parked gate read for this receipt file, with their digests. */
function recordedReceiptDigests(parkedDir: string, receiptName: string): string[] {
  const out: string[] = [];
  for (const r of readTransitionJournal(parkedDir)) {
    if (r.kind !== "gate") continue;
    for (const [k, v] of Object.entries(r.digests ?? {})) if (k.endsWith(`/handoffs/${receiptName}`)) out.push(v);
  }
  return out;
}

/**
 * Initialize a continuing run from the parked run it names. Writes only into
 * `runDir`; the parked run is read in place.
 */
export function initializeContinuation(root: string, runDir: string, runId: string, parkedRunId: string): ContinuationInit {
  const parked = locateRunDir(root, parkedRunId);
  if (parked === null) throw new Error(`no run ${parkedRunId} to continue`);
  const kind = runClassOf(parked.dir);
  const base = { schema_version: CONTINUATION_INIT_SCHEMA, run_id: runId, continues: parkedRunId, kind } as const;
  if (kind === "session") {
    // A plain conversation continued: no class, no cursor; a phase command later starts a full run through intake.
    return { ...base, cursor: null, replay: null, inherited_gates: [], inherited_lanes: [], rerun_lanes: [], resumable_lanes: [], approval: { required: false, changed: [] } };
  }

  // Workflow position: bind at the parked class's entry and replay its journal.
  let cursor: WorkflowCursor | null = null;
  let replay: ReplayResult | null = null;
  const klass = parkedClass(parked.dir);
  if (klass !== null) {
    const bound = bindCursorAtRun(runDir, root, runId, klass, "intake");
    cursor = bound.cursor;
    replay = bound.replay ?? null;
  }

  // Gates the replay passed are inherited, each at the new run's matching checkpoint. A team
  // approval is not: it is bound to the run it was made in and is asked again in the new run.
  const inheritedGates: string[] = [];
  if (klass !== null) {
    const newSeqOf = new Map<number, number>([[0, 0]]);
    for (const r of readTransitionJournal(runDir)) if (r.kind === "routing" && r.replayed_from) newSeqOf.set(r.replayed_from.seq, r.seq);
    for (const [gate, rec] of [...decidingGateRecords(parked.dir)].sort(([a], [b]) => a.localeCompare(b))) {
      if (gate.split("@")[0] === "d5") continue;
      const at = newSeqOf.get(rec.checkpoint);
      if (at === undefined || !gateRecordHolds(root, rec)) continue;
      appendGateRecord(runDir, {
        run_id: runId,
        gate,
        outcome: "passed",
        checkpoint: at,
        ...(rec.digests ? { digests: rec.digests } : {}),
        reason: `inherited from ${rec.inherited_from?.run_id ?? parkedRunId}`,
        inherited_from: rec.inherited_from ?? { run_id: parkedRunId, seq: rec.seq },
      });
      inheritedGates.push(gate);
    }
  }

  // Lanes: completed ones are inherited in place; resumable ones re-entered.
  const state = loadRunState(parked.dir);
  const slug = state?.plan_slug ?? null;
  const init = { runId, ...(slug ? { planSlug: slug } : {}), programId: state?.program_id ?? null, waveIndex: state?.wave_index ?? 0 };
  const inheritedLanes: { lane_id: string; from_run: string; receipt: string }[] = [];
  const rerun: { lane_id: string; reason: string }[] = [];
  for (const [laneId, lane] of Object.entries(state?.lanes ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    if (lane.status !== "done") continue;
    let inh: LaneInheritance | null = null;
    let problem: string | null = null;
    if (lane.inherited_from !== undefined) {
      problem = inheritedReceiptProblem(root, lane.inherited_from, laneId, slug);
      inh = problem === null ? lane.inherited_from : null;
    } else {
      const name = lane.receipt_ref ? path.basename(lane.receipt_ref) : null;
      const file = name ? path.join(parked.dir, "handoffs", name) : null;
      let bytes: Buffer | null = null;
      try {
        bytes = file ? fs.readFileSync(file) : null;
      } catch {
        bytes = null;
      }
      if (name === null || bytes === null) problem = "no receipt in the parked run";
      else {
        const digest = digestBytes(bytes);
        // A receipt a gate read and that changed since is no longer the work that gate judged.
        if (recordedReceiptDigests(parked.dir, name).some((d) => !sameDigest(d, digest))) problem = `receipt ${name} changed after a gate read it`;
        else inh = { run_id: parkedRunId, receipt: name, receipt_digest: digest, plan_lane_digest: planLaneDigest(root, slug, laneId) };
      }
    }
    if (inh === null) {
      rerun.push({ lane_id: laneId, reason: problem ?? "not inheritable" });
      upsertLane(runDir, init, laneId, { status: "pending", attempt: 1, depends_on: lane.depends_on, receipt_ref: null });
      continue;
    }
    const origin = locateRunDir(root, inh.run_id)!;
    upsertLane(runDir, init, laneId, {
      status: "done",
      attempt: 1,
      depends_on: lane.depends_on,
      receipt_ref: path.relative(root, path.join(origin.dir, "handoffs", inh.receipt)).split(path.sep).join("/"),
      inherited_from: inh,
    });
    inheritedLanes.push({ lane_id: laneId, from_run: inh.run_id, receipt: inh.receipt });
  }
  const resumable = scanResumableLanes(parked.dir, root, slug ?? undefined).map((l) => l.lane_id).sort();
  for (const laneId of resumable) {
    upsertLane(runDir, init, laneId, { status: "pending", attempt: 1, receipt_ref: null });
  }

  // Approval is bound to the run it was made in, so it is asked again; say what changed.
  const changed = new Set<string>();
  for (const rec of decidingGateRecords(parked.dir).values()) {
    for (const k of changedEvidence(root, rec.digests)) if (SPEC_PLAN_TEAM.test(k)) changed.add(k);
  }

  return {
    ...base,
    cursor,
    replay,
    inherited_gates: inheritedGates,
    inherited_lanes: inheritedLanes,
    rerun_lanes: rerun,
    resumable_lanes: resumable,
    approval: { required: true, changed: [...changed].sort() },
  };
}

/** Starts the continuing run under its reserved identity. Must throw on failure. */
export type ContinuationStarter = (
  reserved: { readonly run_id: string; readonly binding_ref: string },
  opts: { readonly run_class: "full" | "lightweight"; readonly continues: string; readonly initiative: string | null },
) => void;

export interface ContinueParkedRunOpts {
  readonly root: string;
  readonly token: string;
  readonly parked_run_id: string;
  readonly start: ContinuationStarter;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly now?: () => Date;
  readonly lockTimeoutMs?: number;
  /** Test seams, called with the session's lock held. */
  readonly faults?: {
    readonly afterStarting?: (runId: string) => void;
    readonly afterStart?: (runId: string) => void;
    readonly afterMarker?: (runId: string) => void;
    readonly beforeReady?: (runId: string) => void;
  };
}

export type ContinueParkedRunResult =
  | {
      readonly status: "ready";
      readonly run_id: string;
      readonly continues: string;
      readonly previous_run_id: string;
      /** How the session's previous run ended, or why it was left open for the sweep. */
      readonly previous_run: string;
      readonly init: ContinuationInit;
    }
  | { readonly status: "refused"; readonly reason: string; readonly detail: string };

/** `guild run continue <run>`: start a run that continues a parked one, for the token's session. */
export function continueParkedRun(opts: ContinueParkedRunOpts): ContinueParkedRunResult {
  const refuse = (reason: string, detail: string): ContinueParkedRunResult => ({ status: "refused", reason, detail });
  const { root, parked_run_id: parkedId } = opts;
  const session = resolveSessionToken(root, opts.token);
  const auth = resolveTokenAuthority(root, opts.token, { ...(opts.env ? { env: opts.env } : {}) });
  if (session === null || auth.ok === false) return refuse(auth.ok === false ? auth.reason : "unknown-token", "the token names no open session run");
  if (parkedId === auth.run_id) return refuse("own-run", "a session cannot continue the run it owns");
  const parked = locateRunDir(root, parkedId);
  // A parked run is continued in place, live or archived: the continuation only reads it.
  if (parked === null) return refuse("no-run", `no run ${parkedId}`);
  if (readRunMeta(parked.dir) === null) return refuse("unmarked", `${parkedId} was started by an earlier version and cannot be continued`);
  const nowMs = (opts.now ?? (() => new Date()))().getTime();
  const view = runViewById(root, parkedId, readLifetimePolicy(root), nowMs);
  // An archived run is continuable when it was parked and never reconciled: it was archived as continued.
  const archivedParked = view?.effective_state === "archived" && view.outcome === "resumable" && !fs.existsSync(path.join(parked.dir, RUN_DISPOSITION_FILE));
  if (view === null || !(CONTINUABLE.has(view.effective_state) || archivedParked)) {
    return refuse("not-parked", `${parkedId} is ${view?.effective_state ?? "unknown"}; only a parked run can be continued`);
  }
  const kind = runClassOf(parked.dir);
  const initiative = initiativeOf(parked.dir);
  let init: ContinuationInit | null = null;
  const r = replaceSessionRun(session, {
    root,
    expect_run_id: auth.run_id,
    label: "cont",
    ...(opts.now ? { now: opts.now } : {}),
    ...(opts.lockTimeoutMs !== undefined ? { lockTimeoutMs: opts.lockTimeoutMs } : {}),
    faults: {
      ...(opts.faults?.afterStarting ? { afterStarting: opts.faults.afterStarting } : {}),
      ...(opts.faults?.beforeReady ? { beforeReady: opts.faults.beforeReady } : {}),
    },
    start: (reserved) => {
      opts.start(reserved, { run_class: kind === "session" ? "lightweight" : "full", continues: parkedId, initiative });
      opts.faults?.afterStart?.(reserved.run_id);
      const dir = locateRunDir(root, reserved.run_id)?.dir;
      if (dir === undefined || readRunMeta(dir)?.continues !== parkedId) throw new Error(`run ${reserved.run_id} does not name ${parkedId}`);
      init = initializeContinuation(root, dir, reserved.run_id, parkedId);
      createContinuationMarker(root, parkedId, reserved.run_id);
      opts.faults?.afterMarker?.(reserved.run_id);
    },
  });
  if (r.status === "busy") return refuse("busy", "the session is busy; try again");
  if (r.status === "moved") return refuse("moved", r.detail);
  if (r.status === "failed") return refuse("start-failed", r.error);
  // The session has moved on: its previous run is ended as session end would.
  let previous: string;
  try {
    previous = finishOrParkRun(root, r.previous_run_id, auth.binding_ref);
  } catch (err) {
    previous = `left open: ${err instanceof Error ? err.message : String(err)}`;
  }
  return { status: "ready", run_id: r.run_id, continues: parkedId, previous_run_id: r.previous_run_id, previous_run: previous, init: init! };
}
