// Fixtures for the workflow-dispatch tests: a project with components under
// .guild/components/, a class overlay that attaches one to a node, and the phase
// inputs an approved team gives the dispatch gate.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { composeProposal, proposalHashOf, recordDecision } from "../../../src/domains/teams";
import {
  QA_POLICY_SCHEMA_VERSION,
  beginComponentStep,
  bindAttachedPhase,
  completeComponentRound,
  completeComponentStep,
  composeAttachedPhase,
  enterComponent,
  loadClassGraph,
  loadComponentRegistry,
  type ComponentPhaseInputs,
  type ComponentRunContext,
  type ComponentStatus,
  type WorkflowClass,
  type WorkflowGraph,
} from "../../../src/domains/lifecycle";

export function task(id: string, extra: Record<string, unknown> = {}) {
  return { kind: "task", id, effect: "write", role: "developer", capabilities: ["code"], inputs: [], outputs: [], ...extra };
}
export function review(id: string, extra: Record<string, unknown> = {}) {
  return task(id, { effect: "review", role: "reviewer", capabilities: ["review"], ...extra });
}
export function seq(id: string, steps: unknown[]) {
  return { kind: "sequence", id, steps };
}
export function repeat(id: string, max: number, body: unknown) {
  return { kind: "repeat", id, max_rounds: max, until: { kind: "outcome", equals: "approve" }, body };
}
export function component(id: string, version: string, effects: string[], body: unknown, extra: Record<string, unknown> = {}) {
  return { schema_version: "guild.workflow_component.v1", id, version, effects, inputs: [], outputs: [], body, ...extra };
}

/** A build-phase component: ordinary work, then a bounded code/check loop. No lifecycle gate. */
export const BUILD_V1 = component("impl-build", "1", ["write", "review"], seq("main", [
  task("scaffold"),
  repeat("loop", 3, seq("round", [task("code"), review("check")])),
]));

export function writeProject(root: string): void {
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  if (!fs.existsSync(path.join(root, ".guild", "guild.yaml"))) {
    fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nkind: project\n");
  }
}

export function writeComponent(root: string, doc: { id: string; version: string }): string {
  const file = path.join(root, ".guild", "components", `${doc.id}-${doc.version}.yaml`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
  return file;
}

/** The plugin default class graph, no overlay at any level. */
export function defaultGraph(klass: WorkflowClass): WorkflowGraph {
  return loadClassGraph(klass, { ignoreOverlay: true, workspaceRoot: null }).graph;
}

/** Write a class overlay at `root` that attaches components to nodes, optionally edited further. */
export function writeOverlay(root: string, klass: WorkflowClass, attach: Record<string, { id: string; version: string }>, edit?: (g: WorkflowGraph) => void): string {
  const g = JSON.parse(JSON.stringify(defaultGraph(klass))) as WorkflowGraph;
  for (const n of g.nodes ?? []) if (n && attach[n.id]) (n as { component?: unknown }).component = attach[n.id];
  edit?.(g);
  const file = path.join(root, ".guild", "graphs", `${klass}.yaml`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(g, null, 2) + "\n");
  return file;
}

export type Member = [id: string, role: string, caps: string[]];
export const BUILD_TEAM: Member[] = [
  ["dev", "developer", ["code"]],
  ["rev", "reviewer", ["review"]],
];

export const PLAN = { path: ".guild/plan/dispatch.md", sha256: "b".repeat(64) };

export function proposalFor(runId: string, phase: string, members: Member[]) {
  const participants = members.map(([id, role, caps]) => ({
    participant_id: id,
    participation_kind: "worker",
    role_ref: role,
    necessity_rationale: `serves the ${role} role`,
    owned_obligations: [`ob-${id}`],
    depends_on: [],
    tier: "mid",
    purpose: "general",
    capability_scope: caps,
    backend: "team",
  }));
  return composeProposal({
    run_id: runId,
    phase,
    participants,
    obligations: participants.map((p) => ({
      obligation_id: p.owned_obligations[0],
      source: "plan_item",
      text: `work owned by ${p.participant_id}`,
      disposition: { owners: [p.participant_id] },
    })),
  } as never);
}

export const graphLoader = (root: string) => (k: WorkflowClass): WorkflowGraph => loadClassGraph(k, { cwd: root }).graph;

export function registryAt(root: string) {
  const r = loadComponentRegistry({ cwd: root });
  if (!r.ok) throw new Error(JSON.stringify(r.violations));
  return r.registry;
}

/**
 * Compose the node-attached phase and approve it, as team-compose does: the
 * proposal is stamped with the phase binding, the composition recorded, and
 * an operator decision taken over the exact proposal.
 */
export function approvePhase(root: string, runId: string, klass: WorkflowClass, nodeId: string, opts: { phase?: string; team?: Member[]; qa?: string[] } = {}): ComponentPhaseInputs {
  const phase = opts.phase ?? "build";
  const reg = registryAt(root);
  const graph = graphLoader(root)(klass);
  const qa_policy = { schema_version: QA_POLICY_SCHEMA_VERSION, required: opts.qa ?? [] };
  const proposal = proposalFor(runId, phase, opts.team ?? BUILD_TEAM) as unknown as Record<string, unknown>;
  const req = { phase, class: klass, graph, node_id: nodeId, proposal, plan: PLAN, qa_policy };
  const b = bindAttachedPhase(reg, req);
  if (!b.ok) throw new Error(JSON.stringify(b));
  proposal.plan_ref = b.plan_ref;
  proposal.provenance = b.provenance;
  proposal.proposal_hash = proposalHashOf(proposal as never);
  const c = composeAttachedPhase(reg, { ...req, proposal });
  if (!c.ok) throw new Error(JSON.stringify(c.violations));
  const decision = recordDecision(proposal, {
    decision: "approve",
    decided_by: { kind: "operator", id: "op" },
    decision_channel: "terminal_prompt",
    decided_at: "2026-12-05T00:00:00Z",
  } as never);
  return { phase, proposal, plan: PLAN, qa_policy, decision, approved: c.composition };
}

export function contextFor(root: string, runId: string, phase: ComponentPhaseInputs): ComponentRunContext {
  return { root, runDir: path.join(root, ".guild", "runs", runId), run_id: runId, loadGraph: graphLoader(root), registry: registryAt(root), phase };
}

/** Write a handoff receipt for a step; returns its root-relative path. */
export function writeReceipt(root: string, runId: string, step: string, iteration: string, body = "done"): string {
  const name = `${step}-${crypto.createHash("sha256").update(iteration).digest("hex").slice(0, 8)}-${crypto.randomBytes(3).toString("hex")}.md`;
  const rel = path.join(".guild", "runs", runId, "handoffs", name);
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), `# ${step}\n\n${body}\n`);
  return rel;
}

/**
 * Run the component's next step end to end: begin it with `who` (the developer
 * for work, the reviewer for review), write its receipt, complete it.
 */
export function runNextStep(ctx: ComponentRunContext, opts: { who?: Record<string, string>; outcome?: string; lane?: string } = {}): ComponentStatus {
  const st = enterComponent(ctx);
  const n = st.next;
  if (n.kind !== "begin-step" && n.kind !== "resume-step") throw new Error(`next is ${JSON.stringify(n)}`);
  const who = (opts.who ?? { developer: "dev", reviewer: "rev" })[n.role] ?? n.role;
  const lane = opts.lane ?? n.node_id;
  beginComponentStep(ctx, { node_id: n.node_id, iteration: n.iteration, participant: who });
  const receipt = writeReceipt(ctx.root, ctx.run_id, n.node_id, n.iteration);
  return completeComponentStep(ctx, { node_id: n.node_id, iteration: n.iteration, outcome: opts.outcome ?? "done", receipt, lane, authors: [who] });
}

/** Close the in-flight loop round with `outcome`. */
export function finishRound(ctx: ComponentRunContext, outcome: string): ComponentStatus {
  return completeComponentRound(ctx, { outcome });
}

/** Run the build component to its exit: scaffold, then rounds until `approve`. */
export function runBuildToExit(ctx: ComponentRunContext, roundsBeforeApprove = 0): ComponentStatus {
  let st = enterComponent(ctx);
  let rounds = 0;
  for (let i = 0; i < 50 && st.next.kind !== "exit"; i++) {
    if (st.next.kind === "complete-round") st = finishRound(ctx, rounds++ < roundsBeforeApprove ? "revise" : "approve");
    else st = runNextStep(ctx);
  }
  if (st.next.kind !== "exit") throw new Error(`component did not exit: ${JSON.stringify(st.next)}`);
  return st;
}
