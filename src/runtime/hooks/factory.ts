/**
 * Factory Droid bindings for the hook kernel.
 *
 * Droid runs a plugin's hooks/hooks.json with Claude Code's event names,
 * payload keys and answer shape (docs.factory.com/reference/hooks-reference,
 * read 2026-12-05), so the Claude encoder answers it. Its own tool names are
 * decoded to the ones Guild's gates read:
 *
 *   Execute -> Bash   Create -> Write   ApplyPatch -> Edit   FetchUrl -> WebFetch
 *
 * No pair is verified: `droid exec` needs a Factory login before any hook runs.
 */

import { decodeClaudeCode } from "./claude-code";

export const FACTORY_TOOL_NAMES: Readonly<Record<string, string>> = Object.freeze({
  Execute: "Bash",
  Create: "Write",
  ApplyPatch: "Edit",
  FetchUrl: "WebFetch",
});

export function decodeFactory(raw: string): Record<string, unknown> {
  const payload = { ...decodeClaudeCode(raw) };
  const tool = payload["tool_name"];
  if (typeof tool === "string") payload["tool_name"] = FACTORY_TOOL_NAMES[tool] ?? tool;
  return payload;
}
