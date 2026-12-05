/**
 * Gemini CLI bindings for the hook kernel.
 *
 * Gemini CLI runs an extension's hooks/hooks.json commands with a JSON payload
 * on stdin (session_id, cwd, hook_event_name, tool_name, tool_input,
 * tool_response) and reads one JSON object on stdout. Payloads were recorded
 * live on gemini 0.71.1 (src/runtime/hooks/fixtures/gemini/). Its tools keep
 * Claude's argument names (command, file_path, content, old_string,
 * new_string), so decoding renames only the tools the gates read:
 *
 *   run_shell_command -> Bash   write_file -> Write   replace -> Edit   read_file -> Read
 *
 * Answers: BeforeTool reads `{decision: "deny", reason}` and merges
 * `hookSpecificOutput.tool_input` into the call; SessionStart, BeforeAgent and
 * AfterTool read `hookSpecificOutput.additionalContext`; BeforeAgent and
 * AfterAgent read `decision: "deny"` as a block and a retry. Gemini has no ask,
 * so an ask is sent as a deny.
 */

import type { EncodedHookOutput } from "./claude-code";
import type { HookEvent, MergedResult } from "./kernel";

/** Gemini tool name -> the Claude tool name Guild's gates match on. */
export const GEMINI_TOOL_NAMES: Readonly<Record<string, string>> = Object.freeze({
  run_shell_command: "Bash",
  write_file: "Write",
  replace: "Edit",
  read_file: "Read",
  read_many_files: "Read",
  glob: "Glob",
  search_file_content: "Grep",
  grep_search: "Grep",
  list_directory: "LS",
  web_fetch: "WebFetch",
});

/** Guild event -> the Gemini event name the answer is for. */
export const GEMINI_EVENTS: Readonly<Partial<Record<HookEvent, string>>> = Object.freeze({
  SessionStart: "SessionStart",
  UserPromptSubmit: "BeforeAgent",
  PreToolUse: "BeforeTool",
  PostToolUse: "AfterTool",
  Stop: "AfterAgent",
  SessionEnd: "SessionEnd",
});

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function decodeGemini(raw: string): Record<string, unknown> {
  const parsed = JSON.parse(raw.trim()) as unknown;
  if (!isObject(parsed)) throw new Error("payload is not an object");
  const payload: Record<string, unknown> = { ...parsed };
  const tool = parsed["tool_name"];
  if (typeof tool === "string") payload["tool_name"] = GEMINI_TOOL_NAMES[tool] ?? tool;
  if (typeof tool === "string" && !isObject(parsed["tool_input"])) payload["tool_input"] = {};
  return payload;
}

/** The merged result as Gemini can carry it: an ask becomes a deny. */
export function geminiDelivered(merged: MergedResult): MergedResult {
  return merged.kind === "ask" ? { kind: "deny", reason: `${merged.reason} (Gemini CLI has no ask; denied)` } : merged;
}

/** Events whose `additionalContext` Gemini hands to the model. */
const CONTEXT_EVENTS: ReadonlySet<HookEvent> = new Set<HookEvent>(["SessionStart", "UserPromptSubmit", "PostToolUse"]);

/** Fail closed if encoding itself fails: a fixed deny needs no serialization. */
const PREBUILT_DENY = '{"decision":"deny","reason":"Guild hook output could not be serialized"}';

export function encodeGemini(event: HookEvent, merged: MergedResult): EncodedHookOutput {
  const m = geminiDelivered(merged);
  const out = (o: Record<string, unknown>, exitCode = 0): EncodedHookOutput => ({ stdout: JSON.stringify(o), stderr: "", exitCode });
  try {
    switch (m.kind) {
      case "none":
        return { stdout: "", stderr: "", exitCode: m.exitCode };
      case "deny":
      case "ask":
        return out({ decision: "deny", reason: m.reason });
      case "allow":
        return Object.keys(m.patch).length === 0 ? { stdout: "", stderr: "", exitCode: 0 } : out({ hookSpecificOutput: { hookEventName: "BeforeTool", tool_input: m.patch } });
      case "block":
        // BeforeAgent deny blocks the turn; AfterAgent deny retries with the reason as the prompt.
        return event === "UserPromptSubmit" || event === "Stop" ? out({ decision: "deny", reason: m.reason }) : { stdout: "", stderr: `${m.reason}\n`, exitCode: 0 };
      case "text": {
        if (CONTEXT_EVENTS.has(event) && m.context.length > 0) {
          const o: Record<string, unknown> = { hookSpecificOutput: { hookEventName: GEMINI_EVENTS[event], additionalContext: m.context } };
          if (m.banner.length > 0) o["systemMessage"] = m.banner;
          return out(o, m.exitCode);
        }
        const text = [m.context, m.banner].filter((t) => t.length > 0).join("\n");
        return { stdout: "", stderr: text.length > 0 ? `${text}\n` : "", exitCode: m.exitCode };
      }
    }
  } catch {
    return event === "PreToolUse" ? { stdout: PREBUILT_DENY, stderr: "", exitCode: 2 } : { stdout: "", stderr: "Guild hook output could not be serialized\n", exitCode: 0 };
  }
}
