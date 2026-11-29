/**
 * Claude Code bindings for the hook kernel: stdin to payload, merged result to
 * the JSON and exit code Claude Code reads.
 */

import type { HookEvent, MergedResult } from "./kernel";

export interface EncodedHookOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export function decodeClaudeCode(raw: string): Record<string, unknown> {
  const parsed = JSON.parse(raw.trim()) as unknown;
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("payload is not an object");
  return parsed as Record<string, unknown>;
}

/**
 * The deny written when encoding itself fails. Built once at load, so writing it
 * needs no serialization that could fail again.
 */
export const PREBUILT_DENY = '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"Guild hook output could not be serialized"}}';

/**
 * TRAP: a tool-input patch is sent as `updatedInput` holding the WHOLE input,
 * the original keys plus the added ones. Claude Code replaces the input with it.
 */
export function encodeClaudeCode(event: HookEvent, merged: MergedResult, toolInput: Readonly<Record<string, unknown>>): EncodedHookOutput {
  const silent: EncodedHookOutput = { stdout: "", stderr: "", exitCode: 0 };
  try {
    switch (merged.kind) {
      case "none":
        return silent;
      case "deny":
      case "ask":
        return {
          stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: merged.kind, permissionDecisionReason: merged.reason } }),
          stderr: "",
          exitCode: 0,
        };
      case "allow": {
        if (Object.keys(merged.patch).length === 0) return silent;
        return {
          stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", updatedInput: { ...toolInput, ...merged.patch } } }),
          stderr: "",
          exitCode: 0,
        };
      }
      case "block":
        return { stdout: JSON.stringify({ decision: "block", reason: merged.reason }), stderr: "", exitCode: 0 };
      case "text": {
        if (event === "SessionStart" || event === "UserPromptSubmit" || event === "PostToolUse") {
          const out: Record<string, unknown> = {};
          if (merged.context.length > 0) out["hookSpecificOutput"] = { hookEventName: event, additionalContext: merged.context };
          if (merged.banner.length > 0) out["systemMessage"] = merged.banner;
          return { stdout: JSON.stringify(out), stderr: "", exitCode: 0 };
        }
        // Events with no context channel on this host: the text goes to stderr, never dropped silently.
        const text = [merged.context, merged.banner].filter((t) => t.length > 0).join("\n");
        return { stdout: "", stderr: text.length > 0 ? `${text}\n` : "", exitCode: 0 };
      }
    }
  } catch {
    return event === "PreToolUse" ? { stdout: PREBUILT_DENY, stderr: "", exitCode: 2 } : { stdout: '{"decision":"block","reason":"Guild hook output could not be serialized"}', stderr: "", exitCode: 0 };
  }
}
