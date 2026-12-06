/** Split from agent-team-launcher.ts to keep each module under 2000 lines. */

import { spawnSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { reapDeadMembers, sessionJsonPath, listRunnableRunIds } from "../../domains/dispatch/index";
import { boundIdentityOf, readPaneIdentityCarrier, terminateBoundPane, terminatePane, type PaneIdentityCarrierV1 } from "../../domains/dispatch/index";
import { cmuxLaneStatusKey, terminateCmuxSurface } from "../../domains/dispatch/index";
import { findRunAcceptances, findRunTaskCells, findOrphanedAttempts, readAssignmentForInstance, readAttemptForInstance, isTerminationAuthorized, markAttemptOrphaned, type RunAcceptance, type TaskCellInstanceIds } from "../../domains/dispatch/index";
import { durableGuildDir } from "../../domains/state";
import { sealTerminalAttemptWithSubstantiveEvidence, reconcileTerminalSubstantiveOperations, parseArgs, runCarriersAgreeOnPane, reapTmuxOrphanByCarrier, launchBindingEnvelope, reportOrphanParkFailure } from "./agent-team-launcher-support";

/** The --reap maintenance path (P1-3 A2b). Ends the process. */
export function runReapMode(args: ReturnType<typeof parseArgs>): void {
  const cwd = path.resolve(args.cwd);
  const runIds: string[] = args.runId
    ? [args.runId]
    : listRunnableRunIds(cwd);

  if (runIds.length === 0) {
    process.stdout.write(
      "[agent-team-launcher] --reap: no runs with session.json found " +
        `under ${path.join(durableGuildDir(cwd), "runs")}\n`
    );
    process.exit(0);
  }

  let totalReaped = 0;
  let totalOrphansReaped = 0;
  for (const runId of runIds) {
    const sjPath = sessionJsonPath(cwd, runId);
    if (!fs.existsSync(sjPath)) continue;

    const result = reapDeadMembers(sjPath);
    if (result.reaped.length > 0) {
      totalReaped += result.reaped.length;
      process.stdout.write(
        `[agent-team-launcher] --reap: run "${runId}" — reaped ${result.reaped.length} ` +
          `dead pane(s): [${result.reaped.join(", ")}]; ` +
          `live: [${result.live.join(", ") || "none"}]; ` +
          `skipped: [${result.skipped.join(", ") || "none"}]; ` +
          `session.json ${result.updated ? "updated" : "NOT updated (write failed)"}\n`
      );
    } else if (result.skipped.length > 0) {
      process.stdout.write(
        `[agent-team-launcher] --reap: run "${runId}" — all panes skipped ` +
          `(dry-run placeholders or tmux unavailable): [${result.skipped.join(", ")}]\n`
      );
    } else {
      process.stdout.write(
        `[agent-team-launcher] --reap: run "${runId}" — all panes live ` +
          `[${result.live.join(", ") || "none"}]; nothing to reap.\n`
      );
    }

    // G4 M1 — reaper RETRY on parked orphans. A dismiss whose kill did not confirm
    // parked the attempt `orphaned` (still non-terminal). Re-attempt termination
    // now: a pane that has since died confirms gone → seal `terminated`; one still
    // alive is re-killed. A retry that STILL fails bumps `reap_attempts` and stays
    // parked (adversarial test 6). This is the production end-to-end retry.
    const orphans = findOrphanedAttempts(cwd, runId);
    if (orphans.length > 0) {
      const acceptedKeys = new Set(
        findRunAcceptances(cwd, runId)
          .filter((ra) => ra.acceptance.downstream_release_at !== null)
          .map((ra) => `${ra.ids.logical_task_id}/${ra.ids.attempt}/${ra.ids.instance_id}`),
      );
      const paneBySpec = new Map<string, string>();
      const paneByTask = new Map<string, string>();
      let manifestBackend: "tmux" | "cmux" | "in-process" = "tmux";
      try {
        const sj = JSON.parse(fs.readFileSync(sjPath, "utf8")) as {
          backend?: "tmux" | "cmux" | "in-process";
          teammate_panes?: Array<{ specialist?: string; task_id?: string; pane_id?: string }>;
        };
        manifestBackend = sj.backend === "cmux" ? "cmux" : sj.backend === "in-process" ? "in-process" : "tmux";
        for (const p of sj.teammate_panes ?? []) {
          if (p.specialist && p.pane_id) paneBySpec.set(p.specialist, p.pane_id);
          if (p.task_id && p.pane_id) paneByTask.set(p.task_id, p.pane_id);
        }
      } catch { /* session.json unreadable — orphans stay parked */ }
      const nowIso = () => new Date().toISOString();
      for (const ids of orphans) {
        const specialist = readAssignmentForInstance(cwd, ids)?.worker_role ?? null;
        if (manifestBackend === "tmux") {
          // L1-F1/F2: tmux teardown only through this attempt's own carrier; a
          // missing/invalid carrier or disagreeing peer stays parked, never sealed.
          const accepted = acceptedKeys.has(`${ids.logical_task_id}/${ids.attempt}/${ids.instance_id}`);
          const verdict = reapTmuxOrphanByCarrier(cwd, ids);
          if (verdict.kind === "sealable") {
            try {
              sealTerminalAttemptWithSubstantiveEvidence({
                cwd, runId, ids, terminalState: "terminated", reason: `reaper: ${verdict.detail}`,
                orphaned: true, accepted, now: nowIso,
              });
              totalOrphansReaped++;
              process.stdout.write(
                `[REAPED] run "${runId}" specialist="${specialist ?? "unknown"}" logical_task="${ids.logical_task_id}" ` +
                  `instance="${ids.instance_id}" — orphan sealed terminated (${verdict.detail})\n`,
              );
            } catch (error) { reportOrphanParkFailure("--reap", ids, error); }
          } else if (verdict.kind === "orphan") {
            try { markAttemptOrphaned(cwd, ids, launchBindingEnvelope(cwd, runId)); } catch (error) { reportOrphanParkFailure("--reap", ids, error); }
            process.stdout.write(
              `[ORPHAN] run "${runId}" specialist="${specialist ?? "unknown"}" instance="${ids.instance_id}" — ` +
                `${verdict.detail}; still parked (reap_attempts bumped)\n`,
            );
          }
          // degraded (tmux unavailable): leave parked, no bump; retried next --reap.
          continue;
        }
        const paneId = paneByTask.get(ids.logical_task_id) ?? (specialist ? paneBySpec.get(specialist) : undefined);
        const hasRealPane = !!paneId && !paneId.startsWith("(");
        // No live pane (pruned/gone) → the pane died; confirm the orphan terminal.
        if (!hasRealPane) {
          try {
            sealTerminalAttemptWithSubstantiveEvidence({
              cwd, runId, ids, terminalState: "terminated", reason: "reaper: pane already gone",
              orphaned: true,
              accepted: acceptedKeys.has(`${ids.logical_task_id}/${ids.attempt}/${ids.instance_id}`),
              now: nowIso,
            });
            totalOrphansReaped++;
            process.stdout.write(
              `[REAPED] run "${runId}" specialist="${specialist ?? "unknown"}" ` +
                `logical_task="${ids.logical_task_id}" instance="${ids.instance_id}" ` +
                `— orphan sealed terminated (pane already gone)\n`
            );
          } catch { /* best-effort */ }
          continue;
        }
        const outcome = manifestBackend === "cmux"
          ? terminateCmuxSurface(paneId as string)
          : terminatePane(paneId as string);
        if (outcome.ok && outcome.confirmed) {
          try {
            sealTerminalAttemptWithSubstantiveEvidence({
              cwd, runId, ids, terminalState: "terminated", reason: "reaper: retry confirmed pane death",
              orphaned: true,
              accepted: acceptedKeys.has(`${ids.logical_task_id}/${ids.attempt}/${ids.instance_id}`),
              now: nowIso,
            });
            totalOrphansReaped++;
            process.stdout.write(
              `[REAPED] run "${runId}" specialist="${specialist}" ` +
                `logical_task="${ids.logical_task_id}" instance="${ids.instance_id}" ` +
                `— orphan sealed terminated (mechanism="${outcome.mechanism}")\n`
            );
          } catch { /* best-effort */ }
        } else if (!outcome.degraded) {
          try { markAttemptOrphaned(cwd, ids, launchBindingEnvelope(cwd, runId)); } catch (error) { reportOrphanParkFailure("--reap", ids, error); }
          process.stdout.write(
            `[ORPHAN] run "${runId}" specialist="${specialist}" ` +
              `instance="${ids.instance_id}" — reaper retry did not confirm; still parked (reap_attempts bumped)\n`
          );
        }
        // outcome.degraded (tmux unavailable) → leave parked, no bump; retried next --reap.
      }
    }

    // Reaping is a supported accepted-terminal transition too. Reconcile
    // after every sweep (also covering a crash after the seal) so an accepted
    // orphan that just reached `terminated` receives the same substantive
    // evidence as the normal dismiss path. Without an active migration window
    // the recorder is intentionally inert.
    const reconciled = reconcileTerminalSubstantiveOperations({
      cwd,
      runId,
      acceptances: findRunAcceptances(cwd, runId).filter((ra) =>
        isTerminationAuthorized(ra.acceptance)
      ),
    });
    for (const error of reconciled.errors) {
      process.stderr.write(
        `[agent-team-launcher] --reap: substantive evidence remains pending for ${error}; ` +
          `retry --reap while the run is open\n`,
      );
    }
  }

  process.stdout.write(
    `[agent-team-launcher] --reap: done. ` +
      `${totalReaped} dead pane(s) pruned, ${totalOrphansReaped} orphan(s) sealed terminated across ${runIds.length} run(s).\n`
  );
  process.exit(0);
}


/** The --dismiss-completed path (task-cell-runtime G4). Ends the process. */
export function runDismissCompletedMode(args: ReturnType<typeof parseArgs>): void {
  const cwd = path.resolve(args.cwd);
  if (!args.runId) {
    process.stdout.write(
      "[agent-team-launcher] --dismiss-completed: --run-id <id> is required\n"
    );
    process.exit(0);
  }
  const runId = args.runId;
  const runDir = path.join(durableGuildDir(cwd), "runs", runId);
  const sjPath = sessionJsonPath(cwd, runId);

  if (!fs.existsSync(sjPath)) {
    process.stdout.write(
      `[agent-team-launcher] --dismiss-completed: no session.json for run "${runId}"\n`
    );
    process.exit(0);
  }

  let sessionManifest: {
    backend?: "tmux" | "cmux" | "in-process";
    session_name?: string;
    teammate_panes?: Array<{
      specialist: string;
      task_id?: string;
      dispatch_key?: string;
      pane_id?: string;
    }>;
  };
  try {
    sessionManifest = JSON.parse(fs.readFileSync(sjPath, "utf8")) as typeof sessionManifest;
  } catch {
    process.stdout.write(
      `[agent-team-launcher] --dismiss-completed: could not parse session.json for run "${runId}"\n`
    );
    process.exit(0);
  }

  const panes = sessionManifest.teammate_panes ?? [];
  if (panes.length === 0) {
    process.stdout.write(
      `[agent-team-launcher] --dismiss-completed: run "${runId}" has no teammates\n`
    );
    process.exit(0);
  }

  // ── task-cell-runtime G4 (ADR D5): acceptance-GATED, REAL termination ──────
  // The old path emitted a signal-only `[DISMISS]` on RECEIPT existence and then
  // relied on the reaper to prune already-dead panes — it never terminated a live
  // worker, and a receipt on disk authorized nothing (P0.4). Now: a lane is
  // dismissed ONLY when a durable `guild.handoff_acceptance.v1` authorizes its
  // termination; the launcher then performs the REAL kill (terminatePane) and
  // CONFIRMS the pane is gone before sealing the terminal `guild.task_attempt.v1`.
  // A kill that fails to confirm parks the attempt `orphaned` for the reaper
  // (adversarial test 6); tmux being unavailable is a recorded degradation.
  const paneBySpecialist = new Map<string, string>();
  for (const p of panes) {
    if (p.pane_id) paneBySpecialist.set(p.specialist, p.pane_id);
  }

  // Only acceptances that AUTHORIZE termination (accepted OR explicitly rejected).
  const authorized: RunAcceptance[] = findRunAcceptances(cwd, runId).filter((ra) =>
    isTerminationAuthorized(ra.acceptance)
  );

  let terminatedCount = 0;
  let orphanedCount = 0;
  let deferredCount = 0;
  let substantiveEvidenceCount = 0;
  let substantiveEvidencePendingCount = 0;
  const now = () => new Date().toISOString();
  const keyOf = (i: TaskCellInstanceIds) =>
    `${i.logical_task_id}/${i.attempt}/${i.instance_id}`;
  // Idempotency (G4 round-2): an attempt already sealed terminal on a PRIOR
  // --dismiss-completed pass is skipped — a re-run must not re-kill or re-seal.
  const isAttemptTerminal = (ids: TaskCellInstanceIds): boolean =>
    readAttemptForInstance(cwd, ids)?.terminal_state != null;

  // G4 M2 — a SHARED per-specialist pane may be killed ONLY when EVERY task-cell
  // that specialist owns is terminal (accepted or rejected). Otherwise a kill
  // triggered by one accepted task would destroy that specialist's OTHER
  // still-running task-cells in the same pane. (Per-INSTANCE panes are the
  // pane-per-task backend item; until then this guard keeps termination safe.)
  const ownedBySpecialist = new Map<string, TaskCellInstanceIds[]>();
  for (const cell of findRunTaskCells(cwd, runId)) {
    if (!cell.worker_role) continue;
    const arr = ownedBySpecialist.get(cell.worker_role) ?? [];
    arr.push(cell.ids);
    ownedBySpecialist.set(cell.worker_role, arr);
  }
  const authBySpecialist = new Map<string, RunAcceptance[]>();
  for (const ra of authorized) {
    const specialist = readAssignmentForInstance(cwd, ra.ids)?.worker_role ?? null;
    if (!specialist) continue;
    const arr = authBySpecialist.get(specialist) ?? [];
    arr.push(ra);
    authBySpecialist.set(specialist, arr);
  }

  // Crash recovery: terminal attempts are immutable and are intentionally
  // skipped by the teardown loops below. Revisit accepted terminal attempts
  // here so a prior process stop between terminal sealing and evidence append
  // converges on the next --dismiss-completed pass.
  const recovered = reconcileTerminalSubstantiveOperations({
    cwd,
    runId,
    acceptances: authorized,
  });
  substantiveEvidenceCount += recovered.emitted;
  substantiveEvidencePendingCount += recovered.errors.length;
  for (const error of recovered.errors) {
    process.stderr.write(
      `[agent-team-launcher] --dismiss-completed: substantive evidence remains pending for ${error}; ` +
        `retry --dismiss-completed while the run is open\n`,
    );
  }

  // A rejected acceptance still authorizes teardown, but writes a rejection
  // terminal event — never a silent kill (D5). Accepted → `terminated`.
  const sealOne = (specialist: string, ra: RunAcceptance, mechanism: string, paneLabel: string): void => {
    const rejected = ra.acceptance.downstream_release_at === null;
    const terminalState = rejected ? "rejected" : "terminated";
    const terminalReason = rejected ? "handoff rejected by acceptance authority" : null;
    try {
      const terminal = sealTerminalAttemptWithSubstantiveEvidence({
        cwd,
        runId,
        ids: ra.ids,
        terminalState,
        reason: terminalReason,
        accepted: !rejected,
        now,
      });
      terminatedCount++;
      process.stdout.write(
        `[TERMINATED] specialist="${specialist}" logical_task="${ra.ids.logical_task_id}" ` +
          `instance="${ra.ids.instance_id}" pane="${paneLabel}" state=${terminalState} mechanism="${mechanism}"\n`
      );
      substantiveEvidenceCount += terminal.emitted;
    } catch (err) {
      process.stderr.write(
        `[agent-team-launcher] --dismiss-completed: could not seal terminal record for ` +
          `${ra.ids.logical_task_id}/${ra.ids.instance_id}: ${err instanceof Error ? err.message : String(err)}\n`
      );
    }
  };

  if (sessionManifest.backend === "cmux") {
    // cmux owns one surface per concrete task lane, so terminate by the
    // immutable logical task id rather than collapsing multiple tasks onto a
    // role-level handle. This is the lifecycle counterpart to W4's per-lane
    // launch contract.
    for (const [specialist, accs] of authBySpecialist) {
      for (const ra of accs.filter((candidate) => !isAttemptTerminal(candidate.ids))) {
        const pane = panes.find(
          (candidate) =>
            candidate.task_id === ra.ids.logical_task_id ||
            candidate.dispatch_key === ra.ids.logical_task_id,
        );
        const surfaceId = pane?.pane_id;
        if (!surfaceId || surfaceId.startsWith("(")) {
          sealOne(specialist, ra, "none (no live cmux surface)", "(none)");
          continue;
        }
        const outcome = terminateCmuxSurface(surfaceId);
        if (outcome.ok && outcome.confirmed) {
          sealOne(specialist, ra, outcome.mechanism, surfaceId);
          if (pane?.dispatch_key && sessionManifest.session_name) {
            spawnSync("cmux", [
              "clear-status",
              cmuxLaneStatusKey(runId, pane.dispatch_key),
              "--workspace",
              sessionManifest.session_name,
            ]);
          }
        } else if (outcome.degraded) {
          deferredCount++;
          process.stdout.write(
            `[DEGRADED] specialist="${specialist}" surface="${surfaceId}" ` +
              `reason="${outcome.error ?? "cmux unavailable"}" — termination deferred\n`,
          );
        } else {
          try { markAttemptOrphaned(cwd, ra.ids, launchBindingEnvelope(cwd, runId)); } catch (error) { reportOrphanParkFailure("--dismiss-completed", ra.ids, error); }
          orphanedCount++;
          process.stdout.write(
            `[ORPHAN] specialist="${specialist}" logical_task="${ra.ids.logical_task_id}" ` +
              `instance="${ra.ids.instance_id}" surface="${surfaceId}" ` +
              `reason="${outcome.error ?? "surface survived close"}"\n`,
          );
        }
      }
    }
  } else if (sessionManifest.backend !== "in-process") {
    // L1-F1/F2 (tmux): a pane is killed only through the carriers of the attempts
    // it holds, once every shared member is terminal or authorized now. A missing
    // or disagreeing carrier parks the attempt; it is never sealed on absence.
    const pendingAll = authorized.filter((ra) => !isAttemptTerminal(ra.ids));
    const byPane = new Map<string, { carrier: PaneIdentityCarrierV1; accs: RunAcceptance[] }>();
    for (const ra of pendingAll) {
      const specialist = readAssignmentForInstance(cwd, ra.ids)?.worker_role ?? "unknown";
      const read = readPaneIdentityCarrier(cwd, ra.ids);
      const peers = read.ok ? runCarriersAgreeOnPane(cwd, runId, read.carrier) : null;
      if (!read.ok || !peers?.ok) {
        const why = !read.ok ? read.reason : (peers as { ok: false; reason: string }).reason;
        try { markAttemptOrphaned(cwd, ra.ids, launchBindingEnvelope(cwd, runId)); } catch (error) { reportOrphanParkFailure("--dismiss-completed", ra.ids, error); }
        orphanedCount++;
        process.stdout.write(
          `[ORPHAN] specialist="${specialist}" logical_task="${ra.ids.logical_task_id}" instance="${ra.ids.instance_id}" ` +
            `reason="${why}" — no verified pane identity; parked, not sealed\n`,
        );
        continue;
      }
      const k = `${read.carrier.launch_id} ${read.carrier.pane.pane_id}`;
      const group = byPane.get(k) ?? { carrier: read.carrier, accs: [] };
      group.accs.push(ra);
      byPane.set(k, group);
    }
    const authKeysAll = new Set(authorized.map((a) => keyOf(a.ids)));
    for (const { carrier, accs } of byPane.values()) {
      const specialist = carrier.shared_members[0]?.specialist ?? "unknown";
      const members = carrier.shared_members.map((m) => ({ run_id: runId, logical_task_id: m.logical_task_id, attempt: m.attempt, instance_id: m.instance_id }));
      // Re-check the pane's claimants as a whole: a peer parked above for a
      // conflicting carrier still names this pane, so the pane is not killed.
      const agree = runCarriersAgreeOnPane(cwd, runId, carrier);
      if (!agree.ok) {
        deferredCount += accs.length;
        process.stdout.write(
          `[DEFER] specialist="${specialist}" pane="${carrier.pane.pane_id}" reason="${agree.reason}" — pane kept ALIVE\n`,
        );
        continue;
      }
      const allMembersDone = members.every((ids) => authKeysAll.has(keyOf(ids)) || isAttemptTerminal(ids));
      if (!allMembersDone) {
        deferredCount += accs.length;
        process.stdout.write(
          `[DEFER] specialist="${specialist}" pane="${carrier.pane.pane_id}" — ${accs.length}/${members.length} ` +
            `shared member(s) authorized; pane kept ALIVE until ALL are terminal (G4 M2)\n`,
        );
        continue;
      }
      const outcome = terminateBoundPane(carrier.pane.pane_id, boundIdentityOf(carrier));
      if (outcome.ok && outcome.confirmed && outcome.identity_check === "verified") {
        for (const ra of accs) sealOne(specialist, ra, `${outcome.mechanism} (identity verified)`, carrier.pane.pane_id);
      } else if (outcome.degraded) {
        process.stdout.write(
          `[DEGRADED] specialist="${specialist}" pane="${carrier.pane.pane_id}" reason="${outcome.error ?? "tmux unavailable"}" ` +
            `— host-unavailable, termination deferred (recorded degradation)\n`,
        );
      } else {
        for (const ra of accs) {
          try { markAttemptOrphaned(cwd, ra.ids, launchBindingEnvelope(cwd, runId)); } catch (error) { reportOrphanParkFailure("--dismiss-completed", ra.ids, error); }
          orphanedCount++;
          process.stdout.write(
            `[ORPHAN] specialist="${specialist}" logical_task="${ra.ids.logical_task_id}" instance="${ra.ids.instance_id}" ` +
              `pane="${carrier.pane.pane_id}" reason="${outcome.identity_check}: ${outcome.error ?? "not confirmed"}" — parked for reaper retry\n`,
          );
        }
      }
    }
  } else for (const [specialist, accs] of authBySpecialist) {
    const owned = ownedBySpecialist.get(specialist) ?? accs.map((a) => a.ids);
    const authKeys = new Set(accs.map((a) => keyOf(a.ids)));
    // A cell counts as terminal when it is authorized THIS pass OR was already
    // sealed on a prior pass — so a partly-processed specialist still converges.
    const allOwnedTerminal = owned.every(
      (ids) => authKeys.has(keyOf(ids)) || isAttemptTerminal(ids)
    );
    // Only acceptances whose attempt is NOT already sealed need action this pass.
    const pendingAccs = accs.filter((ra) => !isAttemptTerminal(ra.ids));
    if (pendingAccs.length === 0) continue; // idempotent no-op on re-run
    const paneId = paneBySpecialist.get(specialist);
    // A placeholder pane_id ("(dry-run…)") is not a real pane.
    const hasRealPane = !!paneId && !paneId.startsWith("(");

    // No live pane bound (already gone / not tmux): the pane holds no live work,
    // so sealing the authorized attempts is safe regardless of siblings.
    if (!hasRealPane) {
      for (const ra of pendingAccs) sealOne(specialist, ra, "none (no live pane)", "(none)");
      continue;
    }

    // Live shared pane, but the specialist still has un-accepted task-cells →
    // DEFER: keep the pane ALIVE so its other tasks are not killed mid-flight.
    if (!allOwnedTerminal) {
      deferredCount += pendingAccs.length;
      process.stdout.write(
        `[DEFER] specialist="${specialist}" pane="${paneId}" — ${pendingAccs.length}/${owned.length} ` +
          `owned task-cell(s) accepted; pane kept ALIVE until ALL are terminal (G4 M2)\n`
      );
      continue;
    }

    // All of this specialist's task-cells are terminal → kill the shared pane ONCE.
    const outcome = terminatePane(paneId as string);
    if (outcome.ok && outcome.confirmed) {
      for (const ra of pendingAccs) sealOne(specialist, ra, outcome.mechanism, paneId as string);
    } else if (outcome.degraded) {
      process.stdout.write(
        `[DEGRADED] specialist="${specialist}" pane="${paneId}" reason="${outcome.error ?? "tmux unavailable"}" ` +
          `— host-unavailable, termination deferred (recorded degradation)\n`
      );
    } else {
      // Kill did not confirm — park EVERY pending attempt orphaned; --reap retries.
      for (const ra of pendingAccs) {
        try { markAttemptOrphaned(cwd, ra.ids, launchBindingEnvelope(cwd, runId)); } catch (error) { reportOrphanParkFailure("--dismiss-completed", ra.ids, error); }
        orphanedCount++;
        process.stdout.write(
          `[ORPHAN] specialist="${specialist}" logical_task="${ra.ids.logical_task_id}" ` +
            `instance="${ra.ids.instance_id}" pane="${paneId}" reason="${outcome.error ?? "pane survived kill"}" ` +
            `— parked terminating for reaper retry (adversarial test 6)\n`
        );
      }
    }
  }

  if (terminatedCount === 0 && orphanedCount === 0 && deferredCount === 0 && substantiveEvidenceCount === 0 && substantiveEvidencePendingCount === 0) {
    process.stdout.write(
      `[agent-team-launcher] --dismiss-completed: no acceptance-authorized lanes to ` +
        `terminate for run "${runId}" (a receipt on disk does NOT authorize dismissal — ` +
        `D5). ${authorized.length === 0 ? "No guild.handoff_acceptance.v1 records found." : ""}\n`
    );
  } else {
    process.stdout.write(
      `[agent-team-launcher] --dismiss-completed: run "${runId}" — terminated ` +
        `${terminatedCount} lane(s), ${orphanedCount} orphaned (reaper will retry), ` +
        `${deferredCount} deferred (shared pane kept alive until all its task-cells are terminal — G4 M2), ` +
        `${substantiveEvidenceCount} substantive evidence record(s), ${substantiveEvidencePendingCount} pending retry.\n`
    );
  }

  if (
    sessionManifest.backend === "cmux" &&
    terminatedCount > 0 &&
    orphanedCount === 0 &&
    deferredCount === 0 &&
    sessionManifest.session_name
  ) {
    spawnSync("cmux", ["clear-progress", "--workspace", sessionManifest.session_name]);
  }

  // Fall-through: reap any panes that are already dead (registry hygiene).
  reapDeadMembers(sjPath);

  process.exit(0);
}
