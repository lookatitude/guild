#!/usr/bin/env -S npx tsx
/**
 * hooks/run-trace.ts — CLI entry for the run-trace lib (Lane B3).
 *
 * The hook entrypoints (run-trace-start.ts / run-trace-close.ts) consume the lib
 * directly. This CLI is the seam for the COMMAND / SKILL legs that run outside a
 * native hook event:
 *
 *   start — uniform run-record path (A2 rollout seam):
 *       npx tsx hooks/run-trace.ts start --command=/guild:learn [--cwd <root>]
 *             [--run-class=full|lightweight] [--initiative=<id>]
 *     Default run-class is "full". Behavior splits by run-class:
 *       --run-class=full (default): starts the run ONLY and leaves run.yaml
 *         OPEN. The Stop hook (run-trace-close) closes it at session end, once
 *         work has actually happened. Writes NO provenance.json inline — closing
 *         inline would make the Stop hook skip the already-closed run and record
 *         empty touched/artifact data (P1).
 *       --run-class=lightweight: a point-in-time snapshot (status/stats/wiki
 *         query) that legitimately starts AND closes at once. Writes run.yaml +
 *         provenance.json under .guild/runs/ ONLY — never wiki/decisions/indexes
 *         — AND appends the matching run_closed line to logs/v1.4-events.jsonl.
 *     --session <token> (a phase command in a session): the full run names the
 *     session's session run in its continues field, the session moves to it,
 *     and the session run is closed; an unknown or closed token is refused.
 *     --initiative=<id> records the scalar initiative attachment (NN#5: recorded
 *     only, never creates a .guild/initiatives/ dir).
 *     The OQ6 record_status_runs gate is NOT applied here — A2 applies it
 *     before invoking this for /guild:status.
 *     Prints the run-id on stdout.
 *
 *     U3/U6 wiring (plugin-audit-remediation G3c): `start` ALWAYS runs the
 *     run-start preflight (lib/run-trace.ts resolvePreflightSnapshot →
 *     src/domains/lifecycle/runs/record/runstart-preflight.ts runStartPreflight) before starting the
 *     run, and threads the resulting ResolvedSettingsSnapshot into
 *     startRunOnly/startAndCloseRun so B2's startRun writes
 *     .guild/runs/<id>/resolved-settings.json + run.yaml's settings_ref block.
 *     This is deterministic-code, not command prose: no command/skill needs to
 *     call runStartPreflight itself anymore — this CLI is the sole caller.
 *     Best-effort: a preflight failure degrades to no snapshot (logged WARN to
 *     stderr) rather than blocking run start. Non-interactive: needsTmuxPrompt
 *     is never acted on here (no operator to ask) — the resolved default is
 *     recorded in the snapshot as-is; a one-line NOTE goes to stderr instead.
 *

 *   status — convenience alias for `start --run-class=lightweight
 *             --command=/guild:status` WITH the OQ6 gate applied:
 *       npx tsx hooks/run-trace.ts status [--cwd <root>]
 *     Prints the run-id, or nothing when record_status_runs:false.
 *
 *   close — close a run without a Stop-hook payload (#277):
 *       npx tsx hooks/run-trace.ts close --run-id <id> [--binding-ref <nonce>] [--cwd <root>]
 *     Runs lib/run-close.ts closeGuildRun, the same path as the Stop hook.
 *     Prints the run-id on a close; exit 0. An already-closed run is a no-op
 *     (message on stderr, exit 0). An unknown run, active workers, or a
 *     missing/wrong binding nonce fail with a message and exit 1.
 *
 *   skipped — SC-G skipped-files sink (Lane A1):
 *       npx tsx hooks/run-trace.ts skipped --run-id <id> [--cwd <root>] < entries.json
 *     stdin is a JSON array of {path, reason, rule, can_manually_include,
 *     summary_produced} entries. Prints the written file path on stdout.
 *
 * Flag parsing: --foo=bar and --foo bar are both supported for all flags.
 *
 * Exit: 0 on success / no-op; 1 on a usage error or a refused close.
 *
 * Runner: bundled to dist/run-trace.js via esbuild (hooks/package.json).
 */

import { defineHook } from "../src/runtime/hooks/hook-io.js";
import { resolveGuildRoot } from "../src/domains/state/index.js";
import { ensureStorageLayout } from "../src/domains/state/index.js";
import { upgradeLayoutAtRunStart } from "../src/runtime/hooks/ensure-layout.js";
import { ensureRunsGitignored } from "../src/domains/state/index.js";
import {
  defaultResolveHost,
  recordStatusLightweight,
  recordPhase,
  resolveRunStartPreflight,
  startAndCloseRun,
  startPhaseRunForSession,
  startRunOnly,
  writeSkippedFiles,
  type SkippedFileEntry,
} from "../src/runtime/hooks/run-trace.js";
import { closeGuildRun } from "../src/runtime/hooks/run-close.js";
import { FAILED_START_DIR, completionBlockedGates, countFailedStarts, runStateOf, workflowStatusLines } from "../src/domains/lifecycle";
import { listRunDirs } from "../src/domains/state";
import { validateRunId } from "../src/domains/lifecycle";

/**
 * Parse --name=value OR --name value. Returns undefined when absent.
 * Handles both forms so callers can use either style.
 */
function flag(argv: string[], name: string): string | undefined {
  // --name=value form
  const prefix = `--${name}=`;
  const eqMatch = argv.find((a) => a.startsWith(prefix));
  if (eqMatch) return eqMatch.slice(prefix.length);
  // --name value form
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && argv[i + 1] && !argv[i + 1].startsWith("--")
    ? argv[i + 1]
    : undefined;
}

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    process.stdin.on("data", (c: Buffer) => chunks.push(c));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    process.stdin.on("error", () => resolve(""));
  });
}

const USAGE =
  "usage: run-trace.ts <start|status|phase|close|skipped> [--cwd <root>] [--run-id <id>]\n" +
  "  start   --command=/guild:plan [--phase=<p>] [--run-class=full|lightweight] [--session <token>] [--cwd <root>]\n" +
  "  status  [--cwd <root>]   (alias: start --run-class=lightweight + OQ6 gate)\n" +
  "  phase   --phase=<init|ideate|plan|build|qa|ops> [--run-id <id>] [--binding-ref <nonce>] [--cwd <root>]\n" +
  "  close   --run-id <id>    [--binding-ref <nonce>] [--cwd <root>]\n" +
  "  skipped --run-id <id>    [--binding-ref <nonce>] [--cwd <root>] < entries.json\n" +
  "  (rework F1: a writer addressing a run explicitly must present the run's\n" +
  "   binding nonce — --binding-ref or the GUILD_RUN_BINDING_REF env envelope;\n" +
  "   without it the write is refused: binding_rejected.)\n";

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const sub = argv[0];
  const cwd = flag(argv, "cwd") ?? process.env["GUILD_CWD"] ?? process.cwd();
  const root = resolveGuildRoot(cwd);
  // KTD23: a future layout is not ours to write, so refuse before any record lands.
  try {
    ensureStorageLayout(root, { detectOnly: true });
  } catch (e) {
    process.stderr.write(`[run-trace] ${(e as Error).message}\n`);
    process.exitCode = 1;
    return;
  }
  // #276: run start upgrades THIS root, not only the folder SessionStart ran in,
  // and says so when it does not. A lightweight start (the status alias) stays
  // write-free.
  if (sub === "start" && flag(argv, "run-class") !== "lightweight") {
    const note = upgradeLayoutAtRunStart(root);
    if (note !== null) process.stderr.write(`[run-trace] ${note}\n`);
  }

  // ── start — uniform record path (A2 rollout seam) ──────────────────────────
  if (sub === "start") {
    const command = flag(argv, "command") ?? "/guild:learn";
    const runClassRaw = flag(argv, "run-class");
    const runClass: "full" | "lightweight" =
      runClassRaw === "lightweight" ? "lightweight" : "full";
    // --initiative=<id> threads into startRun as the scalar attachment (NN#5:
    // recorded only, never creates a .guild/initiatives/ dir). Without this the
    // run always records initiative:null and an --initiative-attached command is
    // stored as a one-off (retention one-off-90d), detached from its initiative.
    const initiative = flag(argv, "initiative") ?? null;
    // T0: phase commands seed their phase when they START a full run.
    const phase = flag(argv, "phase") ?? null;

    // U3/U6 (audit fix): compute the resolved-settings snapshot deterministically
    // here — the CLI is the actual production caller of runStartPreflight now.
    // Best-effort: resolveRunStartPreflight never throws; a preflight failure
    // degrades to `undefined` (this run starts snapshot-less) rather than
    // blocking run start. Uses `cwd` (not `root`) — same operand
    // runStartPreflight documents everywhere else (the settings inheritance
    // chain resolves from the invocation cwd; `root` is only the .guild/ write base).
    const preflight = resolveRunStartPreflight(cwd);
    const snapshot = preflight?.snapshot;
    const session_identity = preflight?.session_identity;

    // Split by run-class:
    //   full (default) — start ONLY, leave run.yaml OPEN. The Stop hook
    //     (run-trace-close) closes it at session end once work has happened.
    //     Closing inline here would skip the Stop-hook close and record empty
    //     touched/artifact data (P1).
    //   lightweight — a point-in-time snapshot run (status/stats/wiki-query)
    //     that legitimately starts AND closes at once.
    // A phase command in a session passes the session's token: the full run
    // continues the session's run and the session moves to it.
    const sessionToken = flag(argv, "session");
    if (sessionToken !== undefined && runClass === "full") {
      const r = startPhaseRunForSession(root, defaultResolveHost, sessionToken, { command, cwd, run_class: "full", initiative, phase, snapshot, session_identity });
      if (r.status === "refused") {
        process.stderr.write(`[run-trace] start refused (${r.reason}): ${r.detail}\n`);
        process.exit(1);
      }
      if (r.continues !== null) process.stderr.write(`[run-trace] ${r.run_id} continues session run ${r.continues} (${r.session_run})\n`);
      if (command === "/guild:init") ensureRunsGitignored(root);
      process.stdout.write(r.run_id + "\n");
      process.exit(0);
    }
    const runId =
      runClass === "lightweight"
        ? startAndCloseRun(root, defaultResolveHost, {
            command,
            cwd,
            run_class: "lightweight",
            initiative,
            snapshot,
            session_identity,
          })
        : startRunOnly(root, defaultResolveHost, {
            command,
            cwd,
            run_class: "full",
            initiative,
            phase, // T0: seed run.yaml phase: + first phases_log entry (canonical-validated downstream)
            snapshot,
            session_identity,
          });
    // #219: init scaffolds the run-local ignore rule so a re-init stays clean.
    if (command === "/guild:init") ensureRunsGitignored(root);
    if (runId) process.stdout.write(runId + "\n");
    process.exit(0);
  }

  // ── phase — T0 join-an-open-run phase writer ────────────────────────────────
  // A phase command that JOINS an already-open full run records its phase here
  // (vs. seeding it via `start --phase`). Best-effort: prints nothing, exit 0.
  if (sub === "phase") {
    const phase = flag(argv, "phase");
    if (!phase) {
      process.stderr.write(
        "[run-trace] usage: phase --phase=<init|ideate|plan|build|qa|ops> [--run-id <id>] [--cwd <root>]\n",
      );
      process.exit(1);
    }
    const runId = flag(argv, "run-id");
    const bindingRef = flag(argv, "binding-ref");
    recordPhase(root, phase, {
      ...(runId ? { runId } : {}),
      ...(bindingRef ? { binding_ref: bindingRef } : {}),
    });
    process.exit(0);
  }

  /** States the status command lists: an open run gone idle, and every parked run's derived state. */
  const STATUS_LISTED_STATES: ReadonlySet<string> = new Set(["stale", "parked", "abandoned", "continued", "reconciled"]);
  // ── status — convenience alias with OQ6 gate ────────────────────────────────
  if (sub === "status") {
    const runId = recordStatusLightweight(root, defaultResolveHost, { cwd });
    if (runId) process.stdout.write(runId + "\n");
    // A failed session start is quarantined under runs/_failed-start/, never listed as a run.
    const failed = countFailedStarts(root);
    if (failed > 0) process.stdout.write(`failed session starts: ${failed} (runs/${FAILED_START_DIR}/)\n`);
    // Runs whose state is derived rather than written: the one effective-state
    // function, the same state the trace server and run analysis report.
    for (const run of listRunDirs(root)) {
      const view = runStateOf(root, run.run_id);
      if (view !== null && STATUS_LISTED_STATES.has(view.state)) process.stdout.write(`run ${run.run_id}: ${view.state} (${view.outcome ?? "open"})\n`);
    }
    // A run that reached the end with a gate that no longer holds stays open.
    for (const run of listRunDirs(root)) {
      if (run.location !== "live") continue;
      const blocked = completionBlockedGates(run.dir);
      if (blocked !== null) process.stdout.write(`completion blocked: ${run.run_id} (${blocked.join(", ")})\n`);
    }
    // Workflow components: shadowing, open positions, assurance not applicable.
    for (const line of workflowStatusLines(root)) process.stdout.write(line + "\n");
    process.exit(0);
  }

  // ── close — #277: the Stop-hook close path without a hook payload ──────────
  if (sub === "close") {
    const runId = flag(argv, "run-id") ?? process.env["GUILD_RUN_ID"];
    if (!runId) {
      process.stderr.write("[run-trace] usage: close --run-id <id> [--status closed|failed|resumable] [--binding-ref <nonce>] [--cwd <root>]\n");
      process.exit(1);
    }
    if (!validateRunId(runId)) {
      process.stderr.write(`[run-trace] close: invalid run id ${JSON.stringify(runId)}.\n`);
      process.exit(1);
    }
    const bindingRef = flag(argv, "binding-ref");
    const status = flag(argv, "status") ?? "closed";
    if (status !== "closed" && status !== "failed" && status !== "resumable") {
      process.stderr.write(`[run-trace] close: --status must be closed, failed or resumable, not ${JSON.stringify(status)}.\n`);
      process.exit(1);
    }
    const outcome = closeGuildRun(root, runId, {
      tag: "run-trace",
      status,
      ...(bindingRef ? { bindingRef } : {}),
    });
    if (outcome === "closed" || outcome === "reclosed" || outcome === "repaired") {
      process.stdout.write(runId + "\n");
      process.exit(0);
    }
    if (outcome === "already_closed") {
      process.stderr.write(`[run-trace] close: run ${runId} is already closed; nothing to do.\n`);
      process.exit(0);
    }
    if (outcome === "not_started") {
      process.stderr.write(`[run-trace] close: no run "${runId}" under ${root} (no run.yaml); nothing closed.\n`);
    } else if (outcome === "failed") {
      process.stderr.write(`[run-trace] close: closing ${runId} failed; see the warning above.\n`);
    } else if (outcome === "managed") {
      process.stderr.write(`[run-trace] close: ${runId} is a managed launch whose host is running; its host exit closes it.\n`);
    }
    // deferred / binding_rejected: closeGuildRun already said why.
    process.exit(1);
  }

  // ── skipped — SC-G sink ─────────────────────────────────────────────────────
  if (sub === "skipped") {
    const runId = flag(argv, "run-id") ?? process.env["GUILD_RUN_ID"];
    if (!runId) {
      process.stderr.write("[run-trace] usage: skipped --run-id <id> [--cwd <root>] < entries.json\n");
      process.exit(1);
    }
    const raw = await readStdin();
    let entries: SkippedFileEntry[] = [];
    try {
      const parsed = JSON.parse(raw.trim() || "[]");
      if (Array.isArray(parsed)) entries = parsed as SkippedFileEntry[];
    } catch {
      process.stderr.write("[run-trace] skipped: invalid JSON on stdin; writing empty set.\n");
    }
    const bindingRef = flag(argv, "binding-ref");
    const out = writeSkippedFiles(root, runId, entries, {
      ...(bindingRef ? { binding_ref: bindingRef } : {}),
    });
    if (out === null) {
      // T3b (§5): the write was refused — binding_rejected already went to
      // stderr; surface the fail-closed result non-zero to the caller.
      process.exit(1);
    }
    process.stdout.write(out + "\n");
    process.exit(0);
  }

  process.stderr.write("[run-trace] " + USAGE);
  process.exit(1);
}

// A command-line tool that lives beside the hooks, not a hook: it is in the hook
// bundle only so its code ships once. It has no row in hooks/handlers.json.
export const hook = defineHook({
  name: "run-trace",
  main,
  fatal: (err: unknown) => {
    process.stderr.write(
      `[run-trace] FATAL: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    process.exit(1);
  },
});
