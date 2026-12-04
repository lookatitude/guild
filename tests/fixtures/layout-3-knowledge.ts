/**
 * Layout 3 knowledge fixture: the layout 3 capabilities fixture (a workspace with
 * one child project) plus wiki pages, a second child, and private cache and
 * state roots so snapshots never touch the developer's real cache.
 *
 *   <base>/ws/        workspace root, wiki: standards/ws-rule.md
 *   <base>/ws/app/    project, wiki: decisions/use-sqlite.md, concepts/snapshot.md (git repo)
 *   <base>/ws/lib/    second child, wiki: decisions/use-sqlite.md (same relative path)
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { buildLayout3Fixture, markLayout, RELEASED } from "./layout-3-capabilities";

export { RELEASED };

export interface KnowledgeFixture {
  base: string;
  workspace: string;
  project: string;
  sibling: string;
  cacheHome: string;
  stateHome: string;
  env: NodeJS.ProcessEnv;
  writePage(root: string, rel: string, body: string, frontmatter?: Record<string, string | string[]>): string;
  cleanup(): void;
}

export function page(frontmatter: Record<string, string | string[]>, body: string): string {
  const lines = Object.entries(frontmatter).map(([k, v]) => (Array.isArray(v) ? `${k}:\n${v.map((x) => `  - ${JSON.stringify(x)}`).join("\n")}` : `${k}: ${JSON.stringify(v)}`));
  return `---\n${lines.join("\n")}\n---\n\n${body}\n`;
}

export function buildKnowledgeFixture(): KnowledgeFixture {
  const fx = buildLayout3Fixture();
  const sibling = path.join(fx.workspace, "lib");
  fs.mkdirSync(path.join(sibling, ".git"), { recursive: true });
  fs.mkdirSync(path.join(sibling, ".guild"), { recursive: true });
  fs.writeFileSync(path.join(sibling, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nlevel: project\n");
  markLayout(sibling, 3);
  fs.writeFileSync(
    path.join(fx.workspace, ".guild", "workspace.json"),
    JSON.stringify({ schema_version: "guild.workspace.v1", is_workspace: true, sub_guilds: [{ name: "app", path: "app", kind: "sub-guild" }, { name: "lib", path: "lib", kind: "sub-guild" }] }, null, 2) + "\n",
  );
  const cacheHome = path.join(fx.base, "cache-home");
  const stateHome = path.join(fx.base, "state-home");
  fs.mkdirSync(cacheHome);
  fs.mkdirSync(stateHome);
  const prior = { cache: process.env["GUILD_CACHE_HOME"], state: process.env["GUILD_STATE_HOME"] };
  process.env["GUILD_CACHE_HOME"] = cacheHome;
  process.env["GUILD_STATE_HOME"] = stateHome;

  const writePage = (root: string, rel: string, body: string, frontmatter: Record<string, string | string[]> = { title: path.basename(rel, ".md") }): string => {
    const abs = path.join(root, ".guild", "wiki", rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, page(frontmatter, body), "utf8");
    return abs;
  };
  writePage(fx.workspace, "standards/ws-rule.md", "# Workspace rule\n\nEvery service logs in structured JSON lines.", { title: "Workspace rule", type: "standard" });
  writePage(fx.project, "decisions/use-sqlite.md", "# Use SQLite\n\nThe search snapshot is an immutable sqlite file keyed by its inputs.", { title: "Use SQLite", type: "decision" });
  writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nA snapshot holds chunks, edges and the full-text index.", { title: "Snapshot", type: "concept" });
  writePage(sibling, "decisions/use-sqlite.md", "# Use SQLite in lib\n\nThe lib package also stores its cache in sqlite.", { title: "Use SQLite in lib", type: "decision" });

  execFileSync("git", ["init", "-q"], { cwd: fx.project });
  fs.rmSync(path.join(fx.project, ".git"), { recursive: true, force: true });
  execFileSync("git", ["init", "-q"], { cwd: fx.project });
  fs.mkdirSync(path.join(fx.project, "src"), { recursive: true });
  fs.writeFileSync(path.join(fx.project, "src", "a.ts"), "export const a = 1;\n");

  return {
    base: fx.base,
    workspace: fx.workspace,
    project: fx.project,
    sibling,
    cacheHome,
    stateHome,
    env: { ...process.env, GUILD_CACHE_HOME: cacheHome, GUILD_STATE_HOME: stateHome },
    writePage,
    cleanup: () => {
      if (prior.cache === undefined) delete process.env["GUILD_CACHE_HOME"];
      else process.env["GUILD_CACHE_HOME"] = prior.cache;
      if (prior.state === undefined) delete process.env["GUILD_STATE_HOME"];
      else process.env["GUILD_STATE_HOME"] = prior.state;
      fx.cleanup();
    },
  };
}
