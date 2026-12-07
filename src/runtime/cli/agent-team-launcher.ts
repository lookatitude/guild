#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/agent-team-launcher.ts
 *
 * Launches Claude Code's experimental agent-team backend in tmux: one pane per
 * specialist listed in .guild/team/<slug>.yaml. The orchestrator (main Claude
 * Code) runs in the first pane; each specialist runs in its own pane with
 * CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1 exported, per guild-plan.md §7.3
 * (agent-team backend is opt-in, requires the env var, one team per session).
 *
 * Two launch modes, selected automatically by whether we are already inside a
 * tmux session ($TMUX env var):
 *   - new-session  ($TMUX unset): create a detached session, build the panes,
 *                  then attach the terminal to it.
 *   - in-session   ($TMUX set):   create a NEW WINDOW in the CURRENT session and
 *                  build the panes inside that window, then select it so the
 *                  team is visible. The operator's currently-active pane is
 *                  never split, and no existing pane/window is ever killed.
 * Both modes share the per-pane command/env construction (paneCommand) and the
 * specialist-splitting loop (composeTmuxCommands) so they cannot drift.
 *
 * Called by guild:execute-plan when team.yaml declares backend: agent-team.
 *
 * Usage:
 *   agent-team-launcher --team <path> [--session-name <name>] [--cwd <path>] [--dry-run]
 *
 * Options:
 *   --team <path>          (required) Path to .guild/team/<slug>.yaml.
 *   --session-name <name>  (optional, default: guild-<slug>-<timestamp>)
 *   --cwd <path>           (optional, default ".") Consuming repo root.
 *   --dry-run              (optional) Print a pure preview; execute and write nothing.
 *
 * Exit codes:
 *   0  Success.
 *   1  Precondition failure (missing args, wrong backend, tmux missing,
 *      session-name collision, or — in-session — team-window collision).
 *   2  tmux command failure while creating the real session/window.
 *
 * Invariants:
 *   - Never writes to .guild/wiki/ (forbidden per tooling-engineer scope).
 *   - One team per session: when $TMUX is set we spawn the team in a NEW window
 *     of the current session (never a nested session) and refuse to clobber an
 *     existing team window of the same name.
 *   - Only auto-runs when team.yaml explicitly declares backend: agent-team.
 *   - All real-launch writes stay inside the bound run tree.
 *   - --dry-run is a pure preview: it prints the resolved plan but never invokes
 *     a substrate or writes session, task, receipt, evidence, or run-tree state.
 */

import { spawnSync } from "child_process";
import { randomUUID } from "crypto";
import * as fs from "fs";
import * as path from "path";

// RE-4: the tmux spawn logic now lives behind the TeamBackend seam. The
// launcher is the CLI front-end (arg parse + D5 ladder + collision UX +
// manifest + attach) and delegates compose/probe/spawn to TmuxTeamBackend.
// See src/domains/dispatch/index.ts and the §RE-4 contract pointer there.
import { shellQuote, type Specialist, type LaunchMode, type RemoteHostTarget } from "../../domains/dispatch/index";
import { specialistDispatchKey } from "../../domains/dispatch/index";
import { assignLaneTasks, expandTaskCellLaunchLanes, type TaskCellLaunchLane } from "../../domains/dispatch/index";

import { definitionRefForDispatch } from "../../domains/distribution/capability/definition-ref-for-dispatch";

// P1-3 A2b: force-reap of dead panes. (Receipt-based `detectDismissible` is
// retired from the dismiss path — dismissal is acceptance-gated in G4, below.)
import { sessionJsonPath, listRunnableRunIds } from "../../domains/dispatch/index";
// task-cell-runtime G4: real, confirmed pane termination (replaces signal-only
// [DISMISS]) + the acceptance gate that authorizes it.

import { claimIsolatedLaunches } from "../../domains/security";

// #76 — pane-path dispatch receipts into the orchestrating run's trace.
import { emitPaneDispatchEvents } from "../../domains/dispatch/index";
// rf-wi-04 item 2 — durable sink for orphaned remote lanes (Q2a).
import { emitRemoteOrphan } from "../../domains/telemetry/index";

import { reconcileTaskCellLifecycleTelemetry } from "../../domains/dispatch/index";
// CH-1/CH-2: mixed-host pane adapters (claude + codex) for a mixed `host:` team.

// CH-1: route each specialist to its backend (local tmux vs remote) via the
// CR-1 routing function, reading guild.host_capability.v1 manifests.
import { planTeamRouting, RouteError } from "../../domains/config/index";
import { normalizeHostId, hostKindToRegistryId } from "../../domains/config/index";
// W4 D1: registry-bridge predicates replace `=== "claude"` / `=== "codex"` / `=== "pi"` literals.

// U5: typed settings projection via the resolver (replaces direct settings slice reads)

// T3 rework F3 (session_context §5): descriptor writers fail closed without the
// run's minted binding. The launcher resolves the nonce explicitly (env envelope
// from the orchestrator → the addressed run's own minted record → mint, ONLY
// when this launcher itself minted a fresh standalone run-id) and threads it
// into every v1/v2 descriptor write. A sentinel value never participates.

// MH-04: the substrate DECISION lives behind the versioned execution port
// (`guild.execution.transports.v1`), never in this launcher. The launcher reads
// host FACTS through the capability probe below and reports what the port decided.
// MH-04 BF-2: execution MECHANICS live there too — every dispatch rung resolves
// its transport through `HostExecutionRuntime.transportFor()` and runs through
// the resolved port. See the composition seam below (§MH-04 transport wiring).
import { resolveInjectionSupport } from "../../domains/dispatch/index";
import { createHostExecutionRuntime } from "../../domains/dispatch/index";
// task-cell-runtime G3: the authoritative `guild.task_assignment.v2` channel
// (per-attempt, one immutable file per task a specialist owns; no representative-
// first-task collapse). Replaces v1 as the PRODUCTION write; v1 is retained above
// only as the frozen-backend pane pointer (GUILD_TASK_ASSIGNMENT — out of G3 scope).

// T8R F3: the PRODUCTION writer for M0 inspection evidence. `persistInspectionReport`
// previously had no production caller at all — `guild models inspect` is read-only by
// contract — so the M2 gate's evidence dir was always empty in a real run and the
// derived resolver inputs were always null. Recording happens HERE, once per run on the
// real dispatch path, and is inert at the ADR defaults (v2 flags off ⇒ no write).

// T6 rework F5: the legacy tier→model label for the shadow comparison comes
// from the SAME unpack point the legacy path uses (models.tiers), never a
// parallel implementation.

// R-016a: bounded retry for the ONE TS-level dispatch call site (RemoteTeamBackend.launch).
import { runWithRetry, loadRetryOpts } from "../../domains/lifecycle";
// R-016 bridge: on retry exhaustion, mark each remote lane dead via the shared writer.
// TE-03/EDIT-2: upsertLane persists per-lane routing decision into run-state.
import { markLaneDead, upsertLane, type RunStateInit } from "../../domains/lifecycle";
// C4 (G-PHASE-COMPOSE): slugFromTeamPath now lives in team-file.ts (the inverse of
// teamFilePath) so it tolerates the <slug>.<phase>.yaml basename + is unit-tested there.
// resolveDeadLaneKeys (R-016 SSH lane-key fix): joins specialist→plan task-id so the
// SSH dead-lane checkpoint is keyed identically to the resume reader + execute-plan.
// readPlanOwnerTaskIds (TE-03): used in onDecision to map specialist name → plan task-id(s)
// without the name-key fallback that resolveDeadLaneKeys adds (that fallback is right for
// SSH dead-lanes but violates the contract for run-state keying).
import { slugFromTeamPath, phaseFromTeamPath, readActivePhase, resolveDeadLaneKeys, readPlanOwnerTaskIds } from "../../domains/teams";
// T7-H1: the approve-before-dispatch gate, wired on the REAL dispatch path.
// The gate itself (dispatchGate → preDispatchGate) was correct and unreachable;
// this is the join. It runs BEFORE the D5 ladder so every rung — tmux team,
// in-process agent, and the subagent signal execute-plan acts on — is covered.
import {
  assertDispatchApproved,
  resolveApprovalOverride,
} from "../../domains/teams/index";
// TE-01 CONSOLIDATED (cluster-a-rev2-CONSOLIDATED.md): launcher owns EDIT-3 (tmux/remote);
// execute-plan SKILL owns EDIT-4 (subagent/in-process) — mutually exclusive, no double-write.
import { writeTaskRun, readTaskRunCapReqs } from "../../domains/lifecycle";
import { emitReadbackDegradation } from "../../domains/telemetry/index"; // W2-A2(d)

import { durableGuildDir } from "../../domains/state";
import { ensureStorageLayout } from "../../domains/state/index";
import { writeTeamResult } from "../../domains/dispatch";
import { type TeamYaml, sealTerminalAttemptWithSubstantiveEvidence, reconcileTerminalSubstantiveOperations, parseArgs, parseYaml, resolveOrchestratorHostKind, buildManifest, writeManifest, makeLaneModelPlanner, sha256Prefixed, emitTaskCellsV2, settleFailedCmuxTaskCells, ownedTmuxLanes, settleOwnedTmuxLanes, runCarriersAgreeOnPane, reapTmuxOrphanByCarrier, reportTmuxSettlement, recordTmuxLaunchCarriers, settleFailedTmuxLaunch, safeSegment, writeLaunchTeamResult, buildLaunchTeamResult, resolveLaunchBindingRef, resolveLifecycleRunId, loadHostManifests, loadCrossHostConfig, crossHostEnabled, applyStatuslineEnv, inProcessTransportPort } from "./agent-team-launcher-support";
import { remoteTransportPort, tmuxTransportPort, cmuxTransportPort, resolveDispatchPort, readFrozenDispatchResolution, resolvedModeFromFrozen, scopedDirectRoles, writeScopedDirectRefusal, resolveAgentMode } from "./agent-team-launcher-lanes";
import { runReapMode, runDismissCompletedMode } from "./agent-team-launcher-modes";
import { GUILD_DIR_NAME } from "../../domains/state";

export { type TerminalSubstantiveReconciliation, type AtomicTerminalSubstantiveResult, type OwnedTmuxLane, type TmuxSettlement, sealTerminalAttemptWithSubstantiveEvidence, reconcileTerminalSubstantiveOperations, parseYaml, emitTaskCellsV2, settleFailedCmuxTaskCells, ownedTmuxLanes, settleOwnedTmuxLanes, runCarriersAgreeOnPane, reapTmuxOrphanByCarrier, recordTmuxLaunchCarriers } from "./agent-team-launcher-support";

// ── Main ───────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const args = parseArgs(process.argv.slice(2));

  // FU08: maintenance modes are side-effecting launch-surface operations too.
  // Their previews deliberately stop before liveness probes, pane termination,
  // attempt sealing, or session rewrites and report the candidates readable
  // from disk. A real invocation recomputes every effect from current state.
  if (args.dryRun && (args.reap || args.dismissCompleted)) {
    const cwd = path.resolve(args.cwd);
    if (args.dismissCompleted && !args.runId) {
      process.stdout.write(
        "[agent-team-launcher] --dismiss-completed pure preview: --run-id <id> is required; " +
          "liveness probes, termination, attempt sealing, and session writes were withheld.\n",
      );
      return;
    }
    const runIds = args.runId ? [args.runId] : listRunnableRunIds(cwd);
    const operation = args.reap ? "--reap" : "--dismiss-completed";
    const candidates = runIds.flatMap((runId) => {
      try {
        const parsed = JSON.parse(fs.readFileSync(sessionJsonPath(cwd, runId), "utf8")) as {
          teammate_panes?: unknown[];
        };
        return [{ runId, panes: parsed.teammate_panes?.length ?? 0 }];
      } catch {
        return [];
      }
    });
    process.stdout.write(
      `[agent-team-launcher] ${operation} pure preview: ${candidates.length} run session(s), ` +
        `${candidates.reduce((sum, candidate) => sum + candidate.panes, 0)} pane candidate(s). ` +
        `Liveness probes, termination, attempt sealing, and session writes were withheld. ` +
        `A real ${operation} recomputes authorization/liveness before applying effects.\n`,
    );
    return;
  }

  // ── P1-3 A2b: --reap path ──────────────────────────────────────────────────
  // When --reap is passed, skip the normal launch flow and force-reap dead
  // members from the session registry.  Requires --cwd (defaults to ".").
  // Optionally scoped to a single run via --run-id; without it, all runs that
  // have a session.json are checked.
  //
  // Usage:
  //   agent-team-launcher.ts --reap --cwd /path/to/repo [--run-id run-2026-...]
  //
  // Exit 0 always (reaping is a maintenance op, never a hard failure).
  if (args.reap) {
    runReapMode(args);
    return;
  }

  // ── --dismiss-completed path (task-cell-runtime G4: accepted-handoff shutdown) ──
  // Resolves the run's durable `guild.handoff_acceptance.v1` records and terminates
  // ONLY the lanes those records authorize (a receipt on disk never authorizes
  // dismissal — D5). Kills a shared per-specialist pane only once ALL that
  // specialist's task-cells are terminal (G4 M2), seals `guild.task_attempt.v1`
  // terminal records, and parks any unconfirmed kill orphaned for `--reap` to retry.
  // Falls through to reapDeadMembers for registry hygiene.
  //
  // NOTE (known limitation): the launcher is a one-shot process, not a daemon; it
  // cannot push dismissals mid-run. The lead invokes this mode when the
  // teammate-idle hook signals an acceptance-authorized idle lane — the hook decides
  // deterministically (durable acceptance record), the launcher terminates
  // deterministically. No background reaper daemon (the periodic `--reap` sweep,
  // which now also retries parked orphans, covers eventual cleanup).
  //
  // Usage:
  //   agent-team-launcher.ts --dismiss-completed --run-id <id> [--cwd <path>]
  //
  // Exit 0 always (maintenance op, never a hard failure).
  if (args.dismissCompleted) {
    runDismissCompletedMode(args);
    return;
  }

  if (!args.team) {
    process.stderr.write(
      "[agent-team-launcher] ERROR: --team <path> is required.\n"
    );
    process.exit(1);
  }

  if (!fs.existsSync(args.team)) {
    process.stderr.write(
      `[agent-team-launcher] ERROR: team file not found: ${args.team}\n`
    );
    process.exit(1);
  }

  let team: TeamYaml;
  let teamRaw: string;
  try {
    teamRaw = fs.readFileSync(args.team, "utf8");
    team = parseYaml(teamRaw);
  } catch (err) {
    process.stderr.write(
      `[agent-team-launcher] ERROR: could not parse ${args.team}: ${(err as Error).message}\n`
    );
    process.exit(1);
  }

  for (const specialist of team.specialists) {
    if (specialist.definition_source !== "project") continue;
    const resolved = definitionRefForDispatch(path.resolve(args.cwd), specialist);
    if (resolved.status !== "resolved") {
      process.stderr.write(
        `[agent-team-launcher] REFUSED (project definition): ${specialist.name}: ${resolved.detail}\n` +
          `  NO pane was created and NO dispatch plan was emitted.\n`,
      );
      process.exit(1);
    }
    specialist.definition_ref = resolved.ref;
  }

  // Resolve once, before approval lookup or backend selection, then thread the
  // same lifecycle identity through every dispatch rung.
  try {
    args.runId = resolveLifecycleRunId(path.resolve(args.cwd), args.runId);
  } catch (err) {
    process.stderr.write(
      `[agent-team-launcher] REFUSED (run identity): ${(err as Error).message}\n` +
        "  NO pane was created and NO dispatch plan was emitted.\n",
    );
    process.exit(1);
  }

  // ── T7-H1: APPROVE-BEFORE-DISPATCH GATE ───────────────────────────────────
  //
  // Placed HERE — after the team file is parsed, before the D5 ladder — so it
  // covers EVERY rung: the tmux team launch below, the in-process agent rung,
  // and the `{backend: "subagent"}` signal guild:execute-plan dispatches from.
  // Nothing downstream of this point may create a pane, emit a dispatch plan,
  // or hand a roster to the caller without a verified approval when the
  // approval regime is active for the run.
  //
  // The verdict is fully delegated: dispatch-approval.ts loads the trail and
  // hands it to preDispatchGate → dispatchGate. No gate logic is re-spelled in
  // the launcher, and no flag here can record an approval.
  {
    const gateSlug = slugFromTeamPath(args.team);
    const gateRunId = args.runId ?? "";
    const gateCwd = path.resolve(args.cwd);
    // Phase from the team-file basename (`<slug>.<phase>.yaml`), else the run's
    // active phase, else "build" — the phase the trail is keyed by.
    const gatePhase =
      phaseFromTeamPath(args.team) ??
      (gateRunId ? readActivePhase(gateCwd, gateRunId) : null) ??
      "build";
    const scheduled = team.specialists.map((s) => s.participant_id ?? s.name);
    const scheduledRoleRefs = Object.fromEntries(
      team.specialists.map((s) => [s.participant_id ?? s.name, s.name]),
    );
    const scheduledCapabilityScopes = Object.fromEntries(
      team.specialists.map((s) => [
        s.participant_id ?? s.name,
        s.declared_capability_scope ?? null,
      ]),
    );
    let previewOverrideReason: string | null = null;
    if (args.dryRun) {
      try {
        previewOverrideReason = resolveApprovalOverride({
          env: process.env,
          overrideReason: args.approvalOverride,
        });
      } catch (err) {
        process.stderr.write(
          `[agent-team-launcher] REFUSED (approve-before-dispatch gate): ${(err as Error).message}\n` +
            `  NO pane was created and NO dispatch plan was emitted.\n`,
        );
        process.exit(1);
      }
    }
    const approvalEnv = args.dryRun
      ? { ...process.env, GUILD_DISPATCH_APPROVAL_OVERRIDE: undefined }
      : process.env;
    // T7R-R1-B1: verification is MANDATORY here — including the standalone /
    // no-run-id call, which the gate refuses outright (`no_run_id`) because a
    // dispatch whose approval cannot even be looked up is never approved.
    // The ONLY way past a refusal is `--approval-override "<reason>"`, which is
    // recorded to a durable audit log and reported below as a DEGRADATION.
    let verdict: ReturnType<typeof assertDispatchApproved>;
    try {
      verdict = assertDispatchApproved({
        cwd: gateCwd,
        runId: gateRunId,
        phase: gatePhase,
        teamPath: args.team,
        scheduledParticipants: scheduled,
        scheduledRoleRefs,
        scheduledCapabilityScopes,
        env: approvalEnv,
        // A preview never consumes or records an override. The real dispatch
        // must re-present it so the durable degradation audit stays truthful.
        overrideReason: args.dryRun ? null : args.approvalOverride,
        forced: args.requireApproval,
      });
    } catch (err) {
      // An unreasoned override attempt (e.g. `--approval-override 1`) throws.
      process.stderr.write(
        `[agent-team-launcher] REFUSED (approve-before-dispatch gate): ${(err as Error).message}\n` +
          `  NO pane was created and NO dispatch plan was emitted.\n`,
      );
      process.exit(1);
    }
    if (!verdict.allowed && !args.dryRun) {
      process.stderr.write(
        `[agent-team-launcher] REFUSED (approve-before-dispatch gate, ${verdict.refusal}): ${verdict.reason}\n` +
          `  team:     ${args.team}\n` +
          `  run/phase: ${gateRunId || "(none)"} / ${gatePhase}\n` +
          `  proposal: ${verdict.proposal_path ?? "(none)"}\n` +
          `  gate mode: ${verdict.mode} — ${verdict.mode_reason}\n` +
          `  NO pane was created and NO dispatch plan was emitted. Persist the composed proposal ` +
          `and record a current guild.team_decision.v1 approve over the CURRENT proposal bytes, ` +
          `then re-run:\n` +
          `    npx tsx src/runtime/cli/team-decide.ts persist --proposal <f> --cwd ${gateCwd}\n` +
          `    npx tsx src/runtime/cli/team-decide.ts record  --proposal <f> --cwd ${gateCwd} ` +
          `--decision approve --decided-by operator:<id> --channel terminal_prompt\n`,
      );
      process.exit(1);
    }
    if (!verdict.allowed && args.dryRun) {
      // T7-H1 scope: the approve-before-dispatch gate protects a REAL dispatch —
      // a pane spawn / agent launch with side effects. `--dry-run` emits a
      // DECLARATIVE preview plan only: no pane, no agent, no run-tree write.
      // A preview that cannot dispatch is not a dispatch, so it is not gated —
      // but it is loudly stamped UNVERIFIED so a plan is never mistaken for an
      // approved one. The real (non-dry-run) path above stays MANDATORY.
      process.stderr.write(
        `[agent-team-launcher] NOTICE (--dry-run preview): approve-before-dispatch NOT verified ` +
          `(${verdict.refusal}: ${verdict.reason}). Emitting a preview plan only — NO pane, NO ` +
          `dispatch, NO run-tree write. A real dispatch still requires a persisted ` +
          `guild.team_proposal.v2 + a current approve decision.\n`,
      );
      if (previewOverrideReason !== null) {
        process.stderr.write(
          `[agent-team-launcher] NOTICE (--dry-run preview): approval override validated but withheld. ` +
            `A real dispatch must re-present the reason; preview created no override audit record.\n`,
        );
      }
    } else if (verdict.degradation) {
      // Loud, non-silent, and explicitly a degradation — not a pass.
      process.stderr.write(
        `[agent-team-launcher] DEGRADATION: approve-before-dispatch verification was ` +
          `OVERRIDDEN by the operator.\n` +
          `  refusal overridden: ${verdict.refusal} — ${verdict.reason}\n` +
          `  operator reason:    ${verdict.override_reason}\n` +
          `  audit record:       ${verdict.override_audit_path}\n` +
          `  This dispatch is NOT approval-verified.\n`,
      );
    } else {
      process.stdout.write(
        `[agent-team-launcher] approve-before-dispatch gate PASSED (${verdict.mode_reason}): ` +
          `${verdict.reason}${verdict.decision_hash ? ` [decision ${verdict.decision_hash.slice(0, 12)}…]` : ""}\n`,
      );
    }
  }

  // ── D5 dispatch ladder ────────────────────────────────────────────────────
  // When --agent-mode is provided, run the D5 ladder. Non-team modes emit a
  // JSON signal so the caller (guild:execute-plan) can route accordingly.
  // When --agent-mode is absent, fall through to the legacy team.backend check
  // for backward compatibility with existing callers.
  // Blocker 1 (W4): the frozen run-start decision is read ONCE, after the
  // lifecycle identity gate resolved args.runId, and is authoritative for
  // BOTH the --agent-mode branch and the legacy fallthrough below.
  const frozenDispatch = readFrozenDispatchResolution(path.resolve(args.cwd), args.runId);

  // A frozen cmux authority uses the one full cmux implementation even when a
  // legacy caller omits the now-redundant --agent-mode flag. Keeping a separate
  // handoff-only branch made dry and real invocations indistinguishable and
  // skipped the preview's withheld-check/artifact disclosures.
  if (args.agentMode !== null || frozenDispatch?.backend === "cmux") {
    const { mode: resolvedMode, reason, transport } = resolveAgentMode(
      args.agentMode ?? "team",
      args.dryRun,
      frozenDispatch,
    );

    // W4 (run-identity-and-dispatch): cmux is a real run-scoped transport. It
    // owns one non-focus-stealing visible surface per concrete task lane and
    // the same TaskCell/scope/trace/manifest obligations as tmux.
    if (resolvedMode === "team" && transport === "cmux") {
      const cwd = path.resolve(args.cwd);
      const runId = args.runId;
      const slug = slugFromTeamPath(args.team);
      const ambientWorkspaceId = (process.env["CMUX_WORKSPACE_ID"] ?? "").trim();
      if (!ambientWorkspaceId && !args.dryRun) {
        process.stderr.write(
          `[agent-team-launcher] ERROR: run is frozen to cmux but CMUX_WORKSPACE_ID is absent; ` +
            `refusing to redirect the run to another substrate.\n`,
        );
        process.exit(1);
      }
      const workspaceId = ambientWorkspaceId || "(frozen-cmux-workspace-dry-run)";
      if (team.specialists.length === 0) {
        process.stderr.write("[agent-team-launcher] ERROR: team.yaml has no specialists; nothing to spawn.\n");
        process.exit(1);
      }
      const orchestratorHostKind = resolveOrchestratorHostKind(process.env) ?? "claude";
      const ownerMap = readPlanOwnerTaskIds(cwd, slug);
      const lanes = expandTaskCellLaunchLanes(runId, team.specialists, ownerMap);
      const adapterBacked = lanes.some(
        (lane) => (lane.host_kind ?? orchestratorHostKind) !== "claude",
      );
      const runtime = createHostExecutionRuntime({
        transports: { cmux: cmuxTransportPort(workspaceId, adapterBacked) },
      });
      const resolved = resolveDispatchPort(runtime, "cmux");
      if (!resolved.port) {
        process.stderr.write(`[agent-team-launcher] ERROR: cmux dispatch unavailable — ${resolved.detail}\n`);
        process.exit(1);
      }
      const port = resolved.port;
      if (!args.dryRun && port.available().status !== "succeeded") {
        process.stderr.write("[agent-team-launcher] ERROR: `cmux` is unavailable for the frozen cmux run.\n");
        process.exit(1);
      }

      const bindingRef = resolveLaunchBindingRef(cwd, runId);
      if (bindingRef === null) {
        throw new Error(`binding_rejected: cmux TaskCell dispatch ${runId} has no minted run binding`);
      }
      const planLaneModel = makeLaneModelPlanner(
        cwd,
        runId,
        orchestratorHostKind,
        bindingRef,
        args.dryRun,
      );
      for (const lane of lanes) planLaneModel(lane, lane.taskId);
      const phaseId = phaseFromTeamPath(args.team) ?? "build";
      const launchRequest = {
        slug,
        runId,
        cwd,
        specialists: lanes,
        targetName: workspaceId,
        mode: "in-session" as LaunchMode,
        dryRun: true,
        // A real dispatch first runs the adapter-only preflight while keeping
        // cmux surfaces closed. An operator dry-run suppresses even that
        // subprocess and remains a pure preview.
        preflightOnly: !args.dryRun,
        orchestratorHostKind,
        teamPath: args.team,
      };
      // Plan first: adapter preflights and definition-ref carriage must pass
      // before immutable attempt-1 records exist.
      const preview = port.launch(launchRequest);
      if (preview.status !== "succeeded" || !preview.value) {
        process.stderr.write(`[agent-team-launcher] ERROR: cmux preflight refused — ${preview.detail ?? preview.status}\n`);
        process.exit(1);
      }

      if (!args.dryRun) {
        for (const spec of team.specialists) {
          const taskIds = ownerMap.get(spec.name) ?? [spec.name];
          for (const taskId of taskIds) {
            writeTaskRun(cwd, runId, taskId, {
              specialist: spec.name,
              host: spec.capabilityRequirements
                ? {
                    capabilityRequirements: {
                      needsPr: spec.capabilityRequirements.needs_pr,
                      needsParallel: spec.capabilityRequirements.needs_parallel,
                      needsNetwork: spec.capabilityRequirements.needs_network,
                      isolation: spec.capabilityRequirements.isolation,
                    },
                  }
                : undefined,
            });
          }
        }
      }
      const cellCount = emitTaskCellsV2(
        cwd,
        runId,
        slug,
        lanes,
        phaseId,
        "cmux",
        bindingRef,
        args.dryRun,
      );
      const launched = args.dryRun
        ? preview
        : port.launch({ ...launchRequest, dryRun: false, preflightOnly: false });
      const result = launched.value;
      if (launched.status !== "succeeded" || !result || !result.ok) {
        const detail = launched.detail ?? launched.status;
        if (!args.dryRun) {
          const settled = settleFailedCmuxTaskCells({
            cwd,
            runId,
            lanes,
            unconfirmedPaneIds: result?.teammate_pane_ids ?? {},
            reason: `cmux dispatch failed: ${detail}`,
          });
          process.stderr.write(
            `[agent-team-launcher] cmux failure lifecycle: ${settled.failed} failed, ` +
              `${settled.orphaned} orphaned${settled.errors.length ? `; errors: ${settled.errors.join("; ")}` : ""}\n`,
          );
        }
        process.stderr.write(`[agent-team-launcher] ERROR: cmux dispatch failed — ${detail}\n`);
        process.exit(2);
      }

      if (!args.dryRun) {
        const lifecycle = reconcileTaskCellLifecycleTelemetry({
          cwd,
          runId,
          instanceIds: lanes
            .map((lane) => lane.task_cell_instance_id)
            .filter((id): id is string => typeof id === "string"),
          launchConfirmedAt: new Date().toISOString(),
        });
        if (!lifecycle.ok) {
          process.stderr.write(
            `[agent-team-launcher] WARN: cmux TaskCell lifecycle telemetry incomplete — ${lifecycle.findings.join("; ")}\n`,
          );
        }
        const emitted = emitPaneDispatchEvents({
          cwd,
          runId,
          target: workspaceId,
          surface: "cmux",
          lanes: lanes.map((lane) => ({
            specialist: lane.name,
            taskId: lane.taskId,
            paneId: result.teammate_pane_ids[specialistDispatchKey(lane)],
          })),
        });
        if (emitted < lanes.length) {
          process.stderr.write(`[agent-team-launcher] WARN: recorded ${emitted}/${lanes.length} cmux dispatch receipt(s).\n`);
        }
      }
      const teamResultPreview = buildLaunchTeamResult(runId, args.team, lanes);
      const manifestPreview = buildManifest({
          runId,
          mode: "in-session",
          sessionName: workspaceId,
          windowName: null,
          specialists: lanes,
          dryRun: args.dryRun,
          realPaneIds: args.dryRun
            ? null
            : { orchestrator: "", teammates: result.teammate_pane_ids },
          orchestratorHostKind,
          backend: "cmux",
        });
      const resultPath = args.dryRun
        ? null
        : writeTeamResult(cwd, runId, teamResultPreview);
      const manifestPath = args.dryRun ? null : writeManifest(cwd, manifestPreview);
      const signal = {
        backend: "cmux",
        reason,
        slug,
        ok: result.ok,
        taskCellsWritten: cellCount,
        teammatePaneIds: result.teammate_pane_ids,
        plannedCommands: result.planned_commands,
        notes: result.notes,
        teamResult: resultPath,
        manifest: manifestPath,
        ...(args.dryRun ? { teamResultPreview, manifestPreview } : {}),
      };
      process.stdout.write(JSON.stringify(signal) + "\n");
      process.exit(0);
    }

    let directScopedRoles: string[] = [];
    if (resolvedMode !== "team") {
      directScopedRoles = scopedDirectRoles(team);
      if (directScopedRoles.length > 0 && !args.dryRun) {
        writeScopedDirectRefusal(resolvedMode, directScopedRoles);
        process.exit(1);
      }
    }

    if (resolvedMode === "agent") {
      // D5 rung 3 (in-process / independent agents, no tmux). dispatch.md
      // §"In-process dispatchPlan consumption" + SKILL.md §"Backend + routing"
      // both document that this rung returns the backend's declarative
      // dispatchPlan. MH-04 BF-2: it no longer constructs the backend — it
      // resolves the in-process transport through HostExecutionRuntime and
      // launches through the resolved port. Scoped dry-run descriptors are
      // explicitly labeled preview-only; production scoped dispatch is refused
      // above before this backend can write TaskCells.
      const slug = slugFromTeamPath(args.team);
      // W1: the lifecycle id was resolved once above; this rung cannot mint.
      const runId = args.runId;
      const cwd = path.resolve(args.cwd);
      const orchestratorHostKind = resolveOrchestratorHostKind(process.env) ?? undefined;
      const ownerMap = readPlanOwnerTaskIds(cwd, slug);
      const launchLanes = expandTaskCellLaunchLanes(runId, team.specialists, ownerMap);
      const bindingRef = resolveLaunchBindingRef(cwd, runId);
      if (bindingRef === null) {
        throw new Error(`binding_rejected: in-process TaskCell dispatch ${runId} has no minted run binding`);
      }
      const planLaneModel = makeLaneModelPlanner(
        cwd,
        runId,
        orchestratorHostKind ?? "claude",
        bindingRef,
        args.dryRun,
      );
      for (const lane of launchLanes) planLaneModel(lane, lane.taskId);
      if (!args.dryRun) {
        const phaseId = phaseFromTeamPath(args.team) ?? "build";
        // The host id is NOT derived here any more: it is copied from the run's
        // guild.session_binding.v1 inside emitTaskCellsV2 (KTD22), so the
        // `?? "claude"` default that used to live on this line is gone.
        const written = emitTaskCellsV2(
          cwd,
          runId,
          slug,
          launchLanes,
          phaseId,
          "in-process",
          bindingRef,
          args.dryRun,
        );
        process.stderr.write(
          `[agent-team-launcher] emitted ${written} in-process guild.task_assignment.v2 cell(s) → ` +
            `${GUILD_DIR_NAME}/runs/${runId}/task-cells/\n`,
        );
      }
      const runtime = createHostExecutionRuntime({
        transports: { "in-process": inProcessTransportPort() },
      });
      const resolved = resolveDispatchPort(runtime, "in-process");
      if (!resolved.port) {
        process.stderr.write(
          `[agent-team-launcher] ERROR: in-process dispatch is unavailable — ${resolved.detail}\n`
        );
        process.exit(1);
      }
      const launched = resolved.port.launch({
        slug,
        runId,
        cwd,
        specialists: launchLanes,
        targetName: args.sessionName ?? `guild-${slug}`,
        mode: process.env["TMUX"] ? "in-session" : "new-session",
        dryRun: args.dryRun,
        orchestratorHostKind,
        teamPath: args.team,
      });
      const result = launched.value;
      if (!result) {
        process.stderr.write(
          `[agent-team-launcher] ERROR: in-process dispatch failed — ` +
            `${launched.detail ?? launched.status}\n`
        );
        process.exit(1);
      }
      if (!args.dryRun) {
        const resultPath = writeLaunchTeamResult(cwd, runId, args.team, launchLanes);
        // In-process dispatch has no tmux pane, but it still needs a durable
        // lifecycle registry so --dismiss-completed can seal an accepted
        // TaskCell. Substantive migration evidence is recorded only when a
        // qualifying compatibility read exists; this custom-role path is
        // explicitly ineligible below. Placeholder pane ids deliberately
        // select the existing no-live-pane terminal path.
        const manifestPath = writeManifest(cwd, {
          ...buildManifest({
          runId,
          mode: process.env["TMUX"] ? "in-session" : "new-session",
          sessionName: args.sessionName ?? `guild-${slug}`,
          windowName: null,
          specialists: launchLanes,
          dryRun: false,
          realPaneIds: null,
          orchestratorHostKind,
          backend: "in-process",
          }),
          // The approval-bound custom-role path has no shipped compatibility
          // read, while scoped canonical direct dispatch remains refused until
          // FU17 proves child-environment carriage. It can exercise TaskCell
          // lifecycle, but it must never be counted as a migration observation.
          migration_observation_eligible: false,
          migration_observation_blocker: "no shipped compatibility read; scoped direct dispatch remains refused pending FU17",
        });
        process.stderr.write(`[agent-team-launcher] wrote TaskCell team_result → ${resultPath}\n`);
        process.stderr.write(`[agent-team-launcher] wrote in-process lifecycle manifest → ${manifestPath}\n`);
      }
      const signal = {
        backend: resolvedMode,
        reason,
        slug,
        ok: result.ok,
        dispatchPlan: result.dispatch_plan,
        orchestratorPaneId: result.orchestrator_pane_id,
        teammatePaneIds: result.teammate_pane_ids,
        notes: result.notes,
        dispatchAllowed: !args.dryRun && directScopedRoles.length === 0,
        previewOnly: args.dryRun || directScopedRoles.length > 0,
        teamPath: path.resolve(args.team),
        teamSha256: sha256Prefixed(teamRaw),
      };
      process.stdout.write(JSON.stringify(signal) + "\n");
      process.exit(0);
    }

    if (resolvedMode !== "team") {
      // subagent: execute-plan constructs the Agent() call itself directly
      // from team.yaml + the plan (SKILL.md §"Capability-scope env injection")
      // — there is no launcher-side descriptor to compute for this rung, so the
      // signal stays declarative and carries an explicit dispatchAllowed /
      // previewOnly decision in addition to its approval-bound team identity.
      const signal = {
        backend: resolvedMode,
        reason,
        slug: slugFromTeamPath(args.team),
        dispatchAllowed: !args.dryRun && directScopedRoles.length === 0,
        previewOnly: args.dryRun || directScopedRoles.length > 0,
        teamPath: path.resolve(args.team),
        teamSha256: sha256Prefixed(teamRaw),
      };
      process.stdout.write(JSON.stringify(signal) + "\n");
      process.exit(0);
    }
    // resolvedMode === "team" → fall through to the tmux launch below.
    // (Skip the legacy team.backend check — agent_mode=team|auto overrides it.)
  } else {
    // Legacy behavior: require team.yaml to declare backend: agent-team.
    if (team.backend !== "agent-team") {
      process.stderr.write(
        `[agent-team-launcher] ERROR: team.yaml declares backend: ${team.backend || "(missing)"}.\n` +
          `  This launcher only runs when backend is exactly "agent-team".\n` +
          `  For backend: subagent, use the standard guild:execute-plan dispatch path\n` +
          `  (it invokes specialists via the Agent tool, not tmux).\n`
      );
      process.exit(1);
    }
    // Blocker 1 (W4): frozen cmux already took the full implementation above;
    // a legacy run frozen to agent/subagent is not a tmux launch at all.
    if (frozenDispatch !== null && frozenDispatch.backend !== "tmux") {
      const resolved = resolvedModeFromFrozen(frozenDispatch);
      const directScopedRoles = resolved.mode === "team" ? [] : scopedDirectRoles(team);
      if (resolved.mode !== "team" && directScopedRoles.length > 0 && !args.dryRun) {
        writeScopedDirectRefusal(resolved.mode, directScopedRoles);
        process.exit(1);
      }
      const signal = {
        backend: resolved.transport === "cmux" ? "cmux" : resolved.mode,
        reason: resolved.reason,
        slug: slugFromTeamPath(args.team),
        ...(resolved.mode === "team"
          ? {}
          : {
              dispatchAllowed: !args.dryRun && directScopedRoles.length === 0,
              previewOnly: args.dryRun || directScopedRoles.length > 0,
              teamPath: path.resolve(args.team),
              teamSha256: sha256Prefixed(teamRaw),
            }),
      };
      process.stdout.write(JSON.stringify(signal) + "\n");
      process.exit(0);
    }
  }

  // Launch-mode selection (guild-plan.md §7.3, one team per session). If we are
  // already inside a tmux session ($TMUX set), DO NOT refuse — instead spawn the
  // team in a NEW WINDOW of the current session (in-session mode) so the panes
  // are visible. Outside tmux we create + attach a fresh detached session.
  const mode: LaunchMode = process.env["TMUX"] ? "in-session" : "new-session";

  if (team.specialists.length === 0) {
    process.stderr.write(
      "[agent-team-launcher] ERROR: team.yaml has no specialists; nothing to spawn.\n"
    );
    process.exit(1);
  }

  const slug = slugFromTeamPath(args.team);
  // The `-t` target name. In new-session mode it is the session name and carries
  // a timestamp so back-to-back runs never self-collide. In in-session mode it
  // is the window name: deterministic (no timestamp) so the one-team-per-session
  // guard below actually fires when the same team is re-launched in a session.
  const targetName =
    args.sessionName ??
    (mode === "in-session"
      ? `guild-${slug}`
      : `guild-${slug}-${new Date().toISOString().replace(/[:.]/g, "-")}`);
  const cwd = path.resolve(args.cwd);
  const orchestratorHostKind = resolveOrchestratorHostKind(process.env);
  if (!orchestratorHostKind) {
    const rawHost =
      process.env["GUILD_ORCHESTRATOR_HOST"] ??
      process.env["GUILD_HOST_ID"] ??
      process.env["GUILD_HOST"] ??
      "";
    process.stderr.write(
      `[agent-team-launcher] unsupported starting host "${rawHost}". Set ` +
        "GUILD_HOST_ID to a registered Guild host id, or add a PaneAdapter before launching a team.\n"
    );
    process.exit(1);
  }

  // R-009: apply statusline env gate before pane commands are composed.
  // If settings.json resolves statusline: true (via --statusline flag or
  // `config set statusline true`), export GUILD_STATUSLINE=1 into the process
  // env so paneCommand() propagates it into every specialist pane. A pre-
  // existing GUILD_STATUSLINE=1 (user-exported in shell) is never cleared.
  applyStatuslineEnv(cwd);

  // Resolve the unified run-id ONCE per launcher invocation and thread it
  // through both prompts and the manifest. Exported into each pane's env so
  // hooks inside (capture-telemetry, maybe-reflect, agent-team handlers)
  // converge on the same `.guild/runs/<run-id>/` path. Defined here (before the
  // cross-host block) so both remote + local tmux paths share the same run ID.
  //
  // task-cell-runtime P0.5 + RID W1: the lifecycle id resolved above is the
  // only identity every tmux/remote artifact receives. This launcher has no
  // fallback minter.
  const runId = args.runId;

  // T6 F5: per-task v2 (M2 gated-on) model selections from the production
  // dispatch-model step — consumed by run-state persistence and cross-host
  // routing below. Empty at M0/M1 (legacy selections write nothing here).
  const v2ModelByTask = new Map<
    string,
    { model: string; effort: string | null; tier: "cheap" | "mid" | "powerful" }
  >();
  const preRoutingOwnerMap = readPlanOwnerTaskIds(cwd, slug);
  // Validate global one-task/one-owner identity before routing partitions the
  // team; otherwise a duplicate split across local/remote subsets could evade
  // each subset's collision check.
  const globalLaunchLanes = expandTaskCellLaunchLanes(runId, team.specialists, preRoutingOwnerMap);
  let launchBindingRef: string | null = null;
  const routedHostByRole = new Map<string, string>();
  const modelProvenanceByTask = new Map<string, Specialist["modelProvenance"]>();

  // ── W2-A2/FU08: production writes; preview plans from identical inputs ────
  // A real dispatch writes task_runs before routing and reads them back as the
  // single source of truth. A dry-run keeps the same in-memory input and model/
  // routing computation but MUST NOT materialize that channel or any evidence.
  {
    if (!args.dryRun) {
      // #237: one task_run per launch lane, so same-role entries never write a
      // task twice or fall back to one shared role-named task.
      for (const lane of globalLaunchLanes) {
        const spec = lane;
        const effectiveTaskIds = [lane.taskId];
        const cr = spec.capabilityRequirements;
        for (const taskId of effectiveTaskIds) {
          writeTaskRun(cwd, runId, taskId, {
            specialist: spec.name,
            host: cr ? {
              capabilityRequirements: {
                needsPr: cr.needs_pr,
                needsParallel: cr.needs_parallel,
                needsNetwork: cr.needs_network,
                isolation: cr.isolation,
              },
            } : undefined,
          });
        }
      }
    }
    // Scope enforcement is carried by the backend's real process environment.
    // Do not write a pathname fallback: the shared writer cannot close a
    // same-user concurrent ancestor swap, and raw writes can follow a planted
    // scope symlink outside the project.
    // ── T3 F3: resolve the run's minted binding ONCE for both descriptor channels ──
    // (env envelope → the run's own minted record). null ⇒ dispatch and preview
    // both fail closed; preview may read the binding but never consumes it.
    launchBindingRef = resolveLaunchBindingRef(cwd, runId);

    // Resolve models before routing, but DO NOT persist TaskCell identity yet.
    // Host/substrate are routing outcomes and immutable v2 records must bind the
    // selected facts rather than the pre-routing guess.
    if (launchBindingRef === null) {
      throw new Error(`binding_rejected: TaskCell dispatch ${runId} has no minted run binding`);
    }
    // #237: one entry-to-task assignment feeds model planning and readback, so
    // same-role entries keep their own tasks, tiers, and capability requirements.
    const entryTaskIds = new Map<Specialist, string[]>();
    for (const [entry, taskId] of assignLaneTasks(team.specialists, preRoutingOwnerMap)) {
      entryTaskIds.set(entry, [...(entryTaskIds.get(entry) ?? []), taskId]);
    }
    {
      const planLaneModel = makeLaneModelPlanner(
        cwd,
        runId,
        orchestratorHostKind,
        launchBindingRef,
        args.dryRun,
      );
      for (const specialist of team.specialists) {
        for (const rawTaskId of entryTaskIds.get(specialist) ?? []) {
          const taskId = safeSegment(rawTaskId);
          const { outcome, laneTier } = planLaneModel(specialist, taskId);
          modelProvenanceByTask.set(
            taskId,
            specialist.modelProvenance ? { ...specialist.modelProvenance } : undefined,
          );
        if (outcome.selection.source !== "v2") continue;
        v2ModelByTask.set(taskId, {
          model: outcome.selection.model,
          effort: outcome.selection.effort,
          tier: laneTier,
        });
      }
      }
      // Single-host path (the cross-host block below may not run at all):
      // persist a gated-on v2 selection into run-state per lane NOW, so the
      // selection is consumed, not just logged. M0/M1 (source legacy) writes
      // nothing — byte-identical legacy behavior.
      if (!args.dryRun) {
        for (const [taskId, sel] of v2ModelByTask) {
          upsertLane(
            path.join(durableGuildDir(cwd), "runs", runId),
            { runId, planSlug: slug, programId: null },
            taskId,
            {
              host: {
                selected: hostKindToRegistryId(orchestratorHostKind) || String(orchestratorHostKind),
                degraded: false,
                independence: "weak",
                tier: sel.tier,
                model: sel.model,
                modelParams: { model: sel.model, ...(sel.effort ? { effort: sel.effort } : {}) },
              },
            },
          );
        }
      }
    }

    // Read back from each specialist's representative task_run file and update the
    // in-memory specialist object. planTeamRouting then routes from disk-sourced data.
    //
    // W2-A2(d): readback failure is benign (launcher is sole writer — fallback ==
    // what was just written, so no routing drift is possible). BUT a silent fallback
    // violates Guild's never-silent-degradation principle. On read-failure:
    //   - fall back to spec.capabilityRequirements (the in-memory value we JUST wrote)
    //   - emit a stderr warning + a NDJSON degradation record to v1.4-events.jsonl
    // This converts "silent fail-open" to "observable benign fallback".
    for (const spec of team.specialists) {
      const taskIds = entryTaskIds.get(spec);
      // All task-ids for this entry share the same entry-level CR.
      // Use the first one as the representative file.
      const repTaskId = (taskIds && taskIds.length > 0) ? taskIds[0] : spec.name;
      if (!args.dryRun) {
        const fromDisk = readTaskRunCapReqs(cwd, runId, repTaskId);
        if (fromDisk !== undefined) {
          spec.capabilityRequirements = fromDisk;
        } else {
          // W2-A2(d): observable benign fallback — emit degradation signal.
          emitReadbackDegradation(cwd, runId, repTaskId, spec.name);
        }
      }
      // D-CAP: populate spec.taskId with the representative plan task-id so
      // composeTmuxCommands / composeInProcessDispatch / RemoteTeamBackend can inject
      // GUILD_TASK_ID into every spawn env as the lane's runtime identity carrier.
      spec.taskId = repTaskId;
    }
  }

  // ── CH-1 routing: local tmux vs remote, via host-router ──────────────────
  // When cross-host is enabled (env OR defaults.cross_host.enabled in settings.json)
  // AND host-capability manifests exist, route each specialist THROUGH the CR-1
  // routing function and detect any that resolve to a remote host.
  //
  // For each remote-routed specialist:
  //   - endpoint configured in defaults.cross_host.hosts → dispatch via RemoteTeamBackend
  //   - endpoint NOT configured → surface + refuse (safe, no partial dispatch)
  //
  // Disabled OR no manifests → inert, single-host behavior byte-identical to today.
  if (crossHostEnabled(process.env, cwd)) {
    const manifests = loadHostManifests(cwd);
    if (manifests.length > 0) {
      const explicitLocalHostId = (process.env["GUILD_HOST_ID"] ?? "").trim();
      const localHostFromKind = normalizeHostId((process.env["GUILD_HOST"] ?? "").trim());
      // W4 D1: registry bridge — hostKindToRegistryId replaces the inline switch of
      // `=== "codex"` / `=== "pi"` / `=== "antigravity-2"` literals. Unknown or
      // dropped host kinds must not silently become Claude; require an explicit local id.
      const localHostId =
        explicitLocalHostId ||
        localHostFromKind ||
        hostKindToRegistryId(orchestratorHostKind);
      if (!localHostId) {
        process.stderr.write(
          `[agent-team-launcher] cross-host routing cannot infer a local registry host id from ` +
            `GUILD_HOST="${orchestratorHostKind}". Set GUILD_HOST_ID to the local capability manifest id.\n`
        );
        process.exit(1);
      }
      try {
        // Load cross-host config here so R-015/R-018 values are available
        // for both the routing decision AND the endpoint lookup below.
        const chConfig = loadCrossHostConfig(cwd);
        const routes = planTeamRouting(team.specialists, manifests, {
          localHostId,
          crossHostEnabled: true,
          // R-015: pass defaults.cross_host.fallback_to_claude → RouteOptions.fallbackToClaude
          fallbackToClaude: chConfig.fallback_to_claude,
          // R-018: pass defaults.capability_manifest_ttl_s → RouteOptions.manifestTtlS
          manifestTtlS: chConfig.capability_manifest_ttl_s,
          // TE-03/EDIT-2: persist each routing decision (selected host + degraded +
          // independence + per-lane tier + model) into run-state via upsertLane.
          // Fires on BOTH the qualifying path (degraded:false) and the degrade-not-throw
          // path (degraded:true) — host-router calls opts.onDecision in both branches.
          //
          // TE-03 fix: d.taskId = specialist NAME (planTeamRouting sets taskId=s.name).
          // RunStateV1.lanes is task-id keyed. Fan-out upsertLane over the specialist's
          // plan task-id(s) via resolveDeadLaneKeys — the SAME join the SSH dead-lane
          // path already uses (L~1032). Skip when no plan task-ids are found (plan absent
          // or specialist not in plan) — NO name-key fallback (that's the contract violation).
          onDecision: (d) => {
            if (args.dryRun) return;
            // d.taskId is the specialist NAME (planTeamRouting sets taskId = s.name).
            // RunStateV1.lanes is TASK-ID keyed. Map name → plan task-id(s) via the
            // block-scoped plan parse (same join the SSH dead-lane path uses, minus the
            // name-key fallback: resolveDeadLaneKeys returns [specName] when the plan is
            // absent, which would reintroduce the contract violation here).
            const ownerMap = readPlanOwnerTaskIds(cwd, slug);
            const taskIds = ownerMap.get(d.taskId); // undefined when plan absent / not-in-plan
            if (!taskIds || taskIds.length === 0) {
              // No plan task-id — skip. Do NOT persist under the specialist name.
              return;
            }
            for (const taskId of taskIds) {
              // T6 F5: a gated-on M2 selection is authoritative for the lane's
              // persisted model — the router's tier-map model is the legacy leg.
              const v2 = v2ModelByTask.get(taskId);
              const hostBlock = {
                selected: d.host,
                degraded: d.degraded,
                independence: d.independence,
                tier: v2?.tier ?? d.tier,
                model: v2?.model ?? d.model,
                modelParams: v2
                  ? { model: v2.model, ...(v2.effort ? { effort: v2.effort } : {}) }
                  : d.modelParams,
              };
              upsertLane(
                path.join(durableGuildDir(cwd), "runs", runId),
                { runId, planSlug: slug, programId: null },
                taskId,
                { host: hostBlock }
              );
            }
          },
        });
        for (const route of routes) routedHostByRole.set(route.specialist, route.decision.host);
        // EDIT-2: surface degraded routes in stderr — never silent (mirrors the
        // remote-no-endpoint surfacing pattern above).
        const degradedRoutes = routes.filter((r) => r.decision.degraded);
        if (degradedRoutes.length > 0) {
          const degradedLines = degradedRoutes
            .map(
              (r) =>
                `    - ${r.specialist} → ${r.decision.host} (${r.hostKind}) [DEGRADED]: no fully-qualifying host; weak independence recorded (TE-02/TE-03)`
            )
            .join("\n");
          process.stderr.write(
            `[agent-team-launcher] WARN: ${degradedRoutes.length} lane(s) degraded — routing to least-bad host:\n${degradedLines}\n`
          );
        }
        const remote = routes.filter((r) => r.backend === "remote");
        if (remote.length > 0) {
          // chConfig already loaded above — reuse it.
          // Partition: specialists with endpoint config vs. those without.
          const withEndpoint = remote.filter((r) => !!chConfig.hosts[r.decision.host]);
          const noEndpoint = remote.filter((r) => !chConfig.hosts[r.decision.host]);

          if (noEndpoint.length > 0) {
            // Safe surface+refuse: never silently drop a specialist.
            const lines = noEndpoint
              .map(
                (r) =>
                  `    - ${r.specialist} → ${r.decision.host} (${r.hostKind}) — no SSH endpoint configured`
              )
              .join("\n");
            process.stderr.write(
              `[agent-team-launcher] ERROR: ${noEndpoint.length} specialist(s) route to a REMOTE host ` +
                `with no SSH endpoint in defaults.cross_host.hosts:\n${lines}\n` +
                `  Add defaults.cross_host.hosts["<host_id>"].address to ${GUILD_DIR_NAME}/settings.json\n` +
                `  or drop \`host:\` from team.yaml to keep those specialists local.\n`
            );
            process.exit(1);
          }

          // All remote specialists have endpoints — dispatch via RemoteTeamBackend.
          // SECURITY: endpoint carries address/user only; auth via ssh keys/agent (no passwords).
          const remoteSpecialists = withEndpoint.map(
            (r) => team.specialists.find((s) => s.name === r.specialist)!
          );
          const remoteLaunchLanes = expandTaskCellLaunchLanes(
            runId,
            remoteSpecialists,
            preRoutingOwnerMap,
          ).map((lane) => ({
            ...lane,
            modelProvenance: modelProvenanceByTask.get(lane.taskId),
          }));
          const phaseId = phaseFromTeamPath(args.team) ?? "build";
          const remoteCellsWritten = emitTaskCellsV2(
            cwd,
            runId,
            slug,
            remoteLaunchLanes,
            phaseId,
            "remote",
            launchBindingRef,
            args.dryRun || args.runId === null,
          );
          if (!args.dryRun) {
            process.stdout.write(
              `[agent-team-launcher] emitted ${remoteCellsWritten} remote guild.task_assignment.v2 cell(s) → ` +
                `${GUILD_DIR_NAME}/runs/${runId}/task-cells/\n`,
            );
          }

          const resolveHostTarget = (spec: Specialist): RemoteHostTarget => {
            const r = routes.find((rt) => rt.specialist === spec.name)!;
            const entry = chConfig.hosts[r.decision.host];
            // Build ssh endpoint: [user@]address. Port belongs in ~/.ssh/config.
            // SECURITY: address/user only — no passwords.
            const endpoint = entry.user
              ? `${entry.user}@${entry.address}`
              : entry.address;
            // login_shell wraps the remote spawn cmd (`<shell> -lic '<cmd>'`) so a
            // brand off the default non-interactive ssh PATH (codex/linuxbrew) is
            // found; absent ⇒ no wrap (claude is on PATH). See SshRemoteTransport.spawn.
            return {
              hostId: r.decision.host,
              hostKind: r.hostKind,
              endpoint,
              ...(entry.login_shell ? { loginShell: entry.login_shell } : {}),
            };
          };

          // MH-04 BF-2: the remote rung resolves the remote transport through the
          // versioned runtime and dispatches through the resolved port. A runtime
          // that refuses the transport refuses the dispatch — it never falls back
          // to constructing RemoteTeamBackend here.
          const remoteRuntime = createHostExecutionRuntime({
            transports: {
              remote: remoteTransportPort({
                resolveHostTarget,
                // rf-wi-04 item 2 (codex review Q2a) — route the orphaned-lane
                // warning to a DURABLE run-scoped sink. launch() is wrapped in
                // bounded retry below; a later successful attempt discards the
                // failed attempt's envelope, so the orphan must be persisted at
                // detection time (NDJSON events log + trace), not left on stderr.
                warn: args.dryRun
                  ? (msg) => process.stderr.write(`[agent-team-launcher] dry-run remote warning: ${msg}\n`)
                  : (msg) => emitRemoteOrphan(cwd, runId, msg),
              }),
            },
          });
          const resolvedRemote = resolveDispatchPort(remoteRuntime, "remote");
          if (!resolvedRemote.port) {
            process.stderr.write(
              `[agent-team-launcher] ERROR: remote dispatch is unavailable — ${resolvedRemote.detail}\n`
            );
            process.exit(1);
          }
          const remotePort = resolvedRemote.port;

          // R-016a: wrap the ONE real TS-level dispatch call site in bounded retry.
          // RemoteTeamBackend.launch() returns { ok:false } on transient SSH connection
          // failure — exactly the retryable scenario. We throw on !ok inside the
          // dispatchFn so runWithRetry re-attempts up to defaults.retry.max_attempts with
          // backoff; dry-run never fails (ok:true), so it makes a single pass.
          // On exhaustion, onExhausted marks every remote lane dead via the shared
          // markLaneDead writer (same checkpoint the prose path writes via mark-lane-dead.ts).
          const retryOpts = loadRetryOpts(cwd);
          const runDir = path.join(durableGuildDir(cwd), "runs", runId);
          const init: RunStateInit = { runId, planSlug: slug, programId: null };

          let remoteResult;
          try {
            const outcome = await runWithRetry(
              () => {
                // W2-A2: task_runs for remote specialists are already written in the
                // pre-routing block above (single-source: written file drives routing).
                // Do NOT re-write here; on retry the existing files are correct.
                const attempt = remotePort.launch({
                  slug,
                  runId,
                  cwd,
                  specialists: remoteLaunchLanes,
                  targetName,
                  mode,
                  dryRun: args.dryRun,
                  teamPath: args.team ?? undefined, // C13: resolved per-phase path → orchestrator prompt
                });
                const res = attempt.value;
                if (!res || !res.ok) {
                  // Throw so runWithRetry retries; carry the notes for the final error.
                  throw new Error(
                    `remote dispatch failed — ` +
                      `${res?.notes?.join("; ") ?? attempt.detail ?? "unknown"}`
                  );
                }
                return Promise.resolve(res);
              },
              {
                ...retryOpts,
                onExhausted: (signal) => {
                  if (args.dryRun) return;
                  // Mark every remote lane dead + write resume.json (resume.enabled honored
                  // inside markLaneDead). One writer for both SSH + prose paths (R-016 bridge).
                  //
                  // R-016 lane-key fix: key the checkpoint by the PLAN TASK-ID (e.g.
                  // `T2-backend`), NOT the specialist name (`backend`). team.yaml carries
                  // only names; the task-id↔owner map lives in the plan, so we JOIN via
                  // resolveDeadLaneKeys(cwd, slug, spec.name). This makes the SSH write key
                  // identical to the resume-lanes.ts read key + execute-plan re-entry key
                  // (run-state lanes are task-id-keyed). A specialist that owns several
                  // lanes dead-letters each (an undispatchable specialist runs none of them).
          for (const spec of remoteLaunchLanes) {
                    const laneKeys = resolveDeadLaneKeys(cwd, slug, spec.name);
                    // Fallback (no plan task-id) → keyed by spec.name; warn so a
                    // name-keyed checkpoint that resume can't map is never silent.
                    if (laneKeys.length === 1 && laneKeys[0] === spec.name) {
                      process.stderr.write(
                        `[agent-team-launcher] WARN: no plan task-id for specialist "${spec.name}" ` +
                          `(.guild/plan/${slug}.md) — keying its dead-lane checkpoint by specialist name; ` +
                          `/guild:resume may not map it to a plan lane.\n`,
                      );
                    }
                    for (const laneKey of laneKeys) {
                      try {
                        markLaneDead(runDir, init, laneKey, signal, cwd, resolveLaunchBindingRef(cwd, runId) ?? undefined);
                      } catch (e) {
                        process.stderr.write(
                          `[agent-team-launcher] WARN: could not mark lane "${laneKey}" dead — ${(e as Error).message}\n`,
                        );
                      }
                    }
                  }
                },
              }
            );
            remoteResult = outcome.result;
            if (outcome.attempts > 1) {
              process.stderr.write(
                `[agent-team-launcher] remote dispatch succeeded on attempt ${outcome.attempts}/${retryOpts.maxAttempts}\n`
              );
            }
          } catch (err) {
            // Retry exhausted — lanes already marked dead by onExhausted.
            process.stderr.write(
              `[agent-team-launcher] ERROR: remote dispatch failed after ` +
                `${retryOpts.maxAttempts} attempt(s) — ${(err as Error).message}\n`
            );
            process.exit(2);
          }

          if (args.dryRun) {
            process.stdout.write(
              `[agent-team-launcher] dry-run — remote dispatch (${remoteLaunchLanes.length} task cell(s)):\n`
            );
            for (const cmd of remoteResult.planned_commands ?? []) {
              process.stdout.write(`  ${cmd}\n`);
            }
            for (const note of remoteResult.notes ?? []) {
              process.stdout.write(`[agent-team-launcher] NOTE: ${note}\n`);
            }
          } else {
            const lifecycle = reconcileTaskCellLifecycleTelemetry({
              cwd,
              runId,
              instanceIds: remoteLaunchLanes
                .map((lane) => lane.task_cell_instance_id)
                .filter((id): id is string => typeof id === "string"),
              launchConfirmedAt: new Date().toISOString(),
            });
            if (!lifecycle.ok) {
              process.stderr.write(
                `[agent-team-launcher] WARN: remote TaskCell lifecycle telemetry incomplete — ` +
                  `${lifecycle.findings.join("; ")}\n`,
              );
            }
            // ── #76: remote lanes are pane-dispatched too ────────────────────
            // A remote lane opens a pane on the FAR host, so its hooks write
            // into that host's context — exactly the same blind spot as a local
            // tmux pane, and reached via a different code path that returns
            // before (and, for an all-remote team, exits before) the local
            // spawn emit below. Recorded here, after the retry loop settled on
            // a COMMITTED batch (a partial remote spawn tears every pane back
            // down, so an aborted attempt has no live lane to record); skipped
            // on dry-run, which dispatches nothing.
            const emittedRemote = emitPaneDispatchEvents({
              cwd,
              runId,
              // NO pane_target: `targetName` is this machine's tmux session /
              // window name and means nothing on the far host, where each lane
              // lives in its own independently-named detached `ssh-…` session.
              // A wrong target is worse than an absent one — pane_id carries
              // the real remote handle.
              target: "",
              surface: "remote",
              lanes: remoteLaunchLanes.map((s) => ({
                specialist: s.name,
                taskId: s.taskId,
                paneId: remoteResult.teammate_pane_ids?.[specialistDispatchKey(s)],
              })),
            });
            if (emittedRemote > 0) {
              process.stdout.write(
                `[agent-team-launcher] recorded ${emittedRemote} remote dispatch(es) → ` +
                  `${GUILD_DIR_NAME}/runs/${runId}/logs/v1.4-events.jsonl\n`,
              );
            }
            if (emittedRemote < remoteLaunchLanes.length) {
              process.stderr.write(
                `[agent-team-launcher] WARN: recorded ${emittedRemote}/${remoteLaunchLanes.length} remote ` +
                  `dispatch receipt(s) — this run's trace under-reports its task cells (#76).\n`,
              );
            }
          }

          // Remove dispatched-remote specialists from the local tmux pool.
          const remoteNames = new Set(remote.map((r) => r.specialist));
          team.specialists = team.specialists.filter((s) => !remoteNames.has(s.name));

          if (team.specialists.length === 0) {
            // All specialists dispatched remotely — no local tmux session needed.
            if (args.dryRun) {
              process.stdout.write(
                "[agent-team-launcher] dry-run: all specialists remote; no local tmux session and no state written.\n"
              );
            } else {
              const resultPath = writeLaunchTeamResult(cwd, runId, args.team, globalLaunchLanes);
              process.stdout.write(`[agent-team-launcher] wrote TaskCell team_result → ${resultPath}\n`);
              process.stdout.write(
                "[agent-team-launcher] all specialists dispatched remotely.\n"
              );
            }
            process.exit(0);
          }
        }
      } catch (err) {
        if (err instanceof RouteError) {
          process.stderr.write(
            `[agent-team-launcher] ERROR: cross-host routing failed — ${err.message}\n`
          );
          process.exit(1);
        }
        throw err;
      }
    }
  }

  // Route selection is now complete. Expand each remaining local specialist
  // into one concrete worker per owned task, then bind immutable TaskCell
  // identity to the actual local tmux substrate and selected host.
  {
    const localLaunchLanes = expandTaskCellLaunchLanes(runId, team.specialists, preRoutingOwnerMap)
      .map((lane) => ({
        ...lane,
        modelProvenance: modelProvenanceByTask.get(lane.taskId),
      }));
    // Fix B (run-identity-and-dispatch): identity is EXPANDED here, but the
    // immutable attempt-1 records are NOT persisted yet — emitTaskCellsV2 now
    // runs after the pre-pane gates (availability, collision, mixed-host
    // preflight, definition-injection support), so a refused launch exits with
    // zero task-cell records instead of poisoning attempt 1 for the next try.
    team.specialists = localLaunchLanes;
  }

  // CH-1/R8: wire pane adapters whenever any actual pane host is not Claude.
  // A pure-Claude team keeps the resolver-less path (byte-identical legacy
  // regression anchor). Specialists without `host:` inherit the orchestrator host.
  const adapterBacked = [
    orchestratorHostKind,
    ...team.specialists.map((s) => s.host_kind ?? orchestratorHostKind),
  ].some((hostKind) => hostKind !== "claude");

  // RE-4: the tmux spawn logic lives behind the TeamBackend seam. MH-04 BF-2:
  // that seam is now reached ONLY through the versioned execution runtime — the
  // launcher resolves the tmux transport and drives probes (availability,
  // collision, preflight), the run-scoped launch, and session identity through
  // the resolved port. The launcher keeps the CLI-specific UX (exact error
  // messages, exit codes, manifest, attach).
  const tmuxTransport = tmuxTransportPort(adapterBacked);
  const tmuxRuntime = createHostExecutionRuntime({
    transports: { tmux: tmuxTransport.port },
  });
  const resolvedTmux = resolveDispatchPort(tmuxRuntime, "tmux");
  if (!resolvedTmux.port) {
    process.stderr.write(
      `[agent-team-launcher] ERROR: tmux dispatch is unavailable — ${resolvedTmux.detail}\n`
    );
    process.exit(1);
  }
  const tmuxPort = resolvedTmux.port;

  // The one run-scoped launch request, shared by the preflight probe and the
  // launch itself so the two can never describe different runs.
  const launchRequest = {
    mode,
    targetName,
    cwd,
    slug,
    runId,
    specialists: team.specialists,
    dryRun: args.dryRun,
    orchestratorHostKind,
    // C13: the path the launcher was handed (--team, already resolved by the
    // dispatch layer via resolveTeamFile) IS the resolved per-phase team file —
    // thread it into the orchestrator prompt so the persisted reference matches.
    teamPath: args.team,
  };

  // For real (non-dry-run) launches: tmux must be installed, and the target must
  // not already exist (refuse to clobber). Which collision we check depends on
  // the mode: a session name (new-session) or a team window in the current
  // session (in-session). dry-run skips this — it never invokes tmux.
  if (!args.dryRun) {
    if (tmuxPort.available().status !== "succeeded") {
      process.stderr.write(
        "[agent-team-launcher] ERROR: `tmux` is not installed or not on PATH.\n" +
          "  Install tmux (macOS: `brew install tmux`; Debian/Ubuntu: `apt install tmux`),\n" +
          "  then re-run. (Without tmux, use backend: subagent — guild:execute-plan\n" +
          "  dispatches specialists via the Agent tool, no tmux required.)\n"
      );
      process.exit(1);
    }
    // A collision probe that does not come back succeeded is NOT "no collision":
    // an unreadable namespace is refused rather than treated as a free name.
    const collisionFor = (scope: "session" | "window"): boolean => {
      const probed = tmuxPort.collision({ target_name: targetName, scope });
      if (probed.status !== "succeeded" || !probed.value) {
        process.stderr.write(
          `[agent-team-launcher] ERROR: could not probe the tmux ${scope} namespace — ` +
            `${probed.detail ?? probed.status}\n`
        );
        process.exit(1);
      }
      return probed.value.exists;
    };
    if (mode === "in-session") {
      // One-team-per-session guard (§7.3): refuse to clobber an existing team
      // window of the same name in the current session.
      if (collisionFor("window")) {
        process.stderr.write(
          `[agent-team-launcher] ERROR: a Guild team window "${targetName}" already exists ` +
            `in the current tmux session.\n` +
            `  Refusing to clobber it (one team per session, guild-plan.md §7.3).\n` +
            `  Switch to it:  tmux select-window -t ${shellQuote(targetName)}\n` +
            `  Or remove it:  tmux kill-window -t ${shellQuote(targetName)}\n` +
            `  Then re-run, or pass --session-name <unique-name> for a differently-named window.\n`
        );
        process.exit(1);
      }
    } else if (collisionFor("session")) {
      process.stderr.write(
        `[agent-team-launcher] ERROR: tmux session "${targetName}" already exists.\n` +
          `  Refusing to clobber. Re-run with --session-name <unique-name>.\n`
      );
      process.exit(1);
    }

    // CH-6/R8 plus exact-package activation: probe every actually-present pane
    // host BEFORE immutable TaskCells are written. Pure-Claude teams have no
    // adapter dependency, but still validate the exact Guild package that each
    // pane will activate. Any refusal therefore leaves zero poisoned attempts.
    const probed = tmuxPort.preflight(launchRequest);
    if (probed.status !== "succeeded" || !probed.value) {
      process.stderr.write(
        `[agent-team-launcher] ERROR: tmux preflight could not run — ` +
          `${probed.detail ?? probed.status}\n`
      );
      process.exit(1);
    }
    const pf = probed.value;
    if (!pf.ok) {
      const lines = pf.failures
        .map((f) => `    - ${f.specialist} [${f.host_kind}]: ${f.message}`)
        .join("\n");
      process.stderr.write(
        `[agent-team-launcher] ERROR: tmux preflight failed ` +
          `(CH-6 fail-fast — zero panes opened):\n${lines}\n`
      );
      process.exit(1);
    }
  }

  // Fix B (run-identity-and-dispatch): definition-injection support is checked
  // BEFORE any immutable record is written. A lane carrying a pinned
  // definition_ref on a port that has not declared (or cannot honor) injection
  // would be refused inside launch() — after the pre-fix code had already
  // persisted attempt-1 records. Refuse HERE, with zero records on disk.
  for (const lane of team.specialists) {
    if (lane.definition_ref === undefined) continue;
    const verdict = resolveInjectionSupport({ definition_ref: lane.definition_ref }, tmuxPort);
    if (verdict.kind === "refuse") {
      process.stderr.write(
        `[agent-team-launcher] ERROR: transport "tmux" refuses definition_ref injection for ` +
          `${lane.name} (${verdict.reason_code}) — refusing BEFORE any attempt-1 record is written.\n`,
      );
      process.exit(1);
    }
  }

  // Fix B: the immutable guild.task_assignment.v2 + guild.task_attempt.v1
  // records are persisted ONLY now — after availability, collision, mixed-host
  // preflight and injection-support gates all passed. A dry run persists
  // nothing (emitTaskCellsV2 returns before any write).
  let localCellsWritten = 0;
  {
    const phaseId = phaseFromTeamPath(args.team) ?? "build";
    localCellsWritten = emitTaskCellsV2(
      cwd,
      runId,
      slug,
      team.specialists as TaskCellLaunchLane[],
      phaseId,
      "tmux",
      launchBindingRef,
      args.dryRun || args.runId === null,
    );
    if (!args.dryRun) {
      process.stdout.write(
        `[agent-team-launcher] emitted ${localCellsWritten} tmux guild.task_assignment.v2 cell(s) → ` +
          `${GUILD_DIR_NAME}/runs/${runId}/task-cells/\n`,
      );
    }
  }

  // L1 (BR-04): this invocation owns, and may settle, only the TaskCells it just
  // emitted; admission consumes their per-attempt launch claim exactly once,
  // before any tmux call. A dry run claims nothing and stays a pure plan.
  // args.runId is resolved before this point (lifecycle run or explicit), so a real
  // launch always emits its lanes; it must own every lane it launches, and a
  // missing emitted lane refuses before any tmux call (l-no-runid-premise-correction).
  const explicitRealRun = !args.dryRun;
  const ownedLanes = explicitRealRun ? ownedTmuxLanes(cwd, runId, team.specialists as TaskCellLaunchLane[]) : [];
  const launchId = `tmux:${targetName}:${process.pid}:${randomUUID()}`;
  // An admission refusal proves only that THIS call created nothing. Another
  // claimant may already run the same emitted instance, so nothing is sealed or
  // parked: every attempt, assignment, carrier and claim stays exactly as it is,
  // and this call's unlaunched reservations stay nonterminal with a diagnostic
  // (l-claim-refusal-preservation-decision.json).
  const refuseAdmission = (reason: string): never => {
    process.stderr.write(
      `[agent-team-launcher] ${reason}\n` +
        `[agent-team-launcher] no tmux call was made and no TaskCell record was changed; ` +
        `unlaunched reservation(s) left nonterminal: ${ownedLanes.map((o) => `${o.ids.logical_task_id}/${o.ids.instance_id}`).join(", ") || "(none)"}\n`,
    );
    process.exit(2);
  };
  if (explicitRealRun && ownedLanes.length !== team.specialists.length) {
    refuseAdmission(`tmux launch refused before any tmux call: ${ownedLanes.length}/${team.specialists.length} lanes have an emitted TaskCell for this run`);
  }
  if (explicitRealRun) {
    try {
      claimIsolatedLaunches({
        cwd,
        runId,
        launchId,
        lanes: ownedLanes.map((o) => ({ logicalTaskId: o.ids.logical_task_id, instanceId: o.ids.instance_id, attempt: o.ids.attempt })),
      });
    } catch (error) {
      refuseAdmission(`tmux launch admission refused: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // MH-04 BF-2: ONE run-scoped launch through the resolved port. A dry run asks
  // the port for the launch it WOULD perform (the substrate is planned, never
  // invoked); a real run asks it to perform one. Either way the launcher reads a
  // closed typed outcome and owns only the UX.
  let launched: ReturnType<typeof tmuxPort.launch>;
  try {
    launched = tmuxPort.launch(launchRequest);
  } catch (error) {
    // A thrown port is opaque post-action evidence: never success, never sealed.
    if (!args.dryRun) {
      settleFailedTmuxLaunch({ cwd, runId, owned: ownedLanes, launchId, capture: tmuxTransport.backend.takeSpawnCapture(targetName), preAction: false,
        reason: `tmux launch threw: ${error instanceof Error ? error.message : String(error)}` });
    }
    process.stderr.write(`[agent-team-launcher] tmux dispatch failed: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(2);
  }
  const launchResult = launched.value;
  const launchSucceeded = launched.status === "succeeded" && !!launchResult && launchResult.ok;
  if (!launchSucceeded || !launchResult) {
    // Only the existing substrate_spawned=false fact proves nothing was invoked.
    // Every other failure, including a "failed" status whose value says ok and a
    // missing value, is post-action or unknown.
    const detail = launchResult?.failure_detail ?? launched.detail ?? launchResult?.notes.join(" | ") ?? launched.status;
    if (!args.dryRun) {
      settleFailedTmuxLaunch({ cwd, runId, owned: ownedLanes, launchId, capture: tmuxTransport.backend.takeSpawnCapture(targetName),
        preAction: launched.facts["substrate_spawned"] === false, reason: `tmux launch failed: ${detail}` });
    }
    process.stderr.write(
      launchResult
        ? `[agent-team-launcher] tmux command failed: ${launchResult.failed_command ?? "(unknown)"}\n  stderr: ${detail}\n`
        : `[agent-team-launcher] tmux dispatch failed: ${detail}\n`,
    );
    process.exit(2);
  }

  // W2-A2: task_runs for local specialists are already written in the pre-routing
  // block above (single-source: written file drives routing). No re-write here.
  // All task_run files — both remote-routed and local — are written ONCE, BEFORE
  // routing, so the written descriptor is the authoritative capability source.

  if (args.dryRun) {
    process.stdout.write(
      "[agent-team-launcher] dry-run — would execute the following tmux commands:\n"
    );
    for (const c of launchResult.planned_commands) process.stdout.write(`  ${c}\n`);
    for (const note of launchResult.notes ?? []) {
      process.stdout.write(`[agent-team-launcher] NOTE: ${note}\n`);
    }
    // new-session mode finishes by attaching the terminal; in-session mode does
    // NOT attach (the select-window above already surfaced the team window).
    if (mode === "new-session") {
      process.stdout.write(
        `  tmux attach-session -t ${shellQuote(targetName)}\n`
      );
    }

    const manifestPreview = buildManifest({
        runId,
        mode,
        sessionName: mode === "in-session" ? "(dry-run: current tmux session)" : targetName,
        windowName: mode === "in-session" ? targetName : null,
        specialists: team.specialists,
        dryRun: true,
        realPaneIds: null,
        orchestratorHostKind,
      });
    process.stdout.write(
      "[agent-team-launcher] session manifest preview (not written):\n" +
        JSON.stringify(manifestPreview, null, 2) +
        "\n[agent-team-launcher] dry-run complete — no state written.\n",
    );
    process.exit(0);
  }

  // L1 success definition: a succeeded outcome is not yet a launch success. Every
  // lane this invocation owns needs a captured pane on the creating server and a
  // durably written per-instance carrier whose shared peers agree. Otherwise the
  // launch is reported failed and every owned lane stays nonterminal (orphaned).
  if (ownedLanes.length > 0) {
    const recorded = recordTmuxLaunchCarriers({
      cwd, runId, owned: ownedLanes, launchId, capture: tmuxTransport.backend.takeSpawnCapture(targetName),
    });
    if (!recorded.ok) {
      const reason = `tmux launch not observed: ${recorded.faults.join("; ")}`;
      reportTmuxSettlement(settleOwnedTmuxLanes(cwd, runId, ownedLanes, () => "orphan", reason));
      process.stderr.write(`[agent-team-launcher] ${reason}\n`);
      process.exit(2);
    }
  }

  const lifecycle = reconcileTaskCellLifecycleTelemetry({
    cwd,
    runId,
    instanceIds: team.specialists
      .map((lane) => lane.task_cell_instance_id)
      .filter((id): id is string => typeof id === "string"),
    launchConfirmedAt: new Date().toISOString(),
  });
  if (!lifecycle.ok) {
    process.stderr.write(
      `[agent-team-launcher] WARN: tmux TaskCell lifecycle telemetry incomplete — ` +
        `${lifecycle.findings.join("; ")}\n`,
    );
  }

  const teamResultPath = writeLaunchTeamResult(cwd, runId, args.team, globalLaunchLanes);
  process.stdout.write(`[agent-team-launcher] wrote TaskCell team_result → ${teamResultPath}\n`);

  const currentSessionName = (): string | null => {
    const identity = tmuxPort.sessionIdentity();
    if (identity.status !== "succeeded" || !identity.value) return null;
    return identity.value.session_name;
  };

  // ── #76: pane dispatch → the ORCHESTRATING run's trace ───────────────────
  // The panes are separate interactive host sessions; their own hooks write
  // into their own contexts, and the lead makes no `Agent` call for the
  // #58/#66 attribution path to stamp. Without this emit a 10-lane pane run
  // reads as a solo run (`specialists_dispatched: [(none)]`). Emitted HERE —
  // after spawn confirmed ok, so a receipt means the pane really opened — and
  // only on the real path (dry-run exits above, having dispatched nothing).
  {
    const emitted = emitPaneDispatchEvents({
      cwd,
      runId,
      target: targetName,
      surface: "tmux",
      lanes: team.specialists.map((s) => ({
        specialist: s.name,
        taskId: s.taskId,
        paneId: launchResult.teammate_pane_ids[specialistDispatchKey(s)],
      })),
    });
    if (emitted > 0) {
      process.stdout.write(
        `[agent-team-launcher] recorded ${emitted} pane dispatch(es) → ` +
          `${GUILD_DIR_NAME}/runs/${runId}/logs/v1.4-events.jsonl\n`,
      );
    }
    // The count sums emitTraceEvent's own per-write verdicts, so a shortfall is
    // a REAL gap in the run record. Never silent (the whole point of #76 is a
    // trace you can trust) — but never fatal: the panes are up, the team runs.
    if (emitted < team.specialists.length) {
      process.stderr.write(
        `[agent-team-launcher] WARN: recorded ${emitted}/${team.specialists.length} pane ` +
          `dispatch receipt(s) — this run's trace under-reports its specialists (#76).\n`,
      );
    }
  }

  const manifestPath = writeManifest(
    cwd,
    buildManifest({
      runId,
      mode,
      sessionName:
        mode === "in-session"
          ? currentSessionName() ?? "(current tmux session)"
          : targetName,
      windowName: mode === "in-session" ? targetName : null,
      specialists: team.specialists,
      dryRun: false,
      realPaneIds: {
        orchestrator: launchResult.orchestrator_pane_id ?? "",
        teammates: launchResult.teammate_pane_ids,
      },
      orchestratorHostKind,
    })
  );

  if (mode === "in-session") {
    // Already attached to this session — selecting the window (done above) is
    // what surfaces the team. Do NOT attach; just tell the operator where it is.
    process.stdout.write(
      `[agent-team-launcher] team window "${targetName}" created in the current session; ` +
        `manifest → ${manifestPath}\n` +
        `  Switch to it any time with: tmux select-window -t ${shellQuote(targetName)}\n`
    );
    process.exit(0);
  }

  process.stdout.write(
    `[agent-team-launcher] session ${targetName} created; manifest → ${manifestPath}\n`
  );

  // Attach user's terminal to the new session.
  const attach = spawnSync("tmux", ["attach-session", "-t", targetName], {
    stdio: "inherit",
  });
  process.exit(attach.status ?? 0);
}

// Gate on the exact argv basename: esbuild inlines this module into other
// bundles, where `require.main === module` is true for every inlined module.
if (
  require.main === module &&
  /^agent-team-launcher\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")
) {
  main().catch((err) => {
    process.stderr.write(`[agent-team-launcher] FATAL: ${(err as Error).message}\n`);
    process.exit(1);
  });
}
