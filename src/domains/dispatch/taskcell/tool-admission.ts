/**
 * Worker admission for project tools.
 *
 * A session runs a tool on its own authority (the session token is the Authority
 * channel's; this gate does not weaken it). A dispatched worker holds no
 * credentials, so it may run a tool only through its LIVE assignment: the
 * assignment and instance records for its env identity exist and agree, the
 * instance is not terminal or cancelled, and the assigned specialist's
 * definition lists the tool in `tools`.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { findCapability } from "../../teams";
import { validateAgentInstanceV1 } from "../../kernel";
import { taskCellPaths, validateTaskAssignmentV2 } from "../../state";

export type ToolAdmission =
  | { ok: true; principal: "session" }
  | { ok: true; principal: "assignment"; specialist: string; instance_id: string }
  | { ok: false; reason: string };

/** The predicate the existing guards use: any worker identity in the env. */
export function isWorkerEnv(env: NodeJS.ProcessEnv): boolean {
  return ["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"].some((k) => (env[k] ?? "").length > 0);
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

export function admitToolRun(input: { root: string; env: NodeJS.ProcessEnv; tool: string }): ToolAdmission {
  const { env, root, tool } = input;
  if (!isWorkerEnv(env)) return { ok: true, principal: "session" };
  const runId = env["GUILD_RUN_ID"] ?? "";
  const taskId = env["GUILD_TASK_ID"] ?? "";
  const instanceId = env["GUILD_TASK_CELL_INSTANCE_ID"] ?? "";
  const attempt = Number.parseInt(env["GUILD_TASK_ATTEMPT"] ?? "1", 10);
  if (runId === "" || taskId === "" || instanceId === "") {
    return { ok: false, reason: "a worker runs a project tool only through a live assignment; this worker has no run, task and instance identity" };
  }
  let paths: ReturnType<typeof taskCellPaths>;
  try {
    paths = taskCellPaths({ run_id: runId, logical_task_id: taskId, attempt: Number.isInteger(attempt) && attempt >= 1 ? attempt : 1, instance_id: instanceId });
  } catch (err) {
    return { ok: false, reason: `worker identity is malformed: ${err instanceof Error ? err.message : String(err)}` };
  }
  const abs = (rel: string): string => path.resolve(root, rel);
  const assignment = validateTaskAssignmentV2(readJson(abs(paths.assignment_path)));
  if (assignment === null) return { ok: false, reason: `no valid assignment for instance ${instanceId}; a worker without one may not run tools` };
  if (assignment.run_id !== runId || assignment.logical_task_id !== taskId || assignment.instance_id !== instanceId) {
    return { ok: false, reason: "the assignment on disk is not this worker's" };
  }
  const instance = validateAgentInstanceV1(readJson(abs(paths.instance_path)));
  if (instance === null) return { ok: false, reason: `no valid instance record for ${instanceId}` };
  if (instance.terminal_state !== null || fs.existsSync(abs(paths.terminal_path)) || fs.existsSync(abs(paths.cancel_channel))) {
    return { ok: false, reason: `assignment for ${instanceId} is no longer live (finished or cancelled)` };
  }
  const specialist = assignment.specialist_profile_id;
  const def = findCapability(root, "agent", specialist) ?? findCapability(root, "agent", assignment.worker_role);
  if (def === null) return { ok: false, reason: `the assigned specialist ${specialist} has no definition` };
  if (!def.tools.includes(tool)) {
    return { ok: false, reason: `specialist ${def.name} does not list tool ${tool} in its definition's tools` };
  }
  return { ok: true, principal: "assignment", specialist: def.name, instance_id: instanceId };
}
