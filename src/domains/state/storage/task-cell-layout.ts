/**
 * src/domains/state/storage/task-cell-layout.ts
 *
 * The canonical TaskCell run-tree layout and the `guild.task_assignment.v2`
 * builder/validator whose channels are derived from it. Storage owns every
 * `.guild` path; the assignment types stay in the kernel task-cell port.
 */

import * as path from "path";
import { reservedIdentityFieldsIn } from "../../kernel";
import type {
  AssignmentChannels,
  AssignmentDependency,
  TaskAssignmentV2,
  TaskAssignmentV2Base,
  AttemptLineage,
  LeadBinding,
  TaskCellBudgets,
  ToolPermissionProjection,
} from "../../kernel";
import { attemptLineage, leadBinding, TASK_ASSIGNMENT_V2_SCHEMA } from "../../kernel";
import { GUILD_DIR_NAME } from "./storage-roots";

const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isStrArr = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

function isBudgets(v: unknown): v is TaskCellBudgets {
  if (v === null || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  const numOrNull = (x: unknown) => x === null || typeof x === "number";
  return numOrNull(o["tokens"]) && numOrNull(o["wall_clock_ms"]) && numOrNull(o["cost_usd"]);
}

function isProjection(v: unknown): v is ToolPermissionProjection {
  if (v === null || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  if (!isStrArr(o["tools"]) || !isStrArr(o["permissions"])) return false;
  const losses = o["recorded_losses"];
  return (
    Array.isArray(losses) &&
    losses.every((l) => {
      if (l === null || typeof l !== "object") return false;
      const e = l as Record<string, unknown>;
      return isStr(e["capability"]) && isStr(e["mapping"]) && isStr(e["loss"]);
    })
  );
}

const SAFE_SEGMENT = /^[A-Za-z0-9_.-]+$/;

function assertSafeSegment(label: string, value: string): void {
  if (!SAFE_SEGMENT.test(value) || value === "." || value === "..") {
    throw new Error(`unsafe ${label} path segment: ${JSON.stringify(value)}`);
  }
}

export interface TaskCellPathIds {
  run_id: string;
  logical_task_id: string;
  attempt: number;
  instance_id: string;
}

export interface TaskCellPaths {
  run_dir: string;
  cell_dir: string;
  attempt_dir: string;
  instance_dir: string;
  /** `guild.agent_instance.v1` — the concrete host/substrate identity for this attempt. */
  instance_path: string;
  /** `guild.task_attempt.v1` — one immutable file per attempt (above the instances). */
  attempt_path: string;
  assignment_path: string;
  handoff_path: string;
  /** Immutable receipt bytes retained for this exact attempt + instance. */
  receipt_path: string;
  heartbeat_path: string;
  cancel_channel: string;
  validation_path: string;
  acceptance_path: string;
  terminal_path: string;
}

/**
 * D6 run-tree containment. The canonical path is
 *
 *   .guild/runs/<run_id>/task-cells/<logical_task_id>/attempts/<attempt>/instances/<instance_id>/…
 *
 * Every id is validated as a safe single segment and the built paths are asserted
 * to stay inside the `run_id` tree — no record may be scattered outside the
 * authoritative run tree (which is what makes a run reconstructible after an
 * orchestrator crash — adversarial test 15).
 */
export function taskCellPaths(
  ids: TaskCellPathIds,
  opts: { guildDir?: string } = {}
): TaskCellPaths {
  assertSafeSegment("run_id", ids.run_id);
  assertSafeSegment("logical_task_id", ids.logical_task_id);
  assertSafeSegment("instance_id", ids.instance_id);
  if (!Number.isInteger(ids.attempt) || ids.attempt < 1) {
    throw new Error(`attempt must be an integer >= 1, got ${JSON.stringify(ids.attempt)}`);
  }

  const guildDir = opts.guildDir ?? GUILD_DIR_NAME;
  const run_dir = path.join(guildDir, "runs", ids.run_id);
  const cell_dir = path.join(run_dir, "task-cells", ids.logical_task_id);
  const attempt_dir = path.join(cell_dir, "attempts", String(ids.attempt));
  const instance_dir = path.join(attempt_dir, "instances", ids.instance_id);

  const paths: TaskCellPaths = {
    run_dir,
    cell_dir,
    attempt_dir,
    instance_dir,
    instance_path: path.join(instance_dir, "instance.json"),
    attempt_path: path.join(attempt_dir, "attempt.json"),
    assignment_path: path.join(instance_dir, "assignment.json"),
    handoff_path: path.join(instance_dir, "handoff.json"),
    receipt_path: path.join(instance_dir, "handoff-receipt.md"),
    heartbeat_path: path.join(instance_dir, "heartbeat.json"),
    cancel_channel: path.join(instance_dir, "cancel"),
    validation_path: path.join(instance_dir, "handoff-validation.json"),
    acceptance_path: path.join(instance_dir, "handoff-acceptance.json"),
    terminal_path: path.join(instance_dir, "terminal.json"),
  };

  for (const [key, value] of Object.entries(paths)) {
    if (key === "run_dir") continue;
    assertWithinRunTree(run_dir, value, key);
  }
  return paths;
}

/** Fail-closed containment check: `p` must resolve inside the `run_id` tree. */
export function assertWithinRunTree(runDir: string, p: string, label = "path"): void {
  const rel = path.relative(path.resolve(runDir), path.resolve(p));
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`${label} escapes the run tree ${runDir}: ${p}`);
  }
}

export interface BuildTaskAssignmentInput
  extends Omit<TaskAssignmentV2Base, "schema_version" | keyof AssignmentChannels> {
  attempt: number;
  previous_attempt_id?: string | null;
  retry_reason?: string | null;
  team_lead_instance_id?: string | null;
  lead_binding_id?: string | null;
  guildDir?: string;
}

/** Build a self-contained `guild.task_assignment.v2`, channels derived from the canonical run tree. */
export function buildTaskAssignmentV2(input: BuildTaskAssignmentInput): TaskAssignmentV2 {
  const lineage = attemptLineage(input);
  const lead = leadBinding(input);
  const paths = taskCellPaths(
    {
      run_id: input.run_id,
      logical_task_id: input.logical_task_id,
      attempt: input.attempt,
      instance_id: input.instance_id,
    },
    { guildDir: input.guildDir }
  );
  const { guildDir: _guildDir, ...rest } = input;
  void _guildDir;
  const base: TaskAssignmentV2Base = {
    ...(rest as Omit<TaskAssignmentV2Base, "schema_version" | keyof AssignmentChannels>),
    schema_version: TASK_ASSIGNMENT_V2_SCHEMA,
    assignment_path: paths.assignment_path,
    handoff_path: paths.handoff_path,
    heartbeat_path: paths.heartbeat_path,
    cancel_channel: paths.cancel_channel,
  };
  return { ...base, ...lineage, ...lead } as TaskAssignmentV2;
}

function isDependencies(v: unknown): v is AssignmentDependency[] {
  return (
    Array.isArray(v) &&
    v.every((d) => {
      if (d === null || typeof d !== "object") return false;
      const e = d as Record<string, unknown>;
      return (
        isStr(e["logical_task_id"]) &&
        (e["accepted_artifact_ref"] === null || typeof e["accepted_artifact_ref"] === "string")
      );
    })
  );
}

/** Fields `guild.task_assignment.v2` owns (incl. additive done_when); other R01 reserved identity fields are refused. */
export const TASK_ASSIGNMENT_V2_FIELDS = Object.freeze([
  "schema_version", "run_id", "cell_id", "goal_id", "phase_id", "step_id", "team_id", "logical_task_id", "task_run_id",
  "attempt", "attempt_id", "previous_attempt_id", "retry_reason", "instance_id", "team_lead_instance_id", "lead_binding_id",
  "worker_role", "specialist_type_id", "specialist_type_version", "specialist_type_hash", "specialist_profile_id",
  "specialist_profile_hash", "context_bundle_id", "context_bundle_hash", "host_id", "adapter_id", "host_capabilities_hash",
  "objective", "non_goals", "scope_paths", "output_schema", "acceptance_tests", "dependencies", "projection",
  "autonomy_policy", "budgets", "deadline", "written_at", "assignment_path", "handoff_path", "heartbeat_path",
  "cancel_channel", "done_when",
] as const);

/**
 * Fail-closed validation of a `guild.task_assignment.v2`. Returns the typed
 * assignment or NULL — never throws, never repairs. D6: a malformed or missing
 * assignment is a hard dispatch failure, not log-and-continue.
 */
export function validateTaskAssignmentV2(obj: unknown): TaskAssignmentV2 | null {
  if (obj === null || typeof obj !== "object") return null;
  const o = obj as Record<string, unknown>;
  if (o["schema_version"] !== TASK_ASSIGNMENT_V2_SCHEMA) return null;
  // R01: v2 is additive-tolerant (done_when), but a v3 identity field is refused, not ignored.
  if (reservedIdentityFieldsIn(o, TASK_ASSIGNMENT_V2_FIELDS).length > 0) return null;

  const requiredStrings = [
    "run_id",
    "cell_id",
    "goal_id",
    "phase_id",
    "step_id",
    "team_id",
    "logical_task_id",
    "task_run_id",
    "attempt_id",
    "instance_id",
    "worker_role",
    "specialist_type_id",
    "specialist_type_version",
    "specialist_type_hash",
    "specialist_profile_id",
    "specialist_profile_hash",
    "context_bundle_id",
    "context_bundle_hash",
    "host_id",
    "adapter_id",
    "host_capabilities_hash",
    "objective",
    "output_schema",
    "autonomy_policy",
    "written_at",
    "assignment_path",
    "handoff_path",
    "heartbeat_path",
    "cancel_channel",
  ] as const;
  for (const k of requiredStrings) {
    if (!isStr(o[k])) return null;
  }
  if (!isStrArr(o["non_goals"]) || !isStrArr(o["acceptance_tests"])) return null;
  if (!isStrArr(o["scope_paths"])) return null;
  if (!isDependencies(o["dependencies"])) return null;
  if (!isProjection(o["projection"])) return null;
  if (!isBudgets(o["budgets"])) return null;
  if (!(o["deadline"] === null || typeof o["deadline"] === "string")) return null;

  let lineage: AttemptLineage;
  let lead: LeadBinding;
  try {
    lineage = attemptLineage({
      attempt: o["attempt"] as number,
      previous_attempt_id: (o["previous_attempt_id"] as string | null) ?? null,
      retry_reason: (o["retry_reason"] as string | null) ?? null,
    });
    lead = leadBinding({
      team_lead_instance_id: (o["team_lead_instance_id"] as string | null) ?? null,
      lead_binding_id: (o["lead_binding_id"] as string | null) ?? null,
    });
  } catch {
    return null;
  }

  // Canonical-path enforcement (D6): every channel must EQUAL the canonical
  // per-instance path, not merely live somewhere under the run tree. A same-run
  // but non-canonical path (e.g. a hand-written or role-keyed location) is a hard
  // validation failure — the assignment is the authoritative join and cannot
  // point channels at an off-tree layout.
  try {
    const expected = taskCellPaths({
      run_id: o["run_id"] as string,
      logical_task_id: o["logical_task_id"] as string,
      attempt: lineage.attempt,
      instance_id: o["instance_id"] as string,
    });
    if (o["assignment_path"] !== expected.assignment_path) return null;
    if (o["handoff_path"] !== expected.handoff_path) return null;
    if (o["heartbeat_path"] !== expected.heartbeat_path) return null;
    if (o["cancel_channel"] !== expected.cancel_channel) return null;
  } catch {
    return null;
  }

  return { ...(o as unknown as TaskAssignmentV2Base), ...lineage, ...lead } as TaskAssignmentV2;
}
