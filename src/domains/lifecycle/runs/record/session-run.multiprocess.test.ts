/**
 * Session state across processes, under Node and Bun: several processes that
 * want the session's run at once produce one run; a starter killed after
 * writing starting, during the start, or before writing ready is recovered by
 * the next one; a suspended starter is not displaced and a waiter whose budget
 * ends writes nothing; a reader never sees a partly written file; a session
 * close and a sweep on the same session both complete.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { scanRunsRoot } from "./run-record-validate";
import { FAILED_START_DIR, readSessionRecord, sessionPaths } from "./session-run";

type Runtime = "node" | "bun";

const FIXTURE = path.join(__dirname, "__fixtures__", "session-worker.ts");
const PLUGIN_ROOT = path.resolve(__dirname, "..", "..", "..", "..", "..");
const BUN = (process.versions as Record<string, string | undefined>)["bun"] ? Bun.which("bun") ?? "bun" : "bun";
let buildDir = "";
let nodeWorker = "";
let root = "";
let stateHome = "";
const savedState = process.env["GUILD_STATE_HOME"];

beforeAll(() => {
  buildDir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-session-build-"));
  nodeWorker = path.join(buildDir, "session-worker.cjs");
  const r = spawnSync(BUN, ["build", FIXTURE, "--target=node", "--format=cjs", "--outfile", nodeWorker], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`bundling the node worker failed: ${r.stderr}`);
});
afterAll(() => {
  fs.rmSync(buildDir, { recursive: true, force: true });
});
beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-session-mp-")));
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  stateHome = fs.mkdtempSync(path.join(os.tmpdir(), "guild-session-mp-state-"));
  process.env["GUILD_STATE_HOME"] = stateHome;
});
afterEach(() => {
  if (savedState === undefined) delete process.env["GUILD_STATE_HOME"];
  else process.env["GUILD_STATE_HOME"] = savedState;
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(stateHome, { recursive: true, force: true });
});

function launch(rt: Runtime, args: string[]): ChildProcess {
  const [cmd, file] = rt === "node" ? ["node", nodeWorker] : [BUN, FIXTURE];
  const env: NodeJS.ProcessEnv = { ...process.env, GUILD_STATE_HOME: stateHome };
  for (const k of ["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID", "GUILD_RUN_ID", "GUILD_RUN_BINDING_REF"]) delete env[k];
  return spawn(cmd, [file, ...args], { stdio: ["ignore", "pipe", "pipe"], env });
}

interface Done {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
}

function collect(child: ChildProcess, timeoutMs = 60_000): Promise<Done> {
  let stdout = "";
  let stderr = "";
  child.stdout!.on("data", (d) => (stdout += String(d)));
  child.stderr!.on("data", (d) => (stderr += String(d)));
  return new Promise((resolve) => {
    const t = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("close", (code, signal) => {
      clearTimeout(t);
      resolve({ code, signal, stdout, stderr });
    });
  });
}

function waitForPrefix(child: ChildProcess, prefix: string, timeoutMs = 30_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let buf = "";
    const t = setTimeout(() => reject(new Error(`timed out waiting for "${prefix}"`)), timeoutMs);
    child.stdout!.on("data", (d) => {
      buf += String(d);
      const line = buf.split("\n").find((l) => l.startsWith(prefix));
      if (line !== undefined) {
        clearTimeout(t);
        resolve(line);
      }
    });
  });
}

const lastJson = (d: Done): Record<string, unknown> => {
  const lines = d.stdout.trim().split("\n").filter((l) => l.startsWith("{"));
  if (lines.length === 0) throw new Error(`no result: ${d.stdout} ${d.stderr}`);
  return JSON.parse(lines[lines.length - 1] as string) as Record<string, unknown>;
};

const loc = (key: string) => ({ root, host_id: "claude", session_key: key });
const runDirs = (): string[] => {
  try {
    return fs.readdirSync(path.join(root, ".guild", "runs")).filter((n) => n.startsWith("run-"));
  } catch {
    return [];
  }
};
const failedStarts = (): string[] => {
  try {
    return fs.readdirSync(path.join(root, ".guild", "runs", FAILED_START_DIR));
  } catch {
    return [];
  }
};

const MIXES: Record<string, Runtime[]> = {
  node: ["node", "node", "node", "node", "node", "node"],
  bun: ["bun", "bun", "bun", "bun", "bun", "bun"],
  mixed: ["node", "bun", "node", "bun", "node", "bun"],
};

describe.each(Object.keys(MIXES))("under %s", (mix) => {
  test("several processes wanting the session's run at once produce one run", async () => {
    const runtimes = MIXES[mix] as Runtime[];
    const results = await Promise.all(runtimes.map((rt) => collect(launch(rt, ["ensure", root, "s1"]))));
    const parsed = results.map(lastJson);
    for (const p of parsed) expect(p["status"]).toBe("ready");
    const ids = new Set(parsed.map((p) => p["run_id"]));
    expect(ids.size).toBe(1);
    expect(parsed.filter((p) => p["created"] === true)).toHaveLength(1);
    expect(parsed.filter((p) => typeof p["token"] === "string")).toHaveLength(1);
    expect(runDirs()).toEqual([...ids] as string[]);
    expect(readSessionRecord(loc("s1"))?.state).toBe("ready");
  }, 120_000);

  const rt = (mix === "mixed" ? "node" : mix) as Runtime;
  const next = (mix === "mixed" ? "bun" : mix) as Runtime;
  for (const [mode, marker] of [
    ["kill-after-starting", "killed-after-starting"],
    ["kill-during-start", "killing-during-start"],
    ["kill-before-ready", "killed-before-ready"],
  ] as const) {
    test(`a starter killed (${mode}) is recovered by the next prompt`, async () => {
      const killed = await collect(launch(rt, [mode, root, "s2"]));
      expect(killed.signal).toBe("SIGKILL");
      expect(killed.stdout).toContain(marker);
      const dead = readSessionRecord(loc("s2"));
      expect(dead?.state).toBe("starting");
      const partial = dead!.run_id as string;
      if (mode !== "kill-after-starting") expect(runDirs()).toContain(partial);

      const again = lastJson(await collect(launch(next, ["ensure", root, "s2"])));
      expect(again["status"]).toBe("ready");
      expect(again["run_id"]).not.toBe(partial);
      expect(runDirs()).toEqual([again["run_id"] as string]);
      if (mode === "kill-after-starting") expect(again["recovered"]).toEqual([]);
      else {
        expect(failedStarts()).toEqual([partial]);
        expect((again["recovered"] as string[])[0]).toBe(path.join(root, ".guild", "runs", FAILED_START_DIR, partial));
      }
      expect(readSessionRecord(loc("s2"))).toMatchObject({ state: "ready", run_id: again["run_id"] });
    }, 120_000);
  }

  test("a starter suspended holding the lock is not displaced; a hook whose budget ends writes nothing", async () => {
    const holder = launch(rt, ["suspend-while-starting", root, "s3", "4000"]);
    const holderDone = collect(holder);
    const startingLine = await waitForPrefix(holder, "starting ");
    const reserved = startingLine.slice("starting ".length);
    const fileBefore = fs.readFileSync(sessionPaths(loc("s3")).file, "utf8");

    const waiter = lastJson(await collect(launch(next, ["ensure", root, "s3", "300"])));
    expect(waiter).toEqual({ status: "busy" });
    expect(fs.readFileSync(sessionPaths(loc("s3")).file, "utf8")).toBe(fileBefore);
    expect(failedStarts()).toEqual([]);

    const finished = lastJson(await holderDone);
    expect(finished).toMatchObject({ status: "ready", run_id: reserved, created: true });
    expect(runDirs()).toEqual([reserved]);

    const after = lastJson(await collect(launch(next, ["ensure", root, "s3"])));
    expect(after).toMatchObject({ status: "ready", run_id: reserved, created: false });
  }, 120_000);
});

describe("readers and the sweep", () => {
  test("a reader never sees a partly written session file", async () => {
    expect(lastJson(await collect(launch("bun", ["ensure", root, "s4"])))["status"]).toBe("ready");
    const reader = collect(launch("node", ["read-loop", root, "s4", "4000"]));
    const writers = await Promise.all([collect(launch("bun", ["rotate", root, "s4", "150"])), collect(launch("node", ["rotate", root, "s4", "150"]))]);
    for (const w of writers) expect(w.stdout).toContain("rotated");
    const r = lastJson(await reader);
    expect(r["reads"] as number).toBeGreaterThan(100);
    expect(r["partial"]).toBe(0);
    expect(r["record"]).toBe(true);
  }, 120_000);

  test("a session close and a sweep on the same session and run both complete", async () => {
    const started = lastJson(await collect(launch("bun", ["ensure", root, "s5"])));
    const runId = started["run_id"] as string;
    const [closeRes, sweepRes] = await Promise.all([
      collect(launch("node", ["close-session", root, "s5", runId]), 30_000),
      collect(launch("bun", ["sweep", root, "s5", "20000"]), 30_000),
    ]);
    expect(closeRes.code).toBe(0);
    expect(sweepRes.code).toBe(0);
    expect(lastJson(closeRes)["closed"]).toBe(true);
    // Whichever ran second saw the other's result; neither waited forever.
    const sweep = lastJson(sweepRes) as { removed: string[]; kept: string[] };
    expect(sweep.removed.length + sweep.kept.length).toBe(1);
  }, 60_000);

  test("the sweep cannot remove the file of a session that is starting", async () => {
    const holder = launch("node", ["suspend-while-starting", root, "s6", "3000"]);
    const holderDone = collect(holder);
    await waitForPrefix(holder, "starting ");
    const sweep = lastJson(await collect(launch("bun", ["sweep", root, "s6", "0"]))) as { removed: string[]; kept: string[] };
    expect(sweep.removed).toEqual([]);
    expect(lastJson(await holderDone)["status"]).toBe("ready");
    expect(readSessionRecord(loc("s6"))?.state).toBe("ready");
  }, 60_000);
});

describe("the failed-start folder", () => {
  test("after a killed start is recovered, the run-record validator reports nothing for the folder and status reports one failed start", async () => {
    const killed = await collect(launch("node", ["kill-during-start", root, "s7"]));
    expect(killed.signal).toBe("SIGKILL");
    const recovered = lastJson(await collect(launch("bun", ["ensure", root, "s7"])));
    expect(recovered["status"]).toBe("ready");
    expect(failedStarts()).toHaveLength(1);

    const scan = scanRunsRoot(root);
    expect(scan.findings.filter((f) => f.path.includes(FAILED_START_DIR))).toEqual([]);

    const status = spawnSync(BUN, [path.join(PLUGIN_ROOT, "hooks", "run-trace.ts"), "status", "--cwd", root], { cwd: root, encoding: "utf8", env: { ...process.env, GUILD_STATE_HOME: stateHome } });
    expect(status.status).toBe(0);
    expect(status.stdout).toContain(`failed session starts: 1 (runs/${FAILED_START_DIR}/)`);
  }, 120_000);
});
