// What the close reads about a run before and while it closes it: whether a
// worker is still active, the tasks whose completion two production records
// corroborate, and the final learning checkpoint. Pure reads of the run
// directory; the close calls them under the run's lock.

import * as fs from "node:fs";
import * as path from "node:path";

/** A close refused because a worker of the run is still active. */
export class ActiveWorkError extends Error {
  readonly diagnostic = "active_work" as const;
  constructor(readonly run_id: string, readonly detail: string) {
    super(`active_work: ${run_id}: ${detail}`);
    this.name = "ActiveWorkError";
  }
}

const SAFE_TASK_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/;
const TERMINAL_LANE_STATUSES = new Set(["done", "failed", "dead", "skipped"]);
const MAX_PROVENANCE_LANES = 512;
const MAX_ATTEMPTS_PER_LANE = 64;

function readRegularJson(filePath: string): Record<string, unknown> | null {
  let descriptor: number | null = null;
  try {
    const stats = fs.lstatSync(filePath);
    if (!stats.isFile() || stats.isSymbolicLink()) return null;
    descriptor = fs.openSync(filePath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    if (!fs.fstatSync(descriptor).isFile()) return null;
    const parsed: unknown = JSON.parse(fs.readFileSync(descriptor, "utf8"));
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  } finally {
    if (descriptor !== null) fs.closeSync(descriptor);
  }
}

function pathIsPhysicallyContained(parent: string, candidate: string): boolean {
  try {
    const realParent = fs.realpathSync(parent);
    const realCandidate = fs.realpathSync(candidate);
    return realCandidate.startsWith(`${realParent}${path.sep}`);
  } catch {
    return false;
  }
}

function directoryChainIsPhysical(parent: string, candidate: string): boolean {
  const relative = path.relative(parent, candidate);
  if (relative.length === 0 || relative.startsWith("..") || path.isAbsolute(relative)) return false;
  let current = parent;
  try {
    for (const segment of relative.split(path.sep)) {
      current = path.join(current, segment);
      const stats = fs.lstatSync(current);
      if (!stats.isDirectory() || stats.isSymbolicLink()) return false;
    }
    return pathIsPhysicallyContained(parent, candidate);
  } catch {
    return false;
  }
}

/**
 * Derive terminal task provenance from the two production-owned dispatch
 * records that must agree: run-state's terminal lane and the immutable
 * task-cell attempt for that same run + logical task. A hand-authored lane,
 * a symlinked tree, a mismatched run/task id, or an unbounded checkpoint earns
 * no provenance claim.
 */
export function collectCorroboratedTouchedTasks(runDir: string, runId: string): string[] {
  const state = readRegularJson(path.join(runDir, "run-state.json"));
  const lanes = state?.["lanes"];
  if (
    state?.["schema_version"] !== "guild.run_state.v1" ||
    state?.["run_id"] !== runId ||
    lanes === null || typeof lanes !== "object" || Array.isArray(lanes)
  ) return [];

  const entries = Object.entries(lanes as Record<string, unknown>);
  if (entries.length === 0 || entries.length > MAX_PROVENANCE_LANES) return [];
  const touched: string[] = [];

  for (const [taskId, rawLane] of entries) {
    if (!SAFE_TASK_ID.test(taskId) || rawLane === null || typeof rawLane !== "object" || Array.isArray(rawLane)) continue;
    const lane = rawLane as Record<string, unknown>;
    if (typeof lane["status"] !== "string" || !TERMINAL_LANE_STATUSES.has(lane["status"])) continue;

    const attemptsDir = path.join(runDir, "task-cells", taskId, "attempts");
    if (!directoryChainIsPhysical(runDir, attemptsDir)) continue;
    let attemptNames: string[];
    try {
      attemptNames = fs.readdirSync(attemptsDir)
        .filter((name) => SAFE_TASK_ID.test(name))
        .sort();
    } catch {
      continue;
    }
    if (attemptNames.length === 0 || attemptNames.length > MAX_ATTEMPTS_PER_LANE) continue;

    const corroborated = attemptNames.some((attemptName) => {
      const attemptPath = path.join(attemptsDir, attemptName, "attempt.json");
      if (!directoryChainIsPhysical(runDir, path.dirname(attemptPath)) || !pathIsPhysicallyContained(runDir, attemptPath)) return false;
      const attempt = readRegularJson(attemptPath);
      return attempt?.["schema_version"] === "guild.task_attempt.v1"
        && attempt["run_id"] === runId
        && attempt["logical_task_id"] === taskId
        && attempt["immutable"] === true
        && typeof attempt["terminal_state"] === "string"
        && attempt["terminal_state"].length > 0
        && typeof attempt["terminated_at"] === "string"
        && Number.isFinite(Date.parse(attempt["terminated_at"]));
    });
    if (corroborated) touched.push(taskId);
  }

  return touched.sort();
}

// ── Fix C (run-identity-and-dispatch) — active-worker close guard ─────────

/**
 * Deterministic, file-based liveness check: is any worker of this run still
 * active? Two legs, both pure reads:
 *
 *   1. `run-state.json` carries a lane with status "in_progress" — the
 *      dispatch-time DAG says a lane is mid-flight.
 *   2. Any `task-cells/<task>/attempts/<n>/attempt.json` records
 *      `terminal_state: null` — a spawned teammate instance that has not been
 *      terminated (the durable liveness record of the agent-team runtime).
 *
 * Returns a human-readable reason when active work is found, null otherwise.
 *
 * WHY: the launcher-created (redundant) orchestrator's Stop hook closed
 * run-20260811-000117-run-identity-and-dispatch while its tooling-engineer
 * worker held a live non-terminal attempt. Closing is DEFERRED, not lost: the
 * next Stop after the workers terminate closes normally, and a genuinely
 * abandoned run is left to the sweep. Fail direction: unreadable/malformed records cannot PROVE liveness,
 * so they never block the close — only a readable in_progress lane or a
 * readable non-terminal attempt defers it.
 *
 * EXPORTED for the pinning tests (run-trace-close-active-guard.test.ts).
 */
export function findActiveWork(runDir: string): string | null {
  // Leg 1 — run-state lanes.
  try {
    const raw = fs.readFileSync(path.join(runDir, "run-state.json"), "utf8");
    const parsed = JSON.parse(raw) as {
      schema_version?: string;
      lanes?: Record<string, { status?: string }>;
    };
    if (parsed?.schema_version === "guild.run_state.v1" && parsed.lanes) {
      for (const [laneId, lane] of Object.entries(parsed.lanes)) {
        if (lane?.status === "in_progress") {
          return `run-state lane "${laneId}" is in_progress`;
        }
      }
    }
  } catch {
    /* unreadable run-state proves nothing — never blocks the close */
  }

  // Leg 2 — non-terminal task-cell attempts.
  const cellsRoot = path.join(runDir, "task-cells");
  try {
    for (const cell of fs.readdirSync(cellsRoot, { withFileTypes: true })) {
      if (!cell.isDirectory()) continue;
      const attemptsDir = path.join(cellsRoot, cell.name, "attempts");
      let attempts: fs.Dirent[];
      try {
        attempts = fs.readdirSync(attemptsDir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const attempt of attempts) {
        if (!attempt.isDirectory()) continue;
        try {
          const record = JSON.parse(
            fs.readFileSync(path.join(attemptsDir, attempt.name, "attempt.json"), "utf8"),
          ) as { schema_version?: string; attempt_id?: string; terminal_state?: unknown };
          if (
            record?.schema_version === "guild.task_attempt.v1" &&
            record.terminal_state === null
          ) {
            return `task-cell attempt "${record.attempt_id ?? `${cell.name}/${attempt.name}`}" is non-terminal`;
          }
        } catch {
          /* unreadable attempt proves nothing */
        }
      }
    }
  } catch {
    /* no task-cells tree — nothing to defer on */
  }

  return null;
}

// ── HK-09 — terminal learning checkpoint resolution ───────────────────────

/**
 * Find the terminal `guild.learning_checkpoint.v1` YAML for the given run.
 *
 * Preference order:
 *   1. `reflection-<runId>.yaml` (the terminal phase) — preferred regardless
 *      of mtime, as reflection is always the last phase in the lifecycle.
 *   2. Last-modified `.yaml` file in the `learning/` directory — fallback
 *      when no reflection-phase checkpoint was written (e.g. run stopped
 *      mid-lifecycle).
 *
 * Returns `null` when:
 *   - the `learning/` directory does not exist, or
 *   - the `learning/` directory has no `.yaml` files.
 *
 * EXPORTED: consumed by tests (TDD) and callable by future tooling.
 */
export function findTerminalCheckpoint(runDir: string, runId: string): string | null {
  const learningDir = path.join(runDir, "learning");
  if (!fs.existsSync(learningDir)) return null;

  // 1. Prefer the reflection-phase checkpoint (always the terminal phase).
  const reflectionFile = path.join(learningDir, `reflection-${runId}.yaml`);
  if (fs.existsSync(reflectionFile)) return reflectionFile;

  // 2. Fall back to the last-modified .yaml file.
  let yamlFiles: string[];
  try {
    yamlFiles = fs.readdirSync(learningDir).filter((f) => f.endsWith(".yaml"));
  } catch {
    return null;
  }
  if (yamlFiles.length === 0) return null;

  const sorted = yamlFiles
    .map((f) => path.join(learningDir, f))
    .sort((a, b) => {
      try {
        return fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs;
      } catch {
        return 0;
      }
    });

  return sorted[0] ?? null;
}
