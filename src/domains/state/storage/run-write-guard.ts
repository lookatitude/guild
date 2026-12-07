// The run-write guard: the run lock and the close check for a Guild write into
// a run directory, at the level of the write itself.
//
// A write whose target lies inside `.guild/runs/<run-id>/` takes that run's
// lock (re-entrant, so a writer already holding it, such as withRunWrite or the
// close, passes straight through), and is refused when the run has a close
// record. Only the close, its repair and reconcile continue after the record:
// they run inside withCloseWrites, and there only the files they may still
// write are let through. A change therefore lands wholly before a close or is
// refused after it.
// Binding verification stays with the caller's authority (withRunWrite, the
// hook binding guard); this guard is what every such writer shares.
//
// It lives in state, below every domain that writes run files, because the
// security, telemetry and config writers cannot import lifecycle.

import * as fs from "node:fs";
import * as path from "node:path";

import { sealSet } from "../../kernel";
import { exclusionSentinelPath, holdsExclusionSync, withStableLock } from "./stable-lock";

/** The record a close writes; its presence means the run is closed. */
export const RUN_CLOSE_RECORD_FILE = "provenance.json" as const;

/** Files a close and its repair may write after the close record (relative to the run dir). */
export const WRITES_ALLOWED_AFTER_CLOSE: ReadonlySet<string> = sealSet<string>([
  "run.yaml",
  "logs/v1.4-events.jsonl",
  "binding.json",
  "disposition.json",
  "logs/.lock",
  "logs/.lock.exclusion",
  "logs/.lock.exclusion.break",
], "WRITES_ALLOWED_AFTER_CLOSE");

/** Refused because the run already has a close record. */
export class RunClosedError extends Error {
  readonly diagnostic = "run_closed" as const;
  constructor(readonly run_id: string) {
    super(`run_closed: ${run_id} has a close record; no write performed`);
    this.name = "RunClosedError";
  }
}

const RUN_TARGET = /^(.*[\\/]\.guild[\\/]runs[\\/](run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}))(?:[\\/](.*))?$/;

/** Run directories whose close, close repair or reconcile is running in this process. */
const CLOSE_WRITES = new Map<string, number>();

/**
 * Run `fn` as the close, its repair or reconcile of the run at `runDir`: inside
 * it, the files in WRITES_ALLOWED_AFTER_CLOSE and the close record itself may
 * still be written after the close record exists. The caller holds the run's
 * lock, so no other writer of this run is running at the same time.
 */
export function withCloseWrites<T>(runDir: string, fn: () => T): T {
  const key = path.resolve(runDir);
  CLOSE_WRITES.set(key, (CLOSE_WRITES.get(key) ?? 0) + 1);
  try {
    return fn();
  } finally {
    const depth = (CLOSE_WRITES.get(key) ?? 1) - 1;
    if (depth === 0) CLOSE_WRITES.delete(key);
    else CLOSE_WRITES.set(key, depth);
  }
}

function closeMayWrite(runDir: string, rel: string): boolean {
  return (CLOSE_WRITES.get(path.resolve(runDir)) ?? 0) > 0 && (rel === RUN_CLOSE_RECORD_FILE || WRITES_ALLOWED_AFTER_CLOSE.has(rel));
}

/** The run a target path is inside, or null for a path outside any run directory. */
export function runOfTarget(target: string): { readonly run_dir: string; readonly run_id: string; readonly rel: string } | null {
  const m = RUN_TARGET.exec(path.resolve(target));
  if (m === null) return null;
  return { run_dir: m[1] as string, run_id: m[2] as string, rel: (m[3] ?? "").split(path.sep).join("/") };
}

/**
 * Run `change`, which writes `target`, under the run's lock and only if the run
 * has no close record (or the caller is the close, its repair or reconcile,
 * inside withCloseWrites, and the target is a file it may still write). A
 * target outside any run directory, or in a run directory that does not exist
 * yet, is written as it is: there is no run to protect.
 */
export function guardRunWrite<T>(target: string, change: () => T): T {
  const run = runOfTarget(target);
  if (run === null || !fs.existsSync(run.run_dir)) return change();
  const check = (): T => {
    if (!closeMayWrite(run.run_dir, run.rel) && fs.existsSync(path.join(run.run_dir, RUN_CLOSE_RECORD_FILE))) {
      throw new RunClosedError(run.run_id);
    }
    return change();
  };
  if (holdsExclusionSync(exclusionSentinelPath(run.run_dir))) return check();
  return withStableLock(run.run_dir, check);
}
