#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/run-lock.ts — the operator command for a reported run lock.
 *
 * A lock whose holder is on another host, carries no identity, or cannot be
 * judged alive or dead, and a break file left by a dead breaker, are reported
 * and never cleared automatically. This command shows such a lock and clears
 * it. It refuses to clear a lock whose holder is verified alive on this host.
 *
 * Usage:
 *   run-lock inspect <run-dir | exclusion-file>
 *   run-lock clear <run-dir | exclusion-file>
 *
 * A run directory names its per-run lock (<run-dir>/logs/.lock.exclusion);
 * any other path names an exclusion file directly (for example a run's
 * workflow-invocations.lock).
 *
 * Exit: 0 shown or cleared · 1 refused (live holder) · 2 usage.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { clearReportedLock, exclusionSentinelPath, inspectExclusion } from "../../domains/lifecycle";

export interface RunLockCliResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

const USAGE = "usage: run-lock inspect|clear <run-dir | exclusion-file>\n";

/** The exclusion file a path names. */
export function resolveExclusionPath(target: string): string {
  const abs = path.resolve(target);
  const asBreak = abs.endsWith(".break") ? abs.slice(0, -".break".length) : abs;
  let isDir = false;
  try {
    isDir = fs.statSync(asBreak).isDirectory();
  } catch {
    isDir = false;
  }
  return isDir ? exclusionSentinelPath(asBreak) : asBreak;
}

export function runLockCli(argv: readonly string[]): RunLockCliResult {
  const [verb, target, ...rest] = argv;
  if ((verb !== "inspect" && verb !== "clear") || target === undefined || rest.length > 0) {
    return { code: 2, stdout: "", stderr: USAGE };
  }
  const exclusion = resolveExclusionPath(target);
  if (verb === "inspect") {
    return { code: 0, stdout: JSON.stringify(inspectExclusion(exclusion), null, 2) + "\n", stderr: "" };
  }
  const result = clearReportedLock(exclusion);
  if (!result.cleared) {
    return {
      code: 1,
      stdout: JSON.stringify(result, null, 2) + "\n",
      stderr: `run-lock: refused: ${exclusion} is held by a live process on this host\n`,
    };
  }
  return { code: 0, stdout: JSON.stringify(result, null, 2) + "\n", stderr: "" };
}

if (require.main === module) {
  const r = runLockCli(process.argv.slice(2));
  process.stdout.write(r.stdout);
  process.stderr.write(r.stderr);
  process.exitCode = r.code;
}
