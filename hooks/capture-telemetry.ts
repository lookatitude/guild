#!/usr/bin/env -S npx tsx
/**
 * hooks/capture-telemetry.ts
 *
 * Events:  PostToolUse | SubagentStop | UserPromptSubmit
 * Purpose: Appends one NDJSON event line per invocation.
 *   Primary (canonical): .guild/runs/<run-id>/logs/v1.4-events.jsonl
 *            This is the plugin↔benchmark contract boundary
 *            (docs/v2/observability.html) and the trace source for
 *            guild-telemetry MCP queries. HK-01/HK-02 route ALL telemetry
 *            events (incl. SubagentStop, UserPromptSubmit, loop_round_start/
 *            end, codex_review_round) here with trace_event.v2 additive fields
 *            — EXCEPT PostToolUse, see the double-logging note below.
 *   Mirror (legacy fallback): .guild/runs/<run-id>/events.ndjson
 *            Kept for backward-compatibility with tooling that reads the legacy
 *            path. Receives identical event lines for EVERY event type
 *            (including PostToolUse) — best-effort, non-blocking.
 *
 * De-duplication (audit "PostToolUse double-logging"): hooks.json's PostToolUse
 * matcher runs BOTH this script and hooks/post-tool-use.ts, and post-tool-use.ts
 * already emits the schema-validated `tool_call` event (one of the v1.4
 * 12-type union — see lib/v1.4/log-jsonl-schema.ts) into the SAME canonical
 * `logs/v1.4-events.jsonl`, via the locked/validated `appendEvent()` API and
 * with richer fields (Pre/Post pairing, latency_ms, result excerpt, orphan
 * sweep, trace-v2 tokens). This script's own ad-hoc `event: "PostToolUse"`
 * line is NOT a member of that schema and was being raw-appended alongside it
 * — a straight ~2x event count inflation on every tool call, double-counted
 * in trace_cost_rollup. Fix: this script SKIPS the canonical-file write only
 * for `event === "PostToolUse"` (post-tool-use.ts is the sole canonical writer
 * for tool-call lines); the legacy events.ndjson mirror is unchanged (still
 * receives PostToolUse, for any consumer that hasn't migrated). All OTHER
 * event types this script handles (SubagentStop, UserPromptSubmit, loop_*,
 * codex_review_round) are untouched — post-tool-use.ts has no equivalent for
 * those. See hooks/maybe-reflect.ts's gateCheck() for the paired update: it
 * now recognizes canonical `tool_call` (from post-tool-use.ts) as well as the
 * legacy `PostToolUse` shape (from events.ndjson / older logs) for its
 * "file edited" + "no error" heuristic checks.
 *
 * Event schema:
 * {
 *   "ts":             "<ISO-8601>",
 *   "event":          "PostToolUse | SubagentStop | UserPromptSubmit | loop_round_start | loop_round_end | codex_review_round",
 *   "tool":           "<tool name, empty for SubagentStop/UserPromptSubmit>",
 *   "specialist":     "<agent name if applicable, empty for main session>",
 *   "payload_digest": "<short signature of inputs, not full payload>",
 *   "ok":             <bool>,
 *   "ms":             <duration ms if known, 0 otherwise>,
 *   "model":          "<model name if provided in payload, omitted otherwise>",
 *   "prompt":         "<user prompt text, UserPromptSubmit only; omitted otherwise>",
 *   "loop_layer":     "<L1|L2|L3|L4|security-review — loop events only>",
 *   "loop_round":     <1-indexed round number — loop events only>,
 *   "loop_gate":      "<G-spec|G-plan|G-diagnose|G-lane:<lane-id> — codex_review_round only>",
 *   "loop_terminated":<bool — loop_round_end/codex_review_round only>,
 *   // ── guild.trace_event.v2 additive fields (D-OBS-1; OPTIONAL, absence valid) ──
 *   "span_id":        "<sha256(run_id|event|ts|actor_id)[0:16] — D-OBS-6>",
 *   "parent_span_id": "<GUILD_PARENT_SPAN_ID env, when threaded>",
 *   "tier":           "<GUILD_TIER env: cheap|mid|powerful>",
 *   "model":          "<GUILD_MODEL env > payload.model>",
 *   "tokens":         { "input", "output", "cached", "cost_usd" } // LLM-call events only,
 *   "payload_ref":    "logs/payloads/<span_id>.json — guild.trace_payload.v1 sidecar (D-OBS-2)"
 * }
 *
 * Payload sidecar (D-OBS-2): a redacted structured body is written to
 * <runDir>/logs/payloads/<span_id>.json (schema guild.trace_payload.v1) via the
 * secrets gatekeeper. Raw provider prompts are NEVER stored — only the scrubbed
 * structured body. payload_ref on the event points at the sidecar. Sidecars are
 * size-capped (SIDECAR_MAX_BYTES) and share events.ndjson's retention story.
 *
 * Run-id resolution (T3b, session_context §5): the explicit binding env
 * (GUILD_RUN_ID [+ GUILD_RUN_BINDING_REF]) verified against the run's minted
 * binding — ONLY. No sentinel read, no session_id/date fallback: telemetry is
 * a runtime write and fails closed (binding_rejected, no write) without a
 * verifiable binding.
 *
 * Working directory resolution (priority order):
 *   1. GUILD_CWD env var (set by tests)
 *   2. stdin payload cwd field
 *   3. process.cwd()
 *
 * Stdin:   JSON — Claude Code hook payload (PostToolUse / SubagentStop / UserPromptSubmit).
 * Stdout:  Silent — Claude Code may consume stdout.
 * Stderr:  Error messages on failure (telemetry failures must not block tool execution).
 * Exit:    Always 0 — telemetry failures must not block tool execution.
 *
 * Runner:  npx -y tsx hooks/capture-telemetry.ts
 *
 * Retention: events.ndjson is append-only and grows unbounded. Consuming repos
 * should periodically archive/rotate `.guild/runs/<run-id>/events.ndjson` files
 * (the P5 audit flags this for a future retention/rotation policy). For now,
 * manual cleanup via `find .guild/runs -name events.ndjson -mtime +30` is a
 * reasonable default.
 *
 * Manual smoke test:
 *   mkdir -p /tmp/guild-smoke/.guild/runs/test-run
 *   cat hooks/fixtures/post-tool-use.json | \
 *     (cd /tmp/guild-smoke && GUILD_RUN_ID=test-run npx -y tsx /path/to/hooks/capture-telemetry.ts)
 *   cat /tmp/guild-smoke/.guild/runs/test-run/events.ndjson
 */

import { defineHook, hookExit } from "../src/runtime/hooks/hook-io.js";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import { resolveGuildRoot } from "../src/domains/state/index.js";
import { emitClaudeHookEvent, type GuildHookEvent } from "../src/domains/kernel/index.js";
import { readHookStdin } from "../src/runtime/hooks/hook-io.js";

// ── v2 security ADR (D-SECRETS): scrub the one raw free-text field that lands
// in telemetry (the UserPromptSubmit prompt) through the built-in redaction +
// the operator's secrets_policy.redaction_patterns, honoring fail_mode_telemetry.
// Schema/settings bound BY POINTER — see lib/security/* headers.
import { authorizeHookWrite, formatBindingRejected } from "../src/runtime/hooks/hook-binding.js";
import { readSecurityConfig } from "../src/domains/security";
import { applySecretsPolicy, resolveTelemetryField } from "../src/domains/security";
import { appendSecurityEvent, buildSecurityEvent, resolveRunDir } from "../src/domains/security";
import {
  emitTraceEvent,
  makeAnalysisTraceEvent,
  type AnalysisEventClass,
} from "../src/domains/telemetry/index.js";

// ── v2 observability ADR (D-OBS-1/2/6): guild.trace_event.v2 additive fields,
// deterministic hook-side span ids, and the redacted guild.trace_payload.v1
// sidecar. Schema/contracts bound BY POINTER — see lib/trace-v2.ts header
// (ADR: v2-observability-and-replay (workspace wiki) + contract-map §B-post).
import {
  genSpanId,
  isLlmCallEvent,
  normalizeTokens,
  pruneUndefined,
  resolveTraceV2Fields,
  writePayloadSidecar,
  type TraceTokens,
} from "../src/domains/telemetry/index.js";
// T10 (KTD23/R45): the layout bootstrap, fail-open wrapper for hook entries.
import { ensureStorageLayout } from "../src/runtime/hooks/ensure-layout.js";
import { runDirOverride } from "../src/domains/state/index.js";
import { durableGuildDir, guardRunWrite } from "../src/domains/state";

// ── Types ──────────────────────────────────────────────────────────────────

// HookPayload is now the host-neutral `GuildHookEvent` (lib/guild-hook-event.ts):
// one normalized shape the telemetry/security/trace hooks share, produced by the
// per-host emitter. For Claude the mapping is the identity, so behavior is
// preserved byte-for-byte.

interface TelemetryEvent {
  ts: string;
  event: string;
  tool: string;
  specialist: string;
  payload_digest: string;
  ok: boolean;
  ms: number;
  model?: string;
  prompt?: string;
  // loop_round_start / loop_round_end extra fields
  loop_layer?: string;
  loop_round?: number;
  loop_gate?: string;
  loop_terminated?: boolean;
  // ── guild.trace_event.v2 additive fields (D-OBS-1; optional, absence valid) ──
  span_id?: string;
  parent_span_id?: string;
  tier?: string;
  tokens?: TraceTokens;
  payload_ref?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

/** Short deterministic digest of an arbitrary value (first 12 hex chars of sha256). */
function digest(value: unknown): string {
  const str = typeof value === "string" ? value : JSON.stringify(value ?? "");
  return crypto.createHash("sha256").update(str).digest("hex").slice(0, 12);
}

/**
 * F8: a signature is a typed grouping key. Host-supplied gate/layer text may
 * carry whitespace ("G-lane: B01"), which would split one gate into several
 * keys, so whitespace runs collapse to "_" and the token is length-capped.
 */
function signatureToken(value: string | undefined, fallback: string): string {
  const token = (value ?? "").trim().replace(/\s+/g, "_").slice(0, 120);
  return token.length > 0 ? token : fallback;
}

/**
 * Determine if the tool response signals an error.
 * Treats explicit success:false or presence of error field as not-ok.
 */
function isOk(payload: GuildHookEvent): boolean {
  const resp = payload.tool_response;
  if (resp === null || resp === undefined) return true;
  if (typeof resp === "object") {
    const r = resp as Record<string, unknown>;
    if (r["success"] === false) return false;
    if (typeof r["error"] === "string" && r["error"].length > 0) return false;
  }
  return true;
}

/**
 * T3b (session_context §5): telemetry is a runtime WRITE — its run identity
 * comes from the explicit binding env only and the write is verified against
 * the run's minted binding (authorizeHookWrite). The old chain (current-run-id
 * sentinel → run-<session_id> → date fallback) is retired: a sentinel never
 * authorizes a write (moving it mid-run must not redirect telemetry, SC-1) and
 * a fabricated fallback run was an unbound write. Returns null on refusal —
 * the caller skips every write for this event.
 */
function resolveBoundRunId(cwd: string): string | null {
  const auth = authorizeHookWrite(resolveGuildRoot(cwd));
  if (auth.ok === false) {
    process.stderr.write(formatBindingRejected("capture-telemetry", auth));
    return null;
  }
  return auth.run_id;
}

// ── Main ───────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const raw = await readHookStdin();

  let payload: GuildHookEvent = {};
  try {
    payload = emitClaudeHookEvent(raw);
  } catch {
    // Invalid JSON — log to stderr and exit 0 (must not block)
    process.stderr.write("[capture-telemetry] WARN: invalid JSON on stdin; skipping.\n");
    hookExit(0);
  }

  // Resolve run context — explicit binding env ONLY, verified before any
  // write (T3b, session_context §5). No sentinel, no session/date fallback.
  const cwd = process.env["GUILD_CWD"] ?? payload.cwd ?? process.cwd();

  // T10 (KTD23): layout bootstrap on a write-capable entry. A hook can be the
  // first thing to touch a root after an upgrade landed, so it runs the
  // bootstrap itself; on a current root this is a stat plus one marker read.
  // Fail-open by contract — a refused root still exits 0.
  const layout = ensureStorageLayout(cwd, "capture-telemetry");
  // KTD23 fails CLOSED on a layout this build does not understand: a future
  // marker means every write below would land in a root that is not ours.
  if (!layout.ok) {
    process.stderr.write(`warn: [capture-telemetry] .guild layout refused (${layout.refused}) — no writes\n`);
    return;
  }

  const runId = resolveBoundRunId(cwd);
  if (runId === null) hookExit(0); // fail closed: no write, never block the session

  // Build event
  const eventName = payload.hook_event_name ?? "PostToolUse";
  const tool =
    eventName === "SubagentStop" || eventName === "UserPromptSubmit"
      ? ""
      : (payload.tool_name ?? "");
  const specialist = payload.agent_name ?? "";
  const payloadDigest = digest(
    payload.tool_input ?? payload.stop_reason ?? payload.prompt ?? ""
  );
  const ok = isOk(payload);
  const ms = typeof payload.duration_ms === "number" ? payload.duration_ms : 0;
  // Single ts shared by the event line, its span_id, and the sidecar so they
  // all join deterministically (D-OBS-6 span = sha256(run|event|ts|actor)).
  const ts = new Date().toISOString();
  const actorId = specialist || "main";

  const event: TelemetryEvent = {
    ts,
    event: eventName,
    tool,
    specialist,
    payload_digest: payloadDigest,
    ok,
    ms,
  };
  // `model` is resolved below via the v2 helper (GUILD_MODEL env > payload.model).
  // The secrets gatekeeper is read once and reused by the prompt scrub (below)
  // and the v2 payload-sidecar redactor (D-OBS-2).
  const secPolicy = readSecurityConfig(cwd).secrets_policy;
  if (eventName === "UserPromptSubmit" && typeof payload.prompt === "string") {
    // D-SECRETS: never write a raw prompt. Built-in redaction always runs;
    // secrets_policy.redaction_patterns layer on top; fail_mode_telemetry
    // decides what happens if a custom pattern fails to compile/apply.
    const scrub = applySecretsPolicy(payload.prompt, secPolicy);
    const resolved = resolveTelemetryField(scrub, secPolicy);
    if (resolved.value !== undefined) event.prompt = resolved.value;
    if (resolved.warn) {
      process.stderr.write(
        `[capture-telemetry] WARN: secrets_policy redaction_patterns failure on prompt (fail_mode_telemetry=${secPolicy.fail_mode_telemetry}): ${scrub.failures.join("; ")}\n`,
      );
      try {
        const evRunDir = runDirOverride() ?? resolveRunDir(cwd, runId);
        appendSecurityEvent(
          evRunDir,
          buildSecurityEvent({
            run_id: runId,
            event_type: "secret_scrub_failure",
            decision: secPolicy.fail_mode_telemetry === "closed" ? "deny" : "allow",
            tool: "",
            detail: `secrets_policy redaction_patterns failed on telemetry prompt: ${scrub.failures.join("; ")}`,
          }),
        );
      } catch {
        /* telemetry must never block */
      }
    }
  }
  // loop_round_start / loop_round_end / codex_review_round extra fields
  if (
    eventName === "loop_round_start" ||
    eventName === "loop_round_end" ||
    eventName === "codex_review_round"
  ) {
    if (typeof payload.loop_layer === "string") event.loop_layer = payload.loop_layer;
    if (typeof payload.loop_round === "number") event.loop_round = payload.loop_round;
    if (typeof payload.loop_gate === "string") event.loop_gate = payload.loop_gate;
    if (typeof payload.loop_terminated === "boolean") event.loop_terminated = payload.loop_terminated;
  }

  // ── guild.trace_event.v2 + payload sidecar (D-OBS-1/2/6) ────────────────────
  // Additive: the frozen v1 fields above are untouched; everything here is
  // optional. Compose with the secrets gatekeeper — never store a raw prompt.
  const runsDir = path.join(durableGuildDir(resolveGuildRoot(cwd)), "runs", runId);
  const redact = (s: string): string => applySecretsPolicy(s, secPolicy).value;
  const spanId = genSpanId(runId, eventName, ts, actorId);

  // Build the structured, redactable sidecar body from the payload. The prompt,
  // if any, is the ALREADY-scrubbed value (event.prompt) — never the raw text.
  const body: Record<string, unknown> = {};
  if (tool) body["tool"] = tool;
  if (payload.tool_input !== undefined) body["tool_input"] = payload.tool_input;
  if (payload.tool_response !== undefined) body["tool_response"] = payload.tool_response;
  if (typeof payload.stop_reason === "string") body["stop_reason"] = payload.stop_reason;
  if (specialist) body["agent_name"] = specialist;
  if (typeof event.prompt === "string") body["prompt"] = event.prompt;
  if (typeof event.loop_layer === "string") body["loop_layer"] = event.loop_layer;
  if (typeof event.loop_gate === "string") body["loop_gate"] = event.loop_gate;

  let payloadRef: string | undefined;
  if (Object.keys(body).length > 0) {
    payloadRef = writePayloadSidecar(
      runsDir,
      spanId,
      {
        runId,
        spanId,
        eventType: eventName,
        ts,
        actorId,
        parentSpanId: process.env["GUILD_PARENT_SPAN_ID"] || undefined,
        body,
      },
      redact,
    );
  }

  // tokens — D-OBS-1: only on LLM-call events, sourced from payload usage.
  const tokens: TraceTokens | undefined = isLlmCallEvent(eventName)
    ? normalizeTokens(payload.tokens ?? payload.usage)
    : undefined;

  Object.assign(
    event,
    pruneUndefined({
      ...resolveTraceV2Fields({
        runId,
        eventType: eventName,
        ts,
        actorId,
        payloadModel: payload.model,
        tokens,
        payloadRef,
      }),
    }),
  );

  // ── HK-01/HK-02: route to CANONICAL logs/v1.4-events.jsonl (primary) ─────
  // Per docs/v2/observability.html §"The canonical trace": the canonical sink
  // is `logs/v1.4-events.jsonl` (the plugin↔benchmark contract boundary).
  // `events.ndjson` becomes a LEGACY MIRROR ONLY — kept for backward compat
  // with any consumer that hasn't migrated to the canonical path.
  //
  // De-dup exception (see header): `PostToolUse` is the ONE event type this
  // script does NOT also write to the canonical file — hooks/post-tool-use.ts
  // already emits the richer, schema-validated `tool_call` line there for the
  // exact same tool invocation. Skipping here is what fixes the ~2x inflation;
  // the legacy mirror below is untouched (every event type still lands there).
  const eventLine = JSON.stringify(event) + "\n";
  const logsDir = path.join(runsDir, "logs");
  const canonicalFile = path.join(logsDir, "v1.4-events.jsonl");
  const legacyFile = path.join(runsDir, "events.ndjson");

  if (eventName !== "PostToolUse") {
    try {
      guardRunWrite(canonicalFile, () => {
        fs.mkdirSync(logsDir, { recursive: true });
        fs.appendFileSync(canonicalFile, eventLine, "utf8");
      });
    } catch (err) {
      process.stderr.write(
        `[capture-telemetry] ERROR: failed to write to canonical log (${canonicalFile}): ${
          err instanceof Error ? err.message : String(err)
        }\n`,
      );
      // Still exit 0 — telemetry failures must not block tool execution
    }
  }

  // RTE P2: emit the host-neutral semantic twin after the legacy hook mirror.
  // This record never carries raw prompt/tool bodies; payload_ref names the
  // already-redacted sidecar when one was safely written.
  const semanticClass: AnalysisEventClass | null =
    eventName === "UserPromptSubmit" ? "prompt_received" :
    eventName === "SubagentStop" ? "agent_response_received" :
    eventName === "loop_round_start" ? "loop_entered" :
    eventName === "loop_round_end" ? "loop_exited" :
    eventName === "codex_review_round" ? "gate_concluded" :
    null;
  if (semanticClass) {
    emitTraceEvent(
      makeAnalysisTraceEvent({
        ts,
        run_id: runId,
        lane_id: process.env["GUILD_LANE_ID"] ?? "",
        event_class: semanticClass,
        actor_type: eventName === "UserPromptSubmit" ? "user" : eventName === "SubagentStop" ? "agent" : "system",
        actor_id: actorId,
        span_id: spanId,
        parent_span_id: process.env["GUILD_PARENT_SPAN_ID"] || undefined,
        phase: process.env["GUILD_PHASE"] || undefined,
        task_id: process.env["GUILD_TASK_ID"] || undefined,
        prompt_hash: eventName === "UserPromptSubmit" ? payloadDigest : undefined,
        payload_ref: payloadRef,
        redaction: payloadRef ? "redacted" : "omitted",
        status: ok ? "ok" : "error",
        duration_ms: ms,
        tokens,
        config_snapshot_ref: fs.existsSync(path.join(runsDir, "plugin-config-snapshot.json"))
          ? "plugin-config-snapshot.json"
          : undefined,
        signature: eventName.startsWith("loop_")
          ? `${signatureToken(event.loop_layer, "unknown")}:${event.loop_round ?? 0}`
          : eventName === "codex_review_round"
            ? `${signatureToken(event.loop_gate, "review")}:${event.loop_round ?? 0}`
            : undefined,
      }),
      runsDir,
    );
  }

  // Legacy mirror — best-effort; a mirror failure is informational only.
  try {
    guardRunWrite(legacyFile, () => {
      fs.mkdirSync(runsDir, { recursive: true });
      fs.appendFileSync(legacyFile, eventLine, "utf8");
    });
  } catch (err) {
    process.stderr.write(
      `[capture-telemetry] WARN: mirror write to events.ndjson failed: ${
        err instanceof Error ? err.message : String(err)
      }\n`,
    );
  }
}

export const hook = defineHook({
  name: "capture-telemetry",
  main,
  fatal: (err: unknown) => {
    process.stderr.write(
      `[capture-telemetry] FATAL: ${err instanceof Error ? err.message : String(err)}\n`
    );
    hookExit(0); // Exit 0 always
  },
});
