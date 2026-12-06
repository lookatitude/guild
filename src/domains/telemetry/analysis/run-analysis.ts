/**
 * Plugin-owned deterministic run analysis (run-tracing-evaluation P1-P5).
 *
 * The analyzer consumes only frozen run artifacts. It never calls a model,
 * files a bug, or mutates a project capability. Every conclusion is typed and
 * evidence-bound; missing telemetry yields `unobservable`, never a guess.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { durableGuildDir, GUILD_DIR_NAME, listRunDirs, locateRunDir, parseYaml } from "../../state";
import {
  type AnalysisFinding,
  asRecord,
  assertGeneratedRecommendations,
  assertOutputContained,
  assertRecommendation,
  assertRecommendationSourceId,
  assertSafeId,
  type AssessmentStatus,
  atomicWrite,
  authorizedProgressTransition,
  canonicalSourceAnalysisId,
  categoryOf,
  type ComparisonDiagnostics,
  type ComparisonDimension,
  type ComparisonTarget,
  COMPLETENESS_REQUIREMENTS,
  DETECTOR_IDS,
  type DetectorId,
  type DetectorResult,
  type DetectorState,
  type EvidenceCategory,
  evidenceFor,
  evidenceSignature,
  finding,
  FINDING_KINDS,
  hasOnlyKeys,
  type InputManifestEntry,
  type LoadedEvent,
  loadEvents,
  nonEmptyString,
  preserveRecordedStatuses,
  readConfigSnapshot,
  readExistingContainedText,
  readRecommendationActivity,
  readRecommendationRecords,
  readText,
  type Recommendation,
  RECOMMENDATION_SCOPES,
  RECOMMENDATION_STATUSES,
  type RecommendationDecisionResult,
  type RecommendationKind,
  type RecommendationRouting,
  type RecommendationScope,
  recommendationSourceFile,
  type RecommendationStatus,
  recordRecommendationActivity,
  REQUIRED_COVERAGE,
  resolveRunInputFile,
  restoreRecommendationFile,
  rewriteRecommendation,
  routingForScope,
  type RunAnalysis,
  type RunComparison,
  runDir,
  SAFE_ID,
  scalar,
  SEVERITY_VALUES,
  sha256,
  stableId,
  stringArray,
  tokenUsage,
  upsertProjectQueue,
  USAGE_METRICS,
  type UsageMetric,
  withFileTransaction,
  withRecommendationLock,
  writeRecommendationRecords,
} from "./run-analysis-records";
import {
  actionGroups,
  type AdditiveInput,
  analysisCohort,
  arrayOf,
  canonicalJson,
  detectClarification,
  detectFindings,
  detectInstructionFollowing,
  detectKnowledgeMemory,
  type DetectorContext,
  type DetectorOutput,
  detectOutcomeQuality,
  detectPromptActionLatency,
  detectRedundantPrompt,
  detectRepeatedMistake,
  detectSteering,
  detectToolCoverage,
  detectWorkflowChurn,
  DIAGNOSTICS_CONTRACT,
  inputManifestHash,
  instructionProofs,
  isFailureRow,
  OUTLIER_MIN_COHORT,
  readAdditiveInput,
  readSidecars,
  REPEAT_THRESHOLD,
  result,
  type Sidecar,
  sortedUnique,
  type SupportedRecommendation,
  usageAvailability,
  usageOutlierSingle,
} from "./run-analysis-detectors";

function recommendationRoutingFields(scope: RecommendationScope): Pick<Recommendation, "suggested_owner" | "next_action" | "requires_user_approval" | "routing"> {
  const routing = routingForScope(scope);
  return {
    suggested_owner: scope === "plugin" ? "guild-plugin" : "project",
    next_action: routing.action,
    requires_user_approval: true,
    routing,
  };
}

function recommendationsFor(analysisId: string, runId: string, findings: AnalysisFinding[], supported: readonly SupportedRecommendation[] = []): Recommendation[] {
  // v1 routing for v1 finding kinds is unchanged. tool_gap findings now exist only
  // with typed ownership evidence, so their scope/kind come from that evidence.
  const v1 = findings.filter((item) => item.kind !== "tool_gap").map((item) => {
    const scope: RecommendationScope = item.kind === "telemetry_gap" ? "plugin" : "project";
    const kind: RecommendationKind = item.kind === "repeated_failure" ? "clarify_prompt_contract" :
      item.kind === "telemetry_gap" ? "telemetry_gap" : "update_workflow";
    return { scope, kind, severity: item.severity, summary: item.summary, evidence_refs: item.evidence_refs };
  });
  const seen = new Set<string>();
  return [...v1, ...supported].map((item) => {
    const refs = sortedUnique(item.evidence_refs);
    const signature = evidenceSignature(item.scope, item.kind, refs);
    return {
      schema_version: "guild.recommendation.v1",
      id: stableId("rec", signature),
      source_id: runId,
      source_analysis_id: analysisId,
      scope: item.scope,
      kind: item.kind,
      confidence: refs.length >= 2 ? "high" : "medium",
      severity: item.severity,
      evidence_refs: refs,
      evidence_signature: signature,
      affected_runs: [runId],
      proposed_action: item.summary,
      status: "proposed",
      ...recommendationRoutingFields(item.scope),
    } as Recommendation;
  }).filter((item) => !seen.has(item.evidence_signature) && seen.add(item.evidence_signature) !== undefined)
    .sort((a, b) => a.id.localeCompare(b.id));
}

function assessment(observableRefs: string[], violatedRefs: string[] = []): { status: AssessmentStatus; evidence_refs: string[] } {
  if (observableRefs.length === 0) return { status: "unobservable", evidence_refs: [] };
  if (violatedRefs.length > 0) return { status: "violated", evidence_refs: [...new Set([...observableRefs, ...violatedRefs])].sort() };
  // Observability alone is not positive proof. Only the C-DETECTORS typed-proof
  // aggregate (complete declared set, every instruction proved) may be satisfied.
  return { status: "ambiguous", evidence_refs: observableRefs.slice().sort() };
}

interface RunInputs {
  dir: string;
  manifest: Record<string, unknown>;
  provenanceRaw: string;
  configRef: string | null;
  configSnapshot: Record<string, unknown> | null;
  events: LoadedEvent[];
  parseErrors: number;
  invalidRecords: number;
  sourceHash: string;
  store: Map<string, AdditiveInput>;
  sidecars: Sidecar[];
  declaration: Sidecar | null;
  declarationReason: string | null;
}

/** Load core (source_hash-bound) and additive (input_hash-bound) inputs without running detectors. */
function collectRunInputs(root: string, runId: string): RunInputs {
  const dir = runDir(root, runId);
  const runFile = resolveRunInputFile(dir, "run.yaml");
  const runRaw = runFile ? readText(runFile) : null;
  if (runRaw === null) throw new Error(`run ${runId} has no run.yaml`);
  const manifest = asRecord(parseYaml(runRaw));
  const { events, raw: eventsRaw, parseErrors, invalidRecords } = loadEvents(root, runId);
  const configRef = scalar(manifest, "config_snapshot_ref");
  const configPath = configRef ? resolveRunInputFile(dir, configRef) : null;
  const provenancePath = resolveRunInputFile(dir, "provenance.json");
  const provenanceRaw = provenancePath ? readText(provenancePath) ?? "" : "";
  // The run's lifetime files are part of the source: a reconcile (its disposition file) or a continuation start
  // changes what the run concluded without touching its log. Absent files add nothing, so older runs keep their hash.
  const lifetimeRaw = ["run-meta.json", "disposition.json"].map((name) => {
    const file = resolveRunInputFile(dir, name);
    const raw = file ? readText(file) : null;
    return raw === null ? "" : `\n${name}\n${raw}`;
  }).join("");
  const sourceHash = sha256(runRaw + "\n" + provenanceRaw + "\n" + (configPath ? readText(configPath) ?? "" : "") + "\n" + eventsRaw + lifetimeRaw);
  const store = new Map<string, AdditiveInput>();
  const sidecars = readSidecars(store, dir, runId, events);
  const declarations = sidecars.filter((item) => item.schema === "guild.analysis_declaration.v1");
  let declaration: Sidecar | null = null;
  let declarationReason: string | null = null;
  if (new Set(declarations.map((item) => canonicalJson(item.value))).size > 1) declarationReason = "conflicting_instruction_declarations";
  else if (declarations.length > 0) {
    const assessed = readAdditiveInput(store, dir, runId, declarations[0].value["assessed_input_ref"]);
    if (assessed.bytes !== null && assessed.entry.sha256 === declarations[0].value["assessed_input_hash"]) declaration = declarations[0];
    else declarationReason = "assessed_input_unbound";
  }
  return {
    dir, manifest, provenanceRaw, configRef, configSnapshot: readConfigSnapshot(configPath, runId),
    events, parseErrors, invalidRecords, sourceHash, store, sidecars, declaration, declarationReason,
  };
}

function manifestEntries(store: Map<string, AdditiveInput>): InputManifestEntry[] {
  return [...store.values()].map(({ entry }) => ({ ref: entry.ref, sha256: entry.sha256, status: entry.status })).sort((a, b) => a.ref.localeCompare(b.ref));
}

export function analyzeRun(root: string, runId: string): RunAnalysis {
  const inputs = collectRunInputs(root, runId);
  const { manifest, events, parseErrors, invalidRecords, sourceHash, configRef } = inputs;
  const scope = scalar(manifest, "run_scope");
  const initiativeId = scalar(manifest, "initiative_attachment");
  const independentGroup = scalar(manifest, "independent_run_group");
  const runScope = scope === "initiative" || scope === "independent"
    ? scope
    : initiativeId !== null ? "initiative" : "unknown";
  const configExists = inputs.configSnapshot !== null;
  const identityComplete = runScope !== "unknown" &&
    (runScope === "initiative" ? initiativeId !== null : independentGroup !== null);
  const categories = new Set(events.map((event) => categoryOf(event.value)).filter((value): value is EvidenceCategory => value !== null));
  const missing: string[] = REQUIRED_COVERAGE.filter((category) => !categories.has(category));
  if (!identityComplete) missing.unshift("run identity");
  if (!configExists) missing.unshift("plugin-config-snapshot.json");
  if (parseErrors > 0) missing.push("trace parseability");
  if (invalidRecords > 0) missing.push("trace validity");
  const present = [
    ...(identityComplete ? ["run identity"] : []),
    ...(configExists ? ["plugin-config-snapshot.json"] : []),
    ...(parseErrors === 0 ? ["trace parseability"] : []),
    ...(invalidRecords === 0 ? ["trace validity"] : []),
    ...REQUIRED_COVERAGE.filter((category) => categories.has(category)),
  ];
  const denominator = COMPLETENESS_REQUIREMENTS.length;
  const score = Math.round((present.length / denominator) * 100);
  const analysisId = `analysis:${runId}:${sourceHash.slice(0, 12)}`;
  const groups = actionGroups(events, runId);
  const findings = detectFindings(analysisId, events, groups);
  if (missing.length > 0) {
    findings.push(finding(
      analysisId,
      "telemetry_gap",
      "medium",
      `Analysis evidence is incomplete: ${[...new Set(missing)].sort().join(", ")}.`,
      [`${GUILD_DIR_NAME}/runs/${runId}/run.yaml`],
      `missing:${[...new Set(missing)].sort().join("|")}`,
    ));
  }
  const instructionRefs = [...evidenceFor(events, "prompt"), ...evidenceFor(events, "gate")];
  const violationRefs = findings.filter((item) => item.kind === "instruction_violation").flatMap((item) => item.evidence_refs);
  const promptRefs = evidenceFor(events, "prompt");
  const workflowRefs = [...evidenceFor(events, "phase"), ...evidenceFor(events, "loop"), ...evidenceFor(events, "gate")];
  const toolRefs = evidenceFor(events, "tool");
  // Historical manifests may omit run_class. Treat every run as a full run
  // unless it explicitly declares the lightweight status-only contract; an
  // absent field must never bypass the evidence-completeness gate.
  const isLightweight = manifest["run_class"] === "lightweight";
  const eligible = isLightweight ||
    (identityComplete && configExists && parseErrors === 0 && invalidRecords === 0 && REQUIRED_COVERAGE.every((category) => categories.has(category)));

  const ctx: DetectorContext = {
    runId, events, groups, sidecars: inputs.sidecars, declaration: inputs.declaration, declarationReason: inputs.declarationReason,
    store: inputs.store, dir: inputs.dir, eligible,
    closeRefs: events.filter((event) => categoryOf(event.value) === "close").map((event) => event.ref),
    instructionObservableRefs: instructionRefs, v1ViolationRefs: violationRefs,
  };
  const usage = tokenUsage(events);
  const availability = usageAvailability(events, groups, eligible);
  const instruction = detectInstructionFollowing(ctx);
  const proofs = instructionProofs(ctx);
  const tools = detectToolCoverage(ctx);
  const outputs: DetectorOutput[] = [
    instruction,
    detectRepeatedMistake(ctx, proofs),
    detectSteering(ctx),
    detectClarification(ctx),
    detectRedundantPrompt(ctx),
    usageOutlierSingle(availability),
    detectPromptActionLatency(ctx),
    detectWorkflowChurn(ctx),
    detectKnowledgeMemory(ctx, proofs),
    tools,
    detectOutcomeQuality(ctx),
  ];
  const supported = [...tools.supported ?? [], ...tools.supportedOnly];
  const unownedFailures = groups.filter((group) => group.rows.some(isFailureRow)).length -
    new Set(supported.flatMap((item) => groups.filter((group) => group.rows.some(isFailureRow) && group.refs.some((ref) => item.evidence_refs.includes(ref))))).size;
  const scopeState: DetectorState = supported.length > 0 ? "observed" : unownedFailures > 0 ? "ambiguous" : "unobservable";
  outputs.push({
    result: result("recommendation_scope", scopeState, {
      supported: supported.map((item) => ({ scope: item.scope, kind: item.kind, target: item.target }))
        .sort((a, b) => `${a.scope}|${a.kind}|${a.target}`.localeCompare(`${b.scope}|${b.kind}|${b.target}`)),
      unowned_failed_actions: unownedFailures,
    }, supported.flatMap((item) => item.evidence_refs),
    scopeState === "observed" ? null : scopeState === "ambiguous" ? "unowned_action_failure" : "no_ownership_evidence"),
  });
  if (eligible) {
    for (const extra of outputs.flatMap((output) => output.findings ?? [])) {
      findings.push(finding(analysisId, extra.kind, extra.severity, extra.summary, extra.evidence_refs, extra.signature));
    }
  }
  const uniqueFindings = [...new Map(findings.map((item) => [item.id, item])).values()].sort((a, b) => a.id.localeCompare(b.id));
  const inputManifest = manifestEntries(inputs.store);
  const instructionAssessment = !eligible ? { status: "unobservable" as const, evidence_refs: [] }
    : instruction.aggregate === "satisfied" ? { status: "satisfied" as const, evidence_refs: sortedUnique([...instructionRefs, ...instruction.satisfiedRefs]) }
      : assessment(instructionRefs, [...violationRefs, ...instruction.typedViolationRefs]);
  return {
    schema_version: "guild.run_analysis.v1",
    analysis_id: analysisId,
    run_id: runId,
    source_hash: sourceHash,
    eligible,
    identity: {
      run_scope: runScope,
      initiative_id: initiativeId,
      independent_group_id: independentGroup,
      config_snapshot_ref: configRef,
      host: scalar(asRecord(manifest["host"]), "resolved") ?? "unknown",
      phase: scalar(manifest, "phase"),
    },
    completeness: { score, present: present.sort(), missing: [...new Set(missing)] },
    assessments: {
      instruction_following: instructionAssessment,
      prompt_efficiency: eligible ? assessment(promptRefs) : { status: "unobservable", evidence_refs: [] },
      workflow: eligible ? assessment(workflowRefs) : { status: "unobservable", evidence_refs: [] },
      tool_coverage: eligible ? assessment(toolRefs) : { status: "unobservable", evidence_refs: [] },
    },
    usage: { ...usage, availability },
    findings: uniqueFindings,
    recommendations: recommendationsFor(analysisId, runId, uniqueFindings, eligible ? supported : []),
    diagnostics: {
      contract: DIAGNOSTICS_CONTRACT,
      input_manifest: inputManifest,
      input_hash: inputManifestHash(inputManifest),
      cohort: analysisCohort(manifest, inputs.provenanceRaw, inputs.configSnapshot, events),
      results: outputs.map((output) => output.result).sort((a, b) => a.detector.localeCompare(b.detector)),
      instruction_checks: instruction.checks,
    },
  };
}

/** Strict shape of the cached core: a truncated or hand-edited artifact never counts as a hit. */
function cachedCoreWellFormed(cached: Record<string, unknown>): boolean {
  const strings = (value: unknown): boolean => arrayOf(value, (item) => typeof item === "string");
  const count = (value: unknown): boolean => typeof value === "number" && Number.isFinite(value) && value >= 0;
  const assessments = asRecord(cached["assessments"]);
  const completeness = asRecord(cached["completeness"]);
  const usage = asRecord(cached["usage"]);
  const tokens = asRecord(usage["tokens"]);
  const availability = asRecord(usage["availability"]);
  const identity = asRecord(cached["identity"]);
  const nullableString = (value: unknown): boolean => value === null || nonEmptyString(value);
  return typeof cached["eligible"] === "boolean" &&
    hasOnlyKeys(identity, new Set(["run_scope", "initiative_id", "independent_group_id", "config_snapshot_ref", "host", "phase"])) &&
    typeof identity["run_scope"] === "string" && ["initiative", "independent", "unknown"].includes(identity["run_scope"]) && nullableString(identity["initiative_id"]) &&
    nullableString(identity["independent_group_id"]) && nullableString(identity["config_snapshot_ref"]) &&
    nonEmptyString(identity["host"]) && nullableString(identity["phase"]) &&
    arrayOf(cached["findings"], (item) => {
      const finding = item !== null && typeof item === "object" && !Array.isArray(item) ? item as Record<string, unknown> : null;
      return finding !== null && hasOnlyKeys(finding, new Set(["id", "kind", "severity", "summary", "evidence_refs", "signature"])) &&
        nonEmptyString(finding["id"]) && typeof finding["kind"] === "string" && FINDING_KINDS.has(finding["kind"]) && typeof finding["severity"] === "string" && SEVERITY_VALUES.has(finding["severity"]) &&
        typeof finding["summary"] === "string" && stringArray(finding["evidence_refs"]) && nonEmptyString(finding["signature"]);
    }) &&
    hasOnlyKeys(assessments, new Set(["instruction_following", "prompt_efficiency", "workflow", "tool_coverage"])) &&
    ["instruction_following", "prompt_efficiency", "workflow", "tool_coverage"].every((key) => {
      const item = asRecord(assessments[key]);
      return typeof item["status"] === "string" && ["satisfied", "violated", "ambiguous", "unobservable"].includes(item["status"]) && strings(item["evidence_refs"]);
    }) &&
    typeof completeness["score"] === "number" && completeness["score"] >= 0 && completeness["score"] <= 100 &&
    strings(completeness["present"]) && strings(completeness["missing"]) &&
    count(usage["llm_event_count"]) && strings(usage["specialists_dispatched"]) && count(usage["duration_ms"]) &&
    ["input", "output", "cached", "total", "cost_usd"].every((key) => count(tokens[key])) &&
    USAGE_METRICS.every((metric) => {
      const item = asRecord(availability[metric]);
      return typeof item["state"] === "string" && ["complete", "partial", "unobserved"].includes(item["state"]) && strings(item["evidence_refs"]);
    });
}

export interface CachedRunAnalysis {
  analysis: RunAnalysis;
  cache: "hit" | "recomputed";
  reason: null | "missing" | "legacy_diagnostics" | "stale_source" | "stale_inputs" | "malformed";
  /** The run's effective state from the one effective-state function, when the caller supplies it; never part of the stored analysis. */
  run_state?: RunStateView | null;
}

/** A run's effective state and outcome, as the lifecycle domain derives them. */
export interface RunStateView {
  readonly state: string;
  readonly outcome: string | null;
}

/** The lifecycle domain's effective-state reader, passed in: telemetry sits below lifecycle and cannot import it. */
export type RunStateReader = (root: string, runId: string) => RunStateView | null;

/**
 * Reuse .guild/analysis/runs/<id>/analysis.json only when it strictly validates
 * and both the current core source_hash and the additive input_hash match the
 * frozen inputs. Anything else recomputes through analyzeRun (no stale reuse).
 */
export function loadOrAnalyzeRun(root: string, runId: string, opts: { runState?: RunStateReader } = {}): CachedRunAnalysis {
  const out = loadOrAnalyzeRunCore(root, runId);
  return opts.runState === undefined ? out : { ...out, run_state: opts.runState(root, runId) };
}

function loadOrAnalyzeRunCore(root: string, runId: string): CachedRunAnalysis {
  assertSafeId(runId, "run id");
  const inputs = collectRunInputs(root, runId);
  const currentInputHash = inputManifestHash(manifestEntries(inputs.store));
  const file = path.join(durableGuildDir(root), "analysis", "runs", runId, "analysis.json");
  const raw = readExistingContainedText(root, file);
  const recompute = (reason: CachedRunAnalysis["reason"]): CachedRunAnalysis => ({ analysis: analyzeRun(root, runId), cache: "recomputed", reason });
  if (raw === null) return recompute("missing");
  let cached: Record<string, unknown>;
  try { cached = asRecord(JSON.parse(raw)); } catch { return recompute("malformed"); }
  if (cached["schema_version"] !== "guild.run_analysis.v1" || cached["run_id"] !== runId ||
      typeof cached["source_hash"] !== "string" || cached["analysis_id"] !== `analysis:${runId}:${String(cached["source_hash"]).slice(0, 12)}` ||
      !Array.isArray(cached["recommendations"])) return recompute("malformed");
  try { (cached["recommendations"] as unknown[]).forEach((item, index) => assertRecommendation(item, `cached recommendation ${index + 1}`)); }
  catch { return recompute("malformed"); }
  const diagnostics = asRecord(cached["diagnostics"]);
  if (diagnostics["contract"] !== DIAGNOSTICS_CONTRACT || !Array.isArray(diagnostics["input_manifest"]) || !Array.isArray(diagnostics["results"])) {
    return recompute(cached["diagnostics"] === undefined ? "legacy_diagnostics" : "malformed");
  }
  if (!cachedCoreWellFormed(cached)) return recompute("malformed");
  if (diagnostics["input_hash"] !== inputManifestHash(diagnostics["input_manifest"] as InputManifestEntry[])) return recompute("malformed");
  if (cached["source_hash"] !== inputs.sourceHash) return recompute("stale_source");
  if (diagnostics["input_hash"] !== currentInputHash) return recompute("stale_inputs");
  return { analysis: cached as unknown as RunAnalysis, cache: "hit", reason: null };
}

export type ArtifactInspectionKind = "run" | "comparison";
export type ArtifactInspectionState = "current" | "stale" | "missing" | "unsupported" | "refused";
export interface ArtifactInspection {
  ok: boolean;
  state: ArtifactInspectionState;
  kind: ArtifactInspectionKind;
  source_id: string;
  artifact_ref: string | null;
  schema_version: string | null;
  source_analysis_id: string | null;
  source_hash: string | null;
  current_source_hash: string | null;
  input_hash: string | null;
  current_input_hash: string | null;
  /** True only for a current artifact with a supported diagnostics contract: the browser-decision precondition. */
  eligible: boolean;
  reason: string | null;
}

const INPUT_HASH_FORMAT = /^sha256:[a-f0-9]{64}$/;
const SOURCE_HASH_FORMAT = /^[a-f0-9]{64}$/;
const ANALYSIS_ID_FORMAT = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,255}$/;

class InspectionRefusal extends Error {
  constructor(readonly reason: string) { super(reason); }
}

function inspectionRefusal(reason: string): never {
  throw new InspectionRefusal(reason);
}

/** Current core + additive hashes through the analyzer's own input collector; null when the run is gone. */
function currentRunHashes(root: string, runId: string): { sourceHash: string; inputHash: string } | null {
  const located = locateRunDir(path.resolve(root), runId);
  const runs = path.join(durableGuildDir(path.resolve(root)), "runs");
  try { fs.lstatSync(located?.dir ?? path.join(runs, runId)); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    inspectionRefusal("unsafe_source_inputs");
  }
  let inputs: RunInputs;
  try { inputs = collectRunInputs(root, runId); } catch (error) {
    if (error instanceof Error && /has no run\.yaml/.test(error.message)) return null;
    inspectionRefusal("unsafe_source_inputs");
  }
  // The same verification-input reads boundInput performs during detection, so the manifest matches analyzeRun's.
  for (const proof of inputs.sidecars) {
    if (inputs.declaration && proof.schema === "guild.instruction_evidence.v1" && proof.value["verification_input_ref"] !== undefined &&
        proof.value["verified_input_hash"] === inputs.declaration.value["assessed_input_hash"]) {
      try { readAdditiveInput(inputs.store, inputs.dir, runId, proof.value["verification_input_ref"]); } catch { inspectionRefusal("unsafe_source_inputs"); }
    }
  }
  return { sourceHash: inputs.sourceHash, inputHash: inputManifestHash(manifestEntries(inputs.store)) };
}

/** No-follow read of one analyzer artifact; null when absent, refusal when any component is a symlink or escapes. */
function readArtifactNoFollow(root: string, relative: string): string | null {
  let file: string | null;
  try { file = resolveRunInputFile(path.resolve(root), relative); } catch { inspectionRefusal("unsafe_artifact_path"); }
  if (file === null) return null;
  try { return fs.readFileSync(file, "utf8"); } catch { inspectionRefusal("artifact_unreadable"); }
}

const DETECTOR_STATES = new Set(["observed", "ambiguous", "unobservable"]);
const plainObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** Closed shape of one detector result (or comparison dimension); exactly one per DETECTOR_IDS entry. */
function detectorResultsWellFormed(value: unknown, dimension?: { runIds: readonly string[] }): boolean {
  const keys = new Set(["detector", "state", "value", "evidence_refs", "reason", ...(dimension ? ["by_run", "comparable_runs"] : [])]);
  if (!Array.isArray(value) || value.length !== DETECTOR_IDS.length) return false;
  const seen = new Set<string>();
  return value.every((item) => {
    if (!plainObject(item) || !hasOnlyKeys(item, keys) || typeof item["detector"] !== "string" ||
        !(DETECTOR_IDS as readonly string[]).includes(item["detector"]) || seen.has(item["detector"]) ||
        typeof item["state"] !== "string" || !DETECTOR_STATES.has(item["state"]) || !plainObject(item["value"]) ||
        !stringArray(item["evidence_refs"]) || !(item["reason"] === null || typeof item["reason"] === "string")) return false;
    seen.add(item["detector"]);
    if (!dimension) return true;
    const byRun = item["by_run"];
    return plainObject(byRun) && Object.keys(byRun).length === dimension.runIds.length &&
      dimension.runIds.every((id) => {
        const entry = byRun[id];
        return plainObject(entry) && hasOnlyKeys(entry, new Set(["state", "eligible", "value"])) &&
          typeof entry["state"] === "string" && (DETECTOR_STATES.has(entry["state"]) || entry["state"] === "legacy_unknown") &&
          typeof entry["eligible"] === "boolean" && plainObject(entry["value"]);
      }) &&
      arrayOf(item["comparable_runs"], (id) => typeof id === "string" && dimension.runIds.includes(id));
  });
}

function inspectRunArtifact(root: string, runId: string, base: ArtifactInspection, raw: string): ArtifactInspection {
  let cached: Record<string, unknown>;
  try { cached = asRecord(JSON.parse(raw)); } catch { inspectionRefusal("malformed_artifact"); }
  const schema = cached["schema_version"];
  if (schema !== "guild.run_analysis.v1") return { ...base, state: "unsupported", schema_version: typeof schema === "string" ? schema : null, reason: "unknown_core_schema" };
  const sourceHash = cached["source_hash"];
  if (cached["run_id"] !== runId || typeof sourceHash !== "string" || !SOURCE_HASH_FORMAT.test(sourceHash) ||
      cached["analysis_id"] !== `analysis:${runId}:${sourceHash.slice(0, 12)}` || !Array.isArray(cached["recommendations"])) {
    inspectionRefusal("malformed_artifact");
  }
  try { (cached["recommendations"] as unknown[]).forEach((item, index) => assertRecommendation(item, `recommendation ${index + 1}`)); }
  catch { inspectionRefusal("malformed_artifact"); }
  const current = currentRunHashes(root, runId);
  const recorded: ArtifactInspection = {
    ...base, schema_version: schema, source_analysis_id: cached["analysis_id"] as string, source_hash: sourceHash,
    current_source_hash: current?.sourceHash ?? null, current_input_hash: current?.inputHash ?? null,
  };
  const diagnostics = cached["diagnostics"];
  if (diagnostics === undefined) return { ...recorded, state: "unsupported", reason: "legacy_diagnostics_missing" };
  const contract = asRecord(diagnostics)["contract"];
  if (contract !== DIAGNOSTICS_CONTRACT) {
    const claimed = asRecord(diagnostics)["input_hash"];
    return { ...recorded, input_hash: typeof claimed === "string" && INPUT_HASH_FORMAT.test(claimed) ? claimed : null, state: "unsupported", reason: "unknown_diagnostics_contract" };
  }
  const record = asRecord(diagnostics);
  const manifest = record["input_manifest"];
  const inputHash = record["input_hash"];
  if (!Array.isArray(manifest) || !detectorResultsWellFormed(record["results"]) || typeof inputHash !== "string" ||
      !INPUT_HASH_FORMAT.test(inputHash) || inputHash !== inputManifestHash(manifest as InputManifestEntry[]) || !cachedCoreWellFormed(cached)) {
    inspectionRefusal("malformed_artifact");
  }
  const withInput = { ...recorded, input_hash: inputHash };
  if (current === null) return { ...withInput, state: "stale", reason: "source_inputs_missing" };
  if (current.sourceHash !== sourceHash) return { ...withInput, state: "stale", reason: "stale_source" };
  if (current.inputHash !== inputHash) return { ...withInput, state: "stale", reason: "stale_inputs" };
  return { ...withInput, state: "current", eligible: true, reason: null };
}

function comparisonRunsHash(runs: ReadonlyArray<{ run_id: string; source_hash: string; input_hash: string | null }>): string {
  return `sha256:${sha256(canonicalJson(runs.map(({ run_id, source_hash, input_hash }) => ({ run_id, source_hash, input_hash }))))}`;
}

function inspectComparisonArtifact(root: string, comparisonId: string, base: ArtifactInspection, raw: string): ArtifactInspection {
  let cached: Record<string, unknown>;
  try { cached = asRecord(JSON.parse(raw)); } catch { inspectionRefusal("malformed_artifact"); }
  const schema = cached["schema_version"];
  if (schema !== "guild.run_comparison.v1") return { ...base, state: "unsupported", schema_version: typeof schema === "string" ? schema : null, reason: "unknown_core_schema" };
  const runIds = cached["run_ids"];
  const sourceHashes = cached["source_hashes"];
  if (cached["comparison_id"] !== comparisonId || !arrayOf(runIds, (id) => typeof id === "string" && SAFE_ID.test(id)) ||
      !arrayOf(sourceHashes, (hash) => typeof hash === "string" && SOURCE_HASH_FORMAT.test(hash)) ||
      (runIds as string[]).length < 2 || (runIds as string[]).length !== (sourceHashes as string[]).length ||
      (runIds as string[]).some((id, index, all) => index > 0 && all[index - 1].localeCompare(id) >= 0) ||
      !Array.isArray(cached["recommendations"])) {
    inspectionRefusal("malformed_artifact");
  }
  const ids = runIds as string[];
  const hashes = sourceHashes as string[];
  const material = ids.map((id, index) => `${id}:${hashes[index]}`).join("|");
  if (stableId("comparison", material) !== comparisonId) inspectionRefusal("malformed_artifact");
  try { (cached["recommendations"] as unknown[]).forEach((item, index) => assertRecommendation(item, `recommendation ${index + 1}`)); }
  catch { inspectionRefusal("malformed_artifact"); }
  const current = ids.map((id) => currentRunHashes(root, id));
  const currentMaterial = current.every((item) => item !== null)
    ? ids.map((id, index) => `${id}:${current[index]!.sourceHash}`).join("|")
    : null;
  const recorded: ArtifactInspection = {
    ...base, schema_version: schema, source_analysis_id: comparisonId, source_hash: sha256(material),
    current_source_hash: currentMaterial === null ? null : sha256(currentMaterial),
    current_input_hash: currentMaterial === null ? null
      : comparisonRunsHash(ids.map((id, index) => ({ run_id: id, source_hash: current[index]!.sourceHash, input_hash: current[index]!.inputHash }))),
  };
  const diagnostics = cached["diagnostics"];
  if (diagnostics === undefined) return { ...recorded, state: "unsupported", reason: "legacy_diagnostics_missing" };
  const record = asRecord(diagnostics);
  if (record["contract"] !== DIAGNOSTICS_CONTRACT) return { ...recorded, state: "unsupported", reason: "unknown_diagnostics_contract" };
  const retained = record["runs"];
  if (!Array.isArray(retained) || retained.length !== ids.length || !retained.every((value, index) => {
    if (!plainObject(value) || !hasOnlyKeys(value, new Set(["run_id", "source_hash", "input_hash", "eligible"]))) return false;
    return value["run_id"] === ids[index] && value["source_hash"] === hashes[index] && typeof value["eligible"] === "boolean" &&
      (value["input_hash"] === null || (typeof value["input_hash"] === "string" && INPUT_HASH_FORMAT.test(value["input_hash"])));
  }) || !detectorResultsWellFormed(record["dimensions"], { runIds: ids })) inspectionRefusal("malformed_artifact");
  const retainedRuns = retained as Array<{ run_id: string; source_hash: string; input_hash: string | null }>;
  const withInput = { ...recorded, input_hash: comparisonRunsHash(retainedRuns) };
  if (retainedRuns.some((item) => item.input_hash === null)) return { ...withInput, state: "unsupported", reason: "retained_run_legacy_diagnostics" };
  if (currentMaterial === null) return { ...withInput, state: "stale", reason: "retained_run_missing" };
  if (withInput.current_source_hash !== withInput.source_hash) return { ...withInput, state: "stale", reason: "stale_source" };
  if (withInput.current_input_hash !== withInput.input_hash) return { ...withInput, state: "stale", reason: "stale_inputs" };
  return { ...withInput, state: "current", eligible: true, reason: null };
}

/**
 * C-CLI read-only freshness inspection. Recomputes the current core source_hash
 * and additive input_hash through the analyzer's own collectors and compares
 * them with the canonical artifact. Never creates a directory, lock, journal,
 * queue, sidecar or index; unsafe or malformed input reports `refused`.
 */
export function inspectAnalysisArtifact(root: string, kind: ArtifactInspectionKind, sourceId: string): ArtifactInspection {
  const base: ArtifactInspection = {
    ok: true, state: "missing", kind, source_id: sourceId, artifact_ref: null, schema_version: null, source_analysis_id: null,
    source_hash: null, current_source_hash: null, input_hash: null, current_input_hash: null, eligible: false, reason: null,
  };
  try {
    if (kind !== "run" && kind !== "comparison") inspectionRefusal("unknown_artifact_kind");
    try { assertRecommendationSourceId(sourceId, "source id"); } catch { inspectionRefusal("unsafe_source_id"); }
    const artifactRef = kind === "run"
      ? `${GUILD_DIR_NAME}/analysis/runs/${sourceId}/analysis.json`
      : `${GUILD_DIR_NAME}/analysis/comparisons/${sourceId}/comparison.json`;
    const located = { ...base, artifact_ref: artifactRef };
    const raw = readArtifactNoFollow(root, artifactRef);
    if (raw === null) {
      if (kind === "run") {
        const current = currentRunHashes(root, sourceId);
        return { ...located, current_source_hash: current?.sourceHash ?? null, current_input_hash: current?.inputHash ?? null, reason: "artifact_missing" };
      }
      return { ...located, reason: "artifact_missing" };
    }
    return kind === "run" ? inspectRunArtifact(root, sourceId, located, raw) : inspectComparisonArtifact(root, sourceId, located, raw);
  } catch (error) {
    if (!(error instanceof InspectionRefusal)) throw error;
    return { ...base, ok: false, state: "refused", eligible: false, reason: error.reason };
  }
}

export interface ExpectedDecisionContext {
  analysisId: string;
  inputHash: string;
}

function assertExpectedContextShape(expected: ExpectedDecisionContext | undefined): void {
  if (expected === undefined) return;
  if (typeof expected.analysisId !== "string" || !ANALYSIS_ID_FORMAT.test(expected.analysisId)) {
    throw new Error("expected-analysis-id must be a producer-issued analysis identity");
  }
  if (typeof expected.inputHash !== "string" || !INPUT_HASH_FORMAT.test(expected.inputHash)) {
    throw new Error("expected-input-hash must be sha256:<64 lowercase hex>");
  }
}

/**
 * Runs inside the recommendation lock, before any journal/draft/queue/activity
 * mutation. Browser-bound consent (expected context) needs an exact, current,
 * supported identity. Historical operator decisions keep manual authority over
 * legacy diagnostics but never over a changed core source.
 */
function assertDecisionContext(root: string, sourceId: string, expected: ExpectedDecisionContext | undefined): void {
  const runArtifact = path.join(durableGuildDir(root), "analysis", "runs", sourceId, "analysis.json");
  const kind: ArtifactInspectionKind = fs.existsSync(runArtifact) ? "run" : "comparison";
  const inspection = inspectAnalysisArtifact(root, kind, sourceId);
  if (expected !== undefined) {
    const changed = inspection.state !== "current" ? `${inspection.state}:${inspection.reason}`
      : inspection.source_analysis_id !== expected.analysisId ? "analysis_identity_changed"
        : inspection.input_hash !== expected.inputHash || inspection.current_input_hash !== expected.inputHash ? "input_hash_changed"
          : null;
    if (changed !== null) throw new Error(`expected_context_changed: ${changed}`);
    return;
  }
  if (inspection.state === "missing") return; // canonicalSourceAnalysisId reports the missing source unchanged.
  if (inspection.state === "refused") throw new Error(`recommendation source refused: ${inspection.reason}`);
  if (inspection.state === "stale" || (inspection.state === "unsupported" && inspection.source_hash !== null &&
      inspection.current_source_hash !== inspection.source_hash)) {
    throw new Error(`source_context_stale: ${inspection.reason === "legacy_diagnostics_missing" ? "stale_source" : inspection.reason}`);
  }
  // An unknown contract still recorded additive inputs; manual authority holds only while they provably match.
  if (inspection.state === "unsupported" && inspection.reason === "unknown_diagnostics_contract" &&
      (inspection.input_hash === null || inspection.input_hash !== inspection.current_input_hash)) {
    throw new Error("source_context_stale: stale_inputs");
  }
}

function renderAnalysis(analysis: RunAnalysis): string {
  const missing = analysis.completeness.missing.length > 0 ? analysis.completeness.missing.map((item) => `- ${item}`).join("\n") : "- none";
  const findings = analysis.findings.length > 0
    ? analysis.findings.map((item) => `- **${item.kind}** — ${item.summary} (${item.evidence_refs.join(", ")})`).join("\n")
    : "- none";
  return `# Run analysis: ${analysis.run_id}\n\n` +
    `Schema: \`${analysis.schema_version}\`  \nEligible: **${analysis.eligible}**  \n` +
    `Evidence completeness: **${analysis.completeness.score}%**\n\n` +
    `## Missing evidence\n\n${missing}\n\n## Findings\n\n${findings}\n`;
}

export function writeRunAnalysis(root: string, analysis: RunAnalysis): { json: string; markdown: string; recommendations: string } {
  return withRecommendationLock(root, () => {
    assertRecommendationSourceId(analysis.run_id, "run id");
    const outDir = path.join(durableGuildDir(root), "analysis", "runs", analysis.run_id);
    const recommendationsDir = path.join(durableGuildDir(root), "recommendations");
    const json = path.join(outDir, "analysis.json");
    const markdown = path.join(outDir, "analysis.md");
    const recommendations = path.join(recommendationsDir, `${analysis.run_id}.jsonl`);
    assertGeneratedRecommendations(root, analysis.recommendations, {
      sourceId: analysis.run_id,
      sourceAnalysisId: analysis.analysis_id,
      runIds: [analysis.run_id],
    });
    const queue = path.join(recommendationsDir, "queue.jsonl");
    const activity = path.join(recommendationsDir, "activity.jsonl");
    return withFileTransaction(root, [json, markdown, recommendations, queue, activity], () => {
      const preserved = preserveRecordedStatuses(root, recommendations, analysis.recommendations, analysis.analysis_id);
      const recordedAnalysis: RunAnalysis = { ...analysis, recommendations: preserved.records };
      atomicWrite(root, json, JSON.stringify(recordedAnalysis, null, 2) + "\n");
      atomicWrite(root, markdown, renderAnalysis(recordedAnalysis));
      writeRecommendationRecords(root, recommendations, preserved.records);
      upsertProjectQueue(root, preserved.records);
      preserved.migrations.forEach(({ item, fromId, fromSourceId, fromSourceAnalysisId }) =>
        recordRecommendationActivity(root, analysis.run_id, item, item.status, "status_migrated", fromId, fromSourceId, fromSourceAnalysisId, true));
      if (preserved.migrations.length > 0) readRecommendationActivity(root);
      return { json, markdown, recommendations };
    });
  });
}

function renderComparison(comparison: RunComparison): string {
  const repeated = comparison.repeated_signatures.length > 0
    ? comparison.repeated_signatures
      .map((item) => `- \`${item.signature}\` — ${item.occurrences} occurrence(s) across ${item.runs.join(", ")}`)
      .join("\n")
    : "- none";
  return `# Run comparison: ${comparison.comparison_id}\n\n` +
    `Schema: \`${comparison.schema_version}\`  \n` +
    `Runs: **${comparison.run_ids.length}**  \n` +
    `Eligible: **${comparison.completeness.eligible_runs}/${comparison.completeness.total_runs}**  \n` +
    `Average evidence completeness: **${comparison.completeness.average_score}%**\n\n` +
    `## Runs\n\n${comparison.run_ids.map((id) => `- ${id}`).join("\n")}\n\n` +
    `## Repeated signatures\n\n${repeated}\n`;
}

export function writeRunComparison(root: string, comparison: RunComparison): {
  json: string;
  markdown: string;
  recommendations: string;
  index: string;
} {
  return withRecommendationLock(root, () => {
  assertRecommendationSourceId(comparison.comparison_id, "comparison id");
  const comparisonsDir = path.join(durableGuildDir(root), "analysis", "comparisons");
  const outDir = path.join(comparisonsDir, comparison.comparison_id);
  const recommendationsDir = path.join(durableGuildDir(root), "recommendations");
  const json = path.join(outDir, "comparison.json");
  const markdown = path.join(outDir, "comparison.md");
  const recommendations = path.join(recommendationsDir, `${comparison.comparison_id}.jsonl`);
  const index = path.join(comparisonsDir, "index.json");
  assertGeneratedRecommendations(root, comparison.recommendations, {
    sourceId: comparison.comparison_id,
    sourceAnalysisId: comparison.comparison_id,
    runIds: comparison.run_ids,
  });
  const queue = path.join(recommendationsDir, "queue.jsonl");
  const activity = path.join(recommendationsDir, "activity.jsonl");
  return withFileTransaction(root, [json, markdown, recommendations, queue, activity, index], () => {
    const preserved = preserveRecordedStatuses(root, recommendations, comparison.recommendations, comparison.comparison_id);
    const recordedComparison: RunComparison = { ...comparison, recommendations: preserved.records };
    atomicWrite(root, json, JSON.stringify(recordedComparison, null, 2) + "\n");
    atomicWrite(root, markdown, renderComparison(recordedComparison));
    writeRecommendationRecords(root, recommendations, preserved.records);
    upsertProjectQueue(root, preserved.records);
    preserved.migrations.forEach(({ item, fromId, fromSourceId, fromSourceAnalysisId }) =>
      recordRecommendationActivity(root, comparison.comparison_id, item, item.status, "status_migrated", fromId, fromSourceId, fromSourceAnalysisId, true));
    if (preserved.migrations.length > 0) readRecommendationActivity(root);

    const old = readExistingContainedText(root, index);
    let entries: Array<{ comparison_id: string; run_ids: string[]; source_hashes: string[] }> = [];
    if (old) {
      try {
        const parsed = asRecord(JSON.parse(old));
        const values = parsed["comparisons"];
        if (Array.isArray(values)) {
          entries = values.filter((value): value is { comparison_id: string; run_ids: string[]; source_hashes: string[] } => {
            const item = asRecord(value);
            return typeof item["comparison_id"] === "string" && Array.isArray(item["run_ids"]) && Array.isArray(item["source_hashes"]);
          });
        }
      } catch { /* replace malformed advisory index from canonical artifacts */ }
    }
    entries = entries.filter((item) => item.comparison_id !== comparison.comparison_id);
    entries.push({ comparison_id: comparison.comparison_id, run_ids: comparison.run_ids, source_hashes: comparison.source_hashes });
    entries.sort((a, b) => a.comparison_id.localeCompare(b.comparison_id));
    atomicWrite(root, index, JSON.stringify({ schema_version: "guild.run_comparison_index.v1", comparisons: entries }, null, 2) + "\n");
    return { json, markdown, recommendations, index };
  });
  });
}

/** Every live and archived run with a start manifest. */
function discoverRunIds(root: string): string[] {
  const runsDir = path.join(durableGuildDir(root), "runs");
  let live: string[] = [];
  try {
    live = fs.readdirSync(runsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && SAFE_ID.test(entry.name))
      .map((entry) => entry.name)
      .filter((id) => fs.existsSync(path.join(runsDir, id, "run.yaml")));
  } catch {
    live = [];
  }
  const archived = listRunDirs(root)
    .filter((run) => run.location === "archived" && SAFE_ID.test(run.run_id) && fs.existsSync(path.join(run.dir, "run.yaml")))
    .map((run) => run.run_id);
  return [...new Set([...live, ...archived])].sort();
}

export function resolveComparisonTarget(root: string, target: ComparisonTarget): RunAnalysis[] {
  if (target.kind !== "runs") assertSafeId(target.id, `${target.kind} id`);
  const discovered = target.kind === "runs" ? [...new Set(target.ids)].sort() : discoverRunIds(root);
  const ids = target.kind === "runs" ? discovered : discovered.filter((id) => {
    const dir = runDir(root, id);
    const manifest = resolveRunInputFile(dir, "run.yaml");
    const raw = manifest ? readText(manifest) : null;
    if (raw === null) return false;
    try {
      const manifest = asRecord(parseYaml(raw));
      if (target.kind === "initiative") return scalar(manifest, "initiative_attachment") === target.id;
      const scope = scalar(manifest, "run_scope");
      return scope === "independent" && scalar(manifest, "independent_run_group") === target.id;
    } catch {
      // A corrupt unrelated run must not poison a targeted comparison.
      return false;
    }
  });
  ids.forEach((id) => assertSafeId(id, "run id"));
  const analyses = ids.map((id) => analyzeRun(root, id));
  if (target.kind === "initiative") {
    return analyses.filter((analysis) => analysis.identity.initiative_id === target.id);
  }
  if (target.kind === "independent") {
    return analyses.filter((analysis) => analysis.identity.independent_group_id === target.id);
  }
  return analyses;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const metricTotal = (analysis: RunAnalysis, metric: UsageMetric): number =>
  metric === "duration_ms" ? analysis.usage.duration_ms : analysis.usage.tokens[metric];

/** >2x median within >=5 eligible complete runs sharing run class, model, provider and config cohort. */
function compareUsageOutlier(sorted: readonly RunAnalysis[]): Omit<ComparisonDimension, "by_run" | "comparable_runs"> & { comparable: string[] } {
  const metrics: Record<string, unknown> = {};
  const refs: string[] = [];
  const comparable = new Set<string>();
  let observed = false;
  let zeroMedian = false;
  for (const metric of USAGE_METRICS) {
    let metricObserved = false;
    let metricZeroMedian = false;
    const complete: Record<string, number> = {};
    const partial: Record<string, number> = {};
    const unknown: string[] = [];
    const cohorts = new Map<string, RunAnalysis[]>();
    for (const analysis of sorted) {
      const availability = analysis.usage.availability?.[metric];
      if (!availability || availability.state === "unobserved") { unknown.push(analysis.run_id); continue; }
      if (availability.state === "partial") { partial[analysis.run_id] = metricTotal(analysis, metric); continue; }
      complete[analysis.run_id] = metricTotal(analysis, metric);
      const cohort = analysis.diagnostics?.cohort;
      if (!analysis.eligible || !cohort || Object.values(cohort).some((value) => value === null)) continue;
      const key = canonicalJson(cohort);
      cohorts.set(key, [...(cohorts.get(key) ?? []), analysis]);
    }
    const evaluated = [...cohorts.entries()].filter(([, runs]) => runs.length >= OUTLIER_MIN_COHORT).map(([key, runs]) => {
      const middle = median(runs.map((analysis) => metricTotal(analysis, metric)));
      if (middle <= 0) { zeroMedian = true; metricZeroMedian = true; }
      const outliers = middle > 0 ? runs.filter((analysis) => metricTotal(analysis, metric) > 2 * middle) : [];
      runs.forEach((analysis) => comparable.add(analysis.run_id));
      outliers.forEach((analysis) => refs.push(...(analysis.usage.availability?.[metric].evidence_refs ?? [])));
      if (middle > 0) { observed = true; metricObserved = true; }
      return { cohort: sha256(key).slice(0, 16), runs: runs.map((analysis) => analysis.run_id), median: middle, outliers: middle > 0 ? outliers.map((analysis) => analysis.run_id) : null };
    }).sort((a, b) => a.cohort.localeCompare(b.cohort));
    metrics[metric] = {
      state: metricObserved ? "observed" : "unobservable",
      reason: metricObserved ? null : metricZeroMedian ? "zero_median" : "insufficient_comparable_cohort",
      complete_totals: complete, partial_subtotals: partial, unknown, cohorts: evaluated,
    };
  }
  return {
    detector: "usage_outlier",
    state: observed ? "observed" : "unobservable",
    value: { min_cohort: OUTLIER_MIN_COHORT, metrics },
    evidence_refs: sortedUnique(refs),
    reason: observed ? null : zeroMedian ? "zero_median" : "insufficient_comparable_cohort",
    comparable: [...comparable].sort(),
  };
}

function detectorValue(analysis: RunAnalysis, detector: DetectorId): DetectorResult | null {
  return analysis.diagnostics?.results.find((item) => item.detector === detector) ?? null;
}

function compareDiagnostics(sorted: readonly RunAnalysis[]): ComparisonDiagnostics {
  const eligible = sorted.filter((analysis) => analysis.eligible);
  const dimensions: ComparisonDimension[] = DETECTOR_IDS.map((detector) => {
    const byRun: ComparisonDimension["by_run"] = Object.fromEntries(sorted.map((analysis) => {
      const item = detectorValue(analysis, detector);
      return [analysis.run_id, { state: item?.state ?? "legacy_unknown", eligible: analysis.eligible, value: item?.value ?? {} }];
    }));
    const states = eligible.map((analysis) => byRun[analysis.run_id].state);
    const observedRuns = eligible.filter((analysis) => byRun[analysis.run_id].state === "observed").map((analysis) => analysis.run_id);
    const refs = eligible.flatMap((analysis) => detectorValue(analysis, detector)?.evidence_refs ?? []);
    let state: DetectorState = states.includes("observed") ? "observed" : states.includes("ambiguous") ? "ambiguous" : "unobservable";
    let reason: string | null = state === "unobservable" ? (eligible.length === 0 ? "no_eligible_runs" : "no_observations") : null;
    let value: Record<string, unknown> = {};
    let comparable = observedRuns;
    if (detector === "usage_outlier") {
      const outlier = compareUsageOutlier(sorted);
      return { detector, state: outlier.state, value: outlier.value, evidence_refs: outlier.evidence_refs, reason: outlier.reason, by_run: byRun, comparable_runs: outlier.comparable };
    }
    if (detector === "instruction_following") {
      const scopes = Object.fromEntries(observedRuns.map((runId) => [runId, (byRun[runId].value["requirement_hashes"] as string[] | undefined) ?? []]));
      const distinct = new Set(Object.values(scopes).map((hashes) => hashes.join(",")));
      value = {
        by_aggregate: Object.fromEntries((["satisfied", "violated", "ambiguous", "unobservable"] as const).map((status) => [status,
          eligible.filter((analysis) => byRun[analysis.run_id].value["aggregate"] === status).map((analysis) => analysis.run_id)])),
        requirement_scopes: scopes,
      };
      if (distinct.size > 1) { state = "ambiguous"; reason = "incomparable_declared_scopes"; comparable = []; }
    }
    if (detector === "repeated_mistake") {
      const clusters = new Map<string, { runs: Set<string>; occurrences: number; phases: Set<string> }>();
      for (const analysis of eligible) {
        for (const cluster of (byRun[analysis.run_id].value["clusters"] as Array<Record<string, unknown>> | undefined) ?? []) {
          const current = clusters.get(String(cluster["signature"])) ?? { runs: new Set<string>(), occurrences: 0, phases: new Set<string>() };
          current.runs.add(analysis.run_id);
          current.occurrences += Number(cluster["attempts"]);
          current.phases.add(String(cluster["phase"] ?? "-"));
          clusters.set(String(cluster["signature"]), current);
        }
      }
      value = {
        cross_run_clusters: [...clusters.entries()].filter(([, item]) => item.runs.size >= REPEAT_THRESHOLD)
          .map(([signature, item]) => ({ signature, runs: [...item.runs].sort(), occurrences: item.occurrences, phases: [...item.phases].sort() }))
          .sort((a, b) => a.signature.localeCompare(b.signature)),
      };
    }
    return { detector, state, value, evidence_refs: sortedUnique(refs), reason, by_run: byRun, comparable_runs: comparable };
  });
  const clusters = new Map<string, { scope: RecommendationScope; kind: RecommendationKind; target: string; runs: Set<string> }>();
  for (const analysis of eligible) {
    for (const item of (detectorValue(analysis, "recommendation_scope")?.value["supported"] as Array<{ scope: RecommendationScope; kind: RecommendationKind; target: string }> | undefined) ?? []) {
      const key = `${item.scope}|${item.kind}|${item.target}`;
      const current = clusters.get(key) ?? { ...item, runs: new Set<string>() };
      current.runs.add(analysis.run_id);
      clusters.set(key, current);
    }
  }
  return {
    contract: DIAGNOSTICS_CONTRACT,
    runs: sorted.map((analysis) => ({ run_id: analysis.run_id, source_hash: analysis.source_hash, input_hash: analysis.diagnostics?.input_hash ?? null, eligible: analysis.eligible })),
    dimensions,
    recommendation_clusters: [...clusters.values()].filter((item) => item.runs.size >= REPEAT_THRESHOLD)
      .map((item) => ({ scope: item.scope, kind: item.kind, target: item.target, runs: [...item.runs].sort() }))
      .sort((a, b) => `${a.scope}|${a.kind}|${a.target}`.localeCompare(`${b.scope}|${b.kind}|${b.target}`)),
  };
}

export function compareRuns(analyses: readonly RunAnalysis[]): RunComparison {
  if (analyses.length < 2) throw new Error("comparison requires at least two run analyses");
  const sorted = [...analyses].sort((a, b) => a.run_id.localeCompare(b.run_id));
  const clusters = new Map<string, { runs: Set<string>; occurrences: number; refs: Set<string>; severity: Recommendation["severity"]; kinds: Set<AnalysisFinding["kind"]> }>();
  for (const analysis of sorted.filter((item) => item.eligible)) {
    for (const item of analysis.findings) {
      const current = clusters.get(item.signature) ?? { runs: new Set<string>(), occurrences: 0, refs: new Set<string>(), severity: item.severity, kinds: new Set<AnalysisFinding["kind"]>() };
      current.runs.add(analysis.run_id);
      current.occurrences += 1;
      item.evidence_refs.forEach((ref) => current.refs.add(ref));
      current.kinds.add(item.kind);
      clusters.set(item.signature, current);
    }
  }
  const repeated = [...clusters.entries()]
    .filter(([, value]) => value.runs.size >= 2 || value.occurrences >= 2)
    .map(([signature, value]) => ({ signature, runs: [...value.runs].sort(), occurrences: value.occurrences }))
    .sort((a, b) => a.signature.localeCompare(b.signature));
  const material = sorted.map((analysis) => `${analysis.run_id}:${analysis.source_hash}`).join("|");
  const comparisonId = stableId("comparison", material);
  const recommendations: Recommendation[] = repeated.map((cluster) => {
    const source = clusters.get(cluster.signature);
    const scope: RecommendationScope = source?.kinds.has("telemetry_gap") ? "plugin" : "project";
    const kind: RecommendationKind = scope === "plugin" ? "telemetry_gap" : "update_workflow";
    const refs = [...(source?.refs ?? [])].sort();
    const signature = evidenceSignature(scope, kind, refs);
    return {
      schema_version: "guild.recommendation.v1",
      id: stableId("rec", signature),
      source_id: comparisonId,
      source_analysis_id: comparisonId,
      scope,
      kind,
      confidence: "high",
      severity: "medium",
      evidence_refs: refs,
      evidence_signature: signature,
      affected_runs: cluster.runs,
      proposed_action: `Address repeated cross-run signature ${cluster.signature}`,
      status: "proposed",
      ...recommendationRoutingFields(scope),
    };
  });
  return {
    schema_version: "guild.run_comparison.v1",
    comparison_id: comparisonId,
    run_ids: sorted.map((analysis) => analysis.run_id),
    source_hashes: sorted.map((analysis) => analysis.source_hash),
    completeness: {
      eligible_runs: sorted.filter((analysis) => analysis.eligible).length,
      total_runs: sorted.length,
      average_score: Math.round(sorted.reduce((sum, analysis) => sum + analysis.completeness.score, 0) / sorted.length),
    },
    repeated_signatures: repeated,
    recommendations,
    diagnostics: compareDiagnostics(sorted),
  };
}

export function routeRecommendation<T extends Pick<Recommendation, "scope">>(recommendation: T): RecommendationRouting {
  if (!RECOMMENDATION_SCOPES.has(recommendation.scope)) throw new Error(`invalid recommendation scope: ${String(recommendation.scope)}`);
  return routingForScope(recommendation.scope);
}

function decideRecommendationUnlocked(
  root: string,
  sourceId: string,
  recommendationId: string,
  decision: "accept" | "reject",
): RecommendationDecisionResult {
  if (decision !== "accept" && decision !== "reject") throw new Error("recommendation decision must be accept or reject");
  const source = recommendationSourceFile(root, sourceId);
  assertSafeId(recommendationId, "recommendation id");
  const current = readRecommendationRecords(root, source, true, sourceId, canonicalSourceAnalysisId(root, sourceId)).find((item) => item.id === recommendationId);
  if (!current) throw new Error(`recommendation ${recommendationId} was not found in ${sourceId}`);

  if (decision === "reject") {
    if (!["proposed", "rejected"].includes(current.status)) {
      throw new Error(`cannot reject a recommendation with status ${current.status}`);
    }
    const updated = rewriteRecommendation(root, sourceId, recommendationId, "rejected", "recommendation_rejected");
    return { source_id: sourceId, recommendation_id: recommendationId, status: updated.status, effect: "recommendation_rejected" };
  }

  if (current.scope === "project") {
    if (!["proposed", "queued"].includes(current.status)) throw new Error(`cannot queue a recommendation with status ${current.status}`);
    const updated = rewriteRecommendation(root, sourceId, recommendationId, "queued", "project_proposal_queued");
    return { source_id: sourceId, recommendation_id: recommendationId, status: updated.status, effect: "project_proposal_queued" };
  }

  if (!["proposed", "accepted"].includes(current.status)) throw new Error(`cannot accept a recommendation with status ${current.status}`);
  const draft = path.join(durableGuildDir(root), "recommendations", "drafts", `${recommendationId}.md`);
  assertOutputContained(root, draft);
  const updatedCandidate: Recommendation = { ...current, status: "accepted" };
  const body = `# Guild plugin recommendation draft: ${updatedCandidate.id}\n\n` +
    `Status: accepted locally; external filing has not occurred.\n\n` +
    `## Proposed action\n\n${updatedCandidate.proposed_action}\n\n` +
    `## Evidence\n\n${updatedCandidate.evidence_refs.map((ref) => `- \`${ref}\``).join("\n")}\n`;
  const draftBefore = readExistingContainedText(root, draft);
  let updated: Recommendation;
  try {
    atomicWrite(root, draft, body);
    updated = rewriteRecommendation(root, sourceId, recommendationId, "accepted", "plugin_draft_written");
  } catch (error) {
    restoreRecommendationFile(root, draft, draftBefore);
    throw error;
  }
  return { source_id: sourceId, recommendation_id: recommendationId, status: updated.status, effect: "plugin_draft_written", draft };
}

export function decideRecommendation(
  root: string,
  sourceId: string,
  recommendationId: string,
  decision: "accept" | "reject",
  expected?: ExpectedDecisionContext,
): RecommendationDecisionResult {
  assertSafeId(recommendationId, "recommendation id");
  assertRecommendationSourceId(sourceId, "recommendation source id");
  assertExpectedContextShape(expected);
  return withRecommendationLock(root, () => {
    assertDecisionContext(root, sourceId, expected);
    return withFileTransaction(root, [
      recommendationSourceFile(root, sourceId),
      path.join(durableGuildDir(root), "recommendations", "queue.jsonl"),
      path.join(durableGuildDir(root), "recommendations", "activity.jsonl"),
      path.join(durableGuildDir(root), "recommendations", "drafts", `${recommendationId}.md`),
    ], () => decideRecommendationUnlocked(root, sourceId, recommendationId, decision));
  });
}

function updateRecommendationStatusUnlocked(
  root: string,
  sourceId: string,
  recommendationId: string,
  status: RecommendationStatus,
): RecommendationDecisionResult {
  if (!RECOMMENDATION_STATUSES.has(status)) throw new Error(`invalid recommendation status: ${String(status)}`);
  const source = recommendationSourceFile(root, sourceId);
  const current = readRecommendationRecords(root, source, true, sourceId, canonicalSourceAnalysisId(root, sourceId)).find((item) => item.id === recommendationId);
  if (!current) throw new Error(`recommendation ${recommendationId} was not found in ${sourceId}`);
  if (current.status !== status) {
    const allowed = authorizedProgressTransition(current.scope, current.status, status);
    if (!allowed) throw new Error(`status transition ${current.status} -> ${status} is not authorized for ${current.scope} scope or lacks approval`);
  }
  const updated = rewriteRecommendation(root, sourceId, recommendationId, status, "status_recorded");
  return { source_id: sourceId, recommendation_id: recommendationId, status: updated.status, effect: "status_recorded" };
}

export function updateRecommendationStatus(
  root: string,
  sourceId: string,
  recommendationId: string,
  status: RecommendationStatus,
): RecommendationDecisionResult {
  assertSafeId(recommendationId, "recommendation id");
  return withRecommendationLock(root, () => withFileTransaction(root, [
    recommendationSourceFile(root, sourceId),
    path.join(durableGuildDir(root), "recommendations", "queue.jsonl"),
    path.join(durableGuildDir(root), "recommendations", "activity.jsonl"),
  ], () => updateRecommendationStatusUnlocked(root, sourceId, recommendationId, status)));
}
