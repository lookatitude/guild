/**
 * Capability resolution: specialists, skills and tools across the two Guild
 * levels.
 *
 * Resolve order: the project's own `.guild/`, then the workspace root's entries
 * marked `scope: workspace`, then the plugin's machinery agents. Workspace
 * definitions are read in place, never copied. A name may live in both homes
 * only when the workspace copy is the shared one; the project copy wins.
 *
 * `scope` and an agent's `tools` list are optional and default when read
 * (scope: project, tools: []), so no existing definition file is rewritten.
 *
 * Catalog reads and resolver modes are not touched here, and starter feedstock
 * (templates/specialists, skills/specialists) is never resolved: it is copied on
 * mint and never read at dispatch.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { readToolApproval, readToolManifest, PROPOSED_TOOL_PREFIX, TOOL_MANIFEST_FILE, type ToolManifest } from "../../security";
import { createGuildStorage, discoverGuild, parseFrontmatter } from "../../state";

export type CapabilityKind = "agent" | "skill" | "tool";
export const CAPABILITY_KINDS: readonly CapabilityKind[] = Object.freeze(["agent", "skill", "tool"]);
export type CapabilityHome = "project" | "workspace" | "plugin";
export type DefinitionScope = "project" | "workspace";

export interface CapabilityEntry {
  kind: CapabilityKind;
  name: string;
  home: CapabilityHome;
  /** The Guild root (or plugin root) the definition lives under. */
  root: string;
  /** Absolute path of the definition file (agent .md, SKILL.md, tool.yaml). */
  file: string;
  scope: DefinitionScope;
  description: string | null;
  /** Agents: the tools the specialist may run (defaulted to []). */
  tools: readonly string[];
  /** Agents: the skills the specialist loads. */
  skills: readonly string[];
  /** Tools: command or mcp, and whether an approval pin is present (not yet verified). */
  tool_kind?: ToolManifest["kind"];
  approved?: boolean;
}

export interface CapabilitySet {
  project_root: string;
  workspace_root: string | null;
  agents: CapabilityEntry[];
  skills: CapabilityEntry[];
  tools: CapabilityEntry[];
  warnings: string[];
}

export interface ResolveOptions {
  /** Plugin root for the machinery agents; omit to leave them out. */
  pluginRoot?: string;
}

function asString(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
}

function asList(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((s) => s.trim());
  if (typeof v === "string" && v.trim().length > 0) return v.split(",").map((s) => s.trim()).filter(Boolean);
  return [];
}

/** Read-time defaults for a definition's frontmatter. */
export function definitionDefaults(fm: Record<string, unknown> | null): { scope: DefinitionScope; tools: string[] } {
  const scope = fm?.["scope"] === "workspace" ? "workspace" : "project";
  return { scope, tools: asList(fm?.["tools"]) };
}

function definitionDirs(root: string): { agents: string; skills: string; tools: string } {
  const storage = createGuildStorage(root, { activeRoot: root, profile: "standalone" });
  return { agents: storage.definition("agents"), skills: storage.definition("skills"), tools: storage.definition("tools") };
}

function listDir(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  } catch {
    return [];
  }
}

function readFm(file: string): Record<string, unknown> | null {
  try {
    return parseFrontmatter(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function readAgents(root: string, home: CapabilityHome, dir: string, warnings: string[]): CapabilityEntry[] {
  const out: CapabilityEntry[] = [];
  for (const e of listDir(dir)) {
    if (!e.isFile() || !e.name.endsWith(".md")) continue;
    const file = path.join(dir, e.name);
    const fm = readFm(file);
    if (fm === null) {
      warnings.push(`agent definition without frontmatter skipped: ${file}`);
      continue;
    }
    const d = definitionDefaults(fm);
    out.push({
      kind: "agent",
      name: asString(fm["name"]) ?? path.basename(e.name, ".md"),
      home,
      root,
      file,
      scope: home === "plugin" ? "project" : d.scope,
      description: asString(fm["description"]),
      tools: d.tools,
      skills: asList(fm["skills"]),
    });
  }
  return out;
}

function readSkills(root: string, home: CapabilityHome, dir: string): CapabilityEntry[] {
  const out: CapabilityEntry[] = [];
  for (const e of listDir(dir)) {
    if (!e.isDirectory() || e.name.startsWith("proposed")) continue;
    const file = path.join(dir, e.name, "SKILL.md");
    if (!fs.existsSync(file)) continue;
    const fm = readFm(file);
    out.push({
      kind: "skill",
      name: e.name,
      home,
      root,
      file,
      scope: definitionDefaults(fm).scope,
      description: asString(fm?.["description"]),
      tools: [],
      skills: [],
    });
  }
  return out;
}

function readTools(root: string, home: CapabilityHome, dir: string, warnings: string[]): CapabilityEntry[] {
  const out: CapabilityEntry[] = [];
  for (const e of listDir(dir)) {
    if (!e.isDirectory() || e.name.startsWith(PROPOSED_TOOL_PREFIX)) continue;
    const toolDir = path.join(dir, e.name);
    const file = path.join(toolDir, TOOL_MANIFEST_FILE);
    if (!fs.existsSync(file)) continue;
    let manifest: ToolManifest;
    try {
      manifest = readToolManifest(toolDir);
    } catch (err) {
      warnings.push(`tool ${e.name} skipped: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    out.push({
      kind: "tool",
      name: manifest.name,
      home,
      root,
      file,
      scope: manifest.scope,
      description: manifest.description,
      tools: [],
      skills: [],
      tool_kind: manifest.kind,
      approved: readToolApproval(toolDir) !== null,
    });
  }
  return out;
}

/** The workspace root a project inherits from, or null (a workspace root inherits from nobody). */
export function inheritanceRoot(projectRoot: string): string | null {
  const d = discoverGuild(projectRoot);
  if (d.level === "workspace" || d.workspaceRoot === null) return null;
  const ws = path.resolve(d.workspaceRoot);
  if (ws === path.resolve(projectRoot)) return null;
  return fs.existsSync(createGuildStorage(ws, { activeRoot: ws, profile: "standalone" }).root.durable) ? ws : null;
}

function merge(project: CapabilityEntry[], workspace: CapabilityEntry[], plugin: CapabilityEntry[]): CapabilityEntry[] {
  const byName = new Map<string, CapabilityEntry>();
  for (const e of plugin) byName.set(e.name, e);
  // Only the shared workspace copy is inherited.
  for (const e of workspace) if (e.scope === "workspace") byName.set(e.name, e);
  for (const e of project) byName.set(e.name, e);
  return [...byName.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** Resolve every capability visible from `cwd`. */
export function resolveCapabilities(cwd: string, opts: ResolveOptions = {}): CapabilitySet {
  const projectRoot = discoverGuild(cwd).activeRoot;
  const wsRoot = inheritanceRoot(projectRoot);
  const warnings: string[] = [];
  const p = definitionDirs(projectRoot);
  const w = wsRoot !== null ? definitionDirs(wsRoot) : null;
  const machinery = opts.pluginRoot !== undefined ? readAgents(opts.pluginRoot, "plugin", path.join(opts.pluginRoot, "agents"), warnings) : [];
  return {
    project_root: projectRoot,
    workspace_root: wsRoot,
    agents: merge(
      readAgents(projectRoot, "project", p.agents, warnings),
      w !== null && wsRoot !== null ? readAgents(wsRoot, "workspace", w.agents, warnings) : [],
      machinery,
    ),
    skills: merge(readSkills(projectRoot, "project", p.skills), w !== null && wsRoot !== null ? readSkills(wsRoot, "workspace", w.skills) : [], []),
    tools: merge(
      readTools(projectRoot, "project", p.tools, warnings),
      w !== null && wsRoot !== null ? readTools(wsRoot, "workspace", w.tools, warnings) : [],
      [],
    ),
    warnings,
  };
}

/** One resolved capability by kind and name, or null. */
export function findCapability(cwd: string, kind: CapabilityKind, name: string, opts: ResolveOptions = {}): CapabilityEntry | null {
  const set = resolveCapabilities(cwd, opts);
  const list = kind === "agent" ? set.agents : kind === "skill" ? set.skills : set.tools;
  return list.find((e) => e.name === name) ?? null;
}

/** The folder of a resolved tool (where tool.yaml and approval.json live). */
export function toolDirOf(entry: CapabilityEntry): string {
  return path.dirname(entry.file);
}
