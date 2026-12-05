/**
 * workflow-dispatch.ts — a class-graph node runs the component it names.
 *
 * When the cursor sits on a node whose overlay names a component, the phase
 * dispatch gate compiles that component in node-attached mode for the phase's
 * approved team and admits it: the stored composition must equal a fresh one
 * (component, team, plan, QA policy and the merged class graph around the node)
 * and the team decision must approve the exact proposal. Admission runs again
 * before every step, so a roster or overlay change after approval refuses the
 * next dispatch until the phase is recomposed and approved again.
 *
 * Position inside the component is the invocation state keyed by run, node and
 * activation: the sequence of the routing record that entered the node (the
 * journal's first record for an entry node). A restart finds the same record
 * and resumes the same activation at the same step; a second entry is a new
 * activation with fresh state. Steps hand work to each other by receipts; each
 * receipt carries its activation, and the identities that authored it are
 * recorded per lane so a reviewer is checked against them across components,
 * activations and continued runs. The component leaves the node only through
 * its exit outcome, routed on the node's own edge.
 *
 * A continuation (a new run naming a parked one) reaching the node carries the
 * parked run's latest activation when the component and its projection are
 * unchanged: completed steps by receipt, loop rounds spent, the in-flight step
 * started again. A changed component starts from its first step.
 *
 * Assurance a node-attached component cannot own is carried by the class's
 * quality gate: leaving `product.qa` is refused until every such kind has an
 * accepted, independent review. A class with no quality gate records the
 * obligation as not applicable.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { guardRunWrite, listRunDirs, locateRunDir } from "../state";
import type { TeamDecisionV1 } from "../teams";
import {
  CLASS_QUALITY_GATE,
  composePhase,
  phaseBinding,
  phaseDispatchGate,
  type PhaseCompositionInput,
  type PhaseCompositionV1,
  type PlanRef,
  type QaPolicyKind,
} from "./phase-composition";
import { readRunMeta } from "./run-meta";
import { lastRoutingRecord, nodeActivation, routeJournaled, type JournaledRouteResult } from "./transition-journal";
import {
  componentExitOutcome,
  loadComponentRegistry,
  nodeComponentRef,
  type ComponentAttachment,
  type CompileManifest,
  type ComponentRef,
  type ProjectionNode,
  type WorkflowComponentRegistry,
  type WorkflowProjectionV2,
} from "./workflow-component-compiler";
import { WORKFLOW_CLASSES, type WorkflowClass, type WorkflowGraph } from "./workflow-graph-overlay";
import {
  INVOCATION_COMPONENTS_DIR,
  beginRound,
  beginStep,
  completeRound,
  completeStep,
  initContinuedInvocationState,
  initInvocationState,
  invocationIdFor,
  loadInvocationState,
  openInvocation,
  positionDirName,
  readPositionState,
  replanInvocationState,
  type InvocationBasis,
  type InvocationStateV1,
  type StatePosition,
  type StepRecord,
  type StoreContext,
} from "./workflow-invocation-state";
import { readWorkflowCursor, type WorkflowCursor } from "./workflow-router";

export const COMPONENT_ATTACHMENT_RECORD_SCHEMA = "guild.component_attachment.v1" as const;
export const AUTHORSHIP_RECORD_SCHEMA = "guild.authorship.v1" as const;
export const ASSURANCE_ACCEPTANCE_SCHEMA = "guild.assurance_acceptance.v1" as const;
export const LANE_DELIVERY_SCHEMA = "guild.lane_delivery.v1" as const;

export const ATTACHMENT_RECORD_FILE = "attachment.json" as const;
export const AUTHORSHIP_FILE = "authorship.jsonl" as const;
export const ASSURANCE_DIR = "assurance" as const;
export const DELIVERY_DIR = "deliveries" as const;

/** Effects whose participants author the subject; review and gate effects judge it. */
const AUTHOR_EFFECTS: ReadonlySet<string> = new Set(["write", "privileged_operation", "release"]);
const JUDGE_EFFECTS: ReadonlySet<string> = new Set(["review", "gate"]);
/** A lane context delivered at subagent start is bounded by the specialist bundle cap (KTD45). */
export const LANE_DELIVERY_MAX_BYTES = 6 * 1024;

const SAFE = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,159}$/;

// ---------------------------------------------------------------- inputs

/** The phase inputs a node-attached component is admitted on. */
export interface ComponentPhaseInputs {
  phase: string;
  /** The current team proposal, stamped with the phase binding. */
  proposal: unknown;
  plan: PlanRef;
  qa_policy: unknown;
  /** The team decision over the proposal, or null. */
  decision: TeamDecisionV1 | null | undefined;
  /** The composition recorded when the phase was approved. */
  approved: unknown;
  workflow?: { source_id: string; id: string };
}

export interface ComponentRunContext {
  /** Project root. */
  root: string;
  runDir: string;
  run_id: string;
  /** The merged class graph loader (workspace and project overlays). */
  loadGraph: (klass: WorkflowClass) => WorkflowGraph;
  registry: WorkflowComponentRegistry;
  phase: ComponentPhaseInputs;
}

export class ComponentDispatchError extends Error {
  constructor(readonly code: ComponentRefusal, detail: string) {
    super(`${code}: ${detail}`);
    this.name = "ComponentDispatchError";
  }
}

export type ComponentRefusal =
  | "no-cursor"
  | "no-component"
  | "not-journaled"
  | "dispatch-refused"
  | "compose-failed"
  | "state-refused"
  | "not-next-step"
  | "participant-not-eligible"
  | "reviewer-is-author"
  | "receipt-missing"
  | "component-in-progress"
  | "assurance-missing"
  | "invalid-input";

function refuse(code: ComponentRefusal, detail: string): never {
  throw new ComponentDispatchError(code, detail);
}

// ---------------------------------------------------------------- hashing / io

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v !== null && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}
const sha = (v: string | Buffer): string => `sha256:${crypto.createHash("sha256").update(v).digest("hex")}`;

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function writeRunFile(file: string, bytes: string, flag: "w" | "wx" = "w"): void {
  guardRunWrite(file, () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (flag === "wx") {
      fs.writeFileSync(file, bytes, { encoding: "utf8", flag: "wx" });
      return;
    }
    const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(tmp, bytes, "utf8");
    fs.renameSync(tmp, file);
  });
}

function appendRunLine(file: string, record: unknown): void {
  guardRunWrite(file, () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(record) + "\n", "utf8");
  });
}

// ---------------------------------------------------------------- composition

/** The workflow identity a node-attached composition is compiled under. */
export function attachedWorkflowId(klass: WorkflowClass, nodeId: string): { source_id: string; id: string } {
  return { source_id: "project", id: `${klass}.${nodeId}`.replace(/[^A-Za-z0-9._:-]/g, "-") };
}

export interface AttachedPhaseRequest {
  phase: string;
  class: WorkflowClass;
  graph: WorkflowGraph;
  node_id: string;
  proposal: unknown;
  plan: PlanRef;
  qa_policy: unknown;
  workflow?: { source_id: string; id: string };
}

/** The phase composition input for the component a class-graph node names. */
export function attachedPhaseInput(req: AttachedPhaseRequest): PhaseCompositionInput {
  const node = (req.graph.nodes ?? []).find((n) => n?.id === req.node_id);
  const ref = nodeComponentRef(node);
  if (!ref) refuse("no-component", `node '${req.node_id}' of '${req.class}' names no component`);
  return {
    phase: req.phase,
    class: req.class,
    workflow: req.workflow ?? attachedWorkflowId(req.class, req.node_id),
    root: ref,
    proposal: req.proposal,
    plan: req.plan,
    qa_policy: req.qa_policy,
    attachment: { graph: req.graph, node_id: req.node_id },
  };
}

/**
 * The `plan_ref` and `provenance` the phase proposal must carry before it is
 * approved: the binding covers the component, the plan, the QA policy and the
 * attachment (class, node and the merged class graph's hash).
 */
export function bindAttachedPhase(registry: WorkflowComponentRegistry, req: AttachedPhaseRequest): ReturnType<typeof phaseBinding> {
  return phaseBinding(registry, attachedPhaseInput(req));
}

/** Compose the node-attached phase: the composition to record at approval. */
export function composeAttachedPhase(registry: WorkflowComponentRegistry, req: AttachedPhaseRequest): ReturnType<typeof composePhase> {
  return composePhase(registry, attachedPhaseInput(req));
}

// ---------------------------------------------------------------- admission

/** The cursor of a run: the journal's last routing record, else the cursor file. */
export function runCursor(runDir: string): WorkflowCursor | null {
  return lastRoutingRecord(runDir)?.cursor_after ?? readWorkflowCursor(runDir);
}

export interface ComponentAdmission {
  cursor: WorkflowCursor;
  graph: WorkflowGraph;
  position: StatePosition;
  attachment: ComponentAttachment;
  composition: PhaseCompositionV1;
  execution: WorkflowProjectionV2;
  manifest: CompileManifest;
  basis: InvocationBasis;
}

/** The component the run's cursor node names, or null. */
export function componentAtCursor(runDir: string, loadGraph: (k: WorkflowClass) => WorkflowGraph): { cursor: WorkflowCursor; graph: WorkflowGraph; ref: ComponentRef } | null {
  const cursor = runCursor(runDir);
  if (!cursor) return null;
  const graph = loadGraph(cursor.class);
  const ref = nodeComponentRef((graph.nodes ?? []).find((n) => n?.id === cursor.node_id));
  return ref ? { cursor, graph, ref } : null;
}

/**
 * Admit the component at the cursor for dispatch: the phase dispatch gate
 * recomposes from current sources (component at both levels, team, plan, QA
 * policy and the merged class graph) and requires the stored composition to
 * equal it and the team decision to approve the exact proposal.
 */
export function admitComponent(ctx: ComponentRunContext): ComponentAdmission {
  const at = componentAtCursor(ctx.runDir, ctx.loadGraph);
  if (!at) {
    const c = runCursor(ctx.runDir);
    if (!c) refuse("no-cursor", "the run has no workflow cursor; bind a class first");
    refuse("no-component", `node '${c.node_id}' names no component`);
  }
  const activation = nodeActivation(ctx.runDir, at.cursor.node_id);
  if (activation === null) refuse("not-journaled", "a component runs only in a journaled run, whose routing record names the activation");
  const input = attachedPhaseInput({
    phase: ctx.phase.phase,
    class: at.cursor.class,
    graph: at.graph,
    node_id: at.cursor.node_id,
    proposal: ctx.phase.proposal,
    plan: ctx.phase.plan,
    qa_policy: ctx.phase.qa_policy,
    ...(ctx.phase.workflow ? { workflow: ctx.phase.workflow } : {}),
  });
  const verdict = phaseDispatchGate(ctx.registry, input, ctx.phase.approved, ctx.phase.decision);
  if (!verdict.allowed) refuse("dispatch-refused", verdict.reason ?? "phase dispatch gate refused");
  const composed = composePhase(ctx.registry, input);
  if (!composed.ok || !composed.composition.attachment) {
    refuse("compose-failed", composed.ok ? "composition carries no attachment" : composed.violations.map((v) => `${v.rule}: ${v.detail}`).join("; "));
  }
  return {
    cursor: at.cursor,
    graph: at.graph,
    position: { node_id: at.cursor.node_id, activation },
    attachment: composed.composition.attachment,
    composition: composed.composition,
    execution: composed.projection,
    manifest: composed.manifest,
    basis: { projection: composed.projection, manifest: composed.manifest },
  };
}

function storeCtx(ctx: Pick<ComponentRunContext, "root" | "runDir" | "run_id">, position: StatePosition): StoreContext {
  return { root: ctx.root, runDir: ctx.runDir, run_id: ctx.run_id, position };
}

function positionDir(runDir: string, position: StatePosition): string {
  return path.join(runDir, INVOCATION_COMPONENTS_DIR, positionDirName(position));
}

/** Every activation of `nodeId` a run holds component state for, ascending. */
export function nodeActivations(runDir: string, nodeId: string): number[] {
  const prefix = `${nodeId.replace(/:/g, "_")}@`;
  let names: string[];
  try {
    names = fs.readdirSync(path.join(runDir, INVOCATION_COMPONENTS_DIR));
  } catch {
    return [];
  }
  return names
    .filter((n) => n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length)))
    .map((n) => Number(n.slice(prefix.length)))
    .sort((a, b) => a - b);
}

// ---------------------------------------------------------------- position interpreter

export type ComponentAction =
  | { kind: "open-loop"; loop_id: string; parent: { invocation_id: string; round: number } | null }
  | { kind: "begin-round"; invocation_id: string; round: number }
  | { kind: "begin-step"; node_id: string; iteration: string; effect: string; role: string }
  | { kind: "resume-step"; node_id: string; iteration: string; effect: string; role: string }
  | { kind: "complete-round"; invocation_id: string; round: number }
  | { kind: "blocked"; invocation_id: string; detail: string }
  | { kind: "exit"; outcome: string };

/**
 * What the component does next, from its verified state alone. Deterministic
 * for the same bytes, so a restart reads the same step.
 */
export function nextComponentAction(state: InvocationStateV1, projection: WorkflowProjectionV2, manifest: CompileManifest, exit: string): ComponentAction {
  const byId = new Map(projection.nodes.map((n) => [n.id, n] as [string, ProjectionNode]));
  const nextOf = new Map(projection.edges.filter((e) => e.on === "next").map((e) => [e.from, e.to] as [string, string]));
  const loops = state.basis.loops;
  const sizeOf = (id: string) => loops.find((l) => l.id === id)!.body.length;
  const steps = state.steps ?? [];
  type Frame = { loop: string; exit: string; inv: string; round: number };
  const ctxStack: Frame[] = [];
  let cur: string | undefined = projection.entry;
  let guard = 0;
  while (cur !== undefined) {
    if (++guard > 10_000) return { kind: "blocked", invocation_id: "", detail: "position walk did not terminate" };
    // Loops entered at this node, outer first.
    const entering = loops.filter((l) => l.entry === cur && !ctxStack.some((f) => f.loop === l.id)).sort((a, b) => sizeOf(b.id) - sizeOf(a.id));
    let skipped = false;
    for (const l of entering) {
      const top = ctxStack[ctxStack.length - 1];
      const parent = top ? { invocation_id: top.inv, round: top.round } : null;
      const id = invocationIdFor(l.id, parent);
      const inv = state.invocations.find((i) => i.id === id);
      if (!inv) return { kind: "open-loop", loop_id: l.id, parent };
      if (inv.state === "accepted") {
        cur = nextOf.get(l.exit);
        skipped = true;
        break;
      }
      if (inv.state === "blocked" || inv.state === "cancelled") return { kind: "blocked", invocation_id: inv.id, detail: `loop ${l.id} is ${inv.state}` };
      const last = inv.rounds[inv.rounds.length - 1];
      if (!last || last.status === "completed") return { kind: "begin-round", invocation_id: inv.id, round: inv.rounds.length + 1 };
      ctxStack.push({ loop: l.id, exit: l.exit, inv: inv.id, round: last.round });
    }
    if (skipped) continue;
    const node = byId.get(cur!);
    if (!node) return { kind: "blocked", invocation_id: "", detail: `step ${String(cur)} is not in the component` };
    const iteration = ctxStack.map((f) => `${f.inv}#${f.round}`).join("/");
    const step = steps.find((s) => s.node_id === cur && s.iteration === iteration);
    if (!step) return { kind: "begin-step", node_id: node.id, iteration, effect: node.effect, role: node.role };
    if (step.status === "started") return { kind: "resume-step", node_id: node.id, iteration, effect: node.effect, role: node.role };
    let leftLoop = false;
    while (ctxStack.length && ctxStack[ctxStack.length - 1]!.exit === cur) {
      const f = ctxStack[ctxStack.length - 1]!;
      const inv = state.invocations.find((i) => i.id === f.inv)!;
      const round = inv.rounds[f.round - 1];
      if (round && round.status === "started") return { kind: "complete-round", invocation_id: inv.id, round: f.round };
      if (inv.state === "blocked" || inv.state === "cancelled") return { kind: "blocked", invocation_id: inv.id, detail: `loop ${f.loop} is ${inv.state}` };
      if (inv.state === "active") return { kind: "begin-round", invocation_id: inv.id, round: inv.rounds.length + 1 };
      ctxStack.pop();
      leftLoop = true;
    }
    void leftLoop;
    cur = nextOf.get(cur!);
  }
  void manifest;
  return { kind: "exit", outcome: exit };
}

function subjectHash(ctx: Pick<ComponentRunContext, "run_id">, position: StatePosition, loopId: string): string {
  return sha(canonical({ run: ctx.run_id, node: position.node_id, activation: position.activation, loop: loopId }));
}

function must<T>(r: { ok: true; value: T } | { ok: false; rule: string; detail: string }): T {
  if (!r.ok) refuse("state-refused", `${r.rule}: ${r.detail}`);
  return r.value;
}

// ---------------------------------------------------------------- continuation

/** The parked run a run continues, located live or archived. */
function parkedRunOf(root: string, runDir: string): { run_id: string; dir: string } | null {
  const id = readRunMeta(runDir)?.continues ?? null;
  if (id === null) return null;
  const loc = locateRunDir(root, id);
  return loc ? { run_id: id, dir: loc.dir } : null;
}

/** The run, then every run it continues, nearest first. */
export function runLineage(root: string, runDir: string, runId: string): Array<{ run_id: string; dir: string }> {
  const out = [{ run_id: runId, dir: runDir }];
  const seen = new Set([runId]);
  let at = runDir;
  for (let i = 0; i < 64; i++) {
    const p = parkedRunOf(root, at);
    if (!p || seen.has(p.run_id)) break;
    out.push(p);
    seen.add(p.run_id);
    at = p.dir;
  }
  return out;
}

function receiptCurrent(root: string, s: StepRecord): boolean {
  if (s.receipt === null) return true;
  try {
    return sha(fs.readFileSync(path.resolve(root, s.receipt.path))) === s.receipt.sha256;
  } catch {
    return false;
  }
}

export interface CarryResult {
  carried: boolean;
  from: { run_id: string; activation: number } | null;
  reason: string;
}

/**
 * A continuation's first entry into the node: carry the parked run's latest
 * activation of it when the component id, version and compiled projection are
 * unchanged, else start from the first step.
 */
function initPosition(ctx: ComponentRunContext, adm: ComponentAdmission): CarryResult {
  const sctx = storeCtx(ctx, adm.position);
  const fresh = (reason: string): CarryResult => {
    must(initInvocationState(sctx, adm.basis));
    return { carried: false, from: null, reason };
  };
  const earlier = nodeActivations(ctx.runDir, adm.position.node_id).filter((a) => a !== adm.position.activation);
  if (earlier.length) return fresh("a later entry into the node starts a new activation");
  const parked = parkedRunOf(ctx.root, ctx.runDir);
  if (!parked) return fresh("the run continues no parked run");
  const acts = nodeActivations(parked.dir, adm.position.node_id);
  const last = acts[acts.length - 1];
  if (last === undefined) return fresh(`the parked run never entered ${adm.position.node_id}`);
  const from = { run_id: parked.run_id, activation: last };
  const prior = readPositionState({ root: ctx.root, runDir: parked.dir, run_id: parked.run_id, position: { node_id: adm.position.node_id, activation: last } });
  if (!prior.ok || prior.value === null) return fresh(`the parked state cannot be read${prior.ok ? "" : `: ${prior.detail}`}`);
  const p = prior.value;
  if (p.basis.definition_hash !== adm.execution.definition_hash || p.basis.expanded_hash !== adm.execution.expanded_hash) {
    return fresh(`the component changed since ${parked.run_id} (projection ${p.basis.expanded_hash} → ${adm.execution.expanded_hash})`);
  }
  const steps = (p.steps ?? []).filter((s) => s.status === "completed" && receiptCurrent(ctx.root, s));
  must(initContinuedInvocationState(sctx, adm.basis, { from, steps, invocations: p.invocations, stack: p.stack }));
  return { carried: true, from, reason: `carried from ${parked.run_id} activation ${last}` };
}

// ---------------------------------------------------------------- attachment record

export interface AttachmentRecord {
  schema_version: typeof COMPONENT_ATTACHMENT_RECORD_SCHEMA;
  run_id: string;
  phase: string;
  position: StatePosition;
  attachment: ComponentAttachment;
  composition_hash: string;
  definition_hash: string;
  expanded_hash: string;
  qa_obligations: PhaseCompositionV1["qa_obligations"];
  carry: CarryResult;
}

function writeAttachmentRecord(ctx: ComponentRunContext, adm: ComponentAdmission, carry: CarryResult): AttachmentRecord {
  const rec: AttachmentRecord = {
    schema_version: COMPONENT_ATTACHMENT_RECORD_SCHEMA,
    run_id: ctx.run_id,
    phase: ctx.phase.phase,
    position: adm.position,
    attachment: adm.attachment,
    composition_hash: adm.composition.composition_hash,
    definition_hash: adm.execution.definition_hash,
    expanded_hash: adm.execution.expanded_hash,
    qa_obligations: adm.composition.qa_obligations,
    carry,
  };
  writeRunFile(path.join(positionDir(ctx.runDir, adm.position), ATTACHMENT_RECORD_FILE), JSON.stringify(rec, null, 2) + "\n");
  return rec;
}

/** Every attachment record a run holds, by activation. */
export function readAttachmentRecords(runDir: string): AttachmentRecord[] {
  let names: string[];
  try {
    names = fs.readdirSync(path.join(runDir, INVOCATION_COMPONENTS_DIR)).sort();
  } catch {
    return [];
  }
  const out: AttachmentRecord[] = [];
  for (const n of names) {
    const r = readJson(path.join(runDir, INVOCATION_COMPONENTS_DIR, n, ATTACHMENT_RECORD_FILE)) as AttachmentRecord | null;
    if (r && r.schema_version === COMPONENT_ATTACHMENT_RECORD_SCHEMA) out.push(r);
  }
  return out.sort((a, b) => a.position.activation - b.position.activation);
}

// ---------------------------------------------------------------- runtime

export interface ComponentStatus {
  admission: ComponentAdmission;
  state: InvocationStateV1;
  next: ComponentAction;
  carry: CarryResult | null;
}

/**
 * Enter (or, after a restart, resume) the component at the cursor: admit it,
 * find or create its state for this activation, perform loop bookkeeping, and
 * return the next step.
 */
export function enterComponent(ctx: ComponentRunContext): ComponentStatus {
  const adm = admitComponent(ctx);
  const sctx = storeCtx(ctx, adm.position);
  let carry: CarryResult | null = null;
  const existing = readPositionState(sctx);
  if (!existing.ok) refuse("state-refused", `${existing.rule}: ${existing.detail}`);
  if (existing.value === null) {
    carry = initPosition(ctx, adm);
    writeAttachmentRecord(ctx, adm, carry);
  } else if (existing.value.basis.definition_hash !== adm.execution.definition_hash || existing.value.basis.expanded_hash !== adm.execution.expanded_hash) {
    // The phase was recomposed and approved again over a changed component: the
    // approval is the explicit replan, and the changed component starts over.
    must(replanInvocationState(sctx, adm.basis, { reason: `approved composition ${adm.composition.composition_hash} changed the component (${existing.value.basis.expanded_hash} -> ${adm.execution.expanded_hash})` }));
    carry = { carried: false, from: null, reason: "the component changed under a new approval; it starts from its first step" };
    writeAttachmentRecord(ctx, adm, carry);
  }
  for (let i = 0; i < 64; i++) {
    const state = must(loadInvocationState(sctx, adm.basis));
    const next = nextComponentAction(state, adm.execution, adm.manifest, adm.attachment.exit);
    if (next.kind === "open-loop") {
      must(openInvocation(sctx, adm.basis, { loop_id: next.loop_id, subject_hash: subjectHash(ctx, adm.position, next.loop_id), ...(next.parent ? { parent: next.parent } : {}) }));
      continue;
    }
    if (next.kind === "begin-round") {
      must(beginRound(sctx, adm.basis, { invocation_id: next.invocation_id, expected_round: next.round }));
      continue;
    }
    return { admission: adm, state, next, carry };
  }
  refuse("state-refused", "loop bookkeeping did not settle");
}

export interface BeginStepInput {
  node_id: string;
  iteration: string;
  /** The participant the step is dispatched to. */
  participant: string;
  /** For a review or gate step: the lanes it judges. */
  subjects?: string[];
  /** Stage this context bundle (root-relative) for the worker's start. */
  delivery?: { agent: string; lane_id: string; bundle: string };
}

/**
 * Dispatch one step: admission and currency again, the step must be the next
 * one, the participant eligible for it, and a reviewer independent of every
 * author of what it judges. The step is recorded started before the worker runs.
 */
export function beginComponentStep(ctx: ComponentRunContext, input: BeginStepInput): ComponentStatus {
  const st = enterComponent(ctx);
  const next = st.next;
  if ((next.kind !== "begin-step" && next.kind !== "resume-step") || next.node_id !== input.node_id || next.iteration !== input.iteration) {
    refuse("not-next-step", `the component's next action is ${canonical(next)}, not step ${input.node_id}`);
  }
  const obligation = st.admission.composition.role_obligations.flatMap((r) => r.nodes).find((n) => n.node_id === input.node_id);
  if (!obligation || !obligation.eligible.includes(input.participant)) {
    refuse("participant-not-eligible", `${input.participant} is not eligible for step ${input.node_id} (eligible: ${obligation?.eligible.join(", ") ?? "none"})`);
  }
  if (JUDGE_EFFECTS.has(next.effect)) {
    const conflict = reviewerConflicts(ctx.root, ctx.runDir, ctx.run_id, input.participant, input.subjects ?? []);
    if (conflict.length) refuse("reviewer-is-author", `${input.participant} authored ${conflict.map((c) => `${c.lane} (${c.run_id} ${c.node}@${c.activation})`).join(", ")}; a reviewer cannot judge its own work`);
  }
  if (next.kind === "begin-step") must(beginStep(storeCtx(ctx, st.admission.position), st.admission.basis, { node_id: input.node_id, iteration: input.iteration }));
  if (input.delivery) stageLaneDelivery(ctx.runDir, { ...input.delivery, run_id: ctx.run_id });
  return enterComponent(ctx);
}

export interface CompleteStepInput {
  node_id: string;
  iteration: string;
  outcome: string;
  /** Root-relative handoff receipt the step produced. */
  receipt: string;
  /** The lane the receipt belongs to. */
  lane: string;
  /** Who wrote it. */
  authors: string[];
}

/** Record the in-flight step complete with its receipt; authorship is recorded for authoring effects. */
export function completeComponentStep(ctx: ComponentRunContext, input: CompleteStepInput): ComponentStatus {
  const st = enterComponent(ctx);
  const next = st.next;
  if (next.kind !== "resume-step" || next.node_id !== input.node_id || next.iteration !== input.iteration) {
    refuse("not-next-step", `step ${input.node_id} is not in flight (next: ${canonical(next)})`);
  }
  if (!SAFE.test(input.lane) || !input.authors.length || !input.authors.every((a) => SAFE.test(a))) refuse("invalid-input", "lane and authors must be ids");
  const abs = path.resolve(ctx.root, input.receipt);
  const rel = path.relative(ctx.root, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) refuse("invalid-input", `receipt ${input.receipt} is outside the project`);
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(abs);
  } catch {
    refuse("receipt-missing", `receipt ${input.receipt} does not exist`);
  }
  const receipt = { path: rel.split(path.sep).join("/"), sha256: sha(bytes) };
  must(completeStep(storeCtx(ctx, st.admission.position), st.admission.basis, { node_id: input.node_id, iteration: input.iteration, outcome: input.outcome, receipt }));
  appendRunLine(path.join(ctx.runDir, AUTHORSHIP_FILE), {
    schema_version: AUTHORSHIP_RECORD_SCHEMA,
    run_id: ctx.run_id,
    lane: input.lane,
    receipt,
    authors: [...new Set(input.authors)].sort(),
    authoring: AUTHOR_EFFECTS.has(next.effect),
    effect: next.effect,
    node: st.admission.position.node_id,
    activation: st.admission.position.activation,
    step: input.node_id,
    iteration: input.iteration,
    component: st.admission.attachment.component,
    recorded_at: new Date().toISOString(),
  });
  return enterComponent(ctx);
}

/** Record the in-flight loop round's result. */
export function completeComponentRound(ctx: ComponentRunContext, input: { outcome: string; unresolved_questions?: string[]; obligations_accepted?: boolean }): ComponentStatus {
  const st = enterComponent(ctx);
  if (st.next.kind !== "complete-round") refuse("not-next-step", `no loop round awaits completion (next: ${canonical(st.next)})`);
  must(completeRound(storeCtx(ctx, st.admission.position), st.admission.basis, {
    invocation_id: st.next.invocation_id,
    round: st.next.round,
    outcome: input.outcome,
    unresolved_questions: input.unresolved_questions ?? [],
    evidence: [],
    ...(input.obligations_accepted !== undefined ? { obligations_accepted: input.obligations_accepted } : {}),
  }));
  return enterComponent(ctx);
}

/**
 * Leave the node through the component's exit: the exit outcome is routed on
 * the node's own edge through the run's transition journal.
 */
export function exitComponent(ctx: ComponentRunContext): JournaledRouteResult {
  const st = enterComponent(ctx);
  if (st.next.kind !== "exit") refuse("component-in-progress", `the component has not finished (next: ${canonical(st.next)})`);
  return routeJournaled(ctx.runDir, {
    root: ctx.root,
    decision: { outcome: st.next.outcome, node_id: st.admission.position.node_id, reason: `component ${st.admission.attachment.component.id}@${st.admission.attachment.component.version} exited` },
    loadGraph: ctx.loadGraph,
    classGraphs: classGraphsOf(ctx.loadGraph),
  });
}

function classGraphsOf(loadGraph: (k: WorkflowClass) => WorkflowGraph): Partial<Record<WorkflowClass, WorkflowGraph>> {
  const out: Partial<Record<WorkflowClass, WorkflowGraph>> = {};
  for (const k of WORKFLOW_CLASSES) {
    try {
      out[k] = loadGraph(k);
    } catch {
      // a class that does not load cannot be a change_class target
    }
  }
  return out;
}

// ---------------------------------------------------------------- receipts by activation

export interface ActivationReceipt {
  node: string;
  activation: number;
  step: string;
  iteration: string;
  receipt: { path: string; sha256: string };
  carried_from: { run_id: string; activation: number } | null;
}

/**
 * The receipts of the latest activation of `nodeId`: what a gate after the node
 * reads. Earlier activations' receipts stay on disk as history.
 */
export function latestActivationReceipts(root: string, runDir: string, runId: string, nodeId: string): ActivationReceipt[] {
  const acts = nodeActivations(runDir, nodeId);
  const last = acts[acts.length - 1];
  if (last === undefined) return [];
  const r = readPositionState({ root, runDir, run_id: runId, position: { node_id: nodeId, activation: last } });
  if (!r.ok || r.value === null) return [];
  return (r.value.steps ?? [])
    .filter((s) => s.status === "completed" && s.receipt !== null)
    .map((s) => ({ node: nodeId, activation: last, step: s.node_id, iteration: s.iteration, receipt: s.receipt!, carried_from: s.carried_from }));
}

/**
 * The receipts a run's component nodes hold, split by activation: those of
 * each node's latest activation (carried ones included, which may live in the
 * parked run), and those only an earlier activation recorded. A gate after
 * the node judges the first set; the second is history.
 */
export function activationReceiptRefs(root: string, runDir: string, runId: string): { latest: string[]; superseded: Set<string> } {
  const nodes = [...new Set(readAttachmentRecords(runDir).map((r) => r.position.node_id))].sort();
  const latest = new Set<string>();
  const older = new Set<string>();
  for (const node of nodes) {
    for (const r of latestActivationReceipts(root, runDir, runId, node)) latest.add(r.receipt.path);
    const acts = nodeActivations(runDir, node);
    for (const a of acts.slice(0, -1)) {
      const st = readPositionState({ root, runDir, run_id: runId, position: { node_id: node, activation: a } });
      if (!st.ok || st.value === null) continue;
      for (const s of st.value.steps ?? []) if (s.status === "completed" && s.receipt !== null) older.add(s.receipt.path);
    }
  }
  return { latest: [...latest].sort(), superseded: new Set([...older].filter((p) => !latest.has(p))) };
}

// ---------------------------------------------------------------- authorship and independence

export interface AuthorshipRecord {
  schema_version: typeof AUTHORSHIP_RECORD_SCHEMA;
  run_id: string;
  lane: string;
  receipt: { path: string; sha256: string };
  authors: string[];
  authoring: boolean;
  effect: string;
  node: string;
  activation: number;
  step: string;
  iteration: string;
  component: ComponentRef;
}

/** Authorship records of the run and every run it continues. */
export function readLineageAuthorship(root: string, runDir: string, runId: string): AuthorshipRecord[] {
  const out: AuthorshipRecord[] = [];
  for (const r of runLineage(root, runDir, runId)) {
    let text = "";
    try {
      text = fs.readFileSync(path.join(r.dir, AUTHORSHIP_FILE), "utf8");
    } catch {
      continue;
    }
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      try {
        const rec = JSON.parse(line) as AuthorshipRecord;
        if (rec.schema_version === AUTHORSHIP_RECORD_SCHEMA) out.push(rec);
      } catch {
        // a line cut short by a crash
      }
    }
  }
  return out;
}

/**
 * The authorship records naming `reviewer` as an author of any of `subjects`
 * (every authored lane when none are named), across components, activations
 * and continued runs.
 */
export function reviewerConflicts(root: string, runDir: string, runId: string, reviewer: string, subjects: readonly string[]): AuthorshipRecord[] {
  const want = new Set(subjects);
  return readLineageAuthorship(root, runDir, runId).filter((r) => r.authoring && r.authors.includes(reviewer) && (want.size === 0 || want.has(r.lane)));
}

// ---------------------------------------------------------------- assurance at the class gate

export interface AssuranceAcceptance {
  schema_version: typeof ASSURANCE_ACCEPTANCE_SCHEMA;
  run_id: string;
  kind: QaPolicyKind;
  reviewer: string;
  subjects: string[];
  report: { path: string; sha256: string } | null;
  accepted_at: string;
}

/**
 * Accept one assurance review: the reviewer must be independent of every author
 * of the lanes it covers, in this run and the runs it continues.
 */
export function acceptAssurance(root: string, runDir: string, runId: string, input: { kind: QaPolicyKind; reviewer: string; subjects: string[]; report?: string }): AssuranceAcceptance {
  if (!SAFE.test(input.kind) || !SAFE.test(input.reviewer)) refuse("invalid-input", "kind and reviewer must be ids");
  const conflict = reviewerConflicts(root, runDir, runId, input.reviewer, input.subjects);
  if (conflict.length) refuse("reviewer-is-author", `${input.reviewer} authored ${conflict.map((c) => c.lane).join(", ")}; its ${input.kind} review cannot be accepted`);
  let report: AssuranceAcceptance["report"] = null;
  if (input.report !== undefined) {
    try {
      report = { path: input.report, sha256: sha(fs.readFileSync(path.resolve(root, input.report))) };
    } catch {
      refuse("receipt-missing", `assurance report ${input.report} does not exist`);
    }
  }
  const rec: AssuranceAcceptance = { schema_version: ASSURANCE_ACCEPTANCE_SCHEMA, run_id: runId, kind: input.kind, reviewer: input.reviewer, subjects: [...input.subjects].sort(), report, accepted_at: new Date().toISOString() };
  writeRunFile(path.join(runDir, ASSURANCE_DIR, `${input.kind}.json`), JSON.stringify(rec, null, 2) + "\n");
  return rec;
}

/**
 * Assurance kinds the class's quality gate carries for this run's attached
 * components that have no accepted review yet.
 */
export function assuranceUnmet(runDir: string): QaPolicyKind[] {
  const owed = new Set<QaPolicyKind>();
  for (const r of readAttachmentRecords(runDir)) {
    for (const o of r.qa_obligations) if (o.status === "class-gate") owed.add(o.kind);
  }
  return [...owed].filter((k) => {
    const a = readJson(path.join(runDir, ASSURANCE_DIR, `${k}.json`)) as AssuranceAcceptance | null;
    return !(a && a.schema_version === ASSURANCE_ACCEPTANCE_SCHEMA && a.kind === k);
  }).sort();
}

export interface RouteGuardInput {
  runDir: string;
  loadGraph: (k: WorkflowClass) => WorkflowGraph;
  decision: unknown;
}

/**
 * Refuse a routed decision that would leave a component node before its
 * component exits, or leave the class quality gate with assurance owed.
 * Null when the decision may be routed.
 */
export function componentRouteGuard(input: RouteGuardInput): { refusal: ComponentRefusal; detail: string } | null {
  const cursor = runCursor(input.runDir);
  if (!cursor) return null;
  const outcome = String((input.decision as { outcome?: unknown } | null)?.outcome ?? "");
  let graph: WorkflowGraph;
  try {
    graph = input.loadGraph(cursor.class);
  } catch {
    return null;
  }
  const node = (graph.nodes ?? []).find((n) => n?.id === cursor.node_id);
  const ref = nodeComponentRef(node);
  if (ref) {
    const records = readAttachmentRecords(input.runDir).filter((r) => r.position.node_id === cursor.node_id);
    const activation = nodeActivation(input.runDir, cursor.node_id);
    const rec = records.find((r) => r.position.activation === activation);
    const exit = rec?.attachment.exit ?? "next";
    if (outcome === exit) {
      return {
        refusal: "component-in-progress",
        detail: `node ${cursor.node_id} runs component ${ref.id}@${ref.version}; it leaves on '${exit}' only through the component's exit`,
      };
    }
  }
  if (cursor.node_id === CLASS_QUALITY_GATE && (outcome === "next" || outcome === "skip")) {
    const unmet = assuranceUnmet(input.runDir);
    if (unmet.length) {
      return { refusal: "assurance-missing", detail: `${CLASS_QUALITY_GATE} cannot pass: no accepted ${unmet.join(", ")} review for this run's components` };
    }
  }
  return null;
}

// ---------------------------------------------------------------- lane context delivery (subagent start)

export interface LaneDelivery {
  schema_version: typeof LANE_DELIVERY_SCHEMA;
  run_id: string;
  agent: string;
  lane_id: string;
  /** Root-relative context bundle. */
  bundle: string;
  staged_at: string;
}

/** Stage a lane's context bundle for the worker the host starts next for `agent`. */
export function stageLaneDelivery(runDir: string, input: { run_id: string; agent: string; lane_id: string; bundle: string }): string {
  if (!SAFE.test(input.agent) || !SAFE.test(input.lane_id)) refuse("invalid-input", "agent and lane_id must be ids");
  const rec: LaneDelivery = { schema_version: LANE_DELIVERY_SCHEMA, run_id: input.run_id, agent: input.agent, lane_id: input.lane_id, bundle: input.bundle, staged_at: new Date().toISOString() };
  const name = `${Date.now().toString().padStart(15, "0")}-${crypto.randomBytes(3).toString("hex")}.${input.agent}.json`;
  const file = path.join(runDir, DELIVERY_DIR, name);
  writeRunFile(file, JSON.stringify(rec, null, 2) + "\n", "wx");
  return file;
}

/**
 * Take the oldest staged delivery for `agent` across the root's live runs and
 * return its bundle text, bounded. The delivery is consumed exactly once: it is
 * renamed aside before the text is returned.
 */
export function takeLaneDelivery(root: string, agent: string): { run_id: string; lane_id: string; text: string } | null {
  if (!SAFE.test(agent)) return null;
  const pending: Array<{ file: string; name: string }> = [];
  for (const run of listRunDirs(root)) {
    if (run.location !== "live") continue;
    const dir = path.join(run.dir, DELIVERY_DIR);
    let names: string[];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const n of names) if (n.endsWith(`.${agent}.json`)) pending.push({ file: path.join(dir, n), name: n });
  }
  pending.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const p of pending) {
    const rec = readJson(p.file) as LaneDelivery | null;
    const taken = `${p.file}.delivered`;
    try {
      guardRunWrite(p.file, () => fs.renameSync(p.file, taken));
    } catch {
      continue; // another worker took it, or the run closed
    }
    if (!rec || rec.schema_version !== LANE_DELIVERY_SCHEMA || rec.agent !== agent) continue;
    let text: string;
    try {
      const abs = path.resolve(root, rec.bundle);
      const rel = path.relative(root, abs);
      if (rel.startsWith("..") || path.isAbsolute(rel)) continue;
      text = fs.readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    if (Buffer.byteLength(text, "utf8") > LANE_DELIVERY_MAX_BYTES) text = Buffer.from(text, "utf8").subarray(0, LANE_DELIVERY_MAX_BYTES).toString("utf8") + "\n[lane context truncated at the bundle cap]";
    return { run_id: rec.run_id, lane_id: rec.lane_id, text: `Lane ${rec.lane_id} (run ${rec.run_id}) context:\n\n${text}` };
  }
  return null;
}

// ---------------------------------------------------------------- status

/**
 * The workflow lines `/guild:status` prints: components a project component
 * shadows, each open component position (run, node, activation, step), and
 * assurance obligations recorded as not applicable.
 */
export function workflowStatusLines(root: string, opts: { workspaceRoot?: string | null } = {}): string[] {
  const lines: string[] = [];
  const reg = loadComponentRegistry({ cwd: root, ...(opts.workspaceRoot !== undefined ? { workspaceRoot: opts.workspaceRoot } : {}) });
  if (reg.ok) {
    for (const s of reg.shadowed ?? []) {
      lines.push(`component ${s.id}: project ${s.project_versions.join(", ")} shadows workspace ${s.workspace_versions.join(", ")}`);
    }
  } else {
    lines.push(`components: ${reg.violations.map((v) => `${v.rule}: ${v.detail}`).join("; ")}`);
  }
  for (const run of listRunDirs(root)) {
    if (run.location !== "live") continue;
    const records = readAttachmentRecords(run.dir);
    if (!records.length) continue;
    const latest = new Map<string, AttachmentRecord>();
    for (const r of records) latest.set(r.position.node_id, r);
    for (const r of latest.values()) {
      const st = readPositionState({ root, runDir: run.dir, run_id: run.run_id, position: r.position });
      const steps = st.ok && st.value ? st.value.steps ?? [] : [];
      const inFlight = steps.find((s) => s.status === "started");
      const done = steps.filter((s) => s.status === "completed").length;
      const loops = st.ok && st.value ? st.value.invocations.map((i) => `${i.loop_id} ${i.rounds.length}/${i.max_rounds}`) : [];
      lines.push(
        `run ${run.run_id}: component ${r.attachment.component.id}@${r.attachment.component.version} at ${r.position.node_id} activation ${r.position.activation}: ` +
          `${done} step(s) complete${inFlight ? `, ${inFlight.node_id} in flight` : ""}${loops.length ? `, loops ${loops.join(", ")}` : ""}` +
          (r.carry.carried && r.carry.from ? ` (carried from ${r.carry.from.run_id} activation ${r.carry.from.activation})` : ""),
      );
      for (const o of r.qa_obligations) {
        if (o.status === "not_applicable") lines.push(`run ${run.run_id}: ${o.kind} assurance not applicable in class ${r.attachment.class} (no quality gate)`);
        else if (o.status === "class-gate") lines.push(`run ${run.run_id}: ${o.kind} assurance owed at ${o.gate}`);
      }
    }
  }
  return lines;
}
