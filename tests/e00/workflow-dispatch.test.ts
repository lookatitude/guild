// Workflow dispatch: a class-graph node runs the component it names, behind the
// phase dispatch gate, and the run returns to the class graph when it exits.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  ComponentDispatchError,
  acceptAssurance,
  admitComponent,
  beginComponentStep,
  compileAttachedComponent,
  completeComponentRound,
  createComponentRegistry,
  createRealEnv,
  createRunLifecycle,
  enterComponent,
  exitComponent,
  finishOrParkRun,
  journalEndsAtEnd,
  latestActivationReceipts,
  loadClassGraph,
  loadComponentRegistry,
  nodeActivation,
  readTransitionJournal,
  readWorkflowCursor,
  recordReportGate,
  routeAtPersistedCursor,
  workflowStatusLines,
  type ComponentPhaseInputs,
  type WorkflowClass,
  type WorkflowGraph,
} from "../../src/domains/lifecycle";
import { runWorkLoop } from "../../src/runtime/cli/work-loop";
import { approveTeam, gateInputs, writeQualityReport, type EvidenceRun } from "./support/gate-evidence";
import { buildLayout3Fixture, type Layout3Fixture } from "../fixtures/layout-3-capabilities";
import {
  BUILD_TEAM,
  BUILD_V1,
  approvePhase,
  component,
  contextFor,
  defaultGraph,
  registryAt,
  repeat,
  review,
  runBuildToExit,
  runNextStep,
  seq,
  task,
  writeComponent,
  writeOverlay,
  writeProject,
  type Member,
} from "./support/component-harness";

const WORKFLOW_PROC = path.join(__dirname, "support", "workflow-proc.ts");
const COMPONENT_PROC = path.join(__dirname, "support", "component-proc.ts");
const RUN_TRACE = path.join(__dirname, "..", "..", "hooks", "run-trace.ts");
const BUN = Bun.which("bun") ?? "bun";
const savedCwd = process.cwd();
let root = "";
let layout: Layout3Fixture | null = null;

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-wf-dispatch-")));
  writeProject(root);
});
afterEach(() => {
  process.chdir(savedCwd);
  fs.rmSync(root, { recursive: true, force: true });
  layout?.cleanup();
  layout = null;
});

interface Run { runId: string; runDir: string; bindingRef: string; at: string }

function startRun(at = root, opts: { continues?: string } = {}): Run {
  const runId = `run-20261205-000000-wd-${crypto.randomBytes(4).toString("hex")}`;
  const bindingRef = `rb-${crypto.randomBytes(16).toString("hex")}`;
  const env = createRealEnv(at, (requested) => ({ requested, resolved: "unknown" as never }));
  createRunLifecycle({ ...env, reservedStart: { run_id: runId, binding_ref: bindingRef } }).startRun({
    ...(opts.continues ? { continues: opts.continues } : {}),
    command: "/guild:build", arguments: {}, cwd: at, root: at, target_kind: "existing_guild_project",
    workspace: { is_workspace: false, root: at }, project: "wd", host_requested: "auto", model_tier_policy: "n/a",
    ignore_policy: "n/a", scan_policy: "n/a", initiative: null, run_class: "full",
  });
  return { runId, runDir: path.join(at, ".guild", "runs", runId), bindingRef, at };
}

const workLoop = (at: string, ...argv: string[]) => runWorkLoop([...argv, "--cwd", at]) as { code: number; out: any };
const bind = (run: Run, klass: WorkflowClass) => workLoop(run.at, "bind", "--run-id", run.runId, "--class", klass, "--source", "typed_verb");
const route = (run: Run, node: string, outcome: string) =>
  workLoop(run.at, "route", "--run-id", run.runId, "--decision", JSON.stringify({ run_id: run.runId, node_id: node, outcome }));
const cursorAt = (run: Run) => readWorkflowCursor(run.runDir)?.node_id ?? null;

/** Route the product run from intake to build along next edges. */
function routeToBuild(run: Run): void {
  for (const [n, o] of [["intake", "next"], ["product.explore", "next"], ["product.define", "next"], ["spec", "skip"], ["d5", "next"], ["plan", "next"]] as const) {
    expect(route(run, n, o).code).toBe(0);
  }
  expect(cursorAt(run)).toBe("build");
}

function refusal(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    if (err instanceof ComponentDispatchError) return err.code;
    throw err;
  }
  throw new Error("expected a refusal");
}

function park(run: Run): void {
  process.chdir(run.at);
  try {
    expect(finishOrParkRun(run.at, run.runId, run.bindingRef, {})).toBe("resumable");
  } finally {
    process.chdir(savedCwd);
  }
}

const evidence = (run: Run): EvidenceRun => ({ root: run.at, runId: run.runId, bindingRef: run.bindingRef, runDir: run.runDir });

/** The review the review skill writes: its input manifest cited, one passing row per lane. */
function writeReview(run: Run, lanes: readonly string[]): void {
  const cite = gateInputs(evidence(run), "review");
  fs.writeFileSync(path.join(run.runDir, "review.md"), ["# Review", "", "| specialist | task-id | Stage 1 | Stage 2 | failing check |", "|---|---|---|---|---|", ...lanes.map((l) => `| dev | ${l} | pass | pass | |`), "", "## Blockers", "- none", "", cite, "", "Verdict: pass", ""].join("\n"));
}

/** The verification report, citing its input manifest. */
function writeVerify(run: Run): void {
  const cite = gateInputs(evidence(run), "verify-done");
  const checks = ["tests", "scope", "success-criteria", "followups", "assumptions", "dispatch-integrity"];
  fs.writeFileSync(path.join(run.runDir, "verify.md"), [`# Verify — ${run.runId}`, "Overall status: pass", "", ...checks.map((c) => `- ${c}: pass — evidence`), "", cite, ""].join("\n"));
}

/** Real evidence for every gate a product run with component receipts must pass. */
function writeProductEvidence(run: Run): void {
  approveTeam(evidence(run), "build");
  writeReview(run, ["check", "code", "scaffold"]);
  writeVerify(run);
  writeQualityReport(evidence(run));
}

/** A product project whose build node runs impl-build@1, approved for `run`. */
function buildProject(run: Run, opts: { qa?: string[]; team?: Member[] } = {}) {
  return contextFor(run.at, run.runId, approvePhase(run.at, run.runId, "product", "build", opts));
}

function setupBuild(opts: { qa?: string[] } = {}) {
  writeComponent(root, BUILD_V1);
  writeOverlay(root, "product", { build: { id: "impl-build", version: "1" } });
  const run = startRun();
  bind(run, "product");
  routeToBuild(run);
  return { run, ctx: buildProject(run, opts) };
}

describe("a project component inside a class phase", () => {
  test("DW1: a project component runs inside a phase with protected gates intact and returns to the class graph when it exits", () => {
    const { run, ctx } = setupBuild();
    const first = enterComponent(ctx);
    expect(first.admission.position).toEqual({ node_id: "build", activation: nodeActivation(run.runDir, "build")! });
    // The gate rules ran on the class graph with the component expanded into it.
    const reg = loadComponentRegistry({ cwd: root });
    expect(reg.ok && reg.levels["impl-build@1"]).toBe("project");
    const att = compileAttachedComponent(registryAt(root), {
      class: "product", workflow: { source_id: "project", id: "product.build" }, graph: ctx.loadGraph("product"), node_id: "build",
      policy: { roles: { developer: ["code"], reviewer: ["review"] } },
    });
    expect(att.ok).toBe(true);
    if (!att.ok) return;
    expect(att.verification.protected_gates.length).toBeGreaterThan(0);
    for (const gate of ["d5", "product.qa", "d8"]) expect(att.verification.nodes.some((n) => n.id === gate && n.effect === "gate")).toBe(true);
    expect(att.execution.protected_gates).toEqual([]);
    runBuildToExit(ctx, 1);
    const r = exitComponent(ctx);
    expect(r.escalated).toBe(false);
    expect(cursorAt(run)).toBe("product.qa");
  });

  test("DW10: a product build-phase component with ordinary work steps and no lifecycle gates compiles and runs", () => {
    const { ctx } = setupBuild();
    const st = enterComponent(ctx);
    expect(st.admission.execution.nodes.every((n) => n.effect === "write" || n.effect === "review")).toBe(true);
    expect(st.admission.execution.nodes.map((n) => n.id).sort()).toEqual(["check", "code", "scaffold"]);
    expect(runBuildToExit(ctx, 2).next).toEqual({ kind: "exit", outcome: "next" });
  });

  test("DW12: a build-only team runs a build-phase component without staffing surrounding lifecycle nodes", () => {
    const { ctx } = setupBuild();
    const st = enterComponent(ctx);
    const c = st.admission.composition;
    expect(c.role_obligations.map((r) => r.role)).toEqual(["developer", "reviewer"]);
    expect(c.unbound_participants).toEqual([]);
    expect(c.team.participants).toEqual(BUILD_TEAM.map(([id]) => id).sort());
    runBuildToExit(ctx);
    expect(exitComponent(ctx).escalated).toBe(false);
  });

  test("DW2: a run that used a component completes only through the class graph's end edge", () => {
    const { run, ctx } = setupBuild();
    runNextStep(ctx);
    // Mid-component the node cannot be left on the exit outcome, and build has no edge to the end.
    expect(route(run, "build", "next")).toMatchObject({ code: 3, out: { refused: "component-in-progress" } });
    expect(route(run, "build", "complete").code).toBe(3);
    expect(cursorAt(run)).toBe("build");
    runBuildToExit(ctx);
    exitComponent(ctx);
    for (const [n, o] of [["product.qa", "next"], ["d8", "skip"]] as const) expect(route(run, n, o).code).toBe(0);
    expect(journalEndsAtEnd(run.runDir)).toBe(false);
    // The real evaluator decides: without the run's gate evidence complete is refused.
    expect(route(run, "harvest", "complete").out).toMatchObject({ escalated: true, rejection: "completion-gates-blocked" });
    expect(journalEndsAtEnd(run.runDir)).toBe(false);
    writeProductEvidence(run);
    const done = route(run, "harvest", "complete");
    expect(done).toMatchObject({ code: 0, out: { completed: true } });
    expect(cursorAt(run)).toBe("end");
    const last = readTransitionJournal(run.runDir).filter((r) => r.kind === "routing").at(-1) as { decision: { node_id: string; outcome: string } };
    expect(last.decision).toMatchObject({ node_id: "harvest", outcome: "complete" });
    expect(journalEndsAtEnd(run.runDir)).toBe(true);
  });
});

describe("compile and load refusals", () => {
  const policy = { roles: { developer: ["code"], owner: [], reviewer: ["review"] } };
  const attach = (docs: unknown[], graph: WorkflowGraph, node: string) => {
    const r = createComponentRegistry(docs);
    if (!r.ok) throw new Error(JSON.stringify(r.violations));
    return compileAttachedComponent(r.registry, { class: "product", workflow: { source_id: "project", id: "t" }, graph, node_id: node, policy });
  };
  const withRef = (node: string, ref: { id: string; version: string }, edit?: (g: WorkflowGraph) => void): WorkflowGraph => {
    const g = JSON.parse(JSON.stringify(defaultGraph("product"))) as WorkflowGraph;
    for (const n of g.nodes ?? []) if (n?.id === node) (n as { component?: unknown }).component = ref;
    edit?.(g);
    return g;
  };
  const rules = (r: ReturnType<typeof attach>) => (r.ok ? [] : r.violations.map((v) => v.rule));

  test("DW3: a component that names the end node is refused at compile", () => {
    // Attached to the end node itself.
    expect(attach([BUILD_V1], withRef("end", { id: "impl-build", version: "1" }), "end").ok).toBe(false);
    // Or exiting on the outcome whose edge is the end.
    const toEnd = createComponentRegistry([component("to-end", "1", ["write"], task("w"), { exit: "complete" })]);
    expect(toEnd.ok).toBe(false);
    expect(toEnd.ok ? [] : toEnd.violations.map((v) => v.rule)).toContain("reserved-id");
  });

  test("DW8: a component whose exit outcome is not an outcome of its node's edges is refused at compile", () => {
    const skipper = component("skipper", "1", ["write"], task("w"), { exit: "skip" });
    expect(rules(attach([skipper], withRef("build", { id: "skipper", version: "1" }), "build"))).toContain("exit-outcome-unknown");
    // The same component on a node that has a skip edge compiles.
    expect(attach([skipper], withRef("spec", { id: "skipper", version: "1" }), "spec").ok).toBe(true);
  });

  test("DW9: a node naming a component version that does not exist is refused when the overlay is loaded", () => {
    writeComponent(root, BUILD_V1);
    writeOverlay(root, "product", { build: { id: "impl-build", version: "9" } });
    expect(() => loadClassGraph("product", { cwd: root })).toThrow(/names component impl-build@9, which does not exist/);
    writeOverlay(root, "product", { build: { id: "impl-build", version: "1" } });
    expect(loadClassGraph("product", { cwd: root }).graph.nodes?.find((n) => n?.id === "build")).toMatchObject({ component: { id: "impl-build", version: "1" } });
  });

  test("DW11: the component attached so that it bypasses a protected gate is refused, and one that declares a protected gate of its own is refused", () => {
    const ref = { id: "impl-build", version: "1" };
    expect(attach([BUILD_V1], withRef("build", ref), "build").ok).toBe(true);
    // The same component, with its exit wired past the quality gate and D8 to the release.
    const bypass = attach([BUILD_V1], withRef("build", ref, (g) => {
      g.edges = (g.edges ?? []).map((e) => (e.from === "build" && e.on === "next" ? { ...e, to: "product.release" } : e));
    }), "build");
    expect(bypass.ok).toBe(false);
    // Attached in place of a protected gate.
    expect(rules(attach([BUILD_V1], withRef("product.qa", ref), "product.qa"))).toContain("attached-gate-declared");
    // A component declaring a protected gate of its own.
    const gated = component("gated", "1", ["write", "gate"], seq("main", [task("w"), task("g", { effect: "gate", gate_role: "qa", role: "owner", capabilities: [] })]));
    expect(rules(attach([gated], withRef("build", { id: "gated", version: "1" }), "build"))).toContain("attached-gate-declared");
  });
});

describe("approval covers the roster, the component and the class graph around it", () => {
  test("DW4: adding a specialist forces re-approval", () => {
    const { run, ctx } = setupBuild();
    runNextStep(ctx);
    const grown: Member[] = [...BUILD_TEAM, ["dev2", "developer", ["code"]]];
    // The roster changes: the new proposal is recomposed and bound, but not approved.
    const fresh = approvePhase(root, run.runId, "product", "build", { team: grown });
    const unapproved: ComponentPhaseInputs = { ...fresh, decision: ctx.phase.decision };
    expect(refusal(() => enterComponent({ ...ctx, phase: unapproved }))).toBe("dispatch-refused");
    // The composition recorded for the old roster no longer matches either.
    expect(refusal(() => enterComponent({ ...ctx, phase: { ...fresh, approved: ctx.phase.approved } }))).toBe("dispatch-refused");
    // Re-approved, the run continues at the same step.
    const st = enterComponent({ ...ctx, phase: fresh });
    expect(st.next).toMatchObject({ kind: "begin-step", node_id: "code" });
    expect(st.admission.composition.team.participants).toContain("dev2");
  });

  test("DW13: changing the surrounding class overlay after approval forces re-approval before the next dispatch", () => {
    const { run, ctx } = setupBuild();
    runNextStep(ctx);
    writeOverlay(root, "product", { build: { id: "impl-build", version: "1" } }, (g) => {
      g.edges = [...(g.edges ?? []), { from: "plan", on: "skip", to: "product.qa" }];
    });
    expect(refusal(() => beginComponentStep(ctx, { node_id: "code", iteration: "x", participant: "dev" }))).toBe("dispatch-refused");
    const again = contextFor(root, run.runId, approvePhase(root, run.runId, "product", "build"));
    expect(again.phase.approved).not.toEqual(ctx.phase.approved);
    expect(enterComponent(again).next).toMatchObject({ kind: "begin-step", node_id: "code" });
  });
});

describe("position: run, node and activation", () => {
  test("DW6: a process killed mid-component resumes the same run at the same step", () => {
    const { run, ctx } = setupBuild();
    runNextStep(ctx);
    const phaseFile = path.join(root, "phase.json");
    fs.writeFileSync(phaseFile, JSON.stringify(ctx.phase));
    const r = spawnSync(BUN, [COMPONENT_PROC, root, run.runId, phaseFile, "dev"], { encoding: "utf8" });
    expect(r.signal).toBe("SIGKILL");
    const activation = nodeActivation(run.runDir, "build")!;
    expect(r.stdout).toContain(`dying code ${activation}`);
    const st = enterComponent(contextFor(root, run.runId, ctx.phase));
    expect(st.admission.position).toEqual({ node_id: "build", activation });
    expect(st.next).toMatchObject({ kind: "resume-step", node_id: "code" });
    expect((st.state.steps ?? []).filter((s) => s.status === "completed").map((s) => s.node_id)).toEqual(["scaffold"]);
    // The restarted step completes and the component goes on.
    expect(runNextStep(ctx).next).toMatchObject({ kind: "begin-step", node_id: "check" });
  });

  test("line 71: a component attached to an entry node resumes its activation after a crash before any routed decision", () => {
    writeComponent(root, BUILD_V1);
    writeOverlay(root, "product", { intake: { id: "impl-build", version: "1" } });
    const run = startRun();
    const bound = spawnSync(BUN, [WORKFLOW_PROC, "bind", root, run.runId, "product"], { encoding: "utf8" });
    expect(bound.signal).toBe("SIGKILL");
    expect(readWorkflowCursor(run.runDir)).toBeNull();
    expect(nodeActivation(run.runDir, "intake")).toBe(0);
    const phase = approvePhase(root, run.runId, "product", "intake");
    const phaseFile = path.join(root, "phase.json");
    fs.writeFileSync(phaseFile, JSON.stringify(phase));
    const killed = spawnSync(BUN, [COMPONENT_PROC, root, run.runId, phaseFile, "dev"], { encoding: "utf8" });
    expect(killed.signal).toBe("SIGKILL");
    expect(killed.stdout).toContain("dying scaffold 0");
    expect(bind(run, "product").out.bound).toBe(false);
    const ctx = contextFor(root, run.runId, phase);
    const st = enterComponent(ctx);
    expect(st.admission.position).toEqual({ node_id: "intake", activation: 0 });
    expect(st.next).toMatchObject({ kind: "resume-step", node_id: "scaffold" });
    runBuildToExit(ctx);
    exitComponent(ctx);
    expect(cursorAt(run)).toBe("product.explore");
  });

  test("DW14: quality review sends a product run back to build with the component and team unchanged; build runs again as a new activation and review reads its receipts", () => {
    const { run, ctx } = setupBuild();
    runBuildToExit(ctx);
    exitComponent(ctx);
    const first = latestActivationReceipts(root, run.runDir, run.runId, "build");
    expect(first.length).toBe(3);
    expect(route(run, "product.qa", "replan").code).toBe(0);
    expect(cursorAt(run)).toBe("build");
    // Same approval: component, team and graph are unchanged.
    const st = enterComponent(ctx);
    expect(st.admission.position.activation).toBeGreaterThan(first[0]!.activation);
    expect(st.next).toMatchObject({ kind: "begin-step", node_id: "scaffold" });
    expect(st.carry?.carried).toBe(false);
    runBuildToExit(ctx);
    exitComponent(ctx);
    const second = latestActivationReceipts(root, run.runDir, run.runId, "build");
    expect(second.map((r) => r.activation)).toEqual([st.admission.position.activation, st.admission.position.activation, st.admission.position.activation]);
    expect(second.map((r) => r.receipt.path).some((p) => first.some((f) => f.receipt.path === p))).toBe(false);
  });

  test("review and verification read the newest activation's receipts: an older activation's receipt changing leaves the gate standing, the newest one's invalidates it", () => {
    const { run, ctx } = setupBuild();
    runBuildToExit(ctx);
    exitComponent(ctx);
    const older = latestActivationReceipts(root, run.runDir, run.runId, "build");
    expect(route(run, "product.qa", "replan").code).toBe(0);
    runBuildToExit(ctx);
    exitComponent(ctx);
    const newest = latestActivationReceipts(root, run.runDir, run.runId, "build");
    writeReview(run, ["check", "code", "scaffold"]);
    expect(recordReportGate(root, run.runId, "review")).toBe("passed");
    fs.appendFileSync(path.join(root, older[0]!.receipt.path), "edited after the gate\n");
    expect(recordReportGate(root, run.runId, "review")).toBe("passed");
    fs.appendFileSync(path.join(root, newest[0]!.receipt.path), "edited after the gate\n");
    expect(recordReportGate(root, run.runId, "review")).toBe("invalidated");
  });

  test("DW7: a run parked mid-component and continued as a new run starts at the in-flight step, earlier steps complete and loop counts carried; a changed component starts at the first step", () => {
    const { run, ctx } = setupBuild();
    runNextStep(ctx); // scaffold
    runNextStep(ctx); // code, round 1
    runNextStep(ctx); // check, round 1
    const afterRound = completeComponentRound(ctx, { outcome: "revise" });
    expect(afterRound.next).toMatchObject({ kind: "begin-step", node_id: "code" });
    runNextStep(ctx); // code, round 2
    const inflight = enterComponent(ctx).next;
    expect(inflight).toMatchObject({ kind: "begin-step", node_id: "check" });
    if (inflight.kind !== "begin-step") return;
    beginComponentStep(ctx, { node_id: "check", iteration: inflight.iteration, participant: "rev" });
    park(run);

    const cont = startRun(root, { continues: run.runId });
    bind(cont, "product");
    expect(cursorAt(cont)).toBe("build");
    const cctx = contextFor(root, cont.runId, approvePhase(root, cont.runId, "product", "build"));
    const st = enterComponent(cctx);
    expect(st.carry).toMatchObject({ carried: true, from: { run_id: run.runId } });
    expect(st.next).toMatchObject({ kind: "begin-step", node_id: "check", iteration: inflight.iteration });
    expect((st.state.steps ?? []).map((s) => `${s.node_id}:${s.status}`)).toEqual(["scaffold:completed", "code:completed", "check:completed", "code:completed"]);
    expect(st.state.invocations[0]!.rounds.length).toBe(2);
    expect(st.state.invocations[0]!.rounds[0]!.status).toBe("completed");

    // The component changed: a continuation starts at its first step.
    const run2 = startRun(root, { continues: cont.runId });
    park(cont);
    const changed = component("impl-build", "1", ["write", "review"], seq("main", [task("scaffold"), task("docs"), repeat("loop", 3, seq("round", [task("code"), review("check")]))]));
    writeComponent(root, changed);
    bind(run2, "product");
    const c2 = contextFor(root, run2.runId, approvePhase(root, run2.runId, "product", "build"));
    const st2 = enterComponent(c2);
    expect(st2.carry).toMatchObject({ carried: false });
    expect(st2.next).toMatchObject({ kind: "begin-step", node_id: "scaffold" });
    expect(st2.state.steps ?? []).toEqual([]);
  });
});

describe("assurance on the expanded class graph", () => {
  test("DW15: a build-only component compiles and runs where policy requires quality and security assurance, and the run still cannot pass the quality gate without those reviews", () => {
    const { run, ctx } = setupBuild({ qa: ["quality", "security"] });
    const st = enterComponent(ctx);
    expect(st.admission.composition.qa_obligations).toEqual([
      { kind: "quality", node_ids: [], status: "class-gate", gate: "product.qa" },
      { kind: "security", node_ids: [], status: "class-gate", gate: "product.qa" },
    ]);
    runBuildToExit(ctx);
    exitComponent(ctx);
    expect(route(run, "product.qa", "next")).toMatchObject({ code: 3, out: { refused: "assurance-missing" } });
    // An author of the build cannot give the review.
    expect(refusal(() => acceptAssurance(root, run.runDir, run.runId, { kind: "quality", reviewer: "dev", subjects: [] }))).toBe("reviewer-is-author");
    acceptAssurance(root, run.runDir, run.runId, { kind: "quality", reviewer: "qa1", subjects: [] });
    expect(route(run, "product.qa", "next")).toMatchObject({ code: 3, out: { refused: "assurance-missing", detail: expect.stringContaining("security") } });
    acceptAssurance(root, run.runDir, run.runId, { kind: "security", reviewer: "sec1", subjects: [] });
    expect(route(run, "product.qa", "next").code).toBe(0);
    expect(cursorAt(run)).toBe("d8");
  });

  test("completion is refused without the required assurance records, by the gate evaluator and not only the route guard", () => {
    const { run, ctx } = setupBuild({ qa: ["security"] });
    runBuildToExit(ctx);
    exitComponent(ctx);
    // Past the route guard directly, so only the evaluator stands between the run and the end.
    const loop = { run_id: run.runId };
    for (const [node, outcome] of [["product.qa", "next"], ["d8", "skip"]] as const) {
      expect(routeAtPersistedCursor(run.runDir, root, "product", { ...loop, node_id: node, outcome }).escalated).toBe(false);
    }
    writeProductEvidence(run);
    const refused = route(run, "harvest", "complete");
    expect(refused.out).toMatchObject({ escalated: true, rejection: "completion-gates-blocked" });
    expect(refused.out.detail).toContain("product.qa (failed: no accepted security assurance review");
    acceptAssurance(root, run.runDir, run.runId, { kind: "security", reviewer: "sec1", subjects: [] });
    expect(route(run, "harvest", "complete")).toMatchObject({ code: 0, out: { completed: true } });
  });

  test("DW16: a research-class component runs where security assurance is required, recorded not applicable and shown by status; the product run still needs the review at its quality gate", () => {
    const researcher = component("survey", "1", ["write"], task("survey", { role: "researcher", capabilities: ["research"] }));
    writeComponent(root, researcher);
    writeComponent(root, BUILD_V1);
    writeOverlay(root, "research", { research: { id: "survey", version: "1" } });
    writeOverlay(root, "product", { build: { id: "impl-build", version: "1" } });
    const r = startRun();
    bind(r, "research");
    expect(route(r, "recall", "next").code).toBe(0);
    const rctx = contextFor(root, r.runId, approvePhase(root, r.runId, "research", "research", { phase: "ideate", team: [["ana", "researcher", ["research"]]], qa: ["security"] }));
    const st = enterComponent(rctx);
    expect(st.admission.composition.qa_obligations).toEqual([{ kind: "security", node_ids: [], status: "not_applicable" }]);
    runNextStep(rctx, { who: { researcher: "ana" } });
    exitComponent(rctx);
    expect(cursorAt(r)).toBe("packet");
    const lines = workflowStatusLines(root);
    expect(lines).toContain(`run ${r.runId}: security assurance not applicable in class research (no quality gate)`);
    const status = spawnSync(BUN, [RUN_TRACE, "status", "--cwd", root], { encoding: "utf8" });
    expect(status.stdout).toContain(`run ${r.runId}: security assurance not applicable in class research (no quality gate)`);
    expect(status.stdout).toContain(`run ${r.runId}: component survey@1 at research activation`);

    const p = startRun();
    bind(p, "product");
    routeToBuild(p);
    const pctx = buildProject(p, { qa: ["security"] });
    runBuildToExit(pctx);
    exitComponent(pctx);
    expect(route(p, "product.qa", "next")).toMatchObject({ code: 3, out: { refused: "assurance-missing" } });
    expect(workflowStatusLines(root)).toContain(`run ${p.runId}: security assurance owed at product.qa`);
  });
});

describe("reviewer independence across components, activations and continued runs", () => {
  const PEER = component("peer-review", "1", ["review"], review("assess"));
  const REVIEW_TEAM: Member[] = [["dev", "reviewer", ["review"]], ["rev2", "reviewer", ["review"]]];
  const withPeerNode = (g: WorkflowGraph) => {
    g.nodes = [...(g.nodes ?? []).filter((n) => n?.id !== "end"), { id: "peer-review", station: "implementation", inner_loop: false, component: { id: "peer-review", version: "1" } } as never, { id: "end" } as never];
    g.edges = (g.edges ?? []).map((e) => (e.from === "build" && e.on === "next" ? { ...e, to: "peer-review" } : e));
    g.edges.push({ from: "peer-review", on: "next", to: "product.qa" } as never);
  };

  test("DW17: an agent that authored a lane in a build component is refused as reviewer of that lane in a later review-only component, in the same run and in a continuation", () => {
    writeComponent(root, BUILD_V1);
    writeComponent(root, PEER);
    writeOverlay(root, "product", { build: { id: "impl-build", version: "1" } }, withPeerNode);
    const run = startRun();
    bind(run, "product");
    routeToBuild(run);
    const bctx = buildProject(run);
    runBuildToExit(bctx);
    exitComponent(bctx);
    expect(cursorAt(run)).toBe("peer-review");
    const pctx = contextFor(root, run.runId, approvePhase(root, run.runId, "product", "peer-review", { phase: "qa", team: REVIEW_TEAM }));
    const next = enterComponent(pctx).next;
    expect(next).toMatchObject({ kind: "begin-step", node_id: "assess" });
    if (next.kind !== "begin-step") return;
    expect(refusal(() => beginComponentStep(pctx, { node_id: "assess", iteration: next.iteration, participant: "dev", subjects: ["code"] }))).toBe("reviewer-is-author");
    // Not an author of the lane it judges: a reviewer that only reviewed may judge.
    expect(beginComponentStep(pctx, { node_id: "assess", iteration: next.iteration, participant: "rev2", subjects: ["code"] }).next).toMatchObject({ kind: "resume-step" });
    park(run);

    const cont = startRun(root, { continues: run.runId });
    bind(cont, "product");
    expect(cursorAt(cont)).toBe("peer-review");
    const cctx = contextFor(root, cont.runId, approvePhase(root, cont.runId, "product", "peer-review", { phase: "qa", team: REVIEW_TEAM }));
    const cn = enterComponent(cctx).next;
    if (cn.kind !== "begin-step") throw new Error(JSON.stringify(cn));
    expect(refusal(() => beginComponentStep(cctx, { node_id: "assess", iteration: cn.iteration, participant: "dev", subjects: ["code"] }))).toBe("reviewer-is-author");
    // And again at assurance acceptance.
    expect(refusal(() => acceptAssurance(root, cont.runDir, cont.runId, { kind: "quality", reviewer: "dev", subjects: ["code"] }))).toBe("reviewer-is-author");
  });
});

describe("workspace components and overlays", () => {
  function inProject() {
    // The workspace/child pair, at the layout this build reads.
    layout = buildLayout3Fixture({ layout: 2 });
    const { workspace, project } = layout;
    writeComponent(workspace, BUILD_V1);
    writeOverlay(project, "product", { build: { id: "impl-build", version: "1" } });
    const run = startRun(project);
    bind(run, "product");
    routeToBuild(run);
    return { workspace, project, run };
  }

  test("DW5: a workspace component is used by the project, and editing it voids the project's approval", () => {
    const { workspace, project, run } = inProject();
    const reg = loadComponentRegistry({ cwd: project });
    expect(reg.ok && reg.levels["impl-build@1"]).toBe("workspace");
    const ctx = buildProject(run);
    runNextStep(ctx);
    writeComponent(workspace, component("impl-build", "1", ["write", "review"], seq("main", [task("scaffold"), task("lint"), repeat("loop", 3, seq("round", [task("code"), review("check")]))])));
    expect(refusal(() => enterComponent(contextFor(project, run.runId, ctx.phase)))).toBe("dispatch-refused");
    // Approved again, the changed component starts from its first step.
    const again = enterComponent(buildProject(run));
    expect(again.admission.attachment.component).toEqual({ id: "impl-build", version: "1" });
    expect(again.next).toMatchObject({ kind: "begin-step", node_id: "scaffold" });
    expect(again.state.steps).toEqual([]);
  });

  test("DW5: a project component with the same id shadows the workspace's, and status says so", () => {
    const { project, run } = inProject();
    writeComponent(project, component("impl-build", "1", ["write"], task("only")));
    const reg = loadComponentRegistry({ cwd: project });
    expect(reg.ok && reg.shadowed).toEqual([{ id: "impl-build", project_versions: ["1"], workspace_versions: ["1"] }]);
    const st = enterComponent(buildProject(run));
    expect(st.admission.execution.nodes.map((n) => n.id)).toEqual(["only"]);
    expect(workflowStatusLines(project)).toContain("component impl-build: project 1 shadows workspace 1");
    const status = spawnSync(BUN, [RUN_TRACE, "status", "--cwd", project], { encoding: "utf8" });
    expect(status.stdout).toContain("component impl-build: project 1 shadows workspace 1");
  });

  test("DW5: a workspace overlay that weakens a gate is refused in the project", () => {
    const { workspace, project } = inProject();
    const g = JSON.parse(JSON.stringify(defaultGraph("product"))) as WorkflowGraph;
    g.nodes = (g.nodes ?? []).filter((n) => n?.id !== "d5");
    g.edges = (g.edges ?? []).filter((e) => e.from !== "d5" && e.to !== "d5").concat([{ from: "spec", on: "skip", to: "plan" } as never, { from: "ideate", on: "next", to: "plan" } as never]);
    fs.mkdirSync(path.join(workspace, ".guild", "graphs"), { recursive: true });
    fs.writeFileSync(path.join(workspace, ".guild", "graphs", "product.yaml"), JSON.stringify(g));
    expect(() => loadClassGraph("product", { cwd: project })).toThrow(/overlay rejected/);
  });

  test("DW5: the approval covers the workspace overlay too: editing it voids the project's approval", () => {
    const { workspace, project, run } = inProject();
    const ctx = buildProject(run);
    // The workspace lets the operator skip exploration; the project overlay says nothing about it.
    const g = JSON.parse(JSON.stringify(defaultGraph("product"))) as WorkflowGraph;
    for (const n of g.nodes ?? []) if (n?.id === "product.explore") (n as { skip_when?: string }).skip_when = "operator";
    fs.mkdirSync(path.join(workspace, ".guild", "graphs"), { recursive: true });
    fs.writeFileSync(path.join(workspace, ".guild", "graphs", "product.yaml"), JSON.stringify(g));
    const merged = loadClassGraph("product", { cwd: project });
    expect(merged.workspaceOverlayPath).not.toBeNull();
    expect(merged.graph.nodes?.find((n) => n?.id === "product.explore")).toMatchObject({ skip_when: "operator" });
    expect(refusal(() => admitComponent(contextFor(project, run.runId, ctx.phase)))).toBe("dispatch-refused");
  });
});

describe("the work-loop component verb", () => {
  test("drives a component step by step and refuses a decision that skips the component's exit", () => {
    const { run, ctx } = setupBuild();
    const call = (input: Record<string, unknown>) => {
      const file = path.join(root, `in-${crypto.randomBytes(3).toString("hex")}.json`);
      fs.writeFileSync(file, JSON.stringify({ phase: ctx.phase, ...input }));
      return workLoop(root, "component", "--run-id", run.runId, "--input", file);
    };
    const entered = call({ action: "enter" });
    expect(entered).toMatchObject({ code: 0, out: { next: { kind: "begin-step", node_id: "scaffold" } } });
    const it = entered.out.next.iteration as string;
    expect(call({ action: "begin-step", node_id: "scaffold", iteration: it, participant: "rev" })).toMatchObject({ code: 3, out: { refused: "participant-not-eligible" } });
    expect(call({ action: "begin-step", node_id: "scaffold", iteration: it, participant: "dev" }).out.next).toMatchObject({ kind: "resume-step", node_id: "scaffold" });
    const receipt = path.join(".guild", "runs", run.runId, "handoffs", "scaffold.md");
    fs.mkdirSync(path.dirname(path.join(root, receipt)), { recursive: true });
    fs.writeFileSync(path.join(root, receipt), "done\n");
    expect(call({ action: "complete-step", node_id: "scaffold", iteration: it, outcome: "done", receipt, lane: "scaffold", authors: ["dev"] }).out.next).toMatchObject({ kind: "begin-step", node_id: "code" });
    expect(call({ action: "exit" })).toMatchObject({ code: 3, out: { refused: "component-in-progress" } });
    expect(route(run, "build", "next")).toMatchObject({ code: 3, out: { refused: "component-in-progress" } });
    runBuildToExit(ctx);
    expect(call({ action: "exit" })).toMatchObject({ code: 0, out: { escalated: false } });
    expect(cursorAt(run)).toBe("product.qa");
  });
});

describe("lane context at subagent start", () => {
  test("a dispatched step's context bundle is delivered once to the worker the host starts", () => {
    const { run, ctx } = setupBuild();
    const n = enterComponent(ctx).next;
    if (n.kind !== "begin-step") throw new Error(JSON.stringify(n));
    const bundle = path.join(".guild", "context", run.runId, "developer-scaffold.md");
    fs.mkdirSync(path.dirname(path.join(root, bundle)), { recursive: true });
    fs.writeFileSync(path.join(root, bundle), "# scaffold lane\n\nBuild the skeleton.\n");
    beginComponentStep(ctx, { node_id: n.node_id, iteration: n.iteration, participant: "dev", delivery: { agent: "guild:developer", lane_id: "scaffold", bundle } });
    const hook = path.join(__dirname, "..", "..", "hooks", "subagent-context.ts");
    const fire = () => spawnSync(BUN, [hook], { input: JSON.stringify({ hook_event_name: "SubagentStart", agent_type: "guild:developer", cwd: root }), encoding: "utf8" });
    const out = JSON.parse(fire().stdout);
    expect(out.hookSpecificOutput.hookEventName).toBe("SubagentStart");
    expect(out.hookSpecificOutput.additionalContext).toContain("Build the skeleton.");
    expect(out.hookSpecificOutput.additionalContext).toContain(`Lane scaffold (run ${run.runId})`);
    expect(fire().stdout).toBe("");
  });
});
