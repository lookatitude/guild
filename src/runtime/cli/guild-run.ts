#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/guild-run.ts  (the `guild-run <host>` wrapper, SC-5)
 *
 * L3 — the generated cross-host run wrapper. Builds the pure invocation plan
 * (lib/guild-run-wrapper.ts) for a host from its guild.host_capabilities.v1 row,
 * writes any required instruction files, SPAWNS the host CLI, captures
 * session id / stdout / stderr / exit, and — when a structured result is
 * requested — normalizes it against a Guild contract with BOUNDED REPAIR,
 * FAIL-CLOSING on persistent invalidity (lib/result-normalizer.ts, SC-6).
 *
 * This CLI is the only I/O surface of L3; all decision logic is in the two pure
 * libs it composes, so the behavior is unit-tested independently (L6).
 *
 * Usage:
 *   npx tsx src/runtime/cli/guild-run.ts --host claude|codex [--mode <mode>] \
 *       [--cwd <dir>] [--writable <a:b>] [--bootstrap-file <path>] \
 *       [--prompt <text> | --prompt-file <path>] [--contract <wire>] \
 *       [--max-repair <n>] [--resume <sessionId>] [--record <path>] [--dry-run]
 *
 *   --contract   Request a structured result of this wire schema_version and
 *                normalize it (e.g. guild.handoff.v2, review_result.v1).
 *   --dry-run    Print the resolved plan as JSON and exit (no spawn). Useful for
 *                inspecting argv/injection/degradation without launching a host.
 *
 * Exit: 0 ok · 2 result failed-closed (invalid after bounded repair) ·
 *       3 host process exited non-zero · 1 usage / IO error.
 *
 * Owned by tooling-engineer (L3).
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";

import {
  planWrapperInvocation,
  type WrapperRequest,
  type WrapperPlan,
} from "../../domains/dispatch/index";
import { readReceipt, runSelfUpdate } from "../../domains/distribution/package/self-update";
import {
  cachePath,
  computeSignal,
  readCache,
  renderSignalLine,
  resolveInstallState,
} from "../../domains/distribution/package/update-check";
import { normalizeWithRepair, type BoundedRepairResult } from "../../../scripts/lib/result-normalizer";
import { parseHostRunEnvelope, sumUsage, type HostRunEnvelope } from "../../../scripts/lib/host-run-envelope";
import type { PermissionMode } from "../../domains/config/index";
import { createHostAdapter } from "../../../scripts/lib/host-adapter-factory";
import type { HostAdapterResult } from "../../domains/config/index";
// MH-03 — this wrapper reaches a host ONLY through the public, versioned
// host-adapter boundary, so the one-snapshot-per-run and provider-membership
// guarantees are obtained by production execution instead of being opt-in.
// `createHostAdapter` above stays the REAL provider, but it is INJECTED into
// the boundary rather than called here to mint the receipt's adapter: the
// boundary must not import scripts/lib (that would invert the layering), and
// keeping the dependency one-way is what stops the two from recursing.
import {
  HOST_ADAPTER_BOUNDARY_SCHEMA,
  HOST_CAPABILITY_SNAPSHOT_SCHEMA,
  HOST_RUNTIME_BINDING_RESULT_SCHEMA,
  HOST_RUNTIME_BINDING_SCHEMA,
  bindHostRuntimeAdapter,
  type HostAdapterProvider,
  type HostCapabilitySnapshotStore,
  type HostRuntimeBinding,
  type HostRuntimeBindingDisposition,
  type HostRuntimeBindingResult,
} from "../../adapters";
import {
  HOST_ADAPTER_CONTRACT_VERSION,
  normalizeHostId,
} from "../../domains/config";
// W4 D1: registry-bridge predicate replaces `plan.host === "claude"` literal.
import { isClaudeCli } from "../../domains/config/index";
import { isSessionVerb, runSessionVerb } from "./session-verbs";
import type { HostKind } from "../../domains/config/index";
import { ownPluginRoot } from "../../domains/kernel";
import { admitRelaunch, assertLaneInstanceExported, claimIsolatedLaunches, IsolatedSpawnRefused, resolveMaxInstances } from "../../domains/security";
import { resolvePolicy } from "../../domains/config";
import { resolveGuildRoot } from "../../domains/state";
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";

// ---------------------------------------------------------------------------
// Lane admission (plr-wi-15-4)
// ---------------------------------------------------------------------------

export interface WrapperLaneIdentity {
  runId: string;
  taskId: string;
  instanceId: string | undefined;
  attempt: number;
}

/** The TaskCell identity the child would inherit, or null when it is not a lane worker. */
export function childLaneIdentity(env: NodeJS.ProcessEnv): WrapperLaneIdentity | null {
  const runId = env["GUILD_RUN_ID"];
  const taskId = env["GUILD_TASK_ID"];
  if (!runId || !taskId) return null;
  const attempt = Number.parseInt(env["GUILD_TASK_ATTEMPT"] ?? "1", 10);
  return {
    runId,
    taskId,
    instanceId: env["GUILD_TASK_CELL_INSTANCE_ID"] || undefined,
    attempt: Number.isInteger(attempt) && attempt >= 1 ? attempt : 1,
  };
}

/**
 * A child that inherits run + task identity is an isolated lane launch: it goes
 * through the same one-shot admission as the tmux / cmux / remote backends. An
 * empty instance id counts as absent. Throws `IsolatedSpawnRefused`.
 */
export function admitWrapperLaunch(childEnv: NodeJS.ProcessEnv, cwd: string): WrapperLaneIdentity | null {
  const lane = childLaneIdentity(childEnv);
  if (lane === null) return null;
  assertLaneInstanceExported({ runId: lane.runId, taskId: lane.taskId, taskCellInstanceId: lane.instanceId });
  claimIsolatedLaunches({
    cwd: resolveGuildRoot(cwd),
    runId: lane.runId,
    launchId: `guild-run:${process.pid}:${randomUUID()}`,
    lanes: [{ logicalTaskId: lane.taskId, instanceId: lane.instanceId, attempt: lane.attempt }],
  });
  return lane;
}

/**
 * A repair re-spawn is one more process for the lane, so it is one more
 * admission: the next attempt is reserved through `reserveInstance` with its own
 * instance id, assignment and launch claim (`admitRelaunch`). Returns the env
 * overrides that export the new identity to the child. Throws
 * `IsolatedSpawnRefused`; the caller stops repairing and records the refusal.
 */
export function admitWrapperRelaunch(
  lane: WrapperLaneIdentity,
  cwd: string,
  retryReason: string,
): { lane: WrapperLaneIdentity; env: NodeJS.ProcessEnv } {
  const root = resolveGuildRoot(cwd);
  let policy: Record<string, unknown> | null = null;
  try {
    policy = resolvePolicy({ cwd: root }).policy;
  } catch {
    policy = null;
  }
  const attempt = lane.attempt + 1;
  const instanceId = `${lane.taskId}.a${attempt}.i-${randomUUID().slice(0, 8)}`;
  const admitted = admitRelaunch({
    cwd: root,
    runId: lane.runId,
    logicalTaskId: lane.taskId,
    prior: { instanceId: lane.instanceId!, attempt: lane.attempt },
    instanceId,
    retryReason,
    launchId: `guild-run:${process.pid}:${randomUUID()}`,
    max: resolveMaxInstances(policy),
  });
  return {
    lane: { ...lane, instanceId, attempt },
    // A repair runs as a new instance: it must read and acknowledge its own
    // assignment, not the inherited attempt-1 path.
    env: {
      GUILD_TASK_CELL_INSTANCE_ID: instanceId,
      GUILD_TASK_ATTEMPT: String(attempt),
      GUILD_TASK_ASSIGNMENT: admitted.assignmentPath,
    },
  };
}

// ---------------------------------------------------------------------------
// Arg parsing
// ---------------------------------------------------------------------------

export interface CliArgs {
  host: string;
  mode: PermissionMode;
  cwd: string;
  writableRoots: string[];
  bootstrap?: string;
  prompt?: string;
  contract?: string;
  maxRepair: number;
  resume?: string;
  record?: string;
  dryRun: boolean;
  modelParams?: Record<string, string>;
  /** `guild-run update` — self-update this wrapper package (lib/self-update.ts). */
  update: boolean;
  /** With `update`: re-render even when the check says up-to-date. */
  force: boolean;
}

const VALID_MODES = new Set<PermissionMode>([
  "read_only",
  "ask",
  "accept_edits",
  "auto",
  "bypass_all",
]);

export function parseArgs(argv: string[]): CliArgs | { error: string } {
  let host: string | undefined;
  let mode: PermissionMode = "ask";
  let cwd = process.cwd();
  const writableRoots: string[] = [];
  let bootstrap: string | undefined;
  let prompt: string | undefined;
  let contract: string | undefined;
  let maxRepair = 2;
  let resume: string | undefined;
  let record: string | undefined;
  let dryRun = false;
  let update = false;
  let force = false;
  const modelParams: Record<string, string> = {};

  const next = (i: number): string | undefined => argv[i + 1];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--host" && next(i) !== undefined) host = argv[++i];
    else if (a === "--mode" && next(i) !== undefined) mode = argv[++i] as PermissionMode;
    else if (a === "--cwd" && next(i) !== undefined) cwd = path.resolve(argv[++i]);
    else if (a === "--writable" && next(i) !== undefined) writableRoots.push(...argv[++i].split(":"));
    else if (a === "--bootstrap-file" && next(i) !== undefined) bootstrap = fs.readFileSync(argv[++i], "utf8");
    else if (a === "--prompt" && next(i) !== undefined) prompt = argv[++i];
    else if (a === "--prompt-file" && next(i) !== undefined) prompt = fs.readFileSync(argv[++i], "utf8");
    else if (a === "--contract" && next(i) !== undefined) contract = argv[++i];
    else if (a === "--max-repair" && next(i) !== undefined) maxRepair = Number(argv[++i]);
    else if (a === "--resume" && next(i) !== undefined) resume = argv[++i];
    else if (a === "--record" && next(i) !== undefined) record = path.resolve(argv[++i]);
    else if (a === "--model" && next(i) !== undefined) modelParams.model = argv[++i];
    else if (a === "--effort" && next(i) !== undefined) modelParams.effort = argv[++i];
    else if (a === "--reasoning" && next(i) !== undefined) modelParams.reasoning = argv[++i];
    else if (a === "--thinking" && next(i) !== undefined) modelParams.thinking = argv[++i];
    else if (a === "--verbosity" && next(i) !== undefined) modelParams.verbosity = argv[++i];
    else if (a === "--dry-run") dryRun = true;
    else if (a === "update") update = true;
    else if (a === "--force") force = true;
    else return { error: `unknown or incomplete argument: ${a}` };
  }

  if (!host && !update) return { error: "--host is required (claude | codex)" };
  if (!host) host = "self"; // `guild-run update` needs no host — the receipt names it
  if (!VALID_MODES.has(mode)) return { error: `--mode must be one of ${[...VALID_MODES].join(", ")}` };
  if (!Number.isInteger(maxRepair) || maxRepair < 0) return { error: "--max-repair must be a non-negative integer" };

  const out: CliArgs = { host, mode, cwd, writableRoots, maxRepair, dryRun, update, force };
  if (bootstrap !== undefined) out.bootstrap = bootstrap;
  if (prompt !== undefined) out.prompt = prompt;
  if (contract !== undefined) out.contract = contract;
  if (resume !== undefined) out.resume = resume;
  if (record !== undefined) out.record = record;
  if (Object.keys(modelParams).length > 0) out.modelParams = modelParams;
  return out;
}

// ---------------------------------------------------------------------------
// Capture helpers
// ---------------------------------------------------------------------------

/** Best-effort session-id extraction from host stdout (UUID or `session_id` JSON field). */
export function extractSessionId(stdout: string): string | null {
  const jsonField = /"session_id"\s*:\s*"([^"]+)"/.exec(stdout);
  if (jsonField && jsonField[1]) return jsonField[1];
  const uuid = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.exec(stdout);
  return uuid ? uuid[0] : null;
}

/** Receipt paths the host may have written, recognized by the standard handoff dir shape. */
export function extractReceiptPaths(stdout: string): string[] {
  const out = new Set<string>();
  const re = /\.guild\/runs\/[^\s"']+\/handoffs\/[^\s"']+\.md/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(stdout)) !== null) out.add(m[0]);
  return [...out];
}

/**
 * Usage across every host process this run started. A spawn that reported no
 * usage makes the sum partial (its counters are null), never zero.
 */
export function wrapperUsageRecord(spawns: readonly HostRunEnvelope[]) {
  const { usage, complete } = sumUsage(spawns.map((s) => s.usage));
  const reasons = [...new Set(spawns.map((s) => s.usage_reason).filter((r): r is string => r !== null))];
  const state = usage === null ? "unavailable" : complete && reasons.length === 0 ? "reported" : "partial";
  return {
    schema_version: "guild.run_wrapper_usage.v1" as const,
    state,
    reason: state === "reported" ? null : reasons.join("; ") || "host did not report usage",
    semantics: "inclusive_input_cache_subset.v1" as const,
    spawns: spawns.length,
    spawns_reported: spawns.filter((s) => s.usage !== null).length,
    ...(usage ?? {
      input_inclusive: null, output: null, cache_read_subset: null, cache_write_subset: null,
      reasoning_subset: null, cost_usd: null,
    }),
    cost_basis: usage?.cost_usd != null ? ("host_reported_estimate" as const) : ("unavailable" as const),
  };
}

/**
 * The logical run this wrapper ran under and its one immutable execution. A
 * lane child inherits the run and task; a bare run is its own logical run. Each
 * host process is one segment, pinned to the host conversation it reported.
 */
export function wrapperExecutionIdentity(
  parsed: CliArgs,
  lane: WrapperLaneIdentity | null,
  hostId: string | null,
  spawns: readonly HostRunEnvelope[],
) {
  return {
    schema_version: "guild.run_wrapper_execution_identity.v1" as const,
    logical_run_id: lane?.runId ?? guildRunId(parsed),
    execution_id: `exec-${randomUUID()}`,
    host_id: hostId,
    host_session_id: spawns[0]?.session_id ?? null,
    logical_task_id: lane?.taskId ?? null,
    attempt: lane?.attempt ?? null,
    segments: spawns.map((s, round) => ({
      round,
      host_session_id: s.session_id,
      envelope: s.envelope,
      usage_reported: s.usage !== null,
    })),
  };
}

// ---------------------------------------------------------------------------
// Host round-trip
// ---------------------------------------------------------------------------

interface RunOutcome {
  stdout: string;
  stderr: string;
  exit: number;
}

/** A successful repair must replace the invalid initial wire output downstream. */
export function streamedHostOutput(
  initial: string,
  latest: string,
  normalized: BoundedRepairResult | null,
): string {
  return normalized?.ok === true ? latest : initial;
}

/** Preserve the original task semantics while asking only for wire repair. */
export function repairRoundPrompt(originalPrompt: string, repairPrompt: string): string {
  return [
    "ORIGINAL TASK (still authoritative):",
    originalPrompt,
    "",
    "WIRE REPAIR INSTRUCTIONS:",
    repairPrompt,
  ].join("\n");
}

/**
 * Machine-readable proof that this receipt came through the versioned boundary.
 *
 * It names the boundary that answered, WHICH answer it gave, and — for a
 * successful binding — the hash of the run's one immutable capability snapshot.
 * A reader can therefore tell a bound host from a refused one without trusting
 * the surrounding fields, which is the whole point of recording it.
 */
interface HostAdapterBoundaryEvidence {
  schema_version: "guild.run_host_adapter_boundary_evidence.v1";
  boundary_version: typeof HOST_ADAPTER_BOUNDARY_SCHEMA;
  binding_schema_version: typeof HOST_RUNTIME_BINDING_SCHEMA;
  binding_result_schema_version: typeof HOST_RUNTIME_BINDING_RESULT_SCHEMA;
  adapter_contract_version: typeof HOST_ADAPTER_CONTRACT_VERSION;
  disposition: HostRuntimeBindingDisposition;
  reason_code: string | null;
  run_id: string;
  /** Canonical registry id of the REQUESTED host; null when nothing was bound. */
  host_id: string | null;
  entry_point_kind: string | null;
  event_source: string | null;
  capability_snapshot_schema: string | null;
  /** The run's ONE immutable capability snapshot, carried by hash. */
  capability_snapshot_hash: string | null;
  assertions: string[];
}

interface HostAdapterRuntimeReceipt {
  schema_version: "guild.run_host_adapter_receipt.v1";
  requested_host: string;
  /** Null unless a binding succeeded — nothing is assumed about an unbound host. */
  host: string | null;
  host_id: string | null;
  provenance: string | null;
  boundary: HostAdapterBoundaryEvidence;
  preflight: HostAdapterResult | null;
  model_params: HostAdapterResult<Record<string, unknown>> | null;
  dispatch: HostAdapterResult | null;
}

/** The run id this wrapper binds and snapshots under. */
function guildRunId(parsed: CliArgs): string {
  return parsed.record ? path.basename(parsed.record, path.extname(parsed.record)) : "guild-run-wrapper";
}

/**
 * Resolve this run's host through the public boundary.
 *
 * The real provider is the host-adapter factory; it is a parameter so a test can
 * substitute one, and so the boundary — not this caller — remains the thing that
 * decides whether the adapter it gets back may be used at all.
 */
export function bindGuildRunHostAdapter(
  parsed: CliArgs,
  provider: HostAdapterProvider = createHostAdapter,
  snapshots?: HostCapabilitySnapshotStore
): HostRuntimeBindingResult {
  return bindHostRuntimeAdapter({
    host: parsed.host,
    runId: guildRunId(parsed),
    provider,
    ...(snapshots ? { snapshots } : {}),
  });
}

/**
 * Does this successful binding actually AUTHOR a receipt for this request?
 *
 * A binding is evidence about one host in one run. Reused for another, it stops
 * being evidence and becomes a forgery that reads as proof — which is exactly
 * what a `run-a` binding minting a `run-b` receipt produced.
 *
 * Identity is compared CANONICALLY, so `claude` and `claude-code-cli` are one
 * host: an alias is a second name for the bound identity, not a second identity.
 * That is the whole line between a legitimate alias and a mix.
 */
function authoredBinding(parsed: CliArgs, result: HostRuntimeBindingResult): HostRuntimeBinding | null {
  const binding = result.binding;
  if (result.disposition !== "succeeded" || binding === null) return null;
  const requestedHostId = normalizeHostId(String(parsed.host ?? ""));
  if (requestedHostId === null || requestedHostId !== binding.host_id) return null;
  if (guildRunId(parsed) !== binding.run_id) return null;
  return binding;
}

/**
 * Build the boundary evidence block.
 *
 * Every decision-bearing field is read off the AUTHORED binding — never
 * recomputed from the parsed CLI input, which is the caller's request rather
 * than the boundary's answer. With nothing authored there is no binding to
 * quote, so those fields are null rather than filled in from somewhere else: a
 * blank is honest, a value borrowed from another run is not.
 */
function boundaryEvidence(
  parsed: CliArgs,
  result: HostRuntimeBindingResult,
  authored: HostRuntimeBinding | null
): HostAdapterBoundaryEvidence {
  // A binding that succeeded but does not author THIS request is reported as a
  // refusal, not as a success with empty fields — the disposition is the field a
  // reader trusts first, so it is the field that must carry the mismatch.
  const mixed = authored === null && result.disposition === "succeeded";
  return {
    schema_version: "guild.run_host_adapter_boundary_evidence.v1",
    boundary_version: HOST_ADAPTER_BOUNDARY_SCHEMA,
    binding_schema_version: HOST_RUNTIME_BINDING_SCHEMA,
    binding_result_schema_version: HOST_RUNTIME_BINDING_RESULT_SCHEMA,
    adapter_contract_version: HOST_ADAPTER_CONTRACT_VERSION,
    disposition: mixed ? "refused" : result.disposition,
    reason_code: mixed ? "boundary_membership_mismatch" : result.reason_code,
    // The run the BINDING was made for. Unbound, this names the run that was
    // requested and refused — it never inherits an identity from a binding.
    run_id: authored ? authored.run_id : guildRunId(parsed),
    host_id: authored ? authored.host_id : null,
    entry_point_kind: authored ? authored.entry_point.kind : null,
    event_source: authored ? authored.event_source : null,
    capability_snapshot_schema: authored ? HOST_CAPABILITY_SNAPSHOT_SCHEMA : null,
    capability_snapshot_hash: authored ? authored.snapshot.snapshot_hash : null,
    assertions: mixed
      ? [
          "the binding was created for a different host or run than this receipt",
          "no binding evidence is carried across and no adapter operation ran",
        ]
      : [...result.assertions],
  };
}

/**
 * The receipt for a binding that did NOT succeed: evidence and nothing else.
 * No adapter was reached, so no operation result can be reported — and none is
 * invented from the direct factory.
 */
export function hostAdapterRefusalReceipt(
  parsed: CliArgs,
  result: HostRuntimeBindingResult
): HostAdapterRuntimeReceipt {
  return {
    schema_version: "guild.run_host_adapter_receipt.v1",
    requested_host: parsed.host,
    host: null,
    host_id: null,
    provenance: null,
    boundary: boundaryEvidence(parsed, result, null),
    preflight: null,
    model_params: null,
    dispatch: null,
  };
}

/**
 * Build the runtime receipt FROM the binding.
 *
 * Every adapter operation below runs on `binding.adapter` — the adapter the
 * boundary verified — so a failed, unsupported or refused binding returns the
 * refusal receipt above and fails closed BEFORE preflight, model-parameter
 * resolution, or dispatch. There is deliberately no fallback to the factory:
 * silently rebuilding the adapter here would restore exactly the opt-in
 * behavior this path exists to remove.
 *
 * A successful binding is not sufficient on its own: it must be a binding for
 * THIS host and THIS run. That cross-check happens first, so a binding borrowed
 * from another run cannot reach an adapter method, let alone stamp its snapshot
 * hash onto someone else's receipt.
 */
export function hostAdapterRuntimeReceipt(
  parsed: CliArgs,
  request: WrapperRequest,
  plan: WrapperPlan,
  result: HostRuntimeBindingResult,
  childEnv: NodeJS.ProcessEnv = {}
): HostAdapterRuntimeReceipt {
  const binding = authoredBinding(parsed, result);
  const lane = childLaneIdentity(childEnv);
  if (binding === null) {
    return hostAdapterRefusalReceipt(parsed, result);
  }

  const adapter = binding.adapter;
  const runId = binding.run_id;
  return {
    schema_version: "guild.run_host_adapter_receipt.v1",
    requested_host: parsed.host,
    host: adapter.host,
    host_id: adapter.hostId,
    provenance: adapter.capabilities().provenance,
    boundary: boundaryEvidence(parsed, result, binding),
    preflight: adapter.preflight({ cwd: parsed.cwd, runId }),
    model_params: adapter.resolveModelParams({
      tier: "mid",
      params: parsed.modelParams ?? null,
    }),
    dispatch: adapter.dispatch({
      taskRun: {
        runId,
        prompt: request.prompt ?? "",
        host: parsed.host,
        cwd: parsed.cwd,
        ...(parsed.modelParams ? { modelParams: parsed.modelParams } : {}),
        command: plan.command,
        args: plan.args,
        env: plan.env,
        launch_mode: plan.launch,
        // plr-wi-15-4: dispatch sees the lane identity the spawn will carry.
        ...(lane ? { taskId: lane.taskId } : {}),
        ...(lane?.instanceId ? { taskCellInstanceId: lane.instanceId } : {}),
      },
    }),
  };
}

/** The environment the host child is spawned with. */
function childEnvFor(plan: WrapperPlan): NodeJS.ProcessEnv {
  return { ...process.env, ...plan.env };
}

/** Spawn the host with a given argv (synchronous; captures stdio). */
function spawnHost(plan: WrapperPlan, args: string[], envOverride: NodeJS.ProcessEnv = {}): RunOutcome {
  const res = spawnSync(plan.command, args, {
    cwd: plan.cwd,
    env: { ...childEnvFor(plan), ...envOverride },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.error) {
    return { stdout: res.stdout ?? "", stderr: String(res.error.message), exit: 127 };
  }
  return { stdout: res.stdout ?? "", stderr: res.stderr ?? "", exit: res.status ?? 0 };
}

/**
 * Re-spawn the host for a bounded repair round. The repair prompt REPLACES the
 * prompt positional/`-p` arg from the original argv; everything else is preserved.
 */
function rebuildArgsWithPrompt(plan: WrapperPlan, repairPrompt: string): string[] {
  const args = [...plan.args];
  // W4 D1: registry bridge — exact isClaudeCli resolves via the registry row, no literal
  // string comparison. plan.host carries a HostKind-compatible string ("claude"/"codex").
  if (isClaudeCli(plan.host as HostKind)) {
    const idx = args.lastIndexOf("-p");
    if (idx >= 0 && idx + 1 < args.length) args[idx + 1] = repairPrompt;
    else args.push("-p", repairPrompt);
  } else {
    // prompt is the last positional for codex `exec`.
    args[args.length - 1] = repairPrompt;
  }
  return args;
}

interface Backup {
  abs: string;
  /** Whether a file existed at this path before the wrapper wrote it. */
  existed: boolean;
  /** Its prior content (raw bytes, when existed). */
  prior: Buffer | null;
  /** Exactly the bytes the wrapper wrote — used to detect concurrent edits on restore. */
  wrote: Buffer;
}

/**
 * Restore (or remove) instruction files written for a run, leaving cwd as found —
 * but NEVER clobber a concurrent edit: comparison is BYTE-EXACT (Buffer.equals),
 * so a change that happens to decode equivalently is still detected. A failed
 * restore WARNS (it is best-effort cleanup and must not throw, but it is never
 * silent).
 */
function restoreInstructionFiles(backups: Backup[]): void {
  for (const b of backups) {
    try {
      let current: Buffer | null = null;
      try {
        current = fs.readFileSync(b.abs);
      } catch {
        current = null;
      }
      if (current !== null && !current.equals(b.wrote)) {
        process.stderr.write(
          `guild-run: ${b.abs} was modified during the run; leaving it in place (not restoring) to avoid clobbering a concurrent edit.\n`
        );
        continue;
      }
      if (b.existed && b.prior !== null) fs.writeFileSync(b.abs, b.prior);
      else fs.rmSync(b.abs, { force: true });
    } catch (err) {
      process.stderr.write(`guild-run: WARNING — could not restore ${b.abs}: ${String(err)}\n`);
    }
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): number {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const parsed = parseArgs(process.argv.slice(2));
  if ("error" in parsed) {
    process.stderr.write(parsed.error + "\n");
    return 1;
  }

  // `guild-run update` — wrapper-host self-update (plugin-update-lifecycle G1-ALL).
  if (parsed.update) {
    return runSelfUpdate({ pkgRoot: ownPluginRoot(__dirname), force: parsed.force });
  }

  // Offline launch notice (AC-3): one stderr line when the machine cache says
  // this package's channel has moved. Never blocks, never touches the network.
  try {
    const pkgRoot = ownPluginRoot(__dirname);
    const state = resolveInstallState(pkgRoot);
    if (state.channel !== "dev") {
      // The receipt names the host so the AC-7 row supplies the right command
      // (a file-surface package must be told install.sh --update, never
      // guild-run update); coarse wrapper mapping only without a receipt.
      const receiptHost = readReceipt(pkgRoot)?.host;
      const line = renderSignalLine(
        computeSignal({
          state,
          cache: readCache(cachePath()),
          hostKind: "wrapper",
          ...(receiptHost ? { hostId: receiptHost } : {}),
        })
      );
      if (line) process.stderr.write(`[guild-run] ${line}\n`);
    }
  } catch {
    // notice is best-effort
  }

  // MH-03 production adoption. The host is resolved through the public boundary
  // BEFORE anything else touches it: a failed, unsupported or refused binding
  // stops the run here — before the invocation plan is built, and therefore
  // before adapter preflight, model-parameter resolution, or dispatch could run.
  const binding = bindGuildRunHostAdapter(parsed);
  if (binding.disposition !== "succeeded" || binding.binding === null) {
    const refusal = hostAdapterRefusalReceipt(parsed, binding);
    process.stderr.write(
      `guild-run: host "${parsed.host}" was not bound by ${HOST_ADAPTER_BOUNDARY_SCHEMA} ` +
        `(${refusal.boundary.disposition}: ${String(refusal.boundary.reason_code)}); refusing to launch.\n`
    );
    process.stderr.write("guild-run: " + JSON.stringify({ host_adapter: refusal }) + "\n");
    return 1;
  }

  const request: WrapperRequest = {
    host: parsed.host,
    mode: parsed.mode,
    cwd: parsed.cwd,
    writableRoots: parsed.writableRoots,
  };
  if (parsed.bootstrap !== undefined) request.bootstrap = parsed.bootstrap;
  if (parsed.prompt !== undefined) request.prompt = parsed.prompt;
  if (parsed.contract !== undefined) request.structuredOutput = { wire_schema_version: parsed.contract };
  if (parsed.resume !== undefined) request.resume = { sessionId: parsed.resume };
  if (parsed.modelParams !== undefined) request.modelParams = parsed.modelParams;

  let plan: WrapperPlan;
  try {
    plan = planWrapperInvocation(request);
  } catch (err) {
    process.stderr.write(String(err instanceof Error ? err.message : err) + "\n");
    return 1;
  }

  const hostAdapter = hostAdapterRuntimeReceipt(parsed, request, plan, binding, childEnvFor(plan));

  // The receipt must be AUTHORED by the binding obtained above. Production binds
  // and mints from one `parsed`, so these cannot currently disagree — gating the
  // plan on the receipt's own disposition anyway is what makes "an unauthored
  // receipt never reaches stdout" a property of the code rather than of the
  // current call site.
  if (hostAdapter.boundary.disposition !== "succeeded") {
    process.stderr.write(
      `guild-run: host "${parsed.host}" receipt was not authored by ${HOST_ADAPTER_BOUNDARY_SCHEMA} ` +
        `(${hostAdapter.boundary.disposition}: ${String(hostAdapter.boundary.reason_code)}); refusing to launch.\n`
    );
    process.stderr.write("guild-run: " + JSON.stringify({ host_adapter: hostAdapter }) + "\n");
    return 1;
  }

  if (parsed.dryRun) {
    process.stdout.write(JSON.stringify({ ...plan, host_adapter: hostAdapter }, null, 2) + "\n");
    return 0;
  }

  // plr-wi-15-4: a child that inherits lane identity is admitted (one-shot) or
  // never spawned. Before any instruction file is written.
  let lane: WrapperLaneIdentity | null;
  try {
    lane = admitWrapperLaunch(childEnvFor(plan), plan.cwd);
  } catch (err) {
    process.stderr.write(`guild-run: ${err instanceof Error ? err.message : String(err)}\n`);
    return 1;
  }

  // Write instruction files (e.g. Codex AGENTS.md) before launch — NON-DESTRUCTIVELY.
  // Any pre-existing file at the target path is preserved and restored after the
  // run (the wrapper must never silently clobber the user's working-dir files).
  const backups: Backup[] = [];
  for (const f of plan.bootstrap.files) {
    const abs = path.isAbsolute(f.path) ? f.path : path.join(plan.cwd, f.path);
    const wrote = Buffer.from(f.content, "utf8");
    let existed = false;
    let prior: Buffer | null = null;
    try {
      prior = fs.readFileSync(abs);
      existed = true;
    } catch (err) {
      // ONLY a genuine absence (ENOENT) is "no prior file". An existing-but-
      // unreadable file (EACCES/EISDIR/…) must NOT be silently overwritten —
      // abort and roll back.
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        process.stderr.write(
          `guild-run: instruction-file target ${abs} exists but is unreadable (${(err as NodeJS.ErrnoException).code}); refusing to overwrite.\n`
        );
        restoreInstructionFiles(backups);
        return 1;
      }
      existed = false;
    }
    try {
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, wrote);
      backups.push({ abs, existed, prior, wrote });
    } catch (err) {
      process.stderr.write(`guild-run: cannot write instruction file ${abs}: ${String(err)}\n`);
      // Roll back anything already written before bailing.
      restoreInstructionFiles(backups);
      return 1;
    }
  }

  let initial: RunOutcome;
  let initialText = "";
  // One entry per host process: the initial run plus each repair round.
  const spawns: HostRunEnvelope[] = [];
  const spawnText = (out: RunOutcome): string => {
    const env = parseHostRunEnvelope(plan.envelope, out.stdout);
    spawns.push(env);
    return env.text;
  };
  let latestStructuredStdout = "";
  let normalized: BoundedRepairResult | null = null;
  let repairRefusal: string | null = null;
  let repairsStarted = 0;
  try {
    initial = spawnHost(plan, plan.args);
    initialText = spawnText(initial);
    latestStructuredStdout = initialText;
    if (parsed.contract) {
      const contract = parsed.contract;
      try {
        normalized = normalizeWithRepair(
          initialText,
          contract,
          (repairPrompt) => {
            // Each repair process is its own admission, or no process at all.
            let envOverride: NodeJS.ProcessEnv = {};
            if (lane !== null) {
              const next = admitWrapperRelaunch(lane, plan.cwd, `repair: result invalid against ${contract}`);
              lane = next.lane;
              envOverride = next.env;
            }
            repairsStarted++;
            latestStructuredStdout = spawnText(spawnHost(
              plan,
              rebuildArgsWithPrompt(plan, repairRoundPrompt(plan.prompt, repairPrompt)),
              envOverride,
            ));
            return latestStructuredStdout;
          },
          { maxRounds: parsed.maxRepair }
        );
      } catch (err) {
        if (!(err instanceof IsolatedSpawnRefused)) throw err;
        repairRefusal = err.message;
        normalized = {
          ok: false,
          wire_schema_version: contract,
          value: null,
          errors: [`fail-closed: repair stopped after ${repairsStarted} round(s); ${err.message}`],
          rounds_used: repairsStarted,
          failed_closed: true,
        };
      }
    }
  } finally {
    restoreInstructionFiles(backups);
  }
  const sessionId = spawns[0]?.session_id ?? extractSessionId(initialText);
  const receiptPaths = extractReceiptPaths(initialText);
  const usage = wrapperUsageRecord(spawns);
  const executionIdentity = wrapperExecutionIdentity(parsed, lane, hostAdapter.host_id, spawns);

  const record = {
    schema_version: "guild.run_wrapper_record.v1",
    host: plan.host,
    command: plan.command,
    args: plan.args,
    cwd: plan.cwd,
    launch_mode: plan.launch,
    bootstrap_method: plan.bootstrap.method,
    host_adapter: hostAdapter,
    session_id: sessionId,
    execution_identity: executionIdentity,
    usage,
    exit: initial.exit,
    receipt_paths: receiptPaths,
    contract: parsed.contract ?? null,
    normalized: normalized
      ? {
          ok: normalized.ok,
          wire_schema_version: normalized.wire_schema_version,
          rounds_used: normalized.rounds_used,
          failed_closed: normalized.failed_closed,
          errors: normalized.errors,
        }
      : null,
    repair_refusal: repairRefusal,
  };

  if (parsed.record) {
    try {
      fs.mkdirSync(path.dirname(parsed.record), { recursive: true });
      fs.writeFileSync(parsed.record, JSON.stringify(record, null, 2) + "\n");
    } catch (err) {
      process.stderr.write(`guild-run: cannot write record ${parsed.record}: ${String(err)}\n`);
    }
  }

  // Stream the host's own output through, then the wrapper record on stderr.
  process.stdout.write(streamedHostOutput(initialText, latestStructuredStdout, normalized));
  if (initial.stderr) process.stderr.write(initial.stderr);
  // JSON mode carries some host failures only in stdout; keep them visible.
  for (const [round, s] of spawns.entries()) {
    if (s.error !== null) process.stderr.write(`guild-run: host error (round ${round}): ${s.error}\n`);
  }
  process.stderr.write("guild-run: " + JSON.stringify(record) + "\n");

  if (initial.exit !== 0) return 3;
  if (normalized && !normalized.ok) return 2; // fail-closed: invalid result after bounded repair.
  return 0;
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (isSessionVerb(argv)) {
    const r = runSessionVerb(argv);
    process.stdout.write(r.stdout);
    process.stderr.write(r.stderr);
    process.exit(r.code);
  }
  process.exit(main());
}
