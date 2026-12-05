/**
 * Codex CLI bindings for the hook kernel.
 *
 * Codex sends Claude-shaped payloads (verified live on codex-cli 0.172.0, see
 * evidence/host-proofs/codex/). Three differences are handled here:
 *
 *   - the file tool is `apply_patch` with the patch STRING in `tool_input.command`.
 *     Path gates read `Edit` + `tool_input.file_path`, so the patch is split into
 *     one Edit call per file it touches, and every call goes through the gates;
 *   - Codex has no PreToolUse "ask": its docs say an ask marks the hook failed and
 *     the tool runs. An ask is therefore sent as a deny;
 *   - Stop and SubagentStop take a block, not additionalContext: context there
 *     goes to stderr, never dropped silently.
 */

import { applyPatchFiles } from "./copilot";
import { encodeClaudeCode, type EncodedHookOutput } from "./claude-code";
import type { HookEvent, MergedResult } from "./kernel";

/** Codex's patch tool, and the Claude tool name the path gates read instead. */
export const CODEX_PATCH_TOOL = "apply_patch";

export interface CodexDecoded {
  payload: Record<string, unknown>;
  /** Set when the patch touches more than one file: one tool input per file. */
  patchCalls: Array<Record<string, unknown>> | null;
  /** True when the tool input was a patch string, which an input patch cannot be written back into. */
  stringInput: boolean;
}

export function decodeCodex(raw: string): CodexDecoded {
  const parsed = JSON.parse(raw.trim()) as unknown;
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("payload is not an object");
  const payload: Record<string, unknown> = { ...(parsed as Record<string, unknown>) };
  if (payload["tool_name"] !== CODEX_PATCH_TOOL) return { payload, patchCalls: null, stringInput: false };

  const input = payload["tool_input"];
  const patch = input !== null && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>)["command"] : input;
  if (typeof patch !== "string") throw new Error("apply_patch input carries no patch string");
  const calls = applyPatchFiles(patch).map((file_path) => ({ file_path, patch }));
  payload["tool_name"] = "Edit";
  // A patch that names no file cannot be checked by a path gate: hand the gates
  // an input with no path rather than guessing one.
  payload["tool_input"] = calls[0] ?? { patch };
  return { payload, patchCalls: calls.length > 1 ? calls : null, stringInput: true };
}

/** The merged result as Codex can carry it: an ask becomes a deny. */
export function codexDelivered(merged: MergedResult): MergedResult {
  return merged.kind === "ask" ? { kind: "deny", reason: `${merged.reason} (Codex has no ask; denied)` } : merged;
}

export function encodeCodex(event: HookEvent, merged: MergedResult, toolInput: Readonly<Record<string, unknown>>): EncodedHookOutput {
  const delivered = codexDelivered(merged);
  if (delivered.kind === "text" && (event === "Stop" || event === "SubagentStop")) {
    const text = [delivered.context, delivered.banner].filter((t) => t.length > 0).join("\n");
    return { stdout: "", stderr: text.length > 0 ? `${text}\n` : "", exitCode: delivered.exitCode };
  }
  return encodeClaudeCode(event, delivered, toolInput);
}
