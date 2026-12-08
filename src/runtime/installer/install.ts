/**
 * src/runtime/installer/install.ts — per-host plan, install and uninstall.
 *
 * A plan names everything an install will do on one host: the host commands,
 * the folders Guild copies, the shared-config keys it edits, and the hook and
 * MCP registrations the package carries. Executing a plan ends the host in one
 * of three states, which the receipt records: installed, failed and rolled
 * back, or failed and left for retry. A failure never stops the other hosts.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { hostSpec, IN_PLACE_LIMIT, MARKETPLACE_NAME, PACKAGE_DIR_ARG, PLUGIN_SPEC, chooseWriteStrategy, type HostSpec } from "./hosts";
import { configRoot } from "./detect";
import { displayCommand, findOnPath, homeDir, runFile, type Env } from "./platform";
import { packageDir, packageRegistrations, packageVersion } from "./render";
import {
  PACKAGE_RECEIPT_BASENAME,
  RECEIPT_V2,
  writePackageReceipt,
  type HostStatus,
  type ReceiptEntry,
  type ReceiptV2,
  type Scope,
} from "./receipts";
import { inPlaceJsonEdit, sha256, valueHash, type InPlaceHooks } from "./shared-config";
import { durableGuildDir } from "../../domains/state";

export interface Step {
  bin: string;
  args: string[];
  allowFail?: boolean;
  /** Text the command reads on stdin (a host's own yes/no question about the package folder). */
  input?: string;
}

export interface SharedEdit {
  regId: string;
  configRoot: string;
  file: string;
  keyPath: string[];
  value: unknown;
}

/** A file Guild writes whole into a folder the host reads (a hook registration). */
export interface OwnedFile {
  file: string;
  content: string;
}

export interface HostPlan {
  host: string;
  label: string;
  scope: Scope;
  method: string;
  /** The CLI the steps need, when any. */
  needsBinary: string | null;
  steps: Step[];
  packageCopy: { from: string; to: string } | null;
  /** Folder that receives the package-local receipt; codex resolves its cache folder after install. */
  packageDir: string | null;
  sharedEdits: SharedEdit[];
  /** Files Guild writes whole, each refused when a file it did not write is already there. */
  ownedFiles: OwnedFile[];
  registrations: string[];
  files: string[];
  evidence: string;
  inPlace: boolean;
  coveredBy: string | null;
  blocked: string | null;
  notes: string[];
  verify: Step | null;
}

export interface PlanContext {
  /** Where the packages are installed from. */
  dist: string;
  /** Where the rendered files can be read now (a temporary folder in a dry-run). */
  readDist?: string;
  scope: Scope;
  channel: "stable" | "beta";
  cwd: string;
  env: Env;
  selected: string[];
}

/** Where a documented host reads its instructions, when it is not AGENTS.md. */
/** OpenCode loads every .js file in its plugins folder; Guild's requires the shim in the package. */
export function openCodePluginFile(packageDir: string): string {
  return `// Written by the Guild installer. Removed by its uninstall.\nmodule.exports = require(${JSON.stringify(path.join(packageDir, "hooks", "dist", "opencode-plugin.js"))});\n`;
}

/** A host plugin file Guild owns: it loads the package's compiled shim by absolute path. */
export function shimPluginFile(packageDir: string, shim: string): string {
  return `// Written by the Guild installer. Removed by its uninstall.\nmodule.exports = require(${JSON.stringify(path.join(packageDir, "hooks", "dist", shim))});\n`;
}

/** Devin event -> the Guild event its command runs (src/adapters/devin/map.json). */
export const DEVIN_HOOK_EVENTS: readonly string[] = Object.freeze(["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop", "SessionEnd"]);

/** The hooks object Guild registers with Devin: every event runs the hook entry with `--host devin`. */
export function devinHooks(packageDir: string): Record<string, unknown> {
  const entry = path.join(packageDir, "hooks", "dist", "guild-hook-entry.js");
  const hooks: Record<string, unknown> = {};
  for (const event of DEVIN_HOOK_EVENTS) {
    const command = { type: "command", command: `node ${JSON.stringify(entry)} ${event} --host devin` };
    hooks[event] = [event === "PreToolUse" || event === "PostToolUse" ? { matcher: "", hooks: [command] } : { hooks: [command] }];
  }
  return hooks;
}

/** Cursor hook event -> the Guild event its command runs (src/adapters/cursor/map.json). */
export const CURSOR_HOOK_EVENTS: Readonly<Record<string, string>> = Object.freeze({
  sessionStart: "SessionStart",
  beforeSubmitPrompt: "UserPromptSubmit",
  preToolUse: "PreToolUse",
  postToolUse: "PostToolUse",
  preCompact: "PreCompact",
  stop: "Stop",
  sessionEnd: "SessionEnd",
});

/** The hooks.json Guild writes for Cursor: every event runs the hook entry with `--host cursor`. */
export function cursorHooksFile(packageDir: string): string {
  const entry = path.join(packageDir, "hooks", "dist", "guild-hook-entry.js");
  const hooks: Record<string, Array<{ command: string; failClosed?: boolean }>> = {};
  for (const [cursorEvent, event] of Object.entries(CURSOR_HOOK_EVENTS)) {
    const command = `node ${JSON.stringify(entry)} ${event} --host cursor`;
    hooks[cursorEvent] = [event === "PreToolUse" ? { command, failClosed: true } : { command }];
  }
  return `${JSON.stringify({ version: 1, hooks }, null, 2)}\n`;
}

/** True when every command in a Cursor hooks.json is one Guild wrote. */
export function isGuildCursorHooks(text: string): boolean {
  try {
    const j = JSON.parse(text) as { hooks?: Record<string, unknown> };
    const groups = Object.values(j.hooks ?? {});
    if (groups.length === 0) return false;
    return groups.every((g) => Array.isArray(g) && g.every((h) => typeof (h as { command?: unknown }).command === "string" && /guild-hook-entry\.js" \w+ --host cursor$/.test((h as { command: string }).command)));
  } catch {
    return false;
  }
}

export function packagesDir(env: Env): string {
  return env["GUILD_PACKAGES_DIR"] || path.join(durableGuildDir(homeDir(env)), "packages");
}

function evidenceText(spec: HostSpec): string {
  return Object.entries(spec.evidence)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
}

/** The shared-config edits a host makes at a scope (case 3 only: case 1 and 2 hosts edit no shared file). */
export function sharedEditsFor(spec: HostSpec, scope: Scope, cwd: string, env: Env, mcpBinary: string): SharedEdit[] {
  const edits: SharedEdit[] = [];
  for (const reg of spec.registrations) {
    if (reg.scope !== scope || chooseWriteStrategy(reg) !== "in-place" || !reg.sharedFile) continue;
    const root = scope === "project" ? cwd : homeDir(env);
    const server = reg.id.replace(/^mcp:/, "");
    edits.push({
      regId: reg.id,
      configRoot: root,
      file: path.join(root, ...reg.sharedFile.rel.split("/")),
      keyPath: reg.sharedFile.keyPath,
      value: { command: "node", args: [mcpBinary, server === "guild-telemetry" ? "trace" : "wiki"], ...reg.entryFields },
    });
  }
  return edits;
}

export function planHost(host: string, ctx: PlanContext): HostPlan {
  const spec = hostSpec(host);
  const pkg = packageDir(ctx.dist, host);
  const base: HostPlan = {
    host,
    label: spec.label,
    scope: ctx.scope,
    method: "",
    needsBinary: null,
    steps: [],
    packageCopy: null,
    packageDir: null,
    sharedEdits: [],
    ownedFiles: [],
    registrations: packageRegistrations(ctx.readDist ?? ctx.dist, host, ctx.scope),
    files: [],
    evidence: evidenceText(spec),
    inPlace: false,
    coveredBy: null,
    blocked: null,
    notes: [],
    verify: spec.verifyArgs ? { bin: spec.detect.binaries[0] ?? "claude", args: spec.verifyArgs } : null,
  };
  const projectFlag = ctx.scope === "project" ? ["--scope", "project"] : [];
  switch (host) {
    case "claude-code-desktop":
      if (ctx.selected.includes("claude-code-cli")) {
        return { ...base, method: "covered by the claude-code-cli install (shared user plugin registry)", coveredBy: "claude-code-cli", verify: null };
      }
    // falls through: the Code tab installs through the same Claude Code commands.
    case "claude-code-cli":
      return {
        ...base,
        method: "claude plugin install (host plugin command)",
        needsBinary: "claude",
        steps: [
          { bin: "claude", args: ["plugin", "validate", pkg] },
          { bin: "claude", args: ["plugin", "marketplace", "add", pkg] },
          { bin: "claude", args: ["plugin", "marketplace", "update", MARKETPLACE_NAME] },
          { bin: "claude", args: ["plugin", "install", PLUGIN_SPEC, ...projectFlag] },
        ],
        files: ["(claude writes its own plugin registry)"],
        verify: { bin: "claude", args: ["plugin", "list"] },
        notes: [
          "Guild Stack installed into Claude Code.",
          "Package wrapper: CLAUDE.md imports AGENTS.md via @AGENTS.md.",
          "RESTART Claude Code now — plugins load at session start. Then run:",
          '    /guild:guild "your task"',
        ],
      };
    case "codex-cli": {
      const manifest = path.join(pkg, ".agents", "plugins", "marketplace.json");
      return {
        ...base,
        method: "codex plugin add (host plugin command)",
        needsBinary: "codex",
        steps: [
          { bin: "codex", args: ["plugin", "marketplace", "remove", MARKETPLACE_NAME], allowFail: true },
          { bin: "codex", args: ["plugin", "marketplace", "add", pkg] },
          { bin: "codex", args: ["plugin", "add", PLUGIN_SPEC] },
        ],
        packageDir: path.join(pkg, "plugins", "guild"),
        files: ["(codex writes its own config and plugin cache)", `<codex plugin cache>/${PACKAGE_RECEIPT_BASENAME}`],
        notes: [
          "Guild Stack installed into Codex CLI.",
          "Package bootstrap: AGENTS.md plus .agents/skills/guild.",
          "Codex App local plugin link:",
          `    codex://plugins/guild?marketplacePath=${manifest}`,
          "After installing/enabling Guild in Codex App, try /guild:status.",
          "If the app slash parser rejects /guild before hooks run, invoke the Guild Stack plugin or bundled guild skill explicitly.",
          "Use the bundled guild-run wrapper for structured Guild runs:",
          '    guild-run --host codex --prompt "your task"',
        ],
      };
    }
    case "github-copilot": {
      const dest = path.join(packagesDir(ctx.env), ctx.channel, "github-copilot");
      return {
        ...base,
        method: "copilot plugin install from a Guild-owned package folder",
        needsBinary: "copilot",
        packageCopy: { from: pkg, to: dest },
        packageDir: dest,
        steps: [
          { bin: "copilot", args: ["plugin", "marketplace", "remove", MARKETPLACE_NAME], allowFail: true },
          { bin: "copilot", args: ["plugin", "marketplace", "add", dest] },
          { bin: "copilot", args: ["plugin", "install", PLUGIN_SPEC] },
        ],
        files: [dest, "(copilot writes its own plugin registry)"],
        notes: [
          `Guild Stack installed into GitHub Copilot CLI (plugin ${PLUGIN_SPEC}, loaded from ${dest}).`,
          "Start a new copilot session in a Guild project; Guild's hooks run on every session, prompt and tool call.",
        ],
      };
    }
    case "pi-cli":
      return {
        ...base,
        method: "pi install (host plugin command)",
        needsBinary: "pi",
        steps: [{ bin: "pi", args: ["install", pkg] }],
        packageDir: pkg,
        files: [path.join(pkg, PACKAGE_RECEIPT_BASENAME), "(pi writes its own package registry)"],
        notes: [
          "Guild Stack package prepared for Pi CLI.",
          "Package bootstrap: AGENTS.md plus .agents/skills/guild and pi-manifest.json.",
          "Guild's hooks run through the package's extensions/guild.js on every session, prompt and tool call.",
          "MCP is surfaced as a Guild Stack degradation receipt; memory falls back through .guild filesystem/BM25.",
          "Use the bundled guild-run wrapper for structured Guild runs:",
          '    guild-run --host pi --prompt "your task"',
        ],
      };
    case "antigravity-cli":
      return {
        ...base,
        method: "agy plugin install (host plugin command)",
        needsBinary: "agy",
        steps: [
          { bin: "agy", args: ["plugin", "validate", pkg] },
          { bin: "agy", args: ["plugin", "install", pkg] },
        ],
        packageDir: pkg,
        files: [path.join(pkg, PACKAGE_RECEIPT_BASENAME), "(agy writes its own plugin registry)"],
        notes: [
          "Guild Stack package prepared for Antigravity CLI.",
          "Package bootstrap: AGENTS.md plus .agents/skills/guild, plugin.json, hooks.json, and antigravity-manifest.json.",
          "Hooks: SessionStart, PreToolUse, PostToolUse and Stop run the Guild hook entry with --host antigravity; only verified pairs are delivered.",
          "MCP is not registered; memory falls back through .guild filesystem/BM25.",
          "Use the bundled guild-run wrapper for structured Guild runs:",
          '    guild-run --host antigravity --prompt "your task"',
        ],
      };
    case "agents-file":
      return {
        ...base,
        method: "rendered AGENTS.md package (no host write)",
        packageDir: pkg,
        files: [path.join(pkg, PACKAGE_RECEIPT_BASENAME)],
        notes: [
          "Universal AGENTS.md package rendered at:",
          `  ${path.join(pkg, "AGENTS.md")}`,
          `  ${path.join(pkg, ".agents", "skills", "guild")}`,
          "Copy this package into an AGENTS.md-consuming project or workspace.",
        ],
      };
    case "opencode": {
      const dest = path.join(packagesDir(ctx.env), ctx.channel, "opencode");
      const file = path.join(configRoot({ base: "xdg-config", rel: "opencode" }, ctx.env), "plugins", "guild.js");
      return {
        ...base,
        method: "Guild-owned package folder plus a Guild-owned plugin file in OpenCode's plugins folder",
        packageCopy: { from: pkg, to: dest },
        packageDir: dest,
        ownedFiles: [{ file, content: openCodePluginFile(dest) }],
        files: [dest, file],
        notes: [
          `Guild Stack installed into OpenCode (plugin ${file}, loaded from ${dest}).`,
          "Start a new opencode session in a Guild project; Guild's hooks run on every prompt and tool call.",
        ],
      };
    }
    case "cursor": {
      const dest = path.join(packagesDir(ctx.env), ctx.channel, "cursor");
      const file = path.join(homeDir(ctx.env), ".cursor", "hooks.json");
      const content = cursorHooksFile(dest);
      const foreign = fs.existsSync(file) && !isGuildCursorHooks(fs.readFileSync(file, "utf8"));
      return {
        ...base,
        method: foreign ? "Guild-owned package folder (Cursor hooks.json is not Guild's; entries printed to merge)" : "Guild-owned package folder plus a Guild-owned Cursor hooks.json",
        packageCopy: { from: pkg, to: dest },
        packageDir: dest,
        ownedFiles: foreign ? [] : [{ file, content }],
        files: foreign ? [dest] : [dest, file],
        notes: foreign
          ? [
              `Guild Stack package installed for Cursor at ${dest}.`,
              `${file} already exists and Guild did not write it, so Guild left it alone. Merge these hooks into it:`,
              content.trimEnd(),
            ]
          : [`Guild Stack installed into Cursor (hooks ${file}, loaded from ${dest}).`, "Start a new Cursor agent session in a Guild project."],
      };
    }
    case "rovo-dev": {
      const plan: HostPlan = {
        ...base,
        method: "rendered package folder plus guild-run launcher (no host plugin manager)",
        packageDir: pkg,
        files: [path.join(pkg, PACKAGE_RECEIPT_BASENAME)],
        notes: [
          `Guild Stack package prepared for ${host}.`,
          `Package bootstrap: AGENTS.md plus .agents/skills/guild and ${host}-manifest.json (installability: target).`,
          "This host has no native plugin manager — bootstrap through the bundled guild-run wrapper:",
          `    ${path.join(pkg, "bin", "guild-run")} --host ${host} --prompt "your task"`,
        ],
      };
      if (host === "rovo-dev") {
        const edits = sharedEditsFor(spec, ctx.scope, ctx.cwd, ctx.env, path.join(pkg, "runtime", "guild-mcp.js"));
        plan.method = "rendered package folder plus guild-run launcher, with MCP entries written into ~/.rovodev/mcp.json (in-place edit)";
        plan.sharedEdits = edits;
        plan.inPlace = edits.length > 0;
        plan.files = [...plan.files, ...new Set(edits.map((e) => `${e.file} (in-place: ${e.keyPath.join(".")})`))];
        plan.notes.push("Rovo Dev reads ~/.rovodev/mcp.json; if your ~/.rovodev/config.yml sets mcp.mcpConfigPath elsewhere, move the two guild entries there.");
      }
      return plan;
    }
    case "kiro":
    case "qoder":
    case "trae": {
      const marker = `.${host}`;
      const plan: HostPlan = {
        ...base,
        method: "universal AGENTS.md package (adapter_binding: agents-file)",
        packageDir: pkg,
        files: [path.join(pkg, PACKAGE_RECEIPT_BASENAME)],
        notes: [
          `Guild Stack package for ${host} is the universal AGENTS.md package (adapter_binding: agents-file):`,
          `  ${path.join(pkg, "AGENTS.md")}`,
          `  ${path.join(pkg, ".agents", "skills", "guild")}`,
          `Copy it into your ${host} project root (marker: ${marker}/). ${host} reads root AGENTS.md.`,
        ],
      };
      if (host === "trae" && ctx.scope === "project") {
        const dest = path.join(packagesDir(ctx.env), ctx.channel, "trae");
        const edits = sharedEditsFor(spec, ctx.scope, ctx.cwd, ctx.env, path.join(dest, "runtime", "guild-mcp.js"));
        plan.method = "AGENTS.md package plus MCP entries written into Trae's project config (in-place edit)";
        plan.packageCopy = { from: pkg, to: dest };
        plan.packageDir = dest;
        plan.sharedEdits = edits;
        plan.inPlace = edits.length > 0;
        plan.files = [dest, ...new Set(edits.map((e) => `${e.file} (in-place: ${e.keyPath.join(".")})`))];
        plan.notes.push("Enable MCP in Trae's settings for the project; Trae reads .trae/mcp.json only when it is turned on.");
      }
      return plan;
    }
    case "gemini-cli":
    case "qwen-code": {
      const bin = host === "gemini-cli" ? "gemini" : "qwen";
      // TRAP: with folder trust on, `extensions install` asks on stdin whether to trust the
      // source folder and aborts on no answer. The source is a Guild-owned copy, so the
      // install answers yes for that one folder; the user consented to the plan above.
      const dest = path.join(packagesDir(ctx.env), ctx.channel, spec.distDir);
      return {
        ...base,
        method: `${bin} extensions install from a Guild-owned package folder (host plugin command)`,
        needsBinary: bin,
        packageCopy: { from: pkg, to: dest },
        packageDir: dest,
        steps: [
          { bin, args: ["extensions", "uninstall", "guild"], allowFail: true },
          { bin, args: ["extensions", "install", dest, "--consent"], input: "y\n" },
        ],
        files: [dest, `(${bin} trusts ${dest} and copies the extension to ~/.${bin}/extensions/guild)`],
        notes: [
          `Guild Stack installed into ${spec.label} as the extension guild.`,
          `Hooks: SessionStart, prompt, tool and stop events run the Guild hook entry with --host ${bin}; only verified pairs are delivered.`,
          `MCP: guild-knowledge and guild-telemetry start from the extension; skills load from its skills/ folder.`,
        ],
      };
    }
    case "factory-droid": {
      // droid names a local marketplace after its folder, not marketplace.json: the folder must be "guild".
      const dest = path.join(packagesDir(ctx.env), ctx.channel, "factory-droid", "guild");
      return {
        ...base,
        method: "droid plugin install from a Guild-owned package folder",
        needsBinary: "droid",
        packageCopy: { from: pkg, to: dest },
        packageDir: dest,
        steps: [
          { bin: "droid", args: ["plugin", "marketplace", "remove", MARKETPLACE_NAME], allowFail: true },
          { bin: "droid", args: ["plugin", "marketplace", "add", dest] },
          { bin: "droid", args: ["plugin", "install", PLUGIN_SPEC, "--scope", "user"] },
        ],
        files: [dest, "(droid writes its own plugin registry and cache)"],
        notes: [
          `Guild Stack installed into Factory Droid (plugin ${PLUGIN_SPEC}, marketplace ${dest}).`,
          "Hooks run the Guild hook entry with --host factory; no pair is verified yet, so every answer is observed, not delivered.",
        ],
      };
    }
    case "goose": {
      const dest = path.join(homeDir(ctx.env), ".agents", "plugins", "guild");
      return {
        ...base,
        method: "Guild-owned plugin folder in ~/.agents/plugins (Open Plugins hooks)",
        packageCopy: { from: pkg, to: dest },
        packageDir: dest,
        files: [dest],
        notes: [
          `Guild Stack installed into Goose (plugin ${dest}).`,
          "Goose runs its hooks/hooks.json on every session, prompt and tool call. MCP is not registered: add the Guild servers with goose configure if you want them.",
        ],
      };
    }
    case "cline":
    case "amp": {
      const dest = path.join(packagesDir(ctx.env), ctx.channel, host);
      const file =
        host === "cline"
          ? path.join(homeDir(ctx.env), ".cline", "plugins", "guild.js")
          : path.join(configRoot({ base: "xdg-config", rel: "amp" }, ctx.env), "plugins", "guild.js");
      return {
        ...base,
        method: `Guild-owned package folder plus a Guild-owned plugin file in ${spec.label}'s plugins folder`,
        packageCopy: { from: pkg, to: dest },
        packageDir: dest,
        ownedFiles: [{ file, content: shimPluginFile(dest, `${host}-plugin.js`) }],
        files: [dest, file],
        notes: [
          `Guild Stack installed into ${spec.label} (plugin ${file}, loaded from ${dest}).`,
          host === "cline"
            ? "Cline loads it in the CLI, SDK and Kanban; the VS Code and JetBrains extensions do not load plugins."
            : "Amp loads it in interactive sessions and amp --execute runs.",
        ],
      };
    }
    case "devin-desktop": {
      const dest = path.join(packagesDir(ctx.env), ctx.channel, "devin");
      const hooks = devinHooks(dest);
      if (ctx.scope === "project") {
        const file = path.join(ctx.cwd, ".devin", "hooks.v1.json");
        return {
          ...base,
          method: "Guild-owned package folder plus a Guild-owned .devin/hooks.v1.json",
          packageCopy: { from: pkg, to: dest },
          packageDir: dest,
          ownedFiles: [{ file, content: `${JSON.stringify(hooks, null, 2)}\n` }],
          files: [dest, file],
          notes: [`Guild Stack installed into Devin Desktop for ${ctx.cwd} (hooks ${file}, loaded from ${dest}).`],
        };
      }
      const root = homeDir(ctx.env);
      const file = path.join(root, ".config", "devin", "config.json");
      const edits: SharedEdit[] = [{ regId: "hook:config.json", configRoot: root, file, keyPath: ["hooks"], value: hooks }];
      return {
        ...base,
        method: "Guild-owned package folder plus the hooks key of ~/.config/devin/config.json (in-place edit)",
        packageCopy: { from: pkg, to: dest },
        packageDir: dest,
        sharedEdits: edits,
        inPlace: true,
        files: [dest, `${file} (in-place: hooks)`],
        notes: [
          `Guild Stack installed into Devin Desktop (hooks in ${file}, loaded from ${dest}).`,
          "If you keep your own hooks in that file, Guild refuses to replace them: install with --project instead.",
        ],
      };
    }
    case "aider":
      return {
        ...base,
        method: "universal AGENTS.md package (Aider has no hooks, MCP or plugins)",
        packageDir: pkg,
        files: [path.join(pkg, PACKAGE_RECEIPT_BASENAME)],
        notes: [
          "Guild Stack package for Aider is the universal AGENTS.md package. Aider reads it as a read-only conventions file:",
          `    aider --read ${path.join(pkg, "AGENTS.md")}`,
          "or add it to the read: list in .aider.conf.yml. No hook runs in Aider, so Guild's gates do not apply there.",
        ],
      };
    default:
      throw new Error(`no install plan for host ${host}`);
  }
}

/** The plan's destinations, as the receipt's entry targets. Used to stop a widening update. */
export function planTargets(plan: HostPlan): string[] {
  const out: string[] = [];
  if (plan.coveredBy) return out;
  if (plan.needsBinary) out.push(hostPluginTarget(plan.host, plan.scope));
  if (plan.packageCopy) out.push(plan.packageCopy.to);
  for (const e of plan.sharedEdits) out.push(jsonKeyTarget(e.file, e.keyPath));
  for (const f of plan.ownedFiles) out.push(f.file);
  return out.sort();
}

export function hostPluginTarget(host: string, scope: Scope): string {
  return `${host}:${PLUGIN_SPEC}@${scope}`;
}

export function jsonKeyTarget(file: string, keyPath: string[]): string {
  return `${file}#${keyPath.join(".")}`;
}

/** What an update would add beyond the receipt. Empty means it stays inside the consent already given. */
export function wideningOf(plan: HostPlan, receipt: ReceiptV2): string[] {
  const have = new Set(receipt.entries.map((e) => e.target));
  const added = planTargets(plan).filter((t) => !have.has(t)).map((t) => `destination ${t}`);
  const regs = new Set(receipt.registrations ?? []);
  for (const r of plan.registrations) {
    if (receipt.registrations === null || !regs.has(r)) added.push(`registration ${r}`);
  }
  return added;
}

export function treeHash(dir: string): string {
  const h = crypto.createHash("sha256");
  const walk = (abs: string, rel: string) => {
    for (const e of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(abs, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(p, r);
      else if (e.isFile()) {
        h.update(`${r}\0`);
        h.update(fs.readFileSync(p));
        h.update("\0");
      }
    }
  };
  walk(dir, "");
  return "sha256:" + h.digest("hex");
}

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------

export interface ExecContext {
  env: Env;
  dryRun: boolean;
  log: (line: string) => void;
  warn: (line: string) => void;
  channel: "stable" | "beta";
  ref: string;
  commit: string | null;
  version: string;
  now: string;
  installRoot: string;
  /** Entries of the receipt this host already has, so Guild may replace its own values. */
  previous: ReceiptV2 | null;
  hooks?: InPlaceHooks;
}

export interface HostOutcome {
  host: string;
  status: HostStatus | "dry-run";
  detail: string;
  receipt: ReceiptV2 | null;
}

function runStep(step: Step, ctx: ExecContext): { ok: boolean; detail: string; stdout: string } {
  const shown = displayCommand(step.bin, step.args);
  if (ctx.dryRun) {
    ctx.log(`would run: ${shown}${step.allowFail ? " || true" : ""}`);
    return { ok: true, detail: "", stdout: "" };
  }
  ctx.log(`running: ${shown}`);
  const file = findOnPath(step.bin, ctx.env);
  if (!file) return { ok: !!step.allowFail, detail: `${step.bin} not found on PATH`, stdout: "" };
  const r = runFile(file, step.args, { env: ctx.env, ...(step.input !== undefined ? { input: step.input } : {}) });
  // Gemini and Qwen print `extensions list` on stderr, so the listing is both streams.
  if (r.status === 0) return { ok: true, detail: "", stdout: `${r.stdout}\n${r.stderr}` };
  const why = `${shown} exited ${r.status ?? "abnormally"}${r.error ? ` (${r.error})` : ""}: ${(r.stderr || r.stdout).trim().split(/\r?\n/)[0] ?? ""}`;
  if (step.allowFail) {
    ctx.warn(`continuing after non-fatal command failure: ${shown}`);
    return { ok: true, detail: "", stdout: r.stdout };
  }
  return { ok: false, detail: why, stdout: r.stdout };
}

/** Copy a package to a Guild-owned folder through a staging folder; returns an undo. */
function copyPackage(from: string, to: string): () => void {
  if (!fs.existsSync(path.join(from))) throw new Error(`expected rendered package missing: ${from}`);
  const staging = `${to}.new`;
  const aside = `${to}.old`;
  fs.rmSync(staging, { recursive: true, force: true });
  fs.rmSync(aside, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, staging, { recursive: true });
  const hadOld = fs.existsSync(to);
  if (hadOld) fs.renameSync(to, aside);
  fs.renameSync(staging, to);
  return () => {
    fs.rmSync(to, { recursive: true, force: true });
    if (hadOld) fs.renameSync(aside, to);
  };
}

/**
 * `codex plugin remove` deletes Guild's plugin copy but keeps the marketplace's
 * cache folder, <CODEX_HOME>/plugins/cache/guild. Remove that one folder only
 * when it is a real directory (not a link) and empty; anything else is left.
 */
export function removeEmptyCodexCacheFolder(env: Env, log: (l: string) => void): void {
  const codexHome = env["CODEX_HOME"] || path.join(homeDir(env), ".codex");
  const dir = path.join(codexHome, "plugins", "cache", MARKETPLACE_NAME);
  let st: fs.Stats;
  try {
    st = fs.lstatSync(dir);
  } catch {
    return;
  }
  if (!st.isDirectory() || fs.readdirSync(dir).length > 0) return;
  try {
    // rmdir refuses a folder that gained an entry since the check.
    fs.rmdirSync(dir);
  } catch {
    return;
  }
  log(`removed empty folder: ${dir}`);
}

/** The codex plugin cache folder `codex plugin add` just wrote: the newest version folder with a manifest. */
export function codexCachePluginDir(codexHome: string): string | null {
  const root = path.join(codexHome, "plugins", "cache", "guild");
  let best: { dir: string; mtime: number } | null = null;
  const walk = (dir: string, depth: number) => {
    if (depth > 4) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const p = path.join(dir, e.name);
      if (fs.existsSync(path.join(p, ".codex-plugin", "plugin.json"))) {
        const mtime = fs.statSync(p).mtimeMs;
        if (!best || mtime > best.mtime) best = { dir: p, mtime };
      }
      walk(p, depth + 1);
    }
  };
  walk(root, 1);
  return (best as { dir: string } | null)?.dir ?? null;
}

function ownedHashFor(prev: ReceiptV2 | null, target: string): string | null {
  return prev?.entries.find((e) => e.target === target)?.hash ?? null;
}

export function executeHost(plan: HostPlan, ctx: ExecContext): HostOutcome {
  ctx.log("");
  ctx.log(`${plan.label} (${plan.host}) — ${ctx.dryRun ? "dry-run" : "install"}`);
  if (plan.coveredBy) {
    ctx.log(`covered by the ${plan.coveredBy} install`);
    return { host: plan.host, status: ctx.dryRun ? "dry-run" : "installed", detail: `covered by ${plan.coveredBy}`, receipt: null };
  }
  if (plan.blocked) {
    ctx.warn(`${plan.host}: ${plan.blocked}`);
    return { host: plan.host, status: "failed_left_for_retry", detail: plan.blocked, receipt: null };
  }
  if (plan.inPlace) ctx.log(`in-place edit — ${IN_PLACE_LIMIT}`);

  const entries: ReceiptEntry[] = [];
  const undo: Array<() => void> = [];
  let hostCommandsRan = false;
  const fail = (detail: string): HostOutcome => {
    if (ctx.dryRun) return { host: plan.host, status: "dry-run", detail, receipt: null };
    let rolledBack = true;
    for (const u of undo.reverse()) {
      try {
        u();
      } catch (e) {
        rolledBack = false;
        ctx.warn(`${plan.host}: rollback step failed: ${(e as Error).message}`);
      }
    }
    const status: HostStatus = rolledBack && !hostCommandsRan ? "failed_rolled_back" : "failed_left_for_retry";
    return { host: plan.host, status, detail, receipt: receiptFor(plan, ctx, status, rolledBack ? [] : entries) };
  };

  try {
    if (plan.packageCopy) {
      if (ctx.dryRun) ctx.log(`would copy: ${plan.packageCopy.from} -> ${plan.packageCopy.to}`);
      else {
        ctx.log(`copying: ${plan.packageCopy.from} -> ${plan.packageCopy.to}`);
        undo.push(copyPackage(plan.packageCopy.from, plan.packageCopy.to));
      }
    } else if (plan.packageDir && !ctx.dryRun && !plan.needsBinary && !fs.existsSync(plan.packageDir)) {
      return fail(`expected rendered package tree missing: ${plan.packageDir}`);
    } else if (plan.packageDir && !plan.needsBinary) {
      ctx.log(`${ctx.dryRun ? "would prepare" : "package tree prepared"}: ${plan.packageDir}`);
    }

    for (const edit of plan.sharedEdits) {
      const target = jsonKeyTarget(edit.file, edit.keyPath);
      if (ctx.dryRun) {
        ctx.log(`would edit in place: ${target}`);
        continue;
      }
      ctx.log(`editing in place: ${target}`);
      const res = inPlaceJsonEdit({
        configRoot: edit.configRoot,
        file: edit.file,
        edits: [{ keyPath: edit.keyPath, value: edit.value, ownedHash: ownedHashFor(ctx.previous, target) }],
        hooks: ctx.hooks,
      });
      if (res.racedBackup) ctx.warn(`${edit.file} was written by another program during the install; its version was kept and merged (backup: ${res.racedBackup})`);
      if (res.driftWarning) ctx.warn(res.driftWarning);
      const r = res.edits[0];
      entries.push({ kind: "json-key", target, file: edit.file, keyPath: edit.keyPath, before: r.before ?? null, after: r.after, hash: valueHash(r.after) });
      undo.push(() => {
        inPlaceJsonEdit({ configRoot: edit.configRoot, file: edit.file, edits: [{ keyPath: edit.keyPath, value: r.before, ownedHash: valueHash(r.after) }] });
      });
    }

    // A key the previous install wrote that this plan no longer writes (a renamed
    // server) would drop out of the new receipt and never be uninstalled: remove it now.
    const planned = new Set(planTargets(plan));
    for (const prev of ctx.previous?.entries ?? []) {
      if (prev.kind !== "json-key" || !prev.file || !prev.keyPath || planned.has(prev.target)) continue;
      if (ctx.dryRun) {
        ctx.log(`would remove retired key: ${prev.target}`);
        continue;
      }
      const prevFile = prev.file;
      const prevKey = prev.keyPath;
      const root = ctx.previous?.scope === "project" ? ctx.previous.install_root : homeDir(ctx.env);
      try {
        const res = inPlaceJsonEdit({ configRoot: root, file: prevFile, edits: [{ keyPath: prevKey, value: undefined, ownedHash: prev.hash }], hooks: ctx.hooks });
        const r = res.edits[0];
        if (!r.applied) {
          ctx.warn(`${prev.target} was edited after Guild wrote it; left in place`);
          entries.push(prev);
          continue;
        }
        if (r.before === undefined) continue;
        ctx.log(`removed retired key: ${prev.target}`);
        undo.push(() => {
          inPlaceJsonEdit({ configRoot: root, file: prevFile, edits: [{ keyPath: prevKey, value: r.before, ownedHash: null }] });
        });
      } catch (e) {
        ctx.warn(`${prev.target}: ${(e as Error).message}; kept in the receipt`);
        entries.push(prev);
      }
    }

    for (const owned of plan.ownedFiles) {
      if (ctx.dryRun) {
        ctx.log(`would write: ${owned.file}`);
        continue;
      }
      const before = fs.existsSync(owned.file) ? fs.readFileSync(owned.file, "utf8") : null;
      if (before !== null && before !== owned.content && sha256(before) !== ownedHashFor(ctx.previous, owned.file)) {
        return fail(`${owned.file} exists and Guild did not write it; left in place`);
      }
      ctx.log(`writing: ${owned.file}`);
      fs.mkdirSync(path.dirname(owned.file), { recursive: true });
      const staging = `${owned.file}.guild-new`;
      fs.writeFileSync(staging, owned.content);
      fs.renameSync(staging, owned.file);
      entries.push({ kind: "owned-file", target: owned.file, file: owned.file, before: null, after: null, hash: sha256(owned.content) });
      undo.push(() => {
        if (before === null) fs.rmSync(owned.file, { force: true });
        else fs.writeFileSync(owned.file, before);
      });
    }

    if (plan.needsBinary && !ctx.dryRun && !findOnPath(plan.needsBinary, ctx.env)) {
      return fail(`${plan.needsBinary} is not on PATH (host installed, CLI not on PATH)`);
    }
    for (const step of plan.steps) {
      // Any host command that starts may have changed host state, so a failure
      // after this point is left for retry rather than reported as rolled back.
      if (!ctx.dryRun) hostCommandsRan = true;
      const r = runStep(step, ctx);
      if (!r.ok) return fail(r.detail);
    }
    if (plan.needsBinary) {
      entries.push({ kind: "host-plugin", target: hostPluginTarget(plan.host, plan.scope), before: null, after: PLUGIN_SPEC, hash: null });
    }

    let verified = "no list command on this host";
    if (plan.verify) {
      const r = runStep(plan.verify, ctx);
      if (!ctx.dryRun) {
        if (!r.ok || !/\bguild\b/.test(r.stdout)) {
          return fail(`${displayCommand(plan.verify.bin, plan.verify.args)} does not list guild after install`);
        }
        verified = `verified by ${displayCommand(plan.verify.bin, plan.verify.args)}`;
      }
    }

    for (const line of plan.notes) ctx.log(line);
    if (ctx.dryRun) return { host: plan.host, status: "dry-run", detail: "planned", receipt: null };

    let pkgDir = plan.packageDir;
    if (plan.host === "codex-cli") {
      pkgDir = codexCachePluginDir(ctx.env["CODEX_HOME"] || path.join(homeDir(ctx.env), ".codex")) ?? plan.packageDir;
    }
    const receipt = receiptFor(plan, ctx, "installed", entries);
    receipt.package_dir = pkgDir;
    // Record the version the host actually holds (Codex's cache), not the checkout's.
    if (pkgDir) receipt.version = packageVersion(pkgDir) ?? receipt.version;
    if (pkgDir && fs.existsSync(pkgDir)) {
      const file = writePackageReceipt(pkgDir, receipt);
      entries.push({ kind: "owned-file", target: file, file, before: null, after: null, hash: sha256(fs.readFileSync(file, "utf8")) });
    }
    if (plan.packageCopy) {
      entries.push({ kind: "package-dir", target: plan.packageCopy.to, before: null, after: null, hash: treeHash(plan.packageCopy.to) });
      fs.rmSync(`${plan.packageCopy.to}.old`, { recursive: true, force: true });
    }
    receipt.entries = entries;
    return { host: plan.host, status: "installed", detail: verified, receipt };
  } catch (e) {
    return fail((e as Error).message);
  }
}

function receiptFor(plan: HostPlan, ctx: ExecContext, status: HostStatus, entries: ReceiptEntry[]): ReceiptV2 {
  return {
    schema_version: RECEIPT_V2,
    host: plan.host,
    scope: plan.scope,
    install_root: ctx.installRoot,
    channel: ctx.channel,
    ref: ctx.ref,
    commit: ctx.commit,
    version: ctx.version,
    installed_at: ctx.now,
    status,
    method: plan.method,
    package_dir: plan.packageDir,
    entries,
    registrations: status === "installed" ? plan.registrations : null,
  };
}

// ---------------------------------------------------------------------------
// Uninstall
// ---------------------------------------------------------------------------

export interface UninstallOutcome {
  host: string;
  ok: boolean;
  left: ReceiptEntry[];
  messages: string[];
}

export function uninstallReceipt(
  receipt: ReceiptV2,
  ctx: { env: Env; dryRun: boolean; log: (l: string) => void; warn: (l: string) => void },
): UninstallOutcome {
  const spec = hostSpec(receipt.host);
  const left: ReceiptEntry[] = [];
  const messages: string[] = [];
  ctx.log("");
  ctx.log(`${spec.label} (${receipt.host}, ${receipt.scope}) — ${ctx.dryRun ? "dry-run uninstall" : "uninstall"}`);
  const stepCtx = { ...ctx, channel: receipt.channel, ref: receipt.ref, commit: null, version: receipt.version, now: "", installRoot: receipt.install_root, previous: null } as ExecContext;

  // A migrated version 1 receipt names no entries; its plugin is still the host's to remove.
  const listed: ReceiptEntry[] = receipt.entries.length === 0 && receipt.migrated_from && spec.uninstall
    ? [{ kind: "host-plugin" as const, target: hostPluginTarget(receipt.host, receipt.scope), before: null, after: PLUGIN_SPEC, hash: null }]
    : receipt.entries;
  // The host lets go of the plugin first; a package folder is checked before the
  // package receipt inside it is removed, because its hash covers that receipt.
  const order: Record<ReceiptEntry["kind"], number> = { "host-plugin": 0, "package-dir": 1, "owned-file": 2, "json-key": 3 };
  const entries = [...listed].sort((a, b) => order[a.kind] - order[b.kind]);

  for (const entry of entries) {
    if (entry.kind === "host-plugin") {
      if (!spec.uninstall) {
        const m = `${receipt.host}: no documented uninstall command; remove ${PLUGIN_SPEC} with the host's own plugin manager`;
        ctx.warn(m);
        messages.push(m);
        left.push(entry);
        continue;
      }
      const bin = receipt.host === "claude-code-desktop" ? "claude" : spec.detect.binaries[0];
      let ok = true;
      if (spec.uninstall.some((args) => args.includes(PACKAGE_DIR_ARG)) && !receipt.package_dir) {
        const m = `${receipt.host}: the receipt names no package folder, so the host's remove command has no source; remove ${PLUGIN_SPEC} with the host's own plugin manager`;
        ctx.warn(m);
        messages.push(m);
        left.push(entry);
        continue;
      }
      for (const template of spec.uninstall) {
        const args = template.map((a) => (a === PACKAGE_DIR_ARG ? (receipt.package_dir as string) : a));
        const scoped = receipt.scope === "project" && args[1] === "uninstall" ? [...args, "--scope", "project"] : args;
        const r = runStep({ bin, args: scoped }, stepCtx);
        if (!r.ok) {
          ok = false;
          ctx.warn(`${receipt.host}: ${r.detail}`);
          messages.push(r.detail);
          break;
        }
      }
      if (!ok) left.push(entry);
      else if (receipt.host === "codex-cli" && !ctx.dryRun) removeEmptyCodexCacheFolder(ctx.env, ctx.log);
      continue;
    }
    if (entry.kind === "package-dir") {
      if (!fs.existsSync(entry.target)) continue;
      if (treeHash(entry.target) !== entry.hash) {
        const m = `${entry.target} was changed after Guild wrote it; left in place`;
        ctx.warn(m);
        messages.push(m);
        left.push(entry);
        continue;
      }
      if (ctx.dryRun) ctx.log(`would remove: ${entry.target}`);
      else {
        ctx.log(`removing: ${entry.target}`);
        fs.rmSync(entry.target, { recursive: true, force: true });
        // The Factory Droid package sits one level down (<packages>/<channel>/factory-droid/guild).
        const parent = path.dirname(entry.target);
        if (receipt.host === "factory-droid" && path.basename(parent) === "factory-droid") {
          try {
            fs.rmdirSync(parent);
          } catch {
            // not empty: something else lives there
          }
        }
      }
      continue;
    }
    if (entry.kind === "owned-file") {
      const file = entry.file ?? entry.target;
      let current: string | null = null;
      try {
        current = fs.readFileSync(file, "utf8");
      } catch {
        continue;
      }
      if (sha256(current) !== entry.hash) {
        const m = `${file} was changed after Guild wrote it; left in place`;
        ctx.warn(m);
        messages.push(m);
        left.push(entry);
        continue;
      }
      if (ctx.dryRun) ctx.log(`would remove: ${file}`);
      else fs.rmSync(file, { force: true });
      continue;
    }
    if (entry.kind === "json-key" && entry.file && entry.keyPath) {
      if (ctx.dryRun) {
        ctx.log(`would remove key: ${entry.target}`);
        continue;
      }
      const root = receipt.scope === "project" ? receipt.install_root : homeDir(ctx.env);
      try {
        const res = inPlaceJsonEdit({ configRoot: root, file: entry.file, edits: [{ keyPath: entry.keyPath, value: undefined, ownedHash: entry.hash }] });
        if (!res.edits[0].applied) {
          const m = `${entry.target} was edited after Guild wrote it; left in place`;
          ctx.warn(m);
          messages.push(m);
          left.push(entry);
        } else ctx.log(`removed key: ${entry.target}`);
      } catch (e) {
        const m = `${entry.target}: ${(e as Error).message}`;
        ctx.warn(m);
        messages.push(m);
        left.push(entry);
      }
    }
  }
  return { host: receipt.host, ok: left.length === 0, left, messages };
}
