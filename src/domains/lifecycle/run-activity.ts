/**
 * What a run is doing right now, read from its files: when it last did
 * something, and whether work is still in flight that a park must not cut off.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { RUN_META_FILE } from "./run-meta";

function mtime(p: string): number {
  try {
    return fs.statSync(p).mtimeMs;
  } catch {
    return 0;
  }
}

/**
 * The newest activity in a run, in epoch ms: its event logs, its in-progress
 * markers and its heartbeats, with the start itself as the floor so a run that
 * has written no event yet counts from when it started.
 */
export function measureRunActivityMs(runDir: string): number {
  const candidates = [
    path.join(runDir, "logs", "v1.4-events.jsonl"),
    path.join(runDir, "events.ndjson"),
    path.join(runDir, RUN_META_FILE),
    path.join(runDir, "binding.json"),
  ];
  for (const sub of ["in-progress", "heartbeats"]) {
    try {
      for (const name of fs.readdirSync(path.join(runDir, sub))) candidates.push(path.join(runDir, sub, name));
    } catch {
      // absent: nothing in flight there
    }
  }
  let newest = 0;
  for (const p of candidates) newest = Math.max(newest, mtime(p));
  if (newest === 0) newest = mtime(path.join(runDir, "run.yaml"));
  return newest;
}

/** The managed-launch attempt pointer the managed worker keeps in the run directory. */
export const MANAGED_ATTEMPT_POINTER = "attempt.json" as const;
const MANAGED_IN_FLIGHT = new Set(["running", "recovery_needed"]);

/**
 * The attempt id of a managed launch whose host has not exited, or null. Such a
 * run is closed by the managed worker when the host exits, never by a turn end
 * or the sweep.
 */
export function managedLaunchInFlight(runDir: string): string | null {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(runDir, MANAGED_ATTEMPT_POINTER), "utf8")) as { schema_version?: unknown; attempt_id?: unknown; state?: unknown };
    if (p?.schema_version === "guild.stack.managed_run_attempt.v1" && typeof p.state === "string" && MANAGED_IN_FLIGHT.has(p.state)) {
      return typeof p.attempt_id === "string" ? p.attempt_id : "unknown";
    }
  } catch {
    // no pointer: not a managed launch
  }
  return null;
}

/**
 * Why the run must not be parked or closed now, or null. A managed launch whose
 * host is still running, a lane in progress, a TaskCell attempt that has not
 * ended, or a substantive operation recorded as pending all mean work is in
 * flight.
 */
export function findActiveWork(runDir: string): string | null {
  const managed = managedLaunchInFlight(runDir);
  if (managed !== null) return `managed launch attempt ${managed} is running; its host exit closes the run`;
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(runDir, "run-state.json"), "utf8")) as {
      schema_version?: string;
      lanes?: Record<string, { status?: string }>;
    };
    if (parsed?.schema_version === "guild.run_state.v1" && parsed.lanes) {
      for (const [laneId, lane] of Object.entries(parsed.lanes)) {
        if (lane?.status === "in_progress") return `run-state lane "${laneId}" is in_progress`;
      }
    }
  } catch {
    // unreadable run-state proves nothing
  }
  const cellsRoot = path.join(runDir, "task-cells");
  let cells: fs.Dirent[] = [];
  try {
    cells = fs.readdirSync(cellsRoot, { withFileTypes: true });
  } catch {
    cells = [];
  }
  for (const cell of cells) {
    if (!cell.isDirectory()) continue;
    const attemptsDir = path.join(cellsRoot, cell.name, "attempts");
    let attempts: fs.Dirent[] = [];
    try {
      attempts = fs.readdirSync(attemptsDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const attempt of attempts) {
      if (!attempt.isDirectory()) continue;
      try {
        const record = JSON.parse(fs.readFileSync(path.join(attemptsDir, attempt.name, "attempt.json"), "utf8")) as {
          schema_version?: string;
          attempt_id?: string;
          terminal_state?: unknown;
        };
        if (record?.schema_version === "guild.task_attempt.v1" && record.terminal_state === null) {
          return `task-cell attempt "${record.attempt_id ?? `${cell.name}/${attempt.name}`}" is non-terminal`;
        }
      } catch {
        // unreadable attempt proves nothing
      }
    }
  }
  try {
    const pending = JSON.parse(fs.readFileSync(path.join(runDir, "capability", "pending-substantive-operation.json"), "utf8")) as {
      state?: unknown;
      task_id?: unknown;
    };
    if (pending?.state === "pending") return `substantive operation for ${String(pending.task_id)} is pending`;
  } catch {
    // none recorded
  }
  return null;
}
