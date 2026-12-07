#!/usr/bin/env -S npx tsx
/**
 * scripts/build-host-packages.ts  (npm run build:hosts)
 *
 * L2 — host package generator. Renders BOTH host packages from ONE
 * guild.inventory.v1 (SC-1) into `dist/`, then self-enforces the gates:
 *   - SC-2  Claude full-tree EQUIVALENCE (generated dist/claude-code == committed
 *           plugin tree, across all eight logical surfaces, with the
 *           inventory-derived ExpectedSurfaces floor so it cannot pass vacuously).
 *   - SC-7b SUBSET (no rendered package references an id/schema absent from the
 *           inventory).
 *
 * Output trees (default mode writes only under dist/; pass
 * `--sync-claude-install` to update the live `.claude-plugin` metadata and
 * native package identity from the same generated Claude manifest):
 *   dist/claude-code/   .claude-plugin/plugin.json + commands/** + skills/** +
 *                       agents/** + hooks/{hooks.json,bootstrap.sh,*.sh,...} +
 *                       .mcp.json + scripts/** (the full installed tree).
 *   dist/codex/         .codex-plugin/plugin.json + skills/** for native Codex
 *                       plugin discovery + .agents/skills/guild/** for the
 *                       instruction-file/wrapper fallback.
 *
 * REUSE vs ADD (per L2 scope): the Codex renderer is REUSED from
 * per-host-packaging.ts (renderCodexPluginJson); the Claude renderer is the new
 * renderClaudePluginPackage ADDED in that same module (the file originally shipped
 * Codex/Pi renderers but no Claude renderer; a Gemini renderer also existed then and
 * was removed when Gemini was sunset 2026-06-14).
 *
 * Contract authority (consumed, never redefined):
 *   scripts/lib/per-host-packaging.ts  — renderClaudePluginPackage + renderCodexPluginJson
 *   scripts/lib/equivalence-contract.ts — checkClaudeEquivalence (SC-2)
 *   scripts/lib/parity-contract.ts      — checkSubset (SC-7b)
 *   scripts/build-inventory.ts          — discoverSurfaces / buildInventory (L1)
 *
 * Usage:
 *   npm run build:hosts            (from plugin/scripts)
 *   npx tsx scripts/build-host-packages.ts [--root <pluginRoot>] [--out <distDir>]
 *       [--generated-at <iso>] [--sync-claude-install] [--check-claude-install] [--no-gates]
 *
 * Exit: 0 ok · 2 gate failure (SC-2 / SC-7b) · 1 usage / IO error.
 *
 * Owned by tooling-engineer (L2); consumes L0 + L1; feeds L6.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { execFileSync } from "node:child_process";
import { canonicalizeRealPath, isWithin } from "../src/domains/kernel/index";

import type { GuildInventoryV1 } from "../src/domains/distribution";
import { validateInventoryV1 } from "../src/domains/distribution";
import {
  PLUGIN_ROOT,
  buildInventory,
  serializeInventory,
  discoverSurfaces,
  UNSTAMPED_GENERATED_AT,
} from "../src/domains/distribution";
import {
  renderClaudePluginPackage,
  renderClaudeMarketplacePackage,
  renderCodexGitInstallManifest,
  renderCodexPluginJson,
  renderPiManifest,
  renderAntigravityManifest,
  renderAgentsPackage,
  renderWrappedCliPackage,
  type GuildPluginManifest,
  type McpServerEntry as NeutralMcpServerEntry,
  type HookEntry as NeutralHookEntry,
} from "./package/per-host-packaging";
// verified-multi-host-support L0 §4.2 — the new-CLI package trees read their host
// facts (schema_version, host_id) from the L1 registry row (the renderer never
// re-declares host facts). The 4 new-CLI ids are installability:"target".
import { HOST_REGISTRY_ROWS } from "../src/domains/config/index";
import {
  checkClaudeEquivalence,
  type LogicalPackage,
  type ExpectedSurfaces,
} from "../src/domains/distribution";
import { checkSubset, type PackageReferences } from "../src/domains/distribution";
import { adapterLockFamilies, checkPackageAgainstMap } from "../src/adapters";
import { renderLauncherScript } from "../src/domains/dispatch/index";
import { readScalarField, splitFrontmatter } from "../src/domains/state/index";
import {
  buildModuleResourcePlan,
  type ModuleResourcePlan,
  type ModuleResourceEntry,
} from "../src/domains/distribution";
import { OWNED_INVENTORY_CATEGORIES, moduleManifestFiles } from "../src/domains/kernel";
import {
  assertNativeClaudePackageIdentityCurrent,
  assertLockedScriptRuntimeDependencies,
  writeNativeClaudePackageIdentity,
  writeReleasePackageIdentitySet,
} from "../src/domains/distribution";
import { ensureStorageLayout } from "../src/domains/state/index";

// ---------------------------------------------------------------------------
// IO helpers
// ---------------------------------------------------------------------------

function readText(abs: string): string {
  return fs.readFileSync(abs, "utf8");
}
function readJson(abs: string): Record<string, unknown> {
  try {
    return JSON.parse(readText(abs)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

const DIRECT_TRACKED_BUILD_INPUTS = Object.freeze([
  ".claude-plugin/plugin.json",
  ".claude-plugin/marketplace.json",
  ".codex-plugin/plugin.json",
  ".mcp.json",
  "AGENTS.md",
  "CLAUDE.md",
  "bin/guild",
  "command-src/command-registry.json",
  "hooks/bootstrap.sh",
  "hooks/emit-learning-checkpoint.ts",
  "hooks/hooks.json",
  "hooks/dist/emit-learning-checkpoint.js",
  "hooks/dist/guild-hook.js",
  "hooks/dist/guild-hook-entry.js",
  "hooks/dist/opencode-plugin.js",
  "hooks/dist/pi-extension.js",
  "hooks/guild-hook.sh",
  "hooks/check-skill-coverage.sh",
  "hooks/dist/pre-tool-use.js",
  "hooks/dist/update-check.js",
  "scripts/codex-guild-prompt-bridge.ts",
  "scripts/dist/activated-host-conformance.js",
  "scripts/package-lock.json",
  "scripts/package.json",
] as const);

const RECURSIVE_TRACKED_BUILD_INPUTS = Object.freeze([
  "hooks/lib",
  "src",
  "templates",
] as const);

function everyCopiedInputIsCommitOrLockBound(root: string): boolean {
  const tracked = new Set(
    execFileSync("git", ["-C", root, "ls-files", "-z"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).split("\0").filter(Boolean),
  );
  for (const relativePath of DIRECT_TRACKED_BUILD_INPUTS) {
    if (!tracked.has(relativePath)) return false;
  }

  const visitTrackedTree = (relativeDirectory: string): boolean => {
    const absoluteDirectory = path.join(root, relativeDirectory);
    const entries = fs.readdirSync(absoluteDirectory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === "node_modules") continue;
      const relativePath = path.join(relativeDirectory, entry.name);
      const absolutePath = path.join(root, relativePath);
      const stats = fs.lstatSync(absolutePath);
      if (entry.isSymbolicLink() || stats.isSymbolicLink()) return false;
      if (entry.isDirectory() && stats.isDirectory()) {
        if (!visitTrackedTree(relativePath)) return false;
        continue;
      }
      if (!entry.isFile() || !stats.isFile() || !tracked.has(relativePath)) return false;
    }
    return true;
  };
  if (!RECURSIVE_TRACKED_BUILD_INPUTS.every(visitTrackedTree)) return false;

  try {
    assertLockedScriptRuntimeDependencies(root);
  } catch {
    return false;
  }
  return true;
}

function cleanSourceCommit(root: string): string | null {
  try {
    const status = execFileSync(
      "git",
      ["-C", root, "status", "--porcelain", "--untracked-files=all"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    if (status.trim().length > 0) return null;
    if (!everyCopiedInputIsCommitOrLockBound(root)) return null;
    const commit = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) ? commit : null;
  } catch {
    return null;
  }
}
function writeFileEnsured(abs: string, content: string): void {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}
/** Emit the per-host `guild-run` launcher (SC-5 wrapper path) into <dest>/bin/. */
function writeLauncher(root: string, dest: string, host: string): void {
  const abs = path.join(dest, "bin", "guild-run");
  writeFileEnsured(abs, renderLauncherScript(host));
  fs.chmodSync(abs, 0o755);
  // The one command line ships beside the host launcher in every package; it
  // runs runtime/guild.js, which every package already carries with runtime/.
  const guild = path.join(dest, "bin", "guild");
  writeFileEnsured(guild, fs.readFileSync(path.join(root, "bin", "guild"), "utf8"));
  fs.chmodSync(guild, 0o755);
}

const CODEX_HOOK_COMMAND = 'node "${GUILD_PLUGIN_ROOT:-${PLUGIN_ROOT:-${CLAUDE_PLUGIN_ROOT}}}/hooks/codex-guild-prompt-bridge.js"';

/**
 * The Guild events Codex CLI fires with Claude-shaped payloads (codex-cli 0.172.0;
 * src/adapters/codex/map.json). Each runs the one hook entry with `--host codex`,
 * which decodes apply_patch, sends an ask as a deny, and observes any answer whose
 * pair is not verified (evidence/host-proofs/codex/).
 *
 * TRAP: keep the `node "<path>.js" <Event> --host codex` shape. The codex pane
 * bypass probe (src/domains/dispatch/backends/pane-adapter.ts) vouches only for that shape, and
 * Codex re-asks hook trust whenever a command string changes.
 */
export const CODEX_HOOK_EVENTS = Object.freeze(["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "PreCompact", "SubagentStop", "Stop"] as const);

export function codexEntryCommand(event: string): string {
  return `node "\${GUILD_PLUGIN_ROOT:-\${PLUGIN_ROOT:-\${CLAUDE_PLUGIN_ROOT}}}/hooks/dist/guild-hook-entry.js" ${event} --host codex`;
}

/** The Codex hooks manifest: the prompt bridge first on UserPromptSubmit, then the hook entry per event. */
export function renderCodexHooks(): { hooks: Record<string, Array<{ hooks: Array<{ type: "command"; command: string }> }>> } {
  const hooks: Record<string, Array<{ hooks: Array<{ type: "command"; command: string }> }>> = {};
  for (const event of CODEX_HOOK_EVENTS) {
    const commands = event === "UserPromptSubmit" ? [CODEX_HOOK_COMMAND, codexEntryCommand(event)] : [codexEntryCommand(event)];
    hooks[event] = [{ hooks: commands.map((command) => ({ type: "command" as const, command })) }];
  }
  return { hooks };
}

function writeCodexHookBridge(root: string, dest: string, inv: GuildInventoryV1, resources: ModuleResourceResolver): void {
  writeFileEnsured(path.join(dest, "hooks", "codex-hooks.json"), stableJson(renderCodexHooks()));
  // The kernel refuses to run a handler whose hooks/dist entry is absent, so every
  // entry ships. Claude's hooks/hooks.json does not: Codex would load it too.
  for (const h of inv.hooks) resources.copy("hooks", h, path.join(dest, h.source_path));
  // A registered hook whose file is absent is the issue-#55 defect class:
  // copyFileRequired so a missing build fails the package build loudly.
  for (const file of ["guild-hook-entry.js", "guild-hook.js"]) {
    copyFileRequired(path.join(root, "hooks", "dist", file), path.join(dest, "hooks", "dist", file), `hooks/dist/${file}`);
  }
  copyFileEnsured(
    path.join(root, "scripts", "codex-guild-prompt-bridge.ts"),
    path.join(dest, "hooks", "codex-guild-prompt-bridge.js")
  );
  copyFileEnsured(
    path.join(root, "command-src", "command-registry.json"),
    path.join(dest, "command-src", "command-registry.json")
  );
}
/**
 * The hook runtime a host without hook commands needs: the hook entry, the
 * kernel bundle, every handler entry the kernel checks for, and (Pi, OpenCode)
 * the module shim the host loads, which spawns the entry beside it.
 */
function writeHookRuntime(root: string, dest: string, inv: GuildInventoryV1, resources: ModuleResourceResolver, shim: "pi-extension" | "opencode-plugin" | "cline-plugin" | "amp-plugin" | null): void {
  for (const h of inv.hooks) resources.copy("hooks", h, path.join(dest, h.source_path));
  const files = ["guild-hook-entry.js", "guild-hook.js", ...(shim === null ? [] : [`${shim}.js`])];
  for (const file of files) {
    copyFileRequired(path.join(root, "hooks", "dist", file), path.join(dest, "hooks", "dist", file), `hooks/dist/${file}`);
  }
  // SessionStart composes the always-on prefix from <plugin root>/skills/meta/using-guild/,
  // and on a Guild root fails closed without it. These packages keep their skill tree
  // under .agents/skills/guild/, so the one source file is shipped where the hook reads it.
  const usingGuild = path.join("skills", "meta", "using-guild", "SKILL.src.md");
  copyFileRequired(path.join(root, usingGuild), path.join(dest, usingGuild), usingGuild);
}

/** Pi loads every .js file in a package's extensions/ folder; this one loads Guild's shim. */
export const PI_EXTENSION_FILE = 'module.exports = require("../hooks/dist/pi-extension.js");\n';

/**
 * The Guild events Antigravity fires (agy 1.0.8; src/adapters/antigravity/map.json).
 * Antigravity runs plugin hooks with the plugin root as the working directory and
 * gives them no root variable, so each command names the entry by a relative path.
 * PreToolUse and PostToolUse take a matcher list; the other events take handlers directly.
 */
export const ANTIGRAVITY_HOOK_EVENTS = Object.freeze(["SessionStart", "PreToolUse", "PostToolUse", "Stop"] as const);

export function antigravityEntryCommand(event: string): string {
  return `node ./hooks/dist/guild-hook-entry.js ${event} --host antigravity`;
}

export function renderAntigravityHooks(): Record<string, Record<string, unknown[]>> {
  const events: Record<string, unknown[]> = {};
  for (const event of ANTIGRAVITY_HOOK_EVENTS) {
    const handler = { type: "command", command: antigravityEntryCommand(event) };
    events[event] = event === "PreToolUse" || event === "PostToolUse" ? [{ matcher: "*", hooks: [handler] }] : [handler];
  }
  return { guild: events };
}

function writeAntigravityHooks(root: string, dest: string, inv: GuildInventoryV1, resources: ModuleResourceResolver): void {
  writeFileEnsured(path.join(dest, "hooks.json"), stableJson(renderAntigravityHooks()));
  for (const h of inv.hooks) resources.copy("hooks", h, path.join(dest, h.source_path));
  for (const file of ["guild-hook-entry.js", "guild-hook.js"]) {
    copyFileRequired(path.join(root, "hooks", "dist", file), path.join(dest, "hooks", "dist", file), `hooks/dist/${file}`);
  }
}
function copyFileEnsured(srcAbs: string, destAbs: string): boolean {
  if (!fs.existsSync(srcAbs)) return false;
  fs.mkdirSync(path.dirname(destAbs), { recursive: true });
  fs.copyFileSync(srcAbs, destAbs);
  return true;
}
function rmrf(abs: string): void {
  fs.rmSync(abs, { recursive: true, force: true });
}

type ResourceCategory = ModuleResourceEntry["category"];
type InventoryResourceEntry = { id: string; source_path: string };

class ModuleResourceResolver {
  private readonly byCategoryAndSource = new Map<string, ModuleResourceEntry & { module_id: string }>();

  constructor(private readonly root: string, plans: readonly ModuleResourcePlan[]) {
    for (const plan of plans) {
      for (const entry of plan.entries) {
        const key = this.key(entry.category, entry.source_path);
        if (!this.byCategoryAndSource.has(key)) {
          this.byCategoryAndSource.set(key, { ...entry, module_id: plan.module_id });
        }
      }
    }
  }

  private key(category: ResourceCategory, sourcePath: string): string {
    return `${category}:${sourcePath}`;
  }

  resolve(category: ResourceCategory, entry: InventoryResourceEntry): string {
    const resource = this.byCategoryAndSource.get(this.key(category, entry.source_path));
    if (!resource) {
      throw new Error(`missing module resource for ${category}:${entry.id} (${entry.source_path})`);
    }
    // T12: the host package is a PROJECTION of the live surface (KTD28). The
    // renderer reads the authored file itself — there is no mirror to go stale.
    const abs = path.join(this.root, resource.source_path);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      throw new Error(`projected surface file is missing for ${category}:${entry.id}: ${abs}`);
    }
    return abs;
  }

  copy(category: ResourceCategory, entry: InventoryResourceEntry, destAbs: string): void {
    if (!copyFileEnsured(this.resolve(category, entry), destAbs)) {
      throw new Error(`failed to copy module resource for ${category}:${entry.id}`);
    }
  }

  /**
   * RV-1/RV-2: every tracked source_path for a category, including skill
   * companion siblings (quality-mechanics.md, loop-mechanics.md, evals.json, …)
   * that are NOT standalone inventory entries. The render iterates this so host
   * packages ship a skill's progressive-disclosure references, not just SKILL.md.
   * Sorted for deterministic render order.
   */
  sourcePathsForCategory(category: ResourceCategory): string[] {
    const prefix = `${category}:`;
    const out: string[] = [];
    for (const [key, resource] of this.byCategoryAndSource) {
      if (key.startsWith(prefix)) out.push(resource.source_path);
    }
    return out.sort();
  }

  /** Copy a tracked resource addressed by its source_path to destAbs. */
  copyBySourcePath(category: ResourceCategory, sourcePath: string, destAbs: string): void {
    const resource = this.byCategoryAndSource.get(this.key(category, sourcePath));
    if (!resource) {
      throw new Error(`missing module resource for ${category}:${sourcePath}`);
    }
    const abs = path.join(this.root, resource.source_path);
    if (!copyFileEnsured(abs, destAbs)) {
      throw new Error(`failed to copy module resource for ${category}:${sourcePath}`);
    }
  }
}

export function loadModuleResourceResolver(root: string): ModuleResourceResolver {
  return new ModuleResourceResolver(root, buildModuleResourcePlan(root));
}
/** Recursively copy a directory, skipping node_modules and ALL symlinks (incl. the
 *  root itself — never follow a symlinked dir: it could escape the source tree or
 *  cycle). Returns false if src is absent or is a symlink/non-directory. */
function copyDirExcludingNodeModules(srcDir: string, destDir: string): boolean {
  let rootStat: fs.Stats;
  try {
    rootStat = fs.lstatSync(srcDir);
  } catch {
    return false;
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return false;
  for (const name of fs.readdirSync(srcDir)) {
    if (name === "node_modules") continue;
    const s = path.join(srcDir, name);
    const d = path.join(destDir, name);
    // lstat (not stat): never FOLLOW a symlink — skip it. A symlinked dir could
    // escape the source tree or introduce a copy cycle.
    const st = fs.lstatSync(s);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) copyDirExcludingNodeModules(s, d);
    else {
      fs.mkdirSync(path.dirname(d), { recursive: true });
      fs.copyFileSync(s, d);
    }
  }
  return true;
}
const stableJson = (v: unknown): string => JSON.stringify(v, null, 2) + "\n";

/**
 * KTD28: a host package is a projection, never a copy of the domain tree. Two
 * parts of src/ ship, and only these:
 *   - src/surfaces/** — runtime DATA (class graphs, prompt dialects);
 *   - the module ownership manifests (<tree>/modules/<id>.manifest.json), which
 *     the shipped activated-host-conformance worker reads in place
 *     (--module-boundary-root). JSON only, at their source paths.
 * No src/domains TypeScript ships: every CLI a surface spawns is compiled Node
 * under runtime/ (KTD11), so nothing on the user path imports a domain file.
 */
function copyModuleRuntime(root: string, dest: string): void {
  fs.writeFileSync(path.join(dest, "guild.inventory.json"), serializeInventory(buildInventory(root)));
  copyDirExcludingNodeModules(path.join(root, "src", "surfaces"), path.join(dest, "src", "surfaces"));
  for (const { path: abs } of moduleManifestFiles(root)) {
    const to = path.join(dest, path.relative(root, abs));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(abs, to);
  }
}

const TS_SOURCE = /\.(ts|tsx|mts|cts)$/;

/**
 * KTD28/KTD11: a package ships compiled Node, never authoring TypeScript. Every
 * CLI a shipped surface spawns is a `runtime/scripts/*.js` bundle (copied by
 * copyCompiledRuntime); the only other script artifact is the compiled
 * activated-host conformance CLI.
 */
function copyScriptRuntime(root: string, dest: string): void {
  copyFileRequired(
    path.join(root, "scripts", "dist", "activated-host-conformance.js"),
    path.join(dest, "scripts", "dist", "activated-host-conformance.js"),
    "scripts/dist/activated-host-conformance.js",
  );
}

/**
 * The inventory's script entries a package carries: the compiled hook CLI bundles
 * (`hooks/dist/*.js` a command shells out to). Authoring `scripts/**.ts` stay in
 * the repo; their spawnable form is the compiled runtime.
 */
function copyShippedScripts(inv: GuildInventoryV1, dest: string, resources: ModuleResourceResolver): void {
  for (const s of inv.scripts) {
    if (TS_SOURCE.test(s.source_path)) continue;
    resources.copy("scripts", s, path.join(dest, s.source_path));
  }
}

/**
 * The script surface a package exposes, for the SC-2 equivalence: the compiled
 * `runtime/scripts/*.js` ids plus the hook CLI bundles. Computed the same way for
 * the committed tree and a generated package, so equivalence compares the
 * spawnable surface, not the authoring TypeScript.
 */
export function shippedScriptRefs(root: string, inv: Pick<GuildInventoryV1, "scripts">): string[] {
  const dir = path.join(root, "runtime", "scripts");
  const compiled = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((f) => f.endsWith(".js")).map((f) => `runtime/scripts/${f.replace(/\.js$/, "")}`)
    : [];
  const bundles = inv.scripts
    .filter((s) => !TS_SOURCE.test(s.source_path) && fs.existsSync(path.join(root, s.source_path)))
    .map((s) => s.id);
  return [...compiled, ...bundles].sort();
}

// ---------------------------------------------------------------------------
// inventory → neutral manifest
// ---------------------------------------------------------------------------

/**
 * Map guild.inventory.v1 to the neutral GuildPluginManifest both renderers
 * consume. Skills become Claude-shaped tier-directory globs; commands/agents
 * become file-path lists; mcp/hooks pass through.
 */
export function toNeutralManifest(inv: GuildInventoryV1): GuildPluginManifest {
  // KTD59 — the glob is the CLOSED list of indexed assembler DIRECTORIES, one
  // entry per skill the module manifests marked `owns.indexed_skills`.
  //
  // TRAP this replaced: emitting `./skills/<tier>/` per distinct tier made the
  // manifest a tier glob, so every sibling under an indexed skill's tier — L3
  // chapters, the specialist starter recipes, the playbooks tree — was re-indexed
  // the moment this render ran. `sync:claude-install` then overwrote a correct
  // hand-written manifest with the wrong one and reported "matches" (T03 fix-r0).
  // Per-skill directories make the render reproduce the closed list instead.
  const skillDirs = [
    ...new Set(
      inv.skills
        .filter((s) => s.indexed === true)
        .map((s) => `./${s.source_path.replace(/\/SKILL(\.src)?\.md$/, "")}/`)
    ),
  ].sort();
  if (skillDirs.length === 0) {
    throw new Error(
      "build-host-packages: guild.inventory.json marks no skill `indexed: true` — refusing " +
        "to render a manifest with an empty skills glob (rebuild the inventory: the marker " +
        "comes from owns.indexed_skills in the module manifests)"
    );
  }

  const m: GuildPluginManifest = {
    name: inv.manifest.name,
    version: inv.manifest.version,
    description: inv.manifest.description,
    skills: skillDirs,
    ...(inv.manifest.homepage !== undefined ? { homepage: inv.manifest.homepage } : {}),
    ...(inv.manifest.repository !== undefined ? { repository: inv.manifest.repository } : {}),
    ...(inv.manifest.author !== undefined ? { author: inv.manifest.author } : {}),
    ...(inv.manifest.license !== undefined ? { license: inv.manifest.license } : {}),
    ...(inv.manifest.keywords !== undefined ? { keywords: inv.manifest.keywords } : {}),
    commands: inv.commands.map((c) => `./${c.source_path}`).sort(),
    agents: inv.agents.map((a) => `./${a.source_path}`).sort(),
    mcpServers: inv.mcp_servers.map((s) => {
      const e: NeutralMcpServerEntry = { id: s.id, transport: s.transport };
      if (s.command !== undefined) e.command = s.command;
      if (s.args !== undefined) e.args = s.args;
      if (s.url !== undefined) e.url = s.url;
      if (s.description !== undefined) e.description = s.description;
      return e;
    }),
    hooks: inv.hooks.map((h) => {
      const e: NeutralHookEntry = { event: h.event, script: h.source_path };
      if (h.matcher !== undefined) e.matcher = h.matcher;
      return e;
    }),
  };
  return m;
}

/**
 * Where the Guild skill tree is exposed inside every non-Claude/non-Codex-plugin
 * package (agents, Pi, Antigravity, the 4 wrapped-CLI hosts) — the SAME path
 * `exposeGuildSkillTree` copies skills into. Single-sourced (audit fix: this used
 * to be a literal repeated at each copy call site AND independently assumed by
 * each renderer's Claude-shaped `./skills/<tier>/` passthrough, so the copy path
 * and the rendered manifest path could drift without either side noticing).
 */
export const AGENTS_SKILL_ROOT = ".agents/skills/guild";
export const CODEX_NATIVE_SKILL_ROOT = "skills";

// ---------------------------------------------------------------------------
// LogicalPackage loader (committed plugin tree OR generated dist/claude-code)
// ---------------------------------------------------------------------------

/**
 * Read a Claude tree at `root` into the layout-independent LogicalPackage shape
 * the SC-2 equivalence check compares. Enumeration reuses discoverSurfaces() so
 * the committed and generated sides apply identical id-derivation — equivalence
 * compares like-for-like, never a divergent scan.
 */
export function loadLogicalPackage(root: string): LogicalPackage {
  const d = discoverSurfaces(root);
  const idMap = (list: Array<{ id: string; source_path: string }>): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const e of list) out[e.id] = readText(path.join(root, e.source_path));
    return out;
  };
  const hooksJsonPath = path.join(root, "hooks", "hooks.json");
  const bootstrapPath = path.join(root, "hooks", "bootstrap.sh");
  const mcpPath = path.join(root, ".mcp.json");
  return {
    manifest: readJson(path.join(root, ".claude-plugin", "plugin.json")),
    commands: idMap(d.commands),
    skills: idMap(d.skills),
    agents: idMap(d.agents),
    hooks_json: fs.existsSync(hooksJsonPath) ? readJson(hooksJsonPath) : {},
    bootstrap_sh: fs.existsSync(bootstrapPath) ? readText(bootstrapPath) : "",
    mcp_json: fs.existsSync(mcpPath) ? readJson(mcpPath) : {},
    script_refs: shippedScriptRefs(root, d),
  };
}

function expectedSurfaces(inv: GuildInventoryV1, root: string): ExpectedSurfaces {
  return {
    commands: inv.commands.map((c) => c.id),
    skills: inv.skills.map((s) => s.id),
    agents: inv.agents.map((a) => a.id),
    script_refs: shippedScriptRefs(root, inv),
  };
}

// ---------------------------------------------------------------------------
// Tree writers
// ---------------------------------------------------------------------------

/** Copy `src` to `dest` or throw — for files a package render must never silently omit. */
function copyFileRequired(srcAbs: string, destAbs: string, label: string): void {
  if (!copyFileEnsured(srcAbs, destAbs)) {
    throw new Error(`required file missing from source tree, cannot render package: ${label} (${srcAbs})`);
  }
}

/**
 * Standalone hook-adjacent CLI entrypoints (HK-03-shaped): NOT a Claude
 * hook-event binding, but a documented CLI a skill body invokes directly via
 * `npx tsx .../hooks/<name>.ts` (e.g. skills/meta/learning-checkpoint/SKILL.md
 * step 7.5 → hooks/emit-learning-checkpoint.ts). Skill bodies are host-neutral
 * and resolve `${GUILD_PLUGIN_ROOT}` against each host's OWN package root, so
 * every host package that exposes the Guild skill tree must carry these files
 * too, not just the Claude tree. `npx tsx` runs the .ts SOURCE (not a bundle),
 * so the raw file is required; the compiled dist/*.js ships alongside for
 * parity with every other hooks/dist/*.js bundle.
 *
 * Issue #55: hooks/emit-learning-checkpoint.ts was documented but shipped in
 * NO host package — this list + copyStandaloneHookEntrypoints is the fix, and
 * scripts/check-entrypoint-packaging.ts is the CI rail that keeps it from
 * drifting again.
 */
const STANDALONE_HOOK_CLI_ENTRYPOINTS: ReadonlyArray<{ ts: string; js: string }> = [
  { ts: path.join("hooks", "emit-learning-checkpoint.ts"), js: path.join("hooks", "dist", "emit-learning-checkpoint.js") },
  // Every hooks/dist entry, that one included, is a thin file into this bundle.
  { ts: path.join("hooks", "guild-hook.ts"), js: path.join("hooks", "dist", "guild-hook.js") },
];

/** Ship every standalone hook CLI entrypoint into a rendered package tree. Fails CLOSED. */
function copyStandaloneHookEntrypoints(root: string, dest: string): void {
  for (const e of STANDALONE_HOOK_CLI_ENTRYPOINTS) {
    copyFileRequired(path.join(root, e.js), path.join(dest, e.js), e.js);
  }
}

/** Files under hooks/ to copy into the Claude tree (every existing hook script + the two equivalence surfaces). */
function copyClaudeHooks(root: string, dest: string, inv: GuildInventoryV1, resources: ModuleResourceResolver): void {
  copyFileEnsured(path.join(root, "hooks", "hooks.json"), path.join(dest, "hooks", "hooks.json"));
  copyFileEnsured(path.join(root, "hooks", "bootstrap.sh"), path.join(dest, "hooks", "bootstrap.sh"));
  copyFileEnsured(path.join(root, "hooks", "check-skill-coverage.sh"), path.join(dest, "hooks", "check-skill-coverage.sh"));
  // hooks.json launches every event through this script.
  copyFileRequired(path.join(root, "hooks", "guild-hook.sh"), path.join(dest, "hooks", "guild-hook.sh"), "hooks/guild-hook.sh");
  for (const h of inv.hooks) {
    resources.copy("hooks", h, path.join(dest, h.source_path));
  }
  copyStandaloneHookEntrypoints(root, dest);
  // Every hooks/dist/<hook>.js is a thin entry into this one bundle.
  copyFileRequired(
    path.join(root, "hooks", "dist", "guild-hook.js"),
    path.join(dest, "hooks", "dist", "guild-hook.js"),
    "hooks/dist/guild-hook.js"
  );
  // The file the launcher runs: it starts the bundle for one event.
  copyFileRequired(
    path.join(root, "hooks", "dist", "guild-hook-entry.js"),
    path.join(dest, "hooks", "dist", "guild-hook-entry.js"),
    "hooks/dist/guild-hook-entry.js"
  );
}

/**
 * Ship the read-only template feedstock (machinery-vs-template-library ADR):
 * templates/specialists/*.md (the 15 domain specialist TYPE templates
 * roster-resolve `mint` instantiates into a project's .guild/agents/) plus the
 * agent/skill skeletons and product templates create-specialist/create-skill/
 * product-template cite. Every installable host package carries the full
 * templates/ tree — minting is host-neutral.
 */
/**
 * The committed compile graph (KTD7): `runtime/guild-mcp.js`, `runtime/scripts/*.js`,
 * and `runtime/mcp-descriptions.pins.json`.
 *
 * Every manifest this builder writes points MCP startup at
 * `${CLAUDE_PLUGIN_ROOT}/runtime/guild-mcp.js`, and hooks/bootstrap.sh spawns
 * `runtime/scripts/*.js` and now FAILS CLOSED when they are absent. A package
 * without this directory installs a Guild whose MCP servers cannot start and whose
 * SessionStart refuses — and no checkout-only test would notice, because the repo
 * always has the files (codex G-lane r1). Any host package that copies
 * `mcp-servers/` must copy this too.
 */
function copyCompiledRuntime(root: string, dest: string): void {
  const src = path.join(root, "runtime");
  if (!fs.existsSync(src)) {
    throw new Error(
      "build-host-packages: runtime/ is missing — the compile graph is not built. " +
        "Run `bun run compile` before packaging (KTD7/KTD10).",
    );
  }
  copyDirExcludingNodeModules(src, path.join(dest, "runtime"));
}

function copyTemplates(root: string, dest: string): void {
  copyDirExcludingNodeModules(path.join(root, "templates"), path.join(dest, "templates"));
}

export function writeClaudeTree(
  root: string,
  inv: GuildInventoryV1,
  distRoot: string,
  generatedAt: string,
  resourceResolver?: ModuleResourceResolver
): string {
  const dest = path.join(distRoot, "claude-code");
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);

  const manifest = renderClaudePluginPackage(toNeutralManifest(inv), { renderedAt: generatedAt });
  writeFileEnsured(path.join(dest, ".claude-plugin", "plugin.json"), stableJson(manifest));
  writeFileEnsured(
    path.join(dest, ".claude-plugin", "marketplace.json"),
    stableJson(renderClaudeMarketplacePackage(toNeutralManifest(inv), { renderedAt: generatedAt }))
  );

  // Full-tree body copy from module-owned resources, preserving host-facing paths.
  for (const e of inv.commands) resources.copy("commands", e, path.join(dest, e.source_path));
  // RV-1/RV-2: ship SKILL.md AND every tracked companion sibling (loaded-on-demand
  // reference files + evals.json), addressed by source_path so the references a
  // skill points to are present on the host.
  for (const sp of resources.sourcePathsForCategory("skills")) {
    resources.copyBySourcePath("skills", sp, path.join(dest, sp));
  }
  for (const e of inv.agents) resources.copy("agents", e, path.join(dest, e.source_path));
  copyShippedScripts(inv, dest, resources);
  copyClaudeHooks(root, dest, inv, resources);
  if (inv.mcp_servers.length > 0) {
    resources.copy("mcp_servers", inv.mcp_servers[0], path.join(dest, ".mcp.json"));
  } else {
    copyFileEnsured(path.join(root, ".mcp.json"), path.join(dest, ".mcp.json"));
  }
  copyFileEnsured(path.join(root, "AGENTS.md"), path.join(dest, "AGENTS.md"));
  copyFileEnsured(path.join(root, "CLAUDE.md"), path.join(dest, "CLAUDE.md"));
  copyScriptRuntime(root, dest);
  // .mcp.json starts runtime/guild-mcp.js; the compiled graph carries it (KTD3).
  copyCompiledRuntime(root, dest);
  copyTemplates(root, dest);
  copyModuleRuntime(root, dest);
  writeLauncher(root, dest, "claude");
  return dest;
}

// The committed root manifests a LIVE install reads straight out of the repo.
// Two are Claude's; the third is Codex's, needed because a `codex plugin
// marketplace add <owner/repo> --ref <ref>` install materializes THE REPO as the
// payload (issue #114 — see renderCodexGitInstallManifest for the full rationale).
// All are rendered from the canonical version and gated against hand-edits.
const CLAUDE_INSTALL_SURFACE_FILES = [
  ".claude-plugin/plugin.json",
  ".claude-plugin/marketplace.json",
  ".codex-plugin/plugin.json",
] as const;

type ClaudeInstallSurfacePath = (typeof CLAUDE_INSTALL_SURFACE_FILES)[number];

export interface ClaudeInstallSurfaceCheck {
  ok: boolean;
  stale: Array<{ path: ClaudeInstallSurfacePath; reason: string }>;
}

function renderClaudeInstallSurface(inv: GuildInventoryV1, generatedAt: string): Record<ClaudeInstallSurfacePath, string> {
  const neutral = toNeutralManifest(inv);
  return {
    ".claude-plugin/plugin.json": stableJson(renderClaudePluginPackage(neutral, { renderedAt: generatedAt })),
    ".claude-plugin/marketplace.json": stableJson(renderClaudeMarketplacePackage(neutral, { renderedAt: generatedAt })),
    ".codex-plugin/plugin.json": stableJson(renderCodexGitInstallManifest(neutral, { renderedAt: generatedAt })),
  };
}

export function checkClaudeInstallSurface(
  root: string,
  inv: GuildInventoryV1,
  generatedAt: string
): ClaudeInstallSurfaceCheck {
  const expected = renderClaudeInstallSurface(inv, generatedAt);
  const stale: ClaudeInstallSurfaceCheck["stale"] = [];
  for (const rel of CLAUDE_INSTALL_SURFACE_FILES) {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) {
      stale.push({ path: rel, reason: "missing" });
      continue;
    }
    const actual = readText(abs);
    if (actual !== expected[rel]) {
      stale.push({ path: rel, reason: "content differs from generated module/inventory render" });
    }
  }
  return { ok: stale.length === 0, stale };
}

export function syncClaudeInstallSurface(root: string, inv: GuildInventoryV1, generatedAt: string): void {
  // Fail closed: never publish install metadata that names a surface file the
  // projector cannot read (the inventory is stale, or the file was removed).
  const resources = loadModuleResourceResolver(root);
  for (const category of OWNED_INVENTORY_CATEGORIES) {
    for (const entry of inv[category] as InventoryResourceEntry[]) {
      // A src/runtime/cli entry ships as its compiled bundle (compile --check owns it), not a projected resource.
      if (category === "scripts" && entry.source_path.startsWith("src/runtime/cli/")) continue;
      resources.resolve(category, entry);
    }
  }
  const expected = renderClaudeInstallSurface(inv, generatedAt);
  for (const rel of CLAUDE_INSTALL_SURFACE_FILES) {
    writeFileEnsured(path.join(root, rel), expected[rel]);
  }
}

export function writeCodexTree(
  root: string,
  inv: GuildInventoryV1,
  distRoot: string,
  generatedAt: string,
  resourceResolver?: ModuleResourceResolver
): string {
  const dest = path.join(distRoot, "codex");
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);

  const codexJson = renderCodexPluginJson(toNeutralManifest(inv), { renderedAt: generatedAt });
  writeFileEnsured(path.join(dest, ".codex-plugin", "plugin.json"), stableJson(codexJson));

  // Expose skills (incl. the using-guild bootstrap) through both Codex surfaces:
  // root-level skills/** is the native plugin discovery contract, while the
  // namespaced .agents tree remains the instruction-file/wrapper fallback.
  // RV-1/RV-2: ship SKILL.md AND every tracked companion sibling under the guild
  // skill tree (addressed by source_path), so loaded-on-demand references resolve.
  for (const sp of resources.sourcePathsForCategory("skills")) {
    const underSkills = sp.replace(/^skills\//, "");
    resources.copyBySourcePath("skills", sp, path.join(dest, CODEX_NATIVE_SKILL_ROOT, underSkills));
    resources.copyBySourcePath("skills", sp, path.join(dest, AGENTS_SKILL_ROOT, underSkills));
  }
  // The guild-run CLI and the MCP binary ship compiled (runtime/), so the Codex
  // launcher is self-contained without authoring TypeScript.
  copyShippedScripts(inv, dest, resources);
  copyScriptRuntime(root, dest);
  copyCompiledRuntime(root, dest);
  copyTemplates(root, dest);
  copyStandaloneHookEntrypoints(root, dest);
  writeCodexHookBridge(root, dest, inv, resources);
  copyModuleRuntime(root, dest);
  writeLauncher(root, dest, "codex");
  return dest;
}

/** Emit a Codex marketplace root so `codex plugin marketplace add <dir>` can list/install Guild. */
export function writeCodexMarketplaceTree(codexDir: string, distRoot: string): string {
  const dest = path.join(distRoot, "codex-marketplace");
  rmrf(dest);
  const pluginDest = path.join(dest, "plugins", "guild");
  copyDirExcludingNodeModules(codexDir, pluginDest);
  writeFileEnsured(
    path.join(dest, ".agents", "plugins", "marketplace.json"),
    stableJson({
      name: "guild",
      interface: { displayName: "Guild Stack" },
      plugins: [
        {
          name: "guild",
          source: { source: "local", path: "./plugins/guild" },
          policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
          category: "Developer Tools",
        },
      ],
    })
  );
  return dest;
}

// ---------------------------------------------------------------------------
// P1-L6 — new-host trees (.agents universal, Pi, Antigravity)
// ---------------------------------------------------------------------------

/**
 * Shared exposure for the AGENTS.md-family hosts: the Guild skill tree under
 * `.agents/skills/guild/**` (incl. the using-guild bootstrap) + the bundled guild-run
 * CLI (scripts/) + the stdio MCP runtime. Identical to the Codex skill/script exposure.
 */
function exposeGuildSkillTree(root: string, inv: GuildInventoryV1, dest: string, resources: ModuleResourceResolver): void {
  // RV-1/RV-2: ship SKILL.md AND every tracked companion sibling under the guild
  // skill tree (addressed by source_path), so loaded-on-demand references resolve.
  for (const sp of resources.sourcePathsForCategory("skills")) {
    const underSkills = sp.replace(/^skills\//, "");
    resources.copyBySourcePath("skills", sp, path.join(dest, AGENTS_SKILL_ROOT, underSkills));
  }
  copyShippedScripts(inv, dest, resources);
  copyScriptRuntime(root, dest);
  copyCompiledRuntime(root, dest);
  copyTemplates(root, dest);
  copyStandaloneHookEntrypoints(root, dest);
  copyModuleRuntime(root, dest);
}

/** Emit the universal `.agents` package: AGENTS.md + skill tree + CLI + launcher. */
export function writeAgentsTree(
  root: string,
  inv: GuildInventoryV1,
  distRoot: string,
  generatedAt: string,
  resourceResolver?: ModuleResourceResolver
): string {
  const dest = path.join(distRoot, "agents");
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);
  const pkg = renderAgentsPackage(toNeutralManifest(inv), { renderedAt: generatedAt }, AGENTS_SKILL_ROOT);
  writeFileEnsured(path.join(dest, "AGENTS.md"), pkg.agents_md);
  exposeGuildSkillTree(root, inv, dest, resources);
  // The AGENTS.md preamble instructs a session-start update check — ship the
  // binary it names, or the instruction dies with ERR_MODULE_NOT_FOUND (the
  // issue-#55 defect class). This is the G4 staleness fallback for the four
  // file-surface hosts (agents-file/kiro/qoder/trae), which have no hook
  // events for the signal to ride (xhrd-wi-04).
  copyFileRequired(
    path.join(root, "hooks", "dist", "update-check.js"),
    path.join(dest, "hooks", "dist", "update-check.js"),
    "hooks/dist/update-check.js"
  );
  // update-check.js is a thin entry: the hook bundle it requires ships with it.
  copyFileRequired(
    path.join(root, "hooks", "dist", "guild-hook.js"),
    path.join(dest, "hooks", "dist", "guild-hook.js"),
    "hooks/dist/guild-hook.js"
  );
  writeLauncher(root, dest, "agents");
  return dest;
}

/** Emit the Pi package: pi manifest + skill tree + CLI + launcher. */
export function writePiTree(
  root: string,
  inv: GuildInventoryV1,
  distRoot: string,
  generatedAt: string,
  resourceResolver?: ModuleResourceResolver
): string {
  const dest = path.join(distRoot, "pi");
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);
  const manifest = renderPiManifest(toNeutralManifest(inv), { renderedAt: generatedAt }, {
    agentsSkillRoot: AGENTS_SKILL_ROOT,
    provenance: HOST_REGISTRY_ROWS["pi-cli"].provenance,
  });
  writeFileEnsured(path.join(dest, "pi-manifest.json"), stableJson(manifest));
  exposeGuildSkillTree(root, inv, dest, resources);
  writeLauncher(root, dest, "pi");
  writeHookRuntime(root, dest, inv, resources, "pi-extension");
  writeFileEnsured(path.join(dest, "extensions", "guild.js"), PI_EXTENSION_FILE);
  return dest;
}

/** Emit the Antigravity package: antigravity manifest + skill tree + CLI + launcher. */
export function writeAntigravityTree(
  root: string,
  inv: GuildInventoryV1,
  distRoot: string,
  generatedAt: string,
  resourceResolver?: ModuleResourceResolver
): string {
  const dest = path.join(distRoot, "antigravity");
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);
  const manifest = renderAntigravityManifest(toNeutralManifest(inv), { renderedAt: generatedAt }, {
    agentsSkillRoot: AGENTS_SKILL_ROOT,
    provenance: HOST_REGISTRY_ROWS["antigravity-cli"].provenance,
  });
  writeFileEnsured(path.join(dest, "antigravity-manifest.json"), stableJson(manifest));
  writeFileEnsured(path.join(dest, "plugin.json"), stableJson(manifest));
  exposeGuildSkillTree(root, inv, dest, resources);
  writeAntigravityHooks(root, dest, inv, resources);
  writeLauncher(root, dest, "antigravity");
  return dest;
}

// ---------------------------------------------------------------------------
// verified-multi-host-support L0 — new-CLI host trees (shared renderer base)
// ---------------------------------------------------------------------------

/**
 * The 4 new-CLI installable hosts (ADR §1.1/§2.3). Each renders on the ONE shared
 * wrapped-CLI renderer base (renderWrappedCliPackage, AC-PKG-3) — NOT a per-host
 * copy. IDE hosts (kiro/qoder/trae) are ABSENT here: they dereference the agents-file
 * renderer via adapter_binding (no per-host package tree).
 */
const NEW_CLI_HOST_IDS = ["cursor", "github-copilot", "opencode", "rovo-dev"] as const;
type NewCliHostId = (typeof NEW_CLI_HOST_IDS)[number];

/** The Guild skill-tree root inside a wrapped-CLI package (L2 packaging contract). */
/** The 11th-concern guild-run launcher path shipped in every package (AC-BOOT-1). */
const GUILD_RUN_LAUNCHER = "bin/guild-run";

/**
 * Build the WrappedCliRenderSpec for a new-CLI host from its L1 registry row. The
 * schema_version is the row's own capabilities.package.manifest_format (e.g.
 * "cursor-package") — the renderer stays PURE and the host fact comes from the row.
 * `provenance` is read off the SAME row (audit fix: previously hardcoded "inferred"
 * inside the renderer, decoupled from the registry fact it claims to reflect).
 */
function wrappedCliSpec(hostId: NewCliHostId | Slice3RowHost): {
  hostId: string;
  schemaVersion: string;
  agentsSkillRoot: string;
  launcher: string;
  provenance: "verified" | "inferred";
} {
  const row = HOST_REGISTRY_ROWS[hostId];
  return {
    hostId: row.host_id,
    schemaVersion: row.capabilities.package.manifest_format,
    agentsSkillRoot: AGENTS_SKILL_ROOT,
    launcher: GUILD_RUN_LAUNCHER,
    provenance: row.provenance,
  };
}

/**
 * Emit a new-CLI package: the shared wrapped-CLI manifest (`<host>-manifest.json`) +
 * the Guild skill tree under .agents/skills/guild/** + the bundled guild-run CLI +
 * the bin/guild-run launcher (the 11th concern). The manifest schema_version =
 * capabilities.package.manifest_format so verify can find it deterministically. R1:
 * the tree existing is NEVER support — installability stays "target".
 */
export function writeNewCliTree(
  root: string,
  inv: GuildInventoryV1,
  distRoot: string,
  generatedAt: string,
  hostId: NewCliHostId,
  resourceResolver?: ModuleResourceResolver
): string {
  const dest = path.join(distRoot, hostId);
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);
  const manifest = renderWrappedCliPackage(
    toNeutralManifest(inv),
    { renderedAt: generatedAt },
    wrappedCliSpec(hostId)
  );
  writeFileEnsured(path.join(dest, `${hostId}-manifest.json`), stableJson(manifest));
  exposeGuildSkillTree(root, inv, dest, resources);
  writeLauncher(root, dest, hostId);
  if (hostId === "opencode") writeHookRuntime(root, dest, inv, resources, "opencode-plugin");
  if (hostId === "cursor") writeHookRuntime(root, dest, inv, resources, null);
  return dest;
}

// ---------------------------------------------------------------------------
// 3.4.0 Hosts and installer, third slice: Gemini CLI, Qwen Code, Factory Droid,
// Goose, Cline, Amp, Devin Desktop, and the Claude cloud package.
// ---------------------------------------------------------------------------

/** Package trees added in the third slice. Aider installs the universal agents package. */
export const SLICE3_TREES = Object.freeze(["amp", "claude-code-cloud", "cline", "devin", "factory-droid", "gemini", "goose", "qwen"] as const);
type Slice3RowHost = "cline" | "amp" | "devin-desktop";

/** One hook command: the package's hook entry for a Guild event, with the host's codec. */
export function slice3EntryCommand(rootVar: string, event: string, host: string): string {
  return `node "${rootVar}/hooks/dist/guild-hook-entry.js" ${event} --host ${host}`;
}

type HookGroups = Record<string, Array<{ matcher?: string; hooks: Array<{ type: "command"; command: string }> }>>;

function hookGroups(events: Readonly<Record<string, string>>, rootVar: string, host: string, toolMatcher: string | null): HookGroups {
  const out: HookGroups = {};
  for (const [hostEvent, guildEvent] of Object.entries(events)) {
    const group: { matcher?: string; hooks: Array<{ type: "command"; command: string }> } = { hooks: [{ type: "command", command: slice3EntryCommand(rootVar, guildEvent, host) }] };
    if (toolMatcher !== null && (guildEvent === "PreToolUse" || guildEvent === "PostToolUse")) group.matcher = toolMatcher;
    out[hostEvent] = [group];
  }
  return out;
}

/**
 * Gemini CLI event -> Guild event (src/adapters/gemini/map.json). PreCompress is
 * left out: gemini 0.71.1 fires it before every model request, not only before a compression.
 */
export const GEMINI_HOOK_EVENTS: Readonly<Record<string, string>> = Object.freeze({
  SessionStart: "SessionStart",
  BeforeAgent: "UserPromptSubmit",
  BeforeTool: "PreToolUse",
  AfterTool: "PostToolUse",
  AfterAgent: "Stop",
  SessionEnd: "SessionEnd",
});
/** Qwen Code and Factory Droid fire Claude's event names. */
export const CLAUDE_NAMED_HOOK_EVENTS: Readonly<Record<string, string>> = Object.freeze({
  SessionStart: "SessionStart",
  UserPromptSubmit: "UserPromptSubmit",
  PreToolUse: "PreToolUse",
  PostToolUse: "PostToolUse",
  PreCompact: "PreCompact",
  Stop: "Stop",
  SessionEnd: "SessionEnd",
});
/** Goose (Open Plugins hooks) events Guild registers. */
export const GOOSE_HOOK_EVENTS: Readonly<Record<string, string>> = Object.freeze({
  SessionStart: "SessionStart",
  UserPromptSubmit: "UserPromptSubmit",
  PreToolUse: "PreToolUse",
  PostToolUse: "PostToolUse",
  Stop: "Stop",
  SessionEnd: "SessionEnd",
});

export function renderGeminiHooks(): { hooks: HookGroups } {
  return { hooks: hookGroups(GEMINI_HOOK_EVENTS, "${extensionPath}", "gemini", ".*") };
}
export function renderQwenHooks(): { hooks: HookGroups } {
  // Qwen 0.29.4 substitutes only ${CLAUDE_PLUGIN_ROOT} in extension hook commands, not ${extensionPath}.
  return { hooks: hookGroups(CLAUDE_NAMED_HOOK_EVENTS, "${CLAUDE_PLUGIN_ROOT}", "qwen", "") };
}
export function renderFactoryHooks(): { hooks: HookGroups } {
  return { hooks: hookGroups(CLAUDE_NAMED_HOOK_EVENTS, "${DROID_PLUGIN_ROOT}", "factory", "*") };
}
export function renderGooseHooks(): { hooks: HookGroups } {
  return { hooks: hookGroups(GOOSE_HOOK_EVENTS, "${PLUGIN_ROOT}", "goose", null) };
}

/** The two Guild MCP servers, started from the package by its host's root variable. */
export function slice3McpServers(rootVar: string): Record<string, { command: string; args: string[] }> {
  return {
    "guild-knowledge": { command: "node", args: [`${rootVar}/runtime/guild-mcp.js`, "wiki"] },
    "guild-telemetry": { command: "node", args: [`${rootVar}/runtime/guild-mcp.js`, "trace"] },
  };
}

/** What every third-slice package carries: AGENTS.md, the Guild skill tree, the CLI, the launcher and the hook runtime. */
function writeHookHostBase(
  root: string,
  inv: GuildInventoryV1,
  dest: string,
  generatedAt: string,
  resources: ModuleResourceResolver,
  launcherHost: string,
  shim: "cline-plugin" | "amp-plugin" | null,
): void {
  const pkg = renderAgentsPackage(toNeutralManifest(inv), { renderedAt: generatedAt }, AGENTS_SKILL_ROOT);
  writeFileEnsured(path.join(dest, "AGENTS.md"), pkg.agents_md);
  exposeGuildSkillTree(root, inv, dest, resources);
  writeHookRuntime(root, dest, inv, resources, shim);
  writeLauncher(root, dest, launcherHost);
}

/** Skills at skills/<name>/SKILL.md, the layout Gemini, Qwen and Droid extensions read. */
function writeFlatSkills(dest: string, inv: GuildInventoryV1, generatedAt: string, resources: ModuleResourceResolver): void {
  const manifest = renderClaudePluginPackage(toNeutralManifest(inv), { renderedAt: generatedAt });
  for (const sp of resources.sourcePathsForCategory("skills")) resources.copyBySourcePath("skills", sp, path.join(dest, sp));
  writeCopilotFlatSkills(dest, (manifest.skills ?? []) as string[]);
}

/**
 * Gemini CLI and Qwen Code extensions: `<host>-extension.json` (name guild, the MCP
 * servers, the context file), hooks/hooks.json, and flat skills. Installed with
 * `gemini|qwen extensions install <dir> --consent`, which copies the folder.
 */
export function writeExtensionTree(
  root: string,
  inv: GuildInventoryV1,
  distRoot: string,
  generatedAt: string,
  host: "gemini" | "qwen",
  resourceResolver?: ModuleResourceResolver,
): string {
  const dest = path.join(distRoot, host);
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);
  writeHookHostBase(root, inv, dest, generatedAt, resources, host === "gemini" ? "gemini-cli" : "qwen-code", null);
  const contextFile = host === "gemini" ? "GEMINI.md" : "QWEN.md";
  copyFileRequired(path.join(dest, "AGENTS.md"), path.join(dest, contextFile), contextFile);
  const neutral = toNeutralManifest(inv);
  writeFileEnsured(
    path.join(dest, `${host}-extension.json`),
    stableJson({ name: "guild", version: neutral.version, description: neutral.description, contextFileName: contextFile, mcpServers: slice3McpServers("${extensionPath}") }),
  );
  writeFileEnsured(path.join(dest, "hooks", "hooks.json"), stableJson(host === "gemini" ? renderGeminiHooks() : renderQwenHooks()));
  writeFlatSkills(dest, inv, generatedAt, resources);
  return dest;
}

/**
 * Factory Droid: a plugin in Droid's own layout (.factory-plugin/plugin.json and a
 * local marketplace), hooks/hooks.json on `--host factory`, mcp.json and flat skills.
 */
export function writeFactoryTree(root: string, inv: GuildInventoryV1, distRoot: string, generatedAt: string, resourceResolver?: ModuleResourceResolver): string {
  const dest = path.join(distRoot, "factory-droid");
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);
  writeHookHostBase(root, inv, dest, generatedAt, resources, "factory-droid", null);
  const neutral = toNeutralManifest(inv);
  writeFileEnsured(path.join(dest, ".factory-plugin", "plugin.json"), stableJson({ name: "guild", version: neutral.version, description: neutral.description }));
  writeFileEnsured(
    path.join(dest, ".factory-plugin", "marketplace.json"),
    stableJson({ name: "guild", owner: { name: "Guild" }, plugins: [{ name: "guild", source: "./", description: neutral.description, version: neutral.version }] }),
  );
  writeFileEnsured(path.join(dest, "hooks", "hooks.json"), stableJson(renderFactoryHooks()));
  writeFileEnsured(path.join(dest, "mcp.json"), stableJson({ mcpServers: slice3McpServers("${DROID_PLUGIN_ROOT}") }));
  writeFlatSkills(dest, inv, generatedAt, resources);
  return dest;
}

/** Goose: an Open Plugins folder (plugin.json, hooks/hooks.json) the installer copies to ~/.agents/plugins/guild. */
export function writeGooseTree(root: string, inv: GuildInventoryV1, distRoot: string, generatedAt: string, resourceResolver?: ModuleResourceResolver): string {
  const dest = path.join(distRoot, "goose");
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);
  writeHookHostBase(root, inv, dest, generatedAt, resources, "goose", null);
  const neutral = toNeutralManifest(inv);
  writeFileEnsured(path.join(dest, "plugin.json"), stableJson({ name: "guild", version: neutral.version, description: neutral.description }));
  writeFileEnsured(path.join(dest, "hooks", "hooks.json"), stableJson(renderGooseHooks()));
  return dest;
}

/**
 * Cline, Amp and Devin Desktop: the hook runtime plus a wrapped-CLI manifest. The
 * installer writes the host's registration (a plugin file or a hooks entry) that
 * points into the installed copy of this folder.
 */
export function writeShimHostTree(
  root: string,
  inv: GuildInventoryV1,
  distRoot: string,
  generatedAt: string,
  tree: "cline" | "amp" | "devin",
  resourceResolver?: ModuleResourceResolver,
): string {
  const dest = path.join(distRoot, tree);
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);
  const hostId: Slice3RowHost = tree === "devin" ? "devin-desktop" : tree;
  writeHookHostBase(root, inv, dest, generatedAt, resources, hostId, tree === "devin" ? null : `${tree}-plugin`);
  writeFileEnsured(
    path.join(dest, `${tree}-manifest.json`),
    stableJson(renderWrappedCliPackage(toNeutralManifest(inv), { renderedAt: generatedAt }, wrappedCliSpec(hostId))),
  );
  return dest;
}

/**
 * The Claude cloud package: the Claude Code package without bin/. Cloud sessions
 * and claude.ai refuse a plugin that ships bin/, and they take plugins only
 * through claude.ai, so the installer never installs this one; it is uploaded.
 */
export function writeClaudeCloudTree(claudeDir: string, distRoot: string): string {
  const dest = path.join(distRoot, "claude-code-cloud");
  rmrf(dest);
  fs.cpSync(claudeDir, dest, { recursive: true });
  rmrf(path.join(dest, "bin"));
  return dest;
}

// ---------------------------------------------------------------------------
// GitHub Copilot CLI — a native plugin (3.4.0 Hosts and installer, first slice)
// ---------------------------------------------------------------------------

/**
 * The Claude Code events Copilot CLI fires with Claude-shaped payloads, each
 * observed live (evidence/host-proofs/github-copilot/). Copilot also fires its
 * own camelCase names; Guild registers only these, so one event runs once.
 */
export const COPILOT_HOOK_EVENTS = Object.freeze(["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop"] as const);

/** hooks.json restricted to the Copilot events, every launcher told it runs under Copilot. */
export function renderCopilotHooks(claudeHooks: { hooks: Record<string, unknown[]> }): { hooks: Record<string, unknown[]> } {
  const out: Record<string, unknown[]> = {};
  for (const event of COPILOT_HOOK_EVENTS) {
    const groups = claudeHooks.hooks[event];
    if (!Array.isArray(groups)) throw new Error(`hooks/hooks.json has no ${event} entry for the Copilot package`);
    out[event] = groups.map((g) => {
      const group = g as { matcher?: string; hooks: Array<{ type: string; command: string }> };
      return {
        ...(group.matcher !== undefined ? { matcher: group.matcher } : {}),
        hooks: group.hooks.map((h) => ({ ...h, command: `${h.command} --host copilot` })),
      };
    });
  }
  return { hooks: out };
}

/** A relative path token in a skill body: `./x`, `../x`, or `dir/x.ext`. */
const SKILL_BODY_PATH = /(?<![A-Za-z0-9_\/.:-])((?:\.{1,2}\/)*[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\.(?:md|json|ya?ml|ts|js|mjs|cjs|sh|txt))(?![A-Za-z0-9_\/-])/g;

/**
 * Copilot CLI loads only `skills/<name>/SKILL.md`, ignoring the manifest's skill
 * list, while Guild's assemblers are nested (`skills/knowledge/learn/`). Each
 * indexed assembler gets a flat `skills/<frontmatter name>/SKILL.md`; every
 * relative path in its body that resolves to a shipped file is re-pointed at the
 * nested original, so references, scripts and sibling skills still resolve.
 * Returns the flat directory names written.
 */
export function writeCopilotFlatSkills(dest: string, skillDirs: readonly string[]): string[] {
  const written: string[] = [];
  for (const rel of skillDirs) {
    const nested = path.join(dest, rel);
    const skillFile = path.join(nested, "SKILL.md");
    if (!fs.existsSync(skillFile)) continue; // composed at runtime (using-guild ships SKILL.src.md only)
    if (path.resolve(path.dirname(nested)) === path.resolve(dest, "skills")) continue; // already skills/<name>/
    const body = fs.readFileSync(skillFile, "utf8");
    const name = readScalarField(splitFrontmatter(body).frontmatter ?? "", "name")?.trim();
    if (!name) throw new Error(`${rel}SKILL.md has no frontmatter name`);
    const flat = path.join(dest, "skills", name);
    if (fs.existsSync(flat)) throw new Error(`Copilot flat skill ${name} collides with an existing skills/${name}`);
    const rewritten = body.replace(SKILL_BODY_PATH, (token: string) => {
      const target = path.resolve(nested, token);
      if (!fs.existsSync(target) || !isWithin(canonicalizeRealPath(target), canonicalizeRealPath(dest))) return token;
      return path.relative(flat, target).split(path.sep).join("/");
    });
    writeFileEnsured(path.join(flat, "SKILL.md"), rewritten);
    written.push(name);
  }
  return written;
}

/**
 * Emit the Copilot package: the Claude tree's commands, skills, agents, hooks and
 * runtime, with Copilot's own manifest (`plugin.json` at the root, hooks pointing
 * at hooks/copilot-hooks.json) and a local marketplace (`.github/plugin/`) so
 * `copilot plugin marketplace add <dir>` + `copilot plugin install guild@guild`
 * installs it. Copilot loads a local marketplace in place: the directory must stay.
 * The wrapped-CLI manifest and bin/guild-run stay, so guild-run keeps working.
 */
export function writeCopilotTree(
  root: string,
  inv: GuildInventoryV1,
  distRoot: string,
  generatedAt: string,
  resourceResolver?: ModuleResourceResolver
): string {
  const dest = path.join(distRoot, "github-copilot");
  rmrf(dest);
  const resources = resourceResolver ?? loadModuleResourceResolver(root);
  const neutral = toNeutralManifest(inv);
  const manifest = { ...renderClaudePluginPackage(neutral, { renderedAt: generatedAt }), hooks: "hooks/copilot-hooks.json" };
  writeFileEnsured(path.join(dest, "plugin.json"), stableJson(manifest));
  writeFileEnsured(
    path.join(dest, ".github", "plugin", "marketplace.json"),
    stableJson(renderClaudeMarketplacePackage(neutral, { renderedAt: generatedAt }))
  );
  writeFileEnsured(
    path.join(dest, "github-copilot-manifest.json"),
    stableJson(renderWrappedCliPackage(neutral, { renderedAt: generatedAt }, wrappedCliSpec("github-copilot")))
  );
  for (const e of inv.commands) resources.copy("commands", e, path.join(dest, e.source_path));
  for (const sp of resources.sourcePathsForCategory("skills")) {
    resources.copyBySourcePath("skills", sp, path.join(dest, sp));
  }
  for (const e of inv.agents) resources.copy("agents", e, path.join(dest, e.source_path));
  copyShippedScripts(inv, dest, resources);
  copyClaudeHooks(root, dest, inv, resources);
  writeFileEnsured(
    path.join(dest, "hooks", "copilot-hooks.json"),
    stableJson(renderCopilotHooks(readJson(path.join(root, "hooks", "hooks.json")) as { hooks: Record<string, unknown[]> }))
  );
  if (inv.mcp_servers.length > 0) {
    resources.copy("mcp_servers", inv.mcp_servers[0], path.join(dest, ".mcp.json"));
  } else {
    copyFileEnsured(path.join(root, ".mcp.json"), path.join(dest, ".mcp.json"));
  }
  copyFileEnsured(path.join(root, "AGENTS.md"), path.join(dest, "AGENTS.md"));
  exposeGuildSkillTree(root, inv, dest, resources);
  writeCopilotFlatSkills(dest, (manifest.skills ?? []) as string[]);
  copyScriptRuntime(root, dest);
  copyCompiledRuntime(root, dest);
  copyTemplates(root, dest);
  copyModuleRuntime(root, dest);
  writeLauncher(root, dest, "github-copilot");
  return dest;
}

// ---------------------------------------------------------------------------
// Gate references
// ---------------------------------------------------------------------------

function claudePackageRefs(inv: GuildInventoryV1): PackageReferences {
  return {
    host: "claude",
    command_ids: inv.commands.map((c) => c.id),
    skill_ids: inv.skills.map((s) => s.id),
    agent_ids: inv.agents.map((a) => a.id),
    mcp_server_ids: inv.mcp_servers.map((m) => m.id),
    script_ids: inv.scripts.map((s) => s.id),
    hook_ids: inv.hooks.map((h) => h.id),
    schema_versions: [],
  };
}

function codexPackageRefs(
  inv: GuildInventoryV1,
  codexJson: ReturnType<typeof renderCodexPluginJson>
): PackageReferences {
  return {
    host: "codex",
    command_ids: [],
    skill_ids: inv.skills.map((s) => s.id), // native skills/** + .agents fallback
    agent_ids: [], // Codex flags agents unsupported (render-or-degrade) — none referenced.
    mcp_server_ids: Object.keys(codexJson.mcpServers ?? {}),
    script_ids: [],
    hook_ids: [],
    schema_versions: [],
  };
}

// ---------------------------------------------------------------------------
// Build driver
// ---------------------------------------------------------------------------

export interface BuildResult {
  claudeDir: string;
  codexDir: string;
  codexMarketplaceDir: string;
  /** P1-L6: the new-host trees (.agents universal, Pi, Antigravity). */
  agentsDir: string;
  piDir: string;
  antigravityDir: string;
  /** verified-multi-host-support: the 4 new-CLI trees, keyed by host id. */
  newCliDirs: Record<string, string>;
  /** 3.4.0 third slice: the trees in SLICE3_TREES, keyed by tree name. */
  slice3Dirs: Record<string, string>;
  gateOk: boolean;
  reasons: string[];
  claudeInstallSurface?: ClaudeInstallSurfaceCheck;
}

/**
 * P1-L6: subset-gate references for an AGENTS.md-family host. Refs are derived from the
 * RENDERED package (the command NAMES the renderer emitted via commandNameFromPath, same
 * as codexPackageRefs), NOT from raw inventory ids — so the subset check verifies what is
 * actually rendered (codex G-lane fix). Skills are exposed under .agents/skills/guild/**
 * (every inventory skill); agents/hooks/mcp are degraded (render-or-degrade), none
 * referenced. checkSubset asserts every rendered reference exists in the inventory (SC-2
 * parity per new host).
 */
function newHostPackageRefs(
  host: string,
  inv: GuildInventoryV1,
  renderedCommandNames: string[]
): PackageReferences {
  return {
    host,
    command_ids: renderedCommandNames,
    skill_ids: inv.skills.map((s) => s.id),
    agent_ids: [],
    mcp_server_ids: [],
    // The new-host trees bundle the full scripts/ tree via exposeGuildSkillTree (incl.
    // the `guild-run` CLI the launcher invokes), so declare every bundled script id —
    // matching claudePackageRefs (the other all-scripts-copier). This makes the subset
    // gate verify the launcher's `guild-run` dependency exists in the inventory rather
    // than silently omitting it (codex G-lane R2 fix).
    script_ids: inv.scripts.map((s) => s.id),
    hook_ids: [],
    schema_versions: [],
  };
}

/**
 * Resolve the inventory to render from. Rebuilt FRESH from the live surface on
 * every run (SC-1: "build from one inventory" must reflect the current tree, not
 * a stale snapshot). The committed inventory always retains the deterministic
 * zero-epoch timestamp; a caller-provided render timestamp belongs only in the
 * generated output and must not mutate the native marketplace payload after its
 * identity has been verified. buildInventory() already validates + self-checks
 * SC-7a coverage and throws on any failure.
 */
function loadInventory(root: string, generatedAt: string): GuildInventoryV1 {
  const file = path.join(root, "guild.inventory.json");
  const inv = buildInventory(root, generatedAt);
  // Defensive belt-and-suspenders (buildInventory already validated).
  const v = validateInventoryV1(inv);
  if (!v.valid) {
    throw new Error("freshly built inventory failed validation:\n  " + v.errors.join("\n  "));
  }
  const persisted = buildInventory(root, UNSTAMPED_GENERATED_AT);
  writeFileEnsured(file, serializeInventory(persisted));
  return inv;
}

export function buildHostPackages(opts: {
  root: string;
  distRoot: string;
  generatedAt: string;
  gates: boolean;
  syncClaudeInstall: boolean;
  checkClaudeInstall: boolean;
}): BuildResult {
  const sourceManifest = readJson(path.join(opts.root, ".claude-plugin", "plugin.json"));
  const sourceVersion = sourceManifest["version"];
  if (typeof sourceVersion !== "string" || sourceVersion.length === 0) {
    throw new Error("source Claude manifest has no version");
  }
  let nativeClaudeIdentity;
  let sourceCommit: string | null;
  let inv: GuildInventoryV1;
  if (opts.syncClaudeInstall) {
    // Release-surface synchronization is an ordered transaction: first update
    // every tracked derived byte, then refresh the native identity over that
    // final payload, and only then render generated packages. This avoids the
    // version-bump deadlock where an old identity blocks the command required
    // to update the derived marketplace metadata.
    inv = loadInventory(opts.root, opts.generatedAt);
    syncClaudeInstallSurface(opts.root, inv, opts.generatedAt);
    nativeClaudeIdentity = writeNativeClaudePackageIdentity(opts.root, sourceVersion);
    sourceCommit = cleanSourceCommit(opts.root);
  } else {
    nativeClaudeIdentity = assertNativeClaudePackageIdentityCurrent(opts.root, sourceVersion);
    // Capture provenance before loadInventory can update a stale deterministic
    // inventory. Dirty/local source builds remain fully self-verified but do
    // not claim a native-marketplace commit match.
    sourceCommit = cleanSourceCommit(opts.root);
    inv = loadInventory(opts.root, opts.generatedAt);
  }
  const resources = loadModuleResourceResolver(opts.root);

  const claudeDir = writeClaudeTree(opts.root, inv, opts.distRoot, opts.generatedAt, resources);
  const codexDir = writeCodexTree(opts.root, inv, opts.distRoot, opts.generatedAt, resources);
  // P1-L6: new-host trees (INFERRED capability rows, installability: target).
  const agentsDir = writeAgentsTree(opts.root, inv, opts.distRoot, opts.generatedAt, resources);
  const piDir = writePiTree(opts.root, inv, opts.distRoot, opts.generatedAt, resources);
  const antigravityDir = writeAntigravityTree(opts.root, inv, opts.distRoot, opts.generatedAt, resources);
  // verified-multi-host-support: the 4 new-CLI trees on the shared renderer base.
  const newCliDirs: Record<string, string> = {};
  for (const hostId of NEW_CLI_HOST_IDS) {
    newCliDirs[hostId] =
      hostId === "github-copilot"
        ? writeCopilotTree(opts.root, inv, opts.distRoot, opts.generatedAt, resources)
        : writeNewCliTree(opts.root, inv, opts.distRoot, opts.generatedAt, hostId, resources);
  }
  const slice3Dirs: Record<string, string> = {
    "claude-code-cloud": writeClaudeCloudTree(claudeDir, opts.distRoot),
    gemini: writeExtensionTree(opts.root, inv, opts.distRoot, opts.generatedAt, "gemini", resources),
    qwen: writeExtensionTree(opts.root, inv, opts.distRoot, opts.generatedAt, "qwen", resources),
    "factory-droid": writeFactoryTree(opts.root, inv, opts.distRoot, opts.generatedAt, resources),
    goose: writeGooseTree(opts.root, inv, opts.distRoot, opts.generatedAt, resources),
    cline: writeShimHostTree(opts.root, inv, opts.distRoot, opts.generatedAt, "cline", resources),
    amp: writeShimHostTree(opts.root, inv, opts.distRoot, opts.generatedAt, "amp", resources),
    devin: writeShimHostTree(opts.root, inv, opts.distRoot, opts.generatedAt, "devin", resources),
  };
  writeReleasePackageIdentitySet(inv.manifest.version, {
    ...slice3Dirs,
    "claude-code": claudeDir,
    codex: codexDir,
    agents: agentsDir,
    pi: piDir,
    antigravity: antigravityDir,
    ...newCliDirs,
  }, sourceCommit, nativeClaudeIdentity.payload_digest);
  // Build the marketplace only after the inner Codex package carries its
  // release identity, so an installed nested package retains the same proof.
  const codexMarketplaceDir = writeCodexMarketplaceTree(codexDir, opts.distRoot);

  const reasons: string[] = [];
  const claudeInstallSurface = opts.checkClaudeInstall
    ? checkClaudeInstallSurface(opts.root, inv, opts.generatedAt)
    : undefined;
  if (claudeInstallSurface && !claudeInstallSurface.ok) {
    reasons.push(
      ...claudeInstallSurface.stale.map(
        (s) => `Claude install surface stale: ${s.path} (${s.reason}); run \`npm run sync:claude-install\` in scripts/`
      )
    );
  }
  if (opts.gates) {
    // SC-2 — Claude full-tree equivalence with the anti-vacuity floor.
    const committed = loadLogicalPackage(opts.root);
    const generated = loadLogicalPackage(claudeDir);
    const eq = checkClaudeEquivalence(committed, generated, expectedSurfaces(inv, opts.root));
    if (!eq.ok) reasons.push(...eq.reasons);

    // SC-7b / SC-2-per-new-host — subset: every rendered reference exists in the inventory.
    // New-host refs are derived from the RENDERED package output (command names), matching
    // codexPackageRefs (codex G-lane fix) — not from raw inventory ids.
    const neutral = toNeutralManifest(inv);
    const codexJson = renderCodexPluginJson(neutral, { renderedAt: opts.generatedAt });
    const agentsPkg = renderAgentsPackage(neutral, { renderedAt: opts.generatedAt }, AGENTS_SKILL_ROOT);
    const piManifest = renderPiManifest(neutral, { renderedAt: opts.generatedAt }, {
      agentsSkillRoot: AGENTS_SKILL_ROOT,
      provenance: HOST_REGISTRY_ROWS["pi-cli"].provenance,
    });
    const antigravityManifest = renderAntigravityManifest(neutral, { renderedAt: opts.generatedAt }, {
      agentsSkillRoot: AGENTS_SKILL_ROOT,
      provenance: HOST_REGISTRY_ROWS["antigravity-cli"].provenance,
    });
    const subsets = [
      checkSubset(claudePackageRefs(inv), inv),
      checkSubset(codexPackageRefs(inv, codexJson), inv),
      checkSubset(newHostPackageRefs("agents", inv, agentsPkg.commands), inv),
      checkSubset(newHostPackageRefs("pi", inv, (piManifest.commands ?? []).map((c) => c.name)), inv),
      checkSubset(newHostPackageRefs("antigravity", inv, (antigravityManifest.commands ?? []).map((c) => c.name)), inv),
    ];
    // verified-multi-host-support: subset-gate the 4 new-CLI packages from their
    // RENDERED command names (same discipline as the other new-host refs).
    for (const hostId of NEW_CLI_HOST_IDS) {
      const pkg = renderWrappedCliPackage(neutral, { renderedAt: opts.generatedAt }, wrappedCliSpec(hostId));
      subsets.push(checkSubset(newHostPackageRefs(hostId, inv, (pkg.commands ?? []).map((c) => c.name)), inv));
    }
    for (const s of subsets) if (!s.ok) reasons.push(...s.reasons);

    // KTD28: each family's package is its adapter map's projection — the named
    // surfaces are present and no src/domains TypeScript was copied.
    for (const family of adapterLockFamilies()) {
      reasons.push(...checkPackageAgainstMap(opts.distRoot, family));
    }
  }

  return {
    claudeDir,
    codexDir,
    codexMarketplaceDir,
    agentsDir,
    piDir,
    antigravityDir,
    newCliDirs,
    slice3Dirs,
    gateOk: reasons.length === 0,
    reasons,
    claudeInstallSurface,
  };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

interface CliArgs {
  root: string;
  distRoot: string;
  generatedAt: string;
  gates: boolean;
  syncClaudeInstall: boolean;
  checkClaudeInstall: boolean;
  syncNativeIdentity: boolean;
}

export function parseArgs(argv: string[]): CliArgs | { error: string } {
  let root = PLUGIN_ROOT;
  let distRoot = "";
  let generatedAt = process.env["GUILD_INVENTORY_GENERATED_AT"] || UNSTAMPED_GENERATED_AT;
  let gates = true;
  let syncClaudeInstall = false;
  let checkClaudeInstall = false;
  let syncNativeIdentity = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--root" && argv[i + 1] !== undefined) root = path.resolve(argv[++i]);
    else if (a.startsWith("--root=")) root = path.resolve(a.slice("--root=".length));
    else if (a === "--out" && argv[i + 1] !== undefined) distRoot = path.resolve(argv[++i]);
    else if (a.startsWith("--out=")) distRoot = path.resolve(a.slice("--out=".length));
    else if (a === "--generated-at" && argv[i + 1] !== undefined) generatedAt = argv[++i];
    else if (a.startsWith("--generated-at=")) generatedAt = a.slice("--generated-at=".length);
    else if (a === "--sync-claude-install") syncClaudeInstall = true;
    else if (a === "--check-claude-install") checkClaudeInstall = true;
    else if (a === "--sync-native-identity") syncNativeIdentity = true;
    else if (a === "--no-gates") gates = false;
    else return { error: `unknown argument: ${a}` };
  }
  if (syncClaudeInstall) checkClaudeInstall = true;
  if (!distRoot) distRoot = path.join(root, "dist");
  return {
    root,
    distRoot,
    generatedAt,
    gates,
    syncClaudeInstall,
    checkClaudeInstall,
    syncNativeIdentity,
  };
}

function main(): number {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const parsed = parseArgs(process.argv.slice(2));
  if ("error" in parsed) {
    process.stderr.write(
      parsed.error +
        "\nusage: build-host-packages.ts [--root <pluginRoot>] [--out <distDir>] [--generated-at <iso>] [--sync-native-identity] [--sync-claude-install] [--check-claude-install] [--no-gates]\n"
    );
    return 1;
  }

  if (parsed.syncNativeIdentity) {
    try {
      const manifest = readJson(path.join(parsed.root, ".claude-plugin", "plugin.json"));
      const version = manifest["version"];
      if (typeof version !== "string" || version.length === 0) {
        throw new Error("source Claude manifest has no version");
      }
      const identity = writeNativeClaudePackageIdentity(parsed.root, version);
      process.stdout.write(
        `build:hosts: synchronized native Claude payload identity ${identity.payload_digest}\n`,
      );
      return 0;
    } catch (err) {
      process.stderr.write(
        "build:hosts: native Claude identity sync failed: " +
          String(err instanceof Error ? err.message : err) + "\n",
      );
      return 1;
    }
  }

  let result: BuildResult;
  try {
    result = buildHostPackages(parsed);
  } catch (err) {
    process.stderr.write("build:hosts: " + String(err instanceof Error ? (err.stack ?? err.message) : err) + "\n");
    return 1;
  }

  for (const d of [
    result.claudeDir,
    result.codexDir,
    result.codexMarketplaceDir,
    result.agentsDir,
    result.piDir,
    result.antigravityDir,
    ...Object.values(result.newCliDirs),
  ]) {
    process.stdout.write(`build:hosts: wrote ${d}\n`);
  }
  if (!result.gateOk) {
    process.stderr.write(
      "build:hosts: GATE FAILURE (SC-2 equivalence / SC-7b subset):\n  " +
        result.reasons.join("\n  ") +
        "\n"
    );
    return 2;
  }
  if (result.claudeInstallSurface) {
    process.stdout.write("build:hosts: Claude install surface matches generated module/inventory render.\n");
  }
  process.stdout.write("build:hosts: gates PASS (SC-2 equivalence + SC-7b subset).\n");
  return 0;
}

if (require.main === module && /^build-host-packages\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  process.exit(main());
}
