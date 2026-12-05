/**
 * hooks/lib/run-trace.ts
 *
 * Lane B3 (hook-engineer) — the hook leg of the run-lifecycle SPINE.
 *
 * This module is the SINK + EMIT layer that wires B2's run-lifecycle library
 * (scripts/lib/run-lifecycle.ts) into Guild's hook layer. It owns three things
 * the B1 contract (run-lifecycle-contract.md §7) assigns to B3:
 *
 *   1. run_started / run_closed guild.trace_event.v1 lines (SC-B).
 *      Emitted into <runDir>/logs/v1.4-events.jsonl — the EXACT file the
 *      provenance pointer references (terminal_trace_event.log_ref =
 *      ".guild/runs/<run-id>/logs/v1.4-events.jsonl"). These two lifecycle
 *      events are NOT members of the v1.4 closed event-type union (the 12
 *      phase/tool/loop/gate events in lib/v1.4/log-jsonl.ts) — they are the
 *      FROZEN guild.trace_event.v1 lifecycle markers. We therefore append them
 *      with a dedicated raw-append path to the same JSONL file rather than
 *      through appendEvent(), whose validator would reject a non-union event.
 *
 *   2. The OQ6 lightweight /guild:status path (SC-B). recordStatusLightweight()
 *      always-records a run_class:"lightweight" run (run.yaml + provenance.json
 *      under .guild/runs/ ONLY), gated behind readRecordStatusRuns(root). When
 *      settings.json record_status_runs:false, the call is a no-op (returns null)
 *      and reverts /guild:status to pure-read.
 *
 *   3. The SC-G skipped-files sink. writeSkippedFiles() persists the
 *      {path, reason, rule, can_manually_include, summary_produced} entries to
 *      <runDir>/learn/skipped-files.json. The learn skill (Lane A1) POPULATES the
 *      decisions; B3 provides only the sink + the provenance.coverage pointer.
 *
 * Ordering (B1 §7 + B2 handoff note): closeRun() mints the terminal
 * trace-event POINTER (event_id + at) into provenance.json. closeRun does NOT
 * return that event_id, so emitRunClosed() calls closeRun first, then reads the
 * minted pointer back off provenance.json and appends the run_closed line
 * carrying the SAME event_id. The provenance pointer and the JSONL line are thus
 * guaranteed to reference each other by a single id — there is no second random
 * id. (The line is appended immediately after the write, before this call
 * returns, so any reader that sees provenance also sees the line.)
 *
 * Host-neutrality: emitRunClosed / recordStatusLightweight take a resolveHost
 * binding and construct B2's env via createRealEnv(root, resolveHost) — NOT a
 * bare-literal env (B2 risk note: bare-literal envs fall back to process.cwd()
 * for the close-root resolution). The default binding (defaultResolveHost) reads
 * the canonical GUILD_HOST resolution — never hard-codes claude.
 *
 * Runner: bundled to dist/ via esbuild (see hooks/package.json build). The hook
 * entry scripts (run-trace-start.ts on UserPromptSubmit, run-trace-close.ts on
 * Stop) import this module.
 *
 * Always non-throwing at the I/O boundary — a trace failure must NEVER block a
 * session (same discipline as capture-telemetry.ts).
 */

import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";

import {
  createRunLifecycle,
  createRealEnv,
  CAPABILITY_RUN_START_SNAPSHOT_SCHEMA,
  readRecordStatusRuns,
  appendPhase,
  isCanonicalPhase,
  type RunLifecycleEnv,
  type StartRunOpts,
  type CapabilityBaselineCaptureEvidence,
  type TargetKind,
} from "../../scripts/lib/run-lifecycle.js";
// U3/U6 wiring (audit fix, plugin-audit-remediation G3c): the run-start
// preflight pipeline (settings resolve + validate + tmux probe + provider
// detect) previously had ZERO production callers — resolved-settings.json
// never landed on disk in a real run. resolveRunStartPreflight() below is the
// deterministic caller; the CLI (hooks/run-trace.ts `start`) invokes it and
// threads both the snapshot and adapter identity into startRunOnly/startAndCloseRun.
import {
  runStartPreflight,
  type PreflightProbe,
  type ResolvedSettingsSnapshot,
} from "../../scripts/lib/runstart-preflight.js";
// T3b: every writer in this module authorizes through the shared hook-binding
// guard and fails CLOSED on absent/not-minted/malformed/closed/mismatched
// bindings. Rework F1: the nonce is CALLER-PRESENTED only (explicit
// binding_ref opt or the GUILD_RUN_BINDING_REF env envelope naming the exact
// run) — the guard never reads binding.json to recover it.
import {
  authorizeHookWrite,
  formatBindingRejected,
} from "./hook-binding.js";
// Rework F1 mint-origin seam (see mintOriginBindingRef below) — NOT an
// authorization-recovery import: authorizeHookWrite never touches it.
import { loadRunBinding } from "../../scripts/lib/run-binding.js";
import {
  ActiveWorkError,
  BindingRejectedError,
  createContinuationMarker,
  isMarkedRun,
  isSessionRunDir,
  replaceSessionRun,
  resolveSessionToken,
  resolveTokenAuthority,
  withRunWrite,
  type CloseGateReconciler,
  type RunWriteFaults,
} from "../../src/domains/lifecycle";
import type { HostKind } from "../../src/domains/config";
import { baselineBinding, snapshotTreeHashes } from "../../scripts/lib/capability/profile-emit.js";
import {
  appendReceipt,
  compareCheckpointToJournal,
  makeReceiptInput,
  readCheckpointState,
  scanReceiptJournal,
} from "../../src/domains/telemetry/index.js";
import { reconcileReceiptJournal } from "../../src/domains/telemetry/index.js";

import { writeCheckpoint } from "../emit-learning-checkpoint.js";
import { PHASE_TOKEN_TO_CHECKPOINT } from "./learning-backstop.js";
// Deterministic classification at phase close: build the ArtifactSet from the run's
// already-written artifacts and run the pure 12-target classifier, so the checkpoint
// carries a REAL verdict (not all-none) WITHOUT depending on the model running a CLI.
import { classifyPhase, type ArtifactSet, type HandoffV2Block } from "../../scripts/lib/learning-signatures.js";
import { extractHandoffEnvelope } from "./handoff-v2.js";
import { durableGuildDir } from "../../src/domains/state";

function captureCapabilityBaseline(root: string, runId: string) {
  const hashes = snapshotTreeHashes(root);
  const boundRoot = baselineBinding(root);
  if (!hashes || !boundRoot) return null;
  return Object.freeze({ ...hashes, bound_root: boundRoot, bound_run_id: runId });
}

function recordCapabilityBaselineCapture(root: string, evidence: CapabilityBaselineCaptureEvidence): boolean {
  const operationId = `capability-start-snapshot:${evidence.run_id}`;
  const outputHash = `sha256:${evidence.snapshot_sha256}`;
  const paths = {
    journal: path.join(durableGuildDir(root), "runs", evidence.run_id, "receipts", "journal.jsonl"),
    checkpoint: path.join(durableGuildDir(root), "runs", evidence.run_id, "receipts", "checkpoint.json"),
  };
  const input = makeReceiptInput({
    run_id: evidence.run_id,
    operation_id: operationId,
    correlation_id: operationId,
    event_id: `${operationId}:${evidence.snapshot_sha256.slice(0, 12)}`,
    causation_id: null,
    scenario_id: "PCL-09",
    event_name: "receipt.append",
    outcome_type: "guild.capability_outcome.v1",
    disposition: "succeeded",
    observation_state: "checked_clean",
    input_hash: evidence.start_identity_hash,
    output_hash: outputHash,
    terminal: false,
    recorded_at: evidence.run_started_at,
    observed_at: evidence.run_started_at,
    versions: {
      host_id: "guild-lifecycle",
      host_version: "unknown",
      runtime_version: CAPABILITY_RUN_START_SNAPSHOT_SCHEMA,
      source_version: evidence.start_identity_hash,
      contract_version: "guild.observability.v1",
    },
    affected_event_range: null,
  });
  const matches = (record: ReturnType<typeof scanReceiptJournal>["records"][number]): boolean =>
    record.sequence === 1 &&
    record.run_id === evidence.run_id &&
    record.operation_id === operationId &&
    record.correlation_id === operationId &&
    record.event_id === input.event_id &&
    record.scenario_id === "PCL-09" &&
    record.event_name === "receipt.append" &&
    record.disposition === "succeeded" &&
    record.observation_state === "checked_clean" &&
    record.input_hash === evidence.start_identity_hash &&
    record.output_hash === outputHash &&
    record.terminal === false &&
    record.recorded_at === evidence.run_started_at &&
    record.observed_at === evidence.run_started_at;

  const appended = appendReceipt(paths, input);
  if (appended.durable && appended.sequence === 1 && appended.record && matches(appended.record)) return true;

  // appendReceipt can lose only the checkpoint half after the journal line has
  // already reached durable storage. Recover that exact, sole sequence-1 start
  // receipt before startRun decides whether it may expose the run id. A lock or
  // validation refusal that wrote no matching line still fails closed.
  let scan = scanReceiptJournal(paths.journal);
  if (scan.integrity !== "intact" || scan.blocks_clean_close || scan.records.length !== 1 || !matches(scan.records[0])) return false;
  const repaired = reconcileReceiptJournal({
    journalPath: paths.journal,
    checkpointPath: paths.checkpoint,
    run_id: evidence.run_id,
    producerCheckpoint: { last_sequence: 1, record_count: 1 },
    reconciled_at: evidence.run_started_at,
    repair_checkpoint: true,
  });
  if (!repaired.checkpoint_repair.verified || repaired.blocks_clean_close) return false;
  scan = scanReceiptJournal(paths.journal);
  return scan.integrity === "intact" &&
    scan.records.length === 1 &&
    matches(scan.records[0]) &&
    compareCheckpointToJournal(readCheckpointState(paths.checkpoint), scan, evidence.run_id).length === 0;
}

// ── Types ────────────────────────────────────────────────────────────────────

/** The host-adapter binding B2's createRealEnv consumes. Host-neutral. */
export type ResolveHost = RunLifecycleEnv["resolveHost"];

/**
 * The hook-leg host binding: HostKind OR the honest terminal `"unknown"`
 * (session_context §3 — unset/auto/unrecognized input NEVER defaults to
 * claude). The core RunLifecycleEnv["resolveHost"] type predates §3's unknown
 * member; run-lifecycle only serializes `resolved` into run.yaml's host block,
 * so the widened value is runtime-safe. The single `as ResolveHost` cast at
 * each createRealEnv boundary below is the documented seam until the core
 * union gains "unknown" (owned by the lifecycle module, not the hook leg).
 */
export type HookResolveHost = (requested: string) => {
  requested: string;
  resolved: HostKind | "unknown";
  capabilities_ref?: string;
};

/** A single SC-G skipped-file decision (the learn skill produces these). */
export interface SkippedFileEntry {
  /** Repo-relative (or absolute) path that was skipped. */
  path: string;
  /** Human-readable reason the file was skipped. */
  reason: string;
  /** The rule that caused the skip (e.g. ".gitignore", "binary", "size-cap"). */
  rule: string;
  /** Whether the operator could force-include it on a re-run. */
  can_manually_include: boolean;
  /** Whether a cheap summary was still produced for it. */
  summary_produced: boolean;
}

/** A FROZEN guild.trace_event.v1 lifecycle marker line. */
interface TraceEventV1 {
  schema_version: "guild.trace_event.v1";
  event_id: string;
  event_name: "run_started" | "run_closed";
  run_id: string;
  at: string;
}

// ── Path helpers (mirror B2's run-lifecycle layout, .guild base = root) ───────

function runDir(root: string, runId: string): string {
  return path.join(durableGuildDir(root), "runs", runId);
}

/** The terminal_trace_event.log_ref target — the exact file the pointer names. */
function liveLogPath(root: string, runId: string): string {
  return path.join(runDir(root, runId), "logs", "v1.4-events.jsonl");
}

function provenancePath(root: string, runId: string): string {
  return path.join(runDir(root, runId), "provenance.json");
}

function skippedFilesPath(root: string, runId: string): string {
  return path.join(runDir(root, runId), "learn", "skipped-files.json");
}

// ── Run-id resolution (explicit binding ONLY — session_context §5, T3b) ───────

/**
 * Resolve the active run-id for trace emission from the EXPLICIT binding env
 * (GUILD_RUN_ID — tests / orchestrator / agent-team launcher) and nothing
 * else. The workspace-global sentinels (.guild/runs/current-run-id legacy AND
 * .guild/current-run-id B2) are demoted to interactive command intake
 * convenience (locateCandidateRunId in scripts/lib/run-binding.ts): a sentinel
 * value never resolves a WRITER's run identity, so moving the sentinel mid-run
 * cannot redirect an in-flight write (SC-1). Absent an explicit binding this
 * returns null and the hook leg fails closed (no write).
 */
export function resolveRunIdForTrace(
  _root: string,
  env: { GUILD_RUN_ID?: string | undefined; [key: string]: string | undefined },
): string | null {
  // T3b §5: the WRITER-identity resolver is env-only — a moved current-run-id
  // sentinel can never resolve a writer's run identity (SC-1). OBSERVATIONAL
  // consumers that legitimately need the active run from the sentinel (the
  // lifecycle gate) use the intake surface `locateCandidateRunId` instead; a
  // sentinel is intake, never a writer identity.
  const fromEnv = env.GUILD_RUN_ID;
  if (typeof fromEnv === "string" && fromEnv.trim().length > 0) return fromEnv.trim();
  return null;
}

// ── Default host binding (unknown-safe — session_context §3, T3b) ─────────────

/**
 * The default resolveHost binding for the hook leg. Precedence: GUILD_HOST env
 * wins over the requested arg (identity-source precedence pin). A RECOGNIZED
 * HostKind resolves verbatim; unset/"auto"/unrecognized input resolves the
 * honest terminal `"unknown"` — it NEVER defaults to claude (or any family).
 * `unknown` is terminal-safe: consumers record it honestly and never "repair"
 * it by guessing (§3). This retires the pre-contract behavior where
 * unrecognized values resolved to claude.
 */
// The full canonical HostKind union (src/adapters/
// host-types.ts) — `satisfies` keeps this list from drifting off the union.
const KNOWN_HOST_KINDS = [
  "claude",
  "codex",
  "pi",
  "antigravity-2",
  "claude-code-desktop",
  "claude-code-web",
  "codex-app",
  "claude-ai-connector",
  "cursor",
  "github-copilot",
  "opencode",
  "rovo-dev",
] as const satisfies readonly HostKind[];

export function defaultResolveHost(requested: string): ReturnType<HookResolveHost> {
  const raw = (process.env["GUILD_HOST"] ?? requested ?? "").trim().toLowerCase();
  const resolved = (KNOWN_HOST_KINDS as readonly string[]).includes(raw)
    ? (raw as HostKind)
    : "unknown";
  return { requested, resolved };
}

// ── Raw guild.trace_event.v1 append (lifecycle markers — outside v1.4 union) ──

function appendTraceLine(file: string, event: TraceEventV1): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(event) + "\n", "utf8");
}

/**
 * Read the run's trace lines. An invalid line (a truncated last line left by an
 * interrupted append, or a corrupt line in the middle) is skipped; the rest of
 * the log is still read.
 */
export function readTraceLines(file: string): TraceEventV1[] {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const out: TraceEventV1[] = [];
  for (const line of text.split("\n")) {
    if (line.trim().length === 0) continue;
    try {
      const parsed: unknown = JSON.parse(line);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) out.push(parsed as TraceEventV1);
    } catch {
      // skipped: not a complete JSON line
    }
  }
  return out;
}

// ── 1. run_started (SC-B) ─────────────────────────────────────────────────────

/**
 * Emit the run_started guild.trace_event.v1 line into the run's
 * logs/v1.4-events.jsonl. Idempotent: a run_started already present for this run
 * short-circuits (so a UserPromptSubmit-per-run emit never double-fires).
 * T3b: the write is binding-gated — an absent/closed/mismatched binding
 * refuses with a structured binding_rejected diagnostic and writes nothing.
 * Best-effort; never throws.
 */
export function emitRunStarted(
  root: string,
  runId: string,
  opts: {
    now?: string;
    /** Rework F1: caller-held nonce (else the env envelope must name runId). */
    binding_ref?: string;
  } = {},
): void {
  try {
    const auth = authorizeHookWrite(root, { runId, bindingRef: opts.binding_ref });
    if (auth.ok === false) {
      process.stderr.write(formatBindingRejected("run-trace", auth));
      return;
    }
    const file = liveLogPath(root, runId);
    if (readTraceLines(file).some((e) => e.event_name === "run_started")) return;
    appendTraceLine(file, {
      schema_version: "guild.trace_event.v1",
      event_id: `evt-${crypto.randomUUID()}`,
      event_name: "run_started",
      run_id: runId,
      at: opts.now ?? new Date().toISOString(),
    });
  } catch (err) {
    process.stderr.write(
      `[run-trace] WARN: emitRunStarted failed: ${err instanceof Error ? err.message : String(err)}\n`,
    );
  }
}

// ── 2. run_closed (SC-B) — closeRun first, then the matching JSONL line ───────

/**
 * Close the run via B2's closeRun (writes provenance.json + the terminal-event
 * POINTER + flips run.yaml.status), THEN append the run_closed line carrying the
 * SAME event_id the provenance pointer references (B1 ordering note). Best-effort.
 */
export type EmitRunClosedOutcome =
  | "closed" // the close sequence ran from its admission checks to the binding
  | "repaired" // a marked run's interrupted close was completed
  | "already_closed" // a marked run's close was already complete
  | "blocked" // a gate is not passed; only the gate outcomes were recorded
  | "deferred" // a worker is still active; nothing written
  | "binding_rejected" // the caller did not present this run's nonce
  | "failed";

export function emitRunClosed(
  root: string,
  runId: string,
  resolveHost: HookResolveHost,
  opts: {
    status?: "closed" | "failed" | "resumable";
    /** T3 §5: the run's minted binding nonce (preferred explicit channel). */
    binding_ref?: string;
    touched?: Parameters<ReturnType<typeof createRunLifecycle>["closeRun"]>[1]["touched"];
    coverage?: { scanned_count: number; skipped_count: number; skipped_files_ref: string };
    final_learning_checkpoint?: string | null;
    artifacts?: Record<string, string>;
    reconcileGates?: CloseGateReconciler;
  } = {},
): EmitRunClosedOutcome {
  try {
    // A marked run whose close record exists is repaired, which needs no
    // nonce. Otherwise T3 §5 / T3b — resolve AND VERIFY the required binding;
    // fail closed (no write) on absent/not-minted/malformed/closed/mismatched.
    // Precedence (rework F1 — caller-presented only): explicit opt → hook env
    // envelope (matching run only). Never recovered from binding.json.
    const repair = isMarkedRun(runDir(root, runId)) && fs.existsSync(provenancePath(root, runId));
    let bindingRef: string | undefined;
    if (!repair) {
      const auth = authorizeHookWrite(root, { runId, bindingRef: opts.binding_ref });
      if (auth.ok === false) {
        process.stderr.write(formatBindingRejected("run-trace", auth));
        return "binding_rejected";
      }
      bindingRef = auth.binding_ref;
    }
    const lifecycle = createRunLifecycle(createRealEnv(root, resolveHost as ResolveHost, captureCapabilityBaseline, recordCapabilityBaselineCapture));
    // The close sequence writes the close record, the start manifest's status,
    // the terminal trace line carrying the record's event id, the memory
    // summary and, last, the binding.
    const r = lifecycle.closeRun(runId, {
      status: opts.status ?? "closed",
      ...(bindingRef !== undefined ? { binding_ref: bindingRef } : {}),
      ...(opts.touched !== undefined ? { touched: opts.touched } : {}),
      coverage: opts.coverage,
      ...(opts.final_learning_checkpoint !== undefined ? { final_learning_checkpoint: opts.final_learning_checkpoint } : {}),
      artifacts: opts.artifacts,
      ...(opts.reconcileGates !== undefined ? { reconcileGates: opts.reconcileGates } : {}),
    });
    if (r.outcome === "blocked") {
      process.stderr.write(`[run-trace] close of ${runId} blocked: gate(s) not passed: ${r.gates.join(", ")}.\n`);
      return "blocked";
    }
    return r.outcome;
  } catch (err) {
    if (err instanceof ActiveWorkError) {
      process.stderr.write(
        `[run-trace] refusing to close ${runId}: ${err.detail} — workers are still ` +
          `active; the close is deferred until they terminate.\n`,
      );
      return "deferred";
    }
    if (err instanceof BindingRejectedError) {
      process.stderr.write(`[run-trace] WARN: ${err.message} — no write performed.\n`);
      return "binding_rejected";
    }
    process.stderr.write(
      `[run-trace] WARN: emitRunClosed failed: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    return "failed";
  }
}

// ── 3a. startAndCloseRun — shared primitive (full OR lightweight) ─────────────

/** Options for the uniform start + immediate-close path (A2 rollout seam). */
export interface StartAndCloseOpts {
  /** Entry command token, e.g. "/guild:learn", "/guild:status". Default "/guild:learn". */
  command?: string;
  /** Absolute cwd at entry. Defaults to root. */
  cwd?: string;
  /** SC-A target_kind. Default "existing_guild_project". */
  target_kind?: TargetKind;
  /**
   * "full" (default) — a normal lifecycle run; the run stays open for the
   * session and is closed via the Stop hook. When passed to startAndCloseRun
   * the run is started AND immediately closed (so the CLI can record it as a
   * point-in-time trace). "lightweight" — writes run.yaml + provenance.json
   * under .guild/runs/ ONLY; final_learning_checkpoint is always null (B2
   * enforces this). For read-only commands (/guild:status, /guild:stats,
   * /guild:wiki query-only) that should leave a trace but never mutate durable
   * store.
   */
  run_class?: "full" | "lightweight";
  /** The parked run this one continues; recorded in the new run's meta file. */
  continues?: string;
  /**
   * Optional initiative attachment slug (e.g. from `--initiative=<id>`). NN#5:
   * recording the scalar attachment MUST NOT create any .guild/initiatives/
   * dir — B2's startRun records it as run.yaml.initiative_attachment +
   * provenance.json.initiative only. Default null (one-off run).
   */
  initiative?: string | null;
  /**
   * T0 (G-PHASE-COMPOSE): entry phase token for a FULL run. When set to a
   * canonical phase ({init,ideate,plan,build,qa,ops}), it seeds run.yaml's
   * `phase:` + the first `phases_log` entry. For lightweight runs the phase is
   * always the command token (unchanged); this field is honored on full runs only.
   * A non-canonical token is ignored (seeded null) — validation is single-sourced
   * to isCanonicalPhase. Default undefined → null seed (legacy behavior).
   */
  phase?: string | null;
  /**
   * U6: Optional resolved-settings snapshot (from runStartPreflight, via
   * resolvePreflightSnapshot below) to attach to this run's StartRunOpts.
   * When present, B2's startRun writes .guild/runs/<id>/resolved-settings.json
   * + a compact settings_ref block in run.yaml. Absent ⇒ back-compat (no file,
   * behavior unchanged) — e.g. when the preflight computation degraded.
   */
  snapshot?: ResolvedSettingsSnapshot;
  /**
   * T3: identity resolved by the same run-start preflight that produced the
   * snapshot. Threaded into session-context.json; absent records `unknown`.
   */
  session_identity?: StartRunOpts["session_identity"];
}

/**
 * Rework F1: the nonce for a run THIS invocation just minted via
 * lifecycle.startRun. The frozen core surface returns only the run id, so the
 * MINT-ORIGIN caller (the process whose startRun call created the binding
 * microseconds earlier, operating on the id that call returned) reads back
 * its own nonce here to thread it explicitly into the close. This is origin
 * authority — the caller IS the binding's creator — not the banned
 * possession-of-a-run-id recovery path: authorizeHookWrite never reads a
 * record, and no path feeds an externally-supplied run id into this helper.
 * (Follow-up for the T3 core owner: have startRun RETURN the minted binding
 * so this read-back seam disappears.)
 */
function mintOriginBindingRef(root: string, runId: string): string | undefined {
  return loadRunBinding({ root, run_id: runId })?.binding_ref;
}

/**
 * Newest liveness signal for a run EXCLUDING run.yaml itself (epoch ms, 0 when
 * no signal exists). Used by run-trace-close.ts to detect "was this run
 * touched again after being marked closed" — the reopen-on-activity guard for
 * the hooks.json Stop-per-turn finding (hooks.json:78 audit item): Stop fires
 * once per assistant turn, not once per lifecycle, so a multi-turn run (e.g.
 * guild:ideate's clarify loop yielding to the user, or a full init→ops
 * lifecycle spanning several /guild:<phase> commands under the same
 * sentinel-resolved run-id) gets closed after the FIRST turn and every later
 * phase's tool activity would otherwise attach to an already-"closed" run
 * with stale provenance.
 *
 * run.yaml is deliberately excluded from the candidate set: closeRun's own flipRunStatus() write bumps run.yaml's mtime as
 * part of the very close operation being evaluated, so including it would
 * make every close look like "activity after itself" and defeat the
 * idempotent no-op on the very next Stop.
 */
export function newestPostCloseActivityMs(root: string, runId: string): number {
  const dir = runDir(root, runId);
  const candidates = [liveLogPath(root, runId), path.join(dir, "events.ndjson")];
  try {
    const inProgress = path.join(dir, "in-progress");
    for (const name of fs.readdirSync(inProgress)) {
      candidates.push(path.join(inProgress, name));
    }
  } catch {
    /* no in-progress dir — fine */
  }
  let newest = 0;
  for (const p of candidates) {
    try {
      newest = Math.max(newest, fs.statSync(p).mtimeMs);
    } catch {
      /* file absent — skip */
    }
  }
  return newest;
}

/**
 * Start a run ONLY (write run.yaml status:open) and return
 * the run-id, leaving the run OPEN. This is the correct path for a FULL lifecycle
 * command's `start`: the run must stay open for the session so the Stop hook
 * (run-trace-close.ts → emitRunClosed) closes it once work has actually happened.
 * Closing inline (startAndCloseRun) would flip run.yaml to `closed` + write
 * provenance.json BEFORE any work — the Stop hook would then skip the
 * already-closed run, and the recorded run would carry empty touched/artifact
 * data. (P1.)
 *
 * NN#5: an `initiative` slug is recorded as the scalar attachment ONLY — B2's
 * startRun never creates a .guild/initiatives/ dir.
 *
 * Best-effort; returns null on error (never throws).
 */
export function startRunOnly(
  root: string,
  resolveHost: HookResolveHost,
  opts: StartAndCloseOpts = {},
): string | null {
  try {
    const lifecycle = createRunLifecycle(createRealEnv(root, resolveHost as ResolveHost, captureCapabilityBaseline, recordCapabilityBaselineCapture));
    return lifecycle.startRun(buildStartRunOpts(root, opts));
  } catch (err) {
    process.stderr.write(
      `[run-trace] WARN: startRunOnly failed: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    return null;
  }
}

/**
 * The thin start entry for a session's run: the reserved identity the session
 * already wrote as starting, the lightweight class, errors thrown to the
 * caller, and no attempt to close a previous run.
 */
export function startReservedRun(
  root: string,
  resolveHost: HookResolveHost,
  reserved: { readonly run_id: string; readonly binding_ref: string },
  opts: StartAndCloseOpts = {},
): string {
  const env = { ...createRealEnv(root, resolveHost as ResolveHost), reservedStart: { run_id: reserved.run_id, binding_ref: reserved.binding_ref } };
  return createRunLifecycle(env).startRun(buildStartRunOpts(root, { command: "/guild:session", ...opts, run_class: "lightweight" }));
}

/**
 * The start entry for `guild run continue`: the reserved identity the session
 * wrote as starting, the parked run's kind, `continues` naming it (written into
 * the run meta file by the start), and the initiative carried by value. A full
 * run captures its own capability baseline. Errors are thrown to the caller.
 */
export function startReservedContinuation(
  root: string,
  resolveHost: HookResolveHost,
  reserved: { readonly run_id: string; readonly binding_ref: string },
  opts: { readonly run_class: "full" | "lightweight"; readonly continues: string; readonly initiative: string | null },
): string {
  const full = opts.run_class === "full";
  const base = full
    ? createRealEnv(root, resolveHost as ResolveHost, captureCapabilityBaseline, recordCapabilityBaselineCapture)
    : createRealEnv(root, resolveHost as ResolveHost);
  const env = { ...base, reservedStart: { run_id: reserved.run_id, binding_ref: reserved.binding_ref } };
  return createRunLifecycle(env).startRun(buildStartRunOpts(root, {
    command: full ? "/guild:guild" : "/guild:session",
    run_class: opts.run_class,
    continues: opts.continues,
    initiative: opts.initiative,
    cwd: root,
  }));
}

/**
 * The start entry for a Guild phase command in a session: a full run under the
 * reserved identity the session wrote as starting, capturing its own
 * capability baseline. Errors are thrown to the caller.
 */
export function startReservedFullRun(
  root: string,
  resolveHost: HookResolveHost,
  reserved: { readonly run_id: string; readonly binding_ref: string },
  opts: StartAndCloseOpts,
): string {
  const env = {
    ...createRealEnv(root, resolveHost as ResolveHost, captureCapabilityBaseline, recordCapabilityBaselineCapture),
    reservedStart: { run_id: reserved.run_id, binding_ref: reserved.binding_ref },
  };
  return createRunLifecycle(env).startRun(buildStartRunOpts(root, { ...opts, run_class: "full" }));
}

export type SessionPhaseStartResult =
  | {
      readonly status: "ready";
      readonly run_id: string;
      /** The session run the full run continues, or null when the session's run was not one. */
      readonly continues: string | null;
      /** How the session run ended, or why it was left for the sweep. Null when there was none. */
      readonly session_run: string | null;
    }
  | { readonly status: "refused"; readonly reason: string; readonly detail: string };

/** Test seam: replaces the close of the session run. */
export interface SessionPhaseStartFaults {
  readonly closeSessionRun?: (runId: string, bindingRef: string) => void;
}

/**
 * A Guild phase command started with the session's token. The full run starts
 * exactly as without one; when the session owns a session run, the full run
 * names it in its continues field (written into the run meta file by the
 * start). Under the session's lock the session moves to the full run, and the
 * session run is then closed with status closed. Closing a run changes a
 * session file only when it still names that run, so the session keeps the
 * full run whatever the close does; a refused close leaves the session run for
 * the sweep to park. The token keeps working for the full run.
 */
export function startPhaseRunForSession(
  root: string,
  resolveHost: HookResolveHost,
  token: string,
  opts: StartAndCloseOpts,
  faults: SessionPhaseStartFaults = {},
): SessionPhaseStartResult {
  const refuse = (reason: string, detail: string): SessionPhaseStartResult => ({ status: "refused", reason, detail });
  const session = resolveSessionToken(root, token);
  const auth = resolveTokenAuthority(root, token);
  if (session === null || auth.ok === false) return refuse(auth.ok === false ? auth.reason : "unknown-token", "the token names no open session run");
  const previous = auth.run_id;
  const fromSessionRun = isSessionRunDir(runDir(root, previous));
  const label = (opts.command ?? "/guild:guild").replace(/^\/guild:/, "").replace(/[^A-Za-z0-9-]/g, "") || "guild";
  const r = replaceSessionRun(session, {
    root,
    expect_run_id: previous,
    label,
    start: (reserved) => {
      startReservedFullRun(root, resolveHost, reserved, { ...opts, ...(fromSessionRun ? { continues: previous } : {}) });
      if (fromSessionRun) createContinuationMarker(root, previous, reserved.run_id);
    },
  });
  if (r.status === "busy") return refuse("busy", "the session is busy; try again");
  if (r.status === "moved") return refuse("moved", r.detail);
  if (r.status === "failed") return refuse("start-failed", r.error);
  if (!fromSessionRun) return { status: "ready", run_id: r.run_id, continues: null, session_run: null };
  let ended: string;
  try {
    if (faults.closeSessionRun) faults.closeSessionRun(previous, auth.binding_ref);
    else {
      const closed = createRunLifecycle({ ...createRealEnv(root, resolveHost as ResolveHost), __rootHint: root } as RunLifecycleEnv).closeRun(previous, { status: "closed", binding_ref: auth.binding_ref });
      if (closed.outcome === "blocked") throw new Error(`close blocked by ${closed.gates.join(", ")}`);
    }
    ended = "closed";
  } catch (err) {
    ended = `left open for the sweep: ${err instanceof Error ? err.message : String(err)}`;
  }
  return { status: "ready", run_id: r.run_id, continues: previous, session_run: ended };
}

function hashFile(file: string): string | null {
  try {
    return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  } catch {
    return null;
  }
}

/** Resolve immutable identity from the installed Guild package, never the consumer repo. */
export function resolveInstalledPluginIdentity(
  env: Record<string, string | undefined> = process.env,
  fallbackRoot = path.resolve(__dirname, "../.."),
): { version: string; ref: string; command_surface_version: string } {
  const pluginRoot = env["GUILD_PLUGIN_ROOT"] ?? env["PLUGIN_ROOT"] ??
    env["CLAUDE_PLUGIN_ROOT"] ?? env["CODEX_PLUGIN_ROOT"] ?? fallbackRoot;
  const manifestCandidates = [
    ".claude-plugin/plugin.json", ".codex-plugin/plugin.json", "plugin.json", "antigravity-manifest.json",
    "cursor-manifest.json", "github-copilot-manifest.json", "opencode-manifest.json", "pi-manifest.json", "rovo-dev-manifest.json",
  ];
  let version: string | null = null;
  let identityFile: string | null = null;
  for (const rel of manifestCandidates) {
    const candidate = path.join(pluginRoot, rel);
    try {
      const parsed = JSON.parse(fs.readFileSync(candidate, "utf8")) as Record<string, unknown>;
      if (typeof parsed["version"] === "string" && parsed["version"] !== "") {
        version = parsed["version"];
        identityFile = candidate;
        break;
      }
    } catch { /* try the next host manifest */ }
  }
  if (version === null) {
    try {
      const agents = fs.readFileSync(path.join(pluginRoot, "AGENTS.md"), "utf8");
      version = /source_version:\s*([0-9A-Za-z.+-]+)/.exec(agents)?.[1] ?? null;
      if (version) identityFile = path.join(pluginRoot, "AGENTS.md");
    } catch { /* version remains unknown */ }
  }
  const refHash = identityFile ? hashFile(identityFile) : hashFile(path.join(pluginRoot, "scripts", "run-analysis.ts"));
  const commandRegistry = hashFile(path.join(pluginRoot, "command-src", "command-registry.json"));
  const claudeCommands = (() => {
    const dir = path.join(pluginRoot, "commands");
    try {
      const material = fs.readdirSync(dir).filter((name) => name.endsWith(".md")).sort()
        .map((name) => `${name}\0${fs.readFileSync(path.join(dir, name), "utf8")}`).join("\0");
      return material ? crypto.createHash("sha256").update(material).digest("hex") : null;
    } catch { return null; }
  })();
  return {
    version: version ?? "unknown",
    ref: refHash ? `sha256:${refHash}` : "unknown",
    command_surface_version: commandRegistry
      ? `sha256:${commandRegistry}`
      : claudeCommands ? `sha256:${claudeCommands}` : "not-applicable",
  };
}

/**
 * Assemble the B2 StartRunOpts from the B3 StartAndCloseOpts. Single place that
 * derives the run-class-dependent policy labels + threads the initiative scalar.
 */
function buildStartRunOpts(
  root: string,
  opts: StartAndCloseOpts,
): Parameters<ReturnType<typeof createRunLifecycle>["startRun"]>[0] {
  const runClass = opts.run_class ?? "full";
  const command = opts.command ?? "/guild:learn";
  const cwd = opts.cwd ?? root;
  const targetKind = opts.target_kind ?? "existing_guild_project";

  // Derive a human-readable tier/scan label appropriate for the run class.
  const tierPolicy =
    runClass === "lightweight"
      ? "n/a (read-only lightweight run)"
      : "default (full run)";
  const scanPolicy = runClass === "lightweight" ? "n/a (no scan)" : "default";
  const ignorePolicy = runClass === "lightweight" ? "n/a (no scan)" : "default";
  // T0: full runs honor a passed canonical phase (seeds run.yaml phase: + the first
  // phases_log entry); lightweight runs keep the command-token phase (unchanged).
  // A non-canonical full-run token is ignored (null seed) — validation single-sourced.
  const phase =
    runClass === "lightweight"
      ? command.replace(/^\/guild:/, "") // e.g. "status", "stats", "wiki"
      : opts.phase && isCanonicalPhase(opts.phase)
        ? opts.phase
        : null;

  return {
    command,
    arguments: {},
    cwd,
    root,
    target_kind: targetKind,
    workspace: { is_workspace: false, root },
    project: runClass === "lightweight" ? command.replace(/^\/guild:/, "") : "project",
    host_requested: process.env["GUILD_HOST"] ?? "auto",
    model_tier_policy: tierPolicy,
    ignore_policy: ignorePolicy,
    scan_policy: scanPolicy,
    initiative: opts.initiative ?? null, // NN#5: scalar record ONLY, never a dir
    phase,
    run_class: runClass,
    plugin_identity: resolveInstalledPluginIdentity(),
    // U6: thread the resolved-settings snapshot straight through. Undefined
    // when the caller passed none (back-compat: startRun skips the write).
    snapshot: opts.snapshot,
    session_identity: opts.session_identity,
    ...(opts.continues !== undefined ? { continues: opts.continues } : {}),
  };
}

// ── U3/U6 — run-start preflight caller (audit fix) ────────────────────────────

/**
 * Compute the ResolvedSettingsSnapshot for a new run by running the U3
 * run-start preflight (settings resolve + closed-key validate + tmux probe +
 * provider detect). This is the single deterministic caller that makes the
 * U3/U6 pipeline actually execute in production — before this wiring,
 * runStartPreflight had zero callers and resolved-settings.json never landed
 * on disk in a real run (plugin-implementation-audit-2026-07-12, high/incomplete-wiring).
 *
 * Best-effort; NEVER throws. On any failure (malformed settings, a probe that
 * blows past its own safeProbe wrapper, etc.) this logs a WARN line to stderr
 * and returns undefined so the caller starts the run WITHOUT a snapshot
 * (degrade, don't die — a preflight failure must never block run start).
 *
 * Non-interactive posture: a CLI process cannot show the operator a tmux
 * prompt. When `needsTmuxPrompt` comes back true this function does NOT act
 * on `tmuxPrompt.persistCommand` (that would silently mutate settings without
 * consent) — it simply leaves `snapshot.effective.agent_mode` as whatever the
 * settings chain already resolved (the "record the resolved default instead
 * of prompting" contract) and emits a one-line stderr note so the operator can
 * still see that tmux team-mode was available but not auto-enabled.
 */
export interface ResolvedRunStartPreflight {
  snapshot: ResolvedSettingsSnapshot;
  session_identity: StartRunOpts["session_identity"];
}

/**
 * Resolve the complete production preflight payload. Keeping snapshot and
 * identity together prevents the adapter identity from being computed and
 * then accidentally discarded before startRun writes session-context.json.
 */
export function resolveRunStartPreflight(
  cwd: string,
  probe?: PreflightProbe,
): ResolvedRunStartPreflight | undefined {
  try {
    const result = runStartPreflight({ cwd, probe });
    if (result.needsTmuxPrompt) {
      process.stderr.write(
        `[run-trace] NOTE: tmux is available and agent_mode is not "team"; ` +
          `using the resolved default "${result.resolved.config.agent_mode}" ` +
          `(no interactive tmux prompt in a non-interactive CLI context). ` +
          `Run \`guild:config role\` / \`config set agent_mode team\` to pin it.\n`,
      );
    }
    return {
      snapshot: result.snapshot,
      session_identity: result.session_identity,
    };
  } catch (err) {
    process.stderr.write(
      `[run-trace] WARN: run-start preflight failed; starting the run WITHOUT ` +
        `a resolved-settings snapshot (degraded): ` +
        `${err instanceof Error ? err.message : String(err)}\n`,
    );
    return undefined;
  }
}

/** Back-compatible snapshot-only view for library callers. */
export function resolvePreflightSnapshot(
  cwd: string,
  probe?: PreflightProbe,
): ResolvedSettingsSnapshot | undefined {
  return resolveRunStartPreflight(cwd, probe)?.snapshot;
}

/**
 * DETERMINISTIC per-phase learning checkpoint emitter (METRIC 2 fix).
 *
 * Called immediately after `appendPhase` succeeds in `recordPhase` so that
 * EVERY canonical phase close produces a real `guild.learning_checkpoint.v1`
 * YAML without relying on model-prose skill invocations.
 *
 * Behaviour:
 *  - Translates the canonical lifecycle token (init/ideate/plan/build/qa/ops)
 *    to the checkpoint vocabulary via PHASE_TOKEN_TO_CHECKPOINT.
 *  - Skips silently when the checkpoint file already exists (idempotent; a
 *    model-emitted checkpoint is never overwritten by this path).
 *  - Writes an all-`none` 12-target verdict when no GUILD_CHECKPOINT_ARTIFACTS_JSON
 *    is present — behaviour-neutral for phases with no externally classified
 *    artifacts. When the env var IS present the CLI path (not this function) is
 *    responsible; here we always write all-none.
 *  - evidenceRef points at run.yaml#phases_log — the deterministic trigger source.
 *  - Fail-open: any I/O error is logged to stderr and swallowed; the lifecycle
 *    must never be blocked by a checkpoint write.
 */
/**
 * Build the ArtifactSet the 12-target classifier reads, from the run's already-written
 * artifacts at phase close: handoff receipts (guild.handoff.v2 envelopes) + provenance
 * `touched`. Fail-open per source — a missing file/dir contributes nothing (→ those targets
 * stay `none`, conservative). `changedFiles` is intentionally omitted (not deterministically
 * available in a hook); targets gated only on changed-files therefore stay `none`.
 */
function buildPhaseArtifacts(root: string, runId: string): ArtifactSet {
  const artifacts: ArtifactSet = { runId };
  // handoffs/*.md → parsed guild.handoff.v2 blocks + raw texts
  try {
    const hDir = path.join(runDir(root, runId), "handoffs");
    const blocks: HandoffV2Block[] = [];
    const texts: string[] = [];
    for (const f of fs.readdirSync(hDir)) {
      if (!f.endsWith(".md")) continue;
      const content = fs.readFileSync(path.join(hDir, f), "utf8");
      texts.push(content);
      const env = extractHandoffEnvelope(content);
      if (env && typeof env === "object") blocks.push(env as HandoffV2Block);
    }
    if (blocks.length) artifacts.handoffBlocks = blocks;
    if (texts.length) artifacts.handoffTexts = texts;
  } catch { /* no handoffs → none */ }
  // provenance.json `touched`
  try {
    const prov = JSON.parse(fs.readFileSync(provenancePath(root, runId), "utf8"));
    if (prov && typeof prov.touched === "object") artifacts.provenanceTouched = prov.touched;
  } catch { /* no provenance → none */ }
  return artifacts;
}

function emitPhaseCheckpoint(root: string, runId: string, phase: string): void {
  try {
    const checkpointPhase = PHASE_TOKEN_TO_CHECKPOINT[phase];
    if (checkpointPhase === undefined) return; // unknown token — skip silently

    // Idempotent: do not overwrite a model-emitted or previously backstopped checkpoint.
    const checkpointFile = path.join(
      durableGuildDir(root), "runs", runId, "learning",
      `${checkpointPhase}-${runId}.yaml`,
    );
    if (fs.existsSync(checkpointFile)) return;

    // Deterministically CLASSIFY this phase from its already-written artifacts, so the
    // checkpoint carries a real verdict (the no-loss crux). Fail-open: any error → all-none.
    let decisions;
    try {
      const verdict = classifyPhase(buildPhaseArtifacts(root, runId));
      decisions = verdict as unknown as Record<string, string>; // PhaseVerdict ≡ CheckpointDecisions (12 string keys)
    } catch {
      decisions = undefined; // → writeCheckpoint defaults to all-none
    }

    writeCheckpoint({
      runId,
      phase: checkpointPhase,
      evidenceRef: `.guild/runs/${runId}/run.yaml#phases_log`,
      guildRoot: root,
      decisions: decisions as never,
    });
  } catch (err) {
    process.stderr.write(
      `[run-trace] WARN: emitPhaseCheckpoint(${phase}) failed (fail-open): ` +
        `${err instanceof Error ? err.message : String(err)}\n`,
    );
  }
}

/**
 * T0 (G-PHASE-COMPOSE): record the active phase for the current (or given) FULL
 * run by appending a `phases_log` entry + rewriting run.yaml's top-level `phase:`.
 * This is the "join an already-open run" writer — phase commands call it at intake
 * when the run was started by an earlier command in the same session.
 *
 * After the phases_log write, emitPhaseCheckpoint() is called to produce a
 * deterministic per-phase `guild.learning_checkpoint.v1` record (METRIC 2).
 * The checkpoint write is fail-open and never blocks the lifecycle.
 *
 * Best-effort + non-throwing (same posture as the other run-trace writers): a
 * missing run / non-canonical token / unreadable run.yaml simply yields null and
 * records nothing. Validation (canonical-set) lives in appendPhase.
 *
 * @param root   The .guild/ owning repo root (resolveGuildRoot(cwd)).
 * @param phase  Canonical phase token ({init,ideate,plan,build,qa,ops}).
 * @param opts   runId override (else resolved from the current-run-id sentinel via
 *               resolveRunIdForTrace) + an env seam for GUILD_RUN_ID (tests).
 * @returns the runId whose phase was recorded, or null if nothing was recorded.
 */
export function recordPhase(
  root: string,
  phase: string,
  opts: {
    runId?: string;
    /** Rework F1: caller-held nonce (else the env envelope must name runId). */
    binding_ref?: string;
    env?: { GUILD_RUN_ID?: string; GUILD_RUN_BINDING_REF?: string };
  } = {},
): string | null {
  try {
    const runId = opts.runId ?? resolveRunIdForTrace(root, opts.env ?? process.env);
    if (!runId) return null;
    // T3b: phases_log + checkpoint are runtime writes — binding-gated (§5).
    const auth = authorizeHookWrite(root, {
      runId,
      bindingRef: opts.binding_ref,
      env: opts.env as Record<string, string | undefined> | undefined,
    });
    if (auth.ok === false) {
      process.stderr.write(formatBindingRejected("run-trace", auth));
      return null;
    }
    const lifecycleEnv = createRealEnv(root, defaultResolveHost as ResolveHost, captureCapabilityBaseline, recordCapabilityBaselineCapture);
    if (!appendPhase(lifecycleEnv, root, runId, phase)) return null;
    // METRIC 2: deterministic emit — a healthy phase close always produces its
    // real checkpoint without the model running a CLI (deterministic-code-not-prose).
    emitPhaseCheckpoint(root, runId, phase);
    return runId;
  } catch {
    return null; // best-effort: phase recording never breaks the lifecycle
  }
}

/**
 * Start + immediately close a run and return the run-id. This is the shared
 * primitive that both recordStatusLightweight and the `start` CLI sub-command's
 * LIGHTWEIGHT branch call — the single place that enforces "lightweight ⇒
 * runs/-only, no durable writes". A lightweight snapshot run (status/stats/wiki
 * query) legitimately starts AND closes at once: there is no deferred work.
 *
 * The close reuses emitRunClosed (NOT a bare lifecycle.closeRun), so the inline
 * lightweight close ALSO appends the matching `run_closed` line into
 * logs/v1.4-events.jsonl carrying the SAME event_id the provenance pointer
 * references. A bare closeRun would write the provenance pointer but leave the
 * JSONL line missing, so any reader following the pointer would find nothing.
 * (P2a.)
 *
 * NEVER applies the OQ6 record_status_runs gate — that gate is the caller's
 * responsibility (recordStatusLightweight gates; the raw CLI start sub-command
 * does not, per A2 contract: A2 gates status invocations itself).
 *
 * Best-effort; returns null on error (never throws).
 */
export function startAndCloseRun(
  root: string,
  resolveHost: HookResolveHost,
  opts: StartAndCloseOpts = {},
): string | null {
  try {
    const lifecycle = createRunLifecycle(createRealEnv(root, resolveHost as ResolveHost, captureCapabilityBaseline, recordCapabilityBaselineCapture));
    const runId = lifecycle.startRun(buildStartRunOpts(root, opts));
    // Close via emitRunClosed so the run_closed JSONL line is appended with the
    // event_id matching the provenance pointer (P2a). For lightweight runs B2
    // enforces final_learning_checkpoint:null and the write-set stays runs/-only.
    // Rework F1: thread the nonce THIS startRun call just minted (mint-origin
    // authority — see mintOriginBindingRef) so the inline close presents the
    // caller-held pair the guard now requires.
    emitRunClosed(root, runId, resolveHost, {
      status: "closed",
      binding_ref: mintOriginBindingRef(root, runId),
    });
    return runId;
  } catch (err) {
    process.stderr.write(
      `[run-trace] WARN: startAndCloseRun failed: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    return null;
  }
}

// ── 3b. OQ6 lightweight /guild:status path (SC-B) ─────────────────────────────

/**
 * Always-record the /guild:status run as a lightweight run, gated behind
 * settings.json record_status_runs (default true). When false, returns null and
 * writes NOTHING (pure-read rollback). Convenience wrapper over startAndCloseRun
 * with run_class:"lightweight" + the OQ6 gate applied.
 *
 * Returns the run-id on the recorded path, or null when the gate disabled it.
 */
export function recordStatusLightweight(
  root: string,
  resolveHost: HookResolveHost,
  opts: { cwd?: string; target_kind?: TargetKind } = {},
): string | null {
  // #217: an uninitialized root (no .guild/) is read-only for status — recording
  // a run here would scaffold .guild/ and dirty a clean tree.
  if (!fs.existsSync(durableGuildDir(root))) return null;
  // OQ6 rollback gate — false reverts /guild:status to pure-read (no run).
  if (!readRecordStatusRuns(root)) return null;
  // The status alias is a distinct production start path. Resolve the same
  // preflight payload as `run-trace start` so its immutable session context
  // never drops a live native-adapter identity.
  const preflight = resolveRunStartPreflight(opts.cwd ?? root);
  return startAndCloseRun(root, resolveHost, {
    command: "/guild:status",
    cwd: opts.cwd,
    target_kind: opts.target_kind,
    run_class: "lightweight",
    snapshot: preflight?.snapshot,
    session_identity: preflight?.session_identity,
  });
}

// ── 4. SC-G skipped-files sink ────────────────────────────────────────────────

/**
 * Persist the SC-G skipped-files decisions to
 * .guild/runs/<run-id>/learn/skipped-files.json. The learn skill (Lane A1)
 * supplies the entries; this writer is the sink + the file the
 * provenance.coverage.skipped_files_ref pointer names. Returns the written
 * path, or null when the write is refused (T3b binding gate — the CLI caller
 * surfaces the refusal non-zero).
 */
export function writeSkippedFiles(
  root: string,
  runId: string,
  entries: SkippedFileEntry[],
  opts: {
    /** Rework F1: caller-held nonce (else the env envelope must name runId). */
    binding_ref?: string;
    /** Test seam: pause the writer before it takes the run's lock. */
    faults?: RunWriteFaults;
  } = {},
): string | null {
  const auth = authorizeHookWrite(root, { runId, bindingRef: opts.binding_ref });
  if (auth.ok === false) {
    process.stderr.write(formatBindingRejected("run-trace", auth));
    return null;
  }
  const out = skippedFilesPath(root, runId);
  const body = {
    schema_version: "guild.skipped_files.v1",
    run_id: runId,
    generated_at: new Date().toISOString(),
    skipped_count: entries.length,
    skipped: entries,
  };
  // The verification above only resolves the nonce; the write itself runs
  // under the run's lock, verified again, and is refused once a close record
  // exists.
  try {
    withRunWrite({ root, run_id: runId, binding_ref: auth.binding_ref }, () => {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const tmp = `${out}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(body, null, 2) + "\n", "utf8");
      fs.renameSync(tmp, out);
    }, opts.faults);
  } catch (err) {
    process.stderr.write(`[run-trace] skipped-files write refused for ${runId}: ${err instanceof Error ? err.message : String(err)}\n`);
    return null;
  }
  return out;
}

/** The .guild-relative pointer for provenance.coverage.skipped_files_ref. */
export function skippedFilesRef(runId: string): string {
  return `.guild/runs/${runId}/learn/skipped-files.json`;
}
