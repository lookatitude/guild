/**
 * A host event that carries several tool calls (`tool.batch`). The adapter
 * expands it; the kernel runs each call through the ordinary tool event, so
 * every gate sees every call exactly once and nothing special-cases a batch.
 */

import { expandToolBatch, type BatchedToolCall } from "../../adapters";
import { dispatch, type DispatchOutcome, type DispatchRequest } from "./kernel";

export interface BatchCallOutcome {
  call: BatchedToolCall;
  outcome: DispatchOutcome;
}

/**
 * Dispatch every call of a batch not already delivered this session, in order.
 * `delivered` is the session's set of delivered call ids; it is updated here.
 * One call being denied does not stop the others from being decided: the host
 * needs an answer per call.
 */
export async function dispatchToolBatch<Ctx>(
  phase: "PreToolUse" | "PostToolUse",
  base: Readonly<Record<string, unknown>>,
  calls: readonly BatchedToolCall[],
  delivered: Set<string>,
  req: Omit<DispatchRequest<Ctx>, "eventName" | "raw" | "decode">,
): Promise<BatchCallOutcome[]> {
  const out: BatchCallOutcome[] = [];
  for (const { call } of expandToolBatch(phase === "PreToolUse" ? "tool.before" : "tool.after", calls, delivered)) {
    const payload: Record<string, unknown> = {
      ...base,
      hook_event_name: phase,
      tool_name: call.tool_name,
      tool_input: call.tool_input,
      ...(call.call_id !== null ? { tool_use_id: call.call_id } : {}),
    };
    const outcome = await dispatch<Ctx>({ ...req, eventName: phase, raw: "", decode: () => payload });
    out.push({ call, outcome });
  }
  return out;
}
