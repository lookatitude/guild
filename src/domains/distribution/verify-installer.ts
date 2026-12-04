/**
 * src/domains/distribution/verify-installer.ts
 *
 * Verifies the non-mutating installer contract exposed by install.sh. This rail
 * proves every supported host has a concrete dry-run install path without
 * installing into any external host.
 */

import { spawnSync } from "node:child_process";
import { deepFreeze } from "../kernel";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { PLUGIN_ROOT } from "./build-inventory";

export type InstallerHost =
  // keep/CLI+file (ADR §1.1)
  | "claude-code-cli"
  | "codex-cli"
  | "agents-file"
  | "pi-cli"
  | "antigravity-cli"
  // new-CLI (installability: target — no native plugin manager; ADR §4)
  | "cursor"
  | "github-copilot"
  | "opencode"
  | "rovo-dev"
  // documented: own adapter, no hooks registered yet; the universal AGENTS.md package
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

// The build-once render step every dry-run schedules exactly once (ADR §8 step 3).
// Run from the plugin root, RENDERED_DIST resolves to the repo-relative `dist`, so
// every host path below is `dist/...` (never `./dist/...`; L4 dropped the `./`).
const BUILD_ONCE_SNIPPET =
  "would run: npx tsx scripts/build-host-packages.ts --root . --out dist --generated-at <generated-at>";

/** Hosts on their own adapter at the documented level: install.sh hands them the universal AGENTS.md package. */
export const DOCUMENTED_HOSTS = Object.freeze([
  "kiro",
  "qoder",
  "trae",
  "gemini-cli",
  "devin-desktop",
  "factory-droid",
  "qwen-code",
  "cline",
  "amp",
  "goose",
  "aider",
] as const satisfies readonly InstallerHost[]);

/** Where a documented host reads its instructions, when it is not AGENTS.md. */
const DOCUMENTED_INSTRUCTIONS: Readonly<Partial<Record<InstallerHost, string>>> = Object.freeze({
  "gemini-cli": "GEMINI.md",
  "qwen-code": "QWEN.md",
  "cline": ".clinerules/",
  "aider": "CONVENTIONS.md (aider --read)",
});

export const INSTALLER_HOST_EXPECTATIONS: readonly InstallerHostExpectation[] = deepFreeze([
  // ── keep/CLI+file ───────────────────────────────────────────────────────────
  {
    host: "claude-code-cli",
    snippets: [
      BUILD_ONCE_SNIPPET,
      "would run: claude plugin validate dist/claude-code",
      "would run: claude plugin marketplace add dist/claude-code",
      "would run: claude plugin marketplace update guild",
      "would run: claude plugin install guild@guild",
      "Guild Stack installed into Claude Code.",
    ],
  },
  {
    host: "codex-cli",
    snippets: [
      BUILD_ONCE_SNIPPET,
      "would run: codex plugin marketplace remove guild || true",
      "would run: codex plugin marketplace add ",
      "/dist/codex-marketplace",
      "would run: codex plugin add guild@guild",
      "Package bootstrap: AGENTS.md plus .agents/skills/guild.",
      "Codex App local plugin link:",
      "codex://plugins/guild?marketplacePath=",
      "/dist/codex-marketplace/.agents/plugins/marketplace.json",
      "After installing/enabling Guild in Codex App, try /guild:status.",
      "If the app slash parser rejects /guild before hooks run",
    ],
  },
  {
    host: "pi-cli",
    snippets: [
      BUILD_ONCE_SNIPPET,
      "would run: pi install dist/pi",
      "pi-manifest.json",
      "guild-run --host pi",
    ],
  },
  {
    host: "antigravity-cli",
    snippets: [
      BUILD_ONCE_SNIPPET,
      "would run: agy plugin validate dist/antigravity",
      "would run: agy plugin install dist/antigravity",
      "plugin.json",
      "antigravity-manifest.json",
      "guild-run --host antigravity",
    ],
  },
  {
    host: "agents-file",
    snippets: [
      BUILD_ONCE_SNIPPET,
      "Universal AGENTS.md package rendered at:",
      "dist/agents/AGENTS.md",
      "dist/agents/.agents/skills/guild",
    ],
  },
  // ── new-CLI (installability: target — package tree is the deliverable; ADR §4) ─
  {
    host: "cursor",
    snippets: [
      BUILD_ONCE_SNIPPET,
      "cursor (new-CLI)",
      "would prepare package tree: dist/cursor",
      "would wire launcher: dist/cursor/bin/guild-run --host cursor",
      "Guild Stack package prepared for cursor.",
      "cursor-manifest.json (installability: target).",
      "dist/cursor/bin/guild-run --host cursor --prompt",
    ],
  },
  {
    host: "github-copilot",
    snippets: [
      BUILD_ONCE_SNIPPET,
      "GitHub Copilot CLI — dry-run",
      "would copy: dist/github-copilot -> ",
      "/.guild/packages/stable/github-copilot",
      "plugin marketplace remove guild || true",
      "plugin install guild@guild",
      "Guild Stack installed into GitHub Copilot CLI (plugin guild@guild",
    ],
  },
  {
    host: "opencode",
    snippets: [
      BUILD_ONCE_SNIPPET,
      "opencode (new-CLI)",
      "would prepare package tree: dist/opencode",
      "would wire launcher: dist/opencode/bin/guild-run --host opencode",
      "Guild Stack package prepared for opencode.",
      "opencode-manifest.json (installability: target).",
      "dist/opencode/bin/guild-run --host opencode --prompt",
    ],
  },
  {
    host: "rovo-dev",
    snippets: [
      BUILD_ONCE_SNIPPET,
      "rovo-dev (new-CLI)",
      "would prepare package tree: dist/rovo-dev",
      "would wire launcher: dist/rovo-dev/bin/guild-run --host rovo-dev",
      "Guild Stack package prepared for rovo-dev.",
      "rovo-dev-manifest.json (installability: target).",
      "dist/rovo-dev/bin/guild-run --host rovo-dev --prompt",
    ],
  },
  // ── documented: own adapter, universal AGENTS.md package (dist/agents) ──────
  ...DOCUMENTED_HOSTS.map((host) => ({
    host,
    snippets: [
      BUILD_ONCE_SNIPPET,
      `${host} (own adapter, documented level)`,
      `Guild Stack package for ${host} is the universal AGENTS.md package; Guild registers no hooks with ${host} yet:`,
      "dist/agents/AGENTS.md",
      "dist/agents/.agents/skills/guild",
      `Copy it into your ${host} project root. ${host} reads its instructions from ${DOCUMENTED_INSTRUCTIONS[host] ?? "AGENTS.md"}.`,
    ],
  })),
]);

const REAL_TIMESTAMP = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/;

// Host-binary calls the install path actually invokes (fake-bin log lines,
// "<binary>\t<args>"). Run from root, RENDERED_DIST is `dist` so paths carry no
// `./`. new-CLI (installability: target) and documented (AGENTS.md package) hosts
// invoke NO host binary — the rendered package tree is the whole deliverable — so
// their expected call log is empty.
const INSTALLER_EXECUTION_CALLS: Record<InstallerHost, string[]> = {
  "claude-code-cli": [
    "claude\tplugin validate dist/claude-code",
    "claude\tplugin marketplace add dist/claude-code",
    "claude\tplugin marketplace update guild",
    "claude\tplugin install guild@guild",
  ],
  "codex-cli": [
    "codex\tplugin marketplace remove guild",
    "codex\tplugin marketplace add <abs-dist-codex-marketplace>",
    "codex\tplugin add guild@guild",
  ],
  "agents-file": [],
  "pi-cli": ["pi\tinstall dist/pi"],
  "antigravity-cli": [
    "agy\tplugin validate dist/antigravity",
    "agy\tplugin install dist/antigravity",
  ],
  cursor: [],
  "github-copilot": [
    "copilot\tplugin marketplace remove guild",
    "copilot\tplugin marketplace add <abs-guild-packages-copilot>",
    "copilot\tplugin install guild@guild",
  ],
  opencode: [],
  "rovo-dev": [],
  ...(Object.fromEntries(DOCUMENTED_HOSTS.map((h) => [h, [] as string[]])) as Record<(typeof DOCUMENTED_HOSTS)[number], string[]>),
};

// A repo-relative artifact each host's render must have produced. new-CLI hosts
// materialize dist/<id>/<id>-manifest.json + dist/<id>/bin/guild-run; documented
// hosts take the universal dist/agents package.
const INSTALLER_EXECUTION_FILES: Record<InstallerHost, string[]> = {
  "claude-code-cli": ["dist/claude-code/.claude-plugin/plugin.json"],
  "codex-cli": ["dist/codex-marketplace/.agents/plugins/marketplace.json"],
  "agents-file": ["dist/agents/AGENTS.md", "dist/agents/.agents/skills/guild/meta/using-guild/SKILL.src.md"],
  "pi-cli": ["dist/pi/pi-manifest.json"],
  "antigravity-cli": ["dist/antigravity/antigravity-manifest.json", "dist/antigravity/plugin.json"],
  cursor: ["dist/cursor/cursor-manifest.json", "dist/cursor/bin/guild-run"],
  "github-copilot": ["dist/github-copilot/plugin.json", "dist/github-copilot/hooks/copilot-hooks.json", "dist/github-copilot/bin/guild-run"],
  opencode: ["dist/opencode/opencode-manifest.json", "dist/opencode/bin/guild-run"],
  "rovo-dev": ["dist/rovo-dev/rovo-dev-manifest.json", "dist/rovo-dev/bin/guild-run"],
  ...(Object.fromEntries(DOCUMENTED_HOSTS.map((h) => [h, ["dist/agents/AGENTS.md"]])) as Record<(typeof DOCUMENTED_HOSTS)[number], string[]>),
};

/** Every binary install.sh probes on PATH: the fixture rail puts a fake of each on PATH. */
export const INSTALLER_FAKE_HOST_BINARIES = Object.freeze([
  "claude", "codex", "pi", "agy", "cursor-agent", "copilot", "gh", "opencode", "acli",
  "gemini", "droid", "qwen", "amp", "goose", "aider",
] as const);

export function verifyInstallerDryRunOutput(host: InstallerHost, stdout: string): string[] {
  const expectation = INSTALLER_HOST_EXPECTATIONS.find((entry) => entry.host === host);
  if (!expectation) return [`unsupported installer host expectation: ${host}`];

  const errors: string[] = [];
  for (const snippet of expectation.snippets) {
    if (!stdout.includes(snippet)) {
      errors.push(`${host}: missing dry-run output snippet: ${snippet}`);
    }
  }
  if (REAL_TIMESTAMP.test(stdout)) {
    errors.push(`${host}: dry-run emitted a real timestamp instead of <generated-at>`);
  }
  return errors;
}

export function verifyInstallerHostExecutionLog(host: InstallerHost, lines: string[]): string[] {
  const expected = INSTALLER_EXECUTION_CALLS[host];
  const errors: string[] = [];
  for (const call of expected) {
    if (!lines.some((line) => installerCallMatches(call, line))) errors.push(`${host}: missing executed host call: ${call}`);
  }
  for (const line of lines) {
    if (!expected.some((call) => installerCallMatches(call, line))) errors.push(`${host}: unexpected executed host call: ${line}`);
  }
  return errors;
}

function installerCallMatches(expected: string, actual: string): boolean {
  if (expected === "codex\tplugin marketplace add <abs-dist-codex-marketplace>") {
    return actual.startsWith("codex\tplugin marketplace add ") && actual.endsWith("/dist/codex-marketplace");
  }
  if (expected === "copilot\tplugin marketplace add <abs-guild-packages-copilot>") {
    return actual.startsWith("copilot\tplugin marketplace add /") && actual.endsWith("/.guild/packages/stable/github-copilot");
  }
  return actual === expected;
}

function writeFakeHostBinary(binDir: string, name: string): void {
  const abs = path.join(binDir, name);
  fs.writeFileSync(
    abs,
    [
      "#!/usr/bin/env bash",
      'printf "%s\\t" "$(basename "$0")" >> "$GUILD_INSTALL_FAKE_HOST_LOG"',
      'printf "%s" "$*" >> "$GUILD_INSTALL_FAKE_HOST_LOG"',
      'printf "\\n" >> "$GUILD_INSTALL_FAKE_HOST_LOG"',
      "exit 0",
      "",
    ].join("\n")
  );
  fs.chmodSync(abs, 0o755);
}

/**
 * Offline `npx` shim for the FIXTURE rail only (issue #259). The plugin root
 * ships no tsx, so a bare `npx tsx` re-resolves tsx against the npm registry on
 * every install.sh run. The shim runs the tsx named by $GUILD_NPX_SHIM_TSX
 * (read from the environment, never interpolated into the script) for
 * `npx tsx ...` and defers anything else to the real npx (shim dir must be
 * first on PATH). The live rail deliberately keeps the real npx.
 */
export function writeNpxShim(binDir: string): void {
  const abs = path.join(binDir, "npx");
  fs.writeFileSync(
    abs,
    [
      "#!/usr/bin/env bash",
      'if [ "$1" = "tsx" ] && [ -n "$GUILD_NPX_SHIM_TSX" ] && [ -x "$GUILD_NPX_SHIM_TSX" ]; then shift; exec "$GUILD_NPX_SHIM_TSX" "$@"; fi',
      'PATH="${PATH#*:}" exec npx "$@"',
      "",
    ].join("\n")
  );
  fs.chmodSync(abs, 0o755);
}

function readLogLines(logFile: string): string[] {
  if (!fs.existsSync(logFile)) return [];
  return fs.readFileSync(logFile, "utf8").split(/\r?\n/).filter(Boolean);
}

function hostBinaryFor(host: InstallerHost): string | null {
  switch (host) {
    case "claude-code-cli":
      return "claude";
    case "codex-cli":
      return "codex";
    case "pi-cli":
      return "pi";
    case "antigravity-cli":
      return "agy";
    case "github-copilot":
      return "copilot";
    // agents-file renders a file package; new-CLI hosts render a package tree and
    // call no binary; documented hosts bind the universal AGENTS.md package — none
    // of these require a host binary on PATH to complete the install path.
    case "agents-file":
    case "cursor":
    case "opencode":
    case "rovo-dev":
      return null;
    default:
      if ((DOCUMENTED_HOSTS as readonly string[]).includes(host)) return null;
      throw new Error(`no installer binary rule for ${String(host)}`);
  }
}

function executableOnPath(binary: string, pathEnv: string): boolean {
  const res = spawnSync("bash", ["-lc", `command -v ${binary}`], {
    encoding: "utf8",
    env: { ...process.env, PATH: pathEnv },
  });
  return res.status === 0 && res.stdout.trim().length > 0;
}

/**
 * The spawn env for install.sh: the parent env minus PWD. An inherited logical
 * PWD makes bash's `pwd` disagree with the script's physical dir (a symlinked
 * /tmp, a test runner that chdir'd) and flips install.sh's "installing from this
 * checkout" branch. Deleted, not set to undefined: Bun would stringify that.
 */
function spawnEnvWithoutPwd(overrides: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...overrides };
  delete env["PWD"];
  return env;
}

export function verifyInstallerDryRuns(options: VerifyOptions = {}): InstallerVerification {
  const root = options.root ?? PLUGIN_ROOT;
  const installScript = options.installScript ?? path.join(root, "install.sh");
  const checks: string[] = [];
  const errors: string[] = [];

  if (!fs.existsSync(installScript) || !fs.statSync(installScript).isFile()) {
    return {
      ok: false,
      checks,
      errors: [`missing installer script: ${installScript}`],
    };
  }

  for (const expectation of INSTALLER_HOST_EXPECTATIONS) {
    const res = spawnSync("bash", [installScript, "--dry-run", "--host", expectation.host], {
      cwd: root,
      encoding: "utf8",
      env: spawnEnvWithoutPwd({
        PATH: options.pathEnv ?? "/usr/bin:/bin",
        npm_config_cache: process.env["npm_config_cache"] ?? path.join(os.tmpdir(), "guild-npm-cache"),
      }),
      maxBuffer: 10 * 1024 * 1024,
    });
    if (res.status !== 0) {
      errors.push(`${expectation.host}: install.sh dry-run exited ${res.status}: ${res.stderr || res.stdout}`);
      continue;
    }
    const outputErrors = verifyInstallerDryRunOutput(expectation.host, res.stdout);
    errors.push(...outputErrors);
    if (outputErrors.length === 0) checks.push(`${expectation.host}:install.sh --dry-run`);
  }

  return { ok: errors.length === 0, checks, errors };
}

export function verifyInstallerFixtureExecutions(options: VerifyOptions = {}): InstallerVerification {
  const root = options.root ?? PLUGIN_ROOT;
  const installScript = options.installScript ?? path.join(root, "install.sh");
  const checks: string[] = [];
  const errors: string[] = [];

  if (!fs.existsSync(installScript) || !fs.statSync(installScript).isFile()) {
    return {
      ok: false,
      checks,
      errors: [`missing installer script: ${installScript}`],
    };
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guild-installer-exec-"));
  try {
    const fakeBin = path.join(tmp, "bin");
    const fakeHome = path.join(tmp, "home");
    const fakeConfig = path.join(tmp, "config");
    fs.mkdirSync(fakeBin, { recursive: true });
    fs.mkdirSync(fakeHome, { recursive: true });
    fs.mkdirSync(fakeConfig, { recursive: true });
    // CLI-host binaries the install/detect paths may invoke. The keep hosts drive
    // their native plugin managers (claude/codex/pi/agy); the new-CLI detection
    // binaries (cursor-agent/gh/opencode/acli) round out the isolated fixture set
    // even though the new-CLI install path renders a package tree and calls none.
    for (const binary of INSTALLER_FAKE_HOST_BINARIES) {
      writeFakeHostBinary(fakeBin, binary);
    }
    writeNpxShim(fakeBin);

    for (const expectation of INSTALLER_HOST_EXPECTATIONS) {
      const logFile = path.join(tmp, `${expectation.host}.log`);
      fs.writeFileSync(logFile, "");
      const res = spawnSync("bash", [installScript, "--host", expectation.host], {
        cwd: root,
        encoding: "utf8",
        env: {
          ...process.env,
          HOME: fakeHome,
          XDG_CONFIG_HOME: fakeConfig,
          GUILD_INSTALL_FAKE_HOST_LOG: logFile,
          GUILD_NPX_SHIM_TSX: path.join(root, "scripts", "node_modules", ".bin", "tsx"),
          PATH: `${fakeBin}${path.delimiter}${options.pathEnv ?? process.env.PATH ?? "/usr/bin:/bin"}`,
          npm_config_cache: process.env["npm_config_cache"] ?? path.join(os.tmpdir(), "guild-npm-cache"),
        },
        maxBuffer: 20 * 1024 * 1024,
      });
      if (res.status !== 0) {
        errors.push(`${expectation.host}: install.sh fixture execution exited ${res.status}: ${res.stderr || res.stdout}`);
        continue;
      }
      if (res.stdout.includes("would run:")) {
        errors.push(`${expectation.host}: fixture execution unexpectedly used dry-run output`);
      }
      if (!res.stdout.includes("running: npx tsx")) {
        errors.push(`${expectation.host}: fixture execution did not run host package generation`);
      }

      const lines = readLogLines(logFile);
      errors.push(...verifyInstallerHostExecutionLog(expectation.host, lines));
      for (const rel of INSTALLER_EXECUTION_FILES[expectation.host]) {
        const abs = path.join(root, rel);
        if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
          errors.push(`${expectation.host}: expected generated install artifact missing: ${rel}`);
        }
      }

      const hostErrors = errors.filter((error) => error.startsWith(`${expectation.host}:`));
      if (hostErrors.length === 0) checks.push(`${expectation.host}:install.sh fixture execution`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  return { ok: errors.length === 0, checks, errors };
}

export function verifyInstallerLiveIsolatedExecutions(options: VerifyOptions = {}): InstallerVerification {
  const root = options.root ?? PLUGIN_ROOT;
  const installScript = options.installScript ?? path.join(root, "install.sh");
  const pathEnv = options.pathEnv ?? process.env.PATH ?? "/usr/bin:/bin";
  const checks: string[] = [];
  const errors: string[] = [];

  if (!fs.existsSync(installScript) || !fs.statSync(installScript).isFile()) {
    return {
      ok: false,
      checks,
      errors: [`missing installer script: ${installScript}`],
    };
  }

  // The documented hosts share one install path (the AGENTS.md package): they run
  // as one multi-host install, so the rail renders once for them, not once each.
  const documented = INSTALLER_HOST_EXPECTATIONS.filter((e) => (DOCUMENTED_HOSTS as readonly string[]).includes(e.host));
  const groups = [...INSTALLER_HOST_EXPECTATIONS.filter((e) => !documented.includes(e)).map((e) => [e]), documented];

  for (const group of groups) {
    const missingBinary = group.filter((expectation) => {
      const binary = hostBinaryFor(expectation.host);
      if (binary && !executableOnPath(binary, pathEnv)) {
        errors.push(`${expectation.host}: real host binary not found on PATH: ${binary}`);
        return true;
      }
      return false;
    });
    if (missingBinary.length > 0) continue;
    const label = group.length === 1 ? group[0]!.host : "documented";
    const hostArgs = group.length === 1 ? ["--host", group[0]!.host] : ["--yes", "--hosts", group.map((e) => e.host).join(",")];

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `guild-installer-live-${label}-`));
    try {
      const home = path.join(tmp, "home");
      const config = path.join(tmp, "config");
      const cache = path.join(tmp, "cache");
      const data = path.join(tmp, "data");
      const state = path.join(tmp, "state");
      for (const dir of [home, config, cache, data, state]) fs.mkdirSync(dir, { recursive: true });

      const res = spawnSync("bash", [installScript, ...hostArgs], {
        cwd: root,
        encoding: "utf8",
        env: {
          ...process.env,
          // The fixture rail's npx shim reads this; the live rail must use the real npx.
          GUILD_NPX_SHIM_TSX: undefined,
          HOME: home,
          XDG_CONFIG_HOME: config,
          XDG_CACHE_HOME: cache,
          XDG_DATA_HOME: data,
          XDG_STATE_HOME: state,
          PATH: pathEnv,
          npm_config_cache: process.env["npm_config_cache"] ?? path.join(os.tmpdir(), "guild-npm-cache"),
        },
        timeout: 120_000,
        maxBuffer: 30 * 1024 * 1024,
      });

      for (const expectation of group) {
        if (res.error) {
          errors.push(`${expectation.host}: live isolated installer failed to execute: ${res.error.message}`);
          continue;
        }
        if (res.status !== 0) {
          errors.push(
            `${expectation.host}: live isolated install.sh exited ${res.status}: ${res.stderr || res.stdout}`
          );
          continue;
        }
        if (res.stdout.includes("would run:")) {
          errors.push(`${expectation.host}: live isolated execution unexpectedly used dry-run output`);
        }
        if (!res.stdout.includes("running: npx tsx")) {
          errors.push(`${expectation.host}: live isolated execution did not run host package generation`);
        }
        if (group.length > 1 && !res.stdout.includes(`Guild Stack package for ${expectation.host} is the universal AGENTS.md package`)) {
          errors.push(`${expectation.host}: live isolated multi-host install did not dispatch this host`);
        }
        for (const call of INSTALLER_EXECUTION_CALLS[expectation.host]) {
          if (call === "copilot\tplugin marketplace add <abs-guild-packages-copilot>") {
            if (!res.stdout.includes("running: copilot plugin marketplace add ") || !res.stdout.includes("/.guild/packages/stable/github-copilot")) {
              errors.push(`${expectation.host}: live isolated output missing host command: copilot plugin marketplace add <abs-guild-packages-copilot>`);
            }
            continue;
          }
          if (call === "codex\tplugin marketplace add <abs-dist-codex-marketplace>") {
            if (
              !res.stdout.includes("running: codex plugin marketplace add ") ||
              !res.stdout.includes("/dist/codex-marketplace")
            ) {
              errors.push(`${expectation.host}: live isolated output missing host command: codex plugin marketplace add <abs-dist-codex-marketplace>`);
            }
            continue;
          }
          const rendered = call.replace("\t", " ");
          if (!res.stdout.includes(`running: ${rendered}`) && !res.stdout.includes(`running: ${call.split("\t")[0]}`)) {
            errors.push(`${expectation.host}: live isolated output missing host command: ${rendered}`);
          }
        }
        for (const rel of INSTALLER_EXECUTION_FILES[expectation.host]) {
          const abs = path.join(root, rel);
          if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
            errors.push(`${expectation.host}: expected generated install artifact missing: ${rel}`);
          }
        }

        const hostErrors = errors.filter((error) => error.startsWith(`${expectation.host}:`));
        if (hostErrors.length === 0) checks.push(`${expectation.host}:install.sh live isolated execution`);
      }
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
