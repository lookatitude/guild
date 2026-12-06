#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/flip-report.ts
 *
 * Implements guild-plan.md §11.2 step 6 — benchmark + flip report.
 * Reads paired-subagent grading at .guild/evolve/<run-id>/grading.json (expects
 * {current: [...], proposed: [...]} with per-case {case_id, passed, ms, tokens}),
 * computes per-case P→F (regression) and F→P (fix), aggregates pass_rate +
 * duration_ms + total_tokens with mean±stddev + delta. Writes a human-readable
 * markdown report.
 *
 * Usage:
 *   src/runtime/cli/flip-report.ts --run-id <id> [--cwd <path>] [--out <path>]
 *
 * Options:
 *   --run-id <id>   (required) The evolve run to report on.
 *   --cwd <path>    (optional, default ".") Repo root.
 *                   Reads <cwd>/.guild/evolve/<run-id>/grading.json.
 *   --out <path>    (optional, default <cwd>/.guild/evolve/<run-id>/flip-report.md).
 *
 * Reads:  <cwd>/.guild/evolve/<run-id>/grading.json
 * Writes: <cwd>/.guild/evolve/<run-id>/flip-report.md  (or --out override)
 *
 * Exit codes:
 *   0  Success.
 *   1  Bad input (missing --run-id, grading.json missing or malformed).
 *   2  Internal error.
 *
 * Invariant: never writes to .guild/wiki/. Writes only to the run-specific
 *             flip-report.md under .guild/evolve/<run-id>/.
 */

import * as fs from "fs";
import * as path from "path";
import { durableGuildDir } from "../../domains/state";
import { buildFlipReport as buildReport, validateGrading, type Grading } from "../../domains/evolve";
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";

// ── CLI parsing ────────────────────────────────────────────────────────────

function parseArgs(argv: string[]): {
  runId: string | null;
  cwd: string;
  out: string | null;
} {
  let runId: string | null = null;
  let cwd = ".";
  let out: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--run-id" && i + 1 < argv.length) runId = argv[++i];
    else if (argv[i] === "--cwd" && i + 1 < argv.length) cwd = argv[++i];
    else if (argv[i] === "--out" && i + 1 < argv.length) out = argv[++i];
  }

  return { runId, cwd, out };
}

// ── Validation ─────────────────────────────────────────────────────────────

// ── Main ───────────────────────────────────────────────────────────────────

function main(): void {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const { runId, cwd: cwdArg, out: outArg } = parseArgs(process.argv.slice(2));

  if (!runId) {
    process.stderr.write("[flip-report] ERROR: --run-id <id> is required\n");
    process.exit(1);
  }

  const cwd = path.resolve(cwdArg);
  const gradingFile = path.join(durableGuildDir(cwd), "evolve", runId, "grading.json");
  const defaultOut = path.join(durableGuildDir(cwd), "evolve", runId, "flip-report.md");
  const outFile = outArg ? path.resolve(outArg) : defaultOut;

  if (!fs.existsSync(gradingFile)) {
    process.stderr.write(
      `[flip-report] ERROR: grading.json not found: ${gradingFile}\n`
    );
    process.exit(1);
  }

  let grading: Grading;
  try {
    const raw = JSON.parse(fs.readFileSync(gradingFile, "utf8"));
    grading = validateGrading(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(
      `[flip-report] ERROR: failed to parse grading.json: ${msg}\n`
    );
    process.exit(1);
    return;
  }

  const report = buildReport(runId, grading);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, report, "utf8");

  process.stderr.write(
    `[flip-report] wrote flip report for run ${runId} → ${outFile}\n`
  );
  process.exit(0);
}

main();
