/**
 * scripts/package/verify-installer.ts
 *
 * Verifies the installer contract exposed by install.sh, which runs the compiled
 * installer core (installer/dist/guild-installer.js). Three rails: dry-run output per
 * host, fixture execution against fake host CLIs, and live execution against the
 * host CLIs on PATH. Every rail uses a temporary HOME and config roots, so no
 * real host configuration is read or written. Snippets name the checkout as
 * `<root>` and the temporary home as `<home>`; the installer prints absolute paths.
 */

import { spawnSync } from "node:child_process";
import { canonicalizeRealPath, deepFreeze } from "../../src/domains/kernel";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { PLUGIN_ROOT } from "../../src/domains/distribution";
import { ensureStorageLayout } from "../lib/state/ensure-storage-layout";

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

export interface InstallerVerification {
  ok: boolean;
  checks: string[];
  errors: string[];
}

interface VerifyOptions {
  root?: string;
  installScript?: string;
  pathEnv?: string;
  executeFixtures?: boolean;
  executeLiveIsolated?: boolean;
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
      "would copy: <root>/dist/opencode -> <home>/.guild/packages/stable/opencode",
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
      "would copy: <root>/dist/cursor -> <home>/.guild/packages/stable/cursor",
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
      "would copy: <root>/dist/github-copilot -> <home>/.guild/packages/stable/github-copilot",
      "would run: copilot plugin marketplace remove guild || true",
      "would run: copilot plugin marketplace add <home>/.guild/packages/stable/github-copilot",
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
      "would copy: <root>/dist/gemini -> <home>/.guild/packages/stable/gemini",
      "would run: gemini extensions uninstall guild || true",
      "would run: gemini extensions install <home>/.guild/packages/stable/gemini --consent",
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
      "would copy: <root>/dist/qwen -> <home>/.guild/packages/stable/qwen",
      "would run: qwen extensions uninstall guild || true",
      "would run: qwen extensions install <home>/.guild/packages/stable/qwen --consent",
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
      "would copy: <root>/dist/devin -> <home>/.guild/packages/stable/devin",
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
      "would copy: <root>/dist/factory-droid -> <home>/.guild/packages/stable/factory-droid/guild",
      "would run: droid plugin marketplace remove guild || true",
      "would run: droid plugin marketplace add <home>/.guild/packages/stable/factory-droid/guild",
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
      "would copy: <root>/dist/cline -> <home>/.guild/packages/stable/cline",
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
      "would copy: <root>/dist/amp -> <home>/.guild/packages/stable/amp",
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

const REAL_TIMESTAMP = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/;

// Host-binary calls a real install makes (fake-bin log lines, "<binary>\t<args>"),
// including the verify `plugin list`. Hosts with no plugin manager call none.
const CLAUDE_CALLS = [
  "claude\tplugin validate <root>/dist/claude-code",
  "claude\tplugin marketplace add <root>/dist/claude-code",
  "claude\tplugin marketplace update guild",
  "claude\tplugin install guild@guild",
  "claude\tplugin list",
];
const INSTALLER_EXECUTION_CALLS: Record<InstallerHost, string[]> = {
  "claude-code-cli": CLAUDE_CALLS,
  "claude-code-desktop": CLAUDE_CALLS,
  "codex-cli": [
    "codex\tplugin marketplace remove guild",
    "codex\tplugin marketplace add <root>/dist/codex-marketplace",
    "codex\tplugin add guild@guild",
    "codex\tplugin list",
  ],
  "agents-file": [],
  "pi-cli": ["pi\tinstall <root>/dist/pi"],
  "antigravity-cli": ["agy\tplugin validate <root>/dist/antigravity", "agy\tplugin install <root>/dist/antigravity", "agy\tplugin list"],
  cursor: [],
  "github-copilot": [
    "copilot\tplugin marketplace remove guild",
    "copilot\tplugin marketplace add <home>/.guild/packages/stable/github-copilot",
    "copilot\tplugin install guild@guild",
    "copilot\tplugin list",
  ],
  opencode: [],
  "rovo-dev": [],
  kiro: [],
  qoder: [],
  trae: [],
  "gemini-cli": [
    "gemini\textensions uninstall guild",
    "gemini\textensions install <home>/.guild/packages/stable/gemini --consent",
    "gemini\textensions list",
  ],
  "qwen-code": [
    "qwen\textensions uninstall guild",
    "qwen\textensions install <home>/.guild/packages/stable/qwen --consent",
    "qwen\textensions list",
  ],
  "factory-droid": [
    "droid\tplugin marketplace remove guild",
    "droid\tplugin marketplace add <home>/.guild/packages/stable/factory-droid/guild",
    "droid\tplugin install guild@guild --scope user",
    "droid\tplugin list --scope user",
  ],
  "devin-desktop": [],
  cline: [],
  amp: [],
  goose: [],
  aider: [],
};

// A repo-relative artifact each host's render must have produced.
const INSTALLER_EXECUTION_FILES: Record<InstallerHost, string[]> = {
  "claude-code-cli": ["dist/claude-code/.claude-plugin/plugin.json"],
  "claude-code-desktop": ["dist/claude-code/.claude-plugin/plugin.json"],
  "codex-cli": ["dist/codex-marketplace/.agents/plugins/marketplace.json"],
  "agents-file": ["dist/agents/AGENTS.md", "dist/agents/.agents/skills/guild/meta/using-guild/SKILL.src.md"],
  "pi-cli": ["dist/pi/pi-manifest.json"],
  "antigravity-cli": ["dist/antigravity/antigravity-manifest.json", "dist/antigravity/plugin.json", "dist/antigravity/hooks.json", "dist/antigravity/hooks/dist/guild-hook-entry.js"],
  cursor: ["dist/cursor/cursor-manifest.json", "dist/cursor/bin/guild-run"],
  "github-copilot": ["dist/github-copilot/plugin.json", "dist/github-copilot/hooks/copilot-hooks.json", "dist/github-copilot/bin/guild-run"],
  opencode: ["dist/opencode/opencode-manifest.json", "dist/opencode/bin/guild-run"],
  "rovo-dev": ["dist/rovo-dev/rovo-dev-manifest.json", "dist/rovo-dev/bin/guild-run"],
  kiro: ["dist/agents/AGENTS.md"],
  qoder: ["dist/agents/AGENTS.md"],
  trae: ["dist/agents/AGENTS.md"],
  "gemini-cli": ["dist/gemini/gemini-extension.json", "dist/gemini/hooks/hooks.json", "dist/gemini/hooks/dist/guild-hook-entry.js"],
  "qwen-code": ["dist/qwen/qwen-extension.json", "dist/qwen/hooks/hooks.json", "dist/qwen/hooks/dist/guild-hook-entry.js"],
  "factory-droid": ["dist/factory-droid/.factory-plugin/plugin.json", "dist/factory-droid/.factory-plugin/marketplace.json", "dist/factory-droid/hooks/hooks.json"],
  "devin-desktop": ["dist/devin/devin-manifest.json", "dist/devin/hooks/dist/guild-hook-entry.js"],
  cline: ["dist/cline/cline-manifest.json", "dist/cline/hooks/dist/cline-plugin.js"],
  amp: ["dist/amp/amp-manifest.json", "dist/amp/hooks/dist/amp-plugin.js"],
  goose: ["dist/goose/plugin.json", "dist/goose/hooks/hooks.json"],
  aider: ["dist/agents/AGENTS.md"],
};

/** Package runners the installer must never call: it ships compiled. */
export const PACKAGE_RUNNERS: readonly string[] = deepFreeze(["npx", "tsx", "npm"]);

interface PathTokens {
  root: string;
  home: string;
}

/** install.sh resolves its own folder physically (`pwd -P`), so paths it prints do too. */
function physicalRoot(root: string): string {
  return canonicalizeRealPath(root);
}

function fill(text: string, tokens: PathTokens): string {
  return text.split("<root>").join(tokens.root).split("<home>").join(tokens.home);
}

export function verifyInstallerDryRunOutput(host: InstallerHost, stdout: string, tokens: PathTokens = { root: "<root>", home: "<home>" }): string[] {
  const expectation = INSTALLER_HOST_EXPECTATIONS.find((entry) => entry.host === host);
  if (!expectation) return [`unsupported installer host expectation: ${host}`];

  const errors: string[] = [];
  for (const snippet of expectation.snippets) {
    if (!stdout.includes(fill(snippet, tokens))) {
      errors.push(`${host}: missing dry-run output snippet: ${snippet}`);
    }
  }
  if (REAL_TIMESTAMP.test(stdout)) {
    errors.push(`${host}: dry-run emitted a real timestamp`);
  }
  if (/^\[guild\] (running|copying|editing in place):/m.test(stdout)) {
    errors.push(`${host}: dry-run performed a write`);
  }
  return errors;
}

export function verifyInstallerHostExecutionLog(host: InstallerHost, lines: string[], tokens: PathTokens = { root: "<root>", home: "<home>" }): string[] {
  const expected = INSTALLER_EXECUTION_CALLS[host].map((call) => fill(call, tokens));
  const errors: string[] = [];
  for (const call of expected) {
    if (!lines.includes(call)) errors.push(`${host}: missing executed host call: ${call}`);
  }
  for (const line of lines) {
    if (!expected.includes(line)) errors.push(`${host}: unexpected executed host call: ${line}`);
  }
  return errors;
}

/** Any logged call to a package runner is an error: the installer runs compiled code only. */
export function verifyNoPackageRunnerCalls(host: InstallerHost, lines: string[]): string[] {
  return lines
    .filter((line) => PACKAGE_RUNNERS.includes(line.split("\t")[0]))
    .map((line) => `${host}: installer called a package runner: ${line.replace("\t", " ")}`);
}

/**
 * A fake host CLI: logs "<name>\t<args>" and answers `plugin list` with the
 * plugin id, as the installer's verify step expects. Version and detection
 * probes are answered but not logged as install calls.
 */
function writeFakeHostBinary(binDir: string, name: string, logVar: string): void {
  const abs = path.join(binDir, name);
  fs.writeFileSync(
    abs,
    [
      "#!/usr/bin/env bash",
      'if [ "$1" = "--version" ]; then echo "$(basename "$0") 0.0.0-fake"; exit 0; fi',
      'if [ "$(basename "$0")" = "acli" ] && [ "$1" = "rovodev" ]; then exit 0; fi',
      `printf "%s\\t%s\\n" "$(basename "$0")" "$*" >> "$${logVar}"`,
      'if [ "$1" = "plugin" ] && [ "$2" = "list" ]; then echo "guild@guild (enabled)"; fi',
      'if [ "$1" = "extensions" ] && [ "$2" = "list" ]; then echo "guild (3.4.0)" >&2; fi',
      "exit 0",
      "",
    ].join("\n")
  );
  fs.chmodSync(abs, 0o755);
}

/** Runtime for the bootstrap: the verifier's own runtime, linked by its name. */
function writeRuntimeLink(binDir: string): void {
  const name = (process.versions as Record<string, string | undefined>)["bun"] ? "bun" : "node";
  fs.symlinkSync(process.execPath, path.join(binDir, name));
}

function isolatedEnv(tmp: string, pathEnv: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const home = path.join(tmp, "home");
  const env: NodeJS.ProcessEnv = {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: path.join(tmp, "config"),
    XDG_CACHE_HOME: path.join(tmp, "cache"),
    XDG_DATA_HOME: path.join(tmp, "data"),
    XDG_STATE_HOME: path.join(tmp, "state"),
    GUILD_INSTALLER_APP_ROOTS: path.join(tmp, "Applications"),
    TMPDIR: os.tmpdir(),
    PATH: pathEnv,
    ...extra,
  };
  for (const d of [home, env["XDG_CONFIG_HOME"]!, env["XDG_CACHE_HOME"]!, env["XDG_DATA_HOME"]!, env["XDG_STATE_HOME"]!, env["GUILD_INSTALLER_APP_ROOTS"]!]) {
    fs.mkdirSync(d, { recursive: true });
  }
  return env;
}

function readLogLines(logFile: string): string[] {
  if (!fs.existsSync(logFile)) return [];
  return fs.readFileSync(logFile, "utf8").split(/\r?\n/).filter(Boolean);
}

function hostBinaryFor(host: InstallerHost): string | null {
  switch (host) {
    case "claude-code-cli":
    case "claude-code-desktop":
      return "claude";
    case "codex-cli":
      return "codex";
    case "pi-cli":
      return "pi";
    case "antigravity-cli":
      return "agy";
    case "github-copilot":
      return "copilot";
    case "gemini-cli":
      return "gemini";
    case "qwen-code":
      return "qwen";
    case "factory-droid":
      return "droid";
    // These hosts get a rendered package tree or the universal AGENTS.md
    // package; none needs a host binary on PATH to complete the install path.
    case "agents-file":
    case "cursor":
    case "opencode":
    case "rovo-dev":
    case "kiro":
    case "qoder":
    case "trae":
    case "devin-desktop":
    case "cline":
    case "amp":
    case "goose":
    case "aider":
      return null;
  }
}

function executableOnPath(binary: string, pathEnv: string): boolean {
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    try {
      fs.accessSync(path.join(dir, binary), fs.constants.X_OK);
      return true;
    } catch {
      // not in this folder
    }
  }
  return false;
}

function missingInstaller(installScript: string): InstallerVerification | null {
  if (fs.existsSync(installScript) && fs.statSync(installScript).isFile()) return null;
  return { ok: false, checks: [], errors: [`missing installer script: ${installScript}`] };
}

function hostErrorsEmpty(errors: string[], host: InstallerHost): boolean {
  return !errors.some((error) => error.startsWith(`${host}:`));
}

function expectArtifacts(root: string, host: InstallerHost, errors: string[]): void {
  for (const rel of INSTALLER_EXECUTION_FILES[host]) {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      errors.push(`${host}: expected generated install artifact missing: ${rel}`);
    }
  }
}

/**
 * One host's view of a multi-host dry run: the lines outside every host
 * section and outside the plan table (render, consent, results), plus that
 * host's own section. Another host's commands never satisfy its snippets.
 */
export function dryRunHostView(stdout: string, host: InstallerHost): string {
  const lines = stdout.split(/\r?\n/);
  const header = /^\[guild\] .+ \(([a-z0-9-]+)\) — dry-run$/;
  const kept: string[] = [];
  let section: string | null = null;
  let inTable = false;
  for (const line of lines) {
    const m = header.exec(line);
    if (m) section = m[1];
    else if (line.startsWith("[guild] result: ")) section = null;
    if (line === "[guild] plan:") inTable = true;
    else if (inTable && !line.startsWith("  ")) inTable = false;
    if (inTable && line !== "[guild] plan:") continue;
    if (section === null || section === host) kept.push(line);
  }
  return kept.join("\n");
}

/**
 * Dry runs for every host, rendered once per invocation: one multi-host run,
 * plus the desktop Code tab alone (beside the claude CLI it is only "covered").
 * The bootstrap gets only the verifier's own runtime plus /usr/bin:/bin on
 * PATH (or `pathEnv`), so no host binary is required.
 */
export function verifyInstallerDryRuns(options: VerifyOptions = {}): InstallerVerification {
  const root = options.root ?? PLUGIN_ROOT;
  const installScript = options.installScript ?? path.join(root, "install.sh");
  const missing = missingInstaller(installScript);
  if (missing) return missing;
  const checks: string[] = [];
  const errors: string[] = [];
  const all = INSTALLER_HOST_EXPECTATIONS.map((e) => e.host);
  const groups: InstallerHost[][] = [all.filter((h) => h !== "claude-code-desktop"), ["claude-code-desktop"]];

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guild-installer-dry-"));
  try {
    const bin = path.join(tmp, "bin");
    fs.mkdirSync(bin);
    writeRuntimeLink(bin);
    const env = isolatedEnv(tmp, `${bin}${path.delimiter}${options.pathEnv ?? "/usr/bin:/bin"}`);
    const tokens = { root: physicalRoot(root), home: env["HOME"]! };
    for (const group of groups) {
      const res = spawnSync("bash", [installScript, "--dry-run", "--yes", "--hosts", group.join(",")], {
        cwd: root,
        encoding: "utf8",
        input: "",
        env,
        maxBuffer: 10 * 1024 * 1024,
      });
      if (res.status !== 0) {
        for (const host of group) errors.push(`${host}: install.sh dry-run exited ${res.status}: ${res.stderr || res.stdout}`);
        continue;
      }
      const renders = (res.stdout.match(/^\[guild\] render: /gm) ?? []).length;
      const wroteHome = fs.readdirSync(env["HOME"]!).length > 0;
      for (const host of group) {
        const outputErrors = verifyInstallerDryRunOutput(host, dryRunHostView(res.stdout, host), tokens);
        if (renders !== 1) outputErrors.push(`${host}: dry-run rendered ${renders} times, not once`);
        if (wroteHome) outputErrors.push(`${host}: dry-run wrote under the home folder`);
        errors.push(...outputErrors);
        if (outputErrors.length === 0) checks.push(`${host}:install.sh --dry-run`);
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  checks.sort((a, b) => all.indexOf(a.split(":")[0] as InstallerHost) - all.indexOf(b.split(":")[0] as InstallerHost));
  return { ok: errors.length === 0, checks, errors };
}

/**
 * Real install per host against fake host CLIs and package-runner tripwires
 * (npx, tsx, npm), in a temporary HOME. Proves the exact host calls, the
 * rendered artifacts, and that the installer never reaches a package runner.
 */
export function verifyInstallerFixtureExecutions(options: VerifyOptions = {}): InstallerVerification {
  const root = options.root ?? PLUGIN_ROOT;
  const installScript = options.installScript ?? path.join(root, "install.sh");
  const missing = missingInstaller(installScript);
  if (missing) return missing;
  const checks: string[] = [];
  const errors: string[] = [];

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guild-installer-exec-"));
  try {
    const fakeBin = path.join(tmp, "bin");
    fs.mkdirSync(fakeBin, { recursive: true });
    for (const binary of ["claude", "codex", "pi", "agy", "agent", "cursor-agent", "copilot", "opencode", "acli", "gemini", "qwen", "droid", ...PACKAGE_RUNNERS]) {
      writeFakeHostBinary(fakeBin, binary, "GUILD_INSTALL_FAKE_HOST_LOG");
    }
    writeRuntimeLink(fakeBin);

    let renderedDist: string | undefined;
    for (const expectation of INSTALLER_HOST_EXPECTATIONS) {
      const hostTmp = path.join(tmp, expectation.host);
      fs.mkdirSync(hostTmp);
      const logFile = path.join(hostTmp, "calls.log");
      fs.writeFileSync(logFile, "");
      const env = isolatedEnv(hostTmp, `${fakeBin}${path.delimiter}${options.pathEnv ?? "/usr/bin:/bin"}`, {
        GUILD_INSTALL_FAKE_HOST_LOG: logFile,
      });
      const tokens = { root: physicalRoot(root), home: env["HOME"]! };
      // --yes: an in-place shared-config edit (Rovo Dev) asks even for one host.
      // The first host renders every package; later hosts install from that render
      // (`--dist`), so the run renders once instead of once per host.
      const res = spawnSync("bash", [installScript, "--yes", "--host", expectation.host, ...(renderedDist ? ["--dist", renderedDist] : [])], {
        cwd: root,
        encoding: "utf8",
        input: "",
        env,
        maxBuffer: 20 * 1024 * 1024,
      });
      const lines = readLogLines(logFile);
      errors.push(...verifyNoPackageRunnerCalls(expectation.host, lines));
      if (res.status !== 0) {
        errors.push(`${expectation.host}: install.sh fixture execution exited ${res.status}: ${res.stderr || res.stdout}`);
        continue;
      }
      if (res.stdout.includes("would run:")) {
        errors.push(`${expectation.host}: fixture execution unexpectedly used dry-run output`);
      }
      if (!/^\[guild\] render: /m.test(res.stdout)) {
        errors.push(`${expectation.host}: fixture execution did not render the host packages`);
      }
      if (!renderedDist) {
        // Only the first host renders; it must render for real, into the folder later hosts reuse.
        const fresh = res.stdout.match(/^\[guild\] render: (?!using packages).* -> (\S+)$/m);
        if (fresh) renderedDist = fresh[1];
        else errors.push(`${expectation.host}: fixture execution did not render the host packages itself`);
      } else if (!res.stdout.includes(`render: using packages already rendered at ${renderedDist}`)) {
        errors.push(`${expectation.host}: fixture execution did not reuse the first render`);
      }
      if (!res.stdout.includes(`result: ${expectation.host} PASS installed`)) {
        errors.push(`${expectation.host}: fixture execution did not report PASS installed`);
      }
      errors.push(...verifyInstallerHostExecutionLog(expectation.host, lines.filter((l) => !PACKAGE_RUNNERS.includes(l.split("\t")[0])), tokens));
      expectArtifacts(root, expectation.host, errors);
      if (hostErrorsEmpty(errors, expectation.host)) checks.push(`${expectation.host}:install.sh fixture execution`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { ok: errors.length === 0, checks, errors };
}

/**
 * Real install per host against the host CLIs on `pathEnv`, each in its own
 * temporary HOME and XDG roots.
 */
export function verifyInstallerLiveIsolatedExecutions(options: VerifyOptions = {}): InstallerVerification {
  const root = options.root ?? PLUGIN_ROOT;
  const installScript = options.installScript ?? path.join(root, "install.sh");
  const pathEnv = options.pathEnv ?? process.env["PATH"] ?? "/usr/bin:/bin";
  const missing = missingInstaller(installScript);
  if (missing) return missing;
  const checks: string[] = [];
  const errors: string[] = [];

  let renderedDist: string | undefined;
    for (const expectation of INSTALLER_HOST_EXPECTATIONS) {
    const binary = hostBinaryFor(expectation.host);
    if (binary && !executableOnPath(binary, pathEnv)) {
      errors.push(`${expectation.host}: real host binary not found on PATH: ${binary}`);
      continue;
    }

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `guild-installer-live-${expectation.host}-`));
    try {
      const env = isolatedEnv(tmp, pathEnv);
      const tokens = { root: physicalRoot(root), home: env["HOME"]! };
      // --yes: an in-place shared-config edit (Rovo Dev) asks even for one host.
      // The first host renders every package; later hosts install from that render
      // (`--dist`), so the run renders once instead of once per host.
      const res = spawnSync("bash", [installScript, "--yes", "--host", expectation.host, ...(renderedDist ? ["--dist", renderedDist] : [])], {
        cwd: root,
        encoding: "utf8",
        input: "",
        env,
        timeout: 120_000,
        maxBuffer: 30 * 1024 * 1024,
      });

      if (res.error) {
        errors.push(`${expectation.host}: live isolated installer failed to execute: ${res.error.message}`);
        continue;
      }
      if (res.status !== 0) {
        errors.push(`${expectation.host}: live isolated install.sh exited ${res.status}: ${res.stderr || res.stdout}`);
        continue;
      }
      if (res.stdout.includes("would run:")) {
        errors.push(`${expectation.host}: live isolated execution unexpectedly used dry-run output`);
      }
      if (!/^\[guild\] render: /m.test(res.stdout)) {
        errors.push(`${expectation.host}: live isolated execution did not render the host packages`);
      }
      if (!renderedDist) {
        // Only the first host renders; it must render for real, into the folder later hosts reuse.
        const fresh = res.stdout.match(/^\[guild\] render: (?!using packages).* -> (\S+)$/m);
        if (fresh) renderedDist = fresh[1];
        else errors.push(`${expectation.host}: live isolated execution did not render the host packages itself`);
      } else if (!res.stdout.includes(`render: using packages already rendered at ${renderedDist}`)) {
        errors.push(`${expectation.host}: live isolated execution did not reuse the first render`);
      }
      for (const call of INSTALLER_EXECUTION_CALLS[expectation.host]) {
        const rendered = fill(call, tokens).replace("\t", " ");
        if (!res.stdout.includes(`running: ${rendered}`)) {
          errors.push(`${expectation.host}: live isolated output missing host command: ${rendered}`);
        }
      }
      expectArtifacts(root, expectation.host, errors);
      if (hostErrorsEmpty(errors, expectation.host)) checks.push(`${expectation.host}:install.sh live isolated execution`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  return { ok: errors.length === 0, checks, errors };
}

export function parseVerifyInstallerArgs(argv: string[]): VerifyOptions | { error: string } {
  let root = PLUGIN_ROOT;
  let installScript = "";
  let executeFixtures = false;
  let executeLiveIsolated = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--root" && argv[i + 1] !== undefined) root = path.resolve(argv[++i]);
    else if (arg.startsWith("--root=")) root = path.resolve(arg.slice("--root=".length));
    else if (arg === "--install-script" && argv[i + 1] !== undefined) installScript = path.resolve(argv[++i]);
    else if (arg.startsWith("--install-script=")) {
      installScript = path.resolve(arg.slice("--install-script=".length));
    } else if (arg === "--execute-fixtures") {
      executeFixtures = true;
    } else if (arg === "--execute-live-isolated") {
      executeLiveIsolated = true;
    } else {
      return { error: `unknown argument: ${arg}` };
    }
  }
  if (executeFixtures && executeLiveIsolated) {
    return { error: "--execute-fixtures and --execute-live-isolated are mutually exclusive" };
  }
  return { root, executeFixtures, executeLiveIsolated, ...(installScript ? { installScript } : {}) };
}

export function runVerifyInstallerCli(argv: string[] = process.argv.slice(2)): number {
  const parsed = parseVerifyInstallerArgs(argv);
  if ("error" in parsed) {
    process.stderr.write(
      `${parsed.error}\nusage: verify-installer.ts [--root <pluginRoot>] [--install-script <path>] [--execute-fixtures|--execute-live-isolated]\n`
    );
    return 1;
  }
  const result = parsed.executeFixtures
    ? verifyInstallerFixtureExecutions(parsed)
    : parsed.executeLiveIsolated
      ? verifyInstallerLiveIsolatedExecutions(parsed)
      : verifyInstallerDryRuns(parsed);
  if (!result.ok) {
    process.stderr.write("verify-installer: FAIL\n  " + result.errors.join("\n  ") + "\n");
    return 2;
  }
  const label = parsed.executeFixtures
    ? "fixture execution"
    : parsed.executeLiveIsolated
      ? "live isolated execution"
      : "dry-run";
  process.stdout.write(
    `verify-installer: PASS (${result.checks.length} ${label} checks).\n`
  );
  return 0;
}

if (require.main === module) {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  process.exit(runVerifyInstallerCli());
}
