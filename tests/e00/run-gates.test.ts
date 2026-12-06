/**
 * Gates: the strict verdict parser, the gate evaluator table, gate input
 * manifests, invalidation, the complete check and the close's reconciliation.
 *
 * Every leg runs the production paths: `guild work-loop route` for complete
 * (its default check is the gate evaluator), closeAtTurnEnd and
 * finishOrParkRun for the close (their default reconciler is the evaluator),
 * `guild gate inputs` (runGateCommand) for manifests, and the PostToolUse
 * gate-outcome-writer hook spawned with a real payload. The temp root is a
 * git repository so the tested worktree has an identity.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  GATE_EVALUATORS,
  GATE_INPUT_ROWS,
  WORKFLOW_CLASSES,
  completionBlockedGates,
  createRealEnv,
  createRunLifecycle,
  ensureSessionRun,
  evaluateInitiativeClose,
  journalEndsAtEnd,
  lintGateEvaluatorTable,
  loadClassGraph,
  readTransitionJournal,
  readWorkflowCursor,
  reconcileRunGates,
  reportVerdict,
  type WorkflowClass,
  type WorkflowGraph,
} from "../../src/domains/lifecycle";
import { closeAtTurnEnd } from "../../src/runtime/hooks/run-close";
import { runWorkLoop } from "../../src/runtime/cli/work-loop";
import { runGateCommand } from "../../src/runtime/cli/guild-gate";
import { approveTeam, gateInputs, writeOpsConsent, writeQualityReport } from "./support/gate-evidence";

const PLUGIN = path.resolve(__dirname, "..", "..");
const BUN = Bun.which("bun") ?? "bun";
const WRITER = path.join(PLUGIN, "hooks", "gate-outcome-writer.ts");
const SLUG = "gates";
const savedCwd = process.cwd();
const savedStateHome = process.env["GUILD_STATE_HOME"];
let root = "";
let stateHome = "";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "core.hooksPath=/dev/null", ...args], { cwd: root, stdio: "ignore" });

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-gates-")));
  stateHome = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-gates-state-")));
  process.env["GUILD_STATE_HOME"] = stateHome;
  fs.mkdirSync(path.join(root, ".guild", "spec"), { recursive: true });
  fs.mkdirSync(path.join(root, ".guild", "plan"), { recursive: true });
  fs.mkdirSync(path.join(root, "src"), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nkind: project\n");
  fs.writeFileSync(path.join(root, ".guild", "spec", `${SLUG}.md`), "# Spec\n\n## Success criteria\n- the app answers\n");
  fs.writeFileSync(
    path.join(root, ".guild", "plan", `${SLUG}.md`),
    `---\nspec: .guild/spec/${SLUG}.md\napproved: true\n---\n# Plan\n\n## Lane: T1\n- task-id: T1\n- owner: backend\n\n## Lane: T2\n- task-id: T2\n- owner: frontend\n`,
  );
  fs.writeFileSync(path.join(root, "src", "app.ts"), "export const answer = 42;\n");
  git("init", "-q");
  git("add", "src");
  git("commit", "-qm", "init");
});
afterEach(() => {
  process.chdir(savedCwd);
  if (savedStateHome === undefined) delete process.env["GUILD_STATE_HOME"];
  else process.env["GUILD_STATE_HOME"] = savedStateHome;
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(stateHome, { recursive: true, force: true });
});

interface Run {
  readonly root: string;
  readonly runId: string;
  readonly bindingRef: string;
  readonly runDir: string;
}

const env = () => createRealEnv(root, (requested) => ({ requested, resolved: "unknown" as never }));
const resolveHost = ((requested: string) => ({ requested, resolved: "unknown" })) as never;
const START = (initiative: string | null) => ({
  command: "/guild:build", arguments: {}, cwd: root, root, target_kind: "existing_guild_project" as const,
  workspace: { is_workspace: false, root }, project: "gates", host_requested: "auto", model_tier_policy: "n/a",
  ignore_policy: "n/a", scan_policy: "n/a", initiative, run_class: "full" as const,
});

function startRun(opts: { initiative?: string } = {}): Run {
  const runId = `run-20261205-000000-gate-${crypto.randomBytes(4).toString("hex")}`;
  const bindingRef = `rb-${crypto.randomBytes(16).toString("hex")}`;
  createRunLifecycle({ ...env(), reservedStart: { run_id: runId, binding_ref: bindingRef } }).startRun(START(opts.initiative ?? null) as never);
  return { root, runId, bindingRef, runDir: path.join(root, ".guild", "runs", runId) };
}

const workLoop = (...argv: string[]) => runWorkLoop([...argv, "--cwd", root]) as { code: number; out: any };
const bind = (run: Run, klass: WorkflowClass) => workLoop("bind", "--run-id", run.runId, "--class", klass, "--source", "typed_verb");
const route = (run: Run, node: string, outcome: string) =>
  workLoop("route", "--run-id", run.runId, "--decision", JSON.stringify({ run_id: run.runId, node_id: node, outcome }));
const complete = (run: Run) => route(run, "harvest", "complete");
const graphOf = (klass: WorkflowClass): WorkflowGraph => loadClassGraph(klass, { cwd: root }).graph;

/** Bind the class and route along next/skip edges to harvest. */
function toHarvest(run: Run, klass: WorkflowClass): void {
  expect(bind(run, klass).code).toBe(0);
  const g = graphOf(klass);
  const prev = new Map<string, { node: string; outcome: string }>();
  const seen = new Set([g.entry!]);
  const queue = [g.entry!];
  while (queue.length > 0) {
    const at = queue.shift()!;
    for (const e of g.edges ?? []) {
      if (e.from !== at || typeof e.to !== "string" || !["next", "skip"].includes(e.on) || seen.has(e.to)) continue;
      seen.add(e.to);
      prev.set(e.to, { node: at, outcome: e.on });
      queue.push(e.to);
    }
  }
  const steps: Array<{ node: string; outcome: string }> = [];
  for (let n = "harvest"; prev.has(n); n = prev.get(n)!.node) steps.unshift(prev.get(n)!);
  for (const s of steps) expect(route(run, s.node, s.outcome).code).toBe(0);
  expect(readWorkflowCursor(run.runDir)?.node_id).toBe("harvest");
}

const read = (p: string): string | null => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);
const journalBytes = (run: Run) => read(path.join(run.runDir, "transitions.jsonl"));
const gateRecords = (run: Run, gate: string) => readTransitionJournal(run.runDir).filter((r) => r.kind === "gate" && r.gate === gate) as any[];
const lastGate = (run: Run, gate: string) => gateRecords(run, gate).at(-1);
const bindingState = (run: Run) => JSON.parse(read(path.join(run.runDir, "binding.json")) ?? "{}").state;
const closed = (run: Run) => fs.existsSync(path.join(run.runDir, "provenance.json"));
const summaryExists = (run: Run) => fs.existsSync(path.join(root, ".guild", "memory", "summaries", `${run.runId}.md`));
const terminalLines = (run: Run) => (read(path.join(run.runDir, "logs", "v1.4-events.jsonl")) ?? "").split("\n").filter((l) => l.includes('"event_name":"run_closed"')).length;

function writeReceipts(run: Run): void {
  fs.mkdirSync(path.join(run.runDir, "handoffs"), { recursive: true });
  fs.writeFileSync(path.join(run.runDir, "handoffs", "backend-T1.md"), "# backend T1\n\nchanged src/app.ts\n");
  fs.writeFileSync(path.join(run.runDir, "handoffs", "frontend-T2.md"), "# frontend T2\n\nno change\n");
}

type Lane = [task: string, stage1: string, stage2: string];
const PASS_LANES: Lane[] = [["T1", "pass", "pass"], ["T2", "pass", "follow-up"]];

function reviewText(cite: string, lanes: Lane[], verdict: string): string {
  return [
    "# Review",
    "",
    "| specialist | task-id | Stage 1 | Stage 2 | failing check |",
    "|---|---|---|---|---|",
    ...lanes.map(([t, a, b]) => `| x | ${t} | ${a} | ${b} | |`),
    "",
    "## Blockers",
    "- none",
    "",
    cite,
    "",
    `Verdict: ${verdict}`,
    "",
  ].join("\n");
}

/** Run the review: take its manifest, then write review.md. */
function review(run: Run, lanes: Lane[] = PASS_LANES, verdict?: string): string {
  const cite = gateInputs(run, "review", SLUG);
  const v = verdict ?? (lanes.every(([, a, b]) => a === "pass" && b !== "fail") ? "pass" : "fail");
  const file = path.join(run.runDir, "review.md");
  fs.writeFileSync(file, reviewText(cite, lanes, v));
  return file;
}

const ALL_CHECKS = ["tests", "scope", "success-criteria", "followups", "assumptions", "dispatch-integrity"];

function verifyText(run: Run, cite: string, status: string, checks: Record<string, string>): string {
  return [`# Verify — ${run.runId}`, `Overall status: ${status}`, "", ...Object.entries(checks).map(([n, r]) => `- ${n}: ${r} — evidence`), "", cite, "", "## Run summary", "- T1: src/app.ts", ""].join("\n");
}

/** Run verification: take its manifest, then write verify.md. */
function verify(run: Run, status: "pass" | "fail" = "pass", checks?: Record<string, string>): string {
  const cite = gateInputs(run, "verify-done", SLUG);
  const c = checks ?? Object.fromEntries(ALL_CHECKS.map((n) => [n, status === "pass" || n !== "tests" ? "pass" : "fail"]));
  const file = path.join(run.runDir, "verify.md");
  fs.writeFileSync(file, verifyText(run, cite, status, c));
  return file;
}

function turnEnd(run: Run): string {
  process.chdir(root);
  try {
    return closeAtTurnEnd(root, run.runId, { tag: "test", bindingRef: run.bindingRef, resolveHost });
  } finally {
    process.chdir(savedCwd);
  }
}

/** Child env with no inherited Guild run variables. */
function cleanEnv(extra: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !k.startsWith("GUILD_")) out[k] = v;
  return { ...out, GUILD_STATE_HOME: stateHome, ...extra };
}

/** The PostToolUse gate-outcome-writer, as the host runs it after a Write. */
function writerHook(run: Run | null, file: string, opts: { sessionId?: string } = {}): string {
  const payload = { hook_event_name: "PostToolUse", tool_name: "Write", tool_input: { file_path: file }, cwd: root, ...(opts.sessionId ? { session_id: opts.sessionId } : {}) };
  const r = spawnSync(BUN, [WRITER], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    cwd: root,
    env: cleanEnv(run !== null ? { GUILD_RUN_ID: run.runId, GUILD_RUN_BINDING_REF: run.bindingRef } : {}),
    timeout: 60_000,
  });
  expect(r.status).toBe(0);
  return r.stderr ?? "";
}

/** A research run at harvest with receipts, a passing review and a passing verification. */
function researchAtHarvest(): Run {
  const run = startRun();
  toHarvest(run, "research");
  writeReceipts(run);
  review(run);
  verify(run);
  return run;
}

function bytesOf(run: Run, rels: string[]): Map<string, string | null> {
  return new Map(rels.map((r) => [r, read(path.join(run.runDir, r))]));
}

// ── Line 39 ──────────────────────────────────────────────────────────────────

describe("the complete decision and the close", () => {
  test("complete with a failed or missing protected gate is refused and nothing is journaled", () => {
    const run = startRun();
    toHarvest(run, "product");
    const before = journalBytes(run);
    const r = complete(run);
    expect(r.code).not.toBe(0);
    expect(r.out.rejection).toBe("completion-gates-blocked");
    expect(r.out.detail).toContain("d5 (missing");
    expect(r.out.detail).toContain("product.qa (missing");
    expect(journalBytes(run)).toBe(before);
    expect(readWorkflowCursor(run.runDir)?.node_id).toBe("harvest");
    approveTeam(run, "build");
    writeQualityReport(run, "block");
    const failed = complete(run);
    expect(failed.out.detail).toContain("product.qa (failed");
    expect(journalBytes(run)).toBe(before);
  });

  test("a report edited to fail after the end leaves the run open and completion blocked; editing it back lets the next turn end finish it", () => {
    const run = researchAtHarvest();
    expect(complete(run).out.completed).toBe(true);
    const file = path.join(run.runDir, "review.md");
    const passing = read(file)!;
    fs.writeFileSync(file, passing.replace("| T1 | pass | pass |", "| T1 | pass | fail |").replace("Verdict: pass", "Verdict: fail"));
    expect(turnEnd(run)).toBe("blocked");
    expect(journalEndsAtEnd(run.runDir)).toBe(true);
    expect(lastGate(run, "review")).toMatchObject({ outcome: "failed" });
    expect(completionBlockedGates(run.runDir)).toContain("review");
    expect(closed(run)).toBe(false);
    expect(terminalLines(run)).toBe(0);
    expect(bindingState(run)).toBe("open");
    expect(summaryExists(run)).toBe(false);
    fs.writeFileSync(file, passing);
    expect(turnEnd(run)).toBe("closed");
    expect(lastGate(run, "review")).toMatchObject({ outcome: "passed" });
    expect(completionBlockedGates(run.runDir)).toBeNull();
    expect(bindingState(run)).toBe("closed");
    expect(terminalLines(run)).toBe(1);
    expect(summaryExists(run)).toBe(true);
  });
});

// ── Line 20 ──────────────────────────────────────────────────────────────────

describe("a report written just before the turn ends", () => {
  test("the close records the outcome of the final bytes while the handler for each write is suspended; the handler run after the close changes nothing", () => {
    const run = researchAtHarvest();
    expect(complete(run).out.completed).toBe(true);
    expect(gateRecords(run, "review")).toEqual([]);
    const file = path.join(run.runDir, "review.md");
    const passing = read(file)!;
    const failing = passing.replace("| T1 | pass | pass |", "| T1 | fail | skipped |").replace("Verdict: pass", "Verdict: fail");
    // pass, then edited to fail: the close decides on the fail.
    fs.writeFileSync(file, failing);
    expect(turnEnd(run)).toBe("blocked");
    expect(lastGate(run, "review")).toMatchObject({ outcome: "failed" });
    // fail, then edited to pass: the close decides on the pass and closes.
    fs.writeFileSync(file, passing);
    expect(turnEnd(run)).toBe("closed");
    expect(lastGate(run, "review")).toMatchObject({ outcome: "passed" });
    expect(lastGate(run, "verify-done")).toMatchObject({ outcome: "passed" });
    // The suspended handler runs now: the closed run refuses its write.
    const journal = journalBytes(run);
    const runYaml = read(path.join(run.runDir, "run.yaml"));
    writerHook(run, file);
    expect(journalBytes(run)).toBe(journal);
    expect(read(path.join(run.runDir, "run.yaml"))).toBe(runYaml);
  });
});

// ── Line 33 ──────────────────────────────────────────────────────────────────

describe("a passing report that becomes unclear, empty or deleted", () => {
  for (const [name, change] of [
    ["replaced by unclear text", (f: string) => fs.writeFileSync(f, "Looks fine to me, probably.\n")],
    ["emptied", (f: string) => fs.writeFileSync(f, "")],
    ["deleted", (f: string) => fs.rmSync(f)],
  ] as const) {
    test(`${name}: closes with an invalidated outcome, not the earlier pass`, () => {
      const run = researchAtHarvest();
      const file = path.join(run.runDir, "review.md");
      expect(writerHook(run, file)).toContain("review: passed");
      expect(lastGate(run, "review")).toMatchObject({ outcome: "passed" });
      expect(complete(run).out.completed).toBe(true);
      change(file);
      expect(turnEnd(run)).toBe("blocked");
      expect(lastGate(run, "review")).toMatchObject({ outcome: "invalidated" });
      expect(closed(run)).toBe(false);
    });
  }
});

// ── Lines 35 and 37 ──────────────────────────────────────────────────────────

describe("the strict parser", () => {
  test("undecided and preliminary reports are ambiguous in the handler and at the close; a review omitting a planned lane is ambiguous", () => {
    const run = researchAtHarvest();
    expect(complete(run).out.completed).toBe(true);
    const verifyFile = path.join(run.runDir, "verify.md");
    const reviewFile = path.join(run.runDir, "review.md");
    const goodVerify = read(verifyFile)!;
    fs.writeFileSync(verifyFile, goodVerify.replace("Overall status: pass", "Overall status: pass or fail (not decided)"));
    writerHook(run, verifyFile);
    expect(lastGate(run, "verify-done")).toMatchObject({ outcome: "invalidated" });
    expect(lastGate(run, "verify-done").reason).toContain("ambiguous");
    fs.writeFileSync(reviewFile, "# Review\n\n✓ Preliminary checks complete. Final review pending.\n");
    writerHook(run, reviewFile);
    expect(lastGate(run, "review")).toMatchObject({ outcome: "invalidated" });
    expect(turnEnd(run)).toBe("blocked");
    expect(lastGate(run, "review").reason).toContain("ambiguous");
    expect(lastGate(run, "verify-done").reason).toContain("ambiguous");

    const omits = reviewText("Gate inputs: sha256:" + "a".repeat(64), [["T1", "pass", "pass"]], "pass");
    expect(reportVerdict("review", omits, { plannedLanes: ["T1", "T2"] })).toMatchObject({ status: "ambiguous" });
    expect(reportVerdict("review", omits, { plannedLanes: ["T1"] })).toMatchObject({ status: "valid", decision: "pass" });
  });

  test("every report template the plugin ships parses to its intended verdict", () => {
    const hex = "Gate inputs: sha256:" + "a".repeat(64);
    const block = (rel: string, after: string): string => {
      const text = fs.readFileSync(path.join(PLUGIN, rel), "utf8");
      const from = text.indexOf("```markdown", text.indexOf(after));
      expect(from).toBeGreaterThan(-1);
      const body = text.slice(text.indexOf("\n", from) + 1, text.indexOf("\n```\n", from));
      return body.replace(/Gate inputs: sha256:<hex>/g, hex).replace(/<run-id>/g, "run-x");
    };
    const reviewT = block("skills/meta/review/SKILL.md", "Template:");
    expect(reportVerdict("review", reviewT, { plannedLanes: ["T1", "T2"] })).toMatchObject({ status: "valid", verdict: "pass", decision: "pass" });
    const verifyT = block("skills/quality/references/verify-done.md", "Start the file from this skeleton");
    expect(reportVerdict("verify-done", verifyT, { runId: "run-x", usedTaskCells: true })).toMatchObject({ status: "valid", verdict: "pass", decision: "pass" });
    const qualityT = block("skills/quality/SKILL.md", "Template:");
    expect(reportVerdict("quality", qualityT)).toMatchObject({ status: "valid", verdict: "release", decision: "pass" });
  });

  test("a second-stage follow-up passes; a verdict that disagrees with the lane table is ambiguous", () => {
    const hex = "Gate inputs: sha256:" + "b".repeat(64);
    expect(reportVerdict("review", reviewText(hex, PASS_LANES, "pass"), { plannedLanes: ["T1", "T2"] })).toMatchObject({ status: "valid", decision: "pass" });
    expect(reportVerdict("review", reviewText(hex, PASS_LANES, "fail"), { plannedLanes: ["T1", "T2"] })).toMatchObject({ status: "ambiguous" });
    expect(reportVerdict("review", reviewText(hex, [["T1", "pass", "fail"], ["T2", "pass", "pass"]], "pass"))).toMatchObject({ status: "ambiguous" });
  });

  test("an unmarked run in flight at upgrade keeps its recorded outcomes", () => {
    const run = startRun();
    writeReceipts(run);
    fs.writeFileSync(path.join(run.runDir, "review.md"), "lane a: ✓ pass\n");
    fs.rmSync(path.join(run.runDir, "run-meta.json"));
    writerHook(run, path.join(run.runDir, "review.md"));
    const yaml = read(path.join(run.runDir, "run.yaml"))!;
    expect(yaml).toMatch(/review:[\s\S]*outcome: pass/);
    expect(reconcileRunGates({ root, run_id: run.runId, run_dir: run.runDir, status: "closed" })).toEqual([]);
    expect(read(path.join(run.runDir, "run.yaml"))).toBe(yaml);
    expect(readTransitionJournal(run.runDir).filter((r) => r.kind === "gate")).toEqual([]);
  });
});

// ── Line 42 ──────────────────────────────────────────────────────────────────

describe("protected gates refuse complete, each named", () => {
  test("the team decision no longer matches its proposal hash", () => {
    const run = startRun();
    toHarvest(run, "product");
    approveTeam(run, "build");
    writeQualityReport(run);
    const proposal = path.join(run.runDir, "team-plan", "build.proposal.v1.yaml");
    fs.writeFileSync(proposal, read(proposal)!.replace("owns T1", "owns T1 and T3"));
    const r = complete(run);
    expect(r.out.rejection).toBe("completion-gates-blocked");
    expect(r.out.detail).toContain("d5@build (invalidated");
  });

  test("the quality recommendation is BLOCK with no valid named override", () => {
    const run = startRun();
    toHarvest(run, "product");
    approveTeam(run, "build");
    writeQualityReport(run, "release", "BLOCK");
    expect(complete(run).out.detail).toContain("product.qa (failed");
    writeQualityReport(run, "release", "BLOCK", "nobody");
    expect(complete(run).out.detail).toContain("product.qa (invalidated");
  });

  test("an attached initiative's close check fails", () => {
    const init = "init-gates";
    fs.mkdirSync(path.join(root, ".guild", "initiatives", "active", init), { recursive: true });
    fs.writeFileSync(path.join(root, ".guild", "initiatives", "active", init, "initiative.yaml"), "initiative:\n  id: init-gates\n  execution_status: done\n  release_status: not_released\n  documentation_status: updated\n");
    const run = startRun({ initiative: init });
    toHarvest(run, "product");
    approveTeam(run, "build");
    writeQualityReport(run);
    const r = complete(run);
    expect(r.out.detail).toContain("d8 (failed");
    expect(r.out.detail).not.toContain("product.qa");
  });

  test("operations consent is absent", () => {
    const run = startRun();
    toHarvest(run, "ops");
    expect(complete(run).out.detail).toContain("ops.first-run (missing");
    writeOpsConsent(run, "run-someone-else");
    expect(complete(run).out.detail).toContain("ops.first-run (invalidated");
    writeOpsConsent(run);
    expect(complete(run).out.completed).toBe(true);
  });

  test("a protected node added to a graph without an evaluator row fails the lint", () => {
    const graphs = WORKFLOW_CLASSES.map(graphOf);
    expect(lintGateEvaluatorTable(graphs)).toEqual([]);
    const research = graphOf("research");
    const added = { ...research, nodes: [...(research.nodes ?? []), { id: "ops.first-run" }] };
    expect(lintGateEvaluatorTable([added], GATE_EVALUATORS.filter((r) => r.gate !== "ops.first-run"))).toEqual(["research:ops.first-run"]);
    expect(lintGateEvaluatorTable(graphs, GATE_EVALUATORS.filter((r) => r.gate !== "d8"))).toEqual(["product:d8"]);
  });
});

// ── Line 45 ──────────────────────────────────────────────────────────────────

describe("report gates and team approvals", () => {
  test("a failed review report and a failed verification report each refuse complete", () => {
    const run = startRun();
    toHarvest(run, "research");
    writeReceipts(run);
    review(run, [["T1", "fail", "skipped"], ["T2", "pass", "pass"]]);
    verify(run);
    expect(complete(run).out.detail).toContain("review (failed");
    review(run);
    verify(run, "fail");
    const r = complete(run);
    expect(r.out.detail).toContain("verify-done (failed");
    expect(r.out.detail).not.toContain("review (");
    verify(run);
    expect(complete(run).out.completed).toBe(true);
  });

  test("a run with two dispatching phases needs both team approvals valid", () => {
    const run = researchAtHarvest();
    approveTeam(run, "build");
    approveTeam(run, "qa", { decision: "none" });
    expect(complete(run).out.detail).toContain("d5@qa (missing");
    approveTeam(run, "qa", { decision: "restructure", decidedAt: "2026-12-05T00:00:00.000Z" });
    expect(complete(run).out.detail).toContain("d5@qa (failed");
    approveTeam(run, "qa", { decidedAt: "2026-12-05T00:00:01.000Z" });
    expect(complete(run).out.completed).toBe(true);
  });
});

// ── Lines 46, 47, 51 ─────────────────────────────────────────────────────────

describe("invalidation and the quality choice", () => {
  test("a receipt edited after a passing review refuses complete, naming review; rerunning the review clears it", () => {
    const run = researchAtHarvest();
    fs.appendFileSync(path.join(run.runDir, "handoffs", "backend-T1.md"), "\nlate edit\n");
    const r = complete(run);
    expect(r.out.detail).toMatch(/review \(invalidated: inputs changed since the gate was decided: [^)]*handoffs\/backend-T1\.md/);
    review(run);
    expect(complete(run).out.detail).not.toContain("review (");
    verify(run);
    expect(complete(run).out.completed).toBe(true);
  });

  test("a BLOCK recommendation with a valid named override completes and the override is cited in the gate outcome; without it, it does not", () => {
    const run = startRun();
    toHarvest(run, "product");
    approveTeam(run, "build");
    writeQualityReport(run, "release", "BLOCK");
    expect(complete(run).out.detail).toContain("product.qa (failed");
    writeQualityReport(run, "release", "BLOCK", "Ana Lima — flaky e2e accepted for this release");
    expect(complete(run).out.completed).toBe(true);
    expect(turnEnd(run)).toBe("closed");
    expect(lastGate(run, "product.qa")).toMatchObject({ outcome: "passed" });
    expect(lastGate(run, "product.qa").reason).toContain("override by Ana Lima");
  });

  for (const choice of ["block", "abort"] as const) {
    test(`a RELEASE-READY recommendation with the choice ${choice} does not complete`, () => {
      const run = startRun();
      toHarvest(run, "product");
      approveTeam(run, "build");
      writeQualityReport(run, choice, "RELEASE-READY");
      expect(complete(run).out.detail).toContain("product.qa (failed");
      expect(readWorkflowCursor(run.runDir)?.node_id).toBe("harvest");
    });
  }
});

// ── Lines 50, 52, 56 ─────────────────────────────────────────────────────────

describe("what invalidates a gate", () => {
  test("a receipt changed after the reviewer read it, before any handler recorded: the first recorded outcome is invalidated", () => {
    const run = startRun();
    writeReceipts(run);
    const file = review(run);
    fs.appendFileSync(path.join(run.runDir, "handoffs", "frontend-T2.md"), "\nchanged after review\n");
    writerHook(run, file);
    const records = gateRecords(run, "review");
    expect(records.length).toBe(1);
    expect(records[0]).toMatchObject({ outcome: "invalidated" });
  });

  test("source edited after a passing verification invalidates verification, not review; so does a new degradation in the dispatch audit", () => {
    const run = researchAtHarvest();
    fs.writeFileSync(path.join(root, "src", "app.ts"), "export const answer = 43;\n");
    let r = complete(run);
    expect(r.out.detail).toContain("verify-done (invalidated: inputs changed since the gate was decided: worktree");
    expect(r.out.detail).not.toContain("review (");
    verify(run);
    fs.mkdirSync(path.join(run.runDir, "logs"), { recursive: true });
    fs.appendFileSync(path.join(run.runDir, "logs", "backend-degradation.jsonl"), JSON.stringify({ schema_version: "guild.backend_degradation.v1", lane: "T1" }) + "\n");
    r = complete(run);
    expect(r.out.detail).toContain("backend-degradation.jsonl");
  });

  test("a spec change invalidates review; a changed review report and a new impact file each invalidate verification", () => {
    let run = researchAtHarvest();
    fs.appendFileSync(path.join(root, ".guild", "spec", `${SLUG}.md`), "- and it is fast\n");
    expect(complete(run).out.detail).toMatch(/review \(invalidated: [^)]*\.guild\/spec\/gates\.md/);

    run = researchAtHarvest();
    fs.writeFileSync(path.join(run.runDir, "review.md"), read(path.join(run.runDir, "review.md"))!.replace("## Blockers", "## Blockers\n\nRe-read."));
    let r = complete(run);
    expect(r.out.detail).toMatch(/verify-done \(invalidated: [^)]*review\.md/);
    expect(r.out.detail).not.toContain("review (");

    run = researchAtHarvest();
    fs.writeFileSync(path.join(run.runDir, "diff-learn.json"), "{}\n");
    r = complete(run);
    expect(r.out.detail).toMatch(/verify-done \(invalidated: [^)]*diff-learn\.json/);
  });

  test("a verification pass with a missing applicable check is invalid for the gate and for the initiative close reader", () => {
    const init = "init-verify";
    fs.mkdirSync(path.join(root, ".guild", "initiatives", "active", init), { recursive: true });
    fs.writeFileSync(path.join(root, ".guild", "initiatives", "active", init, "initiative.yaml"), "initiative:\n  id: init-verify\n  execution_status: done\n  release_status: released\n  documentation_status: updated\n");
    const run = startRun({ initiative: init });
    toHarvest(run, "research");
    writeReceipts(run);
    review(run);
    verify(run, "pass", Object.fromEntries(ALL_CHECKS.filter((n) => n !== "followups").map((n) => [n, "pass"])));
    expect(complete(run).out.detail).toContain("verify-done (invalidated: ambiguous report: pass with applicable check(s) missing: followups");
    expect(evaluateInitiativeClose(root, run.runId).outcome).toBe("failed");
    verify(run);
    expect(evaluateInitiativeClose(root, run.runId).outcome).toBe("passed");
  });

  test("a report without the TaskCell join is valid for a run without TaskCells and invalid for one with them", () => {
    const plain = researchAtHarvest();
    expect(complete(plain).out.completed).toBe(true);
    const cells = startRun();
    toHarvest(cells, "research");
    writeReceipts(cells);
    fs.mkdirSync(path.join(cells.runDir, "task-cells", "T1"), { recursive: true });
    fs.writeFileSync(path.join(cells.runDir, "task-cells", "T1", "terminal.json"), "{}\n");
    review(cells);
    verify(cells);
    expect(complete(cells).out.detail).toContain("pass with applicable check(s) missing: taskcell-join");
    verify(cells, "pass", Object.fromEntries([...ALL_CHECKS, "taskcell-join"].map((n) => [n, "pass"])));
    expect(complete(cells).out.completed).toBe(true);
  });
});

// ── Line 67 ──────────────────────────────────────────────────────────────────

describe("reports are decided on each write; nothing else rewrites them", () => {
  test("a second-stage rewrite and a fail-to-pass edit are each decided again; a credential-bearing write is not decided; gate preparation, the share audit and everything after the close leave receipts and reports unchanged", () => {
    const run = startRun();
    toHarvest(run, "research");
    writeReceipts(run);
    const reviewFile = review(run);
    writerHook(run, reviewFile);
    expect(gateRecords(run, "review").map((r) => r.outcome)).toEqual(["passed"]);
    // The second stage rewrites the report.
    fs.writeFileSync(reviewFile, reviewText(read(reviewFile)!.match(/Gate inputs: sha256:[0-9a-f]{64}/)![0], [["T1", "pass", "fail"], ["T2", "pass", "pass"]], "fail"));
    writerHook(run, reviewFile);
    expect(gateRecords(run, "review").map((r) => r.outcome)).toEqual(["passed", "failed"]);
    // Assembled at run time so the fixture is not a secret in the source.
    const fake = ["sk", "live", "0123456789abcdefghijABCDEFGHIJ"].join("_");
    const secret = read(reviewFile)!.replace("## Blockers", `## Blockers\napi_key = ${fake}`);
    const beforeSecret = read(reviewFile);
    fs.writeFileSync(reviewFile, secret);
    expect(writerHook(run, reviewFile)).toContain("refused by the prose policy");
    expect(gateRecords(run, "review").length).toBe(2);
    fs.writeFileSync(reviewFile, beforeSecret!);
    review(run);
    writerHook(run, reviewFile);
    expect(gateRecords(run, "review").at(-1)).toMatchObject({ outcome: "passed" });

    const verifyFile = verify(run, "fail");
    writerHook(run, verifyFile);
    verify(run, "pass");
    writerHook(run, verifyFile);
    expect(gateRecords(run, "verify-done").map((r) => r.outcome)).toEqual(["failed", "passed"]);

    const rels = ["handoffs/backend-T1.md", "handoffs/frontend-T2.md", "review.md", "verify.md"];
    const fixed = bytesOf(run, rels);
    gateInputs(run, "review", SLUG);
    gateInputs(run, "verify-done", SLUG);
    expect(bytesOf(run, rels)).toEqual(fixed);
    const audit = spawnSync(BUN, [path.join(PLUGIN, "scripts", "dot-guild", "scrub.ts"), "--dry-run", `--workspace=${root}`], { encoding: "utf8", cwd: root, env: cleanEnv(), timeout: 60_000 });
    expect(audit.status).toBe(0);
    expect(bytesOf(run, rels)).toEqual(fixed);
    expect(complete(run).out.completed).toBe(true);
    expect(turnEnd(run)).toBe("closed");
    writerHook(run, reviewFile);
    expect(turnEnd(run)).toBe("already_closed");
    expect(bytesOf(run, rels)).toEqual(fixed);
  });
});

// ── The gate outcome writer finds the run through the session ───────────────

describe("the gate outcome writer", () => {
  test("records through the session's binding, with no run variables", () => {
    const r = ensureSessionRun({
      root, host_id: "claude", session_key: "gates-session", env: {},
      start: (reserved: { run_id: string; binding_ref: string }) => {
        createRunLifecycle({ ...env(), reservedStart: reserved }).startRun(START(null) as never);
      },
    } as never) as { status: string; run_id: string };
    expect(r.status).toBe("ready");
    const run: Run = { root, runId: r.run_id, bindingRef: "", runDir: path.join(root, ".guild", "runs", r.run_id) };
    writeReceipts(run);
    const file = path.join(run.runDir, "review.md");
    const cite = `Gate inputs: ${JSON.parse(spawnless(run)).manifest}`;
    fs.writeFileSync(file, reviewText(cite, PASS_LANES, "pass"));
    expect(writerHook(null, file, { sessionId: "gates-session" })).toContain("review: passed");
    expect(lastGate(run, "review")).toMatchObject({ outcome: "passed" });
  });
});

/** Take the review manifest for a session run, through the run's binding file. */
function spawnless(run: Run): string {
  const binding = JSON.parse(read(path.join(run.runDir, "binding.json"))!);
  const out = runGateCommand(["inputs", "review", "--slug", SLUG], { root, run_id: run.runId, binding_ref: binding.binding_ref });
  expect(out.code).toBe(0);
  return out.stdout;
}

// ── The declared inputs are what each skill reads ───────────────────────────

describe("gate input rows", () => {
  test("each row's inputs are the ones its skill's Input section lists", () => {
    const phrase: Record<string, string> = {
      spec: ".guild/spec/", plan: ".guild/plan/", receipts: "handoffs/", "review-report": "review.md", "verify-report": "verify.md",
      assumptions: "assumptions.md", impact: "diff-learn.json", "dispatch-audit": "backend-degradation.jsonl", "taskcell-records": "task-cells", worktree: "worktree", "team-decision": "team-plan/",
    };
    const section = (rel: string, from: string, to: string): string => {
      const t = fs.readFileSync(path.join(PLUGIN, rel), "utf8");
      return t.slice(t.indexOf(from), t.indexOf(to, t.indexOf(from)));
    };
    const skills: Record<string, string> = {
      review: section("skills/meta/review/SKILL.md", "## Input", "## Stage 1"),
      "verify-done": section("skills/quality/references/verify-done.md", "## Input", "## Named checks"),
      "product.qa": section("skills/quality/SKILL.md", "# Required inputs", "# Output format"),
      d5: section("skills/meta/team-compose/SKILL.md", "## Input", "## Workflow"),
    };
    for (const [gate, kinds] of Object.entries(GATE_INPUT_ROWS)) {
      for (const kind of kinds) expect({ gate, kind, listed: skills[gate]!.includes(phrase[kind]!) }).toEqual({ gate, kind, listed: true });
    }
  });
});
