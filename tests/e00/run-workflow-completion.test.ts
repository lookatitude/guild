/**
 * Workflow completion: the complete outcome and the end node in each of the
 * five class graphs, the end-dominance overlay rules, the transition journal
 * with cursor recovery and an absorbing end, gate records after the end, the
 * turn-end close decision (a marked run closes at a turn end only when its
 * journal ends at the end), and a continuation that resumes at an invalidated
 * gate.
 *
 * The kill-point legs run the step in a child process that SIGKILLs itself
 * right after its journal record is appended.
 *
 * Complete runs the production gate check, so each run first gets real
 * passing evidence for its class's protected gates. Where a leg appends gate
 * records by hand, the close is given a stand-in reconciler that reads only
 * those records: a gate is blocked when its last record is not `passed`.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  END_NODE_ID,
  WORKFLOW_CLASSES,
  appendGateRecord,
  applyWorkflowGraphOverlay,
  createRealEnv,
  createRunLifecycle,
  currentRoutingSeq,
  finishOrParkRun,
  invalidGateCheckpoint,
  journalEndsAtEnd,
  loadClassGraph,
  nodeActivation,
  readTransitionJournal,
  readWorkflowCursor,
  routeAtPersistedCursor,
  validateWorkflowGraphOverlay,
  type CloseGateReconciler,
  type WorkflowClass,
  type WorkflowGraph,
} from "../../src/domains/lifecycle";
import { closeAtTurnEnd } from "../../src/runtime/hooks/run-close";
import { runWorkLoop } from "../../src/runtime/cli/work-loop";
import { satisfyClassGates } from "./support/gate-evidence";

const FIXTURE = path.join(__dirname, "support", "workflow-proc.ts");
const BUN = Bun.which("bun") ?? "bun";
const savedCwd = process.cwd();
let root = "";

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-wf-complete-")));
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nkind: project\n");
});
afterEach(() => {
  process.chdir(savedCwd);
  fs.rmSync(root, { recursive: true, force: true });
});

interface Run {
  readonly runId: string;
  readonly bindingRef: string;
  readonly runDir: string;
}

const env = () => createRealEnv(root, (requested) => ({ requested, resolved: "unknown" as never }));
const resolveHost = ((requested: string) => ({ requested, resolved: "unknown" })) as never;

function startRun(opts: { continues?: string } = {}): Run {
  const runId = `run-20261204-000000-wf-${crypto.randomBytes(4).toString("hex")}`;
  const bindingRef = `rb-${crypto.randomBytes(16).toString("hex")}`;
  createRunLifecycle({ ...env(), reservedStart: { run_id: runId, binding_ref: bindingRef } }).startRun({
    ...(opts.continues ? { continues: opts.continues } : {}),
    command: "/guild:build", arguments: {}, cwd: root, root, target_kind: "existing_guild_project",
    workspace: { is_workspace: false, root }, project: "wf", host_requested: "auto", model_tier_policy: "n/a",
    ignore_policy: "n/a", scan_policy: "n/a", initiative: null, run_class: "full",
  });
  return { runId, bindingRef, runDir: path.join(root, ".guild", "runs", runId) };
}

function workLoop(...argv: string[]): { code: number; out: any } {
  return runWorkLoop([...argv, "--cwd", root]) as { code: number; out: any };
}
const bind = (run: Run, klass: WorkflowClass) => workLoop("bind", "--run-id", run.runId, "--class", klass, "--source", "typed_verb");
const route = (run: Run, node: string, outcome: string) =>
  workLoop("route", "--run-id", run.runId, "--decision", JSON.stringify({ run_id: run.runId, node_id: node, outcome }));

/** The stand-in gate reconciler: blocked gates are those whose last gate record is not passed. */
const journalGates: CloseGateReconciler = (ctx) => invalidGateCheckpoint(readTransitionJournal(ctx.run_dir)).gates;

function turnEnd(run: Run, reconcileGates?: CloseGateReconciler): string {
  process.chdir(root);
  try {
    return closeAtTurnEnd(root, run.runId, { tag: "test", bindingRef: run.bindingRef, resolveHost, ...(reconcileGates ? { reconcileGates } : {}) });
  } finally {
    process.chdir(savedCwd);
  }
}

const read = (p: string): string | null => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);
const closeRecord = (run: Run) => JSON.parse(read(path.join(run.runDir, "provenance.json")) ?? "null");
const summaryPath = (run: Run) => path.join(root, ".guild", "memory", "summaries", `${run.runId}.md`);
const terminalLines = (run: Run): number =>
  (read(path.join(run.runDir, "logs", "v1.4-events.jsonl")) ?? "").split("\n").filter((l) => l.includes('"event_name":"run_closed"')).length;
const graphOf = (klass: WorkflowClass): WorkflowGraph => loadClassGraph(klass, { cwd: root }).graph;

/** Decisions from the entry to harvest along next/skip edges (shortest path). */
function pathToHarvest(klass: WorkflowClass): Array<{ node: string; outcome: string; to: string }> {
  const g = graphOf(klass);
  const prev = new Map<string, { node: string; outcome: string; to: string }>();
  const seen = new Set([g.entry!]);
  const queue = [g.entry!];
  while (queue.length > 0) {
    const at = queue.shift()!;
    if (at === "harvest") break;
    for (const e of g.edges ?? []) {
      if (e.from !== at || typeof e.to !== "string" || !["next", "skip"].includes(e.on) || seen.has(e.to)) continue;
      seen.add(e.to);
      prev.set(e.to, { node: at, outcome: e.on, to: e.to });
      queue.push(e.to);
    }
  }
  const steps: Array<{ node: string; outcome: string; to: string }> = [];
  for (let n = "harvest"; prev.has(n); n = prev.get(n)!.node) steps.unshift(prev.get(n)!);
  expect(steps.at(-1)?.to).toBe("harvest");
  return steps;
}

function routeToHarvest(run: Run, klass: WorkflowClass, onNode?: (node: string) => void): void {
  for (const s of pathToHarvest(klass)) {
    onNode?.(s.node);
    expect(route(run, s.node, s.outcome).code).toBe(0);
  }
  expect(readWorkflowCursor(run.runDir)?.node_id).toBe("harvest");
  satisfyClassGates({ root, ...run }, klass);
}

/** The final learning checkpoint the earlier Stop handlers write. */
function writeFinalCheckpoint(run: Run): string {
  const file = path.join(run.runDir, "learning", `reflection-${run.runId}.yaml`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, "schema_version: guild.learning_checkpoint.v1\nphase: reflection\n");
  return file;
}

function kill(...args: string[]): string {
  const r = spawnSync(BUN, [FIXTURE, ...args], { encoding: "utf8" });
  expect(r.stdout).toContain("dying");
  expect(r.signal).toBe("SIGKILL");
  return r.stdout;
}

const routingCount = (run: Run) => readTransitionJournal(run.runDir).filter((r) => r.kind === "routing").length;

describe("the end node and the complete outcome", () => {
  test("each shipped graph has an end node with no station and no edge out, entered only from harvest on complete", () => {
    for (const klass of WORKFLOW_CLASSES) {
      const g = graphOf(klass);
      expect(g.nodes?.find((n) => n.id === END_NODE_ID)).toEqual({ id: END_NODE_ID });
      expect((g.edges ?? []).filter((e) => e.from === END_NODE_ID)).toEqual([]);
      expect((g.edges ?? []).filter((e) => e.to === END_NODE_ID)).toEqual([{ from: "harvest", on: "complete", to: END_NODE_ID }]);
      expect(g.edges).toContainEqual({ from: "harvest", on: "harvest", to: "harvest" });
    }
  });

  for (const klass of WORKFLOW_CLASSES) {
    test(`${klass}: complete on harvest finishes the run at that turn end, after its final checkpoint, with a memory summary; harvest, skip, replan and escalate do not`, () => {
      const run = startRun();
      expect(bind(run, klass).code).toBe(0);
      routeToHarvest(run, klass);
      expect(turnEnd(run)).toBe("incomplete");
      for (const outcome of ["harvest", "skip", "replan", "escalate"]) {
        route(run, "harvest", outcome);
        expect(journalEndsAtEnd(run.runDir)).toBe(false);
        expect(turnEnd(run)).toBe("incomplete");
        expect(fs.existsSync(path.join(run.runDir, "provenance.json"))).toBe(false);
      }
      const done = route(run, "harvest", "complete");
      expect(done.code).toBe(0);
      expect(done.out.completed).toBe(true);
      expect(readWorkflowCursor(run.runDir)?.node_id).toBe(END_NODE_ID);
      // Still open until the turn ends.
      expect(fs.existsSync(path.join(run.runDir, "provenance.json"))).toBe(false);
      const checkpoint = writeFinalCheckpoint(run);
      expect(turnEnd(run)).toBe("closed");
      const rec = closeRecord(run);
      expect(rec.status).toBe("closed");
      // The close record is scrubbed, so the path is compared by its tail.
      expect(rec.final_learning_checkpoint).toEqual(expect.stringMatching(new RegExp(`${path.basename(checkpoint).slice(-14).replace(".", "\\.")}$`)));
      expect(fs.existsSync(summaryPath(run))).toBe(true);
    });
  }

  test("an overlay that removes the end edge, or the end node, is refused", () => {
    for (const klass of WORKFLOW_CLASSES) {
      const g = graphOf(klass);
      const noEdge = { ...g, edges: (g.edges ?? []).filter((e) => e.to !== END_NODE_ID) };
      expect(validateWorkflowGraphOverlay(g, noEdge).violations.map((v) => v.rule)).toContain("end-edge-missing");
      expect(() => applyWorkflowGraphOverlay(g, noEdge)).toThrow(/end/);
      const noNode = { ...noEdge, nodes: (g.nodes ?? []).filter((n) => n.id !== END_NODE_ID) };
      expect(validateWorkflowGraphOverlay(g, noNode).violations.map((v) => v.rule)).toContain("end-node-missing");
      const stationed = { ...g, nodes: (g.nodes ?? []).map((n) => (n.id === END_NODE_ID ? { ...n, station: "harvest" } : n)) };
      expect(validateWorkflowGraphOverlay(g, stationed).violations.map((v) => v.rule)).toContain("end-node-not-terminal");
      const outOfEnd = { ...g, edges: [...(g.edges ?? []), { from: END_NODE_ID, on: "next", to: "harvest" }] };
      expect(validateWorkflowGraphOverlay(g, outOfEnd).violations.map((v) => v.rule)).toContain("end-node-not-terminal");
    }
  });

  test("a project overlay file that drops the end edge fails to load", () => {
    fs.mkdirSync(path.join(root, ".guild", "graphs"), { recursive: true });
    const g = graphOf("research");
    const edges = (g.edges ?? []).filter((e) => e.to !== END_NODE_ID).map((e) => `  - ${JSON.stringify(e)}`).join("\n");
    fs.writeFileSync(path.join(root, ".guild", "graphs", "research.yaml"), `schema_version: "guild.workflow_graph.v1"\nclass: "research"\nedges:\n${edges}\n`);
    expect(() => loadClassGraph("research", { cwd: root })).toThrow(/end/);
  });

  test("complete is refused, naming the gate, while a protected gate has not passed", () => {
    const run = startRun();
    bind(run, "product");
    routeToHarvest(run, "product");
    const r = routeAtPersistedCursor(run.runDir, root, "product", { run_id: run.runId, node_id: "harvest", outcome: "complete" }, { evaluateGates: () => ["product.qa"] });
    expect(r.escalated).toBe(true);
    expect(r.rejection).toBe("completion-gates-blocked");
    expect(r.detail).toContain("product.qa");
    expect(journalEndsAtEnd(run.runDir)).toBe(false);
    expect(readWorkflowCursor(run.runDir)?.node_id).toBe("harvest");
    expect(turnEnd(run)).toBe("incomplete");
  });
});

describe("end dominance", () => {
  /** Is `node` reachable from `entry` with `without` removed? */
  function reachable(g: WorkflowGraph, node: string, without: string): boolean {
    if (g.entry === without) return false;
    const seen = new Set<string>([g.entry!]);
    const stack = [g.entry!];
    while (stack.length > 0) {
      const at = stack.pop()!;
      for (const e of g.edges ?? []) {
        if (e.from !== at || typeof e.to !== "string" || e.to === without || seen.has(e.to)) continue;
        seen.add(e.to);
        stack.push(e.to);
      }
    }
    return seen.has(node);
  }

  test("all five shipped graphs pass: every protected gate lies on every path to end", () => {
    for (const klass of WORKFLOW_CLASSES) {
      const g = graphOf(klass);
      const result = validateWorkflowGraphOverlay(g);
      expect(result.violations).toEqual([]);
      for (const gate of ["product.qa", "d5", "d8", "ops.first-run"].filter((id) => g.nodes?.some((n) => n.id === id))) {
        expect(reachable(g, END_NODE_ID, gate)).toBe(false);
      }
    }
  });

  test("an overlay that routes from intake to harvest to the end is refused", () => {
    const g = graphOf("product");
    const overlay = { ...g, edges: [...(g.edges ?? []), { from: "intake", on: "skip", to: "harvest" }] };
    const rules = validateWorkflowGraphOverlay(g, overlay).violations;
    expect(rules.filter((v) => v.rule === "end-ungated").map((v) => v.detail).join(" ")).toMatch(/d5.*product\.qa.*d8|d5/);
    expect(() => applyWorkflowGraphOverlay(g, overlay)).toThrow(/does not dominate 'end'/);
  });

  test("no other edge may enter end, from this class or by handoff", () => {
    const g = graphOf("debug");
    const extra = { ...g, edges: [...(g.edges ?? []), { from: "recall", on: "complete", to: END_NODE_ID }] };
    expect(validateWorkflowGraphOverlay(g, extra).violations.map((v) => v.rule)).toContain("end-edge-foreign");
    const handoff = { ...g, edges: [...(g.edges ?? []), { from: "recall", on: "change_class", to: { class: "research", entry: END_NODE_ID }, change_class: "research" }] };
    expect(validateWorkflowGraphOverlay(g, handoff).violations.map((v) => v.rule)).toContain("end-edge-foreign");
  });
});

describe("the transition journal", () => {
  test("bind writes sequence 0 before the entry node works; each routed decision appends one record with cursor before and after, class, graph id and hash, and validation", () => {
    const run = startRun();
    bind(run, "debug");
    const [first] = readTransitionJournal(run.runDir);
    expect(first).toMatchObject({ kind: "routing", seq: 0, decision: null, cursor_before: null, class: "debug", graph_id: "debug.default", validation: { ok: true } });
    expect(first!.kind === "routing" && first!.cursor_after.node_id).toBe("recall");
    const [s] = pathToHarvest("debug");
    route(run, s!.node, s!.outcome);
    const rec = readTransitionJournal(run.runDir)[1]!;
    expect(rec).toMatchObject({ kind: "routing", seq: 1, class: "debug", validation: { ok: true }, entered: true });
    if (rec.kind !== "routing") throw new Error("routing");
    expect(rec.cursor_before?.node_id).toBe("recall");
    expect(rec.cursor_after.node_id).toBe(s!.to);
    expect(rec.graph_hash).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(bind(run, "debug").out.bound).toBe(false);
    expect(routingCount(run)).toBe(2);
  });

  test("killed after the end transition is journaled and before the cursor is replaced: the turn end still finishes the run", () => {
    const run = startRun();
    bind(run, "research");
    routeToHarvest(run, "research");
    kill("route", root, run.runId, "research", JSON.stringify({ run_id: run.runId, node_id: "harvest", outcome: "complete" }));
    expect(journalEndsAtEnd(run.runDir)).toBe(true);
    expect(readWorkflowCursor(run.runDir)?.node_id).toBe("harvest");
    expect(turnEnd(run)).toBe("closed");
    expect(closeRecord(run).status).toBe("closed");
  });

  test("killed after the end transition is journaled: the next step corrects the cursor from the journal, and the turn end finishes the run", () => {
    const run = startRun();
    bind(run, "init");
    routeToHarvest(run, "init");
    kill("route", root, run.runId, "init", JSON.stringify({ run_id: run.runId, node_id: "harvest", outcome: "complete" }));
    const before = routingCount(run);
    const next = route(run, "harvest", "harvest");
    expect(next.out.absorbed).toBe(true);
    expect(next.out.recovered).toBe(true);
    expect(readWorkflowCursor(run.runDir)?.node_id).toBe(END_NODE_ID);
    expect(routingCount(run)).toBe(before);
    expect(turnEnd(run)).toBe("closed");
  });

  test("killed after a mid-graph transition: the next step routes from the journal's cursor, not the stale file", () => {
    const run = startRun();
    bind(run, "product");
    const [a, b] = pathToHarvest("product");
    kill("route", root, run.runId, "product", JSON.stringify({ run_id: run.runId, node_id: a!.node, outcome: a!.outcome }));
    expect(readWorkflowCursor(run.runDir)?.node_id).toBe(a!.node);
    const r = route(run, b!.node, b!.outcome);
    expect(r.code).toBe(0);
    expect(r.out.recovered).toBe(true);
    expect(readWorkflowCursor(run.runDir)?.node_id).toBe(b!.to);
  });

  test("after the end, a repeated complete and any other decision return the recorded result and append nothing; the turn end finishes the run", () => {
    const run = startRun();
    bind(run, "ops");
    routeToHarvest(run, "ops");
    const done = route(run, "harvest", "complete");
    const bytes = read(path.join(run.runDir, "transitions.jsonl"));
    for (const [node, outcome] of [["harvest", "complete"], ["harvest", "harvest"], ["end", "next"], ["harvest", "escalate"], ["ops.first-run", "next"]] as const) {
      const again = route(run, node, outcome);
      expect(again.code).toBe(0);
      expect(again.out).toMatchObject({ absorbed: true, completed: true, escalated: false, seq: done.out.seq });
      expect(again.out.cursor.node_id).toBe(END_NODE_ID);
    }
    expect(read(path.join(run.runDir, "transitions.jsonl"))).toBe(bytes);
    expect(turnEnd(run)).toBe("closed");
  });
});

describe("the turn-end close decision", () => {
  test("a marked run whose journal does not end at the end is not closed by a turn end; one that does is closed exactly once", () => {
    const run = startRun();
    expect(turnEnd(run)).toBe("incomplete");
    bind(run, "research");
    expect(turnEnd(run)).toBe("incomplete");
    routeToHarvest(run, "research");
    expect(turnEnd(run)).toBe("incomplete");
    expect(fs.existsSync(path.join(run.runDir, "provenance.json"))).toBe(false);
    route(run, "harvest", "complete");
    expect(turnEnd(run)).toBe("closed");
    const eventId = closeRecord(run).terminal_trace_event.event_id;
    expect(turnEnd(run)).toBe("already_closed");
    expect(turnEnd(run)).toBe("already_closed");
    expect(closeRecord(run).terminal_trace_event.event_id).toBe(eventId);
    expect(terminalLines(run)).toBe(1);
  });

  test("a managed launch's run is never closed at turn end, even at the end", () => {
    const run = startRun();
    bind(run, "debug");
    routeToHarvest(run, "debug");
    route(run, "harvest", "complete");
    fs.writeFileSync(path.join(run.runDir, "attempt.json"), JSON.stringify({ schema_version: "guild.stack.managed_run_attempt.v1", attempt_id: "attempt-1", state: "running" }));
    expect(turnEnd(run)).toBe("managed");
    expect(turnEnd(run)).toBe("managed");
    expect(fs.existsSync(path.join(run.runDir, "provenance.json"))).toBe(false);
  });

  test("with no turn-end hook, session end or guild run close finishes a run at the end and parks any other", () => {
    const a = startRun();
    bind(a, "research");
    routeToHarvest(a, "research");
    route(a, "harvest", "complete");
    process.chdir(root);
    try {
      expect(finishOrParkRun(root, a.runId, a.bindingRef)).toBe("closed");
    } finally {
      process.chdir(savedCwd);
    }
    expect(closeRecord(a).status).toBe("closed");
    const b = startRun();
    bind(b, "research");
    process.chdir(root);
    try {
      expect(finishOrParkRun(root, b.runId, b.bindingRef)).toBe("resumable");
    } finally {
      process.chdir(savedCwd);
    }
    expect(closeRecord(b).status).toBe("resumable");
  });
});

/** The gate a class's continuation test invalidates, and the node its evidence was gathered at. */
function gateFor(klass: WorkflowClass): { gate: string; node: string } {
  if (klass === "product") return { gate: "product.qa", node: "product.qa" };
  if (klass === "ops") return { gate: "ops.first-run", node: "ops.first-run" };
  return { gate: "review", node: pathToHarvest(klass)[1]?.node ?? pathToHarvest(klass)[0]!.node };
}

describe("gate records after the end, and continuation", () => {
  for (const klass of WORKFLOW_CLASSES) {
    test(`${klass}: reached the end, a gate invalidated, parked by guild run close, continued, resumes at that gate, and the new run completes and closes`, () => {
      const { gate, node } = gateFor(klass);
      const parked = startRun();
      bind(parked, klass);
      let checkpoint = -1;
      routeToHarvest(parked, klass, (at) => {
        if (at === node && checkpoint < 0) {
          checkpoint = currentRoutingSeq(parked.runDir)!;
          appendGateRecord(parked.runDir, { run_id: parked.runId, gate, outcome: "passed" });
        }
      });
      expect(checkpoint).toBeGreaterThanOrEqual(0);
      route(parked, "harvest", "complete");
      appendGateRecord(parked.runDir, { run_id: parked.runId, gate, outcome: "invalidated", checkpoint, reason: "the change needs more work" });
      expect(journalEndsAtEnd(parked.runDir)).toBe(true);
      expect(turnEnd(parked, journalGates)).toBe("blocked");
      expect(fs.existsSync(path.join(parked.runDir, "provenance.json"))).toBe(false);
      process.chdir(root);
      try {
        expect(finishOrParkRun(root, parked.runId, parked.bindingRef, { reconcileGates: journalGates })).toBe("resumable");
      } finally {
        process.chdir(savedCwd);
      }
      expect(closeRecord(parked).status).toBe("resumable");

      const cont = startRun({ continues: parked.runId });
      const bound = bind(cont, klass);
      expect(bound.out.replay).toMatchObject({ stopped: "checkpoint", checkpoint, invalid_gates: [gate] });
      expect(readWorkflowCursor(cont.runDir)?.node_id).toBe(node);
      expect(readTransitionJournal(cont.runDir).filter((r) => r.kind === "routing" && r.replayed_from).length).toBe(bound.out.replay.replayed.length);
      // New evidence for the gate in the new run, then on to the end.
      appendGateRecord(cont.runDir, { run_id: cont.runId, gate, outcome: "passed" });
      const rest = pathToHarvest(klass);
      for (const s of rest.slice(rest.findIndex((s) => s.node === node))) expect(route(cont, s.node, s.outcome).code).toBe(0);
      satisfyClassGates({ root, ...cont }, klass);
      expect(route(cont, "harvest", "complete").out.completed).toBe(true);
      expect(turnEnd(cont, journalGates)).toBe("closed");
      expect(closeRecord(cont).status).toBe("closed");
    });
  }

  test("after the end, a report invalidated then repaired, each a gate record: the next turn end still finds the run complete and closes it", () => {
    const run = startRun();
    bind(run, "product");
    routeToHarvest(run, "product");
    route(run, "harvest", "complete");
    const at = currentRoutingSeq(run.runDir)!;
    appendGateRecord(run.runDir, { run_id: run.runId, gate: "review", outcome: "invalidated", checkpoint: at });
    expect(journalEndsAtEnd(run.runDir)).toBe(true);
    expect(turnEnd(run, journalGates)).toBe("blocked");
    appendGateRecord(run.runDir, { run_id: run.runId, gate: "review", outcome: "passed", checkpoint: at });
    expect(journalEndsAtEnd(run.runDir)).toBe(true);
    expect(turnEnd(run, journalGates)).toBe("closed");
  });

  test("killed after each gate write after the end: the journal leaves the same result", () => {
    const run = startRun();
    bind(run, "debug");
    routeToHarvest(run, "debug");
    route(run, "harvest", "complete");
    const at = String(currentRoutingSeq(run.runDir));
    kill("gate", root, run.runId, "review", "invalidated", at);
    expect(journalEndsAtEnd(run.runDir)).toBe(true);
    expect(invalidGateCheckpoint(readTransitionJournal(run.runDir)).gates).toEqual(["review"]);
    expect(turnEnd(run, journalGates)).toBe("blocked");
    kill("gate", root, run.runId, "review", "passed", at);
    expect(journalEndsAtEnd(run.runDir)).toBe(true);
    expect(invalidGateCheckpoint(readTransitionJournal(run.runDir)).gates).toEqual([]);
    expect(turnEnd(run, journalGates)).toBe("closed");
  });
});

describe("entry checkpoints and activations", () => {
  test("an operations run has a checkpoint for its protected entry gate from the journal's first record", () => {
    const run = startRun();
    bind(run, "ops");
    expect(readTransitionJournal(run.runDir)[0]).toMatchObject({ seq: 0, kind: "routing" });
    expect(currentRoutingSeq(run.runDir)).toBe(0);
    const g = appendGateRecord(run.runDir, { run_id: run.runId, gate: "ops.first-run", outcome: "passed" });
    expect(g.checkpoint).toBe(0);
    expect(nodeActivation(run.runDir, "ops.first-run")).toBe(0);
  });

  test("a crash at bind before any routed decision: the entry node's activation is the same after restart", () => {
    for (const klass of ["ops", "product"] as const) {
      const run = startRun();
      kill("bind", root, run.runId, klass);
      expect(readWorkflowCursor(run.runDir)).toBeNull();
      expect(routingCount(run)).toBe(1);
      const entry = graphOf(klass).entry!;
      expect(nodeActivation(run.runDir, entry)).toBe(0);
      const again = bind(run, klass);
      expect(again.out.bound).toBe(false);
      expect(readWorkflowCursor(run.runDir)?.node_id).toBe(entry);
      expect(routingCount(run)).toBe(1);
      expect(nodeActivation(run.runDir, entry)).toBe(0);
    }
  });

  test("a second entry into a node is a new activation", () => {
    const run = startRun();
    bind(run, "product");
    const steps = pathToHarvest("product");
    for (const s of steps.slice(0, steps.findIndex((s) => s.node === "build") + 1)) route(run, s.node, s.outcome);
    const first = nodeActivation(run.runDir, "product.qa");
    expect(first).not.toBeNull();
    route(run, "product.qa", "replan");
    route(run, "build", "next");
    const second = nodeActivation(run.runDir, "product.qa");
    expect(second).toBeGreaterThan(first!);
  });
});
