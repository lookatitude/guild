/**
 * Run view and lifetime: the run index, the effective state, the sweep's
 * parking and archiving, and memory lifetimes, over real runs started by the
 * shared start and parked by the shared close.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { DEFAULT_LIFETIME_POLICY, lifetimePolicyFrom, readLifetimePolicy } from "../../src/domains/config";
import {
  RUN_META_FILE,
  claimManagedAttempt,
  createRealEnv,
  createRunLifecycle,
  listLiveMemoryFiles,
  loadRunBinding,
  managedLaunchHash,
  readRunIndex,
  readRunMeta,
  readRunSummary,
  runIndexDir,
  runManagedWorker,
  runViewById,
  sweepMemoryLifetimes,
  sweepRunLifetimes,
  syncRunIndex,
  validateRunRecordDir,
  writeMemorySummaryOnce,
  type ManagedLaunchSpec,
} from "../../src/domains/lifecycle";
import { StackScope } from "../../src/domains/lifecycle";
import { inShareSet } from "../../src/domains/security";
import { analyzeRun, resolveComparisonTarget } from "../../src/domains/telemetry";
import { execFileSync } from "node:child_process";
import { closeGuildRun } from "../../src/runtime/hooks/run-close";
import { startRunOnly } from "../../src/runtime/hooks/run-trace";
import { runSessionVerb } from "../../src/runtime/cli/session-verbs";

const DAY = 86_400_000;
const resolveHost = (requested: string) => ({ requested, resolved: (requested === "auto" ? "claude" : requested) as never });

let root = "";
let home = "";
const saved: Record<string, string | undefined> = {};
const ENV_KEYS = ["GUILD_STATE_HOME", "GUILD_CACHE_HOME", "GUILD_RUN_ID", "GUILD_RUN_BINDING_REF"] as const;

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-lifetime-")));
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nkind: project\n");
  home = fs.mkdtempSync(path.join(os.tmpdir(), "guild-lifetime-home-"));
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  process.env["GUILD_STATE_HOME"] = path.join(home, "state");
  process.env["GUILD_CACHE_HOME"] = path.join(home, "cache");
  delete process.env["GUILD_RUN_ID"];
  delete process.env["GUILD_RUN_BINDING_REF"];
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
});

const runsDir = (): string => path.join(root, ".guild", "runs");
const runDir = (id: string): string => path.join(runsDir(), id);
const archived = (id: string): string => path.join(runsDir(), "_archive", id);

function start(opts: { continues?: string } = {}): string {
  const id = startRunOnly(root, resolveHost, { command: "/guild:build", ...opts });
  if (id === null) throw new Error("start failed");
  return id;
}

function close(id: string, status: "closed" | "failed" | "resumable"): void {
  const ref = loadRunBinding({ root, run_id: id })!.binding_ref;
  createRunLifecycle(createRealEnv(root, resolveHost)).closeRun(id, { status, binding_ref: ref });
}

/** Push every file of a run into the past, so it reads as idle at the real now. */
function backdate(dir: string, ms: number): void {
  const t = new Date(Date.now() - ms);
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else fs.utimesSync(p, t, t);
    }
  };
  walk(dir);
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

const status = (id: string, dir = runDir(id)): string | null => {
  try {
    return (JSON.parse(fs.readFileSync(path.join(dir, "provenance.json"), "utf8")) as { status: string }).status;
  } catch {
    return null;
  }
};

describe("lifetime policy", () => {
  test("reads defaults when the lifetime block is absent, and the given keys when present", () => {
    expect(readLifetimePolicy(root)).toEqual(DEFAULT_LIFETIME_POLICY);
    fs.writeFileSync(path.join(root, ".guild", "settings.json"), JSON.stringify({ lifetime: { idle_minutes: 5, abandon_days: "x" } }));
    expect(readLifetimePolicy(root)).toEqual({ ...DEFAULT_LIFETIME_POLICY, idle_minutes: 5 });
  });
});

describe("run meta file", () => {
  test("the start writes it beside the start manifest, naming the run it continues", () => {
    const a = start();
    expect(readRunMeta(runDir(a))).toMatchObject({ protocol: 1, run_id: a, continues: null });
    const b = start({ continues: a });
    expect(readRunMeta(runDir(b))?.continues).toBe(a);
    expect(fs.existsSync(path.join(runDir(b), RUN_META_FILE))).toBe(true);
  });
});

describe("run meta in the shared run files", () => {
  test("is in the share set, and record validation rejects one that does not name its run", () => {
    expect(inShareSet(RUN_META_FILE, false)).toBe(true);
    const id = start();
    close(id, "closed");
    expect(validateRunRecordDir(runDir(id)).findings.filter((f) => f.code === "invalid_run_meta")).toEqual([]);
    const p = path.join(runDir(id), RUN_META_FILE);
    const t = fs.statSync(p).mtime;
    fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(id, "run-20260101-000000-other"));
    fs.utimesSync(p, t, t);
    expect(validateRunRecordDir(runDir(id)).findings.map((f) => f.code)).toContain("invalid_run_meta");
  });
});

describe("run index", () => {
  test("with the index directory deleted, the first sweep rebuilds every summary; a run with no summary is listed after the next sweep", () => {
    const a = start();
    const b = start();
    sweepRunLifetimes(root);
    expect(readRunIndex(root).map((s) => s.run_id).sort()).toEqual([a, b].sort());
    fs.rmSync(runIndexDir(root), { recursive: true, force: true });
    expect(readRunIndex(root)).toEqual([]);
    sweepRunLifetimes(root);
    expect(readRunIndex(root).map((s) => s.run_id).sort()).toEqual([a, b].sort());
    // A run whose process died before its summary was written.
    const c = start();
    expect(readRunSummary(root, c)).toBeNull();
    sweepRunLifetimes(root);
    expect(readRunSummary(root, c)?.effective_state).toBe("active");
  });

  test("index recovery covers archived runs: with the index deleted, a finished run under the archive folder is listed again", () => {
    const a = start();
    close(a, "closed");
    sweepRunLifetimes(root, { now: () => new Date(Date.now() + 31 * DAY) });
    expect(fs.existsSync(archived(a))).toBe(true);
    fs.rmSync(runIndexDir(root), { recursive: true, force: true });
    sweepRunLifetimes(root, { now: () => new Date(Date.now() + 31 * DAY) });
    expect(readRunSummary(root, a)).toMatchObject({ location: "archived", effective_state: "archived", outcome: "closed" });
  });
});

describe("parking", () => {
  test("a run with a recent event is not parked, including when its summary is out of date", () => {
    const a = start();
    backdate(runDir(a), 3 * 3_600_000);
    syncRunIndex(root, DEFAULT_LIFETIME_POLICY, Date.now());
    expect(readRunSummary(root, a)?.effective_state).toBe("stale");
    // A new event; the stored summary still says stale.
    fs.mkdirSync(path.join(runDir(a), "logs"), { recursive: true });
    fs.appendFileSync(path.join(runDir(a), "logs", "v1.4-events.jsonl"), '{"event":"x"}\n');
    const report = sweepRunLifetimes(root);
    expect(report.parked).toEqual([]);
    expect(status(a)).toBeNull();
  });

  test("a run that receives an event between the first measurement and the lock is not parked", () => {
    const a = start();
    backdate(runDir(a), 3 * 3_600_000);
    const report = sweepRunLifetimes(root, {
      beforeLock: (id) => fs.appendFileSync(path.join(runDir(id), "logs", "v1.4-events.jsonl"), '{"event":"late"}\n'),
    });
    expect(report.parked).toEqual([]);
    expect(report.not_parked).toEqual([{ run_id: a, reason: "active again before the lock was taken" }]);
    expect(status(a)).toBeNull();
  });

  test("an idle run is parked as resumable; one with active workers or a pending substantive operation is not, with the reason", () => {
    const idle = start();
    const busy = start();
    const pending = start();
    fs.writeFileSync(path.join(runDir(busy), "run-state.json"), JSON.stringify({ schema_version: "guild.run_state.v1", lanes: { backend: { status: "in_progress" } } }));
    fs.mkdirSync(path.join(runDir(pending), "capability"), { recursive: true });
    fs.writeFileSync(path.join(runDir(pending), "capability", "pending-substantive-operation.json"), JSON.stringify({ schema_version: "guild.pending_substantive_operation.v1", state: "pending", run_id: pending, task_id: "T1" }));
    for (const id of [idle, busy, pending]) backdate(runDir(id), 3 * 3_600_000);
    const report = sweepRunLifetimes(root);
    expect(report.parked).toEqual([idle]);
    expect(status(idle)).toBe("resumable");
    expect(report.continuable).toEqual([idle]);
    const reasons = Object.fromEntries(report.not_parked.map((n) => [n.run_id, n.reason]));
    expect(reasons[busy]).toBe('run-state lane "backend" is in_progress');
    expect(reasons[pending]).toBe("substantive operation for T1 is pending");
    expect(status(busy)).toBeNull();
    expect(status(pending)).toBeNull();
  });

  test("a logical run is never parked by the sweep", () => {
    const id = "run-20261204-000000-logical";
    fs.mkdirSync(runDir(id), { recursive: true });
    fs.writeFileSync(path.join(runDir(id), "run.yaml"), `schema_version: guild.run.v1\nrun_id: ${id}\nstatus: open\n`);
    fs.writeFileSync(path.join(runDir(id), RUN_META_FILE), JSON.stringify({ schema_version: "guild.run_meta.v1", protocol: 1, run_id: id, continues: null, created_at: "2026-12-04T00:00:00.000Z" }));
    fs.writeFileSync(path.join(runDir(id), "run-kind.json"), JSON.stringify({ schema_version: "guild.run_kind.v1", kind: "v2" }));
    backdate(runDir(id), 3 * 3_600_000);
    const before = snapshot(runDir(id));
    const report = sweepRunLifetimes(root);
    expect(report.parked).toEqual([]);
    expect(report.not_parked).toEqual([{ run_id: id, reason: "logical run: its lifetime is its segments'" }]);
    expect(snapshot(runDir(id))).toEqual(before);
  });

  test("a run started by an earlier version whose files disagree is reported and not modified", () => {
    const id = "run-20250101-000000-legacy";
    fs.mkdirSync(path.join(runDir(id), "logs"), { recursive: true });
    fs.writeFileSync(path.join(runDir(id), "run.yaml"), `schema_version: guild.run.v1\nrun_id: ${id}\nstatus: closed\n`);
    fs.writeFileSync(path.join(runDir(id), "binding.json"), JSON.stringify({ schema_version: "guild.run_binding.v1", run_id: id, binding_ref: "rb-x", state: "closed" }));
    fs.writeFileSync(path.join(runDir(id), "logs", "v1.4-events.jsonl"), '{"event":"old"}\n');
    backdate(runDir(id), 400 * DAY);
    const before = snapshot(runDir(id));
    const report = sweepRunLifetimes(root, { now: () => new Date(Date.now() + 400 * DAY) });
    const entry = report.inconsistent.find((r) => r.run_id === id);
    expect(entry?.marked).toBe(false);
    expect(entry?.problems).toEqual(["binding is closed but there is no close record", "start manifest says closed but there is no close record"]);
    expect(report.not_parked).toContainEqual({ run_id: id, reason: "unmarked run (started by an earlier version): reported, not modified" });
    expect(report.archived).not.toContain(id);
    expect(snapshot(runDir(id))).toEqual(before);
  });
});

describe("parked runs", () => {
  test("a run parked longer than the abandon threshold, with no continuation and no disposition, is shown as abandoned and failed, with no write to the run", () => {
    const a = start();
    close(a, "resumable");
    expect(runViewById(root, a, DEFAULT_LIFETIME_POLICY, Date.now())).toMatchObject({ effective_state: "parked", outcome: "resumable" });
    const later = Date.now() + 15 * DAY;
    expect(runViewById(root, a, DEFAULT_LIFETIME_POLICY, later)).toMatchObject({ effective_state: "abandoned", outcome: "failed" });
    const before = snapshot(runDir(a));
    const report = sweepRunLifetimes(root, { now: () => new Date(later) });
    expect(snapshot(runDir(a))).toEqual(before);
    expect(report.archived).toEqual([]);
    expect(readRunSummary(root, a)).toMatchObject({ effective_state: "abandoned", outcome: "failed" });
  });

  test("a parked run is not archived while a run that continues it is unfinished; a finished run is archived after its age", () => {
    const parent = start();
    close(parent, "resumable");
    const child = start({ continues: parent });
    const later = () => new Date(Date.now() + 31 * DAY);
    let report = sweepRunLifetimes(root, { now: later });
    expect(readRunSummary(root, parent)?.effective_state).toBe("continued");
    expect(report.archived).not.toContain(parent);
    expect(fs.existsSync(runDir(parent))).toBe(true);
    // The continuation was idle at that time, so the sweep parked it; it is still unfinished.
    expect(status(child)).toBe("resumable");
    expect(fs.existsSync(runDir(child))).toBe(true);

    const finished = start();
    close(finished, "closed");
    report = sweepRunLifetimes(root, { now: () => new Date(Date.now() + 29 * DAY) });
    expect(report.archived).toEqual([]);
    report = sweepRunLifetimes(root, { now: later });
    expect(report.archived).toEqual([finished]);
    expect(fs.existsSync(archived(finished))).toBe(true);
    expect(fs.existsSync(runDir(parent))).toBe(true);
  });
});

describe("memory lifetimes", () => {
  const summaries = (): string => path.join(root, ".guild", "memory", "summaries");
  const age = (file: string, days: number): void => {
    const t = new Date(Date.now() - days * DAY);
    fs.utimesSync(file, t, t);
  };

  test("a summary one day under its lifetime is indexed, one day over is archived and absent from queries, a cited one stays, nothing is deleted by default", () => {
    fs.mkdirSync(summaries(), { recursive: true });
    for (const [name, days] of [["run-a.md", 89], ["run-b.md", 91], ["run-c.md", 91]] as const) {
      fs.writeFileSync(path.join(summaries(), name), `# ${name}\n`);
      age(path.join(summaries(), name), days);
    }
    fs.mkdirSync(path.join(root, ".guild", "wiki", "decisions"), { recursive: true });
    fs.writeFileSync(path.join(root, ".guild", "wiki", "decisions", "auth.md"), "---\nstatus: accepted\n---\nSee memory/summaries/run-c.md.\n");
    const result = sweepMemoryLifetimes(root, DEFAULT_LIFETIME_POLICY, Date.now());
    expect(result).toEqual({ archived: ["summaries/run-b.md"], kept_cited: ["summaries/run-c.md"], deleted: [] });
    expect(listLiveMemoryFiles(root).map((f) => f.name)).toEqual(["run-a.md", "run-c.md"]);
    expect(fs.existsSync(path.join(root, ".guild", "memory", "_archive", "summaries", "run-b.md"))).toBe(true);
  });

  test("after a summary ages into the archive, repeated sweeps and a repair write no new summary; the same after a configured deletion", () => {
    expect(writeMemorySummaryOnce(root, "run-x", "# x\n")).toMatchObject({ written: true });
    expect(writeMemorySummaryOnce(root, "run-x", "# again\n")).toEqual({ written: false, reason: "exists" });
    age(path.join(summaries(), "run-x.md"), 91);
    sweepMemoryLifetimes(root, DEFAULT_LIFETIME_POLICY, Date.now());
    for (let i = 0; i < 2; i++) {
      sweepRunLifetimes(root);
      expect(writeMemorySummaryOnce(root, "run-x", "# repair\n")).toEqual({ written: false, reason: "archived" });
    }
    expect(fs.existsSync(path.join(summaries(), "run-x.md"))).toBe(false);
    const deleting = lifetimePolicyFrom({ memory_delete_days: 30 });
    expect(sweepMemoryLifetimes(root, deleting, Date.now()).deleted).toEqual(["summaries/run-x.md"]);
    sweepRunLifetimes(root, { policy: deleting });
    expect(writeMemorySummaryOnce(root, "run-x", "# repair\n")).toEqual({ written: false, reason: "deleted" });
    expect(fs.existsSync(path.join(summaries(), "run-x.md"))).toBe(false);
  });
});

describe("guild run ensure", () => {
  const ensure = (args: string[] = []) => {
    const r = runSessionVerb(["ensure", "--cwd", root, ...args], { ...process.env });
    expect(r.stderr).toBe("");
    expect(r.code).toBe(0);
    return JSON.parse(r.stdout) as { run_id: string; token?: string; parked: string[]; continuable: string[] };
  };

  test("#73: with no token and no hooks, ensure parks an earlier idle run and offers it for continuation", () => {
    const earlier = start();
    backdate(runDir(earlier), 3 * 60 * 60_000);
    const out = ensure();
    expect(typeof out.token).toBe("string");
    expect(out.run_id).not.toBe(earlier);
    expect(out.parked).toEqual([earlier]);
    expect(status(earlier)).toBe("resumable");
    expect(out.continuable).toContain(earlier);
    expect(out.continuable).not.toContain(out.run_id);
    expect(status(out.run_id)).toBeNull();
  });

  test("#74: a valid token after an idle period returns its own run, still open; the next command succeeds; another idle run is parked", () => {
    const first = ensure();
    const token = first.token as string;
    const other = start();
    backdate(runDir(first.run_id), 3 * 60 * 60_000);
    backdate(runDir(other), 3 * 60 * 60_000);
    const again = ensure(["--session", token]);
    expect(again.run_id).toBe(first.run_id);
    expect(again.token).toBeUndefined();
    expect(again.parked).toEqual([other]);
    expect(status(first.run_id)).toBeNull();
    expect(loadRunBinding({ root, run_id: first.run_id })?.state).toBe("open");
    const next = ensure(["--session", token]);
    expect(next.run_id).toBe(first.run_id);
    expect(next.parked).toEqual([]);
    expect(status(first.run_id)).toBeNull();
  });
});

describe("run analysis across the archive", () => {
  test("#40: run analysis returns the same result for a run before and after it is archived", () => {
    const id = start();
    close(id, "closed");
    const strip = (a: unknown) => JSON.parse(JSON.stringify(a), (k, v) => (k === "created_at" || k === "analyzed_at" ? undefined : v));
    const before = strip(analyzeRun(root, id));
    const listedBefore = resolveComparisonTarget(root, { kind: "runs", ids: [id] }).map((a) => a.run_id);
    const report = sweepRunLifetimes(root, { now: () => new Date(Date.now() + 31 * DAY) });
    expect(report.archived).toEqual([id]);
    expect(fs.existsSync(archived(id))).toBe(true);
    expect(strip(analyzeRun(root, id))).toEqual(before);
    expect(resolveComparisonTarget(root, { kind: "runs", ids: [id] }).map((a) => a.run_id)).toEqual(listedBefore);
  });
});

describe("guild run sweep (/guild:maintain gc)", () => {
  test("parks an idle run, reports it, and never parks the token's own run", () => {
    const first = JSON.parse(runSessionVerb(["ensure", "--cwd", root], { ...process.env }).stdout) as { run_id: string; token: string };
    const idle = start();
    backdate(runDir(idle), 3 * 60 * 60_000);
    backdate(runDir(first.run_id), 3 * 60 * 60_000);
    const r = runSessionVerb(["sweep", "--cwd", root, "--session", first.token], { ...process.env });
    expect(r.code).toBe(0);
    const report = JSON.parse(r.stdout) as { parked: string[]; not_parked: { run_id: string; reason: string }[]; continuable: string[] };
    expect(report.parked).toEqual([idle]);
    expect(report.not_parked).toEqual([{ run_id: first.run_id, reason: "excluded by the caller" }]);
    expect(report.continuable).toEqual([idle]);
    expect(status(first.run_id)).toBeNull();
  });
});

describe("managed launches", () => {
  test("#25: a managed launch's intermediate turn ends do not close its run; its host exit does", async () => {
    execFileSync("git", ["init", "--quiet", root]);
    const id = start();
    const runtime = path.join(home, "runtime");
    const spec: ManagedLaunchSpec = {
      binary: "/bin/true",
      binary_sha256: `sha256:${"1".repeat(64)}`,
      args: [],
      cwd: root,
      env: {},
      max_duration_ms: 60_000,
      classification: "local_process_test",
      host_id: "local-test",
      model: "none",
      max_usd: 0,
      strict_usd_qualified: false,
    };
    const identity = claimManagedAttempt(runtime, {
      source_id: new StackScope(root).discover().root.source_id,
      operation_id: "op-lifetime",
      run_id: id,
      attempt_id: "attempt-1",
      launch_hash: managedLaunchHash(spec),
      max_duration_ms: spec.max_duration_ms,
    }).identity;
    let hostExit: (v: { exit_code: number | null; signal: string | null }) => void = () => {};
    let running: () => void = () => {};
    const started = new Promise<void>((r) => (running = r));
    const worker = runManagedWorker({
      runtimeDir: runtime,
      sourceRoot: root,
      identity,
      launch: spec,
      control: { open: async () => async () => {} },
      process: {
        async start() {
          setTimeout(running, 0);
          return {
            identity: { pid: 4242, start: "fixture" },
            exited: new Promise((r) => (hostExit = r)),
            verifyOwnership: () => true,
            signalGroup: () => true,
            groupGone: () => true,
          };
        },
      },
    });
    await started;
    // Two intermediate turn ends: the Stop close path leaves the run open.
    expect(closeGuildRun(root, id, { tag: "test" })).toBe("managed");
    expect(closeGuildRun(root, id, { tag: "test" })).toBe("managed");
    expect(status(id)).toBeNull();
    // Nor does the sweep park it while the host runs, however idle it looks.
    backdate(runDir(id), 3 * 60 * 60_000);
    const report = sweepRunLifetimes(root);
    expect(report.parked).toEqual([]);
    expect(report.not_parked.find((n) => n.run_id === id)?.reason).toContain("managed launch attempt attempt-1 is running");
    expect(status(id)).toBeNull();
    // The host exits: the managed worker closes the run.
    hostExit({ exit_code: 0, signal: null });
    expect((await worker).state).toBe("exited");
    expect(status(id)).toBe("closed");
    expect(loadRunBinding({ root, run_id: id })?.state).toBe("closed");
  });
});
