/**
 * Cursor bindings for the hook kernel.
 *
 * Cursor runs hook commands from `hooks.json` with a JSON payload on stdin
 * (conversation_id, hook_event_name, tool_name, tool_input, tool_use_id, cwd)
 * and reads a JSON answer on stdout. The shapes here follow the hooks docs; no
 * pair is verified live yet (the CLI was not logged in), so the observe gate
 * withholds every answer until one is.
 *
 * Cursor's `ask` is accepted but not enforced, so an ask is sent as a deny.
 */

import type { EncodedHookOutput } from "./claude-code";
import type { HookEvent, MergedResult } from "./kernel";

/** Cursor tool name -> the Claude tool name Guild's gates match on. */
export const CURSOR_TOOL_NAMES: Readonly<Record<string, string>> = Object.freeze({
  Shell: "Bash",
  Read: "Read",
  Write: "Write",
  Edit: "Edit",
  Delete: "Write",
  Grep: "Grep",
  Glob: "Glob",
  LS: "LS",
  Task: "Task",
});

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function decodeCursor(raw: string): Record<string, unknown> {
  const parsed = JSON.parse(raw.trim()) as unknown;
  if (!isObject(parsed)) throw new Error("payload is not an object");
  const payload: Record<string, unknown> = { ...parsed };
  if (typeof parsed["conversation_id"] === "string") payload["session_id"] = parsed["conversation_id"];
  if (typeof parsed["cwd"] !== "string") {
    const roots = parsed["workspace_roots"];
    if (Array.isArray(roots) && typeof roots[0] === "string") payload["cwd"] = roots[0];
  }
  const tool = parsed["tool_name"];
  if (typeof tool === "string") payload["tool_name"] = CURSOR_TOOL_NAMES[tool] ?? tool;
  const input = parsed["tool_input"];
  if (isObject(input)) {
    const claudeInput: Record<string, unknown> = { ...input };
    if (typeof input["path"] === "string" && claudeInput["file_path"] === undefined) {
      claudeInput["file_path"] = input["path"];
      delete claudeInput["path"];
    }
    payload["tool_input"] = claudeInput;
  }
  return payload;
}

/** The merged result as Cursor can carry it: an ask becomes a deny. */
export function cursorDelivered(merged: MergedResult): MergedResult {
  return merged.kind === "ask" ? { kind: "deny", reason: `${merged.reason} (Cursor does not enforce ask; denied)` } : merged;
}

/** Events whose `additional_context` Cursor hands to the model. */
const CONTEXT_EVENTS: ReadonlySet<HookEvent> = new Set<HookEvent>(["SessionStart", "PostToolUse"]);

export function encodeCursor(event: HookEvent, merged: MergedResult): EncodedHookOutput {
  const m = cursorDelivered(merged);
  const out = (o: Record<string, unknown>, exitCode = 0): EncodedHookOutput => ({ stdout: JSON.stringify(o), stderr: "", exitCode });
  switch (m.kind) {
    case "none":
      return { stdout: "", stderr: "", exitCode: m.exitCode };
    case "deny":
    case "ask":
      return out({ permission: "deny", user_message: m.reason, agent_message: m.reason });
    case "allow": {
      if (Object.keys(m.patch).length === 0) return { stdout: "", stderr: "", exitCode: 0 };
      const patch: Record<string, unknown> = { ...m.patch };
      if (patch["file_path"] !== undefined) {
        patch["path"] = patch["file_path"];
        delete patch["file_path"];
      }
      return out({ permission: "allow", updated_input: patch });
    }
    case "block":
      return event === "UserPromptSubmit" ? out({ continue: false, user_message: m.reason }) : { stdout: "", stderr: `${m.reason}\n`, exitCode: 0 };
    case "text": {
      if (CONTEXT_EVENTS.has(event) && m.context.length > 0) {
        return { stdout: JSON.stringify({ additional_context: m.context }), stderr: m.banner.length > 0 ? `${m.banner}\n` : "", exitCode: m.exitCode };
      }
      const text = [m.context, m.banner].filter((t) => t.length > 0).join("\n");
      return { stdout: "", stderr: text.length > 0 ? `${text}\n` : "", exitCode: m.exitCode };
    }
  }
}
