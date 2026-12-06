/**
 * The layout 3 table: what each top-level entry of `.guild/` is.
 *
 * Layout 3 keeps every durable folder's name, so an upgrade is a small diff.
 * The table answers one question per entry: durable (kept), derived (rebuildable,
 * leaves `.guild/`), frozen (KTD16 plugin-to-benchmark paths), retired (no longer
 * written; reported, never deleted) or unknown (reported; the operator classifies).
 *
 * The wiki type map: folders under `wiki/` outside the standard type folders are
 * recorded in `config/wiki-types.json`, never moved.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { deepFreeze } from "../../kernel";

export type V3EntryClass = "durable" | "derived" | "frozen" | "retired" | "workspace";

/** Top-level `.guild/` entries and their layout 3 class. */
export const LAYOUT_V3_TABLE: Readonly<Record<string, V3EntryClass>> = deepFreeze({
  "guild.yaml": "durable",
  "storage-layout.json": "durable",
  "settings.json": "durable",
  "adoption-manifest.json": "durable",
  config: "durable",
  agents: "durable",
  skills: "durable",
  tools: "durable",
  teams: "durable",
  team: "durable",
  graphs: "durable",
  components: "durable",
  wiki: "durable",
  memory: "durable",
  knowledge: "durable",
  programs: "durable",
  initiatives: "durable",
  runs: "durable",
  spec: "durable",
  plan: "durable",
  prd: "durable",
  context: "durable",
  reflections: "durable",
  evolve: "durable",
  artifacts: "durable",
  raw: "durable",
  feedback: "durable",
  init: "durable",
  indexes: "derived",
  "index.sqlite": "derived",
  hosts: "derived",
  "current-run-id": "derived",
  analysis: "frozen",
  recommendations: "frozen",
  loops: "retired",
  workflows: "retired",
  "workspace.json": "workspace",
  workspace: "workspace",
  "workspace-knowledge": "workspace",
});

/** The class of one top-level name, or null when the table does not know it. */
export function classifyV3Entry(name: string): V3EntryClass | null {
  return Object.prototype.hasOwnProperty.call(LAYOUT_V3_TABLE, name) ? LAYOUT_V3_TABLE[name]! : null;
}

/**
 * Top-level entries the table does not know. Dot entries (`.gitignore`,
 * `.DS_Store`) are host and VCS files, not Guild state, and are not listed.
 * `known` names entries a caller reports on its own (the retired version tree,
 * which only the step catalog may spell).
 */
export function unknownV3Entries(guildDir: string, known: readonly string[] = []): string[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(guildDir);
  } catch {
    return [];
  }
  return names.filter((n) => !n.startsWith(".") && !known.includes(n) && classifyV3Entry(n) === null).sort();
}

/**
 * The standard wiki folders: the type folders of the wiki frontmatter contract
 * plus the archive. The knowledge domain asserts this list equals its type map.
 */
export const STANDARD_WIKI_DIRS: readonly string[] = deepFreeze([
  "context",
  "standards",
  "products",
  "entities",
  "concepts",
  "decisions",
  "sources",
  "_archive",
]);

export const WIKI_TYPE_MAP_SCHEMA = "guild.wiki_types.v1" as const;

/** `<root>/.guild/config/wiki-types.json`. */
export function wikiTypeMapPath(guildDir: string): string {
  return path.join(guildDir, "config", "wiki-types.json");
}

/** Folders recorded in the project's wiki type map; empty when there is none. */
export function readWikiTypeMap(guildDir: string): string[] {
  try {
    const doc = JSON.parse(fs.readFileSync(wikiTypeMapPath(guildDir), "utf8")) as { folders?: unknown };
    return Array.isArray(doc.folders) ? doc.folders.filter((f): f is string => typeof f === "string") : [];
  } catch {
    return [];
  }
}

/** Wiki folders neither standard nor recorded in the type map. */
export function unmappedWikiDirs(guildDir: string): string[] {
  const wiki = path.join(guildDir, "wiki");
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(wiki, { withFileTypes: true });
  } catch {
    return [];
  }
  const recorded = new Set(readWikiTypeMap(guildDir));
  return entries
    .filter((e) => e.isDirectory() && !e.name.startsWith(".") && !STANDARD_WIKI_DIRS.includes(e.name) && !recorded.has(e.name))
    .map((e) => e.name)
    .sort();
}
