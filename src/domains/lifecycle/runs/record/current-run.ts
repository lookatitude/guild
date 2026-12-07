// The run a process acts for, without a per-root pointer file.
//
// Order: GUILD_RUN_ID (a launched run), then the session's run (the session
// file the hook payload's session names, when ready), then, for a command run
// outside any session when the caller asks for it, the newest active open run
// from the run view. The .guild/current-run-id and runs/current-run-id files
// are never read: layout 3 deletes them, and one left behind by an earlier
// version may name another session's run.

import * as fs from "node:fs";
import * as path from "node:path";

import { readLifetimePolicy } from "../../../config";
import { isSafeRunId } from "../../../kernel";
import { durableGuildDir, listRunDirs, processEnv } from "../../../state";
import { computeRunSummary } from "./run-index";
import { readSessionRecord } from "./session-run";

export type CurrentRunSource = "env" | "session" | "run-view";

export interface CurrentRun {
  readonly run_id: string;
  readonly source: CurrentRunSource;
}

export interface CurrentRunOpts {
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** The host session the event belongs to; null or absent when there is none. */
  readonly session?: { readonly host_id: string; readonly session_key: string } | null;
  /** Fall back to the newest active open run in the run view. Commands only: it lists every run. */
  readonly runView?: boolean;
  readonly nowMs?: number;
}

function liveRunDir(root: string, runId: string): string | null {
  if (!isSafeRunId(runId)) return null;
  const dir = path.join(durableGuildDir(root), "runs", runId);
  return fs.existsSync(dir) ? dir : null;
}

/** The run this process acts for, or null. Never reads a pointer file. */
export function resolveCurrentRun(root: string, opts: CurrentRunOpts = {}): CurrentRun | null {
  const env = opts.env ?? processEnv();
  const envRun = env["GUILD_RUN_ID"]?.trim();
  if (envRun && liveRunDir(root, envRun) !== null) return { run_id: envRun, source: "env" };

  if (opts.session) {
    try {
      const rec = readSessionRecord({ root, host_id: opts.session.host_id, session_key: opts.session.session_key });
      if (rec?.state === "ready" && rec.run_id && liveRunDir(root, rec.run_id) !== null) return { run_id: rec.run_id, source: "session" };
    } catch {
      // an unreadable session file names no run
    }
  }

  if (opts.runView === true) {
    const nowMs = opts.nowMs ?? Date.now();
    const policy = readLifetimePolicy(root);
    let best: { run_id: string; at: number } | null = null;
    for (const run of listRunDirs(root)) {
      if (run.location !== "live" || fs.existsSync(path.join(run.dir, "provenance.json"))) continue;
      try {
        const s = computeRunSummary(root, run, policy, nowMs);
        if (s.effective_state !== "active") continue;
        if (best === null || s.last_activity_ms > best.at || (s.last_activity_ms === best.at && s.run_id > best.run_id)) best = { run_id: s.run_id, at: s.last_activity_ms };
      } catch {
        // a run whose facts cannot be read is not the current one
      }
    }
    if (best !== null) return { run_id: best.run_id, source: "run-view" };
  }
  return null;
}
