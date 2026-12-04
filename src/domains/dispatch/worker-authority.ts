// Worker authority by live assignment (authority channel).
//
// A dispatched worker has no token and no binding. An operation that accepts
// assignment authority is admitted for it only when the worker presents its
// TaskCell assignment, the attempt that assignment names has not ended, and
// the run has no close record; a tool is admitted only when the assignment's
// specialist projection lists it. What the operation records is written as a
// claim in the assignment's outbox, which the controller (or the close)
// publishes into the run.

import * as crypto from "node:crypto";

import { finalizeRetrievalRecords, hasRunCloseRecord, writeWorkerClaim, type ClaimContext } from "../lifecycle";
import { assignmentEnded, locateAssignment } from "./task-cell-controller";
import type { TaskAssignmentV2 } from "./task-cell-backend";

export type AssignmentAuthority =
  | { readonly ok: true; readonly root: string; readonly assignment_path: string; readonly assignment: TaskAssignmentV2; readonly ctx: ClaimContext }
  | { readonly ok: false; readonly reason: string };

/** Verify a presented assignment: canonical, live, in an open run, and (for a tool) listing that tool. */
export function resolveAssignmentAuthority(assignmentPath: string, opts: { readonly tool?: string } = {}): AssignmentAuthority {
  const located = locateAssignment(assignmentPath);
  if (!("assignment" in located)) return { ok: false, reason: located.reason };
  const { root, assignment } = located;
  if (hasRunCloseRecord(root, assignment.run_id)) return { ok: false, reason: "run_closed" };
  if (assignmentEnded(root, assignment)) return { ok: false, reason: "assignment_ended" };
  if (opts.tool !== undefined && !assignment.projection.tools.includes(opts.tool)) return { ok: false, reason: `tool_not_listed: ${opts.tool}` };
  return {
    ok: true,
    root,
    assignment_path: assignmentPath,
    assignment,
    ctx: {
      run_id: assignment.run_id,
      instance_id: assignment.instance_id,
      logical_task_id: assignment.logical_task_id,
      attempt: assignment.attempt,
      worker_role: assignment.worker_role,
    },
  };
}

export interface RetrievalEvidence {
  readonly query: unknown;
  readonly results: unknown;
}

export type RecordedRetrieval =
  | { readonly ok: true; readonly via: "session_run" | "assignment_claim"; readonly path?: string }
  | { readonly ok: false; readonly reason: string };

/**
 * Record retrieval evidence for whoever is calling: a worker (GUILD_ASSIGNMENT_PATH
 * set by the dispatcher) writes a claim; a session caller (GUILD_RUN_ID,
 * GUILD_RUN_BINDING_REF and GUILD_RUN_ROOT set by the dispatcher from its token) writes into its
 * run through the retrieval finalization function.
 */
export function recordRetrievalForCaller(env: NodeJS.ProcessEnv, evidence: RetrievalEvidence, now: () => string = () => new Date().toISOString()): RecordedRetrieval {
  const assignmentPath = env["GUILD_ASSIGNMENT_PATH"];
  if (typeof assignmentPath === "string" && assignmentPath !== "") {
    const auth = resolveAssignmentAuthority(assignmentPath);
    if (auth.ok === false) return auth;
    const r = writeWorkerClaim(auth.root, auth.ctx, "retrieval", evidence, { attemptEnded: () => assignmentEnded(auth.root, auth.assignment), now });
    return r.ok ? { ok: true, via: "assignment_claim", path: r.path } : { ok: false, reason: r.reason };
  }
  const runId = env["GUILD_RUN_ID"];
  const ref = env["GUILD_RUN_BINDING_REF"];
  const root = env["GUILD_RUN_ROOT"];
  if (!runId || !ref || !root) return { ok: false, reason: "no_authority" };
  const at = now();
  const recordId = crypto.createHash("sha256").update(JSON.stringify([runId, at, evidence.query, evidence.results])).digest("hex");
  finalizeRetrievalRecords({ root, run_id: runId, binding_ref: ref }, [
    { schema_version: "guild.retrieval_record.v1", record_id: recordId, run_id: runId, task_id: null, worker: null, at, query: evidence.query, results: evidence.results },
  ]);
  return { ok: true, via: "session_run" };
}

/** Record a tool run for a worker, as a claim. */
export function recordToolRunClaim(assignmentPath: string, tool: string, payload: unknown, now?: () => string): RecordedRetrieval {
  const auth = resolveAssignmentAuthority(assignmentPath, { tool });
  if (auth.ok === false) return auth;
  const r = writeWorkerClaim(auth.root, auth.ctx, "tool_run", { tool, ...((payload ?? {}) as object) }, { attemptEnded: () => assignmentEnded(auth.root, auth.assignment), now });
  return r.ok ? { ok: true, via: "assignment_claim", path: r.path } : { ok: false, reason: r.reason };
}
