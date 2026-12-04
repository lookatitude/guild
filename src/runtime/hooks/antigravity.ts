/**
 * Antigravity bindings for the hook kernel.
 *
 * Antigravity (agy CLI, verified live on 1.0.8, see evidence/host-proofs/antigravity/)
 * sends camelCase payloads: `conversationId`, `hookEventName`, `cwd`, and on tool
 * events `toolCall {id, name, args}`, with PascalCase args. The decoder rewrites the
 * three tools the gates read into Claude's shape:
 *
 *   run_command {CommandLine}           -> Bash  {command}
 *   write_file  {Path, Content}         -> Write {file_path, content}
 *   edit_file   {Path, Target, Replacement} -> Edit {file_path, old_string, new_string}
 *
 * Every other tool keeps its Antigravity name and args.
 *
 * Answers: PreToolUse reads `{decision, reason}` and takes ask natively; Stop reads
 * `decision: "continue"` as one more turn; SessionStart reads `injectSteps`.
 * PostToolUse takes no output, so its context goes to stderr. Empty stdout with
 * exit 0 is "no opinion"; any non-zero exit on PreToolUse blocks the tool.
 */

import * as fs from "node:fs";

import type { EncodedHookOutput } from "./claude-code";
import type { HookEvent, MergedResult } from "./kernel";

/** Antigravity tool -> the Claude tool the gates read, and how its args map. */
const TOOL_REWRITES: Readonly<Record<string, { tool: string; args: Readonly<Record<string, string>> }>> = Object.freeze({
  run_command: { tool: "Bash", args: { CommandLine: "command" } },
  write_file: { tool: "Write", args: { Path: "file_path", Content: "content" } },
  edit_file: { tool: "Edit", args: { Path: "file_path", Target: "old_string", Replacement: "new_string" } },
});

export interface AntigravityDecoded {
  payload: Record<string, unknown>;
  /** True when the tool input was rewritten: an input patch in Claude keys cannot be sent back. */
  rewritten: boolean;
}

function asObject(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function decodeAntigravity(raw: string): AntigravityDecoded {
  const parsed = asObject(JSON.parse(raw.trim()) as unknown);
  if (parsed === null) throw new Error("payload is not an object");
  const payload: Record<string, unknown> = { ...parsed };
  if (typeof parsed["conversationId"] === "string") payload["session_id"] = parsed["conversationId"];
  if (typeof parsed["hookEventName"] === "string") payload["hook_event_name"] = parsed["hookEventName"];
  if (typeof parsed["transcriptPath"] === "string") payload["transcript_path"] = parsed["transcriptPath"];
  if ("result" in parsed) payload["tool_response"] = parsed["result"];

  const event = parsed["hookEventName"];
  const call = asObject(parsed["toolCall"]);
  if (call === null) {
    if (event === "PreToolUse" || event === "PostToolUse") throw new Error(`${String(event)} payload carries no toolCall`);
    return { payload, rewritten: false };
  }
  const name = call["name"];
  if (typeof name !== "string") throw new Error("toolCall carries no name");
  const args = asObject(call["args"]) ?? {};
  if (typeof call["id"] === "string") payload["tool_use_id"] = call["id"];
  const rewrite = TOOL_REWRITES[name];
  if (rewrite === undefined) {
    payload["tool_name"] = name;
    payload["tool_input"] = args;
    return { payload, rewritten: false };
  }
  const input: Record<string, unknown> = {};
  for (const [from, to] of Object.entries(rewrite.args)) if (from in args) input[to] = args[from];
  payload["tool_name"] = rewrite.tool;
  payload["tool_input"] = input;
  return { payload, rewritten: true };
}

const stdoutJson = (value: unknown, exitCode = 0): EncodedHookOutput => ({ stdout: JSON.stringify(value), stderr: "", exitCode });

/** Text for an event with no context channel: stderr, never dropped silently. */
function toStderr(merged: { context: string; banner: string; exitCode: number }): EncodedHookOutput {
  const text = [merged.context, merged.banner].filter((t) => t.length > 0).join("\n");
  return { stdout: "", stderr: text.length > 0 ? `${text}\n` : "", exitCode: merged.exitCode };
}

/** Fail closed if encoding itself fails: a fixed PreToolUse deny needs no serialization. */
const PREBUILT_DENY = '{"decision":"deny","reason":"Guild hook output could not be serialized"}';

export function encodeAntigravity(event: HookEvent, merged: MergedResult): EncodedHookOutput {
  try {
    switch (merged.kind) {
      case "none":
        return { stdout: "", stderr: "", exitCode: merged.exitCode };
      case "deny":
      case "ask":
        return stdoutJson({ decision: merged.kind, reason: merged.reason });
      case "allow":
        return Object.keys(merged.patch).length === 0 ? { stdout: "", stderr: "", exitCode: 0 } : stdoutJson({ decision: "allow", overwrite: merged.patch });
      case "block":
        // Stop: "continue" gives the model one more turn. Antigravity has no prompt block.
        return event === "Stop" ? stdoutJson({ decision: "continue", reason: merged.reason }) : { stdout: "", stderr: `${merged.reason}\n`, exitCode: 0 };
      case "text": {
        if (event !== "SessionStart") return toStderr(merged);
        const steps = [merged.context, merged.banner].filter((t) => t.length > 0).map((systemMessage) => ({ systemMessage: { systemMessage } }));
        return steps.length === 0 ? { stdout: "", stderr: "", exitCode: merged.exitCode } : stdoutJson({ injectSteps: steps }, merged.exitCode);
      }
    }
  } catch {
    return event === "PreToolUse" ? { stdout: PREBUILT_DENY, stderr: "", exitCode: 2 } : { stdout: "", stderr: "Guild hook output could not be serialized\n", exitCode: 0 };
  }
}

/**
 * TRAP: Antigravity runs a plugin hook with the PLUGIN ROOT as its working
 * directory. Handlers that read process.cwd() would see the install dir, not the
 * project, so the entry moves to the payload's `cwd` first. Null when the payload
 * names no existing directory: the process stays where it is.
 */
export function antigravityWorkingDir(raw: string): string | null {
  try {
    const cwd = asObject(JSON.parse(raw.trim()) as unknown)?.["cwd"];
    return typeof cwd === "string" && cwd.length > 0 && fs.statSync(cwd).isDirectory() ? cwd : null;
  } catch {
    return null;
  }
}
