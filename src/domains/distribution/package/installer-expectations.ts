// Installer host expectations: the hosts install.sh accepts and the dry-run output it must print.
import { deepFreeze } from "../../kernel";
import { GUILD_DIR_NAME } from "../../state";

export type InstallerHost =
  | "claude-code-cli"
  | "claude-code-desktop"
  | "codex-cli"
  | "agents-file"
  | "pi-cli"
  | "antigravity-cli"
  | "cursor"
  | "github-copilot"
  | "opencode"
  | "rovo-dev"
  | "kiro"
  | "qoder"
  | "trae"
  | "gemini-cli"
  | "devin-desktop"
  | "factory-droid"
  | "qwen-code"
  | "cline"
  | "amp"
  | "goose"
  | "aider";

export interface InstallerHostExpectation {
  host: InstallerHost;
  snippets: string[];
}

/** Hosts on their own adapter at the documented level; the installer hands them the universal AGENTS.md package. */
export const DOCUMENTED_HOSTS = Object.freeze(["kiro", "qoder", "trae"] as const satisfies readonly InstallerHost[]);

/** The eight hosts added in 3.4.0 (slice 3), each installed through its own surface. */
export const SLICE3_HOSTS = Object.freeze([
  "gemini-cli",
  "devin-desktop",
  "factory-droid",
  "qwen-code",
  "cline",
  "amp",
  "goose",
  "aider",
] as const satisfies readonly InstallerHost[]);

// The one render a dry run performs from a checkout (build once per channel group).
const RENDER_SNIPPET = "[guild] render: <root> (channel stable, ref main) -> <root>/dist (dry-run: rendered to a temporary folder)";

const CLAUDE_SNIPPETS = [
  RENDER_SNIPPET,
  "would run: claude plugin validate <root>/dist/claude-code",
  "would run: claude plugin marketplace add <root>/dist/claude-code",
  "would run: claude plugin marketplace update guild",
  "would run: claude plugin install guild@guild",
  "would run: claude plugin list",
  "Guild Stack installed into Claude Code.",
];

export const INSTALLER_HOST_EXPECTATIONS: readonly InstallerHostExpectation[] = deepFreeze([
  { host: "claude-code-cli", snippets: [...CLAUDE_SNIPPETS, "result: claude-code-cli PASS dry-run"] },
  { host: "claude-code-desktop", snippets: [...CLAUDE_SNIPPETS, "result: claude-code-desktop PASS dry-run"] },
  {
    host: "codex-cli",
    snippets: [
      RENDER_SNIPPET,
      "would run: codex plugin marketplace remove guild || true",
      "would run: codex plugin marketplace add <root>/dist/codex-marketplace",
      "would run: codex plugin add guild@guild",
      "would run: codex plugin list",
      "Package bootstrap: AGENTS.md plus .agents/skills/guild.",
      "Codex App local plugin link:",
      "codex://plugins/guild?marketplacePath=<root>/dist/codex-marketplace/.agents/plugins/marketplace.json",
      "After installing/enabling Guild in Codex App, try /guild:status.",
      "If the app slash parser rejects /guild before hooks run",
      "result: codex-cli PASS dry-run",
    ],
  },
  {
    host: "pi-cli",
    snippets: [RENDER_SNIPPET, "would run: pi install <root>/dist/pi", "pi-manifest.json", "guild-run --host pi", "result: pi-cli PASS dry-run"],
  },
  {
    host: "antigravity-cli",
    snippets: [
      RENDER_SNIPPET,
      "would run: agy plugin validate <root>/dist/antigravity",
      "would run: agy plugin install <root>/dist/antigravity",
      "plugin.json",
      "antigravity-manifest.json",
      "guild-run --host antigravity",
      "result: antigravity-cli PASS dry-run",
    ],
  },
  {
    host: "agents-file",
    snippets: [
      RENDER_SNIPPET,
      "Universal AGENTS.md package rendered at:",
      "<root>/dist/agents/AGENTS.md",
      "<root>/dist/agents/.agents/skills/guild",
      "result: agents-file PASS dry-run",
    ],
  },
  {
    host: "opencode",
    snippets: [
      RENDER_SNIPPET,
      "OpenCode (opencode) — dry-run",
      `would copy: <root>/dist/opencode -> <home>/${GUILD_DIR_NAME}/packages/stable/opencode`,
      "opencode/plugins/guild.js",
      "Guild Stack installed into OpenCode (plugin ",
      "result: opencode PASS dry-run",
    ],
  },
  {
    host: "cursor",
    snippets: [
      RENDER_SNIPPET,
      "Cursor (cursor) — dry-run",
      `would copy: <root>/dist/cursor -> <home>/${GUILD_DIR_NAME}/packages/stable/cursor`,
      "would write: <home>/.cursor/hooks.json",
      "Guild Stack installed into Cursor (hooks <home>/.cursor/hooks.json",
      "result: cursor PASS dry-run",
    ],
  },
  ...(["rovo-dev"] as const).map((host) => ({
    host,
    snippets: [
      RENDER_SNIPPET,
      `would prepare: <root>/dist/${host}`,
      `Guild Stack package prepared for ${host}.`,
      `${host}-manifest.json (installability: target).`,
      `<root>/dist/${host}/bin/guild-run --host ${host} --prompt`,
      `result: ${host} PASS dry-run`,
    ],
  })),
  {
    host: "github-copilot",
    snippets: [
      RENDER_SNIPPET,
      "GitHub Copilot CLI (github-copilot) — dry-run",
      `would copy: <root>/dist/github-copilot -> <home>/${GUILD_DIR_NAME}/packages/stable/github-copilot`,
      "would run: copilot plugin marketplace remove guild || true",
      `would run: copilot plugin marketplace add <home>/${GUILD_DIR_NAME}/packages/stable/github-copilot`,
      "would run: copilot plugin install guild@guild",
      "Guild Stack installed into GitHub Copilot CLI (plugin guild@guild",
      "result: github-copilot PASS dry-run",
    ],
  },
  ...(["kiro", "qoder", "trae"] as const).map((host) => ({
    host,
    snippets: [
      RENDER_SNIPPET,
      `Guild Stack package for ${host} is the universal AGENTS.md package (adapter_binding: agents-file):`,
      "<root>/dist/agents/AGENTS.md",
      "<root>/dist/agents/.agents/skills/guild",
      `Copy it into your ${host} project root (marker: .${host}/). ${host} reads root AGENTS.md.`,
      `result: ${host} PASS dry-run`,
    ],
  })),
  {
    host: "gemini-cli",
    snippets: [
      RENDER_SNIPPET,
      "Gemini CLI (gemini-cli) — dry-run",
      `would copy: <root>/dist/gemini -> <home>/${GUILD_DIR_NAME}/packages/stable/gemini`,
      "would run: gemini extensions uninstall guild || true",
      `would run: gemini extensions install <home>/${GUILD_DIR_NAME}/packages/stable/gemini --consent`,
      "would run: gemini extensions list",
      "Guild Stack installed into Gemini CLI as the extension guild.",
      "result: gemini-cli PASS dry-run",
    ],
  },
  {
    host: "qwen-code",
    snippets: [
      RENDER_SNIPPET,
      "Qwen Code (qwen-code) — dry-run",
      `would copy: <root>/dist/qwen -> <home>/${GUILD_DIR_NAME}/packages/stable/qwen`,
      "would run: qwen extensions uninstall guild || true",
      `would run: qwen extensions install <home>/${GUILD_DIR_NAME}/packages/stable/qwen --consent`,
      "would run: qwen extensions list",
      "Guild Stack installed into Qwen Code as the extension guild.",
      "result: qwen-code PASS dry-run",
    ],
  },
  {
    host: "devin-desktop",
    snippets: [
      RENDER_SNIPPET,
      "Devin Desktop (devin-desktop) — dry-run",
      `would copy: <root>/dist/devin -> <home>/${GUILD_DIR_NAME}/packages/stable/devin`,
      "would edit in place: <home>/.config/devin/config.json#hooks",
      "Guild Stack installed into Devin Desktop (hooks in <home>/.config/devin/config.json",
      "result: devin-desktop PASS dry-run",
    ],
  },
  {
    host: "factory-droid",
    snippets: [
      RENDER_SNIPPET,
      "Factory Droid (factory-droid) — dry-run",
      `would copy: <root>/dist/factory-droid -> <home>/${GUILD_DIR_NAME}/packages/stable/factory-droid/guild`,
      "would run: droid plugin marketplace remove guild || true",
      `would run: droid plugin marketplace add <home>/${GUILD_DIR_NAME}/packages/stable/factory-droid/guild`,
      "would run: droid plugin install guild@guild --scope user",
      "Guild Stack installed into Factory Droid (plugin guild@guild",
      "result: factory-droid PASS dry-run",
    ],
  },
  {
    host: "cline",
    snippets: [
      RENDER_SNIPPET,
      "Cline (cline) — dry-run",
      `would copy: <root>/dist/cline -> <home>/${GUILD_DIR_NAME}/packages/stable/cline`,
      "would write: <home>/.cline/plugins/guild.js",
      "Guild Stack installed into Cline (plugin <home>/.cline/plugins/guild.js",
      "result: cline PASS dry-run",
    ],
  },
  {
    host: "amp",
    snippets: [
      RENDER_SNIPPET,
      "Amp (amp) — dry-run",
      `would copy: <root>/dist/amp -> <home>/${GUILD_DIR_NAME}/packages/stable/amp`,
      "amp/plugins/guild.js",
      "Guild Stack installed into Amp (plugin ",
      "result: amp PASS dry-run",
    ],
  },
  {
    host: "goose",
    snippets: [
      RENDER_SNIPPET,
      "Goose (goose) — dry-run",
      "would copy: <root>/dist/goose -> <home>/.agents/plugins/guild",
      "Guild Stack installed into Goose (plugin <home>/.agents/plugins/guild).",
      "result: goose PASS dry-run",
    ],
  },
  {
    host: "aider",
    snippets: [
      RENDER_SNIPPET,
      "would prepare: <root>/dist/agents",
      "Guild Stack package for Aider is the universal AGENTS.md package.",
      "aider --read <root>/dist/agents/AGENTS.md",
      "result: aider PASS dry-run",
    ],
  },
]);
