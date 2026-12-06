/**
 * The bounded lifetime sweep, run at session start, from /guild:maintain gc and
 * by `guild run ensure`. It brings the run index in line with disk, parks idle
 * marked runs, reports runs it must leave alone, archives finished runs past
 * their age, ages memory files, and removes closed sessions' files.
 *
 * Parking measures a run's activity, then measures again under the run's lock
 * before it closes the run as resumable: an event that lands between the two
 * keeps the run open. A run with work in flight, a logical (v2) run, an
 * unmarked run and any run the caller names in `exclude` are never parked.
 * A marked live run with a close record has its interrupted close completed,
 * and a reconciled run its missing memory summary (close-sequence
 * repairRunClose); an unmarked run whose files disagree is only reported.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { readLifetimePolicy, type LifetimePolicy } from "../../../config";
import { StableLockTimeoutError, listRunDirs, locateRunDir, runArchiveDir, withStableLock } from "../../../state";
import { sweepMemoryLifetimes, type MemoryLifetimeResult } from "./memory-lifetime";
import { findActiveWork, measureRunActivityMs } from "../record/run-activity";
import { loadRunBinding } from "../controller/run-binding";
import { computeRunSummary, continuationsOf, syncRunIndex, type RunIndexSyncResult, type RunSummary } from "../record/run-index";
import { createRealEnv, createRunLifecycle, type CloseGateReconciler } from "../record/run-lifecycle";
import { journalEndsAtEnd } from "../../workflows/graphs/transition-journal";
import { reconcileRunGates } from "../../phases/gate-evaluators";
import { closedAtMs, isFinishedState, readRunFacts } from "../record/run-view";
import { repairRunClose } from "../record/close-sequence";
import { sweepFailedStarts, sweepSessionFiles } from "../record/session-run";

export interface NotParked {
  readonly run_id: string;
  readonly reason: string;
}

export interface LifetimeSweepReport {
  readonly index: RunIndexSyncResult;
  readonly parked: readonly string[];
  readonly not_parked: readonly NotParked[];
  /** Runs whose files disagree. Unmarked runs are left exactly as they are. */
  readonly inconsistent: readonly { readonly run_id: string; readonly marked: boolean; readonly problems: readonly string[] }[];
  readonly archived: readonly string[];
  /** Marked runs whose interrupted close or reconcile summary the sweep completed. */
  readonly repaired: readonly string[];
  /** Parked runs a new session may continue. */
  readonly continuable: readonly string[];
  readonly memory: MemoryLifetimeResult;
  /** Partial runs of starts whose process died, moved to runs/_failed-start/. */
  readonly failed_starts: readonly string[];
}

export interface LifetimeSweepOpts {
  readonly now?: () => Date;
  readonly policy?: LifetimePolicy;
  /** Runs never parked by this sweep, such as the run `guild run ensure` is returning. */
  readonly exclude?: readonly string[];
  /** Closes a run as resumable. Defaults to the shared close. */
  readonly park?: (runId: string) => void;
  readonly lockTimeoutMs?: number;
  /** Test seam: runs after the first measurement, before the run's lock is taken. */
  readonly beforeLock?: (runId: string) => void;
}

const DAY = 86_400_000;

function defaultPark(root: string): (runId: string) => void {
  return (runId) => {
    const binding = loadRunBinding({ root, run_id: runId });
    if (binding === null || binding.state !== "open") throw new Error(`run ${runId} has no open binding`);
    finishOrParkRun(root, runId, binding.binding_ref);
  };
}

/**
 * Session end, guild run close and the idle sweep end a run here: a run whose
 * transition journal ends at the end node is finished with status closed;
 * any other run, and one whose completion the gate reconciliation blocks, is
 * parked as resumable. The caller holds or takes the run's lock.
 */
export function finishOrParkRun(
  root: string,
  runId: string,
  bindingRef: string,
  opts: { reconcileGates?: CloseGateReconciler } = {},
): "closed" | "resumable" {
  const lifecycle = createRunLifecycle(
    createRealEnv(root, () => {
      throw new Error("ending a run never resolves a host");
    }),
  );
  const dir = locateRunDir(root, runId)?.dir;
  if (dir !== undefined && journalEndsAtEnd(dir)) {
    const r = lifecycle.closeRun(runId, { status: "closed", binding_ref: bindingRef, reconcileGates: opts.reconcileGates ?? reconcileRunGates });
    if (r.outcome !== "blocked") return "closed";
  }
  lifecycle.closeRun(runId, { status: "resumable", binding_ref: bindingRef });
  return "resumable";
}

function idleMs(policy: LifetimePolicy): number {
  return policy.idle_minutes * 60_000;
}

/**
 * Park one run now, whatever its idleness: used by session end. Returns null
 * when parked, else why not. A logical run, an unmarked run, a closed run and a
 * run with work in flight (including a managed launch whose host is running)
 * are left alone.
 */
export function parkRun(root: string, runId: string, opts: { park?: (runId: string) => void; lockTimeoutMs?: number } = {}): string | null {
  const located = locateRunDir(root, runId);
  if (located === null || located.location !== "live") return "no live run with that id";
  const facts = readRunFacts(located);
  return parkChecked(located.dir, facts.run_kind, facts.run_meta.protocol !== null, () => null, opts.park ?? defaultPark(root), opts.lockTimeoutMs, runId);
}

function parkChecked(
  dir: string,
  runKind: string | null,
  marked: boolean,
  stillDue: () => string | null,
  park: (runId: string) => void,
  lockTimeoutMs: number | undefined,
  runId: string,
  beforeLock?: (runId: string) => void,
): string | null {
  if (runKind === "v2") return "logical run: its lifetime is its segments'";
  if (!marked) return "unmarked run (started by an earlier version): reported, not modified";
  if (fs.existsSync(path.join(dir, "provenance.json"))) return "already closed";
  const active = findActiveWork(dir);
  if (active !== null) return active;
  beforeLock?.(runId);
  try {
    return withStableLock(
      dir,
      () => {
        if (fs.existsSync(path.join(dir, "provenance.json"))) return "closed while the sweep waited";
        const due = stillDue();
        if (due !== null) return due;
        const again = findActiveWork(dir);
        if (again !== null) return again;
        park(runId);
        return null;
      },
      { timeoutMs: lockTimeoutMs ?? 2_000 },
    );
  } catch (err) {
    if (err instanceof StableLockTimeoutError) return "run lock busy";
    return `park failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

/** Try to park one stale run. Returns null when parked, else why not. */
function tryPark(s: RunSummary, policy: LifetimePolicy, nowMs: number, opts: LifetimeSweepOpts, park: (runId: string) => void): string | null {
  if (opts.exclude?.includes(s.run_id)) return "excluded by the caller";
  const stillIdle = (): string | null => (nowMs - measureRunActivityMs(s.dir) <= idleMs(policy) ? "active again before the lock was taken" : null);
  return parkChecked(s.dir, s.run_kind, s.marked, stillIdle, park, opts.lockTimeoutMs, s.run_id, opts.beforeLock);
}

/** Whether a run may move to the archive now. */
function archivable(root: string, s: RunSummary, policy: LifetimePolicy, nowMs: number): boolean {
  if (s.location !== "live") return false;
  const age = (t: number | null): boolean => t !== null && nowMs - t > policy.archive_days * DAY;
  if (s.effective_state === "finished") return age(closedAtMs(s));
  if (s.effective_state === "reconciled") return age(s.disposition.mtime_ms);
  if (s.effective_state === "continued") {
    // A parked run stays where its continuations' receipts point until every
    // continuation has finished.
    const kids = continuationsOf(root, s.run_id).map((c) => computeRunSummary(root, c, policy, nowMs));
    return kids.length > 0 && kids.every((k) => isFinishedState(k.effective_state)) && kids.every((k) => age(closedAtMs(k) ?? k.disposition.mtime_ms));
  }
  return false;
}

export function sweepRunLifetimes(root: string, opts: LifetimeSweepOpts = {}): LifetimeSweepReport {
  const policy = opts.policy ?? readLifetimePolicy(root);
  const nowMs = (opts.now ?? (() => new Date()))().getTime();
  const park = opts.park ?? defaultPark(root);
  // A start whose process died is moved aside first, so no reader counts its run.
  const failedStarts = sweepFailedStarts(root, { ...(opts.now ? { now: opts.now } : {}) });
  syncRunIndex(root, policy, nowMs);

  const parked: string[] = [];
  const notParked: NotParked[] = [];
  const inconsistent: { run_id: string; marked: boolean; problems: string[] }[] = [];
  const archived: string[] = [];
  const repaired: string[] = [];
  for (const run of listRunDirs(root)) {
    if (run.location === "live") {
      try {
        if (repairRunClose(root, run.run_id, {}, opts.lockTimeoutMs ?? 2_000).outcome === "repaired") repaired.push(run.run_id);
      } catch (err) {
        if (!(err instanceof StableLockTimeoutError)) throw err;
      }
    }
    const s = computeRunSummary(root, run, policy, nowMs);
    if (s.problems.length > 0) inconsistent.push({ run_id: s.run_id, marked: s.marked, problems: [...s.problems] });
    if (s.effective_state === "stale") {
      const reason = tryPark(s, policy, nowMs, opts, park);
      if (reason === null) parked.push(s.run_id);
      else notParked.push({ run_id: s.run_id, reason });
      continue;
    }
    if (archivable(root, s, policy, nowMs)) {
      const target = path.join(runArchiveDir(root), s.run_id);
      if (!fs.existsSync(target)) {
        fs.mkdirSync(runArchiveDir(root), { recursive: true });
        fs.renameSync(s.dir, target);
        archived.push(s.run_id);
      }
    }
  }
  const memory = sweepMemoryLifetimes(root, policy, nowMs);
  sweepSessionFiles(root, { now: opts.now });
  const index = syncRunIndex(root, policy, nowMs);
  const continuable = listRunDirs(root)
    .map((r) => computeRunSummary(root, r, policy, nowMs))
    .filter((s) => s.effective_state === "parked" && s.marked)
    .map((s) => s.run_id);
  return { index, parked, not_parked: notParked, inconsistent, archived, repaired, continuable, memory, failed_starts: failedStarts };
}
