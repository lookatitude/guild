/**
 * The layout 3 steps. They run on a root below layout 3, after the layout 2
 * steps (which a root already stamped 2 skips). Each re-detects its own need and
 * returns `skipped` when there is nothing to do, so `--mode=verify` after a
 * migrate reports no pending step.
 *
 *   v3-unknown-report          report      entries in no layout class; changes nothing
 *   v3-legacy-index-leftovers  derived     indexes, index.sqlite, hosts still under .guild/
 *   v3-scaffold-prune          derived     empty knowledge/graph, knowledge/indexes, the recall-index stub
 *   v3-retired-trees           durable     loops/, workflows/ and the version tree (defined in upgrade-steps.ts)
 *   v3-run-index               durable     cache-root run index; record-less runs legacy; both run-pointer sentinels removed
 *   v3-tools-dir               durable     tools/
 *   v3-wiki-types              durable     non-standard wiki folders recorded in config/wiki-types.json
 *   v3-policy-blocks           durable     policy blocks with defaults in settings.json
 *   v3-validate                gate        every path against the v3 table; only then the marker is stamped
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { knowledgeIndexesDir } from "../storage/storage-indexes";
import { isContainedRealDir, lstatSafe, readdirSafe, removeContainedEmptyDir, removeContainedTree } from "../storage/storage-fs";
import {
  readWikiTypeMap,
  unknownV3Entries,
  unmappedWikiDirs,
  WIKI_TYPE_MAP_SCHEMA,
  wikiTypeMapPath,
} from "./layout-v3";
// Called only inside apply(): the catalog module imports this one, so nothing
// from it may be read while this module initializes.
import { LEGACY_VERSION_TREE, type UpgradeStep, type UpgradeStepContext, type UpgradeStepResult } from "./upgrade-steps";
import { GUILD_DIR_NAME } from "../storage/storage-roots";

function rel(ctx: UpgradeStepContext, abs: string): string {
  return path.relative(ctx.root, abs).split(path.sep).join("/");
}

function readIfFile(abs: string): string | null {
  const st = lstatSafe(abs);
  if (!st || !st.isFile()) return null;
  try {
    return fs.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}

// ── 1. v3-unknown-report ─────────────────────────────────────────────────────

const unknownReport: UpgradeStep = {
  id: "v3-unknown-report",
  cls: "report",
  layout: 3,
  source: "layout 3 table",
  affects: [],
  apply(ctx) {
    const notes: string[] = [];
    const unknown = unknownV3Entries(ctx.guildDir, [LEGACY_VERSION_TREE]);
    if (unknown.length > 0) notes.push(`unclassified (operator classifies; never moved): ${unknown.join(", ")}`);
    return { status: "skipped", detail: notes.length > 0 ? notes.join("; ") : "every entry is in the layout 3 table", paths: [] };
  },
};

// ── 2. v3-legacy-index-leftovers ─────────────────────────────────────────────

export const LEGACY_LEFTOVERS_STEP = "v3-legacy-index-leftovers" as const;

/** Where each leftover's live data lives now; null when it was retired outright. */
function liveHome(ctx: UpgradeStepContext, name: string): string | null {
  if (name === "indexes") return knowledgeIndexesDir(ctx.root);
  if (name === "hosts") return ctx.storage.cache("hosts");
  return null; // index.sqlite was removed in 3.4.0; nothing reads it
}

function hasEntries(dir: string): boolean {
  return readdirSafe(dir).length > 0;
}

/** Copy a leftover tree into its cache home without overwriting live files. */
function copyMissing(src: string, dest: string): void {
  for (const name of readdirSafe(src)) {
    const from = path.join(src, name);
    const to = path.join(dest, name);
    const st = lstatSafe(from);
    if (!st) continue;
    if (st.isDirectory()) copyMissing(from, to);
    else if (st.isFile() && !lstatSafe(to)) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
  }
}

const legacyIndexLeftovers: UpgradeStep = {
  id: LEGACY_LEFTOVERS_STEP,
  cls: "safe-local",
  layout: 3,
  source: "layout 3 table (caches-out targets on a root stamped 2)",
  affects: [],
  apply(ctx) {
    const found: { name: string; abs: string; home: string | null; live: boolean }[] = [];
    for (const name of ["indexes", "index.sqlite", "hosts"]) {
      const abs = path.join(ctx.guildDir, name);
      if (!lstatSafe(abs)) continue;
      const home = liveHome(ctx, name);
      found.push({ name, abs, home, live: home === null || hasEntries(home) });
    }
    if (found.length === 0) return { status: "skipped", detail: `no index, sqlite or hosts copy left under ${GUILD_DIR_NAME}`, paths: [] };
    const describe = found
      .map((f) => `${GUILD_DIR_NAME}/${f.name} (${f.home === null ? "retired" : f.live ? "cache root holds the live data" : "moved to the cache root first"})`)
      .join(", ");
    const paths = found.map((f) => rel(ctx, f.abs));
    if (ctx.dryRun) return { status: "completed", detail: `would remove after confirmation: ${describe}`, paths };
    if (!(ctx.confirmed ?? []).includes(LEGACY_LEFTOVERS_STEP)) {
      return {
        status: "blocked_confirm",
        detail: `derived copies still under .guild: ${describe}`,
        paths,
        question:
          `${LEGACY_LEFTOVERS_STEP} will remove ${describe}. These are rebuildable caches. ` +
          `Confirm with: guild config migrate --mode=migrate --confirm=${LEGACY_LEFTOVERS_STEP}`,
      };
    }
    for (const f of found) {
      const st = lstatSafe(f.abs);
      if (st?.isDirectory()) {
        if (f.home !== null && !f.live) copyMissing(f.abs, f.home);
        removeContainedTree(f.abs, ctx.guildDir);
      } else {
        fs.rmSync(f.abs, { force: true });
      }
    }
    return { status: "completed", detail: `removed ${describe}`, paths };
  },
};

// ── 3. v3-scaffold-prune ─────────────────────────────────────────────────────

/** The recall-index stub init used to write: an object with no entries. */
function isRecallStub(text: string): boolean {
  try {
    const doc = JSON.parse(text) as Record<string, unknown>;
    if (doc === null || typeof doc !== "object" || Array.isArray(doc)) return false;
    const scalar = new Set(["schema_version", "generated_by", "generated_at", "updated_at"]);
    return Object.entries(doc).every(
      ([k, v]) => scalar.has(k) || (Array.isArray(v) && v.length === 0) || (v !== null && typeof v === "object" && Object.keys(v).length === 0),
    );
  } catch {
    return false;
  }
}

const scaffoldPrune: UpgradeStep = {
  id: "v3-scaffold-prune",
  cls: "safe-local",
  layout: 3,
  source: "layout 3 table",
  affects: [],
  apply(ctx) {
    const removed: string[] = [];
    const kept: string[] = [];
    for (const sub of [["knowledge", "graph"], ["knowledge", "indexes"]]) {
      const abs = path.join(ctx.guildDir, ...sub);
      if (!isContainedRealDir(abs, ctx.guildDir)) continue;
      if (readdirSafe(abs).length > 0) {
        kept.push(`${rel(ctx, abs)} (not empty)`);
        continue;
      }
      if (!ctx.dryRun) removeContainedEmptyDir(abs, ctx.guildDir);
      removed.push(rel(ctx, abs));
    }
    const recall = path.join(ctx.guildDir, "memory", "recall-index.json");
    const text = readIfFile(recall);
    if (text !== null) {
      if (isRecallStub(text)) {
        if (!ctx.dryRun) fs.rmSync(recall, { force: true });
        removed.push(rel(ctx, recall));
      } else kept.push(`${rel(ctx, recall)} (edited)`);
    }
    if (removed.length === 0) {
      return { status: "skipped", detail: kept.length > 0 ? `kept: ${kept.join(", ")}` : "no init stub left", paths: [] };
    }
    return { status: "completed", detail: `${ctx.dryRun ? "would remove" : "removed"} ${removed.join(", ")}${kept.length > 0 ? `; kept ${kept.join(", ")}` : ""}`, paths: removed };
  },
};

// ── 4. v3-run-index ──────────────────────────────────────────────────────────

/**
 * Both run-pointer sentinels. Nothing binds a run from them on layout 3 (the
 * intake gate took them off the read path), so they leave the disk here.
 */
const RUN_SENTINELS: readonly string[] = Object.freeze(["current-run-id", "runs/current-run-id"]);

const runIndex: UpgradeStep = {
  id: "v3-run-index",
  cls: "durable",
  layout: 3,
  source: "layout 3 table (runs/)",
  affects: [`${GUILD_DIR_NAME}/current-run-id`, `${GUILD_DIR_NAME}/runs/current-run-id`],
  apply(ctx) {
    const sentinels = RUN_SENTINELS.map((r) => path.join(ctx.guildDir, r)).filter((abs) => lstatSafe(abs)?.isFile());
    const provider = ctx.runIndex;
    const pending = provider ? provider.pending(ctx.root) : [];
    if (sentinels.length === 0 && pending.length === 0) {
      return { status: "skipped", detail: provider ? "run index matches the run files; no sentinel" : "no run index provider; no sentinel", paths: [] };
    }
    const paths = sentinels.map((abs) => rel(ctx, abs));
    if (ctx.dryRun) {
      return { status: "completed", detail: `would index ${pending.length} run(s) and remove ${sentinels.length} sentinel(s)`, paths };
    }
    const result = provider ? provider.rebuild(ctx.root) : { written: [], legacy: [] };
    for (const abs of sentinels) fs.rmSync(abs, { force: true });
    return {
      status: "completed",
      detail: `indexed ${result.written.length} run(s), ${result.legacy.length} record-less run(s) classed legacy, removed ${sentinels.length} sentinel(s); run files not rewritten`,
      paths,
    };
  },
};

// ── 5. v3-tools-dir ──────────────────────────────────────────────────────────

const toolsDir: UpgradeStep = {
  id: "v3-tools-dir",
  cls: "durable",
  layout: 3,
  source: "layout 3 table (tools/)",
  affects: [`${GUILD_DIR_NAME}/tools`],
  apply(ctx) {
    const abs = path.join(ctx.guildDir, "tools");
    if (lstatSafe(abs)?.isDirectory()) return { status: "skipped", detail: "tools/ exists", paths: [] };
    if (!ctx.dryRun) fs.mkdirSync(abs, { recursive: true });
    return { status: "completed", detail: ctx.dryRun ? "would create tools/" : "created tools/", paths: [rel(ctx, abs)] };
  },
};

// ── 6. v3-wiki-types ─────────────────────────────────────────────────────────

const wikiTypes: UpgradeStep = {
  id: "v3-wiki-types",
  cls: "durable",
  layout: 3,
  source: "layout 3 table (wiki/)",
  affects: [`${GUILD_DIR_NAME}/config/wiki-types.json`],
  apply(ctx) {
    const missing = unmappedWikiDirs(ctx.guildDir);
    if (missing.length === 0) return { status: "skipped", detail: "every wiki folder is a standard type or recorded", paths: [] };
    const file = wikiTypeMapPath(ctx.guildDir);
    const folders = [...new Set([...readWikiTypeMap(ctx.guildDir), ...missing])].sort();
    if (!ctx.dryRun) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `${JSON.stringify({ schema_version: WIKI_TYPE_MAP_SCHEMA, folders }, null, 2)}\n`, "utf8");
    }
    return { status: "completed", detail: `${ctx.dryRun ? "would record" : "recorded"} wiki folder(s) ${missing.join(", ")} in the type map; nothing moved`, paths: [rel(ctx, file)] };
  },
};

// ── 7. v3-policy-blocks ──────────────────────────────────────────────────────

const policyBlocks: UpgradeStep = {
  id: "v3-policy-blocks",
  cls: "durable",
  layout: 3,
  source: "layout 3 table (settings.json)",
  affects: [`${GUILD_DIR_NAME}/settings.json`],
  apply(ctx) {
    const blocks = ctx.policyBlocks;
    if (!blocks || Object.keys(blocks).length === 0) return { status: "skipped", detail: "no policy defaults provided", paths: [] };
    const file = path.join(ctx.guildDir, "settings.json");
    const text = readIfFile(file);
    let doc: Record<string, unknown> = {};
    if (text !== null) {
      try {
        const parsed = JSON.parse(text) as unknown;
        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
        doc = parsed as Record<string, unknown>;
      } catch (e) {
        return { status: "failed", detail: `settings.json does not parse as an object: ${(e as Error).message}`, paths: [rel(ctx, file)] };
      }
    }
    const added = Object.keys(blocks).filter((k) => !(k in doc));
    if (added.length === 0) return { status: "skipped", detail: `policy blocks present: ${Object.keys(blocks).join(", ")}`, paths: [] };
    if (!ctx.dryRun) {
      const next = { ...doc };
      for (const k of added) next[k] = blocks[k];
      fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, "utf8");
    }
    return { status: "completed", detail: `${ctx.dryRun ? "would add" : "added"} policy block(s) ${added.join(", ")} with defaults`, paths: [rel(ctx, file)] };
  },
};

// ── 8. v3-validate ───────────────────────────────────────────────────────────

/** What a layout 3 root must hold. Unknown entries are reported, not failed. */
export function layoutV3Violations(guildDir: string, policyBlockNames: readonly string[] = []): string[] {
  const errors: string[] = [];
  for (const name of ["indexes", "index.sqlite", "hosts", "current-run-id", "runs/current-run-id"]) {
    if (lstatSafe(path.join(guildDir, name))) errors.push(`${GUILD_DIR_NAME}/${name} is derived and still present`);
  }
  for (const name of ["loops", "workflows", LEGACY_VERSION_TREE]) {
    if (lstatSafe(path.join(guildDir, name))) errors.push(`${GUILD_DIR_NAME}/${name}/ is retired and still present`);
  }
  if (!lstatSafe(path.join(guildDir, "tools"))?.isDirectory()) errors.push(`${GUILD_DIR_NAME}/tools/ is missing`);
  for (const d of unmappedWikiDirs(guildDir)) errors.push(`wiki/${d}/ is neither a standard type folder nor in the type map`);
  if (policyBlockNames.length > 0) {
    let doc: Record<string, unknown> = {};
    try {
      doc = JSON.parse(fs.readFileSync(path.join(guildDir, "settings.json"), "utf8")) as Record<string, unknown>;
    } catch {
      doc = {};
    }
    for (const k of policyBlockNames) if (!(k in doc)) errors.push(`settings.json has no ${k} block`);
  }
  return errors;
}

const validate: UpgradeStep = {
  id: "v3-validate",
  cls: "gate",
  layout: 3,
  source: "layout 3 table",
  affects: [],
  apply(ctx): UpgradeStepResult {
    if (ctx.dryRun) return { status: "skipped", detail: "checks the tree against the layout 3 table on migrate", paths: [] };
    const errors = layoutV3Violations(ctx.guildDir, Object.keys(ctx.policyBlocks ?? {}));
    if (errors.length > 0) return { status: "failed", detail: errors.join("; "), paths: [] };
    return { status: "skipped", detail: "every path matches the layout 3 table", paths: [] };
  },
};

/** The layout 3 steps, in run order. Frozen with the catalog that includes them. */
export const V3_STEPS: readonly UpgradeStep[] = Object.freeze([
  unknownReport,
  legacyIndexLeftovers,
  scaffoldPrune,
  runIndex,
  toolsDir,
  wikiTypes,
  policyBlocks,
  validate,
]);
