/**
 * hooks/lib/run-state.ts
 *
 * `guild.run_state.v1` — the in-flight DAG execution checkpoint (ADR-RE-1).
 *
 * ── BIND BY POINTER ────────────────────────────────────────────────────────
 * Canonical body + rationale: ADR: v2-runtime-and-execution-model (workspace decisions)
 *   §ADR-RE-1 ("Run-state checkpoint schema + resume protocol") and the frozen
 *   `guild.run_state.v1` body in §"New contracts". Registered in the
 *   contract-map (§B-post, post-v2 sibling) by the team lead.
 * This module is the runtime *realization* of that frozen body; it does NOT
 * re-spell the schema's rationale, invariants, or composition rules — read the
 * ADR. The TypeScript interface below mirrors the frozen field set verbatim.
 *
 * What it is (per ADR-RE-1):
 *   - Lives at `<runDir>/run-state.json` (`.guild/runs/<run-id>/run-state.json`).
 *   - Derived / rebuildable speed-cache for `/guild:resume` — NEVER the system
 *     of record (regenerable by scanning handoff receipts; deletable with zero
 *     data loss, mirroring CR-D's `initiatives-registry.yaml` posture).
 *   - Composes with the terminal `guild.provenance.v1` close record along the
 *     same axis as `guild.handoff.v2` → `guild.handoff_receipt.v1`.
 *
 * Write discipline (per ADR-RE-1 + CR-D, REUSED not reinvented):
 *   - Atomic write-temp-then-`rename` (`writeRunStateAtomic`).
 *   - Under the established per-run `.lock` discipline (`withStableLock` from
 *     `v1.4-lock.ts` — the single coordination primitive for ALL per-run shared
 *     state, so run-state writes serialize against counter / JSONL writers).
 *
 * Writer/reader matrix (ADR §"New contracts" table row 1):
 *   - `TaskCompleted` hook (this lib's primary caller) → terminal lane status
 *     (`done` / `failed`) + receipt_ref, after each lane terminates.
 *   - dispatch path (agent-team launcher, scripts/ — tooling-engineer) →
 *     `in_progress` transition + DAG seeding, via `markLaneInProgress` /
 *     `upsertLane`. THIS is the "where dispatch is observable" seam: the
 *     launcher owns the in_progress write; this lib exposes the helper it calls.
 *     (There is no Claude Code "TaskStarted" hook event, so the in_progress
 *     transition cannot be hook-driven — it is dispatch-owned by design.)
 *   - `/guild:resume` + `/guild:status` → readers (skill territory).
 *
 * Runner: imported by hooks/agent-team/task-completed.ts (tsx / esbuild dist).
 * Tests:  src/domains/lifecycle/runs/record/run-state.test.ts
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { guardRunWrite, withStableLock } from "../../../state";
import { runDirFor, withRunWrite } from "./run-write";
import { resolveGuildRoot } from "../../../state";
import { durableGuildDir } from "../../../state";

// ── Types (mirror the frozen guild.run_state.v1 body — ADR §"New contracts") ──

/** Lane status enum — frozen body. `dead` = retry budget exhausted (ADR-RE-2). */
export type LaneStatus =
  | "pending"
  | "in_progress"
  | "done"
  | "failed"
  | "dead"
  | "skipped";

/** Resolved model tier (cost ADR §2) — recorded per-lane. */
export type LaneTier = "cheap" | "mid" | "powerful";

/** R5 full host-native model parameter object. */
export interface LaneModelParams {
  /** Absent means Guild leaves model selection to the host default. */
  model?: string;
  effort?: string;
  reasoning?: string;
  thinking?: string;
  verbosity?: string;
  [key: string]: string | undefined;
}

/** Backward reference to one party's finalized receipt (§7a). */
export interface LaneAdjudicationRef {
  dispatch_id: string;
  /** sha256 hex of that party's finalized receipt. */
  receipt_hash: string;
}

/**
 * T7R-R1-B2: the §7a adjudication a lane's `independence` value comes FROM.
 * REQUIRED whenever `independence` is `"strong"` — `upsertLane` refuses the
 * write otherwise. `producer_ref.dispatch_id` must equal the lane key: a lane's
 * producing dispatch IS that lane, so an adjudication of any other dispatch
 * cannot authorize it. Persisted alongside the verdict so the shared artifact is
 * self-auditing — a reader re-verifies the claim against the named block rather
 * than trusting the string.
 */
export interface LaneIndependenceRef {
  producer_ref: LaneAdjudicationRef;
  reviewer_ref: LaneAdjudicationRef;
}

/** Per-lane DAG execution state, keyed by task-id in `RunStateV1.lanes`. */
export interface LaneState {
  /** Required. Lane lifecycle status. */
  status: LaneStatus;
  /** Resolved tier (cost ADR §2). Optional — absent until dispatch resolves it. */
  tier?: LaneTier;
  /**
   * EDIT-1 / TE-03: persisted routing decision for this lane.
   * Absent until dispatch routes the lane via `planTeamRouting`.
   * Written by the agent-team launcher's `onDecision` callback; read by
   * the receipt writer to confirm dual-persistence identity (TE-03 check (b)).
   */
  host?: {
    /** host_id that was actually selected to run this lane. */
    selected: string;
    /** true when the router fell back from the requested host (capability miss). */
    degraded: boolean;
    /** "weak" when reviewer shares the producer host OR the route was degraded. */
    independence: "strong" | "weak";
    /** REQUIRED when `independence` is "strong" (T7R-R1-B2) — the §7a block it came from. */
    independence_ref?: LaneIndependenceRef;
    /** Per-lane tier actually routed (ARCH-6 — may differ from plan estimate). */
    tier: LaneTier;
    /**
     * Concrete model resolved for the routed tier on the selected host.
     * Null means Guild has no mapped override and the host selects its default.
     */
    model: string | null;
    /** Full host-native model params; legacy `model` mirrors this object's model. */
    modelParams?: LaneModelParams;
  };
  /** Current attempt (ADR-RE-2). Defaults to 1. */
  attempt: number;
  /** Gating mirror of the plan lane. May be empty. */
  depends_on: string[];
  /** Pointer to the handoff receipt; null until the lane is done. */
  receipt_ref: string | null;
  /** Set on a lane a continuation took over complete from the run it continues. */
  inherited_from?: LaneInheritance;
  /** ISO-8601 last-update stamp for this lane. */
  updated_at: string;
}

/**
 * Where an inherited lane's receipt lives and what it was when inherited. The
 * receipt is read in place; it is accepted only while its digest and the lane's
 * plan entry still match these.
 */
export interface LaneInheritance {
  /** The run whose handoffs folder holds the receipt (the lane's originating run). */
  run_id: string;
  /** The receipt's file name in that run's handoffs folder. */
  receipt: string;
  receipt_digest: string;
  /** Digest of the lane's `## Lane:` entry in the plan, or null with no plan entry. */
  plan_lane_digest: string | null;
}

/** `guild.run_state.v1` — in-flight DAG execution checkpoint. */
export interface RunStateV1 {
  schema_version: "guild.run_state.v1";
  /** Required. The run this checkpoint tracks. */
  run_id: string;
  /** Required. Plan / spec slug. */
  plan_slug: string;
  /** Optional. null for one-off (links `guild.run_manifest.v1`). */
  program_id: string | null;
  /** Required. Which wave (0-based). */
  wave_index: number;
  /** Required. DAG lane state keyed by task-id. */
  lanes: Record<string, LaneState>;
  /** Required. Atomic-write stamp (ISO-8601). */
  last_checkpoint_at: string;
}

export const RUN_STATE_SCHEMA_VERSION = "guild.run_state.v1" as const;

// ── Seed / patch shapes ──────────────────────────────────────────────────────

/** Top-level run identity used to initialize a fresh checkpoint. */
export interface RunStateInit {
  /** Required. */
  runId: string;
  /** Plan/spec slug. Defaults to `runId` when omitted (best-effort). */
  planSlug?: string;
  /** Program link. null for one-off (default). */
  programId?: string | null;
  /** Wave index (0-based). Defaults to 0. */
  waveIndex?: number;
}

/** Partial lane update — only the supplied fields are merged. */
export interface LanePatch {
  status?: LaneStatus;
  tier?: LaneTier;
  /**
   * EDIT-1 / TE-03: routing decision block, mirroring `LaneState.host`.
   * All-optional (absent = preserve prior; present = overwrite the whole block).
   */
  host?: {
    selected: string;
    degraded: boolean;
    independence: "strong" | "weak";
    /** REQUIRED when `independence` is "strong" (T7R-R1-B2). */
    independence_ref?: LaneIndependenceRef;
    tier: LaneTier;
    model: string | null;
    modelParams?: LaneModelParams;
  };
  attempt?: number;
  depends_on?: string[];
  /** Pass `null` to clear; omit to preserve the prior value. */
  receipt_ref?: string | null;
  /** Mark the lane inherited from the run it continues. */
  inherited_from?: LaneInheritance;
}

// ── Path helpers ──────────────────────────────────────────────────────────────

/** `<runDir>/run-state.json` — the checkpoint path for a run directory. */
export function runStatePath(runDir: string): string {
  return path.join(runDir, "run-state.json");
}

// ── Read ──────────────────────────────────────────────────────────────────────

/**
 * Read + parse `run-state.json`. Returns null if the file is absent or corrupt
 * (the checkpoint is rebuildable, so a corrupt cache is non-fatal — callers
 * re-seed). NEVER throws.
 */
export function loadRunState(runDir: string): RunStateV1 | null {
  let raw: string;
  try {
    raw = fs.readFileSync(runStatePath(runDir), "utf8");
  } catch {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed) ||
    (parsed as Record<string, unknown>)["schema_version"] !== RUN_STATE_SCHEMA_VERSION
  ) {
    return null;
  }
  return parsed as RunStateV1;
}

// ── Atomic write (temp-then-rename) ────────────────────────────────────────────

/**
 * Atomic write of a full run-state object: write to a unique temp sibling, then
 * `rename` over the final path (rename is atomic on a single filesystem). Does
 * NOT take the lock — callers that mutate-then-write MUST hold `withStableLock`
 * (see `upsertLane`). Exposed for the launcher's full-rewrite seeding path.
 */
export function writeRunStateAtomic(runDir: string, state: RunStateV1): void {
  const finalPath = runStatePath(runDir);
  guardRunWrite(finalPath, () => {
    fs.mkdirSync(runDir, { recursive: true });
    const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2) + "\n", "utf8");
    try {
      fs.renameSync(tmpPath, finalPath);
    } catch (err) {
      // Clean up the temp file if the rename failed, then re-throw.
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        /* best-effort */
      }
      throw err;
    }
  });
}

// ── Locked read-modify-write ───────────────────────────────────────────────────

function newCheckpoint(init: RunStateInit, now: string): RunStateV1 {
  return {
    schema_version: RUN_STATE_SCHEMA_VERSION,
    run_id: init.runId,
    plan_slug: init.planSlug ?? init.runId,
    program_id: init.programId ?? null,
    wave_index: init.waveIndex ?? 0,
    lanes: {},
    last_checkpoint_at: now,
  };
}

/**
 * Upsert a single lane in the run-state checkpoint under the per-run `.lock`.
 *
 * Read-modify-write: loads the current checkpoint (or seeds a fresh one from
 * `init` when absent / corrupt), merges `patch` into `lanes[laneId]` preserving
 * any prior fields the patch does not set, stamps `updated_at` +
 * `last_checkpoint_at`, and writes atomically. Returns the resulting state.
 *
 * Top-level identity (plan_slug / program_id / wave_index) is preserved from an
 * existing checkpoint and only initialized from `init` on first write — so a
 * launcher-seeded slug/program survives later hook-driven terminal writes.
 */
export function upsertLane(
  runDir: string,
  init: RunStateInit,
  laneId: string,
  patch: LanePatch
): RunStateV1 {
  // T7-H2 (ported at the next-merge run-state relocation): refuse to persist an
  // unearned "strong" independence BEFORE the lock is taken and before any byte
  // is written — a refused write must leave the shareable checkpoint exactly as
  // it was. The guard lives in capability (`independence-record.ts`), and
  // capability↔lifecycle is a sanctioned cyclic edge (capability's run-binding
  // auth imports lifecycle), so it is reached via a LAZY require through
  // capability's PUBLIC index — deferring to call time (the settings-reader.ts
  // pattern) avoids a module-init half-load. T7R-R1-B2: `lane_id` is DERIVED from
  // this call's own `laneId`, never from the patch, and the receipt refs come
  // from the lane's own declared `independence_ref`; a "strong" with none refuses.
  //
  // GATED on `independence === "strong"` — the ONLY value `assertPersistableIndependence`
  // can reject. A hook heartbeat / `in_progress` transition never persists a strong
  // verdict, so this deferred require never runs there: without the gate the require
  // would drag the whole capability→lifecycle barrel (incl. a `require.main===module`
  // CLI module) into every hook bundle that writes run-state, whose entry-guard then
  // misfires at bundle runtime. A "weak"/absent independence is always persistable.
  if (patch.host?.independence === "strong") {
    // The require path is assembled at runtime (not a literal) so esbuild leaves
    // it EXTERNAL rather than inlining the capability index — whose barrel would
    // otherwise drag the whole capability→lifecycle graph (incl. `require.main`-
    // gated CLI modules) into every hook bundle that writes run-state. This branch
    // only runs when a "strong" verdict is being persisted, which happens solely on
    // the scripts/tsx path (launcher / receipt writer) where the module runs from
    // source and `../../capability` resolves; a hook never persists "strong", so the
    // require is never reached in a bundled context.
    // `eval("require")` returns the REAL runtime require untouched by esbuild's
    // static bundler (a plain `require("../config")` or a constant-foldable
    // path is inlined; this is not). No user input is involved — the module id is a
    // fixed string — and this line runs only on the scripts/tsx path.
    // eslint-disable-next-line no-eval, @typescript-eslint/no-require-imports
    const capability = (eval("require") as NodeRequire)("../../../config") as typeof import("../../../config");
    capability.assertPersistableIndependence(
      runDir,
      patch.host?.independence,
      `run-state lane "${laneId}"`,
      {
        lane_id: laneId,
        producer_ref: patch.host?.independence_ref?.producer_ref,
        reviewer_ref: patch.host?.independence_ref?.reviewer_ref,
      },
    );
  }
  return withStableLock(runDir, () => upsertLaneHeld(runDir, init, laneId, patch));
}

/** The upsert itself. The caller holds the run's lock. */
function upsertLaneHeld(
  runDir: string,
  init: RunStateInit,
  laneId: string,
  patch: LanePatch
): RunStateV1 {
  {
    const now = new Date().toISOString();
    const state = loadRunState(runDir) ?? newCheckpoint(init, now);
    const prev = state.lanes[laneId];

    const merged: LaneState = {
      status: patch.status ?? prev?.status ?? "pending",
      attempt: patch.attempt ?? prev?.attempt ?? 1,
      depends_on: patch.depends_on ?? prev?.depends_on ?? [],
      receipt_ref:
        patch.receipt_ref !== undefined
          ? patch.receipt_ref
          : prev?.receipt_ref ?? null,
      updated_at: now,
    };
    const tier = patch.tier ?? prev?.tier;
    if (tier !== undefined) merged.tier = tier;
    // EDIT-1 / TE-03: host block — patch wins; absent patch preserves prior.
    const host = patch.host ?? prev?.host;
    if (host !== undefined) merged.host = host;
    // A lane worked again in this run is no longer inherited.
    const inherited = patch.inherited_from ?? (patch.status === undefined && patch.receipt_ref === undefined ? prev?.inherited_from : undefined);
    if (inherited !== undefined) merged.inherited_from = inherited;

    state.lanes[laneId] = merged;
    state.last_checkpoint_at = now;
    writeRunStateAtomic(runDir, state);
    return state;
  }
}

/**
 * Dispatch-time seam (ADR-RE-1: "dispatch writes the in_progress transition").
 *
 * Called by the agent-team launcher (scripts/, tooling-engineer) when a lane is
 * dispatched to a worker — the observable dispatch point. Hooks do NOT call
 * this: there is no "TaskStarted" hook event, so the in_progress transition is
 * dispatch-owned by design. Exposed here so the writer and the schema live in
 * one place.
 */
export function markLaneInProgress(
  runDir: string,
  init: RunStateInit,
  laneId: string,
  opts: { tier?: LaneTier; attempt?: number; depends_on?: string[] } = {}
): RunStateV1 {
  return upsertLane(runDir, init, laneId, {
    status: "in_progress",
    tier: opts.tier,
    attempt: opts.attempt,
    depends_on: opts.depends_on,
  });
}

// ── R-016c — per-lane resume checkpoint ──────────────────────────────────────
//
// When `defaults.resume.enabled` is true (the documented default), a lane that
// exhausts its retry budget is marked `dead` in run-state AND a lightweight
// resume checkpoint is written to `<runDir>/lanes/<laneId>/resume.json`. The
// `/guild:resume` skill reads this file to know which dead lanes can be re-entered
// rather than re-running the entire wave.
//
// When `defaults.resume.enabled` is false, only the `dead` status is set in
// run-state — no checkpoint file is written (current behavior preserved; the
// config gate keeps the two code paths byte-identical to today when disabled).
//
// BIND BY POINTER — `defaults.resume.enabled` schema + default (true) live in
// `scripts/read-guild-config.ts` (DEFAULTS.resume.enabled). This tolerant reader
// does NOT re-validate; it mirrors the same default so a missing/malformed
// settings.json degrades gracefully to "enabled" rather than silently disabling
// resume for all operators.

/** Schema version for per-lane resume checkpoint files (guild.lane_resume.v1). */
export const LANE_RESUME_SCHEMA_VERSION = "guild.lane_resume.v1" as const;

/**
 * Per-lane resume checkpoint written at `<runDir>/lanes/<laneId>/resume.json`
 * when `defaults.resume.enabled` is true and a lane exhausts its retry budget.
 * Read by `/guild:resume` to identify resumable dead lanes.
 */
export interface LaneResumeCheckpoint {
  schema_version: typeof LANE_RESUME_SCHEMA_VERSION;
  lane_id: string;
  run_id: string;
  /** Total attempts that were made before the budget was exhausted. */
  attempts: number;
  /** ISO-8601 timestamp of the final (exhausting) attempt. */
  last_attempt_at: string;
  /** Error summary from the last attempt (truncated to 500 chars). Optional. */
  last_error?: string;
  /** ISO-8601 timestamp at which the checkpoint was written. */
  resumable_at: string;
}

/**
 * The signal emitted by the retry-lane (R-016a) when all attempts are exhausted.
 * Matches `scripts/lib/retry-lane.ts ExhaustionSignal` — kept in sync by contract.
 */
export interface LaneExhaustionSignal {
  attempts: number;
  lastAttemptAt: string;
  lastError?: string;
}

/** Path helper: `<runDir>/lanes/<laneId>/resume.json`. */
export function laneResumeCheckpointPath(runDir: string, laneId: string): string {
  return path.join(runDir, "lanes", laneId, "resume.json");
}

/**
 * Tolerant reader for `defaults.resume.enabled` from `<root>/.guild/settings.json`.
 * Returns `true` (the documented default) on any failure — mirrors `heartbeat.ts`
 * `readHeartbeatTimeoutMs` pattern: tolerant runtime reader, NOT the validator.
 */
export function readResumeEnabled(cwd: string): boolean {
  const settingsPath = path.join(durableGuildDir(resolveGuildRoot(cwd)), "settings.json");
  try {
    const raw = fs.readFileSync(settingsPath, "utf8");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const defs = parsed["defaults"];
    if (typeof defs === "object" && defs !== null && !Array.isArray(defs)) {
      const resume = (defs as Record<string, unknown>)["resume"];
      if (typeof resume === "object" && resume !== null && !Array.isArray(resume)) {
        const enabled = (resume as Record<string, unknown>)["enabled"];
        if (typeof enabled === "boolean") return enabled;
      }
    }
  } catch {
    /* missing file or parse error → default */
  }
  return true; // default: enabled (matches DEFAULTS.resume.enabled in read-guild-config.ts)
}

/**
 * Read a lane resume checkpoint if it exists. Returns null when absent or corrupt
 * (non-fatal: the checkpoint is advisory; `/guild:resume` re-scans if absent).
 */
export function loadLaneResumeCheckpoint(
  runDir: string,
  laneId: string
): LaneResumeCheckpoint | null {
  try {
    const raw = fs.readFileSync(laneResumeCheckpointPath(runDir, laneId), "utf8");
    const parsed = JSON.parse(raw) as LaneResumeCheckpoint;
    if (parsed?.schema_version !== LANE_RESUME_SCHEMA_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Mark a lane `dead` (retry budget exhausted) in the run-state checkpoint and,
 * when `defaults.resume.enabled` is true, write a per-lane resume checkpoint so
 * `/guild:resume` can re-enter this lane rather than re-running the whole wave.
 *
 * Called from the `onExhausted` callback in execute-plan's retry wrapper (R-016a/c
 * bridge). The callback closes over `runDir`, `init`, `laneId`, and `cwd` so
 * retry-lane.ts stays pure (no fs / config knowledge).
 *
 * @param runDir  Absolute path to `.guild/runs/<run-id>/`.
 * @param init    Run identity (passed to upsertLane for seeding when absent).
 * @param laneId  Task-id key matching `RunStateV1.lanes`.
 * @param signal  Exhaustion signal from the retry loop (R-016a contract).
 * @param cwd     Consuming-repo root — for reading `defaults.resume.enabled`.
 */
export function markLaneDead(
  runDir: string,
  init: RunStateInit,
  laneId: string,
  signal: LaneExhaustionSignal,
  cwd: string,
  binding_ref: string | undefined,
): RunStateV1 {
  // A Guild writer that presents a binding: the run's lock, the binding
  // verified, no close record, then both writes under the same lock.
  const root = path.resolve(runDir, "..", "..", "..");
  if (path.resolve(runDir) !== runDirFor(root, init.runId)) {
    throw new Error(`mark-lane-dead: ${runDir} is not the directory of run ${init.runId}`);
  }
  const resumeEnabled = readResumeEnabled(cwd);
  return withRunWrite({ root, run_id: init.runId, binding_ref }, () => {
    // 1. Always update run-state with dead status + final attempt count.
    const state = upsertLaneHeld(runDir, init, laneId, { status: "dead", attempt: signal.attempts });

    // 2. Write resume checkpoint only when defaults.resume.enabled is true.
    if (resumeEnabled) {
      const checkpoint: LaneResumeCheckpoint = {
        schema_version: LANE_RESUME_SCHEMA_VERSION,
        lane_id: laneId,
        run_id: init.runId,
        attempts: signal.attempts,
        last_attempt_at: signal.lastAttemptAt,
        resumable_at: new Date().toISOString(),
        ...(typeof signal.lastError === "string" ? { last_error: signal.lastError } : {}),
      };
      const checkpointPath = laneResumeCheckpointPath(runDir, laneId);
      fs.mkdirSync(path.dirname(checkpointPath), { recursive: true });
      const tmp = `${checkpointPath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(checkpoint, null, 2) + "\n", "utf8");
      fs.renameSync(tmp, checkpointPath);
    }
    return state;
  });
}
