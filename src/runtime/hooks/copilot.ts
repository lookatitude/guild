/**
 * GitHub Copilot CLI bindings for the hook kernel.
 *
 * Copilot loads a Claude-format plugin and, for the PascalCase event names,
 * sends Claude-shaped payloads and reads Claude-shaped answers (verified live,
 * see evidence/host-proofs/github-copilot/). Two differences are decoded here:
 *
 *   - the tool result arrives as `tool_result` {result_type, text_result_for_llm},
 *     where Claude handlers read `tool_response`;
 *   - Copilot's file tool reports as `Edit` with an apply_patch STRING as its
 *     input. Path gates read `tool_input.file_path`, so the patch is split into
 *     one call per file it touches, and every call goes through the gates.
 */

/** A patch header names one file: Add, Update, Delete, or the target of a Move. */
const PATCH_FILE = /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)\s*$/;

/** Every file an apply_patch body touches, in order, without repeats. */
export function applyPatchFiles(patch: string): string[] {
  const out: string[] = [];
  for (const line of patch.split(/\r?\n/)) {
    const m = PATCH_FILE.exec(line);
    if (m && m[1] && !out.includes(m[1])) out.push(m[1]);
  }
  return out;
}

/** One decoded Copilot event: the Claude-shaped payload plus the per-file calls of a patch tool. */
export interface CopilotDecoded {
  payload: Record<string, unknown>;
  /** Set when the tool input was a patch string: one tool input per file it touches. */
  patchCalls: Array<Record<string, unknown>> | null;
}

export function decodeCopilot(raw: string): CopilotDecoded {
  const parsed = JSON.parse(raw.trim()) as unknown;
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("payload is not an object");
  const payload: Record<string, unknown> = { ...(parsed as Record<string, unknown>) };

  const result = payload["tool_result"];
  if (result !== undefined && payload["tool_response"] === undefined) {
    const r = result !== null && typeof result === "object" ? (result as Record<string, unknown>) : {};
    const type = typeof r["result_type"] === "string" ? (r["result_type"] as string) : "";
    payload["tool_response"] = {
      success: type === "success",
      result_type: type,
      output: typeof r["text_result_for_llm"] === "string" ? r["text_result_for_llm"] : "",
    };
  }

  const input = payload["tool_input"];
  if (typeof input !== "string") return { payload, patchCalls: null };
  const files = applyPatchFiles(input);
  // A patch string that names no file cannot be checked by a path gate: hand the
  // gates an input with no path rather than guessing one.
  const calls = files.map((file_path) => ({ file_path, patch: input }));
  payload["tool_input"] = calls[0] ?? { patch: input };
  return { payload, patchCalls: calls.length > 1 ? calls : null };
}
