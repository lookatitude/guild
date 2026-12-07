#!/usr/bin/env -S npx tsx
/**
 * hooks/session-banner.ts
 *
 * Event:   SessionStart
 * Purpose: The port of hooks/bootstrap.sh, which now only runs this file. In
 *          order: check the plugin install, write the host-capability manifest,
 *          check the storage layout, then print the status block, the self-build
 *          banner and the docs-hygiene panel.
 *
 * Stdout:  The banner text (plain text; the host adds it to the session).
 * Stderr:  Warnings, and the reason when this hook fails closed.
 * Exit:    0, or 1 when the capability manifest or the layout check fails and
 *          GUILD_BOOTSTRAP_ALLOW_DEGRADED is not "1".
 *
 * TRAP: nothing here starts a child process on a current layout. The capability
 * writer and the layout check are function calls; only a layout that needs
 * upgrading runs the upgrade command as a process, because that command loads
 * its cold half from a file beside itself.
 */

import { defineHook, hookExit } from "../src/runtime/hooks/hook-io.js";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { detectSelfBuild } from "../src/domains/state/index.js";
import { ensureStorageLayout } from "../src/domains/state/index.js";
import { writeHostCapability } from "../scripts/write-host-capability.js";
import { ownPluginRoot } from "../src/domains/kernel";

const statusBlock = (version: string): string => `┌─────────────────────────────────────────────────────────────────┐
│  Guild ${version} — self-evolving specialist teams for AI hosts      │
├─────────────────────────────────────────────────────────────────┤
│  Commands (daily tier — full surface via /guild:status)         │
│                                                                 │
│    /guild:guild [brief]  run from the right phase, auto-detected│
│    /guild:status       where am I, what's next, resume hint     │
│    /guild:wiki <ingest|query|lint>   project knowledge          │
│                                                                 │
│  First run on a new repo → /guild:guild proposes /guild:init    │
│  Guild v2 keeps the ':' namespace and drops the redundant       │
│  'guild' prefix — commands are /guild:<verb>                    │
│  (v1→v2 guide: https://guildstack.dev/docs/migration-v1-to-v2)  │
│                                                                 │
│  Optional MCP servers (pre-bundled; no install needed):         │
│    guild-knowledge    Wiki, graph and memory search             │
│    guild-telemetry    Trace query over .guild/runs/             │
├─────────────────────────────────────────────────────────────────┤
│  Docs & architecture: https://guildstack.dev/docs               │
└─────────────────────────────────────────────────────────────────┘`;

const SELF_BUILD_OK = `┌─────────────────────────────────────────────────────────────────┐
│  ⚠  SELF-BUILD DETECTED  ⚠                                       │
│                                                                 │
│  You are working on the Guild plugin itself. Codex adversarial  │
│  review is IMPLICITLY ALWAYS-ON for every G-spec / G-plan /     │
│  G-lane gate (plugin/AGENTS.md §"Codex adversarial review").    │
│                                                                 │
│  ✓ codex CLI + auth detected (codex login or OPENAI_API_KEY).   │
│    Invoke at every gate via \`guild:codex-review\` or              │
│    \`Agent({subagent_type: "codex:codex-rescue", …})\`.           │
│                                                                 │
│  Skipping a gate is a discipline gap. Each reflection records   │
│  \`codex_review: RAN\` or \`SKIPPED\`; 3 consecutive SKIPPED trips  │
│  a blocking sentinel + non-zero Stop-hook exit (FU-E).          │
└─────────────────────────────────────────────────────────────────┘`;

const SELF_BUILD_CODEX_UNAVAILABLE = `┌─────────────────────────────────────────────────────────────────┐
│  ⚠  SELF-BUILD DETECTED — CODEX UNAVAILABLE  ⚠                   │
│                                                                 │
│  You are working on the Guild plugin itself. Codex adversarial  │
│  review is IMPLICITLY ALWAYS-ON for every G-spec / G-plan /     │
│  G-lane gate — but codex isn't reachable here.                  │
│                                                                 │
│  Missing one or more of:                                        │
│    □ \`codex\` binary on PATH (run \`codex --version\`)             │
│    □ codex login session (<CODEX_HOME>/auth.json) OR non-empty  │
│      OPENAI_API_KEY                                             │
│                                                                 │
│  Required discipline when codex is unavailable: emit            │
│    \`warn: codex-review skipped — codex plugin not installed\`    │
│  AT EACH GATE before proceeding. Every reflection MUST record   │
│  the skip as frontmatter \`codex_review: SKIPPED\` (a real        │
│  review records \`codex_review: RAN\`). After 3 consecutive       │
│  SKIPPED reflections, the Stop hook (maybe-reflect.ts) writes   │
│  a blocking sentinel \`.guild/codex-skip-streak.json\` AND exits  │
│  non-zero with a loud DISCIPLINE banner — the next G-gate must  │
│  refuse until codex runs or the streak is cleared.              │
│                                                                 │
│  Followup ref: FU-E in share-dot-guild closeout                 │
│  (.guild/initiatives/archived/share-dot-guild/release/).        │
└─────────────────────────────────────────────────────────────────┘`;

const NO_SCAN_PANEL = `┌─────────────────────────────────────────────────────────────────┐
│  📋  docs-hygiene status: no scan on record                      │
│                                                                 │
│  Run once to seed the standing display:                         │
│    /guild:wiki lint                                             │
│                                                                 │
│  ADR: knowledge-base-hygiene-and-grading (workspace wiki)       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘`;

const brokenInstall = (pluginJson: string, pluginRoot: string): string => `[Guild] ERROR: plugin.json not found at ${pluginJson}
  The Guild plugin directory may be wrong or incomplete.
  Fix: check ~/.claude/settings.json enabledPlugins path and re-open Claude Code.
  Plugin root resolved to: ${pluginRoot}`;

/** Ends the hook with a failure the session must see, unless the operator opted into a degraded start. */
function refuseStart(message: string): void {
  process.stderr.write(`${message}\n`);
  if (process.env["GUILD_BOOTSTRAP_ALLOW_DEGRADED"] === "1") {
    process.stderr.write("guild: continuing degraded (GUILD_BOOTSTRAP_ALLOW_DEGRADED=1).\n");
    return;
  }
  hookExit(1);
}

/** Is an executable of this name on PATH? A lookup only; nothing is run. */
export function onPath(name: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const exts = process.platform === "win32" ? (env["PATHEXT"] ?? ".EXE;.CMD;.BAT").split(";") : [""];
  for (const dir of (env["PATH"] ?? "").split(path.delimiter)) {
    if (dir.length === 0) continue;
    for (const ext of exts) {
      try {
        fs.accessSync(path.join(dir, name + ext), fs.constants.X_OK);
        return true;
      } catch {
        // not here
      }
    }
  }
  return false;
}

/** Codex is usable when its binary is on PATH and a login file or an API key exists. */
export function codexAvailable(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!onPath("codex", env)) return false;
  if ((env["OPENAI_API_KEY"] ?? "").length > 0) return true;
  const home = env["CODEX_HOME"] ?? path.join(env["HOME"] ?? "", ".codex");
  try {
    return fs.statSync(path.join(home, "auth.json")).size > 0;
  } catch {
    return false;
  }
}

/** One count from the scan summary table: the row whose label matches, third pipe column. */
function scanCount(table: string, label: string): number {
  for (const line of table.split("\n")) {
    if (!line.includes(label)) continue;
    const cols = line.split("|");
    if (cols.length < 3) continue;
    const value = (cols[2] ?? "").replace(/\s/g, "");
    if (/^[0-9]+$/.test(value)) return Number(value);
  }
  return 0;
}

const pad = (n: number, width: number): string => String(n).padStart(width, " ");

/** The standing docs-hygiene panel, or "" when the last scan is fresh and clean. */
export function docsHygienePanel(scanFile: string, now: number): string {
  let table: string;
  let mtimeMs: number;
  try {
    table = fs.readFileSync(scanFile, "utf8");
    mtimeMs = fs.statSync(scanFile).mtimeMs;
  } catch {
    return NO_SCAN_PANEL;
  }
  const drift = scanCount(table, "Drift markers");
  const progress = scanCount(table, "Progress messaging");
  const related = scanCount(table, "Dangling related");
  const sources = scanCount(table, "Dangling source_refs");
  const missing = scanCount(table, "Missing importance");
  const secrets = scanCount(table, "Secrets grep");
  const total = drift + progress + related + sources + missing + secrets;
  const ageDays = Math.floor((Math.floor(now / 1000) - Math.floor(mtimeMs / 1000)) / 86400);
  if (total === 0 && ageDays <= 1) return "";
  return [
    "┌─────────────────────────────────────────────────────────────────┐",
    `│  📋  docs-hygiene status (last scan: ${pad(ageDays, 2)}d ago)                    │`,
    `│  drift:${pad(drift, 3)}  progress-msg:${pad(progress, 3)}  dangling-related:${pad(related, 3)}              │`,
    `│  dangling-source-refs:${pad(sources, 3)}  missing-importance:${pad(missing, 3)}  secrets:${pad(secrets, 3)}  │`,
    "│  Re-scan:   /guild:wiki lint                                    │",
    "└─────────────────────────────────────────────────────────────────┘",
  ].join("\n");
}

/**
 * The plugin manifest: the Codex and Factory packages carry it under
 * .codex-plugin/ or .factory-plugin/, the Antigravity and Goose packages at the
 * root, Gemini and Qwen as <host>-extension.json, the Pi, OpenCode, Cursor,
 * Cline, Amp and Devin packages as `<host>-manifest.json` at the root, every
 * other package under .claude-plugin/.
 */
export function pluginManifestPath(pluginRoot: string): string {
  const manifests = [
    ...[".claude-plugin", ".codex-plugin", ".factory-plugin", ""].map((d) => path.join(pluginRoot, d, "plugin.json")),
    ...["gemini-extension.json", "qwen-extension.json"].map((f) => path.join(pluginRoot, f)),
    ...["pi", "opencode", "cursor", "cline", "amp", "devin"].map((h) => path.join(pluginRoot, `${h}-manifest.json`)),
  ];
  return manifests.find((m) => fs.existsSync(m)) ?? manifests[0]!;
}

export function main(): void {
  const pluginRoot = ownPluginRoot(__dirname);
  const pluginJson = pluginManifestPath(pluginRoot);
  const cwd = process.cwd();

  // Children and later hooks read the plugin root from the environment.
  const fromEnv = process.env["GUILD_PLUGIN_ROOT"] ?? process.env["CLAUDE_PLUGIN_ROOT"] ?? "";
  let envIsDir = false;
  try {
    envIsDir = fromEnv.length > 0 && fs.statSync(fromEnv).isDirectory();
  } catch {
    envIsDir = false;
  }
  if (fromEnv.length > 0 && !envIsDir) {
    process.stderr.write(`[Guild] warn: plugin root env (${fromEnv}) is not a directory; resetting to resolved plugin root.\n`);
    process.env["GUILD_PLUGIN_ROOT"] = pluginRoot;
  } else if (fromEnv.length === 0) {
    process.env["GUILD_PLUGIN_ROOT"] = pluginRoot;
  } else {
    process.env["GUILD_PLUGIN_ROOT"] = fromEnv;
  }
  const guildPluginRoot = process.env["GUILD_PLUGIN_ROOT"] as string;
  process.env["CLAUDE_PLUGIN_ROOT"] = process.env["CLAUDE_PLUGIN_ROOT"] ?? guildPluginRoot;

  if (!fs.existsSync(pluginJson)) {
    process.stdout.write(`${brokenInstall(pluginJson, pluginRoot)}\n`);
    hookExit(0);
  }

  if (
    fs.existsSync(path.join(guildPluginRoot, "scripts", "package.json")) &&
    (!fs.existsSync(path.join(guildPluginRoot, "scripts", "node_modules", "js-yaml")) ||
      !fs.existsSync(path.join(guildPluginRoot, "scripts", "node_modules", "argparse")))
  ) {
    process.stderr.write(`[Guild] warn: scripts runtime deps missing — run: npm install --prefix "${guildPluginRoot}/scripts" --omit=dev\n`);
  }

  let version = "(unknown)";
  try {
    const parsed = JSON.parse(fs.readFileSync(pluginJson, "utf8")) as { version?: unknown };
    if (typeof parsed.version === "string" && parsed.version.length > 0) version = parsed.version;
  } catch {
    version = "(unknown)";
  }

  // Host-capability manifest (idempotent, atomic): the cross-host router reads it before dispatch.
  try {
    // tmux is looked up on PATH rather than run: session start starts no child
    // process, and the team launcher probes tmux for real before it uses it.
    writeHostCapability({ cwd, source: "session-start", probeTmux: () => onPath("tmux") });
  } catch {
    refuseStart("guild: write-host-capability failed. Re-install Guild, or run `bun run compile` in the plugin repo.");
  }

  // KTD29/KTD23: the layout marker read. A current layout is one stat and one
  // small read. A FUTURE layout is refused (never down-migrated) and must stop
  // the session, not be swallowed.
  let layout: ReturnType<typeof ensureStorageLayout> | null = null;
  try {
    // Detect only: a future layout throws here with the reason.
    layout = ensureStorageLayout(cwd, { detectOnly: true });
  } catch (err) {
    refuseStart(`guild: ${err instanceof Error ? err.message : "storage layout check failed"}`);
  }
  if (layout !== null && (layout.state === "stale" || layout.state === "unmarked")) {
    const cli = path.join(pluginRoot, "runtime", "scripts", "ensure-storage-layout.js");
    if (!fs.existsSync(cli)) {
      refuseStart(`guild: missing compile output ${cli}. Re-install Guild, or run \`bun run compile\` in the plugin repo.`);
    } else {
      const r = spawnSync(process.execPath, [cli, `--cwd=${cwd}`], { encoding: "utf8" });
      const report = (r.stderr ?? "").trim();
      // On success the command's stderr is dropped, as the shell did: a blocked
      // upgrade's report is over this hook's output budget.
      if (r.error || r.status !== 0) refuseStart(`guild: ${report.length > 0 ? report : "storage layout check failed"}`);
    }
  }

  const out: string[] = [statusBlock(version)];

  // Self-build: working on the Guild plugin itself, from its root or the umbrella root.
  if (detectSelfBuild(cwd).armed) out.push(codexAvailable() ? SELF_BUILD_OK : SELF_BUILD_CODEX_UNAVAILABLE);

  // The docs-hygiene panel is a self-build aid: it reads the last scan, it never runs one.
  if (detectSelfBuild(cwd).armed) {
    let scanFile = path.join(pluginRoot, "scripts", "docs-hygiene", ".last-scan.md");
    if (process.env["GUILD_HOOK_TEST"] === "1" && process.env["GUILD_HOOK_TEST_NO_SCAN"] === "1") {
      // Hermetic branch control: a test supplies a known-absent path of its own.
      scanFile = process.env["GUILD_HOOK_TEST_SCAN_FILE"] ?? "";
      if (scanFile.length === 0) {
        process.stderr.write("[Guild] hook test error: GUILD_HOOK_TEST_SCAN_FILE is required\n");
        hookExit(2);
      }
    }
    const panel = docsHygienePanel(scanFile, Date.now());
    if (panel.length > 0) out.push(panel);
  }

  process.stdout.write(`${out.join("\n")}\n`);
  hookExit(0);
}

export const hook = defineHook({
  name: "session-banner",
  main,
  fatal: (err: unknown) => {
    process.stderr.write(`[session-banner] FATAL: ${err instanceof Error ? err.message : String(err)}\n`);
    hookExit(0);
  },
});
