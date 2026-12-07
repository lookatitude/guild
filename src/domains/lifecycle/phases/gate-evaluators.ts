// The gate evaluator table: one row per gate a run must pass to complete.
//
// Three kinds of gate: the protected nodes of the class graphs (team approval,
// quality before release, initiative close, first operations run), the report
// gates (review, verify-done), and the team approval of each phase that
// dispatched work. Each row names when it applies, the evidence it reads, how
// it decides and what invalidates it. A row yields gate instances, keyed by
// instance id: a node or report by name, team approval as `d5@<phase>`.
//
// Outcomes are `passed`, `failed` or `invalidated`; only `passed` holds. Each
// outcome is one gate record in the run's transition journal (the deciding
// record of an instance is its last), mirrored into run.yaml's gates block.
//
//   completionBlockers   the check before a complete decision: every applicable
//                        instance, evaluated from current evidence, must pass;
//                        writes nothing
//   reconcileRunGates    the close's reconciliation: every instance with
//                        evidence or a record is evaluated from current bytes;
//                        a missing or different outcome is recorded; the ones
//                        that failed or were invalidated block a closed close
//   recordReportGate     the post-write handler's recording of one report gate
//   recordTeamApproval   the team decision's recording of one phase's approval,
//                        with the input manifest of what it approved

import * as fs from "node:fs";
import * as path from "node:path";

import { teamApprovalPort } from "../../kernel";
import { durableGuildDir, guardRunWrite, parseYaml, readScalarField } from "../../state";
import { REPORT_FORMATS, reportVerdict, type ReportType } from "./gate-verdict";
import {
  buildGateManifest,
  changedGateInputs,
  currentGateInputs,
  gateInstanceId,
  plannedLanes,
  readGateManifest,
  runDirOf,
  runPlanSlug,
  runUsedTaskCells,
  writeGateManifest,
  type GateInputManifest,
} from "./gate-inputs";
import { appendGateRecord, currentRoutingSeq, lastRoutingRecord, readTransitionJournal, journalEndsAtEnd, type GateRecord } from "../workflows/graphs/transition-journal";
import { PROTECTED_NODE_IDS, type WorkflowClass, type WorkflowGraph } from "../workflows/graphs/workflow-graph-overlay";
import { loadClassGraph } from "../workflows/graphs/workflow-graph-load";
import { appendGateOutcome, type CloseGateReconciler } from "../runs/record/run-lifecycle";
import { isMarkedRun } from "../runs/record/run-meta";
import { buildD8Input, loadInitiativeManifest } from "../initiatives/initiative-evidence";
import { d8CloseGate } from "../initiatives/initiative";
import { CLASS_QUALITY_GATE } from "../workflows/components/phase-composition";
import { assuranceUnmet } from "../workflows/components/workflow-dispatch";

export type GateKind = "protected-node" | "report" | "team-approval";
export type GateOutcomeValue = "passed" | "failed" | "invalidated";

export interface GateEvaluatorRow {
  /** The gate's name: the graph node id or the report gate's id. */
  readonly gate: string;
  readonly kind: GateKind;
  /** The protected graph node it guards, when it is one. */
  readonly node: string | null;
  readonly applies: string;
  readonly evidence: string;
  readonly decision: string;
  readonly invalidation: string;
}

export const GATE_EVALUATORS: readonly GateEvaluatorRow[] = Object.freeze([
  Object.freeze({
    gate: "d5",
    kind: "team-approval",
    node: "d5",
    applies: "each phase that composed a team to dispatch work, one instance d5@<phase>",
    evidence: "the phase's guild.team_decision.v1 and its current guild.team_proposal.v2 under team-plan/",
    decision: "passed on a current approve whose proposal hash equals the recomputed hash; failed on restructure",
    invalidation: "the run, phase or proposal hash no longer match",
  }),
  Object.freeze({
    gate: "product.qa",
    kind: "protected-node",
    node: "product.qa",
    applies: "a run whose class graph has product.qa",
    evidence: "quality/<run-id>.md: the release choice, the computed recommendation, a named override",
    decision: "passed on release over RELEASE-READY, or over BLOCK with a named human override; failed on block or abort",
    invalidation: "an input in its manifest changed, or the report became missing, empty or ambiguous",
  }),
  Object.freeze({
    gate: "d8",
    kind: "protected-node",
    node: "d8",
    applies: "a run attached to an initiative whose class graph has d8",
    evidence: "the initiative manifest and this run's verification report",
    decision: "passed when the D8 close check can close",
    invalidation: "the close check no longer passes",
  }),
  Object.freeze({
    gate: "ops.first-run",
    kind: "protected-node",
    node: "ops.first-run",
    applies: "a run whose class graph has ops.first-run",
    evidence: "ops/first-run-consent.json (guild.ops_first_run_consent.v1)",
    decision: "passed when the consent record names this run and who consented",
    invalidation: "the consent record is removed or names another run",
  }),
  Object.freeze({
    gate: "review",
    kind: "report",
    node: null,
    applies: "a run that dispatched work (has receipts) or wrote a review report",
    evidence: "review.md with the strict review predicate, and its input manifest",
    decision: "the report's Verdict line",
    invalidation: "an input in its manifest changed, or the report became missing, empty or ambiguous",
  }),
  Object.freeze({
    gate: "verify-done",
    kind: "report",
    node: null,
    applies: "a run that dispatched work (has receipts) or wrote a verification report",
    evidence: "verify.md with the strict verification predicate, and its input manifest",
    decision: "the report's Overall status line with every applicable check",
    invalidation: "an input in its manifest changed, or the report became missing, empty or ambiguous",
  }),
]);

/** The report gates the post-write handler watches, by report type. */
export const REPORT_GATES: Readonly<Record<string, ReportType>> = Object.freeze({
  review: "review",
  "verify-done": "verify-done",
  "product.qa": "quality",
});

/** The report a report-backed gate reads, relative to the run directory. */
export function reportRelPath(gate: string, runId: string): string {
  return gate === "review" ? "review.md" : gate === "verify-done" ? "verify.md" : path.join("quality", `${runId}.md`);
}

/** The report gate a written file decides, or null. */
export function reportGateOf(runDir: string, runId: string, absPath: string): string | null {
  for (const gate of Object.keys(REPORT_GATES)) if (path.resolve(absPath) === path.join(runDir, reportRelPath(gate, runId))) return gate;
  return null;
}

/**
 * The lint: every protected node of every class graph and every report gate the
 * handler watches has a row. Returns what is missing.
 */
export function lintGateEvaluatorTable(graphs: readonly WorkflowGraph[], rows: readonly GateEvaluatorRow[] = GATE_EVALUATORS): string[] {
  const missing: string[] = [];
  const nodes = new Set(rows.map((r) => r.node).filter((n): n is string => n !== null));
  for (const g of graphs) {
    for (const n of g.nodes ?? []) {
      if ((PROTECTED_NODE_IDS as readonly string[]).includes(n.id) && !nodes.has(n.id)) missing.push(`${g.class ?? "?"}:${n.id}`);
    }
  }
  for (const gate of Object.keys(REPORT_GATES)) if (!rows.some((r) => r.gate === gate)) missing.push(`report:${gate}`);
  return missing;
}

// ── Evaluation ──────────────────────────────────────────────────────────────

export interface GateEvaluation {
  readonly gate: string;
  readonly outcome: GateOutcomeValue | "missing";
  readonly reason: string;
  /** The manifest the outcome was decided on, for a manifest-backed gate. */
  readonly manifest: GateInputManifest | null;
  readonly manifest_digest: string | null;
}

const evaluation = (gate: string, outcome: GateEvaluation["outcome"], reason: string, manifest: GateInputManifest | null = null, manifestDigest: string | null = null): GateEvaluation => ({
  gate,
  outcome,
  reason,
  manifest,
  manifest_digest: manifestDigest,
});

function readText(p: string): string | null {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return null;
  }
}

/** The deciding (last) gate record of each instance in the run's journal. */
export function decidingGateRecords(runDir: string): Map<string, GateRecord> {
  const out = new Map<string, GateRecord>();
  for (const r of readTransitionJournal(runDir)) if (r.kind === "gate") out.set(r.gate, r);
  return out;
}

// ── Inherited gates ─────────────────────────────────────────────────────────
//
// A continuation that inherited a gate has no evidence of its own for it: the
// gate is evaluated in the run that decided it, from that run's current
// evidence, as that run would evaluate it. A manifest-backed gate also fails
// to hold once the continuation has evidence of its own the gate would read (a
// receipt, a dispatch audit record, a report): the inherited verdict never saw it.

/** The run a gate instance was inherited from, when this run's deciding record says so. */
function inheritedFrom(runDir: string, gate: string): string | null {
  return decidingGateRecords(runDir).get(gate)?.inherited_from?.run_id ?? null;
}

/** The continuation's own evidence for a manifest-backed gate: present inputs inside its run directory. */
function ownGateEvidence(root: string, runId: string, gate: string): string[] {
  const prefix = `${path.relative(root, path.join(durableGuildDir(root), "runs", runId)).split(path.sep).join("/")}/`;
  return currentGateInputs(root, runId, gate, runPlanSlug(root, runId))
    .filter((i) => i.digest !== null && i.ref.startsWith(prefix))
    .map((i) => i.ref);
}

/** Another run's directory, live or archived, beside this one. */
function originDir(runDir: string, origin: string): string {
  const runs = path.dirname(runDir);
  const base = path.basename(runs) === "_archive" ? path.dirname(runs) : runs;
  return runDirOf(path.dirname(path.dirname(base)), origin);
}

function inheritedEvaluation(origin: string, e: GateEvaluation): GateEvaluation {
  return { ...e, reason: `inherited from ${origin}: ${e.reason}` };
}

/** Evaluate a report gate from its report's current bytes. */
export function evaluateReportGate(root: string, runId: string, gate: string): GateEvaluation {
  const runDir = runDirOf(root, runId);
  const type = REPORT_GATES[gate] as ReportType;
  const text = readText(path.join(runDir, reportRelPath(gate, runId)));
  if (text === null) {
    const origin = inheritedFrom(runDir, gate);
    if (origin === null) return evaluation(gate, "missing", "no report");
    const e = inheritedEvaluation(origin, evaluateReportGate(root, origin, gate));
    if (e.outcome !== "passed") return e;
    const own = ownGateEvidence(root, runId, gate);
    return own.length === 0 ? e : { ...e, outcome: "invalidated", reason: `inherited from ${origin}, and this run has evidence it never read: ${own.join(", ")}` };
  }
  if (text.trim().length === 0) return evaluation(gate, "invalidated", "the report is empty");
  const first = reportVerdict(type, text, { runId });
  const digest = first.inputs;
  const manifest = digest === null ? null : readGateManifest(runDir, gate, digest);
  const slug = manifest?.slug ?? runPlanSlug(root, runId);
  const verdict = reportVerdict(type, text, { runId, plannedLanes: plannedLanes(root, slug), usedTaskCells: runUsedTaskCells(runDir) });
  if (verdict.status !== "valid") return evaluation(gate, "invalidated", `ambiguous report: ${verdict.reason}`, manifest, digest);
  if (digest === null) return evaluation(gate, "invalidated", "the report cites no input manifest");
  if (manifest === null) return evaluation(gate, "invalidated", `the cited input manifest ${digest} does not exist`, null, digest);
  const changed = changedGateInputs(root, manifest);
  if (changed.length > 0) return evaluation(gate, "invalidated", `inputs changed since the gate was decided: ${changed.join(", ")}`, manifest, digest);
  if (verdict.decision === "pass" && gate === CLASS_QUALITY_GATE) {
    // Assurance the run's components could not own is carried by the quality gate.
    const unmet = assuranceUnmet(runDir);
    if (unmet.length > 0) return evaluation(gate, "failed", `no accepted ${unmet.join(", ")} assurance review for this run's components`, manifest, digest);
  }
  return evaluation(gate, verdict.decision === "pass" ? "passed" : "failed", `${REPORT_FORMATS[type].label}: ${verdict.verdict} (${verdict.detail})`, manifest, digest);
}

/**
 * Whether a gate record the evaluator wrote still holds, judged by the
 * evaluator from current evidence in the run the record belongs to: it passed,
 * and the same evidence (the same input manifest, for a report gate) passes
 * now. Null for a record the evaluator did not write (one that names the files
 * it read), which is judged by those files' digests.
 */
export function evaluatorRecordHolds(root: string, record: GateRecord): boolean | null {
  const manifest = record.digests?.["manifest"];
  const unannotated = record.digests === undefined || Object.keys(record.digests).length === 0;
  const [base, phase] = record.gate.split("@");
  const runDir = runDirOf(root, record.run_id);
  let e: GateEvaluation;
  if (manifest !== undefined && Object.prototype.hasOwnProperty.call(REPORT_GATES, record.gate)) {
    e = evaluateReportGate(root, record.run_id, record.gate);
    if (e.outcome === "passed" && e.manifest_digest !== null && e.manifest_digest !== manifest && !e.reason.startsWith("inherited from ")) return false;
  } else if (base === "d5" && phase !== undefined && (manifest !== undefined || unannotated)) e = teamApprovalGate(root, record.run_id, phase, record);
  else if (!unannotated) return null;
  else if (base === "d8") e = evaluateInitiativeClose(root, record.run_id);
  else if (base === "ops.first-run") e = evaluateOpsConsent(runDir, record.run_id);
  else return null;
  return record.outcome === "passed" && e.outcome === "passed";
}

/** The phases that composed a team for dispatch: they have a proposal under team-plan/. */
export function dispatchingPhases(runDir: string): string[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(path.join(runDir, "team-plan"));
  } catch {
    return [];
  }
  const phases = new Set<string>();
  for (const n of names) {
    const m = /^([a-z0-9][a-z0-9_-]*)\.proposal\..+\.(?:ya?ml|json)$/i.exec(n);
    if (m !== null) phases.add(m[1] as string);
  }
  return [...phases].sort();
}

function readYamlObject(p: string): Record<string, unknown> | null {
  const t = readText(p);
  if (t === null) return null;
  try {
    const v = parseYaml(t);
    return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Evaluate one phase's team approval. */
export function evaluateTeamApproval(runDir: string, runId: string, phase: string): GateEvaluation {
  const gate = gateInstanceId("d5", phase);
  const dir = path.join(runDir, "team-plan");
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    const origin = inheritedFrom(runDir, gate);
    return origin === null ? evaluation(gate, "missing", "no team plan") : inheritedEvaluation(origin, evaluateTeamApproval(originDir(runDir, origin), origin, phase));
  }
  const of = (kind: string): Record<string, unknown>[] =>
    names.filter((n) => n.startsWith(`${phase}.${kind}.`)).map((n) => readYamlObject(path.join(dir, n))).filter((o): o is Record<string, unknown> => o !== null);
  const proposals = of("proposal").sort((a, b) => Number(a["proposal_version"] ?? 0) - Number(b["proposal_version"] ?? 0));
  const decisions = of("decision").sort((a, b) => String(a["decided_at"] ?? "").localeCompare(String(b["decided_at"] ?? "")));
  const proposal = proposals.at(-1);
  const decision = decisions.at(-1);
  if (proposal === undefined) {
    const origin = inheritedFrom(runDir, gate);
    return origin === null ? evaluation(gate, "missing", `no team proposal for phase ${phase}`) : inheritedEvaluation(origin, evaluateTeamApproval(originDir(runDir, origin), origin, phase));
  }
  if (decision === undefined) return evaluation(gate, "missing", `no team decision for phase ${phase}`);
  if (decision["run_id"] !== runId) return evaluation(gate, "invalidated", `the team decision names run ${String(decision["run_id"])}`);
  if (decision["decision"] === "restructure") return evaluation(gate, "failed", "the latest team decision is restructure");
  const v = teamApprovalPort().dispatchGate(proposal, decision);
  return v.allowed ? evaluation(gate, "passed", v.reason) : evaluation(gate, "invalidated", v.reason);
}

/**
 * A phase's team approval as the run recorded it: evaluated from its team
 * plan, and, when its record carries the input manifest of what it approved
 * (the plan, the proposal and decision), held only while every
 * one of those inputs is unchanged.
 */
function teamApprovalGate(root: string, runId: string, phase: string, record?: GateRecord): GateEvaluation {
  const runDir = runDirOf(root, runId);
  const gate = gateInstanceId("d5", phase);
  const e = evaluateTeamApproval(runDir, runId, phase);
  const rec = record ?? decidingGateRecords(runDir).get(gate);
  const digest = rec?.digests?.["manifest"];
  if (rec === undefined || digest === undefined || e.outcome !== "passed") return e;
  const m = readGateManifest(runDirOf(root, rec.inherited_from?.run_id ?? rec.run_id), gate, digest);
  if (m === null) return evaluation(gate, "invalidated", `the approval's input manifest ${digest} does not exist`);
  const changed = changedGateInputs(root, m);
  if (changed.length > 0) return evaluation(gate, "invalidated", `inputs changed since the team was approved: ${changed.join(", ")}`, m, digest);
  return { ...e, manifest: m, manifest_digest: digest };
}

/** Evaluate the initiative close for a run attached to an initiative. */
export function evaluateInitiativeClose(root: string, runId: string): GateEvaluation {
  const manifest = readText(path.join(runDirOf(root, runId), "run.yaml")) ?? "";
  const initiative = readScalarField(manifest, "initiative_attachment");
  if (initiative === undefined || initiative === "null" || initiative === "") return evaluation("d8", "missing", "the run is not attached to an initiative");
  const loaded = loadInitiativeManifest(root, initiative);
  if (loaded === null) return evaluation("d8", "failed", `initiative ${initiative} has no readable manifest`);
  const verified = evaluateReportGate(root, runId, "verify-done").outcome === "passed";
  const result = d8CloseGate(buildD8Input(loaded.raw, verified).input);
  return result.canClose ? evaluation("d8", "passed", `initiative ${initiative} can close`) : evaluation("d8", "failed", `initiative ${initiative} close check: ${result.blockers.join("; ")}`);
}

/** Evaluate the operations first-run consent. */
export function evaluateOpsConsent(runDir: string, runId: string): GateEvaluation {
  const raw = readText(path.join(runDir, "ops", "first-run-consent.json"));
  if (raw === null) {
    const origin = inheritedFrom(runDir, "ops.first-run");
    return origin === null ? evaluation("ops.first-run", "missing", "no first-run consent record") : inheritedEvaluation(origin, evaluateOpsConsent(originDir(runDir, origin), origin));
  }
  try {
    const c = JSON.parse(raw) as Record<string, unknown>;
    if (c["schema_version"] !== "guild.ops_first_run_consent.v1") return evaluation("ops.first-run", "invalidated", "the consent record has an unknown schema");
    if (c["run_id"] !== runId) return evaluation("ops.first-run", "invalidated", "the consent record names another run");
    if (typeof c["consented_by"] !== "string" || c["consented_by"].trim() === "") return evaluation("ops.first-run", "invalidated", "the consent record names no one");
    return evaluation("ops.first-run", "passed", `consent by ${c["consented_by"]}`);
  } catch {
    return evaluation("ops.first-run", "invalidated", "the consent record is unreadable");
  }
}

function hasReceipts(runDir: string): boolean {
  try {
    return fs.readdirSync(path.join(runDir, "handoffs")).some((n) => n.endsWith(".md"));
  } catch {
    return false;
  }
}

function runClassGraph(root: string, runDir: string): WorkflowGraph | null {
  const klass = lastRoutingRecord(runDir)?.cursor_after.class;
  if (klass === undefined) return null;
  try {
    return loadClassGraph(klass as WorkflowClass, { cwd: root }).graph;
  } catch {
    return null;
  }
}

/** Every gate instance that applies to the run, evaluated from current evidence. */
export function evaluateApplicableGates(root: string, runId: string): GateEvaluation[] {
  const runDir = runDirOf(root, runId);
  const graph = runClassGraph(root, runDir);
  const has = (id: string): boolean => (graph?.nodes ?? []).some((n) => n.id === id);
  const out: GateEvaluation[] = [];
  // The phases that dispatched here, and the ones whose approval this run inherited.
  const inheritedPhases = [...decidingGateRecords(runDir).values()]
    .filter((r) => r.inherited_from !== undefined && r.gate.startsWith("d5@"))
    .map((r) => r.gate.slice("d5@".length));
  const phases = [...new Set([...dispatchingPhases(runDir), ...inheritedPhases])].sort();
  for (const phase of phases) out.push(teamApprovalGate(root, runId, phase));
  if (has("d5") && phases.length === 0) out.push(evaluation("d5", "missing", "no phase recorded a team approval"));
  const dispatched = hasReceipts(runDir);
  for (const gate of ["review", "verify-done"]) {
    const e = evaluateReportGate(root, runId, gate);
    if (dispatched || e.outcome !== "missing") out.push(e);
  }
  if (has("product.qa")) out.push(evaluateReportGate(root, runId, "product.qa"));
  if (has("d8")) {
    const e = evaluateInitiativeClose(root, runId);
    if (e.reason !== "the run is not attached to an initiative") out.push(e);
  }
  if (has("ops.first-run")) out.push(evaluateOpsConsent(runDir, runId));
  return out;
}

/**
 * The check before a complete decision, run under the run's lock: the gate
 * instances that apply and have not passed. Writes nothing.
 */
export const completionBlockers: CloseGateReconciler = ({ root, run_id }) =>
  evaluateApplicableGates(root, run_id)
    .filter((e) => e.outcome !== "passed")
    .map((e) => `${e.gate} (${e.outcome}: ${e.reason})`);

// ── Recording ───────────────────────────────────────────────────────────────

const RUN_YAML_OUTCOME: Record<GateOutcomeValue, string> = { passed: "pass", failed: "fail", invalidated: "invalidated" };

/**
 * Record one gate outcome: a gate record in the journal and the run.yaml
 * mirror. The checkpoint is the manifest's, else the instance's earlier
 * record's, else the current routing record's. The caller holds the run lock.
 */
export function recordGateOutcome(root: string, runId: string, e: GateEvaluation & { outcome: GateOutcomeValue }, previous: GateRecord | undefined): GateRecord {
  const runDir = runDirOf(root, runId);
  const checkpoint = e.manifest?.checkpoint.routing_seq ?? previous?.checkpoint ?? currentRoutingSeq(runDir) ?? 0;
  const digests: Record<string, string> = {};
  if (e.manifest_digest !== null) digests["manifest"] = e.manifest_digest;
  for (const i of e.manifest?.inputs ?? []) digests[i.ref] = i.digest ?? "absent";
  const record = appendGateRecord(runDir, {
    run_id: runId,
    gate: e.gate,
    outcome: e.outcome,
    checkpoint,
    ...(Object.keys(digests).length > 0 ? { digests } : {}),
    reason: e.reason,
  });
  appendGateOutcome(
    {
      readFile: readText,
      writeFile: (p, c) => guardRunWrite(p, () => fs.writeFileSync(p, c, "utf8")),
    },
    root,
    runId,
    e.gate,
    { posture: "required", outcome: RUN_YAML_OUTCOME[e.outcome], codex_review: "n/a", inputs: e.manifest_digest, checkpoint },
  );
  return record;
}

function differs(e: GateEvaluation, prev: GateRecord | undefined): boolean {
  if (prev === undefined) return true;
  return prev.outcome !== e.outcome || (prev.digests?.["manifest"] ?? null) !== e.manifest_digest;
}

/** Every gate instance with evidence or a record, evaluated from current evidence. */
function evaluateRecordedOrEvident(root: string, runId: string): GateEvaluation[] {
  const runDir = runDirOf(root, runId);
  const recorded = decidingGateRecords(runDir);
  const byGate = new Map(evaluateApplicableGates(root, runId).map((e) => [e.gate, e]));
  for (const gate of Object.keys(REPORT_GATES)) if (!byGate.has(gate)) byGate.set(gate, evaluateReportGate(root, runId, gate));
  for (const gate of recorded.keys()) {
    if (byGate.has(gate)) continue;
    const [base, phase] = gate.split("@");
    if (base === "d5" && phase !== undefined) byGate.set(gate, teamApprovalGate(root, runId, phase));
    else if (base === "d8") byGate.set(gate, evaluateInitiativeClose(root, runId));
    else if (base === "ops.first-run") byGate.set(gate, evaluateOpsConsent(runDir, runId));
  }
  const out: GateEvaluation[] = [];
  for (const e of byGate.values()) {
    if (e.outcome !== "missing") out.push(e);
    else if (recorded.has(e.gate)) out.push({ ...e, outcome: "invalidated", reason: `evidence gone: ${e.reason}` });
  }
  return out;
}

/**
 * The close's gate reconciliation, run under the run's lock after the close's
 * admission checks and before its commit point. A marked run's every gate
 * with evidence or a record is evaluated from current bytes; each outcome
 * that is missing or differs from the recorded one is recorded. Returns the
 * instances that failed or were invalidated. An unmarked run keeps its
 * recorded outcomes.
 */
export const reconcileRunGates: CloseGateReconciler = ({ root, run_id, run_dir }) => {
  if (!isMarkedRun(run_dir)) return [];
  const recorded = decidingGateRecords(run_dir);
  const blocked: string[] = [];
  for (const e of evaluateRecordedOrEvident(root, run_id)) {
    if (e.outcome === "missing") continue;
    const settled = e as GateEvaluation & { outcome: GateOutcomeValue };
    if (differs(e, recorded.get(e.gate))) recordGateOutcome(root, run_id, settled, recorded.get(e.gate));
    if (e.outcome !== "passed") blocked.push(e.gate);
  }
  return blocked.sort();
};

/**
 * The post-write handler's recording of one report gate, from the report's
 * current bytes. Records when the outcome is missing or differs. The caller
 * holds the run's write authority. Returns the recorded outcome, or null when
 * nothing was recorded.
 */
export function recordReportGate(root: string, runId: string, gate: string): GateOutcomeValue | null {
  const runDir = runDirOf(root, runId);
  const recorded = decidingGateRecords(runDir).get(gate);
  let e = evaluateReportGate(root, runId, gate);
  if (e.outcome === "missing") {
    if (recorded === undefined) return null;
    e = { ...e, outcome: "invalidated", reason: "the report was removed" };
  }
  const settled = e as GateEvaluation & { outcome: GateOutcomeValue };
  if (differs(e, recorded)) recordGateOutcome(root, runId, settled, recorded);
  return settled.outcome;
}

/**
 * A run whose journal ends at the end node with no close record yet and a gate
 * that does not hold is completion blocked: the gates, or null when it is not.
 */
export function completionBlockedGates(runDir: string): string[] | null {
  if (!isMarkedRun(runDir) || !journalEndsAtEnd(runDir) || fs.existsSync(path.join(runDir, "provenance.json"))) return null;
  const failing = [...decidingGateRecords(runDir).values()].filter((r) => r.outcome !== "passed").map((r) => r.gate);
  return failing.length > 0 ? failing.sort() : null;
}

/** The plan slug a phase's latest proposal names through its plan_ref, before the run has lane state. */
function proposalPlanSlug(runDir: string, phase: string): string | null {
  let names: string[] = [];
  try {
    names = fs.readdirSync(path.join(runDir, "team-plan")).filter((n) => n.startsWith(`${phase}.proposal.`));
  } catch {
    return null;
  }
  const proposal = names
    .map((n) => readYamlObject(path.join(runDir, "team-plan", n)))
    .filter((o): o is Record<string, unknown> => o !== null)
    .sort((a, b) => Number(a["proposal_version"] ?? 0) - Number(b["proposal_version"] ?? 0))
    .at(-1);
  const ref = proposal?.["plan_ref"] as { path?: unknown } | undefined;
  if (typeof ref?.path !== "string") return null;
  const base = path.posix.basename(ref.path);
  return base.endsWith(".md") ? base.slice(0, -".md".length) : null;
}

/**
 * The team decision's recording of one phase's approval: the input manifest of
 * what was approved (the plan, the phase's proposal and decision) is written
 * into the run, and the approval's outcome recorded with
 * it at the current routing record. Editing any of those inputs afterwards
 * leaves the approval invalidated until the team is approved again. The caller
 * holds the run's write authority. Returns the recorded outcome, or null when
 * the run is unmarked or the phase has no decision.
 */
export function recordTeamApproval(root: string, runId: string, phase: string): GateOutcomeValue | null {
  const runDir = runDirOf(root, runId);
  if (!isMarkedRun(runDir)) return null;
  const gate = gateInstanceId("d5", phase);
  const e = evaluateTeamApproval(runDir, runId, phase);
  if (e.outcome === "missing") return null;
  const m = buildGateManifest(root, runId, gate, { slug: runPlanSlug(root, runId) ?? proposalPlanSlug(runDir, phase), checkpoint: currentRoutingSeq(runDir) });
  const { digest } = writeGateManifest(runDir, m);
  const recorded = decidingGateRecords(runDir).get(gate);
  const settled = { ...e, manifest: m, manifest_digest: digest } as GateEvaluation & { outcome: GateOutcomeValue };
  if (differs(settled, recorded)) recordGateOutcome(root, runId, settled, recorded);
  return settled.outcome;
}
