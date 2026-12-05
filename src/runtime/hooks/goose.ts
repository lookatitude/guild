/**
 * Goose bindings for the hook kernel.
 *
 * Goose runs the hooks/hooks.json of every plugin under ~/.agents/plugins/
 * (Open Plugins hooks) with a JSON payload on stdin. Recorded live on goose
 * 1.62.0 (src/runtime/hooks/fixtures/goose/): `event`, `session_id`,
 * `working_dir`, and on tool events `tool_name`, `tool_input`, `tool_call_id`.
 * Its developer tools are `shell {command}`, `write {path, content}` and
 * `edit {path, ...}`; decoding renames them to Bash, Write and Edit and `path`
 * to `file_path`.
 *
 * Answers: PreToolUse and Stop read `{decision: "block", reason}`. Goose
 * documents no context channel and no input rewrite, so context goes to stderr
 * and an input patch is not sent. Goose has no ask, so an ask is a block.
 */

import type { EncodedHookOutput } from "./claude-code";
import type { HookEvent, MergedResult } from "./kernel";

export const GOOSE_TOOL_NAMES: Readonly<Record<string, string>> = Object.freeze({ shell: "Bash", write: "Write", edit: "Edit", tree: "LS" });

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function decodeGoose(raw: string): Record<string, unknown> {
  const parsed = JSON.parse(raw.trim()) as unknown;
  if (!isObject(parsed)) throw new Error("payload is not an object");
  const payload: Record<string, unknown> = { ...parsed };
  if (typeof parsed["event"] === "string") payload["hook_event_name"] = parsed["event"];
  if (typeof parsed["working_dir"] === "string") payload["cwd"] = parsed["working_dir"];
  if (typeof parsed["tool_call_id"] === "string") payload["tool_use_id"] = parsed["tool_call_id"];
  if (typeof parsed["message"] === "string" && parsed["event"] === "UserPromptSubmit") payload["prompt"] = parsed["message"];
  const tool = parsed["tool_name"];
  if (typeof tool === "string") {
    payload["tool_name"] = GOOSE_TOOL_NAMES[tool] ?? tool;
    const input = isObject(parsed["tool_input"]) ? { ...parsed["tool_input"] } : {};
    if (typeof input["path"] === "string" && input["file_path"] === undefined) {
      input["file_path"] = input["path"];
      delete input["path"];
    }
    payload["tool_input"] = input;
  }
  return payload;
}

/** The merged result as Goose can carry it: an ask becomes a block, an input patch is dropped. */
export function gooseDelivered(merged: MergedResult): MergedResult {
  if (merged.kind === "ask") return { kind: "deny", reason: `${merged.reason} (Goose has no ask; blocked)` };
  return merged;
}

export function encodeGoose(event: HookEvent, merged: MergedResult): EncodedHookOutput {
  const m = gooseDelivered(merged);
  switch (m.kind) {
    case "none":
      return { stdout: "", stderr: "", exitCode: m.exitCode };
    case "deny":
    case "ask":
    case "block":
      return event === "PreToolUse" || event === "Stop" ? { stdout: JSON.stringify({ decision: "block", reason: m.reason }), stderr: "", exitCode: 0 } : { stdout: "", stderr: `${m.reason}\n`, exitCode: 0 };
    case "allow":
      return { stdout: "", stderr: "", exitCode: 0 };
    case "text": {
      const text = [m.context, m.banner].filter((t) => t.length > 0).join("\n");
      return { stdout: "", stderr: text.length > 0 ? `${text}\n` : "", exitCode: m.exitCode };
    }
  }
}
