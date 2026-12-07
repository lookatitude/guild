/**
 * `guild run continue`: the continuing start and its crash and marker
 * handling, the replay initializer that stops at the earliest checkpoint of a
 * gate that no longer holds, inherited gates and lanes, and the receipt
 * resolver, over real runs started by the shared start and parked by the
 * shared close.
 *
 * Review, verification and quality review are written as their skills write
 * them, citing the manifest `guild gate inputs` wrote, and recorded by the
 * post-write handler's recorder (recordReportGate). Team approvals are a
 * proposal and the user's decision recorded through `team-decide record`, which
 * records the approval with the manifest of what it approved.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  StackFacade,
  appendGateRecord,
  createContinuationMarker,
  createRealEnv,
  createRunLifecycle,
  currentRoutingSeq,
  finishOrParkRun,
  gatesNotHolding,
  loadClassGraph,
  loadRunBinding,
  loadRunState,
  readRunMeta,
  readTransitionJournal,
  readWorkflowCursor,
  reconcileParkedRun,
  recordReportGate,
  resolveGateReport,
  routeAtPersistedCursor,
  runViewById,
  sweepRunLifetimes,
  upsertLane,
  validateRunRecordDir,
  type WorkflowClass,
} from "../../src/domains/lifecycle";
import { readLifetimePolicy } from "../../src/domains/config";
import { startRunOnly } from "../../src/runtime/hooks/run-trace";
import { runSessionVerb } from "../../src/runtime/cli/session-verbs";
import { runWorkLoop } from "../../src/runtime/cli/work-loop";
import { checkRunReceipts } from "../../src/runtime/cli/check-handoff-receipts";
import { COMMANDS, admitCommand } from "../../src/runtime/cli/guild";
import { stackValidator } from "../../src/domains/lifecycle/stack/stack-contract-validator";
import { main as teamDecide } from "../../src/runtime/cli/team-decide";
import { approveTeam, gateInputs, writeQualityReport, type EvidenceRun } from "./support/gate-evidence";

const FIXTURE = path.join(__dirname, "support", "continue-proc.ts");
const BUN = Bun.which("bun") ?? "bun";
const DAY = 86_400_000;
const SLUG = "feature";
const resolveHost = (requested: string) => ({ requested, resolved: (requested === "auto" ? "claude" : requested) as never });

let root = "";
let home = "";
const savedCwd = process.cwd();
const saved: Record<string, string | undefined> = {};
const ENV_KEYS = ["GUILD_STATE_HOME", "GUILD_CACHE_HOME", "GUILD_RUN_ID", "GUILD_RUN_BINDING_REF", "CLAUDECODE"] as const;

beforeEach(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-continue-")));
  root = path.join(home, "project");
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nkind: project\n");
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  process.env["GUILD_STATE_HOME"] = path.join(home, "state");
  process.env["GUILD_CACHE_HOME"] = path.join(home, "cache");
  delete process.env["GUILD_RUN_ID"];
  delete process.env["GUILD_RUN_BINDING_REF"];
  delete process.env["CLAUDECODE"];
});
afterEach(() => {
  process.chdir(savedCwd);
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  fs.rmSync(home, { recursive: true, force: true });
});

// ── runs, sessions, routing ─────────────────────────────────────────────────

const runDir = (id: string): string => path.join(root, ".guild", "runs", id);
const ref = (id: string): string => loadRunBinding({ root, run_id: id })!.binding_ref;

function start(opts: { continues?: string; run_class?: "full" | "lightweight" } = {}): string {
  const id = startRunOnly(root, resolveHost, { command: "/guild:build", ...opts });
  if (id === null) throw new Error("start failed");
  return id;
}

function park(id: string): string {
  process.chdir(root);
  try {
    return finishOrParkRun(root, id, ref(id));
  } finally {
    process.chdir(savedCwd);
  }
}

function closeRun(id: string, status: "closed" | "failed"): void {
  process.chdir(root);
  try {
    createRunLifecycle(createRealEnv(root, resolveHost)).closeRun(id, { status, binding_ref: ref(id) });
  } finally {
    process.chdir(savedCwd);
  }
}

function ensure(args: string[] = []): { run_id: string; token: string } {
  const r = runSessionVerb(["ensure", "--cwd", root, ...args], { ...process.env });
  expect(r.code).toBe(0);
  return JSON.parse(r.stdout);
}

interface Continued {
  run_id: string;
  continues: string;
  previous_run_id: string;
  previous_run: string;
  init: any;
}

function cont(token: string, parked: string): Continued {
  const r = runSessionVerb(["continue", parked, "--session", token, "--cwd", root], { ...process.env });
  expect(r.stderr).toBe("");
  expect(r.code).toBe(0);
  return JSON.parse(r.stdout);
}

/** Continue `parked` from a fresh session. */
const continueFresh = (parked: string): Continued => cont(ensure().token, parked);

const workLoop = (...argv: string[]) => runWorkLoop([...argv, "--cwd", root]) as { code: number; out: any };
const bind = (id: string, klass: WorkflowClass) => workLoop("bind", "--run-id", id, "--class", klass, "--source", "typed_verb");
function route(id: string, node: string, outcome: string, extra: Record<string, unknown> = {}): any {
  const r = workLoop("route", "--run-id", id, "--decision", JSON.stringify({ run_id: id, node_id: node, outcome, ...extra }));
  expect(r.code).toBe(0);
  return r.out;
}
const cursorOf = (id: string) => readWorkflowCursor(runDir(id));
const complete = (id: string) => routeAtPersistedCursor(runDir(id), root, "product", { run_id: id, node_id: "harvest", outcome: "complete" });
const seqNow = (id: string): number => currentRoutingSeq(runDir(id))!;

/** Route a product run from its entry along next/skip edges until the cursor is on `target`. */
function routeTo(id: string, target: string): void {
  const g = loadClassGraph("product", { cwd: root }).graph;
  for (let guard = 0; cursorOf(id)!.node_id !== target; guard++) {
    expect(guard).toBeLessThan(20);
    const at = cursorOf(id)!.node_id;
    const edge = (g.edges ?? []).find((e) => e.from === at && e.on === "next" && typeof e.to === "string")
      ?? (g.edges ?? []).find((e) => e.from === at && e.on === "skip" && typeof e.to === "string");
    route(id, at, edge!.on);
  }
}

function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[path.relative(dir, p)] = `${crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex")}:${fs.statSync(p).mtimeMs}`;
    }
  };
  walk(dir);
  return out;
}

// ── plan, receipts, gates ───────────────────────────────────────────────────

const put = (rel: string, body: string): void => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), body);
};
const PLAN = `.guild/plan/${SLUG}.md`;
const SPEC = `.guild/spec/${SLUG}.md`;

function writePlan(lanes: readonly string[], extra = ""): void {
  put(PLAN, `# Plan\n\n${lanes.map((l) => `## Lane: ${l}\n- task-id: ${l}\n- owner: dev\n- scope: ${l} work${extra}\n`).join("\n")}`);
}

function receiptBody(task: string, note = "fixture"): string {
  const env = { schema_version: "guild.handoff.v2", task_id: task, tier: "mid", status: "done", summary: `lane ${task} ${note}`, artifacts: ["src/a.ts:1"], issues: [] };
  return [
    "---",
    "schema_version: guild.handoff_receipt.v1",
    `task_id: ${task}`,
    "specialist: dev",
    "model_family: claude",
    "host: claude-code",
    "generated_at: 2026-12-04T00:00:00.000Z",
    "---",
    "",
    "## changed_files\n- src/a.ts\n",
    "## opens_for\n- lead\n",
    "## assumptions\n- none\n",
    "## evidence\n- tests pass\n",
    "## followups\n- none\n",
    "```guild.handoff.v2",
    JSON.stringify(env, null, 2),
    "```",
    "",
  ].join("\n");
}

const receiptKey = (id: string, task: string) => `.guild/runs/${id}/handoffs/dev-${task}.md`;

/** A lane completed in `id`: its receipt and its run-state entry. */
function completeLane(id: string, task: string): void {
  put(receiptKey(id, task), receiptBody(task));
  upsertLane(runDir(id), { runId: id, planSlug: SLUG }, task, { status: "done", receipt_ref: `handoffs/dev-${task}.md` });
}

const ev = (id: string): EvidenceRun => ({ root, runId: id, bindingRef: ref(id), runDir: runDir(id) });

/** The checkpoint of a gate's deciding record. */
const checkpointOf = (id: string, gate: string): number => (readTransitionJournal(runDir(id)).filter((r: any) => r.kind === "gate" && r.gate === gate).at(-1) as any).checkpoint;

/** Record a report gate as the post-write handler does; returns its checkpoint. */
function record(id: string, gate: string): number {
  expect(recordReportGate(root, id, gate)).not.toBeNull();
  return checkpointOf(id, gate);
}

/** The review: take its manifest, write review.md with a passing row per planned lane, record it. */
function review(id: string, lanes: readonly string[]): number {
  const cite = gateInputs(ev(id), "review", SLUG);
  put(`.guild/runs/${id}/review.md`, ["# Review", "", "| specialist | task-id | Stage 1 | Stage 2 | failing check |", "|---|---|---|---|---|", ...lanes.map((l) => `| dev | ${l} | pass | pass | |`), "", "## Blockers", "- none", "", cite, "", "Verdict: pass", ""].join("\n"));
  return record(id, "review");
}

/** Verification: take its manifest, write a passing verify.md, record it. */
function verify(id: string): number {
  const cite = gateInputs(ev(id), "verify-done", SLUG);
  const checks = ["tests", "scope", "success-criteria", "followups", "assumptions", "dispatch-integrity"];
  put(`.guild/runs/${id}/verify.md`, [`# Verify — ${id}`, "Overall status: pass", "", ...checks.map((c) => `- ${c}: pass — evidence`), "", cite, ""].join("\n"));
  return record(id, "verify-done");
}

/** The team gate for a phase: a proposal composed from the plan, and the user's approval recorded through `team-decide record`. */
function approvePhase(id: string, phase: string, decidedAt = "2026-12-05T00:00:00.000Z"): number {
  approveTeam(ev(id), phase, { decision: "none", plan: PLAN });
  const proposal = path.join(runDir(id), "team-plan", `${phase}.proposal.v1.yaml`);
  const argv = ["record", "--proposal", proposal, "--cwd", root, "--decision", "approve", "--decided-by", "operator", "--channel", "interactive_prompt", "--decided-at", decidedAt, "--json"];
  const write = process.stdout.write;
  process.stdout.write = (() => true) as never;
  try {
    expect(teamDecide(argv)).toBe(0);
  } finally {
    process.stdout.write = write;
  }
  return checkpointOf(id, `d5@${phase}`);
}

/** Quality review: the quality report citing its manifest, recorded. */
function quality(id: string): number {
  writeQualityReport(ev(id));
  return record(id, "product.qa");
}

/**
 * A product run planned (team approved at plan), built with lanes A and B, and
 * reviewed at build; `noReview` leaves the review out, for tests about a later
 * gate alone.
 */
function productAtBuild(noReview = false): { id: string; planAt: number; reviewAt: number | null } {
  writePlan(["A", "B"]);
  put(SPEC, "# Spec\n");
  const id = start();
  bind(id, "product");
  routeTo(id, "plan");
  const planAt = approvePhase(id, "plan");
  routeTo(id, "build");
  completeLane(id, "A");
  completeLane(id, "B");
  return { id, planAt, reviewAt: noReview ? null : review(id, ["A", "B"]) };
}

// ── the verb ────────────────────────────────────────────────────────────────

describe("guild run continue", () => {
  test("#12: continue starts a new run whose meta file names the parked run, and writes nothing into the parked run", () => {
    const { id: parked } = productAtBuild();
    expect(park(parked)).toBe("resumable");
    const before = snapshot(runDir(parked));
    const session = ensure();
    const c = cont(session.token, parked);
    expect(c.continues).toBe(parked);
    expect(readRunMeta(runDir(c.run_id))?.continues).toBe(parked);
    expect(snapshot(runDir(parked))).toEqual(before);
    // The session moved to the new run; its token still works, and its previous run was ended.
    expect(c.previous_run_id).toBe(session.run_id);
    expect(c.previous_run).toBe("resumable");
    expect(ensure(["--session", session.token]).run_id).toBe(c.run_id);
  });

  test("#12/#34: killed at each point of the continuing start: no new run, or one that already names its parent; the sweep moves a failed start aside and removes its marker", () => {
    const { id: parked } = productAtBuild();
    park(parked);
    const before = snapshot(runDir(parked));
    for (const at of ["afterStarting", "afterStart", "afterMarker", "beforeReady"]) {
      const session = ensure();
      const known = new Set(fs.readdirSync(path.join(root, ".guild", "runs")));
      const r = spawnSync(BUN, [FIXTURE, root, session.token, parked, at], { encoding: "utf8", env: { ...process.env } });
      expect(r.stdout).toContain("dying");
      expect(r.signal).toBe("SIGKILL");
      const fresh = fs.readdirSync(path.join(root, ".guild", "runs")).filter((n) => n.startsWith("run-") && !known.has(n));
      expect(fresh.length).toBe(at === "afterStarting" ? 0 : 1);
      for (const n of fresh) expect(readRunMeta(runDir(n))?.continues).toBe(parked);
      const report = sweepRunLifetimes(root, { exclude: [session.run_id] });
      expect(report.failed_starts.length).toBe(fresh.length);
      for (const n of fresh) expect(fs.existsSync(runDir(n))).toBe(false);
      // The quarantined run is not a continuation; the parked run is unchanged.
      const view = runViewById(root, parked, readLifetimePolicy(root), Date.now())!;
      expect(view.effective_state).toBe("parked");
      expect(view.continuations).toEqual([]);
      expect(fs.readdirSync(path.join(process.env["GUILD_CACHE_HOME"]!), { recursive: true }).filter((p) => String(p).includes(`continuations/${parked}/run-`))).toEqual([]);
      expect(snapshot(runDir(parked))).toEqual(before);
    }
  });

  test("#13: two sessions continuing the same parked run each get their own run, and the parked run is shown as continued", () => {
    const { id: parked } = productAtBuild();
    park(parked);
    const a = continueFresh(parked);
    const b = continueFresh(parked);
    expect(a.run_id).not.toBe(b.run_id);
    for (const c of [a, b]) expect(readRunMeta(runDir(c.run_id))?.continues).toBe(parked);
    const view = runViewById(root, parked, readLifetimePolicy(root), Date.now())!;
    expect(view.effective_state).toBe("continued");
    expect(view.continuations.map((c) => c.run_id).sort()).toEqual([a.run_id, b.run_id].sort());
  });

  test("refuses an open run, a reconciled run, and a call without a token; the verb is admitted only with session authority", () => {
    const open = start();
    const { token } = ensure();
    const r = runSessionVerb(["continue", open, "--session", token, "--cwd", root], { ...process.env });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("not-parked");
    const parked = start();
    park(parked);
    reconcileParkedRun(root, parked, { status: "failed", reason: "abandoned" });
    expect(runSessionVerb(["continue", parked, "--session", token, "--cwd", root], { ...process.env }).stderr).toContain("not-parked");
    expect(runSessionVerb(["continue", parked, "--cwd", root], { ...process.env }).stderr).toContain("no-token");
    const row = COMMANDS["guild-run"]!;
    expect(row.verbs?.["continue"]).toEqual(["session"]);
    const admitted = admitCommand(row, ["continue", parked, "--session", token, "--cwd", root], { ...process.env }, root);
    expect(admitted.ok && admitted.args).toEqual(["continue", parked, "--session", token, "--cwd", root]);
    expect(admitCommand(row, ["continue", parked], { ...process.env, CLAUDECODE: "1" }, root).ok).toBe(false);
  });
});

// ── what a continuing run takes ─────────────────────────────────────────────

describe("initialization", () => {
  test("#14: fresh binding, baseline, invocation state and budgets; completed lanes inherited with a pointer; resumable lanes re-entered; approval asked again, naming a changed plan", () => {
    const { id: parked } = productAtBuild();
    writePlan(["A", "B", "C"]);
    // Lane C died; its resume checkpoint makes it resumable. Invocation state and a cell budget belong to the parked run.
    upsertLane(runDir(parked), { runId: parked, planSlug: SLUG }, "C", { status: "dead" });
    put(`.guild/runs/${parked}/lanes/C/resume.json`, JSON.stringify({ schema_version: "guild.lane_resume.v1", lane_id: "C", run_id: parked, attempts: 3, last_attempt_at: "2026-12-04T00:00:00.000Z", resumable_at: "2026-12-04T00:00:00.000Z" }));
    put(`.guild/runs/${parked}/workflow-invocations.json`, "{}\n");
    put(`.guild/runs/${parked}/task-cells/c1/advisor-budget.json`, "{}\n");
    park(parked);

    const c = continueFresh(parked);
    const dir = runDir(c.run_id);
    const binding = loadRunBinding({ root, run_id: c.run_id })!;
    expect(binding.state).toBe("open");
    expect(binding.binding_ref).not.toBe(ref(parked));
    expect(fs.existsSync(path.join(dir, "capability", "run-start-snapshot.json"))).toBe(true);
    expect(fs.readFileSync(path.join(dir, "capability", "run-start-snapshot.json"), "utf8")).toContain(c.run_id);
    expect(fs.existsSync(path.join(dir, "workflow-invocations.json"))).toBe(false);
    expect(fs.existsSync(path.join(dir, "task-cells"))).toBe(false);

    const lanes = loadRunState(dir)!.lanes;
    for (const l of ["A", "B"]) {
      expect(lanes[l]!.status).toBe("done");
      expect(lanes[l]!.inherited_from).toMatchObject({ run_id: parked, receipt: `dev-${l}.md` });
      expect(lanes[l]!.receipt_ref).toBe(receiptKey(parked, l));
    }
    expect(lanes["C"]!.status).toBe("pending");
    expect(c.init.resumable_lanes).toEqual(["C"]);
    expect(c.init.approval).toEqual({ required: true, changed: [PLAN] });

    // Unchanged plan since the gates read it (the plan C was added to is now current): approval is still asked, with nothing changed.
    const parked2 = productAtBuild().id;
    park(parked2);
    expect(continueFresh(parked2).init.approval).toEqual({ required: true, changed: [] });
  });
});

// ── replay ──────────────────────────────────────────────────────────────────

describe("replay", () => {
  test("#22: a parked run with no transition journal is continued from the entry of its class", () => {
    const parked = start();
    // A cursor with no journal: the class is known, the path it took is not.
    fs.writeFileSync(path.join(runDir(parked), "workflow-cursor.json"), JSON.stringify({ ...JSON.parse(JSON.stringify(bindScratch("debug"))), run_id: parked }, null, 2));
    expect(readTransitionJournal(runDir(parked))).toEqual([]);
    park(parked);
    const c = continueFresh(parked);
    expect(c.init.replay).toBeNull();
    expect(cursorOf(c.run_id)).toMatchObject({ class: "debug", node_id: loadClassGraph("debug", { cwd: root }).graph.entry });
  });

  test("#22: a journal that goes from product to research to debug is replayed across both changes of class", () => {
    const parked = classChangingRun();
    park(parked);
    const c = continueFresh(parked);
    expect(c.init.replay.stopped).toBe("journal-end");
    expect(cursorOf(c.run_id)).toMatchObject({ class: "debug", node_id: cursorOf(parked)!.node_id });
    const replayedClasses = readTransitionJournal(runDir(c.run_id)).filter((r) => r.kind === "routing").map((r: any) => r.cursor_after.class);
    expect(replayedClasses).toEqual(["product", "research", "research", "debug"]);
  });

  test("#22: a journal whose graph changed at one record is replayed up to that record", () => {
    const parked = classChangingRun();
    park(parked);
    // The research graph changes after parking: replay passes the product record and stops at the first research one.
    const g = loadClassGraph("research", { cwd: root }).graph;
    put(".guild/graphs/research.yaml", `schema_version: "guild.workflow_graph.v1"\nclass: "research"\nnodes:\n${(g.nodes ?? []).map((n) => `  - ${JSON.stringify(n.id === "packet" ? { ...n, inner_loop: !n.inner_loop } : n)}`).join("\n")}\n`);
    const c = continueFresh(parked);
    expect(c.init.replay.stopped).toBe("graph-changed");
    expect(c.init.replay.replayed).toEqual([1]);
    expect(cursorOf(c.run_id)).toMatchObject({ class: "research", node_id: "recall" });
  });

  test("#27: replays the parked run's passed decisions and stops at the first node without one", () => {
    const { id: parked } = productAtBuild();
    park(parked);
    const parkedRouting = readTransitionJournal(runDir(parked)).filter((r) => r.kind === "routing");
    const c = continueFresh(parked);
    expect(c.init.replay.stopped).toBe("journal-end");
    expect(c.init.replay.replayed).toEqual(parkedRouting.slice(1).map((r) => r.seq));
    expect(cursorOf(c.run_id)?.node_id).toBe("build");
  });

  test("#27: a parked decision that no longer validates stops the replay there", () => {
    const { id: parked } = productAtBuild();
    park(parked);
    // The third decision, as recorded, is one the router now refuses (no such edge).
    const file = path.join(runDir(parked), "transitions.jsonl");
    const lines = fs.readFileSync(file, "utf8").trimEnd().split("\n").map((l) => JSON.parse(l));
    const routing = lines.filter((r) => r.kind === "routing");
    const bad = routing[3];
    bad.decision = { ...bad.decision, outcome: "harvest" };
    fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
    const c = continueFresh(parked);
    expect(c.init.replay.stopped).toBe("router-refused");
    expect(c.init.replay.replayed).toEqual([routing[1].seq, routing[2].seq]);
    expect(cursorOf(c.run_id)?.node_id).toBe(routing[2].cursor_after.node_id);
  });

  test("#36: parked after quality review: with nothing changed replay passes it; a changed plan, spec or receipt stops replay before it and the receipt's lane is no longer inherited", () => {
    const { id: parked, planAt } = productAtBuild(true);
    routeTo(parked, "product.qa");
    const qaAt = quality(parked);
    routeTo(parked, "d8");
    park(parked);

    const same = continueFresh(parked);
    expect(same.init.replay.stopped).toBe("journal-end");
    expect(cursorOf(same.run_id)?.node_id).toBe("d8");
    expect(same.init.inherited_gates).toContain("product.qa");

    for (const rel of [PLAN, SPEC, receiptKey(parked, "A")]) {
      const original = fs.readFileSync(path.join(root, rel));
      fs.appendFileSync(path.join(root, rel), "\nedited after parking\n");
      const c = continueFresh(parked);
      expect(c.init.inherited_gates).not.toContain("product.qa");
      if (rel === PLAN) {
        // The team approval read the plan too, and came first: replay stops there.
        expect(c.init.replay).toMatchObject({ stopped: "checkpoint", checkpoint: planAt });
        expect(c.init.replay.invalid_gates).toEqual(expect.arrayContaining(["d5@plan", "product.qa"]));
        expect(cursorOf(c.run_id)?.node_id).toBe("plan");
        fs.writeFileSync(path.join(root, rel), original);
        continue;
      }
      expect(c.init.replay).toMatchObject({ stopped: "checkpoint", checkpoint: qaAt });
      expect(c.init.replay.invalid_gates).toContain("product.qa");
      expect(cursorOf(c.run_id)?.node_id).toBe("product.qa");
      if (rel === receiptKey(parked, "A")) {
        expect(c.init.rerun_lanes.map((l: any) => l.lane_id)).toEqual(["A"]);
        expect(loadRunState(runDir(c.run_id))!.lanes["A"]!.status).toBe("pending");
        expect(c.init.inherited_lanes.map((l: any) => l.lane_id)).toEqual(["B"]);
      }
      fs.writeFileSync(path.join(root, rel), original);
    }
  });

  test("#38: planned, built, replanned with approval, reviewed the new plan and parked: continued past the first plan gate and the review; with the plan edited after parking it stops at the plan gate", () => {
    writePlan(["A"]);
    put(SPEC, "# Spec\n");
    const parked = start();
    bind(parked, "product");
    routeTo(parked, "plan");
    approvePhase(parked, "plan");
    routeTo(parked, "build");
    route(parked, "build", "replan");
    expect(cursorOf(parked)?.node_id).toBe("plan");
    writePlan(["A"], "\n- note: replanned");
    // The edited plan invalidated the first approval; the team is approved again.
    expect(gatesNotHolding(root, runDir(parked))).toEqual(["d5@plan"]);
    const reapprovedAt = approvePhase(parked, "plan", "2026-12-05T00:00:01.000Z");
    expect(gatesNotHolding(root, runDir(parked))).toEqual([]);
    routeTo(parked, "build");
    completeLane(parked, "A");
    review(parked, ["A"]);
    park(parked);

    const same = continueFresh(parked);
    expect(same.init.replay.stopped).toBe("journal-end");
    expect(cursorOf(same.run_id)?.node_id).toBe("build");
    // The approval stops replay when its inputs change, but is never inherited: it is asked again.
    expect(same.init.inherited_gates).toEqual(["review"]);

    fs.appendFileSync(path.join(root, PLAN), "\nedited after parking\n");
    const edited = continueFresh(parked);
    expect(edited.init.replay).toMatchObject({ stopped: "checkpoint", checkpoint: reapprovedAt });
    expect(cursorOf(edited.run_id)?.node_id).toBe("plan");
    // The superseded first approval is history: the build and replan before it were replayed.
    expect(edited.init.replay.replayed.length).toBeGreaterThan(reapprovedAt - 3);
  });

  test("#43: quality review read a receipt that changed without the review being rerun, and a later gate read the new receipt: the continuation stops at quality review", () => {
    const { id: parked } = productAtBuild(true);
    routeTo(parked, "product.qa");
    const qaAt = quality(parked);
    put(receiptKey(parked, "A"), receiptBody("A", "revised"));
    routeTo(parked, "d8");
    verify(parked);
    park(parked);
    const c = continueFresh(parked);
    expect(c.init.replay).toMatchObject({ stopped: "checkpoint", checkpoint: qaAt });
    expect(c.init.replay.invalid_gates).toContain("product.qa");
    expect(c.init.replay.invalid_gates).not.toContain("verify-done");
    expect(cursorOf(c.run_id)?.node_id).toBe("product.qa");
  });

  test("#55: team approvals in two phases, only the earlier phase's inputs changed after parking: replay stops at the earlier approval, not the later one", () => {
    writePlan(["A"]);
    const parked = start();
    bind(parked, "product");
    routeTo(parked, "plan");
    const planAt = approvePhase(parked, "plan");
    routeTo(parked, "build");
    const buildAt = approvePhase(parked, "build");
    expect(buildAt).toBeGreaterThan(planAt);
    routeTo(parked, "product.qa");
    park(parked);
    // The plan phase's decision is edited after parking; the build phase's inputs are untouched.
    const decision = fs.readdirSync(path.join(runDir(parked), "team-plan")).find((n) => n.startsWith("plan.decision."))!;
    fs.appendFileSync(path.join(runDir(parked), "team-plan", decision), "# edited after parking\n");
    const c = continueFresh(parked);
    expect(c.init.replay).toMatchObject({ stopped: "checkpoint", checkpoint: planAt, invalid_gates: ["d5@plan"] });
    expect(cursorOf(c.run_id)?.node_id).toBe("plan");
  });

  test("#69: a review passes, the run reaches the end, the review is invalidated and the run parks: the continuation resumes at the review, not at the end", () => {
    const { id: parked, reviewAt } = productAtBuild();
    routeTo(parked, "product.qa");
    verify(parked);
    quality(parked);
    routeTo(parked, "harvest");
    expect(route(parked, "harvest", "complete").completed).toBe(true);
    // The spec the review read changes; the close's reconciliation records the review invalidated and parks the run.
    put(SPEC, "# Spec\n\nrevised after the review\n");
    expect(park(parked)).toBe("resumable");
    expect(readTransitionJournal(runDir(parked)).filter((r: any) => r.kind === "gate" && r.gate === "review").at(-1)).toMatchObject({ outcome: "invalidated", checkpoint: reviewAt });
    const c = continueFresh(parked);
    expect(c.init.replay).toMatchObject({ stopped: "checkpoint", checkpoint: reviewAt });
    expect(cursorOf(c.run_id)?.node_id).toBe("build");
  });

  test("#70: a review written at its node and first recorded only after routing reached harvest, then invalidated: the continuation resumes at the review's node, not at harvest", () => {
    writePlan(["A"]);
    const parked = start();
    bind(parked, "product");
    routeTo(parked, "build");
    const reviewAt = seqNow(parked);
    completeLane(parked, "A");
    // The review takes its manifest and writes its report at build; it is first recorded at harvest.
    const cite = gateInputs(ev(parked), "review", SLUG);
    put(`.guild/runs/${parked}/review.md`, ["# Review", "", "| specialist | task-id | Stage 1 | Stage 2 | failing check |", "|---|---|---|---|---|", "| dev | A | pass | pass | |", "", "## Blockers", "- none", "", cite, "", "Verdict: pass", ""].join("\n"));
    routeTo(parked, "harvest");
    expect(seqNow(parked)).toBeGreaterThan(reviewAt);
    expect(record(parked, "review")).toBe(reviewAt);
    // A receipt the review read changes: recorded invalidated, at the checkpoint of its manifest.
    put(receiptKey(parked, "A"), receiptBody("A", "revised"));
    expect(recordReportGate(root, parked, "review")).toBe("invalidated");
    expect(checkpointOf(parked, "review")).toBe(reviewAt);
    park(parked);
    const c = continueFresh(parked);
    expect(c.init.replay).toMatchObject({ stopped: "checkpoint", checkpoint: reviewAt });
    expect(cursorOf(c.run_id)?.node_id).toBe("build");
  });

  test("#72: a plain-question session that parked is continued as a session run with no cursor; a phase command then starts a full run through intake", () => {
    const first = ensure();
    expect(runSessionVerb(["close", "--session", first.token, "--cwd", root], { ...process.env }).code).toBe(0);
    const c = continueFresh(first.run_id);
    expect(c.init.kind).toBe("session");
    expect(readRunMeta(runDir(c.run_id))?.continues).toBe(first.run_id);
    expect(fs.readFileSync(path.join(runDir(c.run_id), "run.yaml"), "utf8")).toContain("run_class: lightweight");
    expect(cursorOf(c.run_id)).toBeNull();
    expect(readTransitionJournal(runDir(c.run_id))).toEqual([]);
    const full = start();
    const bound = workLoop("bind", "--run-id", full, "--class", "product", "--source", "intake").out;
    expect(bound.bound).toBe(true);
    expect(bound.replay).toBeUndefined();
    expect(bound.cursor.node_id).toBe("intake");
  });
});

// ── inherited gates and receipts ────────────────────────────────────────────

describe("inherited gates and the receipt resolver", () => {
  test("#28: a continuing run whose completed lanes all live in the parked run passes the receipt gate, review, verification and record validation", () => {
    const { id: parked } = productAtBuild();
    park(parked);
    const c = continueFresh(parked);
    expect(fs.existsSync(path.join(runDir(c.run_id), "handoffs"))).toBe(false);
    // Review and verification run the same receipt gate (`check-handoff-receipts --run-id`).
    const check = checkRunReceipts(root, c.run_id);
    expect(check.ok).toBe(true);
    expect(check.receipts.map((r) => r.file)).toEqual([`${parked}/handoffs/dev-A.md`, `${parked}/handoffs/dev-B.md`]);
    const cli = spawnSync(BUN, [path.join(__dirname, "..", "..", "src", "runtime", "cli", "check-handoff-receipts.ts"), "--cwd", root, "--run-id", c.run_id], { encoding: "utf8", env: { ...process.env } });
    expect(cli.status).toBe(0);
    const codes = validateRunRecordDir(runDir(c.run_id)).findings.map((f) => f.code);
    expect(codes).not.toContain("no_valid_handoff");
    expect(validateRunRecordDir(runDir(start())).findings.map((f) => f.code)).toContain("no_valid_handoff");
    // An inherited receipt that changes is refused, never silently re-read.
    put(receiptKey(parked, "A"), receiptBody("A", "changed"));
    const after = checkRunReceipts(root, c.run_id);
    expect(after.ok).toBe(false);
    expect(after.receipts.find((r) => r.file === "lane A")?.defects[0]).toContain("changed since it was inherited");
  });

  test("#60: replayed past an unchanged review, the continuation completes with no review report of its own, the gate recorded as inherited", () => {
    const { id: parked } = productAtBuild();
    routeTo(parked, "product.qa");
    quality(parked);
    routeTo(parked, "harvest");
    park(parked);
    const c = continueFresh(parked);
    const inherited = readTransitionJournal(runDir(c.run_id)).find((r: any) => r.kind === "gate" && r.gate === "review") as any;
    expect(inherited).toMatchObject({ outcome: "passed", inherited_from: { run_id: parked } });
    expect(c.init.inherited_gates).toEqual(["product.qa", "review"]);
    expect(cursorOf(c.run_id)?.node_id).toBe("harvest");
    // Approval is bound to the run it was made in: the completion check asks for it in the continuation.
    expect(complete(c.run_id).detail).toContain("d5 (missing");
    approveTeam(ev(c.run_id), "plan");
    const done = complete(c.run_id);
    expect(done.escalated).toBe(false);
    expect(fs.existsSync(path.join(runDir(c.run_id), "review.md"))).toBe(false);
  });

  test("#62: an inherited passing verification is invalidated by the continuation's own unaccepted dispatch degradation; complete is refused until verification runs in the new run", () => {
    const { id: parked } = productAtBuild();
    // The parked run's dispatch audit shows a clean dispatch; verification read it, and the receipts.
    put(`.guild/runs/${parked}/logs/tier-dispatch.jsonl`, `${JSON.stringify({ run_id: parked, lane_id: "A", tier: "mid", ok: true })}\n`);
    routeTo(parked, "product.qa");
    verify(parked);
    quality(parked);
    routeTo(parked, "harvest");
    park(parked);
    const c = continueFresh(parked);
    expect(c.init.inherited_gates).toEqual(["product.qa", "review", "verify-done"]);
    expect(gatesNotHolding(root, runDir(c.run_id))).toEqual([]);
    approveTeam(ev(c.run_id), "plan");

    // Every inherited file unchanged; the continuation records an unaccepted degradation of its own.
    put(`.guild/runs/${c.run_id}/logs/backend-degradation.jsonl`, `${JSON.stringify({ schema_version: "guild.backend_degradation.v1", run_id: c.run_id, lane_id: "C", decision: "allow_recorded", reason: "team_substrate_unavailable" })}\n`);
    expect(gatesNotHolding(root, runDir(c.run_id))).toEqual(["verify-done"]);
    const refused = complete(c.run_id);
    expect(refused.escalated).toBe(true);
    expect(refused.detail).toContain("verify-done (invalidated");
    expect(refused.detail).not.toContain("product.qa");
    // Verification runs in the new run; quality review, which reads the verification, then runs again too.
    verify(c.run_id);
    expect(complete(c.run_id).detail).toContain("product.qa (invalidated");
    quality(c.run_id);
    expect(complete(c.run_id).escalated).toBe(false);
  });

  test("#62: a continuation's own verification reads the receipts it inherited; editing one invalidates it", () => {
    const { id: parked } = productAtBuild();
    routeTo(parked, "harvest");
    park(parked);
    const c = continueFresh(parked);
    verify(c.run_id);
    const rec = readTransitionJournal(runDir(c.run_id)).filter((r: any) => r.kind === "gate" && r.gate === "verify-done").at(-1) as any;
    expect(rec).toMatchObject({ outcome: "passed" });
    expect(rec.inherited_from).toBeUndefined();
    expect(Object.keys(rec.digests)).toEqual(expect.arrayContaining([receiptKey(parked, "A"), receiptKey(parked, "B")]));
    expect(gatesNotHolding(root, runDir(c.run_id))).toEqual([]);
    put(receiptKey(parked, "A"), receiptBody("A", "edited in the parked run"));
    expect(gatesNotHolding(root, runDir(c.run_id))).toContain("verify-done");
    expect(recordReportGate(root, c.run_id, "verify-done")).toBe("invalidated");
    expect((readTransitionJournal(runDir(c.run_id)).at(-1) as any).reason).toContain(receiptKey(parked, "A"));
  });

  test("#61: a continuation of an archived parked run evaluates its inherited gates in the archive", () => {
    const { id: parked } = productAtBuild();
    routeTo(parked, "product.qa");
    quality(parked);
    routeTo(parked, "harvest");
    park(parked);
    // A parked run is archived once a continuation of it finished; it can still be continued again.
    closeRun(continueFresh(parked).run_id, "closed");
    expect(sweepRunLifetimes(root, { now: () => new Date(Date.now() + 40 * DAY) }).archived).toContain(parked);
    expect(fs.existsSync(runDir(parked))).toBe(false);
    const c = continueFresh(parked);
    expect(c.init.inherited_gates).toEqual(["product.qa", "review"]);
    expect(gatesNotHolding(root, runDir(c.run_id))).toEqual([]);
    approveTeam(ev(c.run_id), "plan");
    // Every inherited gate is evaluated from the archived run's evidence; an edited input there invalidates it.
    put(SPEC, "# Spec\n\nrevised after archiving\n");
    expect(gatesNotHolding(root, runDir(c.run_id))).toEqual(["product.qa", "review"]);
    const refused = complete(c.run_id);
    expect(refused.escalated).toBe(true);
    expect(refused.detail).toContain("review (invalidated: inherited from");
    put(SPEC, "# Spec\n");
    expect(complete(c.run_id).escalated).toBe(false);
  });
});

// ── the Stack run view and initiative close reader ──────────────────────────

describe("Stack", () => {
  function facade(now: () => Date = () => new Date()) {
    const pkg = path.join(home, "package");
    if (!fs.existsSync(pkg)) {
      fs.mkdirSync(path.join(pkg, ".claude-plugin"), { recursive: true });
      fs.mkdirSync(path.join(pkg, "runtime", "scripts"), { recursive: true });
      const bytes = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
      fs.writeFileSync(path.join(pkg, ".claude-plugin", "plugin.json"), bytes({ name: "guild", version: "3.4.0-beta.1" }));
      fs.writeFileSync(path.join(pkg, "guild.inventory.json"), bytes({ schema_version: "guild.inventory.v1", plugin_version: "3.4.0-beta.1", manifest: { name: "guild", version: "3.4.0-beta.1" }, scripts: [{ id: "stack-operations", kind: "cli" }] }));
      fs.writeFileSync(path.join(pkg, "runtime", "scripts", "stack-operations.js"), "fixture");
      put(".guild/storage-layout.json", JSON.stringify({ storage_layout_version: 2 }));
    }
    const f = new StackFacade({ root, packageRoot: pkg, validate: stackValidator(), now });
    const session = f.dispatch({ action: "bind" }) as any;
    const read = (operation: string, target?: unknown) =>
      f.dispatch({ action: "read", schema_version: "guild.stack.p05.read_request.v1", session_id: session.session_id, source_id: session.root.source_id, operation, arguments: { ...(target ? { target } : {}), cursor: null, limit: 200 } }) as any;
    let serial = 0;
    const execute = (operation: string, args: unknown) => {
      const p = f.dispatch({ action: "preview", request: { session_id: session.session_id, source_id: session.root.source_id, operation, arguments: args, targets: [], idempotency_key: `p-${++serial}` } }) as any;
      f.dispatch({ action: "decide", operation_id: p.operation_id, request: { session_id: session.session_id, preview_hash: p.preview_hash, decision: "approved", rationale: "continuation fixture" } });
      return f.dispatch({ action: "apply", operation_id: p.operation_id, request: { session_id: session.session_id, preview_hash: p.preview_hash, idempotency_key: `a-${serial}` } }) as any;
    };
    const createInitiative = () => read("initiative.inspect", execute("initiative.create", { title: "Lineage", body: "Fixture summary", owner: "operator", acceptance: ["Acceptance condition"] }).after[0]).items[0];
    const closeCheck = (id: string) => read("initiative.close_check", read("initiative.list").items.find((i: any) => i.ref.id === id).ref).items[0].data;
    return { read, createInitiative, closeCheck, revision: (id: string): string => read("run.list").items.find((r: any) => r.ref.id === id).ref.revision };
  }

  test("#23: a run's revision changes when it is reconciled, when a continuation is created, when that continuation finishes, and when it crosses the abandon age", () => {
    const reconciled = start();
    const continued = start();
    const aging = start();
    for (const id of [reconciled, continued, aging]) park(id);
    const s = facade();
    const r0 = s.revision(reconciled);
    reconcileParkedRun(root, reconciled, { status: "closed", reason: "done elsewhere" });
    expect(s.revision(reconciled)).not.toBe(r0);

    const c0 = s.revision(continued);
    const child = start({ continues: continued });
    createContinuationMarker(root, continued, child);
    const c1 = s.revision(continued);
    expect(c1).not.toBe(c0);
    closeRun(child, "closed");
    expect(s.revision(continued)).not.toBe(c1);

    const a0 = s.revision(aging);
    expect(facade(() => new Date(Date.now() + 91 * DAY)).revision(aging)).not.toBe(a0);
  });

  test("#32: with two continuations open, finishing one changes the parked run's revision; deleting the markers and sweeping restores them", () => {
    const { id: parked } = productAtBuild();
    park(parked);
    const a = continueFresh(parked);
    const b = continueFresh(parked);
    const s = facade();
    const before = s.revision(parked);
    closeRun(a.run_id, "closed");
    const after = s.revision(parked);
    expect(after).not.toBe(before);
    const markers = path.join(process.env["GUILD_CACHE_HOME"]!);
    const dirs = (fs.readdirSync(markers, { recursive: true }) as string[]).filter((p) => p.endsWith(path.join("continuations", parked)));
    expect(dirs.length).toBe(1);
    fs.rmSync(path.join(markers, dirs[0]!), { recursive: true });
    expect(runViewById(root, parked, readLifetimePolicy(root), Date.now())!.continuations).toEqual([]);
    sweepRunLifetimes(root, { exclude: [b.run_id] });
    expect(runViewById(root, parked, readLifetimePolicy(root), Date.now())!.continuations.map((c) => c.run_id).sort()).toEqual([a.run_id, b.run_id].sort());
    expect(s.revision(parked)).toBe(after);
  });

  test("#60: the initiative close reader accepts the inherited verification report for the lineage", () => {
    const s = facade();
    const parked = start();
    const child = start({ continues: parked });
    // The strict verification format the close reader shares with the gate (run lineage #48).
    put(`.guild/runs/${parked}/verify.md`, `# Verify — ${parked}\nOverall status: pass\n\n${["tests", "scope", "success-criteria", "followups", "assumptions", "dispatch-integrity"].map((c) => `- ${c}: pass`).join("\n")}\n`);
    bind(child, "product");
    const init = s.createInitiative();
    put(`.guild/runs/${child}/run.yaml`, JSON.stringify({ schema_version: "guild.run_manifest.v1", run_id: child, run_scope: "initiative", initiative_attachment: init.ref.id, attachment_resolution: { resolved: "initiative", initiative_id: init.ref.id, source: "explicit", confidence: "high" } }, null, 2));
    // Without an inherited verification gate the continuation has no report of its own.
    expect(s.closeCheck(init.ref.id).inputs.execVerified).toBe(false);
    appendGateRecord(runDir(child), { run_id: child, gate: "verify-done", outcome: "passed", inherited_from: { run_id: parked, seq: 0 } });
    expect(resolveGateReport(runDir(child), "verify.md", "verify-done")).toMatchObject({ run_id: parked, inherited: true });
    const check = s.closeCheck(init.ref.id);
    expect(check.inputs.execVerified).toBe(true);
    expect(check.evidence.map((e: any) => e.path)).toContain(`runs/${parked}/verify.md`);
  });
});

// ── fixtures that need routing beyond one class ─────────────────────────────

/** A bound cursor of `klass` from a throwaway run, for a run that has a cursor and no journal. */
function bindScratch(klass: WorkflowClass): unknown {
  const scratch = start();
  bind(scratch, klass);
  return cursorOf(scratch);
}

/** A run whose journal goes product → research → debug. */
function classChangingRun(): string {
  const id = start();
  bind(id, "product");
  route(id, "intake", "change_class", { to_class: "research" });
  expect(cursorOf(id)).toMatchObject({ class: "research", node_id: "recall" });
  route(id, "recall", "next");
  route(id, "research", "change_class", { to_class: "debug" });
  expect(cursorOf(id)?.class).toBe("debug");
  return id;
}
