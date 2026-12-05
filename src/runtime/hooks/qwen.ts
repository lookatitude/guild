/**
 * Qwen Code bindings for the hook kernel.
 *
 * Qwen Code runs an extension's hooks/hooks.json commands (recorded live on
 * qwen 0.29.4, src/runtime/hooks/fixtures/qwen/) with Claude Code's event
 * names, payload keys and answer shape (`hookSpecificOutput.permissionDecision`,
 * `additionalContext`, `decision: "block"`), so the Claude encoder answers it.
 * Its tools keep Claude's argument names; decoding renames the tools:
 *
 *   run_shell_command -> Bash   write_file -> Write   edit -> Edit   read_file -> Read
 *
 * An ask prompts in the TUI; a headless run treats it as a deny (Qwen hooks docs).
 */

import { decodeClaudeCode } from "./claude-code";

export const QWEN_TOOL_NAMES: Readonly<Record<string, string>> = Object.freeze({
  run_shell_command: "Bash",
  write_file: "Write",
  edit: "Edit",
  read_file: "Read",
  read_many_files: "Read",
  glob: "Glob",
  grep_search: "Grep",
  list_directory: "LS",
  web_fetch: "WebFetch",
  task: "Task",
});

export function decodeQwen(raw: string): Record<string, unknown> {
  const payload = { ...decodeClaudeCode(raw) };
  const tool = payload["tool_name"];
  if (typeof tool === "string") payload["tool_name"] = QWEN_TOOL_NAMES[tool] ?? tool;
  return payload;
}
