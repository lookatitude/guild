/**
 * Layout 2 roots shaped like the four real roots of the Guild workspace, built
 * programmatically (`.guild/` trees below the repo root are gitignored).
 *
 *   workspace  workspace root: workspace.json, config/, hosts/ leftovers, wiki
 *              patterns/ and research/ outside the type map, KTD16 analysis/ and
 *              recommendations/, an unknown folder, a record-less run directory,
 *              both run-pointer sentinels, and a multi-wave program under programs/
 *   plugin     indexes/ leftovers, a stuck skill-versions/ tree (one unique
 *              snapshot, one equal to the live skill body), retired
 *              loops/ and workflows/ registries
 *   website    init/ records, retired registries
 *   benchmark  the minimal shape
 *
 * Cache and state roots are private to the fixture.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export type RootShape = "workspace" | "plugin" | "website" | "benchmark";
export const ROOT_SHAPES: readonly RootShape[] = Object.freeze(["workspace", "plugin", "website", "benchmark"]);

export const PROGRAM_SLUG = "ship-layout-3";

export interface Layout2Roots {
  base: string;
  roots: Readonly<Record<RootShape, string>>;
  cacheHome: string;
  stateHome: string;
  /** Environment for a child process: the private cache and state roots. */
  env: NodeJS.ProcessEnv;
  cleanup(): void;
}

function write(file: string, body: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body, "utf8");
}

function page(title: string, body: string): string {
  return `---\ntitle: ${JSON.stringify(title)}\n---\n\n# ${title}\n\n${body}\n`;
}

/** The program manifest bytes exactly as write-run-manifest writes them. */
export function programManifest(): string {
  const wave = (i: number, name: string, status: string, runId: string | null) => ({
    wave_index: i,
    name,
    status,
    run_id: runId,
    started_at: runId ? "2026-11-20T10:00:00.000Z" : null,
    completed_at: status === "completed" ? "2026-11-21T10:00:00.000Z" : null,
  });
  const manifest = {
    schema_version: "guild.run_manifest.v1",
    slug: PROGRAM_SLUG,
    title: "Ship layout 3",
    status: "active",
    created_at: "2026-11-20T09:00:00.000Z",
    updated_at: "2026-11-21T10:00:00.000Z",
    current_wave: 3,
    waves: [
      wave(1, "foundation", "completed", "run-20261120-100000-wave1"),
      wave(2, "steps", "completed", "run-20261121-100000-wave2"),
      wave(3, "activation", "pending", null),
      wave(4, "release", "pending", null),
    ],
  };
  return JSON.stringify(manifest, null, 2) + "\n";
}

/** The live local skill body; the plugin root also holds a snapshot equal to it. */
const LOCAL_SKILL = "---\nname: local-skill\ndescription: a local skill\n---\n\nLocal.\n";

/** The recall-index stub layout 2 init wrote. */
const RECALL_STUB = JSON.stringify({ schema_version: "guild.recall_index.v1", generated_by: "guild.init", entries: [] }, null, 2) + "\n";

function common(root: string, level: "workspace" | "project"): void {
  const g = (...p: string[]) => path.join(root, ".guild", ...p);
  write(g("guild.yaml"), `schema_version: guild.root.v1\nlevel: ${level}\n`);
  write(g("storage-layout.json"), JSON.stringify({ storage_layout_version: 2, upgraded_at: "2026-10-16T06:22:25.896Z" }, null, 2) + "\n");
  write(g("settings.json"), JSON.stringify({ wiki: { autopromote: true } }, null, 2) + "\n");
  write(g("agents", "builder.md"), "---\nname: builder\ndescription: builds\n---\n\n# builder\n");
  write(g("skills", "local-skill", "SKILL.md"), LOCAL_SKILL);
  write(g("teams", "registry.yaml"), "schema_version: guild.teams_registry.v1\nteams: []\n");
  write(g("wiki", "index.md"), page("Index", "Start here."));
  write(g("wiki", "glossary.md"), page("Glossary", "Terms."));
  write(g("wiki", "standards", "release.md"), page("Release", "The heron release rule."));
  write(g("initiatives", "active", "demo", "initiative.yaml"), "id: demo\nstatus: active\n");
  write(g("memory", "lessons", "first.md"), page("First lesson", "Keep runs small."));
  write(g("artifacts", "reports", "r.md"), "report\n");
}

function buildWorkspace(root: string): void {
  common(root, "workspace");
  const g = (...p: string[]) => path.join(root, ".guild", ...p);
  write(g("config", "project.json"), JSON.stringify({ schema_version: "guild.policy_config.v1" }, null, 2) + "\n");
  write(g("config", "workspace.json"), JSON.stringify({ schema_version: "guild.policy_config.v1" }, null, 2) + "\n");
  write(g("workspace.json"), JSON.stringify({ schema_version: "guild.workspace.v1", is_workspace: true, sub_guilds: [] }, null, 2) + "\n");
  write(g("workspace", "workspace.yaml"), "schema_version: guild.workspace_root.v1\n");
  write(g("workspace-knowledge", "facts.yaml"), "facts: []\n");
  write(g("adoption-manifest.json"), "{}\n");
  write(g("hosts", "claude-code", "capabilities.json"), "{}\n");
  write(g("wiki", "patterns", "retry.md"), page("Retry", "Retry with backoff."));
  write(g("wiki", "research", "bun.md"), page("Bun", "Bun notes."));
  write(g("analysis", "a.json"), "{}\n");
  write(g("recommendations", "r.json"), "{}\n");
  write(g("f", "scratch.txt"), "operator scratch\n");
  write(g("runs", "run-20260621-005132-f4302099", "events.ndjson"), "{}\n");
  write(g("runs", "current-run-id"), "run-20260621-005132-f4302099\n");
  write(g("current-run-id"), "run-20260621-005132-f4302099\n");
  write(g("programs", PROGRAM_SLUG, "manifest.json"), programManifest());
}

function buildPlugin(root: string): void {
  common(root, "project");
  const g = (...p: string[]) => path.join(root, ".guild", ...p);
  write(g("indexes", "codebase-map.json"), "{}\n");
  write(g("skill-versions", "local-skill", "v1.md"), "an older body no live skill has\n");
  write(g("skill-versions", "local-skill", "v2.md"), LOCAL_SKILL);
  write(g("loops", "registry.yaml"), "loops: []\n");
  write(g("workflows", "registry.yaml"), "workflows: []\n");
  write(g("wiki", "log.md"), "log\n");
  write(g("evolve", "e.md"), "evolve\n");
  write(g("memory", "recall-index.json"), RECALL_STUB);
  fs.mkdirSync(g("knowledge", "graph"), { recursive: true });
}

function buildWebsite(root: string): void {
  common(root, "project");
  const g = (...p: string[]) => path.join(root, ".guild", ...p);
  write(g("init", "site.md"), "init record\n");
  write(g("memory", "recall-index.json"), RECALL_STUB);
  write(g("loops", "registry.yaml"), "loops: []\n");
  write(g("workflows", "registry.yaml"), "workflows: []\n");
}

export function buildLayout2Roots(): Layout2Roots {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-l2-")));
  const roots: Record<RootShape, string> = {
    workspace: path.join(base, "ws"),
    plugin: path.join(base, "ws", "plugin"),
    website: path.join(base, "ws", "website"),
    benchmark: path.join(base, "ws", "benchmark"),
  };
  buildWorkspace(roots.workspace);
  buildPlugin(roots.plugin);
  buildWebsite(roots.website);
  common(roots.benchmark, "project");
  fs.writeFileSync(
    path.join(roots.workspace, ".guild", "workspace.json"),
    JSON.stringify(
      {
        schema_version: "guild.workspace.v1",
        is_workspace: true,
        sub_guilds: ["plugin", "website", "benchmark"].map((n) => ({ name: n, path: n, kind: "sub-guild" })),
      },
      null,
      2,
    ) + "\n",
  );
  const cacheHome = path.join(base, "cache-home");
  const stateHome = path.join(base, "state-home");
  fs.mkdirSync(cacheHome);
  fs.mkdirSync(stateHome);
  const prior = { cache: process.env["GUILD_CACHE_HOME"], state: process.env["GUILD_STATE_HOME"] };
  process.env["GUILD_CACHE_HOME"] = cacheHome;
  process.env["GUILD_STATE_HOME"] = stateHome;
  return {
    base,
    roots,
    cacheHome,
    stateHome,
    env: { ...process.env, GUILD_CACHE_HOME: cacheHome, GUILD_STATE_HOME: stateHome },
    cleanup: () => {
      if (prior.cache === undefined) delete process.env["GUILD_CACHE_HOME"];
      else process.env["GUILD_CACHE_HOME"] = prior.cache;
      if (prior.state === undefined) delete process.env["GUILD_STATE_HOME"];
      else process.env["GUILD_STATE_HOME"] = prior.state;
      fs.rmSync(base, { recursive: true, force: true });
    },
  };
}

/** Every file under a root's `.guild/`, relative, with its bytes. */
export function snapshotGuild(root: string): Map<string, string> {
  const out = new Map<string, string>();
  const dir = path.join(root, ".guild");
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const abs = path.join(d, e.name);
      if (e.isDirectory()) {
        out.set(`${path.relative(dir, abs)}/`, "");
        walk(abs);
      } else if (e.isFile()) out.set(path.relative(dir, abs), fs.readFileSync(abs, "utf8"));
    }
  };
  walk(dir);
  return out;
}
