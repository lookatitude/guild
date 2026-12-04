// The one helper for Guild writers that present a binding.
//
// It takes the run's lock, verifies the binding, checks there is no close
// record, and only then runs the change, still under the lock. A close takes
// the same lock and writes the close record inside it, so a change either lands
// wholly before the close or is refused after it. A writer that verified
// earlier and was paused while the run closed is refused when it resumes.

import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir } from "../state";
import { BindingRejectedError, verifyRunBinding, withRunBindingExclusion } from "./run-binding";

/** The record a close writes; its presence means the run is closed. */
export const RUN_CLOSE_RECORD_FILE = "provenance.json" as const;

export interface RunWriteAuthority {
  readonly root: string;
  readonly run_id: string;
  readonly binding_ref: string | undefined;
}

/** Refused because the run already has a close record. */
export class RunClosedError extends Error {
  readonly diagnostic = "run_closed" as const;
  constructor(readonly run_id: string) {
    super(`run_closed: ${run_id} has a close record; no write performed`);
    this.name = "RunClosedError";
  }
}

export function runDirFor(root: string, runId: string): string {
  return path.join(durableGuildDir(root), "runs", runId);
}

export function hasCloseRecord(root: string, runId: string): boolean {
  return fs.existsSync(path.join(runDirFor(root, runId), RUN_CLOSE_RECORD_FILE));
}

export interface RunWriteFaults {
  /** Called before the lock is taken; a test pauses a writer here. */
  readonly beforeLock?: () => void;
}

/**
 * Run `change` under the run's lock after verifying the binding and checking
 * there is no close record. Throws BindingRejectedError or RunClosedError and
 * runs nothing when either check fails.
 */
export function withRunWrite<T>(auth: RunWriteAuthority, change: (runDir: string) => T, faults: RunWriteFaults = {}): T {
  faults.beforeLock?.();
  return withRunBindingExclusion(auth.root, auth.run_id, () => {
    const verdict = verifyRunBinding({ root: auth.root, run_id: auth.run_id, binding_ref: auth.binding_ref });
    if (verdict.ok === false) throw new BindingRejectedError(verdict.reason, auth.run_id);
    if (hasCloseRecord(auth.root, auth.run_id)) throw new RunClosedError(auth.run_id);
    return change(runDirFor(auth.root, auth.run_id));
  });
}
