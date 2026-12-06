/**
 * Devin Desktop bindings for the hook kernel.
 *
 * Devin reads `.devin/hooks.v1.json` (project) and the `hooks` key of
 * ~/.config/devin/config.json (user), runs each command with a JSON payload on
 * stdin (hook_event_name, session_id, tool_name, tool_input) and reads
 * `{decision: "block", reason}`, `hookSpecificOutput.additionalContext` and
 * `hookSpecificOutput.updatedInput` on stdout (docs.devin.ai/cli/extensibility/hooks,
 * read 2026-12-05). Its shell tool is `exec {command}`. Devin has no ask, so an
 * ask is sent as a block. No pair is verified: Devin Desktop is not installed here.
 */

import type { EncodedHookOutput } from "./claude-code";
import { decodeClaudeCode } from "./claude-code";
import type { HookEvent, MergedResult } from "./kernel";

export const DEVIN_TOOL_NAMES: Readonly<Record<string, string>> = Object.freeze({ exec: "Bash", edit: "Edit", write: "Write", read: "Read" });

export function decodeDevin(raw: string): Record<string, unknown> {
  const payload = { ...decodeClaudeCode(raw) };
  const tool = payload["tool_name"];
  if (typeof tool === "string") payload["tool_name"] = DEVIN_TOOL_NAMES[tool] ?? tool;
  if (typeof payload["cwd"] !== "string" && typeof process.env["DEVIN_PROJECT_DIR"] === "string") payload["cwd"] = process.env["DEVIN_PROJECT_DIR"];
  return payload;
}

export function devinDelivered(merged: MergedResult): MergedResult {
  return merged.kind === "ask" ? { kind: "deny", reason: `${merged.reason} (Devin has no ask; blocked)` } : merged;
}

const CONTEXT_EVENTS: ReadonlySet<HookEvent> = new Set<HookEvent>(["SessionStart", "UserPromptSubmit", "PostToolUse"]);

export function encodeDevin(event: HookEvent, merged: MergedResult): EncodedHookOutput {
  const m = devinDelivered(merged);
  const out = (o: Record<string, unknown>, exitCode = 0): EncodedHookOutput => ({ stdout: JSON.stringify(o), stderr: "", exitCode });
  switch (m.kind) {
    case "none":
      return { stdout: "", stderr: "", exitCode: m.exitCode };
    case "deny":
    case "ask":
    case "block":
      return event === "PreToolUse" || event === "UserPromptSubmit" || event === "Stop" ? out({ decision: "block", reason: m.reason }) : { stdout: "", stderr: `${m.reason}\n`, exitCode: 0 };
    case "allow":
      return Object.keys(m.patch).length === 0 ? { stdout: "", stderr: "", exitCode: 0 } : out({ hookSpecificOutput: { hookEventName: "PreToolUse", updatedInput: m.patch } });
    case "text": {
      if (CONTEXT_EVENTS.has(event) && m.context.length > 0) return out({ hookSpecificOutput: { hookEventName: event, additionalContext: m.context } }, m.exitCode);
      const text = [m.context, m.banner].filter((t) => t.length > 0).join("\n");
      return { stdout: "", stderr: text.length > 0 ? `${text}\n` : "", exitCode: m.exitCode };
    }
  }
}
