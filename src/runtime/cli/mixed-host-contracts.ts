/**
 * mixed-host-contracts — ad-hoc inspection CLI: prints a sample
 * `guild.tmux_team.v1` and `guild.lane_status.v1` and their validation results.
 * Run directly: `npx tsx src/runtime/cli/mixed-host-contracts.ts`.
 */

import {
  LANE_STATUS_SCHEMA_VERSION,
  TMUX_TEAM_SCHEMA_VERSION,
  validateLaneStatus,
  validateTmuxTeam,
  type LaneStatus,
  type TmuxTeam,
} from "../../adapters/core/mixed-host-contracts";

export function main(): void {
  const ts = new Date().toISOString();
  const runId = `run-${ts.replace(/[:.]/g, "-")}`;

  const sampleTeam: TmuxTeam = {
    schema_version: TMUX_TEAM_SCHEMA_VERSION,
    run_id: runId,
    session_name: `guild-example-${ts.replace(/[:.]/g, "-")}`,
    mode: "new-session",
    created_at: ts,
    orchestrator_pane_id: "%0",
    mixed_host: true,
    panes: [
      { specialist: "architect", pane_id: "%1", host_kind: "claude", adapter_version: "1" },
      { specialist: "backend", pane_id: "%2", host_kind: "codex", adapter_version: "1" },
    ],
  };

  const sampleLane: LaneStatus = {
    schema_version: LANE_STATUS_SCHEMA_VERSION,
    run_id: runId,
    lane_id: "backend-api-001",
    specialist: "backend",
    host_kind: "codex",
    status: "in_progress",
    heartbeat_at: ts,
    current_step: "Implementing POST /auth endpoint",
    pct_complete: 40,
    attempt: 1,
  };

  process.stdout.write("guild.tmux_team.v1 sample:\n");
  process.stdout.write(JSON.stringify(sampleTeam, null, 2) + "\n");
  process.stdout.write("\nvalidation: " + JSON.stringify(validateTmuxTeam(sampleTeam)) + "\n\n");

  process.stdout.write("guild.lane_status.v1 sample:\n");
  process.stdout.write(JSON.stringify(sampleLane, null, 2) + "\n");
  process.stdout.write("\nvalidation: " + JSON.stringify(validateLaneStatus(sampleLane)) + "\n");
}

if (require.main === module) main();
