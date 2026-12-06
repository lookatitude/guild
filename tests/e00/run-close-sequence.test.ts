/**
 * The close sequence: the close record is its commit point, the close takes a
 * status, a refused close writes nothing, a blocked close records only its gate
 * outcome, an interrupted close is completed by the next close or the sweep
 * with no nonce, an ordinary write after the close record is refused while the
 * close's own steps succeed, and reconcile writes one disposition and the
 * memory summary, which the sweep completes after a kill.
 *
 * The kill-point legs run the close in a child process (Bun, and Node from a
 * bundle) that kills itself with SIGKILL after a step, holding the run's lock.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  ActiveWorkError,
  BindingRejectedError,
  RUN_META_FILE,
  ReconcileRefusedError,
  appendGateOutcome,
  createRealEnv,
  createRunLifecycle,
  reconcileParkedRun,
  repairRunClose,
  sweepRunLifetimes,
  withRunWrite,
  type CloseRunOpts,
  type CloseRunResult,
} from "../../src/domains/lifecycle";
import { emitTraceEvent, makeAnalysisTraceEvent } from "../../src/domains/telemetry";
import { RunClosedError } from "../../src/domains/state";
import { runSessionVerb } from "../../src/runtime/cli/session-verbs";
import { readScalarField, replaceTopLevelLine } from "../../scripts/lib/frontmatter";

const FIXTURE = path.join(__dirname, "support", "close-proc.ts");
const BUN = Bun.which("bun") ?? "bun";
let buildDir = "";
let nodeProc = "";
let root = "";
const savedCwd = process.cwd();

beforeAll(() => {
  buildDir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-close-seq-build-"));
  nodeProc = path.join(buildDir, "close-proc.cjs");
  const r = spawnSync(BUN, ["build", FIXTURE, "--target=node", "--format=cjs", "--outfile", nodeProc], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`bundling the node close fixture failed: ${r.stderr}`);
});
afterAll(() => fs.rmSync(buildDir, { recursive: true, force: true }));
beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-close-seq-")));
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

/** Start a run; the start writes the run meta file, so it is marked unless told otherwise. */
function startRun(marked = true): Run {
  const runId = `run-20261204-000000-close-${crypto.randomBytes(4).toString("hex")}`;
  const bindingRef = `rb-${crypto.randomBytes(16).toString("hex")}`;
  createRunLifecycle({ ...env(), reservedStart: { run_id: runId, binding_ref: bindingRef } }).startRun({
    command: "/guild:build", arguments: {}, cwd: root, root, target_kind: "existing_guild_project",
    workspace: { is_workspace: false, root }, project: "close", host_requested: "auto", model_tier_policy: "n/a",
    ignore_policy: "n/a", scan_policy: "n/a", initiative: null, run_class: "lightweight",
  });
  const runDir = path.join(root, ".guild", "runs", runId);
  expect(fs.existsSync(path.join(runDir, RUN_META_FILE))).toBe(true);
  if (!marked) fs.rmSync(path.join(runDir, RUN_META_FILE));
  return { runId, bindingRef, runDir };
}

function close(run: Run, opts: Partial<CloseRunOpts> & { status: CloseRunOpts["status"] }): CloseRunResult {
  process.chdir(root);
  try {
    return createRunLifecycle(env()).closeRun(run.runId, opts as CloseRunOpts);
  } finally {
    process.chdir(savedCwd);
  }
}

const runMemorySummaryPath = (r: string, runId: string): string => path.join(r, ".guild", "memory", "summaries", `${runId}.md`);
const read = (p: string): string | null => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);
const record = (run: Run) => JSON.parse(read(path.join(run.runDir, "provenance.json")) ?? "null");
const manifestStatus = (run: Run) => readScalarField(read(path.join(run.runDir, "run.yaml")) ?? "", "status");
const bindingState = (run: Run) => JSON.parse(read(path.join(run.runDir, "binding.json")) ?? "{}").state;
const logPath = (run: Run) => path.join(run.runDir, "logs", "v1.4-events.jsonl");

/** Complete, valid terminal trace lines with this id. */
function terminalLines(run: Run, eventId: string): number {
  return (read(logPath(run)) ?? "").split("\n").filter((l) => {
    try {
      const e = JSON.parse(l);
      return e.schema_version === "guild.trace_event.v1" && e.event_name === "run_closed" && e.event_id === eventId;
    } catch {
      return false;
    }
  }).length;
}

/** Every file under the root (lock files excluded), with its bytes. */
function snapshot(): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (dir: string): void => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (!/\/logs\/\.lock/.test(p)) out.set(path.relative(root, p), fs.readFileSync(p, "utf8"));
    }
  };
  walk(root);
  return out;
}

function changed(before: Map<string, string>, after: Map<string, string>): string[] {
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((k) => before.get(k) !== after.get(k)).sort();
}

/** The close record, start manifest and binding agree, and the line is there once. */
function expectAgreed(run: Run, status: string): void {
  const rec = record(run);
  expect(rec.status).toBe(status);
  expect(manifestStatus(run)).toBe(status);
  expect(bindingState(run)).toBe("closed");
  expect(terminalLines(run, rec.terminal_trace_event.event_id)).toBe(1);
  expect(fs.existsSync(runMemorySummaryPath(root, run.runId))).toBe(status === "closed");
}

describe("the close takes a status; refusals write nothing; a blocked close records only its gate", () => {
  for (const status of ["resumable", "closed", "failed"] as const) {
    test(`writes ${status} when asked`, () => {
      const run = startRun();
      const r = close(run, { status, binding_ref: run.bindingRef });
      expect(r.outcome).toBe("closed");
      expectAgreed(run, status);
    });
  }

  test("a close refused by its admission checks, before any gate is evaluated, writes nothing", () => {
    const run = startRun();
    let gatesEvaluated = 0;
    const reconcileGates = () => {
      gatesEvaluated += 1;
      return [];
    };
    const before = snapshot();
    expect(() => close(run, { status: "closed", binding_ref: "rb-wrong", reconcileGates })).toThrow(BindingRejectedError);
    expect(() => close(run, { status: "closed", reconcileGates })).toThrow(BindingRejectedError);
    fs.writeFileSync(path.join(run.runDir, "run-state.json"), JSON.stringify({ schema_version: "guild.run_state.v1", run_id: run.runId, lanes: { T1: { status: "in_progress" } } }));
    const withWorker = snapshot();
    expect(() => close(run, { status: "closed", binding_ref: run.bindingRef, reconcileGates })).toThrow(ActiveWorkError);
    expect(changed(withWorker, snapshot())).toEqual([]);
    fs.rmSync(path.join(run.runDir, "run-state.json"));
    expect(changed(before, snapshot())).toEqual([]);
    expect(gatesEvaluated).toBe(0);
  });

  test("a close blocked by an invalidated gate records that gate outcome and nothing else", () => {
    const run = startRun();
    const before = snapshot();
    const r = close(run, {
      status: "closed",
      binding_ref: run.bindingRef,
      reconcileGates: ({ root: r0, run_id }) => {
        appendGateOutcome({ readFile: read, writeFile: (p, c) => fs.writeFileSync(p, c) }, r0, run_id, "review", { posture: "required", outcome: "invalidated", codex_review: "n/a" }, { emitAnalysisEvent: null });
        return ["review"];
      },
    });
    expect(r).toEqual({ outcome: "blocked", gates: ["review"] });
    const manifest = path.relative(root, path.join(run.runDir, "run.yaml"));
    expect(changed(before, snapshot())).toEqual([manifest]);
    expect(read(path.join(run.runDir, "run.yaml"))).toContain("outcome: invalidated");
    expect(manifestStatus(run)).toBe("open");
    expect(bindingState(run)).toBe("open");
    // Repairing the evidence lets a later close finish.
    expect(close(run, { status: "closed", binding_ref: run.bindingRef, reconcileGates: () => [] }).outcome).toBe("closed");
    expectAgreed(run, "closed");
  });

  test("a marked run is closed once: a second close is a no-op, not a re-close", () => {
    const run = startRun();
    close(run, { status: "closed", binding_ref: run.bindingRef });
    const first = read(path.join(run.runDir, "provenance.json"));
    expect(close(run, { status: "failed" }).outcome).toBe("already_closed");
    expect(read(path.join(run.runDir, "provenance.json"))).toBe(first);
  });
});

function killedClose(rt: "bun" | "node", run: Run, status: string, killAt: string): void {
  const [cmd, file] = rt === "node" ? ["node", nodeProc] : [BUN, FIXTURE];
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  for (const k of Object.keys(childEnv)) if (k.startsWith("GUILD_")) delete childEnv[k];
  const r = spawnSync(cmd, [file, "close", root, run.runId, run.bindingRef, status, killAt], { encoding: "utf8", env: childEnv });
  expect(r.signal).toBe("SIGKILL");
  expect(r.stdout).toContain("dying ");
}

for (const rt of ["bun", "node"] as const) {
  describe(`an interrupted close is completed without a nonce (${rt})`, () => {
    for (const killAt of ["1", "2", "3", "4", "5", "partial"]) {
      for (const by of ["close", "sweep"] as const) {
        test(`killed after step ${killAt}; the next ${by} completes it`, () => {
          const run = startRun();
          killedClose(rt, run, "closed", killAt);
          const rec = record(run);
          expect(rec.status).toBe("closed");
          if (by === "close") {
            const r = close(run, { status: "closed" });
            expect(["repaired", "already_closed"]).toContain(r.outcome);
          } else {
            const before = record(run);
            const report = sweepRunLifetimes(root);
            expect(report.repaired.includes(run.runId)).toBe(killAt !== "5");
            expect(record(run)).toEqual(before);
          }
          expectAgreed(run, "closed");
          expect(record(run)).toEqual(rec);
          if (killAt === "partial") {
            // The fragment stays a separate invalid line; the full line follows it.
            const lines = (read(logPath(run)) ?? "").split("\n").filter((l) => l.length > 0);
            const fragment = lines.findIndex((l) => l.includes(rec.terminal_trace_event.event_id) && !l.endsWith("}"));
            expect(fragment).toBeGreaterThanOrEqual(0);
            expect(JSON.parse(lines[fragment + 1] as string).event_id).toBe(rec.terminal_trace_event.event_id);
          }
          // A second repair finds nothing to do.
          expect(repairRunClose(root, run.runId).outcome).toBe("complete");
          expect(terminalLines(run, rec.terminal_trace_event.event_id)).toBe(1);
        }, 60_000);
      }
    }

    test("after the close record and before the binding is closed, an ordinary event write is refused while the close's own steps succeed", () => {
      const run = startRun();
      killedClose(rt, run, "closed", "1");
      expect(bindingState(run)).toBe("open");
      const auth = { root, run_id: run.runId, binding_ref: run.bindingRef };
      expect(() => withRunWrite(auth, (dir) => fs.writeFileSync(path.join(dir, "late.md"), "x"))).toThrow(RunClosedError);
      const event = makeAnalysisTraceEvent({ ts: new Date().toISOString(), run_id: run.runId, lane_id: "", event_class: "run_closed", actor_type: "system", actor_id: "test", run_scope: "independent", status: "ok" } as never);
      const logBefore = read(logPath(run));
      expect(emitTraceEvent(event, run.runDir)).toBe(false);
      expect(read(logPath(run))).toBe(logBefore);
      expect(fs.existsSync(path.join(run.runDir, "late.md"))).toBe(false);
      expect(close(run, { status: "closed" }).outcome).toBe("repaired");
      expectAgreed(run, "closed");
    }, 60_000);

    test("reconcile killed between the disposition and the summary: the next sweep writes the summary", () => {
      const run = startRun();
      close(run, { status: "resumable", binding_ref: run.bindingRef });
      const childEnv: NodeJS.ProcessEnv = { ...process.env };
      for (const k of Object.keys(childEnv)) if (k.startsWith("GUILD_")) delete childEnv[k];
      const [cmd, file] = rt === "node" ? ["node", nodeProc] : [BUN, FIXTURE];
      const r = spawnSync(cmd, [file, "reconcile", root, run.runId], { encoding: "utf8", env: childEnv });
      expect(r.signal).toBe("SIGKILL");
      expect(fs.existsSync(path.join(run.runDir, "disposition.json"))).toBe(true);
      expect(fs.existsSync(runMemorySummaryPath(root, run.runId))).toBe(false);
      expect(sweepRunLifetimes(root).repaired).toEqual([run.runId]);
      const summary = read(runMemorySummaryPath(root, run.runId)) ?? "";
      expect(summary).toContain(`run_id: "${run.runId}"`);
      expect(summary).toContain("source: reconcile");
      expect(repairRunClose(root, run.runId).outcome).toBe("complete");
    }, 60_000);
  });
}

describe("reconcile", () => {
  test("creates one disposition file and, for closed, the memory summary; a second reconcile is refused", () => {
    const run = startRun();
    close(run, { status: "resumable", binding_ref: run.bindingRef });
    const recordBytes = read(path.join(run.runDir, "provenance.json"));
    const bindingBytes = read(path.join(run.runDir, "binding.json"));
    const d = reconcileParkedRun(root, run.runId, { status: "closed", reason: "shipped in another run", operator: "op" });
    expect(d).toMatchObject({ schema_version: "guild.run_disposition.v1", run_id: run.runId, status: "closed", reason: "shipped in another run", operator: "op" });
    const disposition = read(path.join(run.runDir, "disposition.json"));
    expect(JSON.parse(disposition ?? "{}")).toEqual(d);
    expect(read(runMemorySummaryPath(root, run.runId))).toContain("source: reconcile");
    expect(read(path.join(run.runDir, "provenance.json"))).toBe(recordBytes);
    expect(read(path.join(run.runDir, "binding.json"))).toBe(bindingBytes);
    let err: unknown = null;
    try {
      reconcileParkedRun(root, run.runId, { status: "failed", reason: "again", operator: "op" });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ReconcileRefusedError);
    expect((err as ReconcileRefusedError).reason).toBe("already_reconciled");
    expect(read(path.join(run.runDir, "disposition.json"))).toBe(disposition);
    expect(fs.readdirSync(path.dirname(run.runDir)).filter((n) => n.includes("disposition"))).toEqual([]);
  });

  test("failed writes the disposition and no summary", () => {
    const run = startRun();
    close(run, { status: "resumable", binding_ref: run.bindingRef });
    reconcileParkedRun(root, run.runId, { status: "failed", reason: "abandoned", operator: "op" });
    expect(fs.existsSync(path.join(run.runDir, "disposition.json"))).toBe(true);
    expect(fs.existsSync(runMemorySummaryPath(root, run.runId))).toBe(false);
  });

  test("an open or finished run is not parked and is refused with nothing written", () => {
    const open = startRun();
    expect(() => reconcileParkedRun(root, open.runId, { status: "closed", reason: "r" })).toThrow(ReconcileRefusedError);
    const finished = startRun();
    close(finished, { status: "closed", binding_ref: finished.bindingRef });
    expect(() => reconcileParkedRun(root, finished.runId, { status: "failed", reason: "r" })).toThrow(ReconcileRefusedError);
    expect(fs.existsSync(path.join(open.runDir, "disposition.json"))).toBe(false);
    expect(fs.existsSync(path.join(finished.runDir, "disposition.json"))).toBe(false);
  });

  test("guild run reconcile: one disposition, then refused", () => {
    const run = startRun();
    close(run, { status: "resumable", binding_ref: run.bindingRef });
    const first = runSessionVerb(["reconcile", run.runId, "--status", "closed", "--reason", "done elsewhere", "--operator", "op", "--cwd", root], {});
    expect(first.code).toBe(0);
    expect(JSON.parse(first.stdout)).toEqual({ run_id: run.runId, status: "closed", reconciled: true });
    const second = runSessionVerb(["reconcile", run.runId, "--status", "closed", "--reason", "again", "--cwd", root], {});
    expect(second.code).toBe(1);
    expect(second.stderr).toContain("already_reconciled");
  });
});

describe("unmarked runs are reported, never repaired", () => {
  test("a run started by an earlier version whose files disagree is reported and not modified", () => {
    const run = startRun(false);
    close(run, { status: "closed", binding_ref: run.bindingRef });
    // Earlier code could leave the start manifest open after writing the record.
    const manifest = path.join(run.runDir, "run.yaml");
    fs.writeFileSync(manifest, replaceTopLevelLine(read(manifest) ?? "", "status", "status: open").text);
    const before = snapshot();
    const r = repairRunClose(root, run.runId);
    expect(r.outcome).toBe("unmarked_inconsistent");
    expect(changed(before, snapshot())).toEqual([]);
  });
});
