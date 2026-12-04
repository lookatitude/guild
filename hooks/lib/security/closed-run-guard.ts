/**
 * An agent's host-tool write into a closed run.
 *
 * A run directory whose close record (provenance.json) exists is finished: the
 * close, its repair and reconcile are the only writers allowed after it, and
 * they are Guild code, not host tools. A Write / Edit / MultiEdit /
 * NotebookEdit whose target resolves physically inside such a run is denied by
 * the PreToolUse handler, for every session, lead or worker. Containers under
 * runs/ (names starting with "_") are not runs and are not checked here.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { RUN_CLOSE_RECORD_FILE } from "../../../src/domains/lifecycle";
import { isWithin, realpathDeep, toolWriteTargets } from "./lane-wiki-guard.js";

export interface ClosedRunWrite {
  readonly target: string;
  readonly run_id: string;
}

/** The first target of this call inside a closed run under `runsRoot`, or null. */
export function closedRunWriteTarget(tool: string, input: Record<string, unknown>, runsRoot: string, cwd: string): ClosedRunWrite | null {
  const targets = toolWriteTargets(tool, input);
  if (targets.length === 0) return null;
  const root = realpathDeep(runsRoot);
  for (const t of targets) {
    const abs = realpathDeep(path.isAbsolute(t) ? t : cwd + path.sep + t);
    if (!isWithin(root, abs) || abs === root) continue;
    const runId = path.relative(root, abs).split(path.sep)[0] ?? "";
    if (runId === "" || runId.startsWith("_") || runId === "..") continue;
    if (fs.existsSync(path.join(root, runId, RUN_CLOSE_RECORD_FILE))) return { target: t, run_id: runId };
  }
  return null;
}
