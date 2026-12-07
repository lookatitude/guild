#!/usr/bin/env node
/**
 * description-optimizer — evolve step 9: derive a skill description from its
 * evals.json (deterministic heuristic, not an LLM). Emits one-line YAML
 * `description: <...>` on stdout and never writes to disk.
 *
 *   node runtime/scripts/description-optimizer.js --skill <slug> [--cwd <path>]
 *
 * Exit codes: 0 success, 1 bad input (missing --skill, evals.json not found or invalid).
 */

import * as fs from "node:fs";
import * as path from "node:path";

import {
  buildDescription,
  type DescriptionOptimizerEvals,
  findEvalsFile,
  parseDescriptionOptimizerArgs,
} from "../../domains/distribution";
import { durableGuildDir } from "../../domains/state";
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";

export function main(argv: string[] = process.argv.slice(2)): number {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const { skill, cwd: cwdArg } = parseDescriptionOptimizerArgs(argv);

  if (!skill) {
    process.stderr.write("[description-optimizer] ERROR: --skill <slug> is required\n");
    return 1;
  }

  const cwd = path.resolve(cwdArg);
  const evalsPath = findEvalsFile(cwd, skill);
  if (!evalsPath) {
    process.stderr.write(
      `[description-optimizer] ERROR: evals.json not found for skill "${skill}" under ` +
        `${durableGuildDir(cwd)}/skills/${skill}/, ${cwd}/skills/${skill}/, ${cwd}/skills/<tier>/${skill}/ ` +
        `for any tier under skills/, or the plugin install root\n`,
    );
    return 1;
  }

  let evals: DescriptionOptimizerEvals;
  try {
    const raw = JSON.parse(fs.readFileSync(evalsPath, "utf8"));
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.should_trigger) || !Array.isArray(raw.should_not_trigger)) {
      throw new Error("evals.json must have should_trigger and should_not_trigger arrays");
    }
    evals = raw as DescriptionOptimizerEvals;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[description-optimizer] ERROR: failed to parse evals.json at ${evalsPath}: ${msg}\n`);
    return 1;
  }

  const desc = buildDescription(skill, evals);
  process.stdout.write(`description: ${desc}\n`);
  process.stderr.write(`[description-optimizer] optimized description for ${skill} (${desc.length} chars)\n`);
  return 0;
}

if (require.main === module) {
  process.exit(main());
}
