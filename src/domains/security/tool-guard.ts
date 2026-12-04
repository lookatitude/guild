/**
 * The tool approval guard (PreToolUse).
 *
 * A tool's approval pin is the person's consent to run exact code. A model must
 * not write it, so a Write or Edit that targets a tool's approval.json, and a
 * shell command that names one or runs `guild tool approve`, are denied.
 *
 * This is a LEXICAL check on the call's text, not a sandbox: it stops the plain
 * routes, and the digest stops the rest (any forged pin must still match the
 * bytes a person approved). That is why project tools run only on a host whose
 * PreToolUse deny is verified.
 */

const EDIT_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit", "apply_patch"]);

/** A path that is a tool approval pin: `.guild/tools/<name>/approval.json`. */
export function isToolApprovalPath(p: string): boolean {
  const norm = p.replace(/\\/g, "/");
  return /(^|\/)\.guild\/tools\/[^/]+\/approval\.json$/.test(norm);
}

/** The denial reason for a call that would write an approval pin, or null. */
export function toolApprovalWriteDenial(toolName: string, toolInput: unknown): string | null {
  const input = (toolInput ?? {}) as Record<string, unknown>;
  if (EDIT_TOOLS.has(toolName)) {
    const target = [input["file_path"], input["notebook_path"], input["path"]].find((v): v is string => typeof v === "string");
    if (target !== undefined && isToolApprovalPath(target)) {
      return "a tool's approval.json is written only by `guild tool approve`, run by a person at a terminal";
    }
    const patch = typeof input["patch"] === "string" ? input["patch"] : typeof input["input"] === "string" ? input["input"] : "";
    if (/\.guild\/tools\/[^\s/]+\/approval\.json/.test(patch)) {
      return "a tool's approval.json is written only by `guild tool approve`, run by a person at a terminal";
    }
    return null;
  }
  if (toolName === "Bash" || toolName === "shell" || toolName === "exec_command") {
    const command = typeof input["command"] === "string" ? input["command"] : Array.isArray(input["command"]) ? (input["command"] as unknown[]).join(" ") : "";
    if (/\bapproval\.json\b/.test(command) && /\.guild\/tools\b|\btools\/[A-Za-z0-9._-]+\/approval\.json/.test(command)) {
      return "a shell command may not touch a tool's approval.json; a person approves tools with `guild tool approve`";
    }
    if (/(\bguild\b|tool\.js)\s+(tool\s+)?approve\b/.test(command)) {
      return "`guild tool approve` is the person's step; run it from your own terminal";
    }
  }
  return null;
}
