/**
 * Run analysis detectors (C-DETECTORS/v1): the additive diagnostics read from
 * validated frozen rows and typed sidecars. Split out of run-analysis.ts.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { collapseSpanTwins, toolActionSignature } from "../capture/guild-trace-events";
import {
  type AnalysisCohort,
  type AnalysisFinding,
  asRecord,
  type AssessmentStatus,
  categoryOf,
  type DetectorId,
  type DetectorResult,
  type DetectorState,
  evidenceRunId,
  finding,
  hasOnlyKeys,
  type InputManifestEntry,
  type InstructionCheck,
  integerAtLeast,
  type LoadedEvent,
  nonEmptyString,
  type Recommendation,
  type RecommendationKind,
  type RecommendationScope,
  resolveRunInputFile,
  SAFE_ID,
  scalar,
  sha256,
  USAGE_METRICS,
  type UsageMetric,
  type UsageMetricAvailability,
  validEvidenceRef,
} from "./run-analysis-records";
import { GUILD_DIR_NAME } from "../../state";

// ─────────────────────────────────────────────────────────────────────────────
// C-DETECTORS/v1 additive diagnostics. Every detector reads only validated
// frozen rows plus typed sidecars named by an explicit payload_ref; each
// consumed sidecar byte enters diagnostics.input_manifest/input_hash. A
// missing input is unobservable, never a measured zero or a positive proof.
// ─────────────────────────────────────────────────────────────────────────────

export const DIAGNOSTICS_CONTRACT = "C-DETECTORS/v1" as const;
const HASH_REF = /^sha256:[a-f0-9]{64}$/;
const SIDECAR_MAX_BYTES = 1024 * 1024;
const LONG_LATENCY_MS = 30_000;
export const OUTLIER_MIN_COHORT = 5;
export const REPEAT_THRESHOLD = 2;
const SUBSTANTIVE_CLASSES = ["tool_call_started", "tool_call_finished", "tool_call_failed", "tool_call_denied", "agent_dispatched", "agent_prompt_sent"];
const RESULT_CLASSES = ["agent_response_received", "agent_handoff_written", "tool_call_finished", "tool_call_failed"];
const INPUT_CHANGE_CLASSES = ["prompt_received", "implementation_authorized", "config_snapshot_written"];
const DENIAL_CAUSES = ["policy", "user", "host_unavailable", "capability_absent"] as const;
const PROJECT_CAPABILITY_KINDS: Readonly<Record<string, RecommendationKind>> = Object.freeze({
  skill: "create_skill", agent: "create_agent", workflow: "update_workflow", knowledge: "update_knowledge", settings: "change_settings",
});
const PLUGIN_CAPABILITY_KINDS: Readonly<Record<string, RecommendationKind>> = Object.freeze({
  plugin_behavior: "tooling_gap", plugin_invariant: "bug_report",
});

/** Typed sidecar schema -> the analysis.v2 classes allowed to reference it. */
const SIDECAR_CARRIERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "guild.analysis_declaration.v1": ["run_started", "implementation_authorized"],
  "guild.instruction_evidence.v1": ["gate_concluded"],
  "guild.outcome_record.v1": ["gate_concluded"],
  "guild.capability_evidence.v1": ["tool_call_denied", "tool_call_failed"],
  "guild.lookup_result.v1": ["knowledge_lookup_result", "memory_lookup_result"],
  "guild.prompt_context.v1": ["prompt_normalized", "agent_prompt_sent"],
  "guild.phase_cursor.v1": ["run_closed", "phase_concluded"],
});
const SIDECAR_CARRIER_CLASSES = new Set(Object.values(SIDECAR_CARRIERS).flat());

export const arrayOf = (value: unknown, test: (item: unknown) => boolean): boolean => Array.isArray(value) && value.every(test);
const keysOf = (...keys: string[]): ReadonlySet<string> => new Set(["schema_version", "run_id", ...keys]);
const hashRef = (value: unknown): boolean => typeof value === "string" && HASH_REF.test(value);
const runEvidenceRef = (runId: string) => (value: unknown): boolean =>
  typeof value === "string" && validEvidenceRef(value) && evidenceRunId(value) === runId;

const SIDECAR_VALIDATORS: Readonly<Record<string, (value: Record<string, unknown>, runId: string) => boolean>> = Object.freeze({
  "guild.analysis_declaration.v1": (v) => {
    const instructions = Array.isArray(v["instructions"]) ? v["instructions"].map(asRecord) : null;
    return hasOnlyKeys(v, keysOf("assessed_input_hash", "assessed_input_ref", "instructions", "instructions_complete", "clarification_required_tasks", "required_phases")) &&
      hashRef(v["assessed_input_hash"]) && nonEmptyString(v["assessed_input_ref"]) && instructions !== null &&
      instructions.every((item) => hasOnlyKeys(item, new Set(["instruction_id", "requirement_hash"])) &&
        typeof item["instruction_id"] === "string" && SAFE_ID.test(item["instruction_id"]) && hashRef(item["requirement_hash"])) &&
      new Set(instructions.map((item) => item["instruction_id"])).size === instructions.length &&
      typeof v["instructions_complete"] === "boolean" &&
      arrayOf(v["clarification_required_tasks"], nonEmptyString) && arrayOf(v["required_phases"], nonEmptyString);
  },
  "guild.instruction_evidence.v1": (v, runId) =>
    hasOnlyKeys(v, keysOf("instruction_id", "requirement_hash", "verifier_kind", "verifier_ref", "result", "verified_input_hash", "verification_input_ref", "evidence_refs")) &&
    typeof v["instruction_id"] === "string" && SAFE_ID.test(v["instruction_id"]) && hashRef(v["requirement_hash"]) &&
    ["done_when", "configured_check", "review_gate"].includes(String(v["verifier_kind"])) && runEvidenceRef(runId)(v["verifier_ref"]) &&
    ["passed", "failed", "unobservable"].includes(String(v["result"])) && hashRef(v["verified_input_hash"]) &&
    nonEmptyString(v["verification_input_ref"]) && arrayOf(v["evidence_refs"], runEvidenceRef(runId)),
  "guild.outcome_record.v1": (v) =>
    hasOnlyKeys(v, keysOf("kind", "result", "verified_input_hash", "reopen_transitions", "findings_complete", "unresolved_finding_ids")) &&
    ["review", "verify"].includes(String(v["kind"])) && ["passed", "failed"].includes(String(v["result"])) &&
    hashRef(v["verified_input_hash"]) && integerAtLeast(v["reopen_transitions"], 0) && typeof v["findings_complete"] === "boolean" &&
    arrayOf(v["unresolved_finding_ids"], (id) => typeof id === "string" && SAFE_ID.test(id)),
  "guild.capability_evidence.v1": (v, runId) =>
    hasOnlyKeys(v, keysOf("action_signature", "owner", "capability_kind", "target", "evidence_refs")) &&
    typeof v["action_signature"] === "string" && /^\S{1,256}$/.test(v["action_signature"]) &&
    ((v["owner"] === "project" && String(v["capability_kind"]) in PROJECT_CAPABILITY_KINDS) ||
      (v["owner"] === "plugin" && String(v["capability_kind"]) in PLUGIN_CAPABILITY_KINDS)) &&
    typeof v["target"] === "string" && SAFE_ID.test(v["target"]) && arrayOf(v["evidence_refs"], runEvidenceRef(runId)),
  "guild.lookup_result.v1": (v, runId) =>
    hasOnlyKeys(v, keysOf("outcome", "result_ref")) && ["hit", "miss"].includes(String(v["outcome"])) && runEvidenceRef(runId)(v["result_ref"]),
  "guild.prompt_context.v1": (v) =>
    hasOnlyKeys(v, keysOf("prompt_hash", "context_hash", "retry_authorized")) && nonEmptyString(v["prompt_hash"]) &&
    hashRef(v["context_hash"]) && typeof v["retry_authorized"] === "boolean",
  "guild.phase_cursor.v1": (v) =>
    hasOnlyKeys(v, keysOf("visited_phases", "bypassed_phases")) &&
    arrayOf(v["visited_phases"], nonEmptyString) && arrayOf(v["bypassed_phases"], nonEmptyString),
});

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

export interface AdditiveInput { entry: InputManifestEntry; bytes: string | null }
export interface Sidecar { ref: string; schema: string; value: Record<string, unknown>; carrier: LoadedEvent }

/** Read one run-relative additive input exactly once; unsafe/missing refs are recorded, never followed. */
export function readAdditiveInput(store: Map<string, AdditiveInput>, dir: string, runId: string, relative: unknown): AdditiveInput {
  const text = typeof relative === "string" ? relative : "";
  const candidate = text && !path.isAbsolute(text) && !text.includes("#") ? `${GUILD_DIR_NAME}/runs/${runId}/${text}` : "";
  const ref = candidate && validEvidenceRef(candidate) && evidenceRunId(candidate) === runId
    ? candidate
    : `invalid-ref:${sha256(String(relative)).slice(0, 16)}`;
  const existing = store.get(ref);
  if (existing) return existing;
  let input: AdditiveInput = { entry: { ref, sha256: null, status: "rejected" }, bytes: null };
  if (ref.startsWith(`${GUILD_DIR_NAME}/`)) {
    let file: string | null = null;
    let unsafe = false;
    try { file = resolveRunInputFile(dir, text); } catch { unsafe = true; }
    if (!unsafe && file === null) input = { entry: { ref, sha256: null, status: "missing" }, bytes: null };
    if (!unsafe && file !== null && fs.statSync(file).size <= SIDECAR_MAX_BYTES) {
      const bytes = fs.readFileSync(file, "utf8");
      input = { entry: { ref, sha256: `sha256:${sha256(bytes)}`, status: "consumed" }, bytes };
    }
  }
  store.set(ref, input);
  return input;
}

export function readSidecars(store: Map<string, AdditiveInput>, dir: string, runId: string, events: readonly LoadedEvent[]): Sidecar[] {
  const sidecars: Sidecar[] = [];
  for (const event of events) {
    const value = event.value;
    if (value["schema_version"] !== "guild.trace.analysis.v2" || value["payload_ref"] === undefined ||
        !SIDECAR_CARRIER_CLASSES.has(String(value["event_class"]))) continue;
    const input = readAdditiveInput(store, dir, runId, value["payload_ref"]);
    if (input.bytes === null) continue;
    let record: Record<string, unknown>;
    try { record = asRecord(JSON.parse(input.bytes)); } catch { if (input.entry.status === "consumed") input.entry.status = "unrecognized"; continue; }
    const schema = String(record["schema_version"]);
    const validator = SIDECAR_VALIDATORS[schema];
    if (!validator) { if (input.entry.status === "consumed") input.entry.status = "unrecognized"; continue; }
    if (record["run_id"] !== runId || !SIDECAR_CARRIERS[schema].includes(String(value["event_class"])) || !validator(record, runId)) {
      input.entry.status = "rejected";
      continue;
    }
    sidecars.push({ ref: input.entry.ref, schema, value: record, carrier: event });
  }
  return sidecars;
}

/** One correlated action: span twins collapse (B01-F4); rows without a span stay distinct. */
interface ActionGroup { rows: LoadedEvent[]; refs: string[]; line: number }

export function actionGroups(events: readonly LoadedEvent[], runId: string): ActionGroup[] {
  const byRef = new Map(events.map((event) => [event.ref, event]));
  return collapseSpanTwins(events, runId).map((action) => {
    const rows = action.refs.map((ref) => byRef.get(ref)).filter((row): row is LoadedEvent => row !== undefined).sort((a, b) => a.line - b.line);
    return { rows, refs: [...action.refs], line: rows[0]?.line ?? 0 };
  }).filter((group) => group.rows.length > 0).sort((a, b) => a.line - b.line);
}

const classOf = (event: LoadedEvent): string =>
  event.value["schema_version"] === "guild.trace.analysis.v2" ? String(event.value["event_class"]) : "";
const groupHas = (group: ActionGroup, classes: readonly string[]): boolean => group.rows.some((row) => classes.includes(classOf(row)));
const rowsOf = (group: ActionGroup, classes: readonly string[]): LoadedEvent[] => group.rows.filter((row) => classes.includes(classOf(row)));
function groupField(group: ActionGroup, key: string): string | null {
  for (const row of group.rows) {
    const value = scalar(row.value, key);
    if (value !== null) return value;
  }
  return null;
}
function rowTime(event: LoadedEvent): number {
  const value = scalar(event.value, "ts") ?? scalar(event.value, "at");
  return value === null ? Number.NaN : Date.parse(value);
}
const isLegacyToolFailure = (event: LoadedEvent): boolean => event.value["event"] === "tool_call" && event.value["status"] === "err";
export const isFailureRow = (event: LoadedEvent): boolean =>
  isLegacyToolFailure(event) || ["tool_call_failed", "repeated_failure_detected"].includes(classOf(event));

/** v1 repeated_failure key: typed signature first, else the legacy mirror triple; none means unsignatured. */
function failureSignature(group: ActionGroup): string | null {
  const typed = group.rows.filter((row) => classOf(row) !== "");
  for (const row of [...typed.filter(isFailureRow), ...typed]) {
    const signature = scalar(row.value, "signature");
    if (signature !== null) return signature;
  }
  const legacy = group.rows.find(isLegacyToolFailure);
  return legacy ? [legacy.value["tool"], legacy.value["command_redacted"], legacy.value["result_excerpt_redacted"]].map(String).join("|") : null;
}

/** Span-independent tool action key used for gap ownership matching. */
function toolActionKey(group: ActionGroup): string | null {
  const denied = rowsOf(group, ["tool_call_denied"])[0];
  if (denied) return String(denied.value["signature"]).split(":").slice(1).join(":") || null;
  for (const row of group.rows) {
    if (classOf(row) !== "" && scalar(row.value, "signature") !== null) return scalar(row.value, "signature");
  }
  const legacy = group.rows.find((row) => row.value["event"] === "tool_call");
  return legacy ? toolActionSignature(String(legacy.value["tool"]), String(legacy.value["command_redacted"])) : null;
}

export interface DetectorContext {
  runId: string;
  events: LoadedEvent[];
  groups: ActionGroup[];
  sidecars: Sidecar[];
  declaration: Sidecar | null;
  declarationReason: string | null;
  store: Map<string, AdditiveInput>;
  dir: string;
  eligible: boolean;
  closeRefs: string[];
  instructionObservableRefs: string[];
  v1ViolationRefs: string[];
}

export interface DetectorOutput {
  result: DetectorResult;
  findings?: Array<Omit<AnalysisFinding, "id">>;
  supported?: SupportedRecommendation[];
}

export interface SupportedRecommendation {
  scope: RecommendationScope;
  kind: RecommendationKind;
  target: string;
  severity: Recommendation["severity"];
  summary: string;
  evidence_refs: string[];
}

export function result(detector: DetectorId, state: DetectorState, value: Record<string, unknown>, refs: Iterable<string>, reason: string | null): DetectorResult {
  return { detector, state, value, evidence_refs: sortedUnique(refs), reason };
}

/** A proof binds only when the frozen verification input hashes to both its claim and the assessed set. */
function boundInput(ctx: DetectorContext, claimed: unknown, inputRef: unknown): { bound: boolean; ref: string | null } {
  if (!ctx.declaration || claimed !== ctx.declaration.value["assessed_input_hash"]) return { bound: false, ref: null };
  if (inputRef === undefined) return { bound: true, ref: null };
  const input = readAdditiveInput(ctx.store, ctx.dir, ctx.runId, inputRef);
  return { bound: input.bytes !== null && input.entry.sha256 === claimed, ref: input.entry.ref };
}

/**
 * The verifier row must be execution-bound to THIS proof: it is the proof's own
 * carrier, or a gate row carrying a proof for the same obligation and input hash.
 * Any other gate_concluded/ok never corroborates.
 */
function verifierCorroborates(ctx: DetectorContext, sidecar: Sidecar): boolean {
  const proof = sidecar.value;
  const verifier = ctx.events.find((event) => event.ref === proof["verifier_ref"]);
  if (!verifier || classOf(verifier) !== "gate_concluded") return false;
  const bound = verifier.ref === sidecar.carrier.ref || ctx.sidecars.some((other) => other.schema === "guild.instruction_evidence.v1" &&
    other.carrier.ref === verifier.ref && other.value["instruction_id"] === proof["instruction_id"] &&
    other.value["requirement_hash"] === proof["requirement_hash"] && other.value["verified_input_hash"] === proof["verified_input_hash"]);
  if (!bound) return false;
  return (proof["result"] === "passed" && verifier.value["status"] === "ok") || (proof["result"] === "failed" && verifier.value["status"] === "error");
}

interface ProofVerdict { sidecar: Sidecar; valid: boolean; refs: string[] }

export function instructionProofs(ctx: DetectorContext): ProofVerdict[] {
  return ctx.sidecars.filter((item) => item.schema === "guild.instruction_evidence.v1").map((sidecar) => {
    const proof = sidecar.value;
    const binding = boundInput(ctx, proof["verified_input_hash"], proof["verification_input_ref"]);
    const valid = proof["result"] !== "unobservable" && binding.bound && verifierCorroborates(ctx, sidecar);
    return { sidecar, valid, refs: sortedUnique([sidecar.ref, String(proof["verifier_ref"]), ...(binding.ref ? [binding.ref] : [])]) };
  });
}

export function detectInstructionFollowing(ctx: DetectorContext): DetectorOutput & { checks: InstructionCheck[]; aggregate: AssessmentStatus; typedViolationRefs: string[]; satisfiedRefs: string[] } {
  const proofs = instructionProofs(ctx);
  const declared = ctx.declaration ? (ctx.declaration.value["instructions"] as Array<Record<string, string>>) : [];
  const violationRows = ctx.events.filter((event) => classOf(event) === "instruction_violation_detected");
  const checks: InstructionCheck[] = declared.map((item) => {
    const mine = proofs.filter(({ sidecar }) => sidecar.value["instruction_id"] === item.instruction_id && sidecar.value["requirement_hash"] === item.requirement_hash);
    const passed = mine.filter((proof) => proof.valid && proof.sidecar.value["result"] === "passed");
    const failed = mine.filter((proof) => proof.valid && proof.sidecar.value["result"] === "failed");
    const violations = violationRows.filter((event) => [item.instruction_id, `instruction:${item.instruction_id}`].includes(String(event.value["signature"])));
    const status: AssessmentStatus = failed.length > 0 || violations.length > 0 ? "violated"
      : passed.length > 0 ? "satisfied" : mine.length > 0 ? "ambiguous" : "unobservable";
    return {
      instruction_id: item.instruction_id,
      requirement_hash: item.requirement_hash,
      status,
      evidence_refs: sortedUnique([...violations.map((event) => event.ref), ...mine.flatMap((proof) => proof.sidecar.value["evidence_refs"] as string[])]),
      proof_refs: sortedUnique(mine.flatMap((proof) => proof.refs)),
    };
  }).sort((a, b) => a.instruction_id.localeCompare(b.instruction_id));
  const typedViolationRefs = checks.filter((check) => check.status === "violated").flatMap((check) => [...check.evidence_refs, ...check.proof_refs]);
  const complete = ctx.declaration !== null && ctx.declaration.value["instructions_complete"] === true && checks.length > 0;
  const aggregate: AssessmentStatus = typedViolationRefs.length > 0 || ctx.v1ViolationRefs.length > 0 ? "violated"
    : complete && checks.every((check) => check.status === "satisfied") ? "satisfied"
      : ctx.instructionObservableRefs.length > 0 || proofs.length > 0 ? "ambiguous" : "unobservable";
  const satisfiedRefs = aggregate === "satisfied" ? checks.flatMap((check) => [...check.evidence_refs, ...check.proof_refs, ctx.declaration!.ref]) : [];
  const counts = Object.fromEntries((["satisfied", "violated", "ambiguous", "unobservable"] as const).map((status) => [status, checks.filter((check) => check.status === status).length]));
  const reason = aggregate === "satisfied" || aggregate === "violated" ? null
    : ctx.declaration === null ? (ctx.declarationReason ?? "no_instruction_declaration")
      : !complete ? "declared_scope_incomplete" : "missing_typed_proof";
  return {
    result: result("instruction_following", aggregate === "satisfied" || aggregate === "violated" ? "observed" : aggregate === "ambiguous" ? "ambiguous" : "unobservable", {
      aggregate,
      declared: checks.length,
      declared_complete: complete,
      counts,
      requirement_hashes: sortedUnique(checks.map((check) => check.requirement_hash)),
    }, [...typedViolationRefs, ...ctx.v1ViolationRefs, ...satisfiedRefs, ...(aggregate === "ambiguous" ? ctx.instructionObservableRefs : [])], reason),
    checks,
    aggregate,
    typedViolationRefs,
    satisfiedRefs,
  };
}

export function detectRepeatedMistake(ctx: DetectorContext, proofs: ProofVerdict[]): DetectorOutput {
  const attempts: Array<{ signature: string; task: string | null; phase: string | null; refs: string[]; source: string }> = [];
  let unsignatured = 0;
  for (const group of ctx.groups) {
    if (group.rows.some(isFailureRow)) {
      const signature = failureSignature(group);
      if (signature === null) unsignatured++;
      else attempts.push({ signature, task: groupField(group, "task_id"), phase: groupField(group, "phase"), refs: group.refs, source: "failed_action" });
    } else if (groupHas(group, ["correction_applied"])) {
      attempts.push({ signature: groupField(group, "signature")!, task: groupField(group, "task_id"), phase: groupField(group, "phase"), refs: group.refs, source: "correction_applied" });
    }
  }
  // Failed-proof carriers sharing one span are one attempt (same span dedupe as tool rows).
  const verifierAttempts = new Map<string, (typeof attempts)[number]>();
  for (const proof of proofs.filter((item) => item.valid && item.sidecar.value["result"] === "failed")) {
    const signature = `instruction:${String(proof.sidecar.value["instruction_id"])}`;
    const group = ctx.groups.find((candidate) => candidate.refs.includes(proof.sidecar.carrier.ref));
    const key = `${signature}|${group ? group.refs[0] : proof.sidecar.carrier.ref}`;
    const prior = verifierAttempts.get(key);
    if (prior) { prior.refs = sortedUnique([...prior.refs, ...proof.refs]); continue; }
    verifierAttempts.set(key, { signature, task: scalar(proof.sidecar.carrier.value, "task_id"), phase: scalar(proof.sidecar.carrier.value, "phase"), refs: [...proof.refs], source: "failed_verifier" });
  }
  attempts.push(...verifierAttempts.values());
  const clusters = new Map<string, typeof attempts>();
  for (const attempt of attempts) {
    const key = `${attempt.signature}|${attempt.task ?? "-"}|${attempt.phase ?? "-"}`;
    clusters.set(key, [...(clusters.get(key) ?? []), attempt]);
  }
  const repeated = [...clusters.values()].filter((items) => items.length >= REPEAT_THRESHOLD).map((items) => ({
    signature: items[0].signature,
    task_id: items[0].task,
    phase: items[0].phase,
    attempts: items.length,
    sources: sortedUnique(items.map((item) => item.source)),
    refs: sortedUnique(items.flatMap((item) => item.refs)),
  })).sort((a, b) => `${a.signature}|${a.task_id}|${a.phase}`.localeCompare(`${b.signature}|${b.task_id}|${b.phase}`));
  const state: DetectorState = attempts.length > 0 ? "observed" : "unobservable";
  // v1 detectFindings keys tool failures only; repeated failed verifications surface here.
  const findings = repeated.filter((item) => item.sources.includes("failed_verifier")).map((item) => ({
    kind: "repeated_failure" as const, severity: "high" as const,
    summary: `The same failed verification recurred ${item.attempts} times.`, evidence_refs: item.refs, signature: item.signature,
  }));
  return {
    findings,
    result: result("repeated_mistake", state, { clusters: repeated, signed_attempts: attempts.length, unsignatured_failures: unsignatured },
      repeated.flatMap((item) => item.refs),
      state === "observed" ? null : unsignatured > 0 ? "absent_action_signature" : "no_failure_or_correction_evidence"),
  };
}

export function detectSteering(ctx: DetectorContext): DetectorOutput {
  const interventions = ctx.groups.filter((group) => groupHas(group, ["user_steering_received"]));
  const bySignature: Record<string, number> = {};
  for (const group of interventions) {
    const signature = groupField(group, "signature") ?? "unknown";
    bySignature[signature] = (bySignature[signature] ?? 0) + 1;
  }
  return {
    result: result("steering", interventions.length > 0 ? "observed" : "unobservable", {
      interventions: interventions.length,
      by_signature: Object.fromEntries(Object.entries(bySignature).sort(([a], [b]) => a.localeCompare(b))),
      repeated: interventions.length >= REPEAT_THRESHOLD,
      necessity: "unobservable",
    }, interventions.flatMap((group) => group.refs), interventions.length > 0 ? null : "no_steering_classification"),
  };
}

function firstSubstantive(ctx: DetectorContext, after: number, matches: (group: ActionGroup) => boolean, before = Number.POSITIVE_INFINITY): ActionGroup | null {
  return ctx.groups.find((group) => group.line > after && group.line < before && groupHas(group, SUBSTANTIVE_CLASSES) && matches(group)) ?? null;
}

export function detectClarification(ctx: DetectorContext): DetectorOutput {
  const required = new Set(ctx.declaration ? ctx.declaration.value["clarification_required_tasks"] as string[] : []);
  const clarifications = ctx.groups.filter((group) => groupHas(group, ["clarifying_question_asked"]));
  const pairs: Array<{ task_id: string | null; order: string; constraint: string; timing: string }> = [];
  const findings: Array<Omit<AnalysisFinding, "id">> = [];
  const refs: string[] = [];
  for (const group of clarifications) {
    const task = groupField(group, "task_id");
    const action = task === null ? null : firstSubstantive(ctx, 0, (candidate) => groupField(candidate, "task_id") === task);
    const order = task === null ? "uncorrelated" : action === null ? "no_action" : action.line < group.line ? "action_first" : "clarification_first";
    const declared = task !== null && required.has(task);
    const timing = !declared || order === "uncorrelated" ? "unknown" : order === "action_first" ? "late" : "timely";
    pairs.push({ task_id: task, order, constraint: declared ? "declared" : "undeclared", timing });
    if (timing === "unknown") continue;
    const evidence = [...group.refs, ...(action?.refs ?? []), ctx.declaration!.ref];
    refs.push(...evidence);
    if (timing === "late") {
      findings.push({ kind: "prompt_inefficiency", severity: "low", summary: `A required clarification for task ${task} was asked after the first substantive action.`, evidence_refs: sortedUnique(evidence), signature: `late-clarification:${task}` });
    }
  }
  const count = (timing: string): number => pairs.filter((pair) => pair.timing === timing).length;
  const state: DetectorState = count("late") + count("timely") > 0 ? "observed" : pairs.length > 0 ? "ambiguous" : "unobservable";
  return {
    result: result("clarification", state, { timely: count("timely"), late: count("late"), unknown: count("unknown"), pairs },
      state === "ambiguous" ? clarifications.flatMap((group) => group.refs) : refs,
      state === "observed" ? null : state === "ambiguous" ? "no_declared_clarification_constraint" : "no_clarification_correlation"),
    findings,
  };
}

export function detectRedundantPrompt(ctx: DetectorContext): DetectorOutput {
  const contexts = new Map(ctx.sidecars.filter((item) => item.schema === "guild.prompt_context.v1").map((item) => [item.carrier.ref, item]));
  const prompts = ctx.groups.filter((group) => groupHas(group, ["prompt_normalized", "agent_prompt_sent"]));
  const last = new Map<string, ActionGroup>();
  const candidates = new Map<string, string[]>();
  let unkeyed = 0;
  for (const group of prompts) {
    const row = rowsOf(group, ["prompt_normalized", "agent_prompt_sent"])[0];
    const context = contexts.get(row.ref);
    const promptHash = scalar(row.value, "prompt_hash");
    const task = groupField(group, "task_id");
    const phase = groupField(group, "phase");
    if (!context || context.value["prompt_hash"] !== promptHash || task === null || phase === null) { unkeyed++; continue; }
    const key = sha256(canonicalJson([promptHash, task, phase, context.value["context_hash"]])).slice(0, 16);
    const prior = last.get(key);
    last.set(key, group);
    if (!prior || context.value["retry_authorized"] === true) continue;
    const intervening = ctx.groups.some((candidate) => candidate.line > prior.line && candidate.line < group.line &&
      groupHas(candidate, RESULT_CLASSES) && [null, task].includes(groupField(candidate, "task_id")));
    if (intervening) continue;
    candidates.set(key, sortedUnique([...(candidates.get(key) ?? []), ...prior.refs, ...group.refs, context.ref]));
  }
  const clusters = [...candidates.entries()].map(([key, refs]) => ({ signature: `redundant-prompt:${key}`, refs })).sort((a, b) => a.signature.localeCompare(b.signature));
  const keyed = prompts.length - unkeyed;
  return {
    result: result("redundant_prompt", keyed > 0 ? "observed" : "unobservable", { prompts: prompts.length, keyed, unkeyed, candidates: clusters.map((item) => item.signature) },
      clusters.flatMap((item) => item.refs), keyed > 0 ? null : prompts.length > 0 ? "missing_context_hash" : "no_normalized_prompts"),
    findings: clusters.map((item) => ({ kind: "prompt_inefficiency" as const, severity: "low" as const, summary: "An identical prompt was resent against unchanged bound inputs without an intervening result.", evidence_refs: item.refs, signature: item.signature })),
  };
}

export function detectPromptActionLatency(ctx: DetectorContext): DetectorOutput {
  const samples: number[] = [];
  const refs: string[] = [];
  let long = 0;
  let waits = 0;
  let malformed = 0;
  for (const group of ctx.groups.filter((candidate) => groupHas(candidate, ["prompt_received", "agent_prompt_sent"]))) {
    const prompt = rowsOf(group, ["prompt_received", "agent_prompt_sent"])[0];
    const span = scalar(prompt.value, "span_id");
    if (span === null) continue;
    const correlated = (candidate: ActionGroup): boolean => candidate.rows.some((row) => scalar(row.value, "parent_span_id") === span);
    const action = firstSubstantive(ctx, group.line, correlated);
    if (!action) continue;
    if (ctx.groups.some((candidate) => candidate.line > group.line && candidate.line < action.line && groupHas(candidate, ["clarifying_question_asked"]) && correlated(candidate))) {
      waits++;
      continue;
    }
    const elapsed = rowTime(action.rows[0]) - rowTime(prompt);
    if (!Number.isFinite(elapsed) || elapsed < 0) { malformed++; continue; }
    samples.push(elapsed);
    if (elapsed > LONG_LATENCY_MS) { long++; refs.push(prompt.ref, ...action.refs); }
  }
  const state: DetectorState = samples.length + waits > 0 ? "observed" : "unobservable";
  return {
    result: result("prompt_action_latency", state, {
      pairs: samples.length, samples_ms: samples.sort((a, b) => a - b), long_latency: long, excluded_waits: waits, malformed,
      threshold_ms: LONG_LATENCY_MS,
    }, refs, state === "observed" ? null : malformed > 0 ? "malformed_timestamps" : "no_correlated_prompt_action"),
  };
}

export function detectWorkflowChurn(ctx: DetectorContext): DetectorOutput {
  const findings: Array<Omit<AnalysisFinding, "id">> = [];
  const capRefs = [
    ...ctx.groups.filter((group) => groupHas(group, ["loop_cap_hit"])).flatMap((group) => group.refs),
    ...ctx.events.filter((event) => event.value["event"] === "loop_round_end" && event.value["terminated"] === "cap_hit").map((event) => event.ref),
  ];
  const loopRows = ctx.events.filter((event) => categoryOf(event.value) === "loop");
  const entries = ctx.events.filter((event) => classOf(event) === "phase_entered" || event.value["event"] === "phase_start");
  const exits = ctx.events.filter((event) => classOf(event) === "phase_concluded" || event.value["event"] === "phase_end");
  const reentries: Record<string, number> = {};
  const reentryRefs: string[] = [];
  for (const entry of entries) {
    const phase = scalar(entry.value, "phase")!;
    if (exits.some((exit) => exit.line < entry.line && scalar(exit.value, "phase") === phase)) {
      reentries[phase] = (reentries[phase] ?? 0) + 1;
      reentryRefs.push(entry.ref);
    }
  }
  const repeatedLoops = Object.keys(reentries).filter((phase) => reentries[phase] >= REPEAT_THRESHOLD).sort();
  const requiredPhases = ctx.declaration ? ctx.declaration.value["required_phases"] as string[] : [];
  const entered = new Set(entries.map((entry) => scalar(entry.value, "phase")));
  // A skip needs the frozen graph cursor carried by the final close row; an earlier
  // (phase_concluded or superseded close) cursor is not final history, so the gap stays unconfirmed.
  const finalClose = ctx.events.filter((event) => categoryOf(event.value) === "close").sort((a, b) => b.line - a.line)[0] ?? null;
  const cursor = ctx.sidecars.find((item) => item.schema === "guild.phase_cursor.v1" && item.carrier.ref === finalClose?.ref) ?? null;
  const closed = ctx.declaration !== null && ctx.closeRefs.length > 0;
  const missing = closed ? sortedUnique(requiredPhases.filter((phase) => !entered.has(phase))) : [];
  const skipped = cursor ? missing.filter((phase) => (cursor.value["bypassed_phases"] as string[]).includes(phase) ||
    !(cursor.value["visited_phases"] as string[]).includes(phase)) : [];
  const unconfirmed = missing.filter((phase) => !skipped.includes(phase));
  for (const phase of skipped) {
    findings.push({ kind: "workflow_churn", severity: "medium", summary: `Required phase ${phase} was never entered before the run closed.`, evidence_refs: sortedUnique([ctx.declaration!.ref, ...ctx.closeRefs, cursor!.ref, cursor!.carrier.ref]), signature: `skipped-phase:${phase}` });
  }
  const proposals = ctx.groups.filter((group) => groupHas(group, ["recommendation_created"]));
  const repeatedProposals = new Map<string, string[]>();
  const lastProposal = new Map<string, ActionGroup>();
  for (const group of proposals) {
    const signature = groupField(group, "signature")!;
    const prior = lastProposal.get(signature);
    lastProposal.set(signature, group);
    if (!prior || ctx.groups.some((candidate) => candidate.line > prior.line && candidate.line < group.line && groupHas(candidate, INPUT_CHANGE_CLASSES))) continue;
    repeatedProposals.set(signature, sortedUnique([...(repeatedProposals.get(signature) ?? []), ...prior.refs, ...group.refs]));
  }
  const dimensionStates = {
    loops: loopRows.length > 0 ? "observed" : "unobservable",
    phases: entries.length > 0 && exits.length > 0 ? "observed" : "unobservable",
    skipped_phases: closed && cursor ? "observed" : "unobservable",
    proposals: proposals.length > 0 ? "observed" : "unobservable",
  };
  const observed = Object.values(dimensionStates).includes("observed");
  return {
    result: result("workflow_churn", observed ? "observed" : "unobservable", {
      cap_hits: capRefs.length,
      phase_reentries: Object.fromEntries(Object.entries(reentries).sort(([a], [b]) => a.localeCompare(b))),
      repeated_phase_loops: repeatedLoops,
      skipped_required_phases: skipped,
      unconfirmed_missing_phases: unconfirmed,
      repeated_proposals: [...repeatedProposals.keys()].sort(),
      dimension_states: dimensionStates,
    }, [...capRefs, ...(repeatedLoops.length > 0 ? reentryRefs : []), ...findings.flatMap((item) => item.evidence_refs), ...[...repeatedProposals.values()].flat()],
    observed ? null : "missing_phase_loop_or_proposal_evidence"),
    findings,
  };
}

export function detectKnowledgeMemory(ctx: DetectorContext, proofs: ProofVerdict[]): DetectorOutput {
  const consumed = new Set(proofs.filter((proof) => proof.valid && proof.sidecar.value["result"] === "passed")
    .flatMap((proof) => proof.sidecar.value["evidence_refs"] as string[]));
  const refs: string[] = [];
  const summary = (kind: "knowledge" | "memory") => {
    const lookups = ctx.groups.filter((group) => groupHas(group, [`${kind}_lookup_started`, `${kind}_lookup_result`])).length;
    const outcomes = ctx.sidecars.filter((item) => item.schema === "guild.lookup_result.v1" && classOf(item.carrier) === `${kind}_lookup_result`);
    const hits = outcomes.filter((item) => item.value["outcome"] === "hit");
    const links = hits.filter((item) => consumed.has(String(item.value["result_ref"])));
    refs.push(...links.flatMap((item) => [item.ref, item.carrier.ref, String(item.value["result_ref"])]));
    return { lookups, typed_results: outcomes.length, hits: hits.length, misses: outcomes.length - hits.length, use_links: links.length };
  };
  const knowledge = summary("knowledge");
  const memory = summary("memory");
  const links = knowledge.use_links + memory.use_links;
  const typed = knowledge.typed_results + memory.typed_results;
  const lookups = knowledge.lookups + memory.lookups;
  const state: DetectorState = links > 0 ? "observed" : typed > 0 ? "ambiguous" : "unobservable";
  return {
    result: result("knowledge_memory", state, { knowledge, memory }, refs,
      state === "observed" ? null : typed > 0 ? "no_result_consumption_link" : lookups > 0 ? "no_typed_lookup_outcome" : "no_lookup_evidence"),
  };
}

export function detectToolCoverage(ctx: DetectorContext): DetectorOutput & { supportedOnly: SupportedRecommendation[]; unowned: number } {
  const toolGroups = ctx.groups.filter((group) => group.rows.some((row) => categoryOf(row.value) === "tool"));
  const denials: Record<string, number> = Object.fromEntries(DENIAL_CAUSES.map((cause) => [cause, 0]));
  const outcomes = { ok: 0, failed: 0, denied: 0, started_only: 0 };
  const attempts = new Map<string, ActionGroup[]>();
  for (const group of toolGroups) {
    const denial = rowsOf(group, ["tool_call_denied"])[0];
    if (denial) {
      outcomes.denied++;
      const cause = String(denial.value["signature"]).split(":", 1)[0];
      denials[cause] = (denials[cause] ?? 0) + 1;
      // Policy/user refusal and host unavailability are permission outcomes, never a missing capability.
      if (cause !== "capability_absent") continue;
    } else if (group.rows.some(isFailureRow)) outcomes.failed++;
    else if (groupHas(group, ["tool_call_finished"]) || group.rows.some((row) => row.value["event"] === "tool_call")) { outcomes.ok++; continue; }
    else { outcomes.started_only++; continue; }
    const key = toolActionKey(group);
    if (key !== null) attempts.set(key, [...(attempts.get(key) ?? []), group]);
  }
  const evidence = ctx.sidecars.filter((item) => item.schema === "guild.capability_evidence.v1");
  const candidates: Array<Record<string, unknown>> = [];
  const supported: SupportedRecommendation[] = [];
  const findings: Array<Omit<AnalysisFinding, "id">> = [];
  const supportedOnly: SupportedRecommendation[] = [];
  const owned = new Set<string>();
  for (const item of evidence) {
    const signature = String(item.value["action_signature"]);
    const groups = attempts.get(signature) ?? [];
    if (!groups.some((group) => group.refs.includes(item.carrier.ref))) continue;
    owned.add(signature);
    const owner = item.value["owner"] as RecommendationScope;
    const capability = String(item.value["capability_kind"]);
    const target = String(item.value["target"]);
    const refs = sortedUnique([...groups.flatMap((group) => group.refs), item.ref, ...(item.value["evidence_refs"] as string[])]);
    if (groups.length < REPEAT_THRESHOLD) continue;
    if (capability === "plugin_invariant") {
      supportedOnly.push({ scope: "plugin", kind: "bug_report", target, severity: "high", summary: `Plugin-owned invariant ${target} failed during action ${signature}.`, evidence_refs: refs });
      continue;
    }
    const kind = owner === "project" ? PROJECT_CAPABILITY_KINDS[capability] : PLUGIN_CAPABILITY_KINDS[capability];
    candidates.push({ action_signature: signature, owner, capability_kind: capability, target, attempts: groups.length });
    const summary = `Action ${signature} failed ${groups.length} times and typed evidence names missing ${owner} capability ${target}.`;
    supported.push({ scope: owner, kind, target, severity: "medium", summary, evidence_refs: refs });
    findings.push({ kind: "tool_gap", severity: "medium", summary, evidence_refs: refs, signature: `tool-gap:${owner}:${capability}:${target}` });
  }
  const unowned = [...attempts.keys()].filter((key) => !owned.has(key)).length;
  return {
    result: result("tool_coverage", toolGroups.length > 0 ? "observed" : "unobservable", {
      actions: toolGroups.length, outcomes, denials,
      gap_candidates: candidates.sort((a, b) => String(a["action_signature"]).localeCompare(String(b["action_signature"]))),
      gap_cause: candidates.length > 0 ? "observed" : "unobservable",
    }, [...findings.flatMap((item) => item.evidence_refs), ...toolGroups.filter((group) => groupHas(group, ["tool_call_denied"])).flatMap((group) => group.refs)],
    toolGroups.length > 0 ? null : "no_tool_actions"),
    findings,
    supported,
    supportedOnly,
    unowned,
  };
}

export function detectOutcomeQuality(ctx: DetectorContext): DetectorOutput {
  const records = ctx.sidecars.filter((item) => item.schema === "guild.outcome_record.v1");
  const bound = records.filter((item) => boundInput(ctx, item.value["verified_input_hash"], undefined).bound &&
    ((item.value["result"] === "passed" && item.carrier.value["status"] === "ok") || (item.value["result"] === "failed" && item.carrier.value["status"] === "error")));
  const latest = (kind: string): string => {
    const match = bound.filter((item) => item.value["kind"] === kind).sort((a, b) => b.carrier.line - a.carrier.line)[0];
    return match ? String(match.value["result"]) : "unknown";
  };
  const reopen = bound.length > 0 ? Math.max(...bound.map((item) => Number(item.value["reopen_transitions"]))) : null;
  const complete = bound.length > 0 && bound.every((item) => item.value["findings_complete"] === true);
  const residual = complete ? sortedUnique(bound.flatMap((item) => item.value["unresolved_finding_ids"] as string[])) : null;
  const state: DetectorState = bound.length > 0 ? "observed" : records.length > 0 ? "ambiguous" : "unobservable";
  return {
    result: result("outcome_quality", state, {
      review: latest("review"), verify: latest("verify"), reopen_transitions: reopen, reopened: reopen === null ? null : reopen >= 1,
      residual_finding_ids: residual, residual_count: residual === null ? null : residual.length, unbound_records: records.length - bound.length,
    }, bound.flatMap((item) => [item.ref, item.carrier.ref]),
    state === "observed" ? null : state === "ambiguous" ? "unbound_verifier_input" : "no_typed_outcome_records"),
  };
}

export function usageOutlierSingle(availability: Record<UsageMetric, UsageMetricAvailability>): DetectorOutput {
  return {
    result: result("usage_outlier", "unobservable", {
      availability: Object.fromEntries(USAGE_METRICS.map((metric) => [metric, availability[metric].state])),
    }, [], "requires_comparison_cohort"),
  };
}

/** Per-metric availability (C-ANALYSIS). Refs follow the same span dedupe as the v1 totals. */
export function usageAvailability(events: readonly LoadedEvent[], groups: readonly ActionGroup[], eligible: boolean): Record<UsageMetric, UsageMetricAvailability> {
  const semanticSpans = new Set(events.filter(({ value }) => value["schema_version"] === "guild.trace.analysis.v2")
    .map(({ value }) => scalar(value, "span_id")).filter((value): value is string => value !== null));
  const counted = new Set(events.filter(({ value }) => {
    const span = scalar(value, "span_id");
    return value["schema_version"] === "guild.trace.analysis.v2" || !span || !semanticSpans.has(span);
  }).map((event) => event.ref));
  const explicit = (event: LoadedEvent, metric: UsageMetric): boolean => {
    const tokens = asRecord(event.value["tokens"]);
    const has = (value: unknown): boolean => typeof value === "number" && Number.isFinite(value) && value >= 0;
    if (metric === "input") return has(tokens["input"]) || has(event.value["tokens_in"]);
    if (metric === "output") return has(tokens["output"]) || has(event.value["tokens_out"]);
    if (metric === "duration_ms") return has(event.value["duration_ms"]) || has(event.value["latency_ms"]);
    return has(tokens[metric]);
  };
  const tokenBoundary = (group: ActionGroup): boolean => groupHas(group, ["agent_response_received"]) ||
    group.rows.some((row) => row.value["tokens"] !== undefined || row.value["tokens_in"] !== undefined || row.value["tokens_out"] !== undefined);
  const durationBoundary = (group: ActionGroup): boolean => groupHas(group, ["tool_call_finished", "tool_call_failed"]) ||
    group.rows.some((row) => row.value["event"] === "tool_call" || row.value["event"] === "phase_end");
  return Object.fromEntries(USAGE_METRICS.map((metric) => {
    const refs = sortedUnique(events.filter((event) => counted.has(event.ref) && explicit(event, metric)).map((event) => event.ref));
    const boundaries = groups.filter(metric === "duration_ms" ? durationBoundary : tokenBoundary);
    const covered = boundaries.length > 0 && boundaries.every((group) => group.rows.some((row) => counted.has(row.ref) && explicit(row, metric)));
    const state: UsageMetricAvailability["state"] = refs.length === 0 ? "unobserved" : eligible && covered ? "complete" : "partial";
    return [metric, { state, evidence_refs: refs, missing_reason: state === "complete" ? null : "incomplete_observation" }];
  })) as Record<UsageMetric, UsageMetricAvailability>;
}

function knownIdentity(values: Array<string | null>): string | null {
  const known = sortedUnique(values.filter((value): value is string => value !== null && value !== "unknown"));
  return known.length === 1 && values.every((value) => value === null || value === known[0]) ? known[0] : null;
}

export function analysisCohort(manifest: Record<string, unknown>, provenanceRaw: string, configSnapshot: Record<string, unknown> | null, events: readonly LoadedEvent[]): AnalysisCohort {
  let provenance: Record<string, unknown> = {};
  try { provenance = asRecord(JSON.parse(provenanceRaw)); } catch { /* absent or malformed provenance names no model */ }
  const inspections = events.filter(({ value }) => value["schema_version"] === "guild.trace.model_inspection.v1" && value["identity_trust"] === "verified")
    .map(({ value }) => scalar(value, "actual_model"));
  const modelSources = [scalar(provenance, "model"), ...inspections].filter((value): value is string => value !== null);
  return {
    run_class: scalar(manifest, "run_class"),
    model: modelSources.length > 0 ? knownIdentity(modelSources) : null,
    provider: knownIdentity([scalar(provenance, "provider")]),
    config_hash: configSnapshot ? `sha256:${sha256(canonicalJson({ effective: configSnapshot["effective"], plugin: configSnapshot["plugin"] }))}` : null,
  };
}

export function inputManifestHash(entries: readonly InputManifestEntry[]): string {
  return `sha256:${sha256(canonicalJson(entries))}`;
}

/**
 * G04 R4: a decoder loop is ONE agent output that repeats a unit (a token or a
 * phrase of up to RUNAWAY_MAX_UNIT code points, carrying a letter or digit) at
 * least RUNAWAY_MIN_REPEATS times back to back over RUNAWAY_MIN_SPAN code
 * points. The text is the Agent tool_call row's redacted result excerpt.
 * Every period is scanned from every position (no match consumption), so a
 * short inner repeat can never hide a longer loop. Returns the unit, or null.
 * Distinct from repeated_failure, which counts repeated failed ACTIONS.
 */
const RUNAWAY_MAX_UNIT = 60;
const RUNAWAY_MIN_REPEATS = 10;
const RUNAWAY_MIN_SPAN = 200;
function runawayRepetitionUnit(text: string): string | null {
  const cp = Array.from(text);
  for (let period = 1; period <= RUNAWAY_MAX_UNIT; period++) {
    let runStart = 0;
    for (let i = 0; i + period <= cp.length; i++) {
      if (i + period < cp.length && cp[i] === cp[i + period]) continue;
      // cp[runStart .. i + period) is periodic with this period.
      const span = i + period - runStart;
      if (span >= RUNAWAY_MIN_SPAN && span >= period * RUNAWAY_MIN_REPEATS) {
        const unit = cp.slice(runStart, runStart + period).join("");
        if (/[\p{L}\p{N}]/u.test(unit)) return unit;
      }
      runStart = i + 1;
    }
  }
  return null;
}

export function detectFindings(analysisId: string, events: LoadedEvent[], groups: readonly ActionGroup[]): AnalysisFinding[] {
  const findings: AnalysisFinding[] = [];
  const failures = new Map<string, ActionGroup[]>();
  const steering: ActionGroup[] = [];
  for (const group of groups) {
    if (group.rows.some(isFailureRow)) {
      // B01-F4: span twins are one attempt; an unsigned failure is never keyed as "undefined|undefined|undefined".
      const signature = failureSignature(group);
      if (signature !== null) failures.set(signature, [...(failures.get(signature) ?? []), group]);
    }
    for (const row of rowsOf(group, ["instruction_violation_detected"]).slice(0, 1)) {
      findings.push(finding(analysisId, "instruction_violation", "high", "The trace records an instruction violation.", group.refs, scalar(row.value, "signature") ?? "instruction-violation"));
    }
    // A tool denial is an observed permission outcome (diagnostics.tool_coverage), never an automatic tool_gap.
    for (const row of rowsOf(group, ["loop_cap_hit"]).slice(0, 1)) {
      findings.push(finding(analysisId, "workflow_churn", "medium", "A workflow loop reached its cap.", group.refs, scalar(row.value, "signature") ?? "loop-cap"));
    }
    if (groupHas(group, ["user_steering_received"])) steering.push(group);
  }
  for (const event of events) {
    const excerpt = event.value["event"] === "tool_call" && event.value["tool"] === "Agent" ? event.value["result_excerpt_redacted"] : null;
    const unit = typeof excerpt === "string" ? runawayRepetitionUnit(excerpt) : null;
    if (unit === null) continue;
    findings.push(finding(
      analysisId,
      "runaway_repetition",
      "high",
      "An agent output repeated the same text back to back (decoder loop).",
      [event.ref],
      `runaway_repetition:Agent:${sha256(unit).slice(0, 12)}`,
    ));
  }
  for (const [signature, attempts] of [...failures.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (attempts.length >= REPEAT_THRESHOLD) {
      findings.push(finding(analysisId, "repeated_failure", "high", `The same failed action recurred ${attempts.length} times.`, attempts.flatMap((group) => group.refs), signature));
    }
  }
  if (steering.length >= REPEAT_THRESHOLD) {
    findings.push(finding(
      analysisId,
      "prompt_inefficiency",
      "medium",
      `The run required ${steering.length} user steering interventions.`,
      steering.flatMap((group) => group.refs),
      "repeated-user-steering",
    ));
  }
  return findings.sort((a, b) => a.id.localeCompare(b.id));
}
