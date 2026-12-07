/**
 * PreToolUse dispatch gates: dispatch integrity (#58), backend degradation
 * (#56/#93) and tier scoring (#60), plus the gate verdict and context types
 * every PreToolUse gate shares. The hook entry hooks/pre-tool-use.ts runs them.
 */

import { resolveGuildRoot } from "../../domains/state/index.js";

import { isSafeLaneId, isSafeRunId } from "../../domains/telemetry/index.js";

// ── v2 security ADR (hook-side): capability-scope enforcement, security-event
// log, and MCP description hash-pin. Schema/settings bound BY POINTER — see
// each lib header. (ADR: v2-security-and-untrusted-content (workspace wiki))

// HK-06: bus surface — approval_request writes go through scrubbedWrite.

import {
  appendSecurityEvent,
  buildSecurityEvent,
  resolveHostResolution,
  resolveRunDir,
} from "../../domains/security";
// ISSUE #94: the manifest-absent fallback for `pre_tool_use_ask` reads the same
// capability rows the manifest is rendered from — see hostSupportsPreToolUseAsk.

import {
  describeViolation,
  dispatchViolations,
  resolveDispatchAttribution,
} from "../../domains/dispatch/index.js";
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
} from "../../domains/dispatch/index.js";
// #60 tier-scoring guard — execute-plan's "the Agent `model` param is the only
// tiering lever, and it is REQUIRED" prose as code, plus the SKILL.md:113
// dispatch line as a run-record receipt. See lib/tier-dispatch.ts header.
import {
  appendTierDispatchEvent,
  buildTierDenyMessage,
  buildTierRecordMessage,
  buildTierDispatchEvent,
  isUntieredOverrideEngaged,
  readConfiguredTierModels,
  resolveTierDispatch,
  TIER_DISPATCH_EVENT,
} from "../../domains/dispatch/index.js";
import { redactField as redactTierField } from "../../domains/security";
import { genSpanId } from "../../domains/telemetry/index.js";

import { resolveHookRunId } from "./hook-binding.js";
// G5(d) — per-tool lifecycle bound (v23x-deferred-followups rf-wi-05, origin
// oir-wi-59). See lib/tool-turn-bound.ts header for the full mechanism.

// L5a: host-neutral hook payload + Claude emitter. PreToolUsePayload is now the
// shared `GuildHookEvent`; for Claude the emitter mapping is the identity, so the
// PreToolUse security behavior is preserved byte-for-byte.
import { type GuildHookEvent } from "../../domains/kernel/index.js";

import { runDirOverride } from "../../domains/state/index.js";

/** GUILD_RUN_ID, else the run of the event's session. No pointer file is read. */
export function resolveRunId(cwd: string): string | undefined {
  return resolveHookRunId(resolveGuildRoot(cwd));
}

// ── B01H: tool_call_denied at the permission decision ──────────────────────

/**
 * Why a deny was emitted. A permission refusal is never proof that Guild lacks
 * a tool, so the three stay distinct and map onto the closed denial causes.
 */
export type DenialReason = "permission_denied" | "unsupported_tool" | "unavailable_observation";

// ── Gates ──────────────────────────────────────────────────────────────────
//
// Every PreToolUse check is a gate: it reads the call and returns a verdict or
// nothing. The handler (main) merges verdicts: deny beats ask, ask beats allow,
// and within one decision the lowest rank wins. A gate's effects (audit records,
// approval requests) and the denial trace run only for the verdict that wins.

/** What one gate decided about this call. */
export interface GateVerdict {
  readonly decision: "deny" | "ask";
  /** The permissionDecisionReason the host shows. */
  readonly reason: string;
  /** The tool_call_denied trace of this decision. */
  readonly trace?: { readonly cause: string; readonly kind: DenialReason };
  /** Audit records and approval requests that belong to this decision. */
  readonly effects?: () => void;
}

export interface GateContext {
  readonly payload: GuildHookEvent;
  readonly cwd: string;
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
//   - only inside a resolvable Guild run (GUILD_RUN_ID / the session's run);
//   - only when isPersonaStrippedDispatch — i.e. generic type ∧ specialist
//     adoption ∧ no GUILD_AGENT_DEFINITION.
// A correctly-carried project dispatch (definition present), a shipped agent
// dispatched by name (non-generic), a generic learn/fan-out lane (no adoption
// signature), and any non-Guild Agent call all fall through untouched.

/**
 * A best-effort guild.security_event.v1 is recorded when this deny wins, but the
 * deny NEVER depends on the log write succeeding.
 */
export function dispatchIntegrityGate({ payload, cwd }: GateContext): GateVerdict | null {
  if (payload.tool_name !== "Agent") return null;

  // Only inside an active Guild run — non-Guild sessions are never gated.
  const runId = resolveRunId(cwd);
  if (typeof runId !== "string" || runId.length === 0) return null;

  const attr = resolveDispatchAttribution(payload.tool_input);
  if (attr === null) return null;
  const violations = dispatchViolations(attr);
  if (violations.length === 0) return null;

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

  return {
    decision: "deny",
    reason,
    trace: { cause: "dispatch_integrity", kind: "permission_denied" },
    effects: () => {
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
    },
  };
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
//     run from a long-finished session never gates);
//   - only when the run's resolved-settings snapshot proves the configured
//     agent_mode (no snapshot ⇒ no proof ⇒ no gate);
//   - only when the dispatching process is the LEAD (a specialist already
//     running in a pane that spawns a helper is not degrading anything);
//   - only for a Guild LANE dispatch, and only STRUCTURED lane evidence blocks.
// A learn-lane generic fan-out, an Explore sweep, an `agent`/`subagent`-mode run
// (where Agent dispatch is the DESIGNED path), and any non-Guild Agent call all
// fall through untouched.

/** The detector's outcome, when it produced one. */
export interface BackendGuardOutcome {
  /** True when the dispatch must be denied and this message shown. */
  deny: boolean;
  message: string;
}

/**
 * Evaluate the detector AND emit its receipts. Returns null when the dispatch is
 * clean (or unprovable) and undecided otherwise.
 *
 * Receipt emission is deliberately SEPARATE from the deny: a dispatch that is
 * both persona-stripped AND backend-degraded must still leave a
 * `backend_degradation` receipt whichever deny wins (adversarial review round 1,
 * finding 6).
 */
export function evaluateBackendDegradation(
  payload: GuildHookEvent,
  cwd: string,
): BackendGuardOutcome | null {
  if (payload.tool_name !== "Agent") return null;

  // The run id's PROVENANCE decides whether a freshness test applies: an
  // explicit GUILD_RUN_ID is bound identity; a run found through the session
  // must additionally prove freshness.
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

/** #56 as a gate: the receipts are written as it evaluates, for every dispatch. */
export function backendDegradationGate({ payload, cwd }: GateContext): GateVerdict | null {
  const outcome = evaluateBackendDegradation(payload, cwd);
  if (outcome === null || !outcome.deny) return null;
  return { decision: "deny", reason: outcome.message, trace: { cause: "backend_degradation", kind: "permission_denied" } };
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
export interface TierGuardOutcome {
  /** True when the dispatch must be denied and this message shown. */
  deny: boolean;
  message: string;
}

/**
 * Evaluate the tier guard AND emit its receipts. Returns null when the dispatch
 * is not a gateable Guild lane.
 *
 * Receipt emission is deliberately SEPARATE from the deny, for the same reason
 * #56's is: a dispatch that is both persona-stripped/backend-degraded AND
 * untiered must still leave its tier receipt whichever deny wins — they are
 * independent audit dimensions.
 */
export function evaluateTierDispatch(
  payload: GuildHookEvent,
  cwd: string,
): TierGuardOutcome | null {
  if (payload.tool_name !== "Agent") return null;

  // Same run-identity provenance rule as #56: an exported GUILD_RUN_ID (or a
  // dispatch naming this run in its own descriptor env) is trusted identity; a
  // run found through the session must additionally prove freshness.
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

/** #60 as a gate: its run-record dispatch line is written as it evaluates, for every dispatch. */
export function tierDispatchGate({ payload, cwd }: GateContext): GateVerdict | null {
  const outcome = evaluateTierDispatch(payload, cwd);
  if (outcome === null || !outcome.deny) return null;
  return { decision: "deny", reason: outcome.message, trace: { cause: "tier_dispatch", kind: "permission_denied" } };
}
