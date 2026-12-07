/** Filesystem-canonical production implementation of the TaskCellBackend seam. */
import * as fs from "fs";
import * as path from "path";

import { sha256 } from "../communication/artifact-bus";
import { sliceMintedRosterForGoal, validateGoalV1 } from "../../teams";
import {
  appendTaskCellLifecycleEvent,
  type TaskCellLifecycleEventName,
} from "../../telemetry";
import { AGENT_INSTANCE_SCHEMA, TASK_ATTEMPT_SCHEMA, assertTransition, attemptLineage, validateAgentInstanceV1, validateTaskAttemptV1, type AcceptHandoffRequest, type AcceptHandoffResult, type AgentInstanceV1, type AwaitAssignmentAckResult, type AwaitReadyResult, type AwaitTerminatedResult, type CellHandle, type CollectHandoffResult, type DeliverAssignmentResult, type HeartbeatResult, type InstanceHandle, type InstanceObservation, type InstanceRef, type OpFailure, type ReapResult, type RejectHandoffRequest, type RejectHandoffResult, type SpawnCellRequest, type SpawnInstanceRequest, type SubmittedHandoff, type TaskAssignmentV2, type TaskAttemptV1, type TaskCellBackend, type TaskCellRecordSet, type TaskCellRecordStore, type TaskCellState, type TaskCellSubstrate, type TerminalOutcome, type TerminalState, type TerminateRequest, type TerminateResult, type WaitOptions } from "../../kernel/index";
import { taskCellPaths, validateTaskAssignmentV2 } from "../../state";
import {
  acknowledgeAssignment,
  readAssignmentAck,
  readTaskAssignmentV2,
  writeAgentInstanceV1,
  writeTaskAssignmentV2,
  writeTaskAttemptV1,
} from "../backends/task-assignment-v2";
import type { DispatchBindingEnvelope } from "../backends/task-assignment";
import {
  buildAcceptance,
  buildRejection,
  classifyPersistedAcceptance,
  classifyPersistedTerminal,
  classifyPersistedValidation,
  findRunAcceptances,
  gateDependencies,
  markAttemptOrphaned,
  publishPersistedLifecycleRecord,
  retainSubmittedHandoffReceipt,
  runDeterministicFloor,
  sealTerminalAttempt,
  writeAcceptanceRecord,
  writeValidationRecord,
  type IntendedAcceptance,
  type IntendedTerminal,
  type PersistedLifecycleKind,
  type PersistedPublication,
} from "./task-cell-acceptance";
import type { HandoffAcceptanceV1, HandoffValidationV1 } from "../../kernel/index";
import { publishTaskCellFile } from "./task-cell-artifact-join";
import { cellBlocked, cellCanGoDone, ledgerBoundToAssignment, readProgressLedger } from "../communication/progress-ledger";
import { DEFAULT_MAX_INSTANCES, reserveInstance, reserveRefused } from "../../security/index";
import {
  authorizeProjectedToolCall,
  checkProjectedTool,
  projectionNarrowsOnly,
  projectionRefused,
} from "../../security/index";
import { rungLossesAsRecordedLosses, type RungPlan } from "../backends/adapter-rungs";
import {
  consumeConsult,
  initAdvisorBudget,
  readAdvisorBudget,
  resolveAdvisorRounds,
  type ConsultKind,
  type ConsultResult,
} from "../../security/index";
import type {
  ExecutionHandle,
  ExecutionSpawnRequest,
  ExecutionTransportPort,
} from "../backends/execution-transport-ports";
import { isExecutionTransportId } from "../backends/execution-transport-ports";
import { durableGuildDir } from "../../state";

export type TaskCellMechanicsMode = "native" | "wrapped" | "bridged" | "emulated" | "degraded";
export interface TaskCellMechanicsResult { ok: boolean; reason: string | null }

/**
 * A spawn result. `spawn_effect` says whether a refused spawn may have left a
 * worker behind: "none" only when the refusal is proven to precede any action,
 * "unknown" once the launch action ran (or threw) without a usable outcome.
 * Absent is the legacy reading, "none".
 */
export interface TaskCellSpawnResult extends TaskCellMechanicsResult { spawn_effect?: "none" | "unknown" }

/**
 * The spawn may have started a worker the runtime cannot identify. The attempt is
 * left nonterminal and orphaned (its cap slot stays held); nothing is sealed.
 * `orphan_recorded` is bookkeeping only: false means the orphan marker write failed,
 * never that no worker exists.
 */
export class SpawnOutcomeUnknownError extends Error {
  constructor(
    readonly instance_id: string,
    readonly attempt_id: string,
    readonly logical_task_id: string,
    readonly reason: string,
    readonly orphan_recorded: boolean,
  ) {
    super(reason);
    this.name = "SpawnOutcomeUnknownError";
  }
}

/** Host mechanics only. Lifecycle semantics and durable records stay in this class. */
export interface TaskCellWorkerPort {
  readonly mode: TaskCellMechanicsMode;
  readonly losses: readonly string[];
  isAvailable(): boolean;
  spawn(input: {
    instance_id: string;
    run_id: string;
    assignment_path: string;
    instance: AgentInstanceV1;
  }): TaskCellSpawnResult;
  ready(input: { instance_id: string; run_id: string }): TaskCellMechanicsResult;
  notifyAssignment(input: {
    instance_id: string;
    run_id: string;
    assignment_path: string;
  }): TaskCellMechanicsResult;
  terminate(input: { instance_id: string; run_id: string; reason: string }): TaskCellMechanicsResult;
}

export interface FilesystemTaskCellRuntimeOpts {
  cwd: string;
  substrate: TaskCellSubstrate;
  parallelism: number;
  binding: DispatchBindingEnvelope;
  worker: TaskCellWorkerPort;
  now?: () => string;
  idFactory?: (kind: "instance" | "attempt" | "validation") => string;
  /**
   * Live worker instances this RUN may hold at once (R46/KTD30). Defaults to 4.
   * Concurrency only: the approved roster is unchanged, and terminal attempts
   * (immutable, D4) do not count against it.
   */
  maxInstances?: number;
  /** `advisorRounds` policy for cells on this runtime (KTD61). Default 2. */
  advisorRounds?: number;
  /**
   * The host family's adapter rung plan (KTD28), resolved by the composition
   * root from src/adapters/adapter.lock.json. Required: a runtime that cannot
   * say which rungs it has would be guessing. A missing spawn or tool_projection
   * rung collapses every cell to `lead_only`, and every lost rung is recorded on
   * each instance's projection. `"conformance_probe"` is the one opt-out: the
   * live-host probe measures the mechanics a rung claims, so it must not be
   * pre-collapsed by the claim it is testing.
   */
  rungPlan: RungPlan | "conformance_probe";
  /**
   * The acceptances deliverAssignment's dependency gate reads. E00 controller
   * runs pass findQualifiedRunAcceptances (CD17b, same_run); omitted, the legacy
   * findRunAcceptances reader is used, unchanged for existing callers.
   */
  dependencyAcceptances?: (cwd: string, runId: string) => readonly HandoffAcceptanceV1[];
}

/** One publish-only reconciliation observed by a reconcilePersisted* call (CD24). */
export interface RuntimeReconciliation {
  kind: PersistedLifecycleKind;
  path: string;
  sha256: string;
  outcome: "published" | "already_published";
  bus_seq: number;
  reconciled_at: string;
  cas_created_at: string | null;
  cas_preexisting: boolean;
}

export type ReconcilePersistedResult =
  | {
      ok: true;
      instance: InstanceHandle;
      /** The immutable fact time read from the persisted payload. */
      fact_at: string;
      /** When the runtime transitioned and emitted its lifecycle event. */
      runtime_transition_at: string;
      publications: RuntimeReconciliation[];
    }
  | OpFailure
  | {
      /**
       * The reconciler published and transitioned (post-state reached), then its
       * lifecycle event could not be appended. Every field is the value this call
       * actually observed; the caller must not re-transition or re-emit.
       */
      ok: false;
      failure: "lifecycle_event_incomplete";
      reason: string;
      post_state_reached: true;
      instance: InstanceHandle;
      fact_at: string;
      runtime_transition_at: string;
      publications: RuntimeReconciliation[];
    };

export interface ExecutionTransportTaskCellWorkerPortOpts {
  transport: ExecutionTransportPort;
  requestFor: (input: {
    instance_id: string;
    run_id: string;
    assignment_path: string;
    instance: AgentInstanceV1;
  }) => ExecutionSpawnRequest;
  /** A filesystem watcher/poll loop consumes the canonical assignment pointer. */
  filesystemAssignmentWakeup?: boolean;
  mode?: TaskCellMechanicsMode;
}

/**
 * Bounded adapter from the shipped execution-transport seam to TaskCell worker
 * mechanics. Unsupported operations stay explicit losses; termination is never
 * fabricated when a transport owns no closeable handle.
 */
export class ExecutionTransportTaskCellWorkerPort implements TaskCellWorkerPort {
  readonly mode: TaskCellMechanicsMode;
  readonly losses: readonly string[];
  private readonly transport: ExecutionTransportPort;
  private readonly requestFor: ExecutionTransportTaskCellWorkerPortOpts["requestFor"];
  private readonly filesystemAssignmentWakeup: boolean;
  private readonly handles = new Map<string, ExecutionHandle>();

  constructor(opts: ExecutionTransportTaskCellWorkerPortOpts) {
    this.transport = opts.transport;
    this.requestFor = opts.requestFor;
    this.filesystemAssignmentWakeup = opts.filesystemAssignmentWakeup === true;
    const losses: string[] = [];
    if (!this.transport.supports("send") && this.filesystemAssignmentWakeup) {
      losses.push("send unsupported: assignment wakeup emulated by the canonical filesystem channel");
    }
    if (!this.transport.supports("close")) {
      losses.push("close unsupported: worker termination cannot be confirmed by this transport");
    }
    this.losses = Object.freeze(losses);
    this.mode = opts.mode ?? (losses.length === 0 ? "native" : "emulated");
  }

  isAvailable(): boolean { return this.transport.supports("spawn"); }
  spawn(input: { instance_id: string; run_id: string; assignment_path: string; instance: AgentInstanceV1 }): TaskCellSpawnResult {
    if (!this.transport.supports("spawn")) return { ok: false, reason: "transport spawn unsupported", spawn_effect: "none" };
    let outcome: ReturnType<ExecutionTransportPort["spawn"]>;
    try {
      outcome = this.transport.spawn(this.requestFor(input));
    } catch (error) {
      return { ok: false, reason: `transport spawn threw: ${error instanceof Error ? error.message : String(error)}`, spawn_effect: "unknown" };
    }
    // Only a typed unsupported outcome proves no side effect; any other non-success
    // (or a success without a usable handle) happened after the launch call.
    if (outcome.status !== "succeeded" || !outcome.value) {
      return {
        ok: false,
        reason: outcome.detail ?? outcome.reason_code ?? "transport spawn failed",
        spawn_effect: outcome.status === "unsupported" ? "none" : "unknown",
      };
    }
    // A stored handle drives readiness and delivery, so it must be usable and carry the
    // port's own required transport identity, agreed by the outcome and the handle.
    const portTransport = (this.transport as { transport_id?: unknown }).transport_id;
    const value = outcome.value as unknown as { transport_id?: unknown; handle_id?: unknown } | null;
    const usable = isExecutionTransportId(portTransport) &&
      (outcome as { transport_id?: unknown }).transport_id === portTransport &&
      typeof value === "object" && value !== null && !Array.isArray(value) &&
      value.transport_id === portTransport &&
      typeof value.handle_id === "string" && value.handle_id.trim().length > 0;
    if (!usable) return { ok: false, reason: "transport spawn returned an unusable or mismatched handle", spawn_effect: "unknown" };
    this.handles.set(input.instance_id, outcome.value);
    return { ok: true, reason: null };
  }
  ready(input: { instance_id: string; run_id: string }): TaskCellMechanicsResult {
    return this.handles.has(input.instance_id)
      ? { ok: true, reason: this.mode === "native" ? null : "spawn-confirmed readiness (recorded emulation)" }
      : { ok: false, reason: "no transport handle" };
  }
  notifyAssignment(input: { instance_id: string; run_id: string; assignment_path: string }): TaskCellMechanicsResult {
    const handle = this.handles.get(input.instance_id);
    if (!handle) return { ok: false, reason: "no transport handle" };
    if (this.transport.supports("send")) {
      const outcome = this.transport.send(handle, input.assignment_path);
      return outcome.status === "succeeded"
        ? { ok: true, reason: null }
        : { ok: false, reason: outcome.detail ?? outcome.reason_code ?? "assignment send failed" };
    }
    return this.filesystemAssignmentWakeup
      ? { ok: true, reason: "canonical filesystem assignment channel (recorded emulation)" }
      : { ok: false, reason: "transport cannot deliver an assignment and no filesystem wakeup was declared" };
  }
  terminate(input: { instance_id: string; run_id: string; reason: string }): TaskCellMechanicsResult {
    const handle = this.handles.get(input.instance_id);
    if (!handle) return { ok: false, reason: "no transport handle" };
    if (!this.transport.supports("close")) {
      return { ok: false, reason: "transport cannot confirm worker termination" };
    }
    if (this.transport.supports("interrupt")) {
      const interrupted = this.transport.interrupt(handle, input.reason);
      if (interrupted.status !== "succeeded") {
        return { ok: false, reason: interrupted.detail ?? interrupted.reason_code ?? "interrupt failed" };
      }
    }
    const closed = this.transport.close(handle);
    if (closed.status !== "succeeded") {
      return { ok: false, reason: closed.detail ?? closed.reason_code ?? "close failed" };
    }
    this.handles.delete(input.instance_id);
    return { ok: true, reason: null };
  }
}

interface Live {
  cell: CellHandle;
  handle: InstanceHandle;
  state: TaskCellState;
}


function readJson(file: string): unknown | null {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
}

/**
 * The port a `lead_only` cell runs on: NO transport at all.
 *
 * `lead_only` binds the parent orchestrator as the lead and executes the lane in
 * that session (TaskCell resolved decision 2). Round 2 found the runtime still
 * calling `notifyAssignment`, so a real transport port answered "no transport
 * handle" and the cell failed on a substrate it was never supposed to touch.
 * Every operation here is a no-op that succeeds, and the isolation loss is
 * recorded on the instance rather than implied by a silent success.
 */
const IN_SESSION_PORT: TaskCellWorkerPort = Object.freeze({
  mode: "degraded" as const,
  losses: Object.freeze([
    "no_isolation: lead_only binds the parent session; no worker process, no transport",
  ]),
  isAvailable: () => true,
  spawn: () => ({ ok: true, reason: null }),
  ready: () => ({ ok: true, reason: null }),
  notifyAssignment: () => ({ ok: true, reason: null }),
  terminate: () => ({ ok: true, reason: null }),
});

/** A dispatch refused because the role is outside the cell's goal slice (R73). */
export class GoalSliceRefusedError extends Error {
  readonly next_need = "mint" as const;
  constructor(
    readonly worker_role: string,
    readonly goal_id: string,
    reason: string,
  ) {
    super(`goal_slice_refused: ${reason}`);
    this.name = "GoalSliceRefusedError";
  }
}

export class FilesystemTaskCellRuntime implements TaskCellBackend, TaskCellRecordStore {
  readonly substrate: TaskCellSubstrate;
  readonly parallelism: number;
  readonly records: TaskCellRecordStore = this;
  readonly mechanics_mode: TaskCellMechanicsMode;
  readonly recorded_losses: readonly string[];
  private readonly cwd: string;
  private readonly binding: DispatchBindingEnvelope;
  private readonly worker: TaskCellWorkerPort;
  private readonly now: () => string;
  private readonly idFactory: (kind: "instance" | "attempt" | "validation") => string;
  private readonly cells = new Map<string, CellHandle>();
  private readonly live = new Map<string, Live>();
  /** Instances bound to the parent as lead — no process was spawned for them. */
  private readonly leadOnly = new Set<string>();
  private seq = 0;
  private telemetrySeq = 0;
  readonly maxInstances: number;
  readonly advisorRounds: number;
  readonly rungPlan: RungPlan | "conformance_probe";
  /** Cells the rung plan collapsed from an isolated fanout to `lead_only`. */
  private readonly rungCollapsed = new Set<string>();
  private readonly dependencyAcceptances: (cwd: string, runId: string) => readonly HandoffAcceptanceV1[];

  constructor(opts: FilesystemTaskCellRuntimeOpts) {
    if (!Number.isInteger(opts.parallelism) || opts.parallelism < 1) throw new Error("parallelism must be >= 1");
    this.cwd = path.resolve(opts.cwd);
    this.substrate = opts.substrate;
    this.parallelism = opts.parallelism;
    this.binding = opts.binding;
    this.worker = opts.worker;
    this.mechanics_mode = opts.worker.mode;
    this.recorded_losses = [...opts.worker.losses];
    this.now = opts.now ?? (() => new Date().toISOString());
    this.idFactory = opts.idFactory ?? ((kind) => `${kind}-${process.pid}-${++this.seq}`);
    const cap = opts.maxInstances ?? DEFAULT_MAX_INSTANCES;
    if (!Number.isInteger(cap) || cap < 1) throw new Error("maxInstances must be an integer >= 1");
    this.maxInstances = cap;
    this.advisorRounds = opts.advisorRounds ?? resolveAdvisorRounds(null);
    if (opts.rungPlan === undefined || opts.rungPlan === null) {
      throw new Error("rungPlan is required: pass the host family's adapter rung plan (KTD28)");
    }
    this.rungPlan = opts.rungPlan;
    this.dependencyAcceptances = opts.dependencyAcceptances
      ?? ((cwd, runId) => findRunAcceptances(cwd, runId).map((x) => x.acceptance));
  }


  /**
   * The transport for one instance. A `lead_only` instance gets the in-session
   * port, so NO call reaches the real transport — not spawn, not notify, not
   * terminate. One selector instead of a branch at each call site: a future
   * operation added to the seam cannot forget the lead_only case.
   */
  private port(instanceId: string): TaskCellWorkerPort {
    return this.leadOnly.has(instanceId) ? IN_SESSION_PORT : this.worker;
  }

  contentHash(content: string | Buffer): string { return `sha256:${sha256(content)}`; }
  isAvailable(): boolean { return this.worker.isAvailable(); }

  async spawnCell(req: SpawnCellRequest): Promise<CellHandle> {
    if (this.cells.has(req.cell_id)) throw new Error(`cell already spawned: ${req.cell_id}`);
    if (req.goal !== undefined && (validateGoalV1(req.goal) === null || req.goal.id !== req.goal_id)) {
      throw new Error(`cell ${req.cell_id} carries a goal that is not a valid guild.goal.v1 for goal_id ${req.goal_id}`);
    }
    // KTD28: a host that cannot spawn, or cannot project a reduced tool set,
    // never fakes isolation. The cell collapses to `lead_only` in the parent and
    // the loss is recorded on every instance it later spawns.
    const collapse =
      this.rungPlan !== "conformance_probe" && this.rungPlan.spawn === "lead_only" && req.fanout !== "lead_only";
    if (collapse) this.rungCollapsed.add(req.cell_id);
    const cell: CellHandle = Object.freeze({
      ...req,
      fanout: collapse ? ("lead_only" as const) : req.fanout,
      instance_ids: Object.freeze([] as string[]),
    });
    this.cells.set(req.cell_id, cell);
    return cell;
  }

  async spawnInstance(cell: CellHandle, req: SpawnInstanceRequest): Promise<InstanceHandle> {
    const known = this.cells.get(cell.cell_id);
    if (!known) throw new Error(`unknown cell: ${cell.cell_id}`);
    // A lead_only cell runs in the parent session, so an unavailable transport is
    // not its problem — requiring one would make the collapse-to-parent path
    // depend on the substrate it exists to avoid.
    if (known.fanout !== "lead_only" && !this.worker.isAvailable()) {
      throw new Error(`${this.substrate} TaskCell worker substrate is unavailable`);
    }
    if (known.goal) this.assertInGoalSlice(known, req.worker_role);
    // Admission RESERVES, it does not observe: the count and the claim happen
    // together under the run lock, and the claim IS this attempt's live marker —
    // the `attempt.json` the real record will complete. So there is no window in
    // which a slot is counted twice, and no window in which it is counted zero
    // times either.
    const attemptNumber = attemptLineage(req).attempt;
    const claim = reserveInstance({
      cwd: this.cwd,
      run_id: cell.run_id,
      logical_task_id: cell.logical_task_id,
      attempt: attemptNumber,
      max: this.maxInstances,
      now: this.now,
    });
    if (reserveRefused(claim)) throw new Error(`${claim.failure}: ${claim.reason}`);
    try {
      return await this.spawnReserved(cell, known, req);
    } catch (error) {
      // An unknown spawn is thrown only after the real attempt record replaced the
      // placeholder; that attempt holds the slot, and a release (a no-op there) must
      // not be able to mask the typed error with its own lock failure.
      if (error instanceof SpawnOutcomeUnknownError) throw error;
      // ONLY on failure. On success the attempt record has replaced the
      // placeholder and IS the live marker; releasing then would hand back a slot
      // the run is still holding.
      claim.reservation.release();
      throw error;
    }
  }

  private async spawnReserved(
    cell: CellHandle,
    known: CellHandle,
    req: SpawnInstanceRequest,
  ): Promise<InstanceHandle> {
    const leadOnlyCell = known.fanout === "lead_only";
    const lineage = attemptLineage(req);
    const instanceId = this.idFactory("instance");
    const attemptId = this.idFactory("attempt");
    const createdAt = this.now();
    const instance: AgentInstanceV1 = {
      schema_version: AGENT_INSTANCE_SCHEMA,
      instance_id: instanceId,
      run_id: cell.run_id,
      cell_id: cell.cell_id,
      logical_task_id: cell.logical_task_id,
      task_run_id: req.task_run_id,
      attempt: lineage.attempt,
      attempt_id: attemptId,
      worker_role: req.worker_role,
      specialist_type_id: req.specialist_type_id,
      specialist_type_version: req.specialist_type_version,
      specialist_type_hash: req.specialist_type_hash,
      specialist_profile_id: req.specialist_profile_id,
      specialist_profile_hash: req.specialist_profile_hash,
      host_id: req.host_id,
      adapter_id: req.adapter_id,
      host_capabilities_hash: req.host_capabilities_hash,
      substrate: this.substrate,
      model_tier: req.model_tier,
      model_id: req.model_id ?? null,
      context_bundle_id: req.context_bundle_id,
      context_bundle_hash: req.context_bundle_hash,
      // `lead_only` collapses isolation into the parent. The loss is RECORDED on
      // the instance's own projection — the contract's home for recorded losses —
      // so a reader of the run tree sees it without consulting a log.
      projection: {
        ...req.projection,
        recorded_losses: [
          ...req.projection.recorded_losses,
          ...(leadOnlyCell
            ? [
                {
                  capability: "task_cell.isolation",
                  mapping: "lead_only",
                  loss:
                    `cell ${cell.cell_id} bound to lead_binding_id ` +
                    `${known.lead.lead_binding_id ?? "unset"}; no worker process spawned, ` +
                    `the parent's context runs the lane` +
                    (this.rungCollapsed.has(cell.cell_id) ? " (collapsed by the adapter rung plan)" : ""),
                },
              ]
            : []),
          ...(this.rungPlan === "conformance_probe" ? [] : rungLossesAsRecordedLosses(this.rungPlan)),
        ],
      },
      budgets: req.budgets,
      created_at: createdAt,
      started_at: null,
      terminated_at: null,
      terminal_state: null,
      terminal_reason: null,
    };
    if (!validateAgentInstanceV1(instance)) throw new Error("invalid guild.agent_instance.v1");
    const attempt: TaskAttemptV1 = {
      schema_version: TASK_ATTEMPT_SCHEMA,
      run_id: cell.run_id,
      cell_id: cell.cell_id,
      logical_task_id: cell.logical_task_id,
      task_run_id: req.task_run_id,
      attempt: lineage.attempt,
      attempt_id: attemptId,
      previous_attempt_id: lineage.previous_attempt_id ?? null,
      retry_reason: lineage.retry_reason ?? null,
      instance_id: instanceId,
      created_at: createdAt,
      terminal_state: null,
      terminal_reason: null,
      terminated_at: null,
      immutable: false,
      orphaned: false,
      reap_attempts: 0,
    };
    writeTaskAttemptV1(this.cwd, attempt, this.binding);
    writeAgentInstanceV1(this.cwd, instance, this.binding);
    const paths = taskCellPaths({ run_id: cell.run_id, logical_task_id: cell.logical_task_id, attempt: lineage.attempt, instance_id: instanceId });
    this.publish(instance, "attempt", paths.attempt_path, createdAt, true);
    this.publish(instance, "instance", paths.instance_path, createdAt, true);
    if (fs.existsSync(path.resolve(this.cwd, req.context_bundle_id))) {
      this.publish(instance, "context", req.context_bundle_id, createdAt, true);
    }
    const handle: InstanceHandle = Object.freeze({
      instance_id: instanceId, cell_id: cell.cell_id, run_id: cell.run_id,
      logical_task_id: cell.logical_task_id, task_run_id: req.task_run_id,
      attempt: lineage.attempt, attempt_id: attemptId, worker_role: req.worker_role,
      substrate: this.substrate, state: "instantiated",
    });
    const contextPath = path.resolve(this.cwd, req.context_bundle_id);
    const contextBytes = (() => {
      try {
        const stat = fs.statSync(contextPath);
        return stat.isFile() ? stat.size : 0;
      } catch { return 0; }
    })();
    this.emitLifecycle(instance, "spawn_started", createdAt, {
      specialist_type_hash: instance.specialist_type_hash,
      specialist_profile_hash: instance.specialist_profile_hash,
      context_bundle_hash: instance.context_bundle_hash,
      host_capabilities_hash: instance.host_capabilities_hash,
      projection_hash: `sha256:${sha256(JSON.stringify(instance.projection))}`,
      context_bundle_bytes: contextBytes,
    });
    // `lead_only` binds the PARENT as lead and spawns nothing (TaskCell resolved
    // decision 2). Round 1 recorded the binding and then spawned anyway, which
    // paid for a process the cell had already decided it did not need. The
    // records are still written — the cell is auditable either way — and the
    // collapsed isolation is a RECORDED loss, not a silent one.
    if (leadOnlyCell) {
      this.leadOnly.add(instanceId);
      this.emitLifecycle(instance, "spawned", this.now());
    } else {
      let spawned: TaskCellSpawnResult;
      try {
        spawned = this.worker.spawn({ instance_id: instanceId, run_id: cell.run_id, assignment_path: paths.assignment_path, instance });
      } catch (error) {
        spawned = { ok: false, reason: `spawn threw: ${error instanceof Error ? error.message : String(error)}`, spawn_effect: "unknown" };
      }
      // A worker may be live: never seal or emit a terminal event; the nonterminal
      // attempt keeps the cap slot (instance-cap counts it) until a confirmed teardown.
      const unknownOutcome = (reason: string): SpawnOutcomeUnknownError => {
        let orphanRecorded = true;
        try {
          markAttemptOrphaned(this.cwd, this.ids(handle), this.binding);
        } catch {
          orphanRecorded = false;
        }
        return new SpawnOutcomeUnknownError(instanceId, attemptId, cell.logical_task_id, reason, orphanRecorded);
      };
      if (!spawned.ok && spawned.spawn_effect === "unknown") throw unknownOutcome(spawned.reason ?? "spawn outcome unknown");
      if (!spawned.ok) {
        const failedAt = this.now();
        sealTerminalAttempt({ cwd: this.cwd, binding: this.binding, ids: this.ids(handle), terminal_state: "failed", reason: spawned.reason ?? "spawn failed", now: () => failedAt });
        this.emitLifecycle(instance, "failed", failedAt);
        throw new Error(spawned.reason ?? "TaskCell worker spawn failed");
      }
      try {
        this.emitLifecycle(instance, "spawned", this.now());
      } catch (error) {
        // The worker did start; losing its spawned event leaves it physically unknown, not failed.
        throw unknownOutcome(`spawned_event_failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    const nextCell = Object.freeze({ ...known, instance_ids: Object.freeze([...known.instance_ids, instanceId]) });
    this.cells.set(cell.cell_id, nextCell);
    this.live.set(instanceId, { cell: nextCell, handle, state: "instantiated" });
    return handle;
  }

  async awaitReady(instance: InstanceHandle, _opts?: WaitOptions): Promise<AwaitReadyResult> {
    const live = this.mustLive(instance);
    if (live.state !== "instantiated") return this.failure(live, "illegal_state", `expected instantiated, got ${live.state}`);
    // Nothing was spawned for a lead_only cell, so there is no worker to probe;
    // asking the port would be asking about a process that does not exist.
    if (!this.leadOnly.has(instance.instance_id)) {
      const ready = this.port(instance.instance_id).ready({ instance_id: instance.instance_id, run_id: instance.run_id });
      if (!ready.ok) return this.forceTerminal(live, "timed_out", ready.reason ?? "worker did not become ready");
    }
    this.transition(live, "ready");
    this.emitLifecycle(live.handle, "ready", this.now());
    return { ok: true, instance: this.snapshot(live) };
  }

  async deliverAssignment(instance: InstanceHandle, raw: unknown): Promise<DeliverAssignmentResult> {
    const live = this.mustLive(instance);
    if (live.state !== "ready") return this.failure(live, "illegal_state", `expected ready, got ${live.state}`);
    const assignment = validateTaskAssignmentV2(raw);
    if (!assignment) return this.forceTerminal(live, "failed", "malformed guild.task_assignment.v2", "malformed_assignment");
    if (assignment.instance_id !== instance.instance_id || assignment.run_id !== instance.run_id ||
        assignment.task_run_id !== instance.task_run_id || assignment.attempt !== instance.attempt) {
      return this.forceTerminal(live, "failed", "assignment identity does not match instance", "identity_mismatch");
    }
    // R73 / KTD62, delivery side: the role is FIXED at spawn and the goal slice is
    // re-applied here. Spawn checked `worker_role` against the slice, but an
    // assignment naming a different role (a minted one outside the goal, or any
    // role the instance was not spawned as) reached the worker unchecked (codex
    // G-lane r4).
    const spawnedRecord = this.instanceRecord(instance);
    if (assignment.worker_role !== spawnedRecord.worker_role) {
      return this.forceTerminal(
        live,
        "failed",
        `assignment role '${assignment.worker_role}' does not match the spawned role '${spawnedRecord.worker_role}' (R73)`,
        "not_authorized",
      );
    }
    const owningCell = this.cells.get(instance.cell_id);
    if (owningCell?.goal) {
      try {
        this.assertInGoalSlice(owningCell, assignment.worker_role);
      } catch (err) {
        if (err instanceof GoalSliceRefusedError) return this.forceTerminal(live, "failed", err.message, "not_authorized");
        throw err;
      }
    }
    // KTD28, spawn side: an ISOLATED worker with no projected tool set is refused
    // rather than handed the parent's full authority. Isolation that is claimed
    // but not applied is worse than a recorded `lead_only` fallback, because
    // downstream reads the assignment and believes the scope.
    const isolated = this.isolatedSubstrate() && !this.leadOnly.has(instance.instance_id);
    if (isolated) {
      const spawnGate = checkProjectedTool({
        projection: assignment.projection,
        tool: "__spawn__",
        isolated: true,
      });
      if (projectionRefused(spawnGate) && spawnGate.refusal === "unprojectable_isolated_spawn") {
        return this.forceTerminal(live, "failed", spawnGate.reason, "not_authorized");
      }
    }
    // The projection is FIXED at spawn. An assignment may drop tools from it and
    // never add: round 1 let a cell spawned with ["Read"] be handed an assignment
    // carrying ["Read","Bash"], and the widened set silently became the worker's
    // authority for the rest of the lane.
    const narrowing = projectionNarrowsOnly({
      spawned: spawnedRecord.projection,
      delivered: assignment.projection,
    });
    if (projectionRefused(narrowing)) {
      return this.forceTerminal(live, "failed", narrowing.reason, "not_authorized");
    }
    const gate = gateDependencies(assignment.dependencies, this.dependencyAcceptances(this.cwd, assignment.run_id));
    if (!gate.ready) return { ...this.failure(live, "dependencies_blocked", `blocked on ${gate.blocked_on.join(", ")}`), blocked_on: gate.blocked_on };
    const assignmentPath = writeTaskAssignmentV2(this.cwd, assignment, this.binding);
    this.publish(this.instanceRecord(instance), "assignment", assignment.assignment_path, assignment.written_at, true);
    if (fs.existsSync(path.resolve(this.cwd, assignment.context_bundle_id))) {
      this.publish(this.instanceRecord(instance), "context", assignment.context_bundle_id, assignment.written_at, true);
    }
    if (this.leadOnly.has(instance.instance_id)) {
      // Delivered IN-SESSION: the parent is the lead and the worker, so delivery
      // and acknowledgement are the same act. No transport call is made at all.
      acknowledgeAssignment(this.cwd, assignment, this.now, this.binding);
    } else {
      const notified = this.worker.notifyAssignment({ instance_id: instance.instance_id, run_id: instance.run_id, assignment_path: assignment.assignment_path });
      if (!notified.ok) return this.forceTerminal(live, "failed", notified.reason ?? "assignment delivery failed");
    }
    this.transition(live, "assigned");
    this.emitLifecycle(live.handle, "assignment_delivered", this.now());
    return { ok: true, instance: this.snapshot(live), assignment, assignment_path: assignmentPath };
  }

  async awaitAssignmentAck(instance: InstanceHandle, _opts?: WaitOptions): Promise<AwaitAssignmentAckResult> {
    const live = this.mustLive(instance);
    if (live.state !== "assigned") return this.failure(live, "illegal_state", `expected assigned, got ${live.state}`);
    const ack = readAssignmentAck(this.cwd, this.ids(instance));
    if (!ack) return this.forceTerminal(live, "timed_out", "assignment acknowledgement timed out", "timed_out");
    this.transition(live, "assignment_acknowledged");
    // A synchronous worker may write its durable ack inside notifyAssignment,
    // before deliverAssignment can append assignment_delivered. The ack record
    // preserves the worker-observed time; the ordered lifecycle ledger records
    // when the runtime observed the gate, so replay remains monotonic.
    const observedAt = this.now();
    this.emitLifecycle(live.handle, "assignment_acknowledged", observedAt);
    this.transition(live, "running");
    this.emitLifecycle(live.handle, "running", observedAt);
    return { ok: true, instance: this.snapshot(live), acknowledged_at: ack.acknowledged_at };
  }

  async observe(ref: InstanceRef): Promise<InstanceObservation | null> {
    const live = this.live.get(ref.instance_id);
    if (!live || live.handle.run_id !== ref.run_id) return null;
    const paths = taskCellPaths(this.ids(live.handle));
    const instance = validateAgentInstanceV1(readJson(path.resolve(this.cwd, paths.instance_path)));
    const attempt = validateTaskAttemptV1(readJson(path.resolve(this.cwd, paths.attempt_path)));
    if (!instance || !attempt) return null;
    const assignment = readTaskAssignmentV2(this.cwd, paths.assignment_path);
    const heartbeat = readJson(path.resolve(this.cwd, paths.heartbeat_path)) as Record<string, unknown> | null;
    return { handle: this.snapshot(live), instance, attempt, assignment, last_heartbeat_at: typeof heartbeat?.at === "string" ? heartbeat.at : null };
  }

  async heartbeat(ref: InstanceRef, at: string): Promise<HeartbeatResult> {
    const live = this.live.get(ref.instance_id);
    if (!live || live.handle.run_id !== ref.run_id) {
      return { ok: false, instance: this.unknownHandle(ref), last_heartbeat_at: null };
    }
    const paths = taskCellPaths(this.ids(live.handle));
    fs.writeFileSync(path.resolve(this.cwd, paths.heartbeat_path), JSON.stringify({ schema_version: "guild.task_cell_heartbeat.v1", instance_id: ref.instance_id, at }, null, 2) + "\n");
    this.publish(this.instanceRecord(live.handle), "heartbeat", paths.heartbeat_path, at, true);
    return { ok: true, instance: this.snapshot(live), last_heartbeat_at: at };
  }

  async collectHandoff(instance: InstanceHandle, _opts?: WaitOptions): Promise<CollectHandoffResult> {
    const live = this.mustLive(instance);
    if (live.state !== "running") return this.failure(live, "illegal_state", `expected running, got ${live.state}`);
    const paths = taskCellPaths(this.ids(instance));
    const submitted = readJson(path.resolve(this.cwd, paths.handoff_path)) as SubmittedHandoff | null;
    const assignment = readTaskAssignmentV2(this.cwd, paths.assignment_path);
    if (!submitted || !assignment) return this.failure(live, "timed_out", "handoff not submitted");
    this.transition(live, "handoff_submitted");
    this.emitLifecycle(live.handle, "handoff_submitted", this.now());
    const retained = retainSubmittedHandoffReceipt({ cwd: this.cwd, assignment, submitted });
    const submittedRecord = submitted as unknown as Record<string, unknown>;
    const submittedForValidation: SubmittedHandoff = retained
      ? { ...retained, schema_valid: true }
      : {
          receipt_id: typeof submittedRecord.receipt_id === "string" ? submittedRecord.receipt_id : "invalid-receipt-id",
          receipt_path: typeof submittedRecord.receipt_path === "string" ? submittedRecord.receipt_path : "invalid-receipt-path",
          schema_valid: false,
          claimed_changed_files: Array.isArray(submittedRecord.claimed_changed_files)
            ? submittedRecord.claimed_changed_files.filter((value): value is string => typeof value === "string")
            : [],
          acceptance_tests_passed: Array.isArray(submittedRecord.acceptance_tests_passed)
            ? submittedRecord.acceptance_tests_passed.filter((value): value is string => typeof value === "string")
            : [],
          submitted_at: typeof submittedRecord.submitted_at === "string" ? submittedRecord.submitted_at : this.now(),
        };
    if (retained) {
      fs.writeFileSync(
        path.resolve(this.cwd, paths.handoff_path),
        `${JSON.stringify(submittedForValidation, null, 2)}\n`,
        "utf8",
      );
    }
    const validation = runDeterministicFloor({ assignment, submitted: submittedForValidation, validationResultId: this.idFactory("validation"), now: this.now });
    writeValidationRecord(this.cwd, validation, this.binding);
    if (validation.result !== "passed") return { ...this.failure(live, "validation_failed", validation.reason ?? "validation failed"), validation };
    this.transition(live, "handoff_validated");
    this.emitLifecycle(live.handle, "handoff_validated", validation.validated_at);
    return { ok: true, instance: this.snapshot(live), validation };
  }

  async acceptHandoff(instance: InstanceHandle, req: AcceptHandoffRequest): Promise<AcceptHandoffResult> {
    const live = this.mustLive(instance);
    if (live.state !== "handoff_validated") return this.failure(live, "illegal_state", `expected handoff_validated, got ${live.state}`);
    const validation = this.validationRecord(instance);
    if (!validation) return this.failure(live, "validation_failed", "missing validation record");
    // R46: the acceptance authority may not release a cell whose done_when
    // oracles are unsettled — and a cell that declared NO oracles has nothing to
    // settle, so it can never reach done. The ledger is the authority here, not
    // the receipt: a receipt on disk has never been sufficient (D5).
    const assignment = readTaskAssignmentV2(
      this.cwd,
      taskCellPaths(this.ids(instance)).assignment_path,
    );
    if (!assignment) {
      return this.failure(live, "malformed_assignment", "no readable assignment for this instance");
    }
    const ledger = readProgressLedger({
      cwd: this.cwd,
      run_id: instance.run_id,
      logical_task_id: instance.logical_task_id,
    });
    // The ledger must be THIS assignment's. Round 1 only asked "is some ledger on
    // disk satisfied", so an oracle-less assignment inherited a passing ledger a
    // different assignment had written for the same logical task — a retry could
    // be released by the previous attempt's evidence.
    const bound = ledgerBoundToAssignment(ledger, assignment);
    if (cellBlocked(bound)) return this.failure(live, "validation_failed", bound.reason);
    const done = cellCanGoDone(ledger);
    if (cellBlocked(done)) return this.failure(live, "validation_failed", done.reason);
    try {
      const acceptance = buildAcceptance({ validation, acceptancePolicyVersion: req.acceptance_policy_version, authoritiesRequired: req.authorities_required, authoritiesObserved: req.authorities_observed, reviewerCellId: req.reviewer_cell_id, reviewIndependence: req.review_independence, now: this.now });
      writeAcceptanceRecord(this.cwd, acceptance, this.binding);
      this.transition(live, "handoff_accepted");
      this.emitLifecycle(live.handle, "handoff_accepted", acceptance.downstream_release_at ?? acceptance.termination_authorized_at ?? this.now());
      return { ok: true, instance: this.snapshot(live), acceptance };
    } catch (error) {
      return this.failure(live, "not_authorized", error instanceof Error ? error.message : String(error));
    }
  }

  async rejectHandoff(instance: InstanceHandle, req: RejectHandoffRequest): Promise<RejectHandoffResult> {
    const live = this.mustLive(instance);
    if (live.state !== "handoff_submitted" && live.state !== "handoff_validated") return this.failure(live, "illegal_state", `cannot reject from ${live.state}`);
    const validation = this.validationRecord(instance);
    if (!validation) return this.failure(live, "validation_failed", "missing validation record");
    const acceptance = buildRejection({ validation, acceptancePolicyVersion: req.acceptance_policy_version, authoritiesRequired: req.authorities_required, authoritiesObserved: req.authorities_observed, reviewerCellId: req.reviewer_cell_id, reason: req.reason, now: this.now });
    writeAcceptanceRecord(this.cwd, acceptance, this.binding);
    const terminated = await this.terminate(instance, { force: true, forced_state: "rejected", reason: req.reason });
    if (!terminated.ok) {
      const failed = terminated as OpFailure;
      return {
        ok: false,
        failure: failed.failure,
        reason: failed.reason,
        instance: failed.instance,
        ...(failed.blocked_on ? { blocked_on: failed.blocked_on } : {}),
      };
    }
    return { ok: true, instance: terminated.instance, acceptance };
  }

  // ── CD24 · in-process reconciliation of persisted, unpublished records ──────
  //
  // Live-owner only: each method publishes the EXACT persisted bytes at the
  // current clock, then transitions and emits at the current clock. Payload
  // fact times are never rewritten. Refused outside its pre-state
  // (illegal_state) and on absent or conflicting records. Never called by
  // record-loss and never exposed as a CLI subcommand.

  private reconciliationFrom(p: PersistedPublication): RuntimeReconciliation {
    return {
      kind: p.kind, path: p.path, sha256: p.sha256, outcome: p.outcome, bus_seq: p.bus_seq,
      reconciled_at: p.reconciled_at, cas_created_at: p.cas_created_at, cas_preexisting: p.cas_preexisting,
    };
  }

  /**
   * handoff_validated + a persisted_matching acceptance → handoff_accepted.
   * `intended` is the acceptance input the controller pinned in pre.json; when
   * omitted, the persisted record must reproduce byte-for-byte from its own
   * authority fields over this instance's validation (a self-consistent record
   * the canonical writer produced), with its fact time not before validation.
   */
  async reconcilePersistedAcceptance(instance: InstanceHandle, intended?: IntendedAcceptance): Promise<ReconcilePersistedResult> {
    const live = this.mustLive(instance);
    if (live.state !== "handoff_validated") return this.failure(live, "illegal_state", `expected handoff_validated, got ${live.state}`);
    const ids = this.ids(instance);
    const validation = this.validationRecord(instance);
    if (!validation || validation.result !== "passed") return this.failure(live, "validation_failed", "no passed validation record");
    const assignment = readTaskAssignmentV2(this.cwd, taskCellPaths(ids).assignment_path);
    if (!assignment) return this.failure(live, "malformed_assignment", "no readable assignment for this instance");
    const ledger = readProgressLedger({ cwd: this.cwd, run_id: ids.run_id, logical_task_id: ids.logical_task_id });
    const bound = ledgerBoundToAssignment(ledger, assignment);
    if (cellBlocked(bound)) return this.failure(live, "validation_failed", bound.reason);
    const done = cellCanGoDone(ledger);
    if (cellBlocked(done)) return this.failure(live, "validation_failed", done.reason);
    const target = intended ?? this.selfIntendedAcceptance(ids, validation);
    if (target === null) return this.failure(live, "not_authorized", "persisted acceptance absent or unreadable");
    const persisted = classifyPersistedAcceptance(this.cwd, ids, target);
    if (persisted.kind !== "persisted_matching") {
      return this.failure(live, "not_authorized", `acceptance ${persisted.kind}${persisted.kind === "persisted_conflicting" ? `: ${persisted.reason}` : ""}`);
    }
    const missing = persisted.record.authorities_required.filter(
      (a) => !persisted.record.authorities_observed.some((o) => o.authority === a && o.decision === "accepted"),
    );
    if (missing.length > 0 || persisted.record.downstream_release_at === null) {
      return this.failure(live, "not_authorized", "persisted acceptance does not release downstream");
    }
    const publications = [this.reconciliationFrom(publishPersistedLifecycleRecord(this.cwd, ids, "acceptance", this.binding, this.now))];
    const at = this.now();
    this.transition(live, "handoff_accepted");
    return this.emitAfterReconciledTransition(live, "handoff_accepted", at, persisted.record.termination_authorized_at as string, publications);
  }

  /**
   * handoff_submitted + a persisted validation → handoff_validated (passed) or a
   * validation_failed result (failed), after publishing the exact bytes.
   * `expected` is the controller's in-memory validation; when omitted, the
   * persisted record is used if it is this instance's well-formed validation.
   */
  async reconcilePersistedValidation(instance: InstanceHandle, expected?: HandoffValidationV1): Promise<ReconcilePersistedResult> {
    const live = this.mustLive(instance);
    if (live.state !== "handoff_submitted") return this.failure(live, "illegal_state", `expected handoff_submitted, got ${live.state}`);
    const ids = this.ids(instance);
    const target = expected ?? this.validationRecord(instance);
    if (!target) return this.failure(live, "validation_failed", "persisted validation absent or unreadable");
    const persisted = classifyPersistedValidation(this.cwd, ids, target);
    if (persisted.kind !== "persisted_matching") {
      return this.failure(live, "not_authorized", `validation ${persisted.kind}${persisted.kind === "persisted_conflicting" ? `: ${persisted.reason}` : ""}`);
    }
    const publications: RuntimeReconciliation[] = [];
    publications.push(this.reconciliationFrom(publishPersistedLifecycleRecord(this.cwd, ids, "validation", this.binding, this.now)));
    if (persisted.record.result !== "passed") {
      return this.failure(live, "validation_failed", persisted.record.reason ?? "validation failed");
    }
    const at = this.now();
    this.transition(live, "handoff_validated");
    return this.emitAfterReconciledTransition(live, "handoff_validated", at, persisted.record.validated_at, publications);
  }

  /**
   * A non-terminal live instance whose terminal seal persisted → that terminal
   * state, after publishing the exact attempt, instance and terminal bytes.
   * `intended` is the seal request; when omitted, the persisted immutable
   * attempt's own state and reason are used.
   */
  async reconcilePersistedTerminal(instance: InstanceHandle, intended?: IntendedTerminal): Promise<ReconcilePersistedResult> {
    const live = this.mustLive(instance);
    if (["terminated", "failed", "cancelled", "timed_out", "rejected"].includes(live.state)) {
      return this.failure(live, "illegal_state", `${live.state} is terminal`);
    }
    const ids = this.ids(instance);
    const attempt = this.attemptRecord(instance);
    if (!attempt?.immutable || attempt.terminal_state === null) return this.failure(live, "illegal_state", "no persisted terminal attempt");
    const target: IntendedTerminal = intended ?? { terminal_state: attempt.terminal_state, reason: attempt.terminal_reason };
    const persisted = classifyPersistedTerminal(this.cwd, ids, target);
    if (persisted.kind !== "persisted_matching") {
      return this.failure(live, "not_authorized", `terminal ${persisted.kind}${persisted.kind === "persisted_conflicting" ? `: ${persisted.reason}` : ""}`);
    }
    const publications = (["attempt", "instance", "terminal"] as const).map((kind) =>
      this.reconciliationFrom(publishPersistedLifecycleRecord(this.cwd, ids, kind, this.binding, this.now)));
    const state = persisted.record.terminal_state as TerminalState;
    const at = this.now();
    live.state = state;
    return this.emitAfterReconciledTransition(live, state, at, persisted.record.terminated_at as string, publications);
  }

  /**
   * Emit the post-transition lifecycle event exactly once. A failed append (marker
   * or event line) after the state advanced is returned as structured
   * lifecycle_event_incomplete with the metadata this call observed; it is never
   * retried, re-emitted or turned back into a pre-state.
   */
  private emitAfterReconciledTransition(
    live: Live,
    eventName: TaskCellLifecycleEventName,
    at: string,
    factAt: string,
    publications: RuntimeReconciliation[],
  ): ReconcilePersistedResult {
    try {
      this.emitLifecycle(live.handle, eventName, at);
    } catch (error) {
      return {
        ok: false, failure: "lifecycle_event_incomplete", reason: error instanceof Error ? error.message : String(error),
        post_state_reached: true, instance: this.snapshot(live), fact_at: factAt, runtime_transition_at: at, publications,
      };
    }
    return { ok: true, instance: this.snapshot(live), fact_at: factAt, runtime_transition_at: at, publications };
  }

  private selfIntendedAcceptance(
    ids: { run_id: string; logical_task_id: string; attempt: number; instance_id: string },
    validation: HandoffValidationV1,
  ): IntendedAcceptance | null {
    const raw = readJson(path.resolve(this.cwd, taskCellPaths(ids).acceptance_path)) as HandoffAcceptanceV1 | null;
    if (!raw || raw.schema_version !== "guild.handoff_acceptance.v1") return null;
    return {
      acceptance_policy_version: raw.acceptance_policy_version,
      authorities_required: raw.authorities_required,
      authorities_observed: raw.authorities_observed,
      reviewer_cell_id: raw.reviewer_cell_id ?? null,
      validation_result_id: validation.validation_result_id,
      receipt_id: validation.receipt_id,
      assignment_id: validation.assignment_id,
      not_before: validation.validated_at,
    };
  }

  async cancel(instance: InstanceHandle, reason: string): Promise<TerminateResult> {
    return this.terminate(instance, { force: true, forced_state: "cancelled", reason });
  }

  async terminate(instance: InstanceHandle, req: TerminateRequest = {}): Promise<TerminateResult> {
    const live = this.mustLive(instance);
    if (["terminated", "failed", "cancelled", "timed_out", "rejected"].includes(live.state)) return this.failure(live, "illegal_state", `${live.state} is terminal`);
    const paths = taskCellPaths(this.ids(instance));
    const acceptance = readJson(path.resolve(this.cwd, paths.acceptance_path)) as Record<string, unknown> | null;
    if (!req.force && (!acceptance || typeof acceptance.termination_authorized_at !== "string")) {
      return this.failure(live, "not_authorized", "no durable termination authorization");
    }
    const forced = req.force === true;
    const target: TerminalState = forced ? (req.forced_state ?? "failed") : "terminated";
    if (forced && !req.reason) return this.failure(live, "not_authorized", "forced termination requires a reason");
    this.emitLifecycle(live.handle, "termination_started", this.now());
    if (!forced) {
      if (live.state === "handoff_accepted") this.transition(live, "terminating");
      else live.state = "terminating";
    }
    const killed = this.port(instance.instance_id).terminate({ instance_id: instance.instance_id, run_id: instance.run_id, reason: req.reason ?? "accepted handoff" });
    if (!killed.ok) {
      markAttemptOrphaned(this.cwd, this.ids(instance), this.binding);
      live.state = "terminating";
      this.emitLifecycle(live.handle, "orphaned", this.now());
      return this.failure(live, "termination_failed", killed.reason ?? "worker termination failed");
    }
    const attempt = sealTerminalAttempt({ cwd: this.cwd, binding: this.binding, ids: this.ids(instance), terminal_state: target, reason: req.reason ?? null, now: this.now });
    live.state = target;
    const outcome = this.outcome(attempt);
    this.emitLifecycle(live.handle, target, outcome.terminated_at);
    return { ok: true, instance: this.snapshot(live), outcome };
  }

  async awaitTerminated(instance: InstanceHandle, _opts?: WaitOptions): Promise<AwaitTerminatedResult> {
    const live = this.mustLive(instance);
    const attempt = this.attemptRecord(instance);
    if (!attempt?.immutable || attempt.terminal_state === null) return this.failure(live, "timed_out", "instance is not terminal");
    live.state = attempt.terminal_state;
    return { ok: true, instance: this.snapshot(live), outcome: this.outcome(attempt) };
  }

  async reapOrphan(ref: InstanceRef): Promise<ReapResult> {
    const live = this.live.get(ref.instance_id);
    if (!live || live.handle.run_id !== ref.run_id) return { ok: false, reaped: false, instance: this.unknownHandle(ref), reap_attempts: 0, outcome: null };
    const attempt = this.attemptRecord(live.handle);
    if (!attempt?.orphaned || attempt.terminal_state !== null) return { ok: true, reaped: false, instance: this.snapshot(live), reap_attempts: attempt?.reap_attempts ?? 0, outcome: attempt?.terminal_state ? this.outcome(attempt) : null };
    const killed = this.port(ref.instance_id).terminate({ instance_id: ref.instance_id, run_id: ref.run_id, reason: "orphan reap" });
    if (!killed.ok) {
      const again = markAttemptOrphaned(this.cwd, this.ids(live.handle), this.binding);
      this.emitLifecycle(live.handle, "orphaned", this.now());
      return { ok: false, reaped: false, instance: this.snapshot(live), reap_attempts: again.reap_attempts, outcome: null };
    }
    const sealed = sealTerminalAttempt({ cwd: this.cwd, binding: this.binding, ids: this.ids(live.handle), terminal_state: "terminated", reason: "orphan reaped", orphaned: true, reapAttempts: attempt.reap_attempts, now: this.now });
    live.state = "terminated";
    this.emitLifecycle(live.handle, "reaped", sealed.terminated_at ?? this.now());
    return { ok: true, reaped: true, instance: this.snapshot(live), reap_attempts: sealed.reap_attempts, outcome: this.outcome(sealed) };
  }

  async readRecords(runId: string): Promise<TaskCellRecordSet> {
    const root = path.join(durableGuildDir(this.cwd), "runs", runId, "task-cells");
    const files: string[] = [];
    const walk = (dir: string): void => {
      let entries: fs.Dirent[];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const entry of entries) {
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(abs); else if (entry.isFile()) files.push(abs);
      }
    };
    walk(root);
    const instances = files.filter((f) => f.endsWith("/instance.json")).map((f) => validateAgentInstanceV1(readJson(f))).filter((x): x is AgentInstanceV1 => x !== null);
    const attempts = files.filter((f) => f.endsWith("/attempt.json")).map((f) => validateTaskAttemptV1(readJson(f))).filter((x): x is TaskAttemptV1 => x !== null);
    const assignments = files.filter((f) => f.endsWith("/assignment.json")).map((f) => validateTaskAssignmentV2(readJson(f))).filter((x): x is TaskAssignmentV2 => x !== null);
    const validations = files.filter((f) => f.endsWith("/handoff-validation.json")).map((f) => readJson(f)).filter((x): x is TaskCellRecordSet["validations"][number] => !!x && (x as { schema_version?: string }).schema_version === "guild.handoff_validation.v1");
    const acceptances = files.filter((f) => f.endsWith("/handoff-acceptance.json")).map((f) => readJson(f)).filter((x): x is TaskCellRecordSet["acceptances"][number] => !!x && (x as { schema_version?: string }).schema_version === "guild.handoff_acceptance.v1");
    return { instances, attempts, assignments, validations, acceptances };
  }

  private publish(instance: AgentInstanceV1, kind: Parameters<typeof publishTaskCellFile>[0]["kind"], relativePath: string, at: string, required: boolean): void {
    const artifact = publishTaskCellFile({ cwd: this.cwd, ids: { run_id: instance.run_id, logical_task_id: instance.logical_task_id, attempt: instance.attempt, instance_id: instance.instance_id }, kind, relativePath, hostId: instance.host_id, role: "task-cell-runtime", bindingRef: this.binding.binding_ref, now: () => at });
    if (required && artifact === null) throw new Error(`artifact-bus publish failed for ${kind}:${relativePath}`);
  }
  /**
   * True when this substrate runs workers in their OWN context (a pane, a
   * process, a remote shell). `in-process` collapses into the parent, which is
   * the `lead_only` shape where an empty projection is unscoped-by-design.
   */
  private isolatedSubstrate(): boolean {
    return this.substrate !== "in-process";
  }

  /**
   * The per-call projection gate the adapter routes a worker's tool call through.
   * Off-projection FAILS CLOSED: the projection is the worker's whole authority,
   * and a tool absent from it was never granted.
   */
  authorizeToolCall(instance: InstanceHandle, tool: string): { ok: true } | OpFailure {
    const live = this.mustLive(instance);
    const verdict = authorizeProjectedToolCall({
      cwd: this.cwd,
      run_id: instance.run_id,
      logical_task_id: instance.logical_task_id,
      attempt: instance.attempt,
      instance_id: instance.instance_id,
      tool,
      isolated: this.isolatedSubstrate() && !this.leadOnly.has(instance.instance_id),
    });
    if (!projectionRefused(verdict)) return { ok: true };
    return this.failure(live, "not_authorized", verdict.reason);
  }

  /**
   * The in-cell critic call (KTD68), budget-enforced.
   *
   * This is the production path the advisor consult goes through, and the reason
   * it lives on the runtime: the budget is per CELL, and the runtime is the only
   * thing that knows which cell an instance belongs to. Exhaustion returns the
   * block so the lead can put `next_need: budget` on its status envelope — it is
   * not an exception, because a blocked cell is a normal reportable state.
   */
  consultAdvisor(instance: InstanceHandle, kind: ConsultKind = "advisor"): ConsultResult {
    this.mustLive(instance);
    this.ensureAdvisorBudget(instance);
    return consumeConsult({
      cwd: this.cwd,
      run_id: instance.run_id,
      logical_task_id: instance.logical_task_id,
      kind,
      now: this.now,
    });
  }

  /** Idempotent: an existing budget file is NEVER reset (a retry does not refund). */
  private ensureAdvisorBudget(instance: InstanceHandle): void {
    if (readAdvisorBudget({ cwd: this.cwd, run_id: instance.run_id, logical_task_id: instance.logical_task_id })) {
      return;
    }
    initAdvisorBudget({
      cwd: this.cwd,
      run_id: instance.run_id,
      logical_task_id: instance.logical_task_id,
      cell_id: instance.cell_id,
      rounds_allowed: this.advisorRounds,
      now: this.now,
    });
  }

  /**
   * KTD62 / R73: a cell that carries a goal dispatches only to a role in that
   * goal's slice of this project's MINTED profiles. The slice never mints; a role
   * outside it is refused with `next_need: mint`, recorded on the cell before the
   * throw so the refusal survives the caller.
   */
  private assertInGoalSlice(cell: CellHandle, role: string): void {
    const goal = cell.goal!;
    const slice = sliceMintedRosterForGoal({ projectRoot: this.cwd, goal });
    if (slice.ok && slice.roster.some((m) => m.name === role)) return;
    const reason = slice.ok
      ? `role '${role}' is not in goal ${goal.id}'s slice (${slice.roster.map((m) => m.name).join(", ")}) (R73)`
      : slice.reason;
    const cellDir = path.resolve(
      this.cwd,
      taskCellPaths({ run_id: cell.run_id, logical_task_id: cell.logical_task_id, attempt: 1, instance_id: "goal-slice" }).cell_dir,
    );
    fs.mkdirSync(cellDir, { recursive: true });
    fs.appendFileSync(
      path.join(cellDir, "goal-slice-refusals.jsonl"),
      `${JSON.stringify({
        schema_version: "guild.goal_slice_refusal.v1",
        run_id: cell.run_id,
        cell_id: cell.cell_id,
        goal_id: goal.id,
        worker_role: role,
        next_need: "mint",
        reason,
        at: this.now(),
      })}\n`,
      "utf8",
    );
    throw new GoalSliceRefusedError(role, goal.id, reason);
  }

  private ids(i: InstanceHandle): { run_id: string; logical_task_id: string; attempt: number; instance_id: string } { return { run_id: i.run_id, logical_task_id: i.logical_task_id, attempt: i.attempt, instance_id: i.instance_id }; }
  private mustLive(i: InstanceHandle): Live { const live = this.live.get(i.instance_id); if (!live || live.handle.run_id !== i.run_id) throw new Error(`unknown instance: ${i.instance_id}`); return live; }
  private snapshot(live: Live): InstanceHandle { return Object.freeze({ ...live.handle, state: live.state }); }
  private transition(live: Live, to: TaskCellState): void { assertTransition(live.state, to); live.state = to; }
  private failure(live: Live, failure: OpFailure["failure"], reason: string): OpFailure { return { ok: false, failure, reason, instance: this.snapshot(live) }; }
  private forceTerminal(live: Live, state: Extract<TerminalState, "failed" | "timed_out">, reason: string, failure: OpFailure["failure"] = "timed_out"): OpFailure {
    this.emitLifecycle(live.handle, "termination_started", this.now());
    const killed = this.port(live.handle.instance_id).terminate({ instance_id: live.handle.instance_id, run_id: live.handle.run_id, reason });
    if (!killed.ok) {
      markAttemptOrphaned(this.cwd, this.ids(live.handle), this.binding);
      live.state = "terminating";
      this.emitLifecycle(live.handle, "orphaned", this.now());
      return this.failure(
        live,
        "termination_failed",
        `${reason}; cleanup failed: ${killed.reason ?? "worker termination could not be confirmed"}`,
      );
    }
    const attempt = sealTerminalAttempt({ cwd: this.cwd, binding: this.binding, ids: this.ids(live.handle), terminal_state: state, reason, now: this.now });
    live.state = state;
    this.emitLifecycle(live.handle, state, attempt.terminated_at ?? this.now());
    return this.failure(live, failure, reason);
  }
  private emitLifecycle(
    instance: AgentInstanceV1 | InstanceHandle,
    eventName: TaskCellLifecycleEventName,
    at: string,
    metadata: Partial<Pick<
      import("../../telemetry").TaskCellLifecycleEventInput,
      "specialist_type_hash" | "specialist_profile_hash" | "context_bundle_hash" |
      "host_capabilities_hash" | "projection_hash" | "context_bundle_bytes"
    >> = {},
  ): void {
    const record = "specialist_type_hash" in instance ? instance : this.instanceRecord(instance);
    appendTaskCellLifecycleEvent({
      cwd: this.cwd,
      event: {
        event_id: `${record.instance_id}.${String(++this.telemetrySeq).padStart(6, "0")}.${eventName}`,
        event_name: eventName,
        at,
        run_id: record.run_id,
        cell_id: record.cell_id,
        logical_task_id: record.logical_task_id,
        task_run_id: record.task_run_id,
        attempt: record.attempt,
        attempt_id: record.attempt_id,
        instance_id: record.instance_id,
        substrate: record.substrate,
        mechanics_mode: this.mechanics_mode,
        degradation_reasons: [...this.recorded_losses],
        ...metadata,
      },
    });
  }
  private instanceRecord(i: InstanceHandle): AgentInstanceV1 { const paths = taskCellPaths(this.ids(i)); const record = validateAgentInstanceV1(readJson(path.resolve(this.cwd, paths.instance_path))); if (!record) throw new Error(`missing instance record: ${i.instance_id}`); return record; }
  private attemptRecord(i: InstanceHandle): TaskAttemptV1 | null { const paths = taskCellPaths(this.ids(i)); return validateTaskAttemptV1(readJson(path.resolve(this.cwd, paths.attempt_path))); }
  private validationRecord(i: InstanceHandle): TaskCellRecordSet["validations"][number] | null { const paths = taskCellPaths(this.ids(i)); const value = readJson(path.resolve(this.cwd, paths.validation_path)); return value && (value as { schema_version?: string }).schema_version === "guild.handoff_validation.v1" ? value as TaskCellRecordSet["validations"][number] : null; }
  private outcome(a: TaskAttemptV1): TerminalOutcome { return { instance_id: a.instance_id, state: a.terminal_state!, reason: a.terminal_reason, terminated_at: a.terminated_at!, orphaned: a.orphaned, reap_attempts: a.reap_attempts }; }
  private unknownHandle(ref: InstanceRef): InstanceHandle { return { instance_id: ref.instance_id, run_id: ref.run_id, cell_id: "unknown", logical_task_id: "unknown", task_run_id: "unknown", attempt: 1, attempt_id: "unknown", worker_role: "unknown", substrate: this.substrate, state: "failed" }; }
}

// Re-exported for worker implementations that want to own the ack write directly.
export { acknowledgeAssignment };
