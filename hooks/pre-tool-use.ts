#!/usr/bin/env -S npx tsx
/**
 * hooks/pre-tool-use.ts
 *
 * Event:   PreToolUse
 * Purpose: Per architect's audit (`benchmark/plans/v1.4-claude-plugin-surface-audit.md`
 *          §"Tool-call pre/post pairing"), capture pre-tool-use sidecar
 *          entries that PostToolUse joins to compute latency_ms +
 *          status. Sidecar entry shape (4-tuple correlation key):
 *
 *            { run_id, lane_id?, tool, ts_pre, command_redacted, call_id? }
 *
 *          This handler is a thin shim over T3c's
 *          `appendSidecarPre()` API — it does NOT reimplement the
 *          sidecar writer or the lock primitive. T3c's
 *          `benchmark/src/log-jsonl.ts` owns those.
 *
 * Stdin:   JSON — Claude Code PreToolUse hook payload.
 * Stdout:  Silent (Claude Code may consume it).
 * Stderr:  Diagnostic warnings only (telemetry must not block).
 * Exit:    Always 0 — telemetry failures must not block tool execution.
 *
 * Run-id resolution: process.env.GUILD_RUN_ID (set by orchestrator).
 *   - Unset → log a warn: line to stderr and return early. The
 *     orchestrator only sets this for tracked /guild lifecycle runs;
 *     hosts running outside that contract see a clean fall-through.
 *
 * runDir resolution:
 *   1. process.env.GUILD_RUN_DIR — the runner sets this when it knows
 *      the run dir absolute path (T3a-T3d wave invariant).
 *   2. process.env.GUILD_CWD     — fallback to consuming-repo root.
 *   3. process.cwd()             — final fallback.
 *   The handler computes <runDir>/.guild/runs/<run-id>/ if no
 *   GUILD_RUN_DIR was set; this matches the existing
 *   capture-telemetry.ts convention.
 *
 * Lane-id resolution: process.env.GUILD_LANE_ID (set by the
 * specialist-dispatch wrapper). Optional — orchestrator-side
 * tool calls have no lane.
 */

import { defineHook, hookExit } from "./lib/hook-io.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { resolveGuildRoot } from "./lib/guild-root.js";
import { readScalarField } from "../scripts/lib/frontmatter";

import {
  appendSidecarPre,
  isSafeLaneId,
  isSafeRunId,
  type SidecarPreEntry,
  TOOL_CALL_TOOL_VALUES,
  type ToolCallTool,
} from "./lib/v1.4/log-jsonl.js";

// ── v2 security ADR (hook-side): capability-scope enforcement, security-event
// log, and MCP description hash-pin. Schema/settings bound BY POINTER — see
// each lib header. (ADR: v2-security-and-untrusted-content (workspace wiki))
import { readSecurityConfig, resolveRunAutonomyMode } from "./lib/security/config.js";
// HK-06: bus surface — approval_request writes go through scrubbedWrite.
import { scrubbedWrite } from "./lib/security/scrubbed-write.js";
import { closedRunWriteTarget, type ClosedRunWrite } from "./lib/security/closed-run-guard.js";
import {
  appendSecurityEvent,
  buildSecurityEvent,
  resolveHostResolution,
  resolveRunDir,
  type SecurityEventInput,
} from "./lib/security/events.js";
// ISSUE #94: the manifest-absent fallback for `pre_tool_use_ask` reads the same
// capability rows the manifest is rendered from — see hostSupportsPreToolUseAsk.
import { HOST_REGISTRY_ROWS } from "../src/domains/config/index.js";
import { authorizeProjectedToolCall } from "../src/domains/dispatch";
import {
  ingestPauseBlocking,
  readIngestPause,
  toolApprovalWriteDenial,
  verifyToolApproval,
  type IngestPauseEntry,
} from "../src/domains/security";
import { LAYOUT_3_ACTIVATION, layout3Active, type LayoutActivation } from "../src/domains/state";
import { findCapability, toolDirOf } from "../src/domains/teams";
import {
  effectiveBypassPolicy,
  readScopeContext,
  readScopeFile,
  resolveScopeDecision,
} from "./lib/security/enforce.js";
import * as crypto from "node:crypto";
import {
  isMcpTool,
  verifyMcpDescription,
  effectivePins,
  shippedPinFor,
  isWellFormedShippedPins,
  GUILD_MCP_SERVER_IDS,
  binaryVouchesForDescription,
  type ShippedMcpPins,
  type ShippedPinFailure,
} from "./lib/security/mcp-hash-pin.js";
import {
  describeViolation,
  dispatchViolations,
  resolveDispatchAttribution,
} from "./lib/dispatch-attribution.js";
// #56 backend-degradation detector — dispatch.md's "refuse-don't-fallback" prose
// as code. Extends the #58 attribution above with the lane-brief signature and
// the resolved-backend / tmux facts. See lib/backend-degradation.ts header.
import {
  appendBackendDegradationEvent,
  AUTO_AGENT_MODE,
  BACKEND_DEGRADATION_EVENT,
  buildAllowMessage,
  buildBackendDegradationEvent,
  buildDenyMessage,
  classifyLaneEvidence,
  dispatchAssertsRunId,
  isGuildLaneDispatch,
  resolveBlockUnmarkedFromSnapshot,
  isLeadProcess,
  isOverrideEngaged,
  isRunFresh,
  readRunSettingsSnapshot,
  resolveBackendDegradation,
  resolveTeamSubstrate,
  type RunIdSource,
  TEAM_AGENT_MODE,
} from "./lib/backend-degradation.js";
// #60 tier-scoring guard — execute-plan's "the Agent `model` param is the only
// tiering lever, and it is REQUIRED" prose as code, plus the SKILL.md:113
// dispatch line as a run-record receipt. See lib/tier-dispatch.ts header.
import {
  appendTierDispatchEvent,
  buildDenyMessage as buildTierDenyMessage,
  buildRecordMessage as buildTierRecordMessage,
  buildTierDispatchEvent,
  isUntieredOverrideEngaged,
  readConfiguredTierModels,
  resolveTierDispatch,
  TIER_DISPATCH_EVENT,
} from "./lib/tier-dispatch.js";
import { redactField as redactTierField } from "./lib/v1.4/redact-log.js";
import { genSpanId, writePayloadSidecar } from "./lib/trace-v2.js";
import { applySecretsPolicy, resolveTelemetryField } from "./lib/security/secrets.js";
import { authorizeHookWrite } from "./lib/hook-binding.js";
// G5(d) — per-tool lifecycle bound (v23x-deferred-followups rf-wi-05, origin
// oir-wi-59). See lib/tool-turn-bound.ts header for the full mechanism.
import { evaluateToolTurnBound, buildToolTurnAskReason } from "./lib/tool-turn-bound.js";
// L5a: host-neutral hook payload + Claude emitter. PreToolUsePayload is now the
// shared `GuildHookEvent`; for Claude the emitter mapping is the identity, so the
// PreToolUse security behavior is preserved byte-for-byte.
import {
  emitClaudeHookEvent,
  readHookStdin,
  type GuildHookEvent,
} from "./lib/guild-hook-event.js";
import { evaluateCompatibilitySkillUse } from "./lib/compatibility-skill-guard.js";
import { runDirOverride } from "./lib/run-dir-override.js";
import { laneWikiWriteTarget, wikiDirectWriteTarget } from "./lib/security/lane-wiki-guard.js";
import { BINDING_GUARD_LIMITS, laneBindingPathTarget } from "./lib/security/binding-path-guard.js";
import { createGuildStorage } from "../src/domains/state";
import {
  describeProseRefusal,
  evaluateProseContent,
  hookToolUseId,
  proposedWriteContent,
  proseFileLabel,
  proseSnapshotKey,
  proseTargetSurface,
  PROSE_SNAPSHOT_SEGMENT,
  PROSE_WRITE_TOOLS,
  recordProseSnapshot,
} from "../src/domains/security";
import { durableGuildDir } from "../src/domains/state";
import { ensureStorageLayout } from "../scripts/lib/state/ensure-storage-layout.js";
import {
  emitTraceEvent,
  makeAnalysisTraceEvent,
  toolDenialSignature,
  type ToolDenialCause,
} from "../src/domains/telemetry/index.js";
import { resolveLaneAttribution } from "./lib/lane-attribution.js";

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Render a tool_input payload as a single redaction-friendly command
 * string. The redaction itself happens inside T3c's appendEvent() via
 * `redactEventFields`; here we just produce a stable single-line
 * representation the writer can pass through redaction.
 */
function renderCommand(toolName: string, toolInput: unknown): string {
  if (toolInput === undefined || toolInput === null) return toolName;
  if (typeof toolInput === "string") return `${toolName} ${toolInput}`;
  try {
    return `${toolName} ${JSON.stringify(toolInput)}`;
  } catch {
    return toolName;
  }
}

/**
 * The closed `tool_call.tool` enum is the source of truth. If the
 * incoming tool_name isn't in the enum, fall through silently (we'd
 * write an entry that the validator would reject downstream).
 */
function isKnownTool(name: string | undefined): name is ToolCallTool {
  if (typeof name !== "string") return false;
  return (TOOL_CALL_TOOL_VALUES as readonly string[]).includes(name);
}

function readCurrentRunId(cwd: string): string | undefined {
  const sentinelPath = path.join(durableGuildDir(resolveGuildRoot(cwd)), "runs", "current-run-id");
  try {
    const value = fs.readFileSync(sentinelPath, "utf8").trim();
    return value.length > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

function resolveRunId(cwd: string): string | undefined {
  const envRunId = process.env["GUILD_RUN_ID"];
  if (typeof envRunId === "string" && envRunId.length > 0) return envRunId;
  return readCurrentRunId(cwd);
}

// ── G04 R2: agent_prompt_sent at the subagent dispatch ─────────────────────

/**
 * Record the prompt leg of an allowed `Agent` dispatch. Run identity is the
 * verified binding only (same as capture-telemetry). The event carries a
 * prompt digest; the prompt itself lands only in the secrets-redacted payload
 * sidecar. An untasked dispatch is keyed by its own span id. Never throws.
 */
function traceAgentPromptSent(payload: GuildHookEvent, cwd: string): void {
  try {
    const root = resolveGuildRoot(cwd);
    const auth = authorizeHookWrite(root);
    if (auth.ok === false) return;
    const runId = auth.run_id;
    // The destination is the verified run only — never a GUILD_RUN_DIR override,
    // which could point the write at a run this binding does not authorize.
    const runDir = path.join(durableGuildDir(root), "runs", runId);
    const ti = (payload.tool_input ?? {}) as Record<string, unknown>;
    const prompt = typeof ti["prompt"] === "string" ? ti["prompt"] : "";
    const actorId = signatureToken(typeof ti["subagent_type"] === "string" ? ti["subagent_type"] : "agent");
    const ts = new Date().toISOString();
    const spanId = genSpanId(runId, "agent_prompt_sent", ts, actorId);
    const parentSpanId = process.env["GUILD_PARENT_SPAN_ID"] || undefined;
    // Allowlisted fields only: the dispatch `env` (binding refs, credentials)
    // never enters the sidecar, because value-only redaction loses key context.
    const body: Record<string, unknown> = { tool: "Agent" };
    for (const key of ["subagent_type", "description", "prompt", "model"]) {
      if (typeof ti[key] === "string") body[key] = ti[key];
    }
    const secPolicy = readSecurityConfig(cwd).secrets_policy;
    // fail_mode_telemetry: a failed custom pattern under "closed" writes no
    // sidecar at all; "open" keeps the built-in-redacted body and warns.
    const scrub = resolveTelemetryField(applySecretsPolicy(JSON.stringify(body), secPolicy), secPolicy);
    if (scrub.warn) {
      process.stderr.write(`warn: [pre-tool-use] agent_prompt_sent scrub degraded (fail_mode_telemetry=${secPolicy.fail_mode_telemetry}).\n`);
    }
    const payloadRef = scrub.value === undefined ? undefined : writePayloadSidecar(
      runDir,
      spanId,
      {
        runId,
        spanId,
        eventType: "agent_prompt_sent",
        ts,
        actorId,
        parentSpanId,
        body,
      },
      (v: string) => applySecretsPolicy(v, secPolicy).value,
    );
    const taskId =
      resolveDispatchAttribution(payload.tool_input)?.taskId || process.env["GUILD_TASK_ID"] || spanId;
    emitTraceEvent(
      makeAnalysisTraceEvent({
        ts,
        run_id: runId,
        lane_id: resolveLaneAttribution() ?? "",
        event_class: "agent_prompt_sent",
        actor_type: "agent",
        actor_id: actorId,
        span_id: spanId,
        parent_span_id: parentSpanId,
        phase: process.env["GUILD_PHASE"] || undefined,
        task_id: taskId,
        prompt_hash: crypto.createHash("sha256").update(prompt).digest("hex").slice(0, 16),
        payload_ref: payloadRef,
        redaction: payloadRef ? "redacted" : "omitted",
        status: "ok",
        config_snapshot_ref: fs.existsSync(path.join(runDir, "plugin-config-snapshot.json"))
          ? "plugin-config-snapshot.json"
          : undefined,
      }),
      runDir,
    );
  } catch {
    /* telemetry must never block a dispatch */
  }
}

// ── B01H: tool_call_denied at the permission decision ──────────────────────

/**
 * Why a deny was emitted. A permission refusal is never proof that Guild lacks
 * a tool, so the three stay distinct and map onto the closed denial causes.
 */
type DenialReason = "permission_denied" | "unsupported_tool" | "unavailable_observation";
const DENIAL_CAUSE: Readonly<Record<DenialReason, ToolDenialCause>> = {
  permission_denied: "policy",
  unsupported_tool: "capability_absent",
  unavailable_observation: "host_unavailable",
};

const signatureToken = (value: string): string =>
  value.replace(/[^A-Za-z0-9_.-]+/g, "_").slice(0, 80) || "unknown";

/** `run_id` of a regular-file run record, else undefined (never reads a special file). */
function recordedRunId(recordPath: string): string | undefined {
  try {
    if (!fs.lstatSync(recordPath).isFile()) return undefined;
    return readScalarField(fs.readFileSync(recordPath, "utf8"), "run_id");
  } catch {
    return undefined;
  }
}

/** Absent, or a real dir/regular file: never a FIFO, socket, device, or symlink. */
function isPlainWriteTarget(target: string): boolean {
  try {
    const st = fs.lstatSync(target);
    return st.isFile() || st.isDirectory();
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "ENOENT";
  }
}

/**
 * Record a deny the hook has ALREADY written to stdout. Called after the
 * decision so a trace failure can never suppress or alter it, and never
 * throws. Run identity is the binding env only (C2: the sentinel never
 * authorizes a runtime write); no run, an unsafe id, or an id with no run
 * record leaves the denial unobservable rather than inventing a run tree.
 * The row carries the tool and gate only: no command, content, or prompt.
 */
function traceToolDenial(
  payload: GuildHookEvent,
  cwd: string,
  gate: string,
  reason: DenialReason,
): void {
  try {
    const runId = process.env["GUILD_RUN_ID"];
    if (typeof runId !== "string" || runId.length === 0 || !isSafeRunId(runId)) {
      process.stderr.write(`warn: [pre-tool-use] tool_call_denied unobservable (no bound run): ${gate}\n`);
      return;
    }
    const runDir = runDirOverride() ?? path.join(durableGuildDir(resolveGuildRoot(cwd)), "runs", runId);
    // The run RECORD, not the dir: an earlier security-event append may already
    // have created the dir for an id that names no run. The record must name
    // THIS run, so an override pointing at run B never takes run A's denial.
    if (recordedRunId(path.join(runDir, "run.yaml")) !== runId) {
      process.stderr.write(`warn: [pre-tool-use] tool_call_denied unobservable (no matching run record): ${gate}\n`);
      return;
    }
    // The write is synchronous and runs after the decision: a FIFO, socket, or
    // symlink at the log path would block or redirect it, so only a regular
    // file (or nothing yet) is ever written.
    if (!isPlainWriteTarget(path.join(runDir, "logs")) || !isPlainWriteTarget(path.join(runDir, "logs", "v1.4-events.jsonl"))) {
      process.stderr.write(`warn: [pre-tool-use] tool_call_denied unobservable (unsafe log target): ${gate}\n`);
      return;
    }
    const tool = signatureToken(payload.tool_name ?? "");
    const laneId = resolveLaneAttribution();
    const ts = new Date().toISOString();
    emitTraceEvent(
      makeAnalysisTraceEvent({
        ts,
        run_id: runId,
        lane_id: laneId ?? "",
        event_class: "tool_call_denied",
        actor_type: "tool",
        actor_id: tool,
        status: "denied",
        span_id: genSpanId(runId, `tool_call_denied:${gate}`, ts, laneId ?? "main"),
        parent_span_id: process.env["GUILD_PARENT_SPAN_ID"] || undefined,
        phase: process.env["GUILD_PHASE"] || undefined,
        task_id: process.env["GUILD_TASK_ID"] || undefined,
        redaction: "omitted",
        signature: toolDenialSignature(DENIAL_CAUSE[reason], tool, signatureToken(gate)),
        config_snapshot_ref: fs.existsSync(path.join(runDir, "plugin-config-snapshot.json"))
          ? "plugin-config-snapshot.json"
          : undefined,
      }),
      runDir,
    );
  } catch (err) {
    process.stderr.write(
      `warn: [pre-tool-use] tool_call_denied trace failed (decision unchanged): ${
        err instanceof Error ? err.message : String(err)
      }\n`,
    );
  }
}

// ── HK-07: host-capability reader + approval_request writer ────────────────
//
// Implements docs/v2/security.html §enforcement degradation path:
//   host lacks PreToolUse ask  →  write approval_request to file bus
//                                  + record permission_mode: degraded
//   host supports PreToolUse ask  →  normal ask decision (unchanged behavior)
//
// The capability manifest is written at SessionStart by bootstrap.sh →
// scripts/write-host-capability.ts (RE-5). We read it best-effort. An ABSENT
// manifest no longer means "assume ask works" unconditionally — see
// hostSupportsPreToolUseAsk, which falls back to the registry capability row for
// the narrow set of hosts that have a real refusal primitive and no ask (today:
// codex-cli only). Every other host keeps the historical ask path.

/** Shape of tool_support in the guild.host_capability.v1 manifest (HK-07 slice). */
interface HostToolSupport {
  pre_tool_use_ask?: boolean;
}
interface HostCapabilitySlice {
  host_id?: string;
  host_kind?: string;
  tool_support?: HostToolSupport;
}

/**
 * Read the host capability manifest for the current host. Returns null when
 * the manifest cannot be read (missing file, bad JSON) — callers treat null
 * as "capabilities unknown; assume ask is supported" (safe fallback).
 *
 * Manifest path: <cwd>/.guild/hosts/<host-id>/capability.json where host-id
 * resolves through the same registry-id resolver used by security events.
 * Legacy family dirs (`claude`, `codex`, etc.) are also tried for compatibility.
 */
function readHostCapability(cwd: string): HostCapabilitySlice | null {
  const addCandidate = (out: string[], value: string | undefined): void => {
    const v = (value ?? "").trim();
    if (v.length > 0 && !out.includes(v)) out.push(v);
  };

  const hostRes = resolveHostResolution(process.env);
  const rawHost = (process.env["GUILD_HOST"] ?? "").trim().toLowerCase();
  const candidates: string[] = [];
  addCandidate(candidates, hostRes.id);
  addCandidate(candidates, process.env["GUILD_HOST_ID"]);
  addCandidate(candidates, rawHost);
  const legacyByRegistry: Record<string, string> = {
    "claude-code-cli": "claude",
    "codex-cli": "codex",
    "pi-cli": "pi",
    "antigravity-cli": "antigravity-2",
    "claude-code-app": "claude-code-desktop",
  };
  addCandidate(candidates, legacyByRegistry[hostRes.id]);

  for (const hostId of candidates) {
    try {
      const manifestPath = path.join(durableGuildDir(resolveGuildRoot(cwd)), "hosts", hostId, "capability.json");
      const raw = fs.readFileSync(manifestPath, "utf8");
      return JSON.parse(raw) as HostCapabilitySlice;
    } catch {
      // Try the next compatibility candidate.
    }
  }
  return null; // absent or unreadable manifest — safe fallback
}

/**
 * ISSUE #94 — does the RESOLVED host have a native PreToolUse `ask` primitive?
 *
 * The manifest is authoritative when present. When it is ABSENT the old answer
 * was an unconditional "assume ask works", which is a safe fallback only on a
 * host that actually HAS ask. On Codex it is not safe: codex accepts `deny` but
 * has no `ask` decision at all, and its SessionStart wiring runs `update-check`,
 * not the bootstrap that writes the manifest — so a codex pane hit the fallback
 * every time and Guild emitted an `ask` codex cannot honour. The gate looked
 * armed and enforced nothing.
 *
 * So the manifest-absent branch falls back to the registry capability row — the
 * same `guild.host_capabilities.v1` source the manifest is rendered from.
 *
 * THE FALLBACK IS DELIBERATELY NARROW. `ask_mode === null` alone is NOT the
 * test: almost every non-Claude row carries it, including rows that also declare
 * `hooks.pre_tool_use:false` and `permissions.deny:false` — hosts with no
 * PreToolUse layer at all. Degrading those to `deny` would substitute an
 * unenforceable decision for a merely-imperfect one on a dozen hosts nobody has
 * verified. So the fallback fires ONLY where the row proves a USABLE deny
 * primitive: a PreToolUse hook exists, deny is honoured, and there is no ask.
 * Today exactly one row qualifies — codex-cli, confirmed on-box in issue #94.
 * Everything else (and every unknown host id) keeps the historical assume-ask.
 */
function hostSupportsPreToolUseAsk(cwd: string): boolean {
  const fromManifest = readHostCapability(cwd)?.tool_support?.pre_tool_use_ask;
  if (typeof fromManifest === "boolean") return fromManifest;
  const hostId = resolveHostResolution(process.env).id;
  const caps = (HOST_REGISTRY_ROWS as Record<string, (typeof HOST_REGISTRY_ROWS)[keyof typeof HOST_REGISTRY_ROWS] | undefined>)[hostId]?.capabilities;
  if (caps === undefined) return true;
  const hasUsableDeny =
    caps.hooks.pre_tool_use === true &&
    caps.permissions.deny === true &&
    caps.permissions.ask_mode === null;
  return !hasUsableDeny;
}

/**
 * Write a guild.approval_request.v1 file to the agent-bus approvals directory.
 * This is the file-bus mechanism used when the host lacks a native ask primitive
 * (permission_mode: degraded). Best-effort — a write failure is logged to stderr
 * but never changes the gate decision.
 *
 * Sink: <runDir>/agent-bus/approvals/<iso-id>.json
 */
function writeApprovalRequest(
  runDir: string,
  opts: {
    runId: string;
    laneId?: string;
    tool: string;
    detail: string;
    dispatchRung?: string;
  },
): void {
  try {
    const approvalDir = path.join(runDir, "agent-bus", "approvals");
    const ts = new Date().toISOString();
    // Deterministic file name: <ts-safe>-<tool>.json
    const safeTs = ts.replace(/[:.]/g, "-");
    const fileName = `${safeTs}-${opts.tool.toLowerCase()}.json`;
    const record: Record<string, unknown> = {
      schema_version: "guild.approval_request.v1",
      ts,
      run_id: opts.runId,
      tool: opts.tool,
      reason: opts.detail,
      permission_mode: "degraded",
    };
    if (opts.laneId) record["lane_id"] = opts.laneId;
    if (opts.dispatchRung) record["dispatch_rung"] = opts.dispatchRung;
    // HK-06 (bus surface): route through scrubbedWrite so secrets in the
    // approval_request content (e.g. leaked into the reason string) are
    // scrubbed before the file lands. scrubbedWrite handles mkdirSync.
    const content = JSON.stringify(record, null, 2) + "\n";
    scrubbedWrite(path.join(approvalDir, fileName), content, {
      surface: "bus",
      runDir,
      runId: opts.runId,
      laneId: opts.laneId,
    });
  } catch (err) {
    process.stderr.write(
      `warn: [pre-tool-use] approval_request write failed: ${
        err instanceof Error ? err.message : String(err)
      }\n`,
    );
  }
}

// ── Guild-owned-file boundary guard (P5-boundary-001) ──────────────────────
//
// Behavioral contract: docs/knowledge/implementation/phases/
//   P5-boundary-config-tracking.md §#boundary-guard-spec (P5-boundary-001).
// This is the ADDITIVE enforcer of the `.guild/` ownership map
// (P1-ownership-001). It NEVER writes — it only surfaces the EXISTING
// always-ask channel (the Claude Code PreToolUse permission prompt) when a
// Guild-signed artifact would land OUTSIDE the consuming repo's `.guild/`.
// No new gate, no new prompt copy. Disabling `hasGuildSignature` reverts to
// current always-ask-only behavior (risk_rollback).

/**
 * Signature predicate — a pure content check. A payload is Guild-owned iff
 * its content carries ANY ONE of the 3 markers, each anchored to the
 * registered `guild.<ns>.v<n>` namespace (kind set is owned by
 * P1-contracts-001 / contract-map.md — schemas are NOT enumerated here):
 *
 *   1. a frontmatter `type:` key co-occurring with a guild.* kind token, OR
 *   2. a `schema_version:` value in the guild.* namespace, OR
 *   3. a `task_run`-declared artifact kind in the guild.* namespace.
 *
 * Anchoring every marker to the guild.* token keeps the no-false-positive
 * rule intact: an ordinary project/code edit carries no guild.* token and
 * passes untouched (no prompt).
 */
const GUILD_NS_TOKEN = /guild\.[A-Za-z0-9_]+\.v\d+/;

function hasGuildSignature(content: string): boolean {
  if (typeof content !== "string" || content.length === 0) return false;
  // Marker 2 — schema_version: guild.<ns>.vN (primary; VC-O4 T1).
  if (/^\s*schema_version:\s*["']?guild\.[A-Za-z0-9_]+\.v\d+/m.test(content)) {
    return true;
  }
  // Marker 1 — YAML frontmatter `type:` declaring a Guild artifact kind:
  // a frontmatter block with a `type:` key AND a guild.* kind token present.
  if (
    /^---\s*$/m.test(content) &&
    /^\s*type:\s*\S/m.test(content) &&
    GUILD_NS_TOKEN.test(content)
  ) {
    return true;
  }
  // Marker 3 — a task_run-declared artifact kind in the guild.* namespace.
  if (/task_run/.test(content) && GUILD_NS_TOKEN.test(content)) {
    return true;
  }
  return false;
}

/**
 * Path-resolution rule. The target is IN-BOUNDS iff it resolves inside the
 * consuming repo's `.guild/` (any `.guild` path segment). This naturally and
 * explicitly carves the proposed/ staging dirs
 * (`.guild/agents/proposed/<role>.md`, `.guild/skills/proposed-<role>-*`)
 * in-bounds — they are Guild-owned staging INSIDE `.guild/`. Everything else,
 * INCLUDING the plugin install dir (plugin-static, never runtime-written), is
 * out-of-bounds.
 */
function isInsideGuildDir(absPath: string): boolean {
  return path.resolve(absPath).split(path.sep).includes(".guild");
}

interface GuardToolInput {
  file_path?: unknown;
  content?: unknown;
  new_string?: unknown;
  edits?: unknown;
}

/**
 * HK-07 degrade context threaded into the boundary guard so BOTH ask-emitting
 * paths (gate-routed + boundary-guard) go through the same degrade check.
 * All fields are optional: absent = no degrade context available (safe fallback).
 */
interface BoundaryDegradeCtx {
  hostSupportsAsk: boolean;
  runId: string | undefined;
  runDir: string | undefined;
  laneId: string | undefined;
  dispatchRung: string | undefined;
}

/**
 * The guard. Returns true iff it handled the event (caller then returns without
 * writing telemetry, keeping stdout = exactly the decision JSON).
 *
 * When `ctx.hostSupportsAsk` is false the guard degrades its always-ask to the
 * file-bus approval_request path (HK-07) exactly as the gate-routed path does:
 *   1. Writes guild.approval_request.v1 (when runId is resolvable)
 *   2. Logs a `capability_scope_degrade` security event (when runId is resolvable)
 *   3. Emits `permissionDecision: "deny"` — NEVER bare `ask` on a host that
 *      cannot honor it.
 */
function runBoundaryGuard(
  payload: GuildHookEvent,
  cwd: string,
  ctx?: BoundaryDegradeCtx,
): boolean {
  const tool = payload.tool_name;
  if (tool !== "Write" && tool !== "Edit" && tool !== "MultiEdit") {
    return false;
  }
  const ti = payload.tool_input as GuardToolInput | undefined;
  if (ti === undefined || ti === null || typeof ti !== "object") return false;
  const filePath = typeof ti.file_path === "string" ? ti.file_path : undefined;
  if (filePath === undefined || filePath.length === 0) return false;

  // Gather the candidate written content across Write/Edit/MultiEdit shapes.
  let content = "";
  if (typeof ti.content === "string") content += ti.content;
  if (typeof ti.new_string === "string") content += `\n${ti.new_string}`;
  if (Array.isArray(ti.edits)) {
    for (const e of ti.edits) {
      if (
        e !== null &&
        typeof e === "object" &&
        typeof (e as { new_string?: unknown }).new_string === "string"
      ) {
        content += `\n${(e as { new_string: string }).new_string}`;
      }
    }
  }

  // No-false-positive rule: no Guild signature ⇒ pass untouched, no prompt.
  if (!hasGuildSignature(content)) return false;

  const abs = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(cwd, filePath);

  // In-bounds (incl. the enumerated proposed/ staging carve-out) ⇒ no prompt.
  if (isInsideGuildDir(abs)) return false;

  // Signature ∧ resolves-outside(.guild/) → gate.
  const guardReason =
    `Guild-owned-file boundary (P5-boundary-001): a Guild-signed ` +
    `artifact would be written OUTSIDE the consuming repo's .guild/ ` +
    `(${abs}). Guild-owned files belong under .guild/ (or .guild/` +
    `agents/proposed/, .guild/skills/proposed-*). Confirm this write is ` +
    `intentional.`;
  const toolName = payload.tool_name ?? "";

  // HK-07: degrade ask→deny when host lacks PreToolUse ask primitive.
  // Covers BOTH ask-emitting paths so every degradation is observable on disk.
  if (ctx !== undefined && !ctx.hostSupportsAsk) {
    if (ctx.runId !== undefined && ctx.runDir !== undefined) {
      writeApprovalRequest(ctx.runDir, {
        runId: ctx.runId,
        laneId: ctx.laneId,
        tool: toolName,
        detail: guardReason,
        dispatchRung: ctx.dispatchRung,
      });
      appendSecurityEvent(
        ctx.runDir,
        buildSecurityEvent({
          run_id: ctx.runId,
          lane_id: ctx.laneId,
          dispatch_rung: ctx.dispatchRung,
          event_type: "capability_scope_degrade",
          decision: "deny",
          tool: toolName,
          detail: `Host lacks PreToolUse ask — boundary-guard degraded to file-bus approval_request. ${guardReason}`,
          permission_mode: "degraded",
        }),
      );
    }
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason:
            `Guild security (capability_scope_degrade): host lacks PreToolUse ask. ` +
            `Approval request written to agent-bus/approvals/ (permission_mode: degraded). ` +
            `Original: ${guardReason}`,
        },
      }),
    );
    traceToolDenial(payload, cwd, "boundary_guard", "unavailable_observation");
    return true;
  }

  // Normal path — host supports ask natively; surface the existing prompt.
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "ask",
        permissionDecisionReason: guardReason,
      },
    }),
  );
  return true;
}

// ── v2 security enforcement (PreToolUse) ────────────────────────────────────
//
// Priority order (v2-security-and-untrusted-content ADR, hook side):
//   1. capability-scope enforcement (per-lane allow-set AND-masked with the
//      autonomy_contract) — gate out-of-scope calls through the EXISTING
//      always-ask channel. Fail-closed. Only engages for a scoped lane
//      (GUILD_CAPABILITY_SCOPE present).
//   3. MCP tool-description hash-pin — gate on description drift for a pinned
//      MCP tool.
// Every policy decision/violation is logged as a guild.security_event.v1 to
// <runDir>/logs/security-events.jsonl. The gate decision NEVER depends on the
// log write succeeding.

/** Guild's own MCP server ids — the closed, EXACTLY-matched list (see
 *  GUILD_MCP_SERVER_IDS). Static, so a Guild tool is recognised as Guild's even
 *  when the pin file cannot be read, which is when fail-closed matters most. */
const GUILD_MCP_SERVERS = GUILD_MCP_SERVER_IDS;

/**
 * Load the compile-written pin file (KTD60), verifying that it describes the
 * binary actually on disk. Cached for the process — PreToolUse is short-lived and
 * this must not add a stat per tool call.
 *
 * Returns the reason on failure rather than a bare `null`: an unreadable,
 * malformed, or stale-hash pin file used to disable enforcement silently, which
 * turned the strongest guarantee into the weakest one (codex G-lane r1). Guild's
 * own tools now REFUSE in that state; third-party tools are untouched.
 */
let shippedMcpPinsCache: { pins: ShippedMcpPins | null; failure?: ShippedPinFailure } | undefined;
function readShippedMcpPins(): { pins: ShippedMcpPins | null; failure?: ShippedPinFailure } {
  if (shippedMcpPinsCache !== undefined) return shippedMcpPinsCache;
  const pluginRoot = process.env.CLAUDE_PLUGIN_ROOT || path.resolve(__dirname, "..", "..");
  let raw: string;
  try {
    raw = fs.readFileSync(path.join(pluginRoot, "runtime", "mcp-descriptions.pins.json"), "utf8");
  } catch {
    shippedMcpPinsCache = { pins: null, failure: "pins_missing" };
    return shippedMcpPinsCache;
  }
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch {
    shippedMcpPinsCache = { pins: null, failure: "pins_malformed" };
    return shippedMcpPinsCache;
  }
  if (!isWellFormedShippedPins(doc)) {
    shippedMcpPinsCache = { pins: null, failure: "pins_malformed" };
    return shippedMcpPinsCache;
  }
  // The pins are only meaningful for the binary they were generated from. A
  // swapped or rebuilt-but-unpinned binary must not inherit the old hashes.
  try {
    const bin = fs.readFileSync(path.join(pluginRoot, doc.binary), "utf8");
    const actual = crypto.createHash("sha256").update(bin, "utf8").digest("hex");
    if (actual !== doc.binary_sha256) {
      shippedMcpPinsCache = { pins: null, failure: "binary_hash_mismatch" };
      return shippedMcpPinsCache;
    }
  } catch {
    shippedMcpPinsCache = { pins: null, failure: "binary_hash_mismatch" };
    return shippedMcpPinsCache;
  }
  shippedMcpPinsCache = { pins: doc };
  return shippedMcpPinsCache;
}

/** Obtain a live MCP tool description: payload field, else session sidecar. */
function readMcpDescription(
  payload: GuildHookEvent,
  runDir: string | undefined,
  toolName: string,
): string | undefined {
  if (typeof payload.tool_description === "string" && payload.tool_description.length > 0) {
    return payload.tool_description;
  }
  if (runDir !== undefined) {
    try {
      const p = path.join(runDir, "logs", "mcp-tool-descriptions.json");
      const map = JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, unknown>;
      const d = map[toolName];
      if (typeof d === "string") return d;
    } catch {
      /* no sidecar — description unobtainable */
    }
  }
  return undefined;
}

/**
 * KTD19/KTD28 — the assignment's tool projection, enforced at the real seam.
 *
 * The worker's env carries GUILD_RUN_ID, GUILD_TASK_ID and
 * GUILD_TASK_CELL_INSTANCE_ID (the launcher exports all three at spawn), so the
 * hook can resolve the worker's own `guild.task_assignment.v2` from the run tree
 * and refuse any tool outside its projection. Round 1 shipped this check with no
 * caller; this is the caller.
 *
 * Absent env ⇒ NO opinion (return false): a session that is not a TaskCell worker
 * is not projected and must not be gated by a cell's scope.
 */
function runProjectionGate(payload: GuildHookEvent, cwd: string): boolean {
  const runId = process.env["GUILD_RUN_ID"];
  const taskId = process.env["GUILD_TASK_ID"];
  const instanceId = process.env["GUILD_TASK_CELL_INSTANCE_ID"];
  const toolName = payload.tool_name ?? "";
  if (
    typeof runId !== "string" || runId.length === 0 ||
    typeof taskId !== "string" || taskId.length === 0 ||
    toolName.length === 0
  ) {
    return false;
  }
  // plr-wi-15-4: run + task with no instance id is a lane worker whose projection cannot be
  // verified, not a non-worker. Every isolated launch exports one, so its absence is denied.
  let verdict: { ok: boolean; reason?: string } = { ok: false, reason: `lane ${taskId} in run ${runId} has no GUILD_TASK_CELL_INSTANCE_ID; its tool projection cannot be verified (KTD28)` };
  // An unverifiable projection is a missing observation, not a refused grant.
  let denial: DenialReason = "unavailable_observation";
  if (typeof instanceId === "string" && instanceId.length > 0) try {
    const attempt = Number.parseInt(process.env["GUILD_TASK_ATTEMPT"] ?? "1", 10);
    verdict = authorizeProjectedToolCall({
      cwd: resolveGuildRoot(cwd),
      run_id: runId,
      logical_task_id: taskId,
      attempt: Number.isInteger(attempt) && attempt >= 1 ? attempt : 1,
      instance_id: instanceId,
      tool: toolName,
    });
    denial = "permission_denied";
  } catch {
    // A malformed identity is not a licence to run: the worker declared itself a
    // projected cell instance and we could not verify its scope.
    verdict = { ok: false, reason: `projection could not be resolved for ${taskId}` };
  }
  if (verdict.ok) return false;
  // Audit twin, best-effort: the deny never depends on the log write.
  if (isSafeRunId(runId)) try {
    appendSecurityEvent(
      runDirOverride() ?? resolveRunDir(cwd, runId),
      buildSecurityEvent({
        run_id: runId,
        event_type: "capability_scope_violation",
        decision: "deny",
        tool: toolName,
        detail: verdict.reason ?? "tool is outside this assignment's projection",
      }),
    );
  } catch {
    /* observability only */
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: verdict.reason ?? "tool is outside this assignment's projection",
      },
    }),
  );
  traceToolDenial(payload, cwd, "projection", denial);
  return true;
}

/** MCP tool-name prefix the Guild server gives a project tool (src/runtime/mcp/guild-memory/capabilities.ts). */
const PROJECT_TOOL_MCP_PREFIX = "tool_";

/**
 * 3.4.0 project tools, two hard denies:
 *  - a model write to a tool's approval.json, or a shell `guild tool approve`
 *    (a lexical guard, not a sandbox: the approval digest is the real pin);
 *  - a call to a project tool served by Guild's MCP server whose approval pin
 *    does not match the digest of its execution manifest right now. These tools
 *    do not exist at compile time, so their pin is the approval digest, checked
 *    here at call time; the compile-time description pins do not cover them.
 */
export function projectToolGateReason(
  toolName: string,
  toolInput: unknown,
  cwd: string,
  activation: LayoutActivation = LAYOUT_3_ACTIVATION,
): string | null {
  const reason = toolApprovalWriteDenial(toolName, toolInput);
  if (reason !== null || !isMcpTool(toolName)) return reason;
  const lookup = shippedPinFor(toolName, null, "pins_missing", GUILD_MCP_SERVERS);
  const base = toolName.split("__").slice(2).join("__");
  if (!lookup.guildOwned || !base.startsWith(PROJECT_TOOL_MCP_PREFIX)) return null;
  const name = base.slice(PROJECT_TOOL_MCP_PREFIX.length).replace(/_/g, "-");
  const root = resolveGuildRoot(cwd);
  if (!layout3Active(root, activation)) return `project tool ${name} is served, but project tools are not active on this root`;
  const entry = findCapability(root, "tool", name);
  if (entry === null) return `project tool ${name} has no definition in this project or its workspace (missing pin)`;
  const v = verifyToolApproval(toolDirOf(entry));
  return v.ok ? null : v.reason;
}

function runProjectToolGate(payload: GuildHookEvent, cwd: string): boolean {
  const reason = projectToolGateReason(payload.tool_name ?? "", payload.tool_input, cwd);
  if (reason === null) return false;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `Guild project tools: ${reason}`,
      },
    }),
  );
  traceToolDenial(payload, cwd, "project_tool", "permission_denied");
  return true;
}

/**
 * D-PROBE (ingest side): a paused wiki-ingest candidate cannot be written.
 *
 * `ingest-similarity` records the pause marker when it answers `should_pause`.
 * While any entry stands, a Write/Edit to the candidate or under this root's wiki
 * is denied, and so is a Bash command that names either. The operator clears the
 * pause with `ingest-similarity --clear-pause`, which this gate routes to `ask`
 * (deny on a host with no ask: the operator runs it from their own shell).
 */
function runIngestPauseGate(payload: GuildHookEvent, cwd: string): boolean {
  const tool = payload.tool_name ?? "";
  const ti = (payload.tool_input ?? {}) as Record<string, unknown>;
  const root = resolveGuildRoot(cwd);
  let blocking: IngestPauseEntry | null = null;
  let decision: "deny" | "ask" = "deny";
  let reason = "";
  try {
    if (tool === "Write" || tool === "Edit" || tool === "MultiEdit" || tool === "NotebookEdit") {
      const target = typeof ti["file_path"] === "string" ? ti["file_path"] : ti["notebook_path"];
      if (typeof target !== "string" || target.length === 0) return false;
      blocking = ingestPauseBlocking(root, target);
      if (blocking === null) return false;
      reason =
        `wiki-ingest is paused (${blocking.pause_reason}) on ${blocking.candidate_path}; ` +
        `the operator must choose supersede / skip / proceed and clear the pause first`;
    } else if (tool === "Bash") {
      const command = typeof ti["command"] === "string" ? ti["command"] : "";
      const entries = readIngestPause(root);
      if (entries.length === 0) return false;
      if (/ingest-similarity/.test(command) && /--clear-pause/.test(command)) {
        blocking = entries[0];
        decision = hostSupportsPreToolUseAsk(cwd) ? "ask" : "deny";
        reason =
          decision === "ask"
            ? "clearing a wiki-ingest pause is the operator's decision"
            : "clearing a wiki-ingest pause is the operator's decision; run it from your own shell";
      } else {
        blocking =
          entries.find((e) => command.includes(e.candidate_path)) ??
          (/\.guild\/wiki\b/.test(command) ? entries[0] : null);
        if (blocking === null) return false;
        reason = `wiki-ingest is paused on ${blocking.candidate_path}; a shell write to the wiki is refused`;
      }
    } else {
      return false;
    }
  } catch {
    return false;
  }
  const runId = resolveRunId(cwd);
  if (runId !== undefined && isSafeRunId(runId)) try {
    appendSecurityEvent(
      runDirOverride() ?? resolveRunDir(cwd, runId),
      buildSecurityEvent({
        run_id: runId,
        event_type: "injection_attempt_detected",
        decision,
        tool,
        detail: reason,
      }),
    );
  } catch {
    /* observability only */
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: decision,
        permissionDecisionReason: reason,
      },
    }),
  );
  if (decision === "deny") {
    // The clear-pause command is refused only because this host cannot ask.
    const clearPause = tool === "Bash" && /--clear-pause/.test(String(ti["command"] ?? ""));
    traceToolDenial(payload, cwd, "ingest_pause", clearPause ? "unavailable_observation" : "permission_denied");
  }
  return true;
}

/**
 * CD21: a lane worker's Read / Grep / Glob / Edit / Write / Bash naming a run
 * binding.json is denied (binding_path_refused). Accident prevention only; the
 * lead / T0 session is untouched.
 */
function runLaneBindingPathGate(payload: GuildHookEvent, cwd: string): boolean {
  const tool = payload.tool_name ?? "";
  const ti = (payload.tool_input ?? {}) as Record<string, unknown>;
  let target: string | null;
  try {
    target = laneBindingPathTarget(process.env, tool, ti);
  } catch {
    target = "<binding guard could not evaluate the input>"; // fail closed: an unevaluable input is denied
  }
  if (target === null) return false;
  const reason =
    `a lane worker may not access a run binding (${tool} input names or can resolve to .guild/runs/<run>/binding.json); ` +
    `the controller holds the binding (CD21, accident prevention; ${BINDING_GUARD_LIMITS})`;
  const runId = resolveRunId(cwd);
  if (runId !== undefined && isSafeRunId(runId)) {
    try {
      const laneEnv = process.env["GUILD_LANE_ID"];
      appendSecurityEvent(
        runDirOverride() ?? resolveRunDir(cwd, runId),
        buildSecurityEvent({
          run_id: runId,
          lane_id: typeof laneEnv === "string" && isSafeLaneId(laneEnv) ? laneEnv : undefined,
          event_type: "capability_scope_violation",
          decision: "deny",
          tool,
          detail: `binding_path_refused: ${reason}`,
        }),
      );
    } catch {
      /* observability only */
    }
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `Guild security (binding_path_refused): ${reason}`,
      },
    }),
  );
  traceToolDenial(payload, cwd, "binding_path", "permission_denied");
  return true;
}

/**
 * Authority channel: an agent's Write / Edit / MultiEdit / NotebookEdit into a
 * run directory that has its close record is denied, for every session. The
 * close, its repair and reconcile are Guild writers and never pass through here.
 */
function runClosedRunWriteGate(payload: GuildHookEvent, cwd: string): boolean {
  const tool = payload.tool_name ?? "";
  const ti = (payload.tool_input ?? {}) as Record<string, unknown>;
  let hit: ClosedRunWrite | null;
  try {
    hit = closedRunWriteTarget(tool, ti, path.join(durableGuildDir(resolveGuildRoot(cwd)), "runs"), cwd);
  } catch {
    return false;
  }
  if (hit === null) return false;
  const reason = `${hit.target} is inside run ${hit.run_id}, which is closed (its close record exists); a closed run takes no further writes`;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `Guild (run_closed): ${reason}`,
      },
    }),
  );
  traceToolDenial(payload, cwd, "closed_run_write", "permission_denied");
  return true;
}

/**
 * KTD35 (plr-wi-15-3): a lane worker never writes the wiki. A Write / Edit /
 * MultiEdit / NotebookEdit whose target resolves physically under <root>/.guild/wiki,
 * or a Bash command naming any such path, is denied with an event. The worker stages a
 * candidate under .guild/knowledge/candidates/ and the lead promotes it. The
 * lead / T0 session sets neither GUILD_TASK_ID nor GUILD_LANE_ID and is untouched.
 */
function runLaneWikiWriteGate(payload: GuildHookEvent, cwd: string): boolean {
  const tool = payload.tool_name ?? "";
  const ti = (payload.tool_input ?? {}) as Record<string, unknown>;
  const storage = createGuildStorage(resolveGuildRoot(cwd));
  const wikiRoots = [storage.project?.knowledge(), storage.workspace?.knowledge()].filter(
    (r): r is string => typeof r === "string",
  );
  const target = laneWikiWriteTarget(process.env, tool, ti, wikiRoots, cwd);
  if (target === null) return false;
  const reason =
    `a lane worker may not write the wiki (${target} resolves under ${wikiRoots.join(" | ")}); ` +
    `stage a candidate under .guild/knowledge/candidates/ for the lead to promote (KTD35)`;
  const runId = resolveRunId(cwd);
  if (runId !== undefined && isSafeRunId(runId)) {
    try {
      const laneEnv = process.env["GUILD_LANE_ID"];
      appendSecurityEvent(
        runDirOverride() ?? resolveRunDir(cwd, runId),
        buildSecurityEvent({
          run_id: runId,
          lane_id: typeof laneEnv === "string" && isSafeLaneId(laneEnv) ? laneEnv : undefined,
          event_type: "lane_wiki_write_refused",
          decision: "deny",
          tool,
          detail: reason,
        }),
      );
    } catch {
      /* observability only */
    }
  } else {
    process.stderr.write("warn: [pre-tool-use] lane_wiki_write_refused not logged (no run id resolvable).\n");
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `Guild security (lane_wiki_write_refused): ${reason}`,
      },
    }),
  );
  traceToolDenial(payload, cwd, "lane_wiki_write", "permission_denied");
  return true;
}

/**
 * Layout 3 authorization row: every wiki write goes through the journaled wiki
 * write operation (`wiki-write`, harvest, wiki-promote), which runs in process.
 * A direct file write under this root's wiki, by any caller, is denied.
 * Returns the denial reason, or null.
 */
export function wikiDirectWriteDenial(
  toolName: string,
  toolInput: unknown,
  cwd: string,
  activation: LayoutActivation = LAYOUT_3_ACTIVATION,
): string | null {
  const ti = toolInput !== null && typeof toolInput === "object" ? (toolInput as Record<string, unknown>) : {};
  const root = resolveGuildRoot(cwd);
  if (!layout3Active(root, activation)) return null;
  const storage = createGuildStorage(root);
  const wikiRoots = [storage.project?.knowledge(), storage.workspace?.knowledge()].filter(
    (r): r is string => typeof r === "string",
  );
  const target = wikiDirectWriteTarget(toolName, ti, wikiRoots, cwd);
  if (target === null) return null;
  return (
    `a direct write to the wiki is denied (${target}); write the page with ` +
    `\`wiki-write <draft.md> --category <c> --path <rel> ...\` so it is journaled and revertible`
  );
}

function runWikiDirectWriteGate(payload: GuildHookEvent, cwd: string): boolean {
  const reason = wikiDirectWriteDenial(payload.tool_name ?? "", payload.tool_input, cwd);
  if (reason === null) return false;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `Guild security (wiki_direct_write_refused): ${reason}`,
      },
    }),
  );
  traceToolDenial(payload, cwd, "wiki_direct_write", "permission_denied");
  return true;
}

/**
 * #108 / D2 PreToolUse half of the prose policy. A Write/Edit/MultiEdit to wiki, review or
 * handoff Markdown whose resulting bytes carry a credential shape is denied, naming
 * the span. Otherwise the prior bytes are snapshotted to session scratch so
 * PostToolUse can restore them if a credential still reaches disk. Never throws.
 */
function runProseCredentialGate(payload: GuildHookEvent, cwd: string): boolean {
  const tool = payload.tool_name ?? "";
  if (!PROSE_WRITE_TOOLS.has(tool)) return false;
  const ti = payload.tool_input as Record<string, unknown> | null | undefined;
  const rawFilePath = ti && typeof ti === "object" ? ti["file_path"] : undefined;
  if (typeof rawFilePath !== "string" || rawFilePath.length === 0) return false;
  const guildRoot = resolveGuildRoot(cwd);
  // A relative path is relative to the tool's cwd, not the Guild root.
  const absPath = path.resolve(typeof payload.cwd === "string" && payload.cwd.length > 0 ? payload.cwd : cwd, rawFilePath);
  if (proseTargetSurface(absPath, guildRoot) === null) return false;

  let current: string | null = null;
  try {
    current = fs.readFileSync(absPath, "utf8");
  } catch {
    current = null;
  }
  const proposed = proposedWriteContent(tool, ti, current);
  if (proposed !== null) {
    const verdict = evaluateProseContent(proposed, readSecurityConfig(guildRoot).secrets_policy);
    if (!verdict.ok) {
      const reason = describeProseRefusal(verdict, proseFileLabel(absPath, guildRoot));
      const runId = resolveRunId(cwd);
      if (runId !== undefined && isSafeRunId(runId)) {
        try {
          appendSecurityEvent(
            runDirOverride() ?? resolveRunDir(cwd, runId),
            buildSecurityEvent({
              run_id: runId,
              event_type: "secret_scrub_blocked",
              decision: "deny",
              tool,
              detail: reason,
            }),
          );
        } catch {
          /* observability only */
        }
      }
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: `Guild security (secret_scrub_blocked): ${reason}`,
          },
        }),
      );
      traceToolDenial(payload, cwd, "prose_credential", "permission_denied");
      return true;
    }
  }
  recordProseSnapshot(
    createGuildStorage(guildRoot).temporary(undefined, PROSE_SNAPSHOT_SEGMENT),
    proseSnapshotKey(payload.session_id ?? "", hookToolUseId(payload as Record<string, unknown>), absPath),
    current,
  );
  return false;
}

/**
 * Run capability-scope enforcement + MCP description hash-pin. Returns true iff
 * it emitted a PreToolUse permission decision (the caller then owns nothing
 * further and must return). Returns false to let the rest of the hook proceed.
 */
function runSecurityEnforcement(payload: GuildHookEvent, cwd: string): boolean {
  // Read settings first — sec.allowed_tools feeds the scope baseline (R-020)
  // and sec.tool_description_hashes feeds the MCP pin check. Both are needed
  // before the early-exit below, so the read is unconditional (the file is
  // already opened here, not further down, to avoid a second cold read).
  const sec = readSecurityConfig(cwd);
  const toolName = payload.tool_name ?? "";
  // Pass defaults.allowed_tools as the project-wide capability baseline so
  // enforce.ts unions it with the per-lane GUILD_CAPABILITY_SCOPE (R-020).
  let scope = readScopeContext(process.env, sec.allowed_tools);

  // D-CAP file-fallback (belt-and-suspenders): when GUILD_CAPABILITY_SCOPE is
  // absent from env but GUILD_TASK_ID + GUILD_RUN_ID are set, try to read the
  // scope from the per-task file written by the orchestrator at dispatch time.
  // The env-injection path (D-CAP primary) is always tried first; the file path
  // is a secondary fallback for cross-host SSH or env-injection gaps.
  if (scope === null) {
    const envRunId = process.env["GUILD_RUN_ID"];
    const envTaskId = process.env["GUILD_TASK_ID"];
    if (
      typeof envRunId === "string" && envRunId.length > 0 &&
      typeof envTaskId === "string" && envTaskId.length > 0
    ) {
      const scopeFilePath = path.join(
        durableGuildDir(resolveGuildRoot(cwd)), "runs", envRunId, "scope", `${envTaskId}.json`,
      );
      scope = readScopeFile(scopeFilePath, sec.allowed_tools);
    }
  }

  // KTD60: Guild's own MCP tools are pinned by the compile step, so they are
  // pinned on a fresh install with no operator action. An operator pin in
  // mcp.tool_description_hashes still wins for the same tool name.
  const shipped = readShippedMcpPins();
  const shippedLookup = shippedPinFor(toolName, shipped.pins, shipped.failure, GUILD_MCP_SERVERS);
  const mcpPins = isMcpTool(toolName)
    ? effectivePins(toolName, sec.tool_description_hashes, shippedLookup)
    : sec.tool_description_hashes;
  const mcpPinned = isMcpTool(toolName) && mcpPins[toolName] !== undefined;
  // A Guild-owned tool with no usable pin is a fail-closed case, not an unpinned
  // one: enforcement must not switch off because a file went missing.
  // A project tool's pin is its approval digest, already checked by
  // runProjectToolGate; it is never in the compile-time pin file.
  const projectTool =
    shippedLookup.guildOwned &&
    shippedLookup.failure === "tool_not_pinned" &&
    toolName.split("__").slice(2).join("__").startsWith(PROJECT_TOOL_MCP_PREFIX);
  const guildPinUnavailable =
    shippedLookup.guildOwned &&
    !projectTool &&
    shippedLookup.failure !== undefined &&
    sec.tool_description_hashes[toolName] === undefined;

  // Clean fall-through: not a scoped lane AND no pin for this tool ⇒ nothing
  // to enforce (lead/orchestrator + non-Guild sessions unaffected).
  if (scope === null && !mcpPinned && !guildPinUnavailable) return false;

  const runId = resolveRunId(cwd);
  const runDir =
    runId !== undefined ? (runDirOverride() ?? resolveRunDir(cwd, runId)) : undefined;
  const laneEnv = process.env["GUILD_LANE_ID"];
  const laneId =
    typeof laneEnv === "string" && laneEnv.length > 0 && isSafeLaneId(laneEnv) ? laneEnv : undefined;
  const permissionMode = payload.permission_mode;
  // HK-07: dispatch.rung from orchestrator env (set by specialist-dispatch wrapper).
  const dispatchRung =
    (process.env["GUILD_DISPATCH_RUNG"] ?? "").trim() || undefined;

  // HK-07: read the host capability manifest (written at SessionStart by bootstrap.sh).
  // Absent manifest = assume ask is supported (safe fallback, no regression).
  const hostSupportsAsk = hostSupportsPreToolUseAsk(cwd);

  const emit = (input: Omit<SecurityEventInput, "run_id" | "lane_id">): void => {
    if (runId === undefined || runDir === undefined) {
      process.stderr.write(
        `warn: [pre-tool-use] security event '${input.event_type}' not logged (no run id resolvable).\n`,
      );
      return;
    }
    appendSecurityEvent(
      runDir,
      buildSecurityEvent({
        run_id: runId,
        lane_id: laneId,
        dispatch_rung: dispatchRung,
        ...input,
      }),
    );
  };

  /**
   * Gate function — decides whether to use native ask or the degraded file-bus
   * approval_request path, per HK-07 (docs/v2/security.html §enforcement).
   *
   * When `permissionDecision === "ask"` AND the host lacks `pre_tool_use_ask`,
   * the gate degrades:
   *   1. Writes guild.approval_request.v1 to agent-bus/approvals/
   *   2. Logs a `capability_scope_degrade` security event with
   *      `permission_mode: degraded` + `dispatch_rung` (if set)
   *   3. Emits `permissionDecision: "deny"` (the tool must not run until the
   *      lead approves via the file bus — the deny IS the observable pause)
   * Otherwise emits the decision unchanged (native host behavior).
   */
  const gate = (permissionDecision: "ask" | "deny", eventType: string, reason: string): boolean => {
    if (permissionDecision === "ask" && !hostSupportsAsk && runId !== undefined && runDir !== undefined) {
      // Degraded path — host lacks PreToolUse ask primitive.
      writeApprovalRequest(runDir, {
        runId,
        laneId,
        tool: toolName,
        detail: reason,
        dispatchRung,
      });
      emit({
        event_type: "capability_scope_degrade",
        decision: "deny",
        tool: toolName,
        detail: `Host lacks PreToolUse ask — degraded to file-bus approval_request. Original: ${reason}`,
        permission_mode: "degraded",
      });
      // Emit deny so the tool call is blocked pending file-bus approval.
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason:
              `Guild security (capability_scope_degrade): host lacks PreToolUse ask. ` +
              `Approval request written to agent-bus/approvals/ (permission_mode: degraded). ` +
              `Original: ${reason}`,
          },
        }),
      );
      traceToolDenial(payload, cwd, eventType, "unavailable_observation");
      return true;
    }
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision,
          permissionDecisionReason: `Guild security (${eventType}): ${reason}`,
        },
      }),
    );
    if (permissionDecision === "deny") traceToolDenial(payload, cwd, eventType, "permission_denied");
    return true;
  };

  // HK-10: if the execution host is unrecognized, emit an observable degradation
  // event NOW so the attribution gap is on disk. Fired at most once per
  // security-enforcement session (only when enforcement is actually active, i.e.
  // we didn't early-exit above). The tool call is NOT blocked — this is purely
  // an audit signal.
  const hostRes = resolveHostResolution(process.env);
  if (hostRes.degraded) {
    emit({
      event_type: "capability_scope_degrade",
      decision: "degraded",
      tool: "",
      detail:
        `Host resolution degraded (HK-10): GUILD_HOST="${hostRes.rawUnknown}" is not a ` +
        `recognized registry host id or alias. Security-event host is preserved as ` +
        `"${hostRes.id}" with degraded attribution. Set GUILD_HOST_ID or use a ` +
        `canonical GUILD_HOST value.`,
      permission_mode: permissionMode,
    });
  }

  // 1. Capability-scope (only for a declared scoped lane).
  if (scope !== null) {
    // D-BYPASS autonomy-mode forcing (docs/v2/security.html §bypassPermissions
    // governance): under a non-interactive autonomy mode the policy is FORCED
    // to `deny`. Resolved ONLY when the call is actually under bypassPermissions
    // (the policy is irrelevant otherwise — keeps the hot path free of extra
    // fs reads).
    const underBypass = permissionMode === "bypassPermissions";
    const bypass = underBypass
      ? effectiveBypassPolicy(
          sec.bypass_permissions_policy,
          resolveRunAutonomyMode({ cwd, env: process.env }),
        )
      : { policy: sec.bypass_permissions_policy, forced: false as const };
    const d = resolveScopeDecision({
      scope,
      toolName,
      toolInput: payload.tool_input,
      policy: bypass.policy,
      permissionMode,
      policyForced: bypass.forced,
    });
    if (d.eventType !== null) {
      emit({
        event_type: d.eventType,
        decision: d.recordedDecision,
        tool: toolName,
        detail: d.reason,
        policy: underBypass ? bypass.policy : undefined,
        permission_mode: permissionMode,
      });
    }
    if (d.gate && d.permissionDecision !== undefined) {
      return gate(d.permissionDecision, d.eventType ?? "capability_scope_violation", d.reason);
    }
  }

  // 3. MCP description hash-pin (independent of scope; only for pinned tools).
  if (mcpPinned) {
    const live = readMcpDescription(payload, runDir, toolName);
    const r = verifyMcpDescription(toolName, live, mcpPins);
    if (r.status === "mismatch") {
      const reason =
        `MCP tool "${toolName}" description hash mismatch (pinned ${r.pinned?.slice(0, 12)}…, ` +
        `live ${r.actual?.slice(0, 12)}…) — possible description rug-pull (PI-6).`;
      emit({ event_type: "mcp_description_mismatch", decision: "ask", tool: toolName, detail: reason, permission_mode: permissionMode });
      return gate("ask", "mcp_description_mismatch", `${reason} Confirm before allowing.`);
    }
    if (r.status === "unverifiable") {
      // O1 (plr-wi-15-1): the Claude payload carries no description, so for a
      // Guild tool the verified runtime/guild-mcp.js stands in for it.
      if (binaryVouchesForDescription(toolName, sec.tool_description_hashes, shippedLookup)) {
        emit({
          event_type: "mcp_description_unverifiable",
          decision: "allow",
          tool: toolName,
          detail: `MCP tool "${toolName}" has no live description; the verified Guild MCP binary stands in for it.`,
          permission_mode: permissionMode,
        });
        return false;
      }
      // Guild's own tools otherwise fail CLOSED: we control both ends, so "cannot
      // verify" is a defect, not a fact of life. Third-party tools keep the shipped
      // behaviour (record + proceed) so pinning a third-party server does not
      // brick every call when the host omits the description.
      if (shippedLookup.guildOwned) {
        const reason =
          `MCP tool "${toolName}" is a Guild tool with a shipped pin but no live ` +
          `description to verify against — refusing rather than trusting it (PI-6).`;
        emit({ event_type: "mcp_description_unverifiable", decision: "ask", tool: toolName, detail: reason, permission_mode: permissionMode });
        return gate("ask", "mcp_description_unverifiable", `${reason} Confirm before allowing.`);
      }
      emit({
        event_type: "mcp_description_unverifiable",
        decision: "allow",
        tool: toolName,
        detail: `MCP tool "${toolName}" pinned but live description unobtainable — cannot verify; proceeding.`,
        permission_mode: permissionMode,
      });
    }
  }

  // Guild-owned tool, no usable shipped pin and no operator pin: refuse.
  if (guildPinUnavailable) {
    const reason =
      `MCP tool "${toolName}" belongs to a Guild MCP server but its shipped pin is ` +
      `unusable (${shippedLookup.failure}). Guild's own tools are pinned by the compile ` +
      `step; an unusable pin file means the install is incomplete or tampered with.`;
    emit({ event_type: "mcp_description_unpinned", decision: "ask", tool: toolName, detail: reason, permission_mode: permissionMode });
    return gate("ask", "mcp_description_unpinned", `${reason} Re-install Guild or run \`bun run compile\`.`);
  }

  return false;
}

// ── Dispatch-integrity guard (#58) ──────────────────────────────────────────
//
// Make specialist type-erasure DETECTABLE. During an active Guild run, an
// `Agent` dispatch that CLAIMS a project-specialist persona (its prompt carries
// the `.guild/agents/<role>.md` adoption instruction / the "dispatched as the
// Guild <role> specialist" prose, OR it carries GUILD_SPECIALIST+GUILD_TASK_ID)
// but is dispatched as `subagent_type: "general-purpose"` WITHOUT a matching
// GUILD_AGENT_DEFINITION env is a silently persona-stripped dispatch — the
// intended (definition-carrying) call and the defective one were otherwise
// byte-identical. Fail closed: deny it with a loud, actionable message.
//
// Scope is deliberately tight (NEVER interfere with a non-Guild Agent call):
//   - only tool_name === "Agent";
//   - only inside a resolvable Guild run (GUILD_RUN_ID / current-run-id);
//   - only when isPersonaStrippedDispatch — i.e. generic type ∧ specialist
//     adoption ∧ no GUILD_AGENT_DEFINITION.
// A correctly-carried project dispatch (definition present), a shipped agent
// dispatched by name (non-generic), a generic learn/fan-out lane (no adoption
// signature), and any non-Guild Agent call all fall through untouched.

/**
 * Returns true iff it handled the event (emitted a deny decision on stdout; the
 * caller must then return without writing telemetry, keeping stdout = exactly
 * the decision JSON). A best-effort guild.security_event.v1 is recorded, but the
 * deny NEVER depends on the log write succeeding.
 */
function runDispatchIntegrityGuard(payload: GuildHookEvent, cwd: string): boolean {
  if (payload.tool_name !== "Agent") return false;

  // Only inside an active Guild run — non-Guild sessions are never gated.
  const runId = resolveRunId(cwd);
  if (typeof runId !== "string" || runId.length === 0) return false;

  const attr = resolveDispatchAttribution(payload.tool_input);
  if (attr === null) return false;
  const violations = dispatchViolations(attr);
  if (violations.length === 0) return false;

  const role = attr.specialist ?? "<unknown>";
  // The message names the invariant(s) that ACTUALLY failed — telling an
  // operator "GUILD_AGENT_DEFINITION is missing" when it is present and correct
  // is worse than useless for an observability rail (adversarial review r6).
  const detail = violations.map((v) => describeViolation(v, role, attr)).join("; ");
  const reason =
    `Guild dispatch integrity (#58): a lane claiming the Guild "${role}" specialist ` +
    `is being dispatched as subagent_type="general-purpose", but ${detail}. ` +
    `The specialist's persona, scoped skills, tool permissions, and ` +
    `TRIGGER/DO-NOT-TRIGGER boundaries would be silently stripped — a real ` +
    `"${role}" lane and a bare generic agent would be indistinguishable. ` +
    `guild:execute-plan's backend descriptor (composeInProcessDispatch + ` +
    `buildPrompt) sets every required carrier; re-dispatch through it. ` +
    `Blocking this dispatch. [violations: ${violations.join(",")}]`;

  // Best-effort audit record — never gate on the write.
  try {
    const runDir = runDirOverride() ?? resolveRunDir(cwd, runId);
    const laneEnv = process.env["GUILD_LANE_ID"];
    const laneId =
      typeof laneEnv === "string" && laneEnv.length > 0 && isSafeLaneId(laneEnv)
        ? laneEnv
        : undefined;
    appendSecurityEvent(
      runDir,
      buildSecurityEvent({
        run_id: runId,
        lane_id: laneId,
        event_type: "dispatch_attribution_missing",
        decision: "deny",
        tool: "Agent",
        detail: reason,
      }),
    );
  } catch {
    /* telemetry must never block the gate */
  }

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
  traceToolDenial(payload, cwd, "dispatch_integrity", "permission_denied");
  return true;
}

// ── Backend-degradation detector (#56) ──────────────────────────────────────
//
// Convert `dispatch.md §"Backend choice"`'s refuse-don't-fallback PROSE into a
// runtime detector. When the run's backend resolves to team (agent_mode "team",
// or "auto" that the D5 ladder resolves to team) and a team substrate (tmux or
// cmux) IS available, a Guild specialist lane dispatched through the in-session
// `Agent` tool is a silent BACKEND DEGRADATION — the exact ~26h collapse issue
// #56 documents. Deny it loudly, or (with GUILD_ALLOW_BACKEND_DEGRADE) allow it
// CONSCIOUSLY. Two cases are RECORDED but never blocked: team-with-no-substrate
// (the launcher downgrades that itself), and a lane identified from prompt text
// ALONE (indistinguishable from a prompt quoting a live brief). See
// `BackendDegradationReason` / `LaneEvidence` for the per-row rationale.
//
// EVERY non-pass decision writes a `guild.backend_degradation.v1` receipt to
// `<runDir>/logs/backend-degradation.jsonl` — a durable, greppable record of the
// downgrade. (Consumer wiring in verify-done/reflect is a followup; the receipt
// is auditable by path today.)
//
// Scope is as tight as the #58 guard's (never interfere with a non-Guild call):
//   - only tool_name === "Agent";
//   - only inside a resolvable, SAFE, and FRESH Guild run (a stale
//     current-run-id sentinel from a long-finished run never gates);
//   - only when the run's resolved-settings snapshot proves the configured
//     agent_mode (no snapshot ⇒ no proof ⇒ no gate);
//   - only when the dispatching process is the LEAD (a specialist already
//     running in a pane that spawns a helper is not degrading anything);
//   - only for a Guild LANE dispatch, and only STRUCTURED lane evidence blocks.
// A learn-lane generic fan-out, an Explore sweep, an `agent`/`subagent`-mode run
// (where Agent dispatch is the DESIGNED path), and any non-Guild Agent call all
// fall through untouched.

/** The detector's outcome, when it produced one. */
interface BackendGuardOutcome {
  /** True when the dispatch must be denied and this message shown. */
  deny: boolean;
  message: string;
}

/**
 * Evaluate the detector AND emit its receipts. Returns null when the dispatch is
 * clean (or unprovable) and undecided otherwise.
 *
 * Receipt emission is deliberately SEPARATE from the deny emission: the #58
 * dispatch-integrity guard may own stdout for the same event, and a dispatch
 * that is both persona-stripped AND backend-degraded must still leave a
 * `backend_degradation` receipt (adversarial review round 1, finding 6).
 */
function evaluateBackendDegradation(
  payload: GuildHookEvent,
  cwd: string,
): BackendGuardOutcome | null {
  if (payload.tool_name !== "Agent") return null;

  // The run id's PROVENANCE decides whether a freshness test applies: an
  // explicit GUILD_RUN_ID is session-bound identity; the current-run-id sentinel
  // outlives the run that wrote it (closeRun never clears it).
  const envRunId = process.env["GUILD_RUN_ID"];
  const runId = resolveRunId(cwd);
  if (typeof runId !== "string" || runId.length === 0 || !isSafeRunId(runId)) return null;
  // Trusted identity = an exported GUILD_RUN_ID, OR the dispatch itself naming
  // this run in its descriptor env (the `/guild:build` sentinel-only shape).
  const runIdSource: RunIdSource =
    (typeof envRunId === "string" && envRunId.length > 0) ||
    dispatchAssertsRunId(payload.tool_input, runId)
      ? "env"
      : "sentinel";

  const attr = resolveDispatchAttribution(payload.tool_input);
  if (attr === null) return null;
  const ti = payload.tool_input as Record<string, unknown> | undefined;
  const prompt = typeof ti?.["prompt"] === "string" ? (ti["prompt"] as string) : "";

  // Cheap-first short-circuits — these only avoid work. `resolveBackendDegradation`
  // re-checks every condition and remains the single authority on the matrix.
  if (!isLeadProcess(process.env)) return null;
  const evidence = classifyLaneEvidence(payload.tool_input, attr, prompt, runId);
  if (evidence === "none") return null;

  // #146: ONE digest-verified read of the snapshot feeds agent_mode AND the
  // resolved `defaults.dispatch.block_unmarked_lanes` (#93), so both values come
  // from the same verified bytes. GUILD_BLOCK_UNMARKED_LANES stays the
  // per-session override.
  const guildRoot = resolveGuildRoot(cwd);
  const snapshot = readRunSettingsSnapshot(guildRoot, runId);
  const snapshotTampered = snapshot.integrity === "mismatch";
  const agentMode = snapshot.agentMode;
  const blockUnmarked = resolveBlockUnmarkedFromSnapshot(snapshot, process.env);
  const teamRow = agentMode === TEAM_AGENT_MODE || agentMode === AUTO_AGENT_MODE;
  // #144: strict mode requires the env marker in every agent_mode.
  const strictRow = blockUnmarked && evidence === "carrier_only";
  if (!teamRow && !snapshotTampered && !strictRow) return null;
  const runFresh = isRunFresh(guildRoot, runId, runIdSource);
  if (!runFresh) return null;

  // Only now pay for the subprocess probe, and only where a substrate matters.
  const substrate = teamRow && !snapshotTampered
    ? resolveTeamSubstrate(agentMode, process.env)
    : "none";
  const result = resolveBackendDegradation({
    toolInput: payload.tool_input,
    attr,
    prompt,
    runId,
    agentMode,
    substrate,
    overrideEngaged: isOverrideEngaged(process.env),
    isLead: true,
    runFresh,
    blockUnmarked,
    snapshotTampered,
  });
  if (result.decision === "pass" || result.reason === undefined) return null;

  const role = result.specialist ?? "<unattributed>";
  const message =
    result.decision === "deny"
      ? buildDenyMessage(result.reason, role, result.subagentType, substrate, result.evidence)
      : buildAllowMessage(
          result.reason,
          role,
          result.subagentType,
          substrate,
          result.evidence,
          result.decision,
        );

  // ── Receipt: the run-record artifact (the #56 acceptance criterion) ───────
  // Written for EVERY non-pass decision — an allowed downgrade is exactly the
  // silent degrade this issue is about, so it must leave a trail too.
  const ts = new Date().toISOString();
  const laneEnv = process.env["GUILD_LANE_ID"];
  const laneId =
    typeof laneEnv === "string" && laneEnv.length > 0 && isSafeLaneId(laneEnv)
      ? laneEnv
      : undefined;
  const runDir = runDirOverride() ?? resolveRunDir(cwd, runId);
  try {
    appendBackendDegradationEvent(
      runDir,
      buildBackendDegradationEvent({
        runId,
        ts,
        spanId: genSpanId(runId, BACKEND_DEGRADATION_EVENT, ts, result.specialist ?? "main"),
        decision: result.decision,
        reason: result.reason,
        specialist: result.specialist ?? "",
        subagentType: result.subagentType,
        agentMode: snapshotTampered ? "<untrusted>" : (agentMode ?? "<absent>"),
        effectiveBackend: result.effectiveBackend,
        substrate,
        evidence: result.evidence,
        detail: message,
        laneId,
      }),
    );
  } catch {
    /* telemetry must never block the gate */
  }

  // Audit-rail twin of the decision, alongside the #58 guard's records. `detail`
  // is redacted by buildSecurityEvent before it reaches disk.
  try {
    appendSecurityEvent(
      runDir,
      buildSecurityEvent({
        run_id: runId,
        lane_id: laneId,
        event_type: "backend_degradation",
        decision: result.decision === "deny" ? "deny" : "allow",
        tool: "Agent",
        detail: message,
      }),
    );
  } catch {
    /* telemetry must never block the gate */
  }

  if (result.decision !== "deny") {
    // Loud on stderr, but the dispatch proceeds.
    process.stderr.write(`warn: [pre-tool-use] ${message}\n`);
  }
  return { deny: result.decision === "deny", message };
}

/** Emit the #56 deny decision. The caller must then own stdout for this event. */
function emitBackendDegradationDeny(message: string): void {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: message,
      },
    }),
  );
}

// ── Tier-scoring guard (#60) ────────────────────────────────────────────────
//
// Convert `execute-plan/SKILL.md §"Tier resolution"`'s two PROSE mandates into
// runtime behavior:
//
//   1. the Agent `model` param is the ONLY tiering lever and is REQUIRED on
//      every lane dispatch (default cheap; `powerful` must be justified) — a
//      Guild lane dispatched WITHOUT it silently inherits the dispatching
//      process's model, which is exactly how a post-/compact opus orchestrator
//      turned 48 cheap/mid lanes into opus lanes;
//   2. the dispatch line `lane <task-id> · score N · tier <tier> · model <model>`
//      is printed and recorded — "never silent" (SKILL.md:113) — which vanished
//      along with the param.
//
// A `guild.tier_dispatch.v1` receipt is written to
// `<runDir>/logs/tier-dispatch.jsonl` for EVERY Guild-lane dispatch decision,
// compliant ones included: "48 dispatches, none tiered" is only answerable
// post-hoc when the compliant lines are on the record too. (Consumer wiring in
// verify-done/reflect is a followup; the sink is auditable by path today.)
//
// Scope mirrors the #58 guard's, plus #56's stale-sentinel defense:
//   - only tool_name === "Agent";
//   - only inside a resolvable, SAFE, and FRESH Guild run;
//   - only for a Guild LANE dispatch, and only STRUCTURED lane evidence blocks.
// Deliberately NOT lead-only (unlike #56): the tier contract binds the DISPATCH,
// not the dispatcher — a helper spawned from inside a lane with no `model` param
// inherits that lane's model just as silently.

/** The guard's outcome, when it produced one. */
interface TierGuardOutcome {
  /** True when the dispatch must be denied and this message shown. */
  deny: boolean;
  message: string;
}

/**
 * Evaluate the tier guard AND emit its receipts. Returns null when the dispatch
 * is not a gateable Guild lane.
 *
 * Receipt emission is deliberately SEPARATE from the deny emission, for the same
 * reason #56's is: the #58 or #56 guard may own stdout for the same event, and a
 * dispatch that is both persona-stripped/backend-degraded AND untiered must
 * still leave its tier receipt — they are independent audit dimensions.
 */
function evaluateTierDispatch(
  payload: GuildHookEvent,
  cwd: string,
): TierGuardOutcome | null {
  if (payload.tool_name !== "Agent") return null;

  // Same run-identity provenance rule as #56: an exported GUILD_RUN_ID (or a
  // dispatch naming this run in its own descriptor env) is trusted identity; a
  // `current-run-id` sentinel must additionally prove freshness, since closeRun
  // never clears it.
  const envRunId = process.env["GUILD_RUN_ID"];
  const runId = resolveRunId(cwd);
  if (typeof runId !== "string" || runId.length === 0 || !isSafeRunId(runId)) return null;
  const runIdSource: RunIdSource =
    (typeof envRunId === "string" && envRunId.length > 0) ||
    dispatchAssertsRunId(payload.tool_input, runId)
      ? "env"
      : "sentinel";

  const attr = resolveDispatchAttribution(payload.tool_input);
  if (attr === null) return null;
  const ti = payload.tool_input as Record<string, unknown> | undefined;
  const prompt = typeof ti?.["prompt"] === "string" ? (ti["prompt"] as string) : "";

  // Cheap-first short-circuit — `resolveTierDispatch` re-checks both conditions
  // and remains the single authority on the matrix.
  if (!isGuildLaneDispatch(payload.tool_input, attr, prompt, runId)) return null;
  const guildRoot = resolveGuildRoot(cwd);
  const runFresh = isRunFresh(guildRoot, runId, runIdSource);
  if (!runFresh) return null;

  const tierModels = readConfiguredTierModels(
    guildRoot,
    resolveHostResolution(process.env).id,
  );
  const result = resolveTierDispatch({
    toolInput: payload.tool_input,
    attr,
    prompt,
    runId,
    tierModels,
    overrideEngaged: isUntieredOverrideEngaged(process.env),
    runFresh,
  });
  if (!result.recorded) return null;

  const message =
    result.decision === "deny"
      ? buildTierDenyMessage(result, tierModels)
      : buildTierRecordMessage(result, tierModels);

  // ── Receipt: the resurrected SKILL.md:113 dispatch line ──────────────────
  const ts = new Date().toISOString();
  const laneEnv = process.env["GUILD_LANE_ID"];
  const laneId =
    typeof laneEnv === "string" && laneEnv.length > 0 && isSafeLaneId(laneEnv)
      ? laneEnv
      : undefined;
  const runDir = runDirOverride() ?? resolveRunDir(cwd, runId);
  try {
    appendTierDispatchEvent(
      runDir,
      buildTierDispatchEvent({
        runId,
        ts,
        spanId: genSpanId(runId, TIER_DISPATCH_EVENT, ts, result.specialist ?? "main"),
        result,
        detail: message,
        ...(laneId !== undefined ? { laneId } : {}),
      }),
    );
  } catch {
    /* telemetry must never block the gate */
  }

  // Audit-rail twin — ONLY for a genuine untiered violation (reason
  // "missing_model"): that is the one case the `tier_dispatch_untiered` event
  // name is accurate for (adversarial review finding #6). A `tier_unverifiable`
  // or `tier_model_mismatch` record carries an explicit model — it is NOT
  // untiered, so labeling it so would poison security analytics. Compliant
  // dispatches never emit a twin (the tier-dispatch sink already carries the
  // complete per-dispatch record).
  if (result.reason === "missing_model" && result.decision !== "pass") {
    try {
      appendSecurityEvent(
        runDir,
        buildSecurityEvent({
          run_id: runId,
          lane_id: laneId,
          event_type: "tier_dispatch_untiered",
          decision: result.decision === "deny" ? "deny" : "allow",
          tool: "Agent",
          detail: message,
        }),
      );
    } catch {
      /* telemetry must never block the gate */
    }
  }

  // The print half of the "never silent" mandate — restore the dispatch line on
  // stderr for every Guild-lane dispatch, not just the violations. The message
  // is built only from bounded identifiers (role, model, tier tokens, bounded
  // config values), but pass it through the shared redaction anyway so no path
  // out of this guard can print an unredacted config/detail value (round 2, P1).
  const safeMessage = redactTierField(message);
  process.stderr.write(
    result.decision === "pass"
      ? `[pre-tool-use] guild-tier: ${result.model} · ${result.decision} — ${safeMessage}\n`
      : `warn: [pre-tool-use] ${safeMessage}\n`,
  );
  return { deny: result.decision === "deny", message };
}

/** Emit the #60 deny decision. The caller must then own stdout for this event. */
function emitTierDispatchDeny(message: string): void {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: message,
      },
    }),
  );
}

// ── Main ───────────────────────────────────────────────────────────────────

export async function main(): Promise<void> {
  const raw = await readHookStdin();
  let payload: GuildHookEvent = {};
  try {
    payload = emitClaudeHookEvent(raw);
  } catch {
    process.stderr.write("warn: [pre-tool-use] invalid JSON on stdin; skipping.\n");
    return;
  }

  const cwd = process.env["GUILD_CWD"] ?? payload.cwd ?? process.cwd();

  // KTD23: a future layout is not ours to read or write. This is a security gate,
  // so skipping it would let every tool through: DENY the call (fail closed), and
  // do it before any guard below writes a receipt into that .guild/.
  try {
    ensureStorageLayout(resolveGuildRoot(cwd), { detectOnly: true });
  } catch (e) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: e instanceof Error ? e.message : String(e),
        },
      }),
    );
    // No tool_call_denied here: a future layout is not ours to write, so this
    // denial stays unobservable in the trace by design.
    return;
  }

  // Both dispatch guards run BEFORE capability enforcement so an `Agent`
  // dispatch defect is DENIED outright and can never be downgraded to an `ask`
  // (and then approved) by a capability-scope gate. Each is scoped tightly to
  // the `Agent` tool inside an active run and falls through untouched otherwise.
  // Whichever denies owns stdout for this event, so the rest is skipped.
  //
  // #56 backend-degradation detector. EVALUATED FIRST (before #58 can own
  // stdout) so its receipt is written even when the same dispatch is ALSO
  // persona-stripped — the two defects are independent audit dimensions and a
  // #58 deny must not swallow the #56 record. It does not emit its decision
  // here, only its receipts.
  const backend = evaluateBackendDegradation(payload, cwd);

  // #60 tier-scoring guard. Evaluated alongside #56 and for the same reason: its
  // receipt is the run-record dispatch line and must exist even when another
  // guard owns stdout for this event. It emits its decision LAST of the three —
  // a stripped persona (#58) and a wrong backend (#56) are the more specific
  // defects, and under the team backend the lane never takes a `model` param at
  // all (panes carry the tier on the teammate definition).
  const tier = evaluateTierDispatch(payload, cwd);

  // #58 dispatch-integrity guard — fail closed on a persona-stripped Guild
  // specialist dispatch. It emits first when both fire: a stripped persona is
  // the more specific defect, and the #56 receipt is already on disk.
  if (runDispatchIntegrityGuard(payload, cwd)) return;

  // #56 deny — runs before capability enforcement for the same reason the #58
  // guard does: a backend downgrade must not be reachable through an `ask` a
  // capability gate could approve. A recorded/overridden allow falls through so
  // the rest of the hook (telemetry sidecar) still runs.
  if (backend !== null && backend.deny) {
    emitBackendDegradationDeny(backend.message);
    traceToolDenial(payload, cwd, "backend_degradation", "permission_denied");
    return;
  }

  // #60 deny — before capability enforcement for the same reason as the two
  // above: an untiered dispatch must not be reachable through an `ask` a
  // capability gate could approve. A recorded/overridden allow falls through so
  // the rest of the hook (telemetry sidecar) still runs.
  if (tier !== null && tier.deny) {
    emitTierDispatchDeny(tier.message);
    traceToolDenial(payload, cwd, "tier_dispatch", "permission_denied");
    return;
  }

  const runId = resolveRunId(cwd);
  const validRunId =
    typeof runId === "string" && runId.length > 0 && isSafeRunId(runId) ? runId : null;

  // PCL-09 must run before any approvable security gate and before the legacy
  // no/invalid-run early returns below. Otherwise capability enforcement could
  // turn a hard missing-receipt refusal into an `ask` which a user may approve.
  const compatibilitySkill = evaluateCompatibilitySkillUse({
    payload,
    projectRoot: resolveGuildRoot(cwd),
    runId: validRunId,
    env: process.env,
  });
  if (compatibilitySkill.status === "denied") {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: compatibilitySkill.reason,
        },
      }),
    );
    // Only a catalog miss means the capability is absent; a resolver mode is a
    // policy; every other PCL-09 refusal is a missing receipt observation.
    traceToolDenial(
      payload,
      cwd,
      "compatibility_skill",
      /absent from the valid compatibility catalog/.test(compatibilitySkill.reason)
        ? "unsupported_tool"
        : /unavailable in resolver mode/.test(compatibilitySkill.reason)
          ? "permission_denied"
          : "unavailable_observation",
    );
    return;
  }

  // KTD28 — the assignment's tool projection. A hard DENY, so it runs BEFORE the
  // security enforcement below: that gate can answer `ask`, and an operator
  // approving the ask must never run a tool the worker was not granted (the same
  // reason PCL-09 runs first).
  if (runProjectionGate(payload, cwd)) return;

  // CD21 — a lane worker naming a run binding.json is a hard deny.
  if (runLaneBindingPathGate(payload, cwd)) return;

  // D-PROBE ingest pause — a hard deny on a paused candidate, before any gate
  // that could answer an approvable `ask` for the same write.
  if (runIngestPauseGate(payload, cwd)) return;

  // 3.4.0 — a forged approval pin, or a project tool whose pin no longer
  // matches, is a hard deny before any gate that could answer `ask`.
  if (runProjectToolGate(payload, cwd)) return;

  // KTD35 — a lane worker's wiki write is a hard deny, before any gate that
  // could answer an approvable `ask` for the same write.
  if (runLaneWikiWriteGate(payload, cwd)) return;

  // A host-tool write into a run that has its close record is a hard deny.
  if (runClosedRunWriteGate(payload, cwd)) return;
  // Layout 3 — a direct wiki write by any caller is a hard deny; the journaled
  // wiki write operation is the only path.
  if (runWikiDirectWriteGate(payload, cwd)) return;

  // #108 / D2 — a prose write carrying a credential shape is a hard deny naming
  // the span; prose is never rewritten in place downstream.
  if (runProseCredentialGate(payload, cwd)) return;

  // v2 security ADR — capability-scope enforcement + MCP description hash-pin.
  // Runs BEFORE the boundary guard so a security gate owns stdout for this
  // event. If it emits a permission decision, skip everything else and return.
  if (runSecurityEnforcement(payload, cwd)) return;

  // P5-boundary-001 — additive Guild-owned-file boundary guard. Runs for
  // EVERY Write/Edit regardless of the telemetry run-id gating below. If it
  // surfaces the always-ask/deny channel it owns stdout for this event; skip
  // the sidecar write and return.
  //
  // HK-07: thread degrade context so the boundary-guard ask is also covered
  // (both ask-emitting paths must degrade when the host lacks PreToolUse ask).
  {
    const bgHostSupportsAsk = hostSupportsPreToolUseAsk(cwd);
    const bgRunId = resolveRunId(cwd);
    const bgRunDir =
      bgRunId !== undefined
        ? (runDirOverride() ??
            path.join(durableGuildDir(resolveGuildRoot(cwd)), "runs", bgRunId))
        : undefined;
    const bgLaneEnv = process.env["GUILD_LANE_ID"];
    const bgLaneId =
      typeof bgLaneEnv === "string" && bgLaneEnv.length > 0 ? bgLaneEnv : undefined;
    const bgDispatchRung = (process.env["GUILD_DISPATCH_RUNG"] ?? "").trim() || undefined;
    if (
      runBoundaryGuard(payload, cwd, {
        hostSupportsAsk: bgHostSupportsAsk,
        runId: bgRunId,
        runDir: bgRunDir,
        laneId: bgLaneId,
        dispatchRung: bgDispatchRung,
      })
    )
      return;
  }

  if (typeof runId !== "string" || runId.length === 0) {
    process.stderr.write(
      "warn: [pre-tool-use] GUILD_RUN_ID unset and current-run-id missing — falling through (no sidecar write).\n",
    );
    return;
  }
  if (!isSafeRunId(runId)) {
    process.stderr.write(
      "warn: [pre-tool-use] invalid GUILD_RUN_ID/current-run-id — falling through (no sidecar write).\n",
    );
    return;
  }

  const toolName = payload.tool_name ?? "";
  if (!isKnownTool(toolName)) {
    // Unknown tool — log + bail. We do NOT write a sidecar with an
    // off-enum tool because the post-handler/orphan-sweep would emit
    // an event that fails validation downstream.
    process.stderr.write(
      `warn: [pre-tool-use] tool '${toolName}' not in closed enum; skipping.\n`,
    );
    return;
  }

  const runDir =
    runDirOverride() ??
    path.join(durableGuildDir(resolveGuildRoot(cwd)), "runs", runId);
  const laneId = process.env["GUILD_LANE_ID"];

  const entry: SidecarPreEntry = {
    run_id: runId,
    tool: toolName,
    ts_pre: new Date().toISOString(),
    command_redacted: renderCommand(toolName, payload.tool_input),
  };
  if (typeof laneId === "string" && laneId.length > 0 && isSafeLaneId(laneId)) {
    entry.lane_id = laneId;
  } else if (typeof laneId === "string" && laneId.length > 0) {
    process.stderr.write(
      "warn: [pre-tool-use] invalid GUILD_LANE_ID — omitting lane_id.\n",
    );
  }

  try {
    appendSidecarPre(runDir, entry);
  } catch (err) {
    process.stderr.write(
      `warn: [pre-tool-use] sidecar write failed: ${
        err instanceof Error ? err.message : String(err)
      }\n`,
    );
  }

  // G5(d): per-tool lifecycle bound — a soft advisory checkpoint when a SINGLE
  // agentic turn has made an unbounded number of tool calls with no
  // checkpoint back to the user. Runs LAST (lowest priority) — every guard
  // above it may already have claimed stdout and returned before this point;
  // this is advisory-only (`ask`, never `deny`) and must never override a
  // security decision. Fail-open: evaluateToolTurnBound never throws, but the
  // whole block is wrapped anyway so a future change to it can never turn an
  // advisory checkpoint into a blocked tool call.
  let askedTurnBound = false;
  try {
    const bound = evaluateToolTurnBound(runDir);
    if (bound.ask) {
      askedTurnBound = true;
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "ask",
            permissionDecisionReason: buildToolTurnAskReason(bound, toolName),
          },
        }),
      );
    }
  } catch (err) {
    process.stderr.write(
      `warn: [pre-tool-use] tool-turn-bound eval failed: ${
        err instanceof Error ? err.message : String(err)
      }\n`,
    );
  }

  // G04 R2: only a dispatch every gate above let through (no deny, no ask).
  if (toolName === "Agent" && !askedTurnBound) traceAgentPromptSent(payload, cwd);
}

/** Where a failed run of this hook reports and exits; injectable so the wrapper is testable. */
export interface FailClosedIo {
  cwd: string;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  exit: (code: number) => void;
}

/**
 * Fail closed when the hook itself throws. This hook is the security gate, so
 * an unhandled error on a Guild root must DENY the tool call, not let it run.
 * Outside a Guild root the hook has no authority and stays silent (exit 0).
 * TRAP: the deny goes out as both the decision JSON and exit code 2, because an
 * earlier guard may already have written to stdout before the throw.
 */
export function denyOnThrow(
  err: unknown,
  io: FailClosedIo = {
    cwd: process.env["GUILD_CWD"] ?? process.cwd(),
    stdout: (text) => void process.stdout.write(text),
    stderr: (text) => void process.stderr.write(text),
    exit: (code) => hookExit(code),
  },
): void {
  const reason = err instanceof Error ? err.message : String(err);
  io.stderr(`fatal: [pre-tool-use] ${reason}\n`);
  let onGuildRoot = true;
  try {
    onGuildRoot = fs.existsSync(durableGuildDir(resolveGuildRoot(io.cwd)));
  } catch {
    onGuildRoot = true;
  }
  if (!onGuildRoot) {
    io.exit(0);
    return;
  }
  io.stdout(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `Guild security hook failed closed: ${reason}`,
      },
    }),
  );
  io.exit(2);
}

export const hook = defineHook({
  name: "pre-tool-use",
  main,
  fatal: (err: unknown) => denyOnThrow(err),
});
