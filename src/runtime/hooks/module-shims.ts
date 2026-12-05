/**
 * Pi, OpenCode, Cline and Amp bindings for the hook kernel.
 *
 * Neither host runs hook commands. Each loads a JS module in its own process,
 * so Guild ships a compiled shim (src/runtime/shims/) that, per host event,
 * runs `guild-hook-entry.js <Event> --host <pi|opencode>` as a child process
 * with the host's event fields on stdin, and applies the answer it prints.
 * Both shapes were observed live (pi 0.80.10, opencode 2.4.1; see
 * evidence/host-proofs/pi/ and evidence/host-proofs/opencode/).
 *
 * Decoding renames the host's tools and their `path` field to the Claude names
 * the gates read (Bash, Edit, Write, Read; `file_path`). Encoding prints the
 * answer the shim applies: on Pi `{block, reason}`, `{input}` or `{message}`;
 * on OpenCode `{error}` (the shim throws it), `{input}` or `{system}`. Neither
 * host has an ask, so an ask is sent as a deny.
 *
 * Cline (CLI 3.0.76, recorded live) and Amp (plugin API docs; Amp needs a login
 * to run) load the same kind of shim (src/runtime/shims/cline-plugin.ts,
 * amp-plugin.ts). Cline's `run_commands {commands[]}` and `read_files {files[]}`
 * are split into one call per command or file, and `editor` is a Write when it
 * names no `old_text` or `insert_line`, else an Edit. Cline reads `{skip, reason}`
 * and `{appendContext}`; Amp reads `{action: "reject-and-continue", message}` and
 * `{message}`.
 */

import type { EncodedHookOutput } from "./claude-code";
import { applyPatchFiles } from "./copilot";
import type { HookEvent, MergedResult } from "./kernel";

export type ShimHost = "pi" | "opencode" | "cline" | "amp";

const SHIM_LABEL: Readonly<Record<ShimHost, string>> = Object.freeze({ pi: "Pi", opencode: "OpenCode", cline: "Cline", amp: "Amp" });

/** Host tool name -> the Claude tool name Guild's gates match on. */
export const SHIM_TOOL_NAMES: Readonly<Record<ShimHost, Readonly<Record<string, string>>>> = Object.freeze({
  pi: Object.freeze({ bash: "Bash", read: "Read", write: "Write", edit: "Edit", grep: "Grep", find: "Glob", ls: "LS" }),
  opencode: Object.freeze({
    shell: "Bash",
    bash: "Bash",
    read: "Read",
    write: "Write",
    edit: "Edit",
    glob: "Glob",
    grep: "Grep",
    list: "LS",
    patch: "Edit",
    apply_patch: "Edit",
    webfetch: "WebFetch",
    task: "Task",
  }),
  cline: Object.freeze({ run_commands: "Bash", editor: "Edit", read_files: "Read" }),
  amp: Object.freeze({ Bash: "Bash", create_file: "Write", edit_file: "Edit", Read: "Read", Grep: "Grep", glob: "Glob", Task: "Task" }),
});

/** The payload keys each shim sends, as the adapter maps record them. */
const KEYS: Readonly<Record<ShimHost, { session: string; cwd: string; tool: string; input: string; result: string; callId: string }>> = Object.freeze({
  pi: { session: "session_id", cwd: "cwd", tool: "toolName", input: "input", result: "content", callId: "toolCallId" },
  opencode: { session: "sessionID", cwd: "directory", tool: "tool", input: "input", result: "result", callId: "id" },
  cline: { session: "conversationId", cwd: "cwd", tool: "tool", input: "input", result: "result", callId: "toolCallId" },
  amp: { session: "threadId", cwd: "cwd", tool: "tool", input: "input", result: "output", callId: "toolUseId" },
});

/** Cline's list tools and editor, as the Claude calls the gates read. Null when the tool is not one of them. */
function clineCalls(tool: string, input: Record<string, unknown>): { tool: string; calls: Array<Record<string, unknown>> } | null {
  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => (isObject(x) && typeof x["path"] === "string" ? x["path"] : x)).filter((x): x is string => typeof x === "string") : []);
  if (tool === "run_commands") return { tool: "Bash", calls: strings(input["commands"]).map((command) => ({ command })) };
  if (tool === "read_files") return { tool: "Read", calls: strings(input["files"]).map((file_path) => ({ file_path })) };
  if (tool === "editor" && typeof input["path"] === "string") {
    const write = input["old_text"] === undefined && input["insert_line"] === undefined;
    return write
      ? { tool: "Write", calls: [{ file_path: input["path"], content: input["new_text"] }] }
      : { tool: "Edit", calls: [{ file_path: input["path"], old_string: input["old_text"], new_string: input["new_text"] }] };
  }
  return null;
}

/** Amp's argument names, as Claude's. */
const AMP_ARGS: Readonly<Record<string, string>> = Object.freeze({ cmd: "command", path: "file_path", old_str: "old_string", new_str: "new_string" });

const PATCH_KEYS = ["patchText", "patch", "command"] as const;

export interface ShimDecoded {
  payload: Record<string, unknown>;
  /** One tool input per file when a patch tool touches several files. */
  patchCalls: Array<Record<string, unknown>> | null;
  /** The tool input was a patch string: an input patch cannot be written back into it. */
  stringInput: boolean;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** The shim's payload as the Claude-shaped payload the kernel's handlers read. */
export function decodeShim(host: ShimHost, raw: string): ShimDecoded {
  const parsed = JSON.parse(raw.trim()) as unknown;
  if (!isObject(parsed)) throw new Error("payload is not an object");
  const k = KEYS[host];
  const payload: Record<string, unknown> = { ...parsed };
  if (typeof parsed[k.session] === "string") payload["session_id"] = parsed[k.session];
  if (typeof parsed[k.cwd] === "string") payload["cwd"] = parsed[k.cwd];
  if (typeof parsed[k.callId] === "string") payload["tool_use_id"] = parsed[k.callId];
  if (parsed[k.result] !== undefined) payload["tool_response"] = parsed[k.result];

  const hostTool = parsed[k.tool];
  if (typeof hostTool !== "string") return { payload, patchCalls: null, stringInput: false };
  payload["tool_name"] = SHIM_TOOL_NAMES[host][hostTool] ?? hostTool;
  const input = parsed[k.input];
  if (!isObject(input)) {
    payload["tool_input"] = {};
    return { payload, patchCalls: null, stringInput: false };
  }
  if (host === "cline") {
    const split = clineCalls(hostTool, input);
    if (split !== null) {
      payload["tool_name"] = split.tool;
      payload["tool_input"] = split.calls[0] ?? {};
      return { payload, patchCalls: split.calls.length > 1 ? split.calls : null, stringInput: true };
    }
  }
  if (host === "amp") {
    const claudeInput: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) claudeInput[AMP_ARGS[key] ?? key] = value;
    payload["tool_input"] = claudeInput;
    return { payload, patchCalls: null, stringInput: true };
  }
  const patch = PATCH_KEYS.map((key) => input[key]).find((v): v is string => typeof v === "string" && v.includes("*** Begin Patch"));
  if (patch !== undefined) {
    // A patch that names no file cannot be checked by a path gate: hand the gates
    // an input with no path rather than guessing one.
    const calls = applyPatchFiles(patch).map((file_path) => ({ file_path, patch }));
    payload["tool_input"] = calls[0] ?? { patch };
    return { payload, patchCalls: calls.length > 1 ? calls : null, stringInput: true };
  }
  const claudeInput: Record<string, unknown> = { ...input };
  if (typeof input["path"] === "string" && claudeInput["file_path"] === undefined) {
    claudeInput["file_path"] = input["path"];
    delete claudeInput["path"];
  }
  payload["tool_input"] = claudeInput;
  return { payload, patchCalls: null, stringInput: false };
}

/** A Claude-named input patch with the host's `path` key restored. */
export function hostInputPatch(patch: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...patch };
  if (out["file_path"] !== undefined) {
    out["path"] = out["file_path"];
    delete out["file_path"];
  }
  return out;
}

/** The merged result as the shim can carry it: no shim host has an ask. */
export function shimDelivered(host: ShimHost, merged: MergedResult): MergedResult {
  return merged.kind === "ask" ? { kind: "deny", reason: `${merged.reason} (${SHIM_LABEL[host]} has no ask; denied)` } : merged;
}

function denyAnswer(host: ShimHost, reason: string): Record<string, unknown> {
  if (host === "pi") return { block: true, reason };
  if (host === "cline") return { skip: true, reason };
  if (host === "amp") return { action: "reject-and-continue", message: reason };
  return { error: reason };
}

function contextAnswer(host: ShimHost, context: string): Record<string, unknown> {
  if (host === "pi") return { message: { customType: "guild", content: context, display: false } };
  if (host === "cline") return { appendContext: context };
  if (host === "amp") return { message: context };
  return { system: context };
}

/** Events whose context the shim can hand to the model. */
const CONTEXT_EVENTS: ReadonlySet<HookEvent> = new Set<HookEvent>(["SessionStart", "UserPromptSubmit"]);

export function encodeShim(host: ShimHost, event: HookEvent, merged: MergedResult): EncodedHookOutput {
  const m = shimDelivered(host, merged);
  const out = (o: Record<string, unknown>, exitCode = 0): EncodedHookOutput => ({ stdout: JSON.stringify(o), stderr: "", exitCode });
  switch (m.kind) {
    case "none":
      return { stdout: "", stderr: "", exitCode: m.exitCode };
    case "deny":
    case "ask":
      return out(denyAnswer(host, m.reason));
    case "allow":
      return Object.keys(m.patch).length === 0 ? { stdout: "", stderr: "", exitCode: 0 } : out({ input: hostInputPatch(m.patch) });
    case "block":
      // No shim event can block a prompt or a stop: the reason goes to stderr.
      return { stdout: "", stderr: `${m.reason}\n`, exitCode: 0 };
    case "text": {
      const text = [m.context, m.banner].filter((t) => t.length > 0).join("\n");
      if (CONTEXT_EVENTS.has(event) && m.context.length > 0) {
        const banner = m.banner.length > 0 ? `${m.banner}\n` : "";
        return { stdout: JSON.stringify(contextAnswer(host, m.context)), stderr: banner, exitCode: m.exitCode };
      }
      return { stdout: "", stderr: text.length > 0 ? `${text}\n` : "", exitCode: m.exitCode };
    }
  }
}
