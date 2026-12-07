/**
 * Layout 3 release. Done when (each named in a test title):
 *   #01 the four roots upgrade in dry run with no unexpected diff
 *   #02 an old plugin on a layout 3 root fails closed
 *   #03 verify mode reports no pending step after migrate
 *   #04 the capability and knowledge acceptance tests pass on an upgraded root
 *   #05 a root with a multi-wave program upgrades with its program manifests
 *       unchanged and the program still resumes at its next wave
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { CURRENT_LAYOUT_VERSION, detectLayout as detect, ensureStorageLayout } from "../../src/domains/state/index";
import { scaffoldFor } from "../../src/domains/state";
import { approveTool, runProjectTool } from "../../src/domains/dispatch";
import { intakeKnowledgeBlock, recall, WIKI_TYPE_TO_DIR } from "../../src/domains/knowledge";
import { readRunIndex, readRunManifest, upsertWave, validateRunManifest } from "../../src/domains/lifecycle";
import { LAYOUT_3_ACTIVATION, LEGACY_LEFTOVERS_STEP, layout3Active, readWikiTypeMap, STANDARD_WIKI_DIRS } from "../../src/domains/state";
import { CLAUDE_ENV, ECHO_SCRIPT, writeTool } from "../fixtures/layout-3-capabilities";
import { buildLayout2Roots, PROGRAM_SLUG, programManifest, ROOT_SHAPES, snapshotGuild, type Layout2Roots, type RootShape } from "../fixtures/layout-2-roots";

const PLUGIN = path.resolve(__dirname, "..", "..");
const MIGRATE_CLI = path.join(PLUGIN, "runtime", "scripts", "migrate-guild.js");
const OLD_ENSURE = path.join(PLUGIN, "tests", "fixtures", "old-plugin-3.3.0", "ensure-storage-layout.js");

let fx: Layout2Roots;
beforeEach(() => {
  fx = buildLayout2Roots();
});
afterEach(() => fx.cleanup());

/** Step id → planned status, for every step that would change the tree. */
function planned(report: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of report.split("\n")) {
    const m = /^\s+\[(\w+)\] (\S+) /.exec(line);
    if (m && m[1] !== "skipped") out[m[2]!] = m[1]!;
  }
  return out;
}

function migrateCli(root: string, ...args: string[]) {
  return spawnSync(process.execPath, [MIGRATE_CLI, `--root=${root}`, ...args], { encoding: "utf8", env: fx.env, timeout: 60_000 });
}

function migrateAll(): void {
  for (const shape of ROOT_SHAPES) {
    const st = ensureStorageLayout(fx.roots[shape], { confirm: [LEGACY_LEFTOVERS_STEP] });
    expect({ shape, state: st.upgrade?.state, report: st.upgrade?.report }).toMatchObject({ shape, state: "committed" });
  }
}

const EXPECTED_PLAN: Readonly<Record<RootShape, Record<string, string>>> = {
  workspace: {
    "v3-legacy-index-leftovers": "completed",
    "v3-run-index": "completed",
    "v3-tools-dir": "completed",
    "v3-wiki-types": "completed",
    "v3-policy-blocks": "completed",
  },
  plugin: {
    "v3-legacy-index-leftovers": "completed",
    "v3-scaffold-prune": "completed",
    "v3-retired-trees": "completed",
    "v3-tools-dir": "completed",
    "v3-policy-blocks": "completed",
  },
  website: { "v3-scaffold-prune": "completed", "v3-retired-trees": "completed", "v3-tools-dir": "completed", "v3-policy-blocks": "completed" },
  benchmark: { "v3-tools-dir": "completed", "v3-policy-blocks": "completed" },
};

describe("dry run", () => {
  it("#01: the four roots upgrade in dry run with no unexpected diff", () => {
    expect(CURRENT_LAYOUT_VERSION).toBe(3);
    for (const shape of ROOT_SHAPES) {
      const root = fx.roots[shape];
      const before = snapshotGuild(root);
      const st = ensureStorageLayout(root, { dryRun: true });
      expect(st.upgrade?.state).toBe("planned");
      expect({ shape, plan: planned(st.upgrade!.report) }).toEqual({ shape, plan: EXPECTED_PLAN[shape] });
      // A dry run writes nothing, and the root is still layout 2.
      expect(snapshotGuild(root)).toEqual(before);
      expect(detect(root).version).toBe(2);
    }
    const ws = ensureStorageLayout(fx.roots.workspace, { dryRun: true }).upgrade!.report;
    expect(ws).toContain("unclassified (operator classifies; never moved): f");
    const plugin = ensureStorageLayout(fx.roots.plugin, { dryRun: true }).upgrade!.report;
    expect(plugin).toContain("would remove .guild/loops/, .guild/workflows/, .guild/skill-versions/; 3 file(s) preserved under artifacts/legacy/, 1 snapshot(s) matching a live skill body dropped");
    // A dry run reports what it would do, never a finished action.
    for (const shape of ROOT_SHAPES) {
      const report = ensureStorageLayout(fx.roots[shape], { dryRun: true }).upgrade!.report;
      expect({ shape, finished: report.match(/— (removed|created|recorded|added|indexed) /g) }).toEqual({ shape, finished: null });
    }
    expect(plugin).toContain("would create tools/");
    expect(plugin).toContain("would add policy block(s)");
  });

  it("leftover caches are removed only after confirmation", () => {
    const st = ensureStorageLayout(fx.roots.workspace);
    expect(st.upgrade?.state).toBe("blocked_confirm");
    expect(st.upgrade?.question).toContain(`--confirm=${LEGACY_LEFTOVERS_STEP}`);
    expect(fs.existsSync(path.join(fx.roots.workspace, ".guild", "hosts"))).toBe(true);
    expect(detect(fx.roots.workspace).version).toBe(2);
  });
});

describe("old plugin", () => {
  it("#02: an old plugin on a layout 3 root fails closed", () => {
    migrateAll();
    for (const shape of ROOT_SHAPES) {
      const root = fx.roots[shape];
      const before = snapshotGuild(root);
      const r = spawnSync(process.execPath, [OLD_ENSURE, `--cwd=${root}`], { encoding: "utf8", env: fx.env, timeout: 30_000 });
      expect({ shape, status: r.status }).toEqual({ shape, status: 1 });
      expect(r.stderr).toContain("this build understands 2");
      expect(r.stderr).toContain("never down-migrated");
      expect(snapshotGuild(root)).toEqual(before);
    }
  });
});

describe("verify", () => {
  it("#03: verify mode reports no pending step after migrate", () => {
    for (const shape of ROOT_SHAPES) {
      const root = fx.roots[shape];
      const m = migrateCli(root, "--mode=migrate", `--confirm=${LEGACY_LEFTOVERS_STEP}`);
      expect({ shape, status: m.status, out: m.stdout + m.stderr }).toMatchObject({ shape, status: 0 });
      expect(detect(root).version).toBe(3);
      const v = migrateCli(root, "--mode=verify");
      expect({ shape, status: v.status, out: v.stdout + v.stderr }).toMatchObject({ shape, status: 0 });
      expect(v.stdout).toContain("layout 3 verified");
    }
  });

  it("the upgrade moves leftovers to the cache root, records wiki folders, indexes record-less runs as legacy", () => {
    migrateAll();
    const ws = path.join(fx.roots.workspace, ".guild");
    expect(fs.existsSync(path.join(ws, "hosts"))).toBe(false);
    // Both run-pointer sentinels leave the disk; the run directory stays.
    expect(fs.existsSync(path.join(ws, "current-run-id"))).toBe(false);
    expect(fs.existsSync(path.join(ws, "runs", "current-run-id"))).toBe(false);
    expect(fs.existsSync(path.join(ws, "runs", "run-20260621-005132-f4302099", "events.ndjson"))).toBe(true);
    expect(fs.existsSync(path.join(ws, "tools"))).toBe(true);
    expect(fs.existsSync(path.join(ws, "f", "scratch.txt"))).toBe(true);
    expect(fs.existsSync(path.join(ws, "wiki", "patterns", "retry.md"))).toBe(true);
    expect(readWikiTypeMap(ws)).toEqual(["patterns", "research"]);
    expect(readRunIndex(fx.roots.workspace).map((s) => [s.run_id, s.legacy])).toEqual([["run-20260621-005132-f4302099", true]]);
    const settings = JSON.parse(fs.readFileSync(path.join(ws, "settings.json"), "utf8")) as Record<string, unknown>;
    expect(settings["wiki"]).toEqual({ autopromote: true });
    expect(settings["lifetime"]).toMatchObject({ idle_minutes: 120 });
    expect(settings["knowledge"]).toEqual({ query_limit: 10, intake_limit: 5 });
    expect(settings["runtime"]).toEqual({ bun: "auto" });
    // The consent-gated blocks are never written by the upgrade.
    expect(settings["embeddings"]).toBeUndefined();
    expect(settings["remote_store"]).toBeUndefined();
    const plugin = path.join(fx.roots.plugin, ".guild");
    expect(fs.existsSync(path.join(plugin, "indexes"))).toBe(false);
    // The stuck version tree and the retired registries are gone; unique content is preserved.
    for (const tree of ["skill-versions", "loops", "workflows"]) expect(fs.existsSync(path.join(plugin, tree))).toBe(false);
    expect(fs.readFileSync(path.join(plugin, "artifacts", "legacy", "skill-versions-local-skill-v1.md"), "utf8")).toBe("an older body no live skill has\n");
    expect(fs.existsSync(path.join(plugin, "artifacts", "legacy", "skill-versions-local-skill-v2.md"))).toBe(false);
    expect(fs.readFileSync(path.join(plugin, "artifacts", "legacy", "loops-registry.yaml"), "utf8")).toBe("loops: []\n");
    expect(fs.readFileSync(path.join(plugin, "artifacts", "legacy", "workflows-registry.yaml"), "utf8")).toBe("workflows: []\n");
    expect(fs.existsSync(path.join(plugin, "skills", "local-skill", "SKILL.md"))).toBe(true);
    expect(fs.readFileSync(path.join(plugin, "agents", "builder.md"), "utf8")).toContain("name: builder");
  });
});

describe("retired trees", () => {
  it("a preserved copy with different bytes blocks the removal and keeps the tree", () => {
    const g = path.join(fx.roots.plugin, ".guild");
    fs.mkdirSync(path.join(g, "artifacts", "legacy"), { recursive: true });
    fs.writeFileSync(path.join(g, "artifacts", "legacy", "loops-registry.yaml"), "loops: [edited]\n");
    const st = ensureStorageLayout(fx.roots.plugin, { confirm: [LEGACY_LEFTOVERS_STEP] });
    expect(st.upgrade?.state).toBe("blocked_confirm");
    expect(st.upgrade?.question).toContain("v3-retired-trees found .guild/loops/registry.yaml");
    expect(fs.readFileSync(path.join(g, "loops", "registry.yaml"), "utf8")).toBe("loops: []\n");
    expect(fs.existsSync(path.join(g, "skill-versions", "local-skill", "v1.md"))).toBe(true);
    expect(detect(fx.roots.plugin).version).toBe(2);
  });
});

describe("activation", () => {
  it("#04: the capability and knowledge acceptance tests pass on an upgraded root", () => {
    migrateAll();
    const root = fx.roots.plugin;
    // The released build: active on the upgraded root with the default activation.
    expect(LAYOUT_3_ACTIVATION.released).toBe(true);
    expect(layout3Active(root)).toBe(true);

    // Knowledge: one code path answers recall from the store.
    const r = recall("heron release", { cwd: root, limit: 5 });
    expect(r.source).toBe("knowledge-store");
    expect(r.chunks.map((c) => c.source_path)).toContain("standards/release.md");

    // Capabilities: a tool created in the session is refused, then callable after approval.
    const PASS = [{ id: "pass", available: () => true, wrap: (s: { argv: readonly string[] }) => ({ argv: [...s.argv] }) }];
    const env = { ...CLAUDE_ENV };
    writeTool({ root, name: "echo-args", script: ECHO_SCRIPT, yaml: "args_schema:\n  properties:\n    q: { type: string }\n  required: [q]" });
    expect(runProjectTool({ cwd: root, name: "echo-args", env, args: { q: "x" }, providers: PASS }).ok).toBe(false);
    const approved = approveTool({ cwd: root, name: "echo-args", approver: "Test Person", confirm: () => true, env, providers: PASS });
    expect(approved.ok).toBe(true);
    const run = runProjectTool({ cwd: root, name: "echo-args", env, args: { q: "hello" }, providers: PASS });
    expect(run.ok).toBe(true);
    if (run.ok) expect(run.stdout).toBe('got:{"q":"hello"}');
  });
});

describe("policy keys", () => {
  function setSettings(root: string, patch: Record<string, unknown>): void {
    const file = path.join(root, ".guild", "settings.json");
    const doc = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
    fs.writeFileSync(file, `${JSON.stringify({ ...doc, ...patch }, null, 2)}\n`);
  }

  it("knowledge.query_limit and knowledge.intake_limit are read by recall and the intake block", () => {
    const root = fx.roots.plugin;
    for (const n of [1, 2, 3, 4]) {
      const file = path.join(root, ".guild", "wiki", "standards", `osprey-${n}.md`);
      fs.writeFileSync(file, `---\ntitle: Osprey ${n}\ntype: standard\n---\n\nThe osprey rule number ${n}.\n`);
    }
    migrateAll();
    // Defaults: 10 hits for a query, 5 for the intake block; both above what the keys set below.
    expect(recall("osprey rule", { cwd: root }).chunks.length).toBeGreaterThanOrEqual(4);
    expect(intakeKnowledgeBlock("osprey rule", { cwd: root }).cited.length).toBeGreaterThanOrEqual(4);
    setSettings(root, { knowledge: { query_limit: 2, intake_limit: 1 } });
    expect(recall("osprey rule", { cwd: root }).chunks.length).toBe(2);
    expect(intakeKnowledgeBlock("osprey rule", { cwd: root }).cited.length).toBe(1);
    // An explicit limit still wins over the key.
    expect(recall("osprey rule", { cwd: root, limit: 3 }).chunks.length).toBe(3);
  });
});

describe("programs", () => {
  it("#05: a root with a multi-wave program upgrades with its program manifests unchanged and resumes at its next wave", () => {
    const root = fx.roots.workspace;
    const file = path.join(root, ".guild", "programs", PROGRAM_SLUG, "manifest.json");
    migrateAll();
    expect(fs.readFileSync(file, "utf8")).toBe(programManifest());
    const m = readRunManifest(root, PROGRAM_SLUG);
    expect(validateRunManifest(m).valid).toBe(true);
    expect(m?.current_wave).toBe(3);
    const resumed = upsertWave(root, PROGRAM_SLUG, { wave_index: 3, status: "active", run_id: "run-20261205-100000-wave3" });
    expect(resumed.current_wave).toBe(3);
    expect(resumed.waves.find((w) => w.wave_index === 3)?.status).toBe("active");
    expect(upsertWave(root, PROGRAM_SLUG, { wave_index: 3, status: "completed" }).current_wave).toBe(4);
  });
});

describe("scaffold and notes", () => {
  it("the init scaffold matches the layout 3 table", () => {
    for (const set of [scaffoldFor("single_project"), scaffoldFor("workspace_root")]) {
      const paths = set.map((e) => e.path);
      for (const gone of [
        ".guild/agents/registry.yaml",
        ".guild/skills/registry.yaml",
        ".guild/workflows/registry.yaml",
        ".guild/loops/registry.yaml",
        ".guild/knowledge/graph/",
        ".guild/knowledge/indexes/",
        ".guild/memory/recall-index.json",
        ".guild/hosts/",
        ".guild/indexes/",
      ]) {
        expect(paths).not.toContain(gone);
      }
      expect(paths.some((p) => p.startsWith(".guild/indexes/"))).toBe(false);
      expect(paths).toContain(".guild/tools/");
      expect(paths).toContain(".guild/programs/");
    }
  });

  it("the standard wiki folders are the wiki type map's folders", () => {
    expect([...STANDARD_WIKI_DIRS].filter((d) => d !== "_archive").sort()).toEqual(Object.values(WIKI_TYPE_TO_DIR).sort());
  });

  it("the release notes tell a team to upgrade the plugin everywhere before committing a layout 3 root", () => {
    const changelog = fs.readFileSync(path.join(PLUGIN, "CHANGELOG.md"), "utf8");
    // Layout 3 ships in 3.4.0, so its upgrade notes live in that release section.
    const start = changelog.indexOf("## [3.4.0]");
    expect(start).toBeGreaterThanOrEqual(0);
    const section = changelog.slice(start, changelog.indexOf("\n## [", start + 1));
    expect(section).toContain("Upgrade the plugin everywhere before anyone commits a layout 3");
  });
});
