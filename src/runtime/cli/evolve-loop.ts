#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/evolve-loop.ts
 *
 * Top-level orchestration wrapper for the §11.2 10-step evolve pipeline.
 * Records the live skill's pre-edit BASELINE HASH, prepares paired-subagent
 * invocation scaffolding (emits command lines rather than dispatching — actual
 * dispatch is the orchestrator's job via the Agent tool), and plans calls to
 * flip-report.ts, shadow-mode.ts, and description-optimizer.ts. Stops BEFORE
 * promoting — the promotion gate is a human decision gated by the orchestrator.
 *
 * KTD48: there is NO version-snapshot tree. The pre-edit record is the baseline
 * hash here plus the inverse span compact history records at apply time
 * (`src/domains/evolve/pipeline/compact-history.ts`). A full copy of the old
 * body bought nothing rollback needs and put derived data in durable `.guild/`.
 *
 * Usage:
 *   src/runtime/cli/evolve-loop.ts --skill <slug> --run-id <id> \
 *          [--proposed-edit <path>] [--cwd <path>]
 *   src/runtime/cli/evolve-loop.ts --apply <delta.json> [--run-id <id>] [--auto] [--cwd <path>]
 *
 * `--apply` is `maintain evolve <id> --target=<type>`'s write step: one
 * `guild.evolve_delta.v1`, validated and ENQUEUED for the ONE gate
 * (`applyEvolveDelta`, KTD18/R32), which the lead session's PostToolUse hook runs
 * when it drains the printed receipt (KTD33/KTD43). Project targets span-replace
 * under this repo's `.guild/` with the inverse in compact history; machinery
 * targets become a candidate with `next_need: operator` (KTD63). `--auto` is the
 * KTD33 curator path and fails closed on everything but `playbook` / `skill`
 * (R74). Prints the receipt as JSON; the drained outcome lands beside the request
 * as `<id>.result.json`. Exit 0 queued · 1 bad input (a repeated flag included).
 *
 * Options:
 *   --skill <slug>         (required) Skill slug (e.g. "guild-brainstorm").
 *   --run-id <id>          (required) Identifier for this evolve run.
 *   --proposed-edit <path> (optional) Path to proposed SKILL.md — recorded in
 *                          pipeline.md as the handoff to step 3.
 *   --cwd <path>           (optional, default ".") Repo root.
 *
 * Reads:
 *   <cwd>/skills/{core,meta,specialists}/<slug>/ — live skill directory.
 * Writes:
 *   <cwd>/.guild/evolve/<run-id>/pipeline.md     — 10-step plan + next actions.
 *
 * Stdout: status messages only.
 * Stderr: diagnostics.
 *
 * Exit codes:
 *   0  Success (baseline recorded + pipeline.md written).
 *   1  Bad input (missing --skill or --run-id, skill dir missing).
 *   2  Internal error.
 *
 * Invariants:
 *   - NEVER promotes (does not touch skills/<tier>/<slug>/).
 *   - NEVER writes to .guild/wiki/.
 *   - NEVER copies the live body anywhere: the baseline is a hash (KTD48).
 */

import * as fs from "fs";
import * as path from "path";
import { createGuildStorage, durableGuildDir, resolveGuildRoot } from "../../domains/state";
import { enqueueT0Request } from "../../domains/lifecycle";
import { baselineHash, buildPipelineMd, findLiveSkillDir } from "../../domains/evolve";
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";

// ── CLI parsing ────────────────────────────────────────────────────────────

interface EvolveArgs {
  skill: string | null;
  runId: string | null;
  proposedEdit: string | null;
  cwd: string;
  apply: string | null;
  auto: boolean;
}

const VALUE_FLAGS = ["--skill", "--run-id", "--proposed-edit", "--cwd", "--apply"] as const;

/**
 * Each single-valued flag may appear once, with a value. A repeat is an argument
 * error, never last-wins: the root the layout gate validates must be the root the
 * run writes (codex r2 P2: `--cwd <layout99> --cwd <current>`).
 */
function parseArgs(argv: string[]): EvolveArgs {
  const seen = new Map<string, string>();
  let auto = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--auto") {
      if (auto) throw new Error("--auto given more than once");
      auto = true;
      continue;
    }
    const name = (VALUE_FLAGS as readonly string[]).find((f) => a === f || a.startsWith(`${f}=`));
    if (!name) continue;
    if (seen.has(name)) throw new Error(`${name} given more than once`);
    const value = a === name ? argv[++i] : a.slice(name.length + 1);
    if (value === undefined || value === "") throw new Error(`${name} needs a value`);
    seen.set(name, value);
  }
  return {
    skill: seen.get("--skill") ?? null,
    runId: seen.get("--run-id") ?? null,
    proposedEdit: seen.get("--proposed-edit") ?? null,
    cwd: seen.get("--cwd") ?? ".",
    apply: seen.get("--apply") ?? null,
    auto,
  };
}

// ── Main ───────────────────────────────────────────────────────────────────

/**
 * `--apply <delta.json>`: validate one delta and ENQUEUE it on the run
 * (`<runDir>/queue/evolve/<id>.json`, KTD33/KTD43). This CLI never writes the
 * target, a candidate or compact history: the lead session's PostToolUse hook
 * drains the printed `guild.t0_request.v1` receipt from its own tool result and
 * runs `applyEvolveDelta` (the one gate) on the root validated here.
 */
function applyMain(args: EvolveArgs, cwd: string): void {
  let delta: unknown;
  try {
    delta = JSON.parse(fs.readFileSync(args.apply ?? "", "utf8"));
  } catch (err) {
    process.stderr.write(`[evolve-loop] ERROR: --apply needs a readable delta JSON (${(err as Error).message})\n`);
    process.exit(1);
  }
  if (!delta || typeof delta !== "object" || Array.isArray(delta) ||
      (delta as { schema_version?: unknown }).schema_version !== "guild.evolve_delta.v1") {
    process.stderr.write("[evolve-loop] ERROR: --apply needs a guild.evolve_delta.v1 object\n");
    process.exit(1);
  }
  const root = resolveGuildRoot(cwd);
  if (path.resolve(root) !== cwd) {
    process.stderr.write(`[evolve-loop] ERROR: --cwd ${cwd} is not a Guild root\n`);
    process.exit(1);
  }
  const receipt = enqueueT0Request({
    kind: "evolve",
    // A delta with no run scope queues on the same `evolve-apply` record the gate
    // uses for its security events.
    runId: args.runId ?? "evolve-apply",
    root,
    payload: { delta: delta as Record<string, unknown>, auto: args.auto, ...(args.runId ? { run_id: args.runId } : {}) },
    storage: createGuildStorage(root),
  });
  process.stdout.write(JSON.stringify(receipt) + "\n");
  process.exit(0);
}

function main(): void {
  let args: EvolveArgs;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`[evolve-loop] ERROR: ${(err as Error).message}\n`);
    process.exit(1);
  }
  // The layout gate reads the root this run WRITES (--cwd), not wherever it was
  // launched: a future layout there fails closed before any delta or history lands.
  ensureStorageLayout(path.resolve(args.cwd), { detectOnly: true });
  if (args.apply !== null) {
    applyMain(args, path.resolve(args.cwd));
    return;
  }
  const { skill, runId, proposedEdit, cwd: cwdArg } = args;

  if (!skill) {
    process.stderr.write("[evolve-loop] ERROR: --skill <slug> is required\n");
    process.exit(1);
  }
  if (!runId) {
    process.stderr.write("[evolve-loop] ERROR: --run-id <id> is required\n");
    process.exit(1);
  }

  const cwd = path.resolve(cwdArg);
  const live = findLiveSkillDir(cwd, skill!);
  if (!live) {
    process.stderr.write(
      `[evolve-loop] ERROR: live skill not found at ${durableGuildDir(cwd)}/skills/${skill}/SKILL.md, ` +
        `${cwd}/skills/<tier>/${skill}/SKILL.md, or the plugin install ` +
        `(GUILD_PLUGIN_ROOT/CLAUDE_PLUGIN_ROOT)\n`
    );
    process.exit(1);
  }

  // 1. Record the pre-edit baseline hash (KTD48 — no version tree).
  const baseline = baselineHash(live!.dir);

  // 2. Write pipeline.md.
  const evolveDir = path.join(durableGuildDir(cwd), "evolve", runId!);
  fs.mkdirSync(evolveDir, { recursive: true });
  const pipelineMd = buildPipelineMd({
    slug: skill!,
    runId: runId!,
    tier: live!.tier,
    liveDir: live!.dir,
    baseline,
    proposedEdit,
    cwd,
  });
  fs.writeFileSync(path.join(evolveDir, "pipeline.md"), pipelineMd, "utf8");

  process.stderr.write(
    `[evolve-loop] baseline ${baseline.slice(0, 12)}…\n[evolve-loop] pipeline.md → ${evolveDir}/pipeline.md\n[evolve-loop] STOPPED before promotion gate (step 8) — orchestrator takes over\n`
  );
  process.exit(0);
}

main();
