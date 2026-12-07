/**
 * Lineage readers: the effective state as every reader reports it, the
 * initiative close check judged by continuation lineage, program manifests
 * under a per-program lock, the dispatch audit and evidence read through the
 * continuation chain and the run locator, and sharing a run as a historical
 * record, over real runs started by the shared start, parked by the shared
 * close and continued by `guild run continue`.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  StackFacade,
  appendGateRecord,
  checkInitiativeEvidenceRefs,
  createRealEnv,
  createRunLifecycle,
  digestEvidence,
  exportRunShare,
  finishOrParkRun,
  gatesNotHolding,
  loadClassGraph,
  loadRunBinding,
  loadRunState,
  planRunShare,
  readRunManifest,
  readSharedRun,
  readWorkflowCursor,
  reconcileParkedRun,
  resolveGateReport,
  resolveRunReceipts,
  runStateOf,
  sweepRunLifetimes,
  upsertLane,
  validateRunRecordDir,
  verificationReportVerdict,
  type WorkflowClass,
} from "../../src/domains/lifecycle";
import { loadOrAnalyzeRun } from "../../src/domains/telemetry";
import { startRunOnly } from "../../src/runtime/hooks/run-trace";
import { runSessionVerb } from "../../src/runtime/cli/session-verbs";
import { runWorkLoop } from "../../src/runtime/cli/work-loop";
import { checkRunReceipts } from "../../src/runtime/cli/check-handoff-receipts";
import { stackValidator } from "../../src/domains/lifecycle/stack/stack-contract-validator";
import { makeAssignmentFor } from "../fixtures/task-cell-doubles";

const PLUGIN = path.join(__dirname, "..", "..");
const BUN = Bun.which("bun") ?? "bun";
// The trace server's own client SDK; the tests package does not carry it.
const SDK = path.join(PLUGIN, "src", "runtime", "mcp", "telemetry", "node_modules", "@modelcontextprotocol", "sdk", "dist", "esm");
const DAY = 86_400_000;
const SLUG = "feature";
const resolveHost = (requested: string) => ({ requested, resolved: (requested === "auto" ? "claude" : requested) as never });

let root = "";
let home = "";
const savedCwd = process.cwd();
const saved: Record<string, string | undefined> = {};
const ENV_KEYS = ["GUILD_STATE_HOME", "GUILD_CACHE_HOME", "GUILD_RUN_ID", "GUILD_RUN_BINDING_REF", "CLAUDECODE"] as const;

function makeRoot(dir: string): void {
  fs.mkdirSync(path.join(dir, ".guild"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nkind: project\n");
}

beforeEach(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-lineage-")));
  root = path.join(home, "project");
  makeRoot(root);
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

const runsDir = (r: string = root): string => path.join(r, ".guild", "runs");
const runDir = (id: string): string => path.join(runsDir(), id);
const archivedDir = (id: string, r: string = root): string => path.join(runsDir(r), "_archive", id);
const ref = (id: string): string => loadRunBinding({ root, run_id: id })!.binding_ref;

function start(): string {
  const id = startRunOnly(root, resolveHost, { command: "/guild:build" });
  if (id === null) throw new Error("start failed");
  return id;
}

function inRoot<T>(fn: () => T): T {
  process.chdir(root);
  try {
    return fn();
  } finally {
    process.chdir(savedCwd);
  }
}

const park = (id: string): string => inRoot(() => finishOrParkRun(root, id, ref(id), { reconcileGates: (ctx) => gatesNotHolding(ctx.root, ctx.run_dir) }));
const closeRun = (id: string, status: "closed" | "failed"): void =>
  inRoot(() => void createRunLifecycle(createRealEnv(root, resolveHost)).closeRun(id, { status, binding_ref: ref(id) }));

function continueFresh(parked: string): string {
  const e = runSessionVerb(["ensure", "--cwd", root], { ...process.env });
  expect(e.code).toBe(0);
  const token = JSON.parse(e.stdout).token as string;
  const r = runSessionVerb(["continue", parked, "--session", token, "--cwd", root], { ...process.env });
  expect(r.stderr).toBe("");
  expect(r.code).toBe(0);
  return JSON.parse(r.stdout).run_id as string;
}

const workLoop = (...argv: string[]) => runWorkLoop([...argv, "--cwd", root]) as { code: number; out: any };
const bind = (id: string, klass: WorkflowClass) => expect(workLoop("bind", "--run-id", id, "--class", klass, "--source", "typed_verb").code).toBe(0);
function route(id: string, node: string, outcome: string): void {
  expect(workLoop("route", "--run-id", id, "--decision", JSON.stringify({ run_id: id, node_id: node, outcome })).code).toBe(0);
}
function routeTo(id: string, target: string): void {
  const g = loadClassGraph("product", { cwd: root }).graph;
  for (let guard = 0; readWorkflowCursor(runDir(id))!.node_id !== target; guard++) {
    expect(guard).toBeLessThan(20);
    const at = readWorkflowCursor(runDir(id))!.node_id;
    const edge = (g.edges ?? []).find((e) => e.from === at && e.on === "next" && typeof e.to === "string")
      ?? (g.edges ?? []).find((e) => e.from === at && e.on === "skip" && typeof e.to === "string");
    route(id, at, edge!.on);
  }
}

/** Every file of a directory, with its bytes' digest and its modification time. */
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

const sha = (file: string): string => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

// ── plan, receipts, gates ───────────────────────────────────────────────────

const put = (rel: string, body: string, at: string = root): void => {
  fs.mkdirSync(path.dirname(path.join(at, rel)), { recursive: true });
  fs.writeFileSync(path.join(at, rel), body);
};
const PLAN = `.guild/plan/${SLUG}.md`;
const SPEC = `.guild/spec/${SLUG}.md`;

function writePlan(lanes: readonly string[]): void {
  put(PLAN, `# Plan\n\n${lanes.map((l) => `## Lane: ${l}\n- task-id: ${l}\n- owner: dev\n- scope: ${l} work\n`).join("\n")}`);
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
    `## evidence\n- tests pass (${note})\n`,
    "## followups\n- none\n",
    "```guild.handoff.v2",
    JSON.stringify(env, null, 2),
    "```",
    "",
  ].join("\n");
}

const receiptKey = (id: string, task: string) => `.guild/runs/${id}/handoffs/dev-${task}.md`;

function completeLane(id: string, task: string, note?: string): void {
  put(receiptKey(id, task), receiptBody(task, note));
  upsertLane(runDir(id), { runId: id, planSlug: SLUG }, task, { status: "done", receipt_ref: `handoffs/dev-${task}.md` });
}

function gate(id: string, name: string, keys: readonly string[], outcome = "passed"): void {
  appendGateRecord(runDir(id), { run_id: id, gate: name, outcome, digests: digestEvidence(root, keys) });
}

const CHECKS = ["tests", "scope", "success-criteria", "followups", "assumptions", "dispatch-integrity"] as const;

/** A verification report in the strict format every reader shares. */
const verifyReport = (id: string, overall: "pass" | "fail" = "pass", checks: readonly string[] = CHECKS): string =>
  `# Verify — ${id}\nOverall status: ${overall}\n\n${checks.map((c, i) => `- ${c}: ${overall === "fail" && i === 0 ? "fail" : "pass"}`).join("\n")}\n`;

/** A product run planned and built with lane A, at harvest, its review passed. */
function builtRun(note?: string): string {
  writePlan(["A"]);
  put(SPEC, "# Spec\n");
  const id = start();
  bind(id, "product");
  routeTo(id, "build");
  completeLane(id, "A", note);
  gate(id, "review", [SPEC, PLAN, receiptKey(id, "A")]);
  routeTo(id, "harvest");
  return id;
}

/** Attach a run to an initiative in its start manifest. */
function attach(id: string, initiative: string): void {
  const file = path.join(runDir(id), "run.yaml");
  const text = fs.readFileSync(file, "utf8").replace("run_scope: independent", "run_scope: initiative").replace("initiative_attachment: null", `initiative_attachment: ${initiative}`);
  fs.writeFileSync(file, text);
}

// ── the Stack ───────────────────────────────────────────────────────────────

function packageRoot(): string {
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
  return pkg;
}

function facade() {
  const f = new StackFacade({ root, packageRoot: packageRoot(), validate: stackValidator(), now: () => new Date() });
  const session = f.dispatch({ action: "bind" }) as any;
  const read = (operation: string, target?: unknown) =>
    f.dispatch({ action: "read", schema_version: "guild.stack.p05.read_request.v1", session_id: session.session_id, source_id: session.root.source_id, operation, arguments: { ...(target ? { target } : {}), cursor: null, limit: 200 } }) as any;
  let serial = 0;
  const execute = (operation: string, args: unknown) => {
    const p = f.dispatch({ action: "preview", request: { session_id: session.session_id, source_id: session.root.source_id, operation, arguments: args, targets: [], idempotency_key: `p-${++serial}` } }) as any;
    f.dispatch({ action: "decide", operation_id: p.operation_id, request: { session_id: session.session_id, preview_hash: p.preview_hash, decision: "approved", rationale: "lineage fixture" } });
    return f.dispatch({ action: "apply", operation_id: p.operation_id, request: { session_id: session.session_id, preview_hash: p.preview_hash, idempotency_key: `a-${serial}` } }) as any;
  };
  const createInitiative = (): string => read("initiative.inspect", execute("initiative.create", { title: "Lineage", body: "Fixture summary", owner: "operator", acceptance: ["Acceptance condition"] }).after[0]).items[0].ref.id;
  const closeCheck = (id: string) => read("initiative.close_check", read("initiative.list").items.find((i: any) => i.ref.id === id).ref).items[0].data;
  return { read, createInitiative, closeCheck };
}

/** The exec leg of the initiative close check: what the lineage judgment decides. */
const lineagePasses = (s: ReturnType<typeof facade>, initiative: string): boolean => s.closeCheck(initiative).inputs.execVerified;

// ── #29 effective state ─────────────────────────────────────────────────────

describe("one effective state for every reader", () => {
  test("#29: the status command, the trace server and run analysis report a reconciled, an abandoned and a continued run with the same effective state; a shared reconciled run keeps its disposition; a run parked and later reconciled as closed stays ineligible for benchmarks", async () => {
    const reconciled = start();
    const abandoned = start();
    const continued = builtRun();
    for (const id of [reconciled, abandoned, continued]) expect(park(id)).toBe("resumable");
    reconcileParkedRun(root, reconciled, { status: "closed", reason: "finished by hand" });
    const child = continueFresh(continued);
    // Everything parked is past the abandon age now; reconciled and continued are not abandoned.
    put(".guild/settings.json", JSON.stringify({ lifetime: { abandon_days: 1e-9 } }));
    await Bun.sleep(5);

    const expected = {
      [reconciled]: { state: "reconciled", outcome: "closed" },
      [abandoned]: { state: "abandoned", outcome: "failed" },
      [continued]: { state: "continued", outcome: "resumable" },
    } as const;
    for (const [id, want] of Object.entries(expected)) expect(runStateOf(root, id)).toEqual(want);

    // The status command.
    const status = spawnSync(BUN, [path.join(PLUGIN, "hooks", "run-trace.ts"), "status", "--cwd", root], { encoding: "utf8", env: { ...process.env } });
    expect(status.status).toBe(0);
    for (const [id, want] of Object.entries(expected)) expect(status.stdout).toContain(`run ${id}: ${want.state} (${want.outcome})`);
    expect(status.stdout).not.toContain(`run ${child}:`);

    // The trace server.
    const { Client } = await import(path.join(SDK, "client", "index.js"));
    const { StdioClientTransport } = await import(path.join(SDK, "client", "stdio.js"));
    const client = new Client({ name: "lineage-test", version: "0.0.1" }, { capabilities: {} });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(PLUGIN, "runtime", "guild-mcp.js"), "trace"], env: { ...(process.env as Record<string, string>), GUILD_TELEMETRY_CWD: root } }));
    let listed: { run_id: string; effective_state: string; outcome: string }[];
    try {
      const res = (await client.callTool({ name: "trace_list_runs", arguments: {} })) as { content: { type: string; text: string }[] };
      listed = JSON.parse(res.content.filter((c) => c.type === "text").map((c) => c.text).join("\n")).runs;
    } finally {
      await client.close();
    }
    for (const [id, want] of Object.entries(expected)) expect(listed.find((r) => r.run_id === id)).toMatchObject({ effective_state: want.state, outcome: want.outcome });

    // Run analysis, through the same function; its source gains the disposition file.
    for (const [id, want] of Object.entries(expected)) expect(loadOrAnalyzeRun(root, id, { runState: runStateOf }).run_state).toEqual(want);
    const before = loadOrAnalyzeRun(root, abandoned).analysis.source_hash;
    reconcileParkedRun(root, abandoned, { status: "failed", reason: "abandoned work" });
    expect(loadOrAnalyzeRun(root, abandoned).analysis.source_hash).not.toBe(before);

    // A parked run reconciled as closed keeps the eligibility fixed at its first close.
    const provenance = JSON.parse(fs.readFileSync(path.join(runDir(reconciled), "provenance.json"), "utf8"));
    expect(provenance.status).toBe("resumable");
    expect(provenance.benchmark_eligible).toBe(false);

    // Shared into a clean root, the reconciled run keeps its disposition and its state.
    const clean = path.join(home, "clean");
    makeRoot(clean);
    exportRunShare(root, [reconciled], clean);
    expect(fs.readFileSync(path.join(runsDir(clean), reconciled, "disposition.json"), "utf8")).toBe(fs.readFileSync(path.join(runDir(reconciled), "disposition.json"), "utf8"));
    expect(runStateOf(clean, reconciled)).toEqual(expected[reconciled]);
    expect(JSON.parse(fs.readFileSync(path.join(runsDir(clean), reconciled, "provenance.json"), "utf8")).benchmark_eligible).toBe(false);
  }, 60_000);
});

// ── #49 program manifests ───────────────────────────────────────────────────

describe("program manifests", () => {
  test("#49: two waves of one program recording their status at the same time both appear in the manifest", async () => {
    const go = path.join(home, "go");
    const proc = (wave: number) =>
      new Promise<string>((resolve) => {
        const p = spawn(BUN, [path.join(__dirname, "support", "program-wave-proc.ts"), root, "prog", String(wave), "25", go], { env: { ...process.env } });
        let out = "";
        p.stdout.on("data", (d) => (out += d));
        p.on("close", () => resolve(out));
      });
    const both = Promise.all([proc(1), proc(2)]);
    await Bun.sleep(400);
    fs.writeFileSync(go, "");
    expect(await both).toEqual(["done\n", "done\n"]);
    const manifest = readRunManifest(root, "prog")!;
    expect(manifest.waves.map((w) => [w.wave_index, w.status])).toEqual([[1, "completed"], [2, "completed"]]);
    expect(manifest.current_wave).toBe(2);
  }, 60_000);
});

// ── the initiative close check judges lineages ──────────────────────────────

describe("initiative close check by lineage", () => {
  test("#53: a run parked before verification and continued to a passing finish closes; with two continuations one unverified blocks until reconciled as failed; a failing predecessor continued to a pass does not block", () => {
    const s = facade();

    // Parked before verification, continued to a passing finish.
    const one = s.createInitiative();
    const parked = builtRun();
    attach(parked, one);
    park(parked);
    expect(lineagePasses(s, one)).toBe(false);
    const child = continueFresh(parked);
    put(`.guild/runs/${child}/verify.md`, verifyReport(child));
    closeRun(child, "closed");
    expect(lineagePasses(s, one)).toBe(true);

    // Two continuations, one passing and one without verification.
    const two = s.createInitiative();
    const p2 = builtRun();
    attach(p2, two);
    park(p2);
    const good = continueFresh(p2);
    const bad = continueFresh(p2);
    put(`.guild/runs/${good}/verify.md`, verifyReport(good));
    expect(lineagePasses(s, two)).toBe(false);
    park(bad);
    reconcileParkedRun(root, bad, { status: "failed", reason: "superseded by the other branch" });
    expect(lineagePasses(s, two)).toBe(true);

    // A predecessor with a failing verification report, continued to a pass.
    const three = s.createInitiative();
    const p3 = builtRun();
    attach(p3, three);
    put(`.guild/runs/${p3}/verify.md`, verifyReport(p3, "fail"));
    park(p3);
    const fixed = continueFresh(p3);
    put(`.guild/runs/${fixed}/verify.md`, verifyReport(fixed));
    expect(lineagePasses(s, three)).toBe(true);
  }, 60_000);

  test("#48: a verification report the strict parser accepts is accepted by the initiative close reader and the reverse, for pass and for fail", () => {
    const s = facade();
    const variants: Record<string, (id: string) => string> = {
      "valid pass": (id) => verifyReport(id),
      "valid fail": (id) => verifyReport(id, "fail"),
      "pass citing its input manifest": (id) => `${verifyReport(id)}Gate inputs: sha256:${"a".repeat(64)}\n`,
      "pass missing an applicable check": (id) => verifyReport(id, "pass", CHECKS.slice(1)),
      "pass with a failed check": (id) => verifyReport(id).replace("- scope: pass", "- scope: fail"),
      "fail naming no failed check": (id) => verifyReport(id, "pass").replace("Overall status: pass", "Overall status: fail"),
      "title naming another run": () => verifyReport("run-20261204-000000-other"),
      "check marks with no verdict line": (id) => `# Verify — ${id}\n\n${CHECKS.map((c) => `- ${c}: ✓`).join("\n")}\n`,
      "two verdict lines": (id) => `${verifyReport(id)}Overall status: pass\n`,
      "verdict word that is not allowed": (id) => verifyReport(id).replace("Overall status: pass", "Overall status: passed"),
      "unknown check": (id) => `${verifyReport(id)}- vibes: pass\n`,
      "the earlier numbered format": (id) => `# Verify — ${id}\n\nOverall status: pass\n\n${[1, 2, 3, 4, 5, 6].map((n) => `${n}. pass`).join("\n")}\n`,
    };
    const seen = { accepted_pass: 0, accepted_fail: 0, rejected: 0 };
    for (const [name, body] of Object.entries(variants)) {
      const init = s.createInitiative();
      const id = start();
      attach(id, init);
      expect(fs.existsSync(path.join(runDir(id), "run-meta.json"))).toBe(true);
      const report = body(id);
      put(`.guild/runs/${id}/verify.md`, report);
      const strict = verificationReportVerdict(report, { runId: id, usedTaskCells: false });
      const strictPass = strict.status === "valid" && strict.decision === "pass";
      if (strict.status === "valid") seen[strict.decision === "pass" ? "accepted_pass" : "accepted_fail"]++;
      else seen.rejected++;
      expect({ name, close: lineagePasses(s, init) }).toEqual({ name, close: strictPass });
    }
    // The variants cover an accepted pass, an accepted fail and rejected reports.
    expect(seen.accepted_pass).toBeGreaterThan(0);
    expect(seen.accepted_fail).toBeGreaterThan(0);
    expect(seen.rejected).toBeGreaterThan(0);

    // With TaskCells the join check applies to both readers alike.
    const init = s.createInitiative();
    const id = start();
    attach(id, init);
    put(`.guild/runs/${id}/task-cells/A/1/inst-1/assignment.json`, "{}\n");
    put(`.guild/runs/${id}/verify.md`, verifyReport(id));
    expect(verificationReportVerdict(verifyReport(id), { runId: id, usedTaskCells: true }).status).toBe("ambiguous");
    expect(lineagePasses(s, init)).toBe(false);
    put(`.guild/runs/${id}/verify.md`, verifyReport(id, "pass", [...CHECKS, "taskcell-join"]));
    expect(lineagePasses(s, init)).toBe(true);
  }, 90_000);

  test("#57: a continuation performing the initiative close before its own close record exists passes on its verification evidence, while another unfinished branch of the same lineage still blocks", () => {
    const s = facade();
    const init = s.createInitiative();
    const parked = builtRun();
    attach(parked, init);
    park(parked);
    const asking = continueFresh(parked);
    put(`.guild/runs/${asking}/verify.md`, verifyReport(asking));
    expect(fs.existsSync(path.join(runDir(asking), "provenance.json"))).toBe(false);
    expect(lineagePasses(s, init)).toBe(true);
    // A second, unfinished branch without a passing report blocks.
    const other = continueFresh(parked);
    expect(fs.existsSync(path.join(runDir(other), "provenance.json"))).toBe(false);
    expect(lineagePasses(s, init)).toBe(false);
    const check = s.closeCheck(init);
    expect(check.evidence.map((e: any) => e.path)).toContain(`runs/${asking}/verify.md`);
  }, 60_000);

  test("#59: two continuations of one run, both with passing verification and neither finished, each pass the initiative close check when they ask at the same time", async () => {
    const s = facade();
    const init = s.createInitiative();
    const parked = builtRun();
    attach(parked, init);
    park(parked);
    const a = continueFresh(parked);
    const b = continueFresh(parked);
    for (const id of [a, b]) put(`.guild/runs/${id}/verify.md`, verifyReport(id));
    const go = path.join(home, "go");
    const ask = () =>
      new Promise<string>((resolve) => {
        const p = spawn(BUN, [path.join(__dirname, "support", "close-check-proc.ts"), root, packageRoot(), init, go], { env: { ...process.env } });
        let out = "";
        p.stdout.on("data", (d) => (out += d));
        p.stderr.on("data", (d) => (out += d));
        p.on("close", () => resolve(out.trim()));
      });
    const both = Promise.all([ask(), ask()]);
    await Bun.sleep(800);
    fs.writeFileSync(go, "");
    expect(await both).toEqual(['{"pass":true}', '{"pass":true}']);
    for (const id of [a, b]) expect(fs.existsSync(path.join(runDir(id), "provenance.json"))).toBe(false);
  }, 60_000);
});

// ── the dispatch audit through the chain ────────────────────────────────────

describe("dispatch integrity through the continuation chain", () => {
  const degradation = (id: string, lane: string, decision = "allow_recorded") =>
    `${JSON.stringify({ schema_version: "guild.backend_degradation.v1", ts: "2026-12-04T00:00:00.000Z", event: "backend_degradation", tool: "Agent", specialist: "dev", ok: false, ms: 0, run_id: id, decision, reason: "team_substrate_unavailable", snapshot_agent_mode: "team", substrate: "none", lane_evidence: "carrier", lane_id: lane })}\n`;
  const audit = (id: string) => spawnSync(BUN, [path.join(PLUGIN, "scripts", "audit-run-sinks.ts"), "--run-id", id, "--cwd", root], { encoding: "utf8", env: { ...process.env } });

  test("#54: a continuation inheriting a lane that had an unaccepted degradation in the parked run fails verification on dispatch integrity", () => {
    const parked = builtRun();
    put(`.guild/runs/${parked}/logs/backend-degradation.jsonl`, degradation(parked, "A"));
    park(parked);
    const child = continueFresh(parked);
    expect(loadRunState(runDir(child))?.lanes["A"]?.inherited_from?.run_id).toBe(parked);
    // The continuation has no sink of its own; the inherited lane's degradation is still caught.
    expect(fs.existsSync(path.join(runDir(child), "logs", "backend-degradation.jsonl"))).toBe(false);
    const dirty = audit(child);
    expect(dirty.status).toBe(1);
    expect(dirty.stderr).toContain("1 backend degradation(s)");

    // Control: the same chain with a clean parked run passes.
    const clean = builtRun();
    park(clean);
    const cleanChild = continueFresh(clean);
    expect(audit(cleanChild).status).toBe(0);
  }, 60_000);
});

// ── evidence through the locator ────────────────────────────────────────────

describe("evidence and inherited files across archiving", () => {
  const archiveNow = () => sweepRunLifetimes(root, { now: () => new Date(Date.now() + 40 * DAY) });

  test("#61: an initiative's evidence, and a continuation's inherited receipts and reports, are found the same before and after the contributing run is archived", () => {
    const s = facade();
    const init = s.createInitiative();
    const parked = builtRun();
    attach(parked, init);
    put(`.guild/runs/${parked}/verify.md`, verifyReport(parked));
    gate(parked, "verify-done", [receiptKey(parked, "A")]);
    park(parked);
    const child = continueFresh(parked);
    closeRun(child, "closed");
    const evidenceRef = receiptKey(parked, "A");
    const initDir = path.join(root, ".guild", "initiatives", "active", init);
    const found = () => {
      const receipts = resolveRunReceipts(locate(child), root);
      const report = resolveGateReport(locate(child), "verify.md", "verify-done", root);
      const evidence = checkInitiativeEvidenceRefs(root, initDir, { close_gate: { evidence: [evidenceRef] } });
      return {
        receipts: receipts.receipts.map((r) => [r.name, r.run_id, r.inherited, sha(r.file)]),
        refused: receipts.refused,
        report: report === null ? null : [report.run_id, report.inherited, sha(report.file)],
        evidence: [evidence.valid, evidence.checked.map((c) => sha(c.resolved_path))],
        receipt_gate: checkRunReceipts(root, child).ok,
        lineage: lineagePasses(s, init),
      };
    };
    const locate = (id: string) => (fs.existsSync(runDir(id)) ? runDir(id) : archivedDir(id));
    const before = found();
    expect(before.receipts).toEqual([["dev-A.md", parked, true, sha(path.join(runDir(parked), "handoffs", "dev-A.md"))]]);
    expect(before.report?.[0]).toBe(parked);
    expect(before.evidence[0]).toBe(true);
    expect(before.receipt_gate).toBe(true);
    expect(before.lineage).toBe(true);

    expect(archiveNow().archived.sort()).toEqual([child, parked].sort());
    expect(fs.existsSync(archivedDir(parked))).toBe(true);
    expect(found()).toEqual(before);
  }, 60_000);

  test("#63: an initiative evidence reference to a handoff in a live run validates unchanged after that run is archived", () => {
    const s = facade();
    const init = s.createInitiative();
    const id = builtRun();
    closeRun(id, "closed");
    const evidenceRef = receiptKey(id, "A");
    const initFile = path.join(root, ".guild", "initiatives", "active", init, "initiative.yaml");
    const manifest = JSON.parse(fs.readFileSync(initFile, "utf8"));
    manifest.initiative.close_gate = { evidence: [evidenceRef] };
    fs.writeFileSync(initFile, JSON.stringify(manifest, null, 2));
    const errors = () => s.closeCheck(init).evidence_errors.map((e: any) => e.code);
    const direct = () => checkInitiativeEvidenceRefs(root, path.dirname(initFile), manifest.initiative);
    expect(direct().valid).toBe(true);
    expect(errors()).not.toContain("missing_evidence");
    expect(errors()).not.toContain("invalid_evidence");

    expect(archiveNow().archived).toContain(id);
    expect(fs.existsSync(runDir(id))).toBe(false);
    // The stored reference is unchanged and resolves through the locator.
    expect(JSON.parse(fs.readFileSync(initFile, "utf8")).initiative.close_gate.evidence).toEqual([evidenceRef]);
    const after = direct();
    expect(after.valid).toBe(true);
    expect(after.checked[0]!.resolved_path).toBe(path.join(archivedDir(id), "handoffs", "dev-A.md"));
    expect(errors()).not.toContain("missing_evidence");
    expect(errors()).not.toContain("invalid_evidence");
    expect(s.read("run.list").items.map((r: any) => r.ref.id)).toContain(id);
  }, 60_000);
});

// ── sharing: historical records ─────────────────────────────────────────────

describe("sharing a run", () => {
  /** A TaskCell assignment binding lane A of `id` to the dev role. */
  function taskCell(id: string): string {
    const cell = { cell_id: "cell-1", run_id: id, logical_task_id: "A", goal_id: "goal-1", phase_id: "build", step_id: "step-1", team_id: "team-1", fanout: "lead_plus_one", lead: { lead_binding_id: "lb-1" }, instance_ids: [] };
    const instance = { instance_id: "inst-1", cell_id: "cell-1", run_id: id, logical_task_id: "A", task_run_id: "tr-1", attempt: 1, attempt_id: "att-1", worker_role: "dev", substrate: "tmux", state: "ready" };
    const assignment = makeAssignmentFor(cell as never, instance as never);
    const rel = `.guild/runs/${id}/task-cells/A/1/inst-1/assignment.json`;
    put(rel, `${JSON.stringify(assignment, null, 2)}\n`);
    return rel;
  }

  test("#64: a marked run with TaskCells and an accepted degradation validates in a clean root as a historical record; a continuation shared without its ancestor and a run with a withheld file report incomplete evidence; sharing changes no byte; an archived run shares the same as a live one", () => {
    // A marked run with TaskCells and an operator-accepted degradation, closed.
    const id = builtRun();
    const cellRel = taskCell(id);
    put(`.guild/runs/${id}/logs/backend-degradation.jsonl`, JSON.stringify({ schema_version: "guild.backend_degradation.v1", run_id: id, lane_id: "A", decision: "allow_override", reason: "team_substrate_unavailable", override_env: "operator" }) + "\n");
    put(`.guild/runs/${id}/verify.md`, verifyReport(id));
    gate(id, "verify-done", [receiptKey(id, "A"), `.guild/runs/${id}/logs/backend-degradation.jsonl`, cellRel, `.guild/runs/${id}/verify.md`]);
    closeRun(id, "closed");
    expect(validateRunRecordDir(runDir(id)).ok).toBe(true);
    const before = snapshot(runDir(id));

    const clean = path.join(home, "clean");
    makeRoot(clean);
    const [record] = exportRunShare(root, [id], clean);
    expect(record!.withheld).toEqual([]);
    expect(record!.files).toContain("task-cells/A/1/inst-1/assignment.json");
    expect(record!.files).toContain("logs/backend-degradation.jsonl");
    expect(record!.files).toContain("transitions.jsonl");
    const shared = readSharedRun(clean, id)!;
    expect(shared.record_valid).toBe(true);
    expect(shared.historical).toBe(true);
    expect(shared.gates.map((g) => [g.gate, g.outcome, g.status, g.historical, g.current_verification])).toEqual([
      ["review", "passed", "recorded", true, false],
      ["verify-done", "passed", "recorded", true, false],
    ]);
    // Sharing changed no byte of the closed run.
    expect(snapshot(runDir(id))).toEqual(before);

    // A continuation shared without its ancestor: the gates resting on the ancestor are incomplete evidence.
    const parked = builtRun();
    park(parked);
    const child = continueFresh(parked);
    const alone = path.join(home, "alone");
    makeRoot(alone);
    exportRunShare(root, [child], alone);
    const childView = readSharedRun(alone, child)!;
    expect(childView.gates.find((g) => g.gate === "review")).toMatchObject({ status: "incomplete_evidence", ancestor_not_shared: parked });
    const together = planRunShare(root, [child, parked]).find((r) => r.run_id === child)!;
    expect(together.gates.find((g) => g.gate === "review")?.status).toBe("recorded");

    // A run with a withheld file: left untouched, out of the share, its gates incomplete.
    const leaky = builtRun("password=hunter2-not-a-real-secret");
    closeRun(leaky, "closed");
    const leakyBefore = snapshot(runDir(leaky));
    const leakyRoot = path.join(home, "leaky");
    makeRoot(leakyRoot);
    const [leakyRecord] = exportRunShare(root, [leaky], leakyRoot);
    expect(leakyRecord!.withheld).toEqual(["handoffs/dev-A.md"]);
    expect(fs.existsSync(path.join(runsDir(leakyRoot), leaky, "handoffs", "dev-A.md"))).toBe(false);
    expect(readSharedRun(leakyRoot, leaky)!.gates.find((g) => g.gate === "review")).toMatchObject({ status: "incomplete_evidence", not_included: [receiptKey(leaky, "A")] });
    expect(snapshot(runDir(leaky))).toEqual(leakyBefore);

    // An archived run's handoffs, event log and consented payloads are shared the same as a live run's.
    const consented = builtRun();
    put(`.guild/runs/${consented}/share-payloads.flag`, "");
    put(`.guild/runs/${consented}/logs/payloads/p1.json`, `{"payload":1}\n`);
    closeRun(consented, "closed");
    const live = planRunShare(root, [consented])[0]!;
    expect(live.files).toContain("logs/payloads/p1.json");
    expect(live.files).toContain("logs/v1.4-events.jsonl");
    expect(live.files).toContain("handoffs/dev-A.md");
    expect(sweepRunLifetimes(root, { now: () => new Date(Date.now() + 40 * DAY) }).archived).toContain(consented);
    const archived = planRunShare(root, [consented])[0]!;
    expect(archived.location).toBe("archived");
    expect(archived.files).toEqual(live.files);
    expect(archived.gates).toEqual(live.gates);
  }, 90_000);

  test("#65: an archived run passes run-record validation and can be shared, with every file identical to the run as it closed", () => {
    const id = builtRun();
    closeRun(id, "closed");
    const closedState = snapshot(runDir(id));
    expect(sweepRunLifetimes(root, { now: () => new Date(Date.now() + 40 * DAY) }).archived).toContain(id);
    expect(snapshot(archivedDir(id))).toEqual(closedState);
    const validation = validateRunRecordDir(archivedDir(id));
    expect(validation.findings).toEqual([]);
    expect(validation.ok).toBe(true);

    const clean = path.join(home, "clean");
    makeRoot(clean);
    const [record] = exportRunShare(root, [id], clean);
    expect(record!.location).toBe("archived");
    expect(record!.files.length).toBeGreaterThan(0);
    for (const rel of record!.files) {
      expect(sha(path.join(archivedDir(id, clean), rel))).toBe(sha(path.join(archivedDir(id), rel)));
      expect(closedState[rel.split("/").join(path.sep)]?.split(":")[0]).toBe(sha(path.join(archivedDir(id, clean), rel)));
    }
    expect(snapshot(archivedDir(id))).toEqual(closedState);
    expect(readSharedRun(clean, id)!.record_valid).toBe(true);
  }, 60_000);

  test("#66: after a scrub pattern is added, a continuation inheriting a receipt the pattern matches records its original digest, changes no byte of the ancestor and marks it withheld; an accepted TaskCell receipt keeps its identity", () => {
    const parked = builtRun("ticket ACME-1234");
    const cellRel = taskCell(parked);
    const cellReceipt = `.guild/runs/${parked}/task-cells/A/1/inst-1/receipt.json`;
    put(cellReceipt, `${JSON.stringify({ schema_version: "guild.task_cell_receipt.v1", note: "ACME-1234", accepted: true })}\n`);
    const receiptDigest = sha(path.join(root, receiptKey(parked, "A")));
    const cellDigest = sha(path.join(root, cellReceipt));
    park(parked);
    const ancestorBefore = snapshot(runDir(parked));
    // Nothing matched when the receipts were written.
    expect(planRunShare(root, [parked])[0]!.withheld).toEqual([]);

    put(".guild/settings.json", JSON.stringify({ secrets_policy: { redaction_patterns: ["ACME-\\d+"] } }));
    const child = continueFresh(parked);
    const inherited = loadRunState(runDir(child))!.lanes["A"]!.inherited_from!;
    expect(inherited.run_id).toBe(parked);
    expect([receiptDigest, `sha256:${receiptDigest}`]).toContain(inherited.receipt_digest);

    const [childRecord, parentRecord] = [child, parked].map((r) => planRunShare(root, [child, parked]).find((x) => x.run_id === r)!);
    expect(parentRecord!.withheld).toEqual(["handoffs/dev-A.md", "task-cells/A/1/inst-1/receipt.json"]);
    expect(childRecord!.gates.find((g) => g.gate === "review")).toMatchObject({ status: "incomplete_evidence", not_included: [receiptKey(parked, "A")] });

    // The scrubber, run over the whole root, rewrites nothing in the closed ancestor and lists the withheld files.
    const scrub = spawnSync(BUN, [path.join(PLUGIN, "scripts", "dot-guild", "scrub.ts"), `--workspace=${root}`], { encoding: "utf8", cwd: root, env: { ...process.env } });
    expect(scrub.status).toBe(0);
    expect(scrub.stdout).toContain(`[withheld] ${parked}/${path.join("handoffs", "dev-A.md")}`);
    expect(snapshot(runDir(parked))).toEqual(ancestorBefore);
    expect(sha(path.join(root, receiptKey(parked, "A")))).toBe(receiptDigest);
    expect(sha(path.join(root, cellReceipt))).toBe(cellDigest);
    expect(fs.existsSync(path.join(root, cellRel))).toBe(true);
    // The inherited receipt still holds for the continuation: its identity never changed.
    expect(resolveRunReceipts(runDir(child), root).refused).toEqual([]);
  }, 60_000);
});
