/**
 * hooks/lib/run-close.ts — the one run-close implementation.
 *
 * Two callers, one path (#277): the Stop hook (hooks/run-trace-close.ts, run id
 * from GUILD_RUN_ID) and the `run-trace close --run-id <id>` CLI
 * (hooks/run-trace.ts, no hook payload). Both call closeGuildRun, so the guards
 * (NN#7 started-run, Fix C active-work deferral, Blocker 2 premature-close
 * recovery, reopen-on-activity) and the close effects (provenance.json, run.yaml
 * flip, run_closed trace line, HK-09 checkpoint, corroborated touched tasks) are
 * identical. Diagnostics keep the caller's tag; the outcome tells the caller
 * what happened so the CLI can exit non-zero and the hook can stay exit-0.
 */

import * as fs from "fs";
import * as path from "path";

import {
  defaultResolveHost,
  emitRunClosed,
  newestPostCloseActivityMs,
} from "./run-trace.js";
import type { HookResolveHost } from "./run-trace.js";
// T3 §5: the reopen-on-activity leg re-opens the run's binding with the run's
// OWN exact nonce before re-closing (reopenRunBinding is fail-closed on
// absent/malformed/mismatched records). Rework F1: the nonce is CALLER-
// PRESENTED only (an explicit ref, or the GUILD_RUN_BINDING_REF env envelope
// naming this exact run). It is NEVER recovered from binding.json.
import {
  readHookBindingEnvelope,
  reopenRunBinding,
} from "../../scripts/lib/run-binding.js";
import { readScalarField } from "../../scripts/lib/frontmatter.js";
import { authorizeHookWrite } from "./hook-binding.js";
import { durableGuildDir, withStableLock } from "../../src/domains/state";
import {
  collectCorroboratedTouchedTasks,
  findActiveWork,
  findTerminalCheckpoint,
  isMarkedRun,
  journalEndsAtEnd,
  managedLaunchInFlight,
  type CloseGateReconciler,
} from "../../src/domains/lifecycle";

// Moved to the lifecycle domain, where the close sequence reads them under the
// run's lock; re-exported for the existing callers and tests.
export { collectCorroboratedTouchedTasks, findActiveWork, findTerminalCheckpoint };

/**
 * Tolerance window (ms) for the reopen-on-activity check (see header). Newer
 * activity strictly beyond this margin past `closed_at` is treated as a
 * genuinely later turn; activity within it is attributed to the close
 * operation's own second-precision timestamp + its own trace-line write.
 */
const REOPEN_TOLERANCE_MS = 2000;

// ── Blocker 2 — premature-close recovery (the upgrade race) ────────────────

/**
 * Deterministic, atomic recovery for the premature-terminal contradiction the
 * pre-Fix-C bundle left behind: `provenance.json` records a terminal status
 * (closed/failed) while `run.yaml` is still OPEN and workers are active.
 *
 * Scope is EXACTLY that contradiction class:
 *   - provenance terminal  AND  run.yaml `status: open`  → rewrite provenance
 *     atomically (temp+rename) to the non-terminal "resumable" status,
 *     preserving the stale terminal fields as premature_close_* audit metadata.
 *   - provenance absent/non-terminal, or run.yaml NOT open → do nothing (a
 *     genuinely closed run is never blindly reopened).
 *
 * Idempotent (a recovered record is non-terminal, so a second pass is a no-op)
 * and fail-safe (any read/parse failure recovers nothing — an unreadable
 * record cannot prove the contradiction). Runs BEFORE the active-work refusal
 * returns, so a Stop during active work leaves consistent durable state
 * instead of preserving "terminal AND active" forever.
 *
 * EXPORTED for the pinning tests (run-trace-close-active-guard.test.ts).
 */
export function recoverPrematureClose(runDir: string, activeWork: string): string | null {
  const provenanceFile = path.join(runDir, "provenance.json");
  let prov: Record<string, unknown>;
  try {
    prov = JSON.parse(fs.readFileSync(provenanceFile, "utf8")) as Record<string, unknown>;
  } catch {
    return null; // absent/unreadable — nothing to recover
  }
  const status = prov["status"];
  if (status !== "closed" && status !== "failed") return null; // non-terminal — consistent

  let runYamlOpen = false;
  try {
    runYamlOpen = readScalarField(
      fs.readFileSync(path.join(runDir, "run.yaml"), "utf8"),
      "status",
    ) === "open";
  } catch {
    return null; // unreadable run.yaml cannot prove the contradiction
  }
  if (!runYamlOpen) return null; // run genuinely closed — never blindly reopen

  const recovered = {
    ...prov,
    status: "resumable",
    premature_close_previous_status: status,
    premature_close_recovered_at: new Date().toISOString(),
    premature_close_reason: `premature terminal provenance while run.yaml is open and ${activeWork}`,
  };
  const tmpPath = `${provenanceFile}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(recovered, null, 2) + "\n", "utf8");
  try {
    fs.renameSync(tmpPath, provenanceFile);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      /* best-effort temp cleanup */
    }
    throw err;
  }
  return `recovered premature terminal provenance (was "${String(status)}", now "resumable")`;
}

// ── #277 — the shared close path ──────────────────────────────────────────

export type RunCloseOutcome =
  | "closed" // first close of an open run
  | "reclosed" // a terminal run with later activity was closed again
  | "not_started" // no run.yaml — NN#7, never fabricate a close
  | "deferred" // Fix C — workers still active
  | "managed" // a managed launch's host is running; its host exit closes the run
  | "already_closed" // terminal, no newer activity — idempotent no-op
  | "binding_rejected" // caller did not present this run's nonce
  | "repaired" // a marked run's interrupted close was completed (no nonce)
  | "blocked" // a gate is not passed; only its outcome was recorded
  | "incomplete" // a marked run whose journal does not end at the end node; a turn end leaves it open
  | "failed"; // closeRun threw or left no terminal pointer

export interface CloseGuildRunOpts {
  /** Diagnostic tag, e.g. "run-trace-close" (hook) or "run-trace" (CLI). */
  tag: string;
  /** Explicit binding nonce; else the env envelope must name this run. */
  bindingRef?: string;
  /** The status the close writes (default closed). */
  status?: "closed" | "failed" | "resumable";
  /** Gate reconciliation run by the close before its commit point. */
  reconcileGates?: CloseGateReconciler;
  resolveHost?: HookResolveHost;
}

/**
 * The turn-end close decision, run last after reflection, the learning
 * backstop and the lifecycle gate. A marked run is closed at a turn end only
 * when its transition journal ends at the end node, read under the run's lock,
 * and then with status closed, through the close's gate reconciliation; a
 * blocked reconciliation leaves it open as completion blocked. A managed
 * launch is never closed here. A marked run with a close record is repaired.
 * An unmarked run keeps the legacy close.
 */
export function closeAtTurnEnd(root: string, runId: string, opts: Omit<CloseGuildRunOpts, "status">): RunCloseOutcome {
  const runDir = path.join(durableGuildDir(root), "runs", runId);
  if (!fs.existsSync(path.join(runDir, "run.yaml"))) return "not_started";
  if (managedLaunchInFlight(runDir) !== null) return "managed";
  if (!isMarkedRun(runDir) || fs.existsSync(path.join(runDir, "provenance.json"))) return closeGuildRun(root, runId, opts);
  return withStableLock(runDir, () =>
    journalEndsAtEnd(runDir) ? closeGuildRun(root, runId, { ...opts, status: "closed" }) : "incomplete",
  );
}

/**
 * Close `runId` under `root`. Writes the same stderr diagnostics the Stop hook
 * always wrote for the deferred / re-close / refusal legs; the silent outcomes
 * (not_started, already_closed) write nothing and leave messaging to the caller.
 */
export function closeGuildRun(root: string, runId: string, opts: CloseGuildRunOpts): RunCloseOutcome {
  const tag = opts.tag;
  const resolveHost = opts.resolveHost ?? defaultResolveHost;
  const runDir = path.join(durableGuildDir(root), "runs", runId);
  // NN#7 guard — only close a run B2's startRun actually opened.
  if (!fs.existsSync(path.join(runDir, "run.yaml"))) return "not_started";

  // A managed launch's intermediate turn ends never close its run: the managed
  // worker closes it when the host exits.
  if (managedLaunchInFlight(runDir) !== null) return "managed";

  // A marked run (3.4.0 or later) goes through the close sequence alone: its
  // admission checks (binding, workers, pending operation, cells) run under the
  // run's lock, a close record already present is repaired without a nonce,
  // and it is closed once: no premature-close rewrite, no re-close.
  if (isMarkedRun(runDir)) {
    return emitRunClosed(root, runId, resolveHost, {
      status: opts.status ?? "closed",
      ...(opts.bindingRef !== undefined ? { binding_ref: opts.bindingRef } : {}),
      ...(opts.reconcileGates !== undefined ? { reconcileGates: opts.reconcileGates } : {}),
    });
  }

  // Fix C — active-worker close guard: a close from ANY session bound to this
  // run (including a redundant launcher-created orchestrator) must not close
  // the run while a lane is in_progress or a teammate's task-cell attempt is
  // non-terminal. Deferred, never lost — see findActiveWork's header.
  const activeWork = findActiveWork(runDir);
  if (activeWork !== null) {
    // Blocker 2 — BEFORE refusing, reconcile the premature-close upgrade race:
    // a stale terminal provenance record contradicting this run's open
    // run.yaml is atomically rewritten to "resumable" so durable state is
    // consistent-open instead of "terminal AND active" forever. The rewrite is
    // a write, so it needs the caller-presented nonce like every other leg.
    try {
      const auth = authorizeHookWrite(root, { runId, bindingRef: opts.bindingRef });
      const recovered = auth.ok === false ? null : recoverPrematureClose(runDir, activeWork);
      if (recovered !== null) {
        process.stderr.write(`[${tag}] ${runId}: ${recovered}.\n`);
      }
    } catch (err) {
      process.stderr.write(
        `[${tag}] WARN: premature-close recovery failed for ${runId}: ` +
          `${err instanceof Error ? err.message : String(err)} — close still refused.\n`,
      );
    }
    process.stderr.write(
      `[${tag}] refusing to close ${runId}: ${activeWork} — workers are still ` +
        `active; the close is deferred until they terminate.\n`,
    );
    return "deferred";
  }

  // Already closed? Check whether it's GENUINELY done or whether more tool
  // activity landed after the earlier close (reopen-on-activity, see the
  // run-trace-close.ts header).
  let reclosing = false;
  const provenanceFile = path.join(runDir, "provenance.json");
  if (fs.existsSync(provenanceFile)) {
    let terminal = true; // conservative default: an unreadable provenance.json is never reopened
    let closedAtMs = 0;
    try {
      const prov = JSON.parse(fs.readFileSync(provenanceFile, "utf8")) as {
        status?: string;
        closed_at?: string;
      };
      terminal = prov.status === "closed" || prov.status === "failed";
      closedAtMs = typeof prov.closed_at === "string" ? Date.parse(prov.closed_at) : 0;
    } catch {
      /* unreadable provenance.json — terminal stays true, closedAtMs stays 0 */
    }
    if (terminal) {
      const latestActivityMs = newestPostCloseActivityMs(root, runId);
      // Tolerance absorbs two sources of same-invocation "self" lag that are
      // NOT genuine later activity: (a) `closed_at` is second-precision
      // (env.now() strips milliseconds — see lib/run-trace.ts), so it is
      // always <= the real wall-clock instant it was captured at; (b)
      // emitRunClosed's OWN run_closed trace-line append lands in
      // logs/v1.4-events.jsonl (one of the candidate files) a few ms AFTER
      // `closed_at` was computed, as an unavoidable side effect of the close
      // that just happened. REOPEN_TOLERANCE_MS is generous relative to (a)+(b)
      // (well under a second in practice) while staying far below the gap a
      // genuinely later assistant turn would produce (seconds to minutes).
      const noNewActivity =
        latestActivityMs === 0 ||
        !Number.isFinite(closedAtMs) ||
        latestActivityMs <= closedAtMs + REOPEN_TOLERANCE_MS;
      if (noNewActivity) return "already_closed"; // genuinely done — idempotent no-op
      process.stderr.write(
        `[${tag}] run ${runId} received tool activity after its prior close ` +
          `(closed_at=${new Date(closedAtMs).toISOString()}) — re-closing with the latest state.\n`,
      );
      // T3 §5: the run is being REOPENED (it was not genuinely done), so its
      // binding state follows — reopen with the run's own exact nonce, fail
      // closed on absent/malformed/mismatch. Rework F1: the nonce is the
      // caller-presented ref or the env envelope naming this exact run — never
      // recovered from binding.json. Without it the re-close is refused
      // (emitRunClosed also fails closed downstream).
      const envelope = readHookBindingEnvelope(process.env);
      const recloseRef =
        opts.bindingRef ?? (envelope && envelope.run_id === runId ? envelope.binding_ref : undefined);
      if (recloseRef === undefined) {
        process.stderr.write(
          `[${tag}] WARN: binding_rejected — cannot re-close ${runId}: the ` +
            `GUILD_RUN_BINDING_REF envelope does not name this run. No write performed.\n`,
        );
        return "binding_rejected";
      }
      try {
        reopenRunBinding({ root, run_id: runId }, recloseRef);
      } catch (err) {
        process.stderr.write(
          `[${tag}] WARN: ${err instanceof Error ? err.message : String(err)} — ` +
            `re-close refused (fail closed).\n`,
        );
        return "binding_rejected";
      }
      reclosing = true;
      // Fall through — recompute + re-emit the close below.
    }
    // terminal === false (e.g. status: "resumable") falls through unconditionally.
  }

  // HK-09 and the corroborated touched tasks are read by the close itself,
  // under the run's lock.
  const emitted = emitRunClosed(root, runId, resolveHost, {
    status: opts.status ?? "closed",
    ...(opts.bindingRef !== undefined ? { binding_ref: opts.bindingRef } : {}),
    ...(opts.reconcileGates !== undefined ? { reconcileGates: opts.reconcileGates } : {}),
  });
  if (emitted !== "closed") return emitted === "already_closed" || emitted === "repaired" ? "failed" : emitted;
  return reclosing ? "reclosed" : "closed";
}
