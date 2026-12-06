/**
 * src/domains/dispatch/backends/host-headless-argv.ts
 *
 * The non-interactive (one prompt in, answer out, exit) argv for each wrapped-CLI
 * host, after its bin and any registry subcommand. One table shared by the pane
 * adapter (WrappedCliPaneAdapter) and the guild-run wrapper so the two cannot drift.
 * Hosts not listed use the `-p '<prompt>'` print-mode convention (pi,
 * antigravity, cursor, github-copilot, rovo-dev).
 *
 * Sources: each host's own `--help` / CLI reference.
 *   opencode       `opencode run <prompt>`   (`-p` is ignored and opens the TUI)
 *   gemini-cli     `gemini -p <prompt>`
 *   qwen-code      `qwen -p <prompt>`
 *   goose          `goose run -t <text>`
 *   cline          `cline <prompt>`           (a positional prompt runs headless)
 *   factory-droid  `droid exec <prompt>`
 *   amp            `amp -x <message>`          (execute mode)
 *   aider          `aider --message <msg>`     (process one message, then exit)
 */

type PromptPart = "prompt" | string;

const HEADLESS_ARGV: Readonly<Record<string, readonly PromptPart[]>> = Object.freeze({
  opencode: ["run", "prompt"],
  "gemini-cli": ["-p", "prompt"],
  "qwen-code": ["-p", "prompt"],
  goose: ["run", "-t", "prompt"],
  cline: ["prompt"],
  "factory-droid": ["exec", "prompt"],
  amp: ["-x", "prompt"],
  aider: ["--message", "prompt"],
});

const DEFAULT_ARGV: readonly PromptPart[] = ["-p", "prompt"];

/**
 * The headless argv for `host`, with the prompt placed where the host reads it.
 * `quote` is applied to the prompt only (the pane adapter passes its shell quoter;
 * the wrapper passes nothing because it spawns without a shell).
 */
export function headlessPromptArgs(
  host: string,
  prompt: string,
  quote: (s: string) => string = (s) => s,
): string[] {
  const shape = HEADLESS_ARGV[host] ?? DEFAULT_ARGV;
  return shape.map((part) => (part === "prompt" ? quote(prompt) : part));
}

/** True when `host` has its own entry above (not the `-p` default). */
export function hasHeadlessArgv(host: string): boolean {
  return Object.prototype.hasOwnProperty.call(HEADLESS_ARGV, host);
}
