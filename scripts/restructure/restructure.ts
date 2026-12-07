#!/usr/bin/env node
/**
 * restructure — moves source files by a checked-in move map (3.4.0 Source move).
 * Repo-internal tooling; it never ships.
 *
 *   bun scripts/restructure/restructure.ts plan   --map=<file.json> [--root=<dir>] [--json]
 *   bun scripts/restructure/restructure.ts apply  --map=<file.json> [--root=<dir>]
 *   bun scripts/restructure/restructure.ts upward [--domain=<id>]   [--root=<dir>] [--json]
 *
 * `plan` is the dry run: it prints the planned moves, the import edits per file,
 * the forwarders it would delete and the path text to update by hand, and changes
 * nothing. `apply` does the same plan with `git mv`. `upward` lists every import
 * that points up the ordered domain list; that list goes in the domain's PR.
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { editedContents, listFiles, loadMoveMap, planRestructure, upwardImports, type RestructurePlan } from "./lib";

function printPlan(plan: RestructurePlan): void {
  console.log(`moves (${plan.moves.length})`);
  for (const m of plan.moves) console.log(`  ${m.from} -> ${m.to}`);
  const byFile = new Map<string, typeof plan.edits>();
  for (const e of plan.edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
  console.log(`import edits (${plan.edits.length} in ${byFile.size} files)`);
  for (const [file, list] of [...byFile].sort(([a], [b]) => (a < b ? -1 : 1))) {
    console.log(`  ${file}`);
    for (const e of list) console.log(`    line ${e.line}: '${e.before}' -> '${e.after}'`);
  }
  console.log(`forwarders to delete (${plan.forwarders.length})`);
  for (const f of plan.forwarders) console.log(`  ${f}`);
  console.log(`path text to update by hand (${plan.pathReferences.length})`);
  for (const r of plan.pathReferences) console.log(`  ${r.file}:${r.line} names ${r.text}`);
}

function git(root: string, args: string[]): void {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr.trim() || r.stdout.trim()}`);
}

export function applyPlan(root: string, plan: RestructurePlan): void {
  // Contents are computed from the tree BEFORE any move, then written after.
  const contents = editedContents(root, plan);
  for (const m of plan.moves) {
    fs.mkdirSync(path.join(root, path.dirname(m.to)), { recursive: true });
    git(root, ["mv", m.from, m.to]);
  }
  for (const f of plan.forwarders) git(root, ["rm", "-q", f]);
  for (const [file, body] of contents) fs.writeFileSync(path.join(root, file), body);
}

export function main(argv: string[]): number {
  const [verb, ...rest] = argv;
  const opt = (n: string): string | undefined => rest.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const json = rest.includes("--json");
  const root = path.resolve(opt("root") ?? path.resolve(__dirname, "..", ".."));
  const files = listFiles(root);

  if (verb === "upward") {
    const found = upwardImports(root, files, opt("domain"));
    if (json) console.log(JSON.stringify(found, null, 2));
    else {
      for (const u of found) console.log(`${u.file}: ${u.from} imports ${u.to} ('${u.specifier}')`);
      console.log(`${found.length} upward import(s)`);
    }
    return 0;
  }

  if (verb === "plan" || verb === "apply") {
    const mapPath = opt("map");
    if (!mapPath) {
      console.error("restructure: --map=<file.json> is required");
      return 2;
    }
    let plan: RestructurePlan;
    try {
      const map = loadMoveMap(root, JSON.parse(fs.readFileSync(path.resolve(mapPath), "utf8")), files);
      plan = planRestructure(root, map, files);
    } catch (err) {
      console.error(`restructure: ${err instanceof Error ? err.message : String(err)}`);
      return 2;
    }
    if (json) console.log(JSON.stringify(plan, null, 2));
    else printPlan(plan);
    if (verb === "plan") {
      if (!json) console.log("dry run: nothing changed");
      return 0;
    }
    applyPlan(root, plan);
    console.log("applied. Next: tsc, the import-direction lint, compile, the test suite, the packaged-install smoke test.");
    return 0;
  }

  console.error("usage: restructure <plan|apply|upward> [--map=<file.json>] [--domain=<id>] [--root=<dir>] [--json]");
  return 2;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
