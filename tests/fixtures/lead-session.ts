/**
 * Name a run as a host session's run, the way the session-run hook leaves it,
 * so a hook whose payload carries that session_id resolves the run with no
 * GUILD_RUN_ID and no pointer file.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { moveSessionToRun } from "../../src/domains/lifecycle/runs/record/session-run";
import { resolveGuildRoot } from "../../src/domains/state";

export const LEAD_SESSION = "lead-session";

/** The state home a fixture root's session files live under. */
export function leadStateHome(root: string): string {
  return path.join(root, ".state-home");
}

/** Make `runId` the ready run of LEAD_SESSION on `host`. Returns the env a hook needs to see it. */
export function bindLeadSession(root: string, runId: string, host = "claude"): Record<string, string> {
  const stateHome = leadStateHome(root);
  fs.mkdirSync(stateHome, { recursive: true });
  const saved = process.env["GUILD_STATE_HOME"];
  process.env["GUILD_STATE_HOME"] = stateHome;
  try {
    // Keyed by the root as a hook resolves it.
    moveSessionToRun({ root: resolveGuildRoot(root), host_id: host, session_key: LEAD_SESSION }, runId);
  } finally {
    if (saved === undefined) delete process.env["GUILD_STATE_HOME"];
    else process.env["GUILD_STATE_HOME"] = saved;
  }
  return { GUILD_STATE_HOME: stateHome };
}
