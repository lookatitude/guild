/**
 * The per-run lock across processes, under Node, under Bun and mixed:
 * ten workers, three of which exit while holding the lock, lose no update,
 * leave no worker waiting and leave no lock file behind; a suspended holder is
 * never displaced and its release does not remove another holder's file; two
 * waiters on a dead holder, one suspended between seeing it dead and breaking
 * it, end with one owner and no lost update.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  LOCK_HOLDER_SCHEMA,
  StableLockTimeoutError,
  acquireExclusion,
  breakFilePath,
  exclusionSentinelPath,
  readLockHolder,
  releaseExclusion,
  stableLockPath,
} from "./stable-lock";

type Runtime = "node" | "bun";

const FIXTURE = path.join(__dirname, "__fixtures__", "lock-worker.ts");
const BUN = (process.versions as Record<string, string | undefined>)["bun"] ? Bun.which("bun") ?? "bun" : "bun";
let buildDir = "";
let nodeWorker = "";

beforeAll(() => {
  buildDir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-lock-build-"));
  nodeWorker = path.join(buildDir, "lock-worker.cjs");
  const r = spawnSync(BUN, ["build", FIXTURE, "--target=node", "--format=cjs", "--outfile", nodeWorker], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`bundling the node worker failed: ${r.stderr}`);
});
afterAll(() => {
  fs.rmSync(buildDir, { recursive: true, force: true });
});

function launch(rt: Runtime, args: string[]): ChildProcess {
  const [cmd, file] = rt === "node" ? ["node", nodeWorker] : [BUN, FIXTURE];
  return spawn(cmd, [file, ...args], { stdio: ["ignore", "pipe", "pipe"] });
}

interface Done {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
}

function collect(child: ChildProcess, timeoutMs = 90_000): Promise<Done> {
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

function waitForLine(child: ChildProcess, line: string, timeoutMs = 20_000): Promise<void> {
  return new Promise((resolve, reject) => {
    let buf = "";
    const t = setTimeout(() => reject(new Error(`timed out waiting for "${line}"`)), timeoutMs);
    child.stdout!.on("data", (d) => {
      buf += String(d);
      if (buf.split("\n").includes(line)) {
        clearTimeout(t);
        resolve();
      }
    });
  });
}

function tmpRun(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-lock-mp-"));
  fs.mkdirSync(path.join(dir, "logs"), { recursive: true });
  return dir;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * A worker prints its line and then SIGSTOPs itself. A SIGCONT sent between the
 * two is lost and the worker stops for good, so wait for the stopped state.
 */
async function waitStopped(child: ChildProcess, timeoutMs = 20_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const stat = spawnSync("ps", ["-o", "stat=", "-p", String(child.pid)], { encoding: "utf8" }).stdout.trim();
    if (stat.startsWith("T")) return;
    if (Date.now() > end) throw new Error(`worker ${child.pid} never stopped (stat ${JSON.stringify(stat)})`);
    await sleep(10);
  }
}

async function tenWorkers(runtimes: Runtime[]): Promise<void> {
  const run = tmpRun();
  const iterations = 15;
  const children = runtimes.map((rt, i) => launch(rt, ["counter", run, String(iterations), i < 3 ? String(4 + i) : "-1"]));
  const finished = Promise.all(children.map((c) => collect(c)));
  await Promise.all(children.map((c) => waitForLine(c, "ready")));
  fs.writeFileSync(path.join(run, "go"), "");
  const results = await finished;
  for (const r of results) {
    expect(r.signal).toBeNull(); // nobody was left waiting until the harness killed it
    expect(r.code).toBe(0);
  }
  const incs = results.map((r) => r.stdout.split("\n").filter((l) => l === "inc").length);
  expect(incs.slice(0, 3)).toEqual([4, 5, 6]);
  for (const n of incs.slice(3)) expect(n).toBeGreaterThanOrEqual(iterations);
  expect(results.slice(3).every((r) => r.stdout.includes("done "))).toBe(true);
  const increments = incs.reduce((a, b) => a + b, 0);
  expect(JSON.parse(fs.readFileSync(path.join(run, "counter.json"), "utf8")).n).toBe(increments);
  // Exactly the permanent lock file remains: no exclusion, break or temporary file.
  expect(fs.readdirSync(path.join(run, "logs"))).toEqual([".lock"]);
  expect(fs.readdirSync(run).filter((n) => n.startsWith("died-")).length).toBe(3);
  expect(fs.existsSync(stableLockPath(run))).toBe(true);
}

describe("stable lock across processes", () => {
  const configs: Record<string, Runtime[]> = {
    node: Array(10).fill("node"),
    bun: Array(10).fill("bun"),
    mixed: ["node", "bun", "node", "bun", "node", "bun", "node", "bun", "node", "bun"],
  };
  for (const [name, runtimes] of Object.entries(configs)) {
    for (let round = 1; round <= 3; round++) {
      test(`${name} round ${round}: ten workers, three exit holding the lock: no lost update, no waiter left, no lock file left`, async () => {
        await tenWorkers(runtimes);
      }, 120_000);
    }
  }

  for (const rt of ["node", "bun"] as Runtime[]) {
    test(`${rt}: a holder suspended right after acquiring is not displaced, and its release does not remove another holder's file`, async () => {
      const run = tmpRun();
      const excl = exclusionSentinelPath(run);
      const holder = launch(rt, ["hold", excl, "0", "stop"]);
      const done = collect(holder);
      await waitForLine(holder, "held");
      await waitStopped(holder);
      const before = readLockHolder(excl);
      expect(before).toMatchObject({ state: "held", holder: { pid: holder.pid } });
      // Longer than the waiter's timeout: the waiter gives up, the holder keeps the lock.
      let err: unknown = null;
      try {
        acquireExclusion(excl, { timeoutMs: 1_500 });
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(StableLockTimeoutError);
      expect((err as StableLockTimeoutError).reason).toBe("live-holder");
      expect(readLockHolder(excl)).toEqual(before);
      // An operator replaced the file with another holder's while the holder was stopped.
      const other = {
        schema_version: LOCK_HOLDER_SCHEMA,
        pid: process.pid,
        host: os.hostname(),
        started_at: Date.now(),
        acquired_at: Date.now(),
        token: "ef".repeat(12),
      };
      fs.writeFileSync(excl, JSON.stringify(other));
      holder.kill("SIGCONT");
      const r = await done;
      expect(r.code).toBe(0);
      expect(r.stdout).toContain("released false");
      expect(readLockHolder(excl)).toMatchObject({ state: "held", holder: { token: other.token } });
    }, 60_000);
  }

  for (const rt of ["node", "bun"] as Runtime[]) {
    test(`${rt}: two waiters on a dead holder, one suspended after seeing it dead, end with one owner and no lost update`, async () => {
      const run = tmpRun();
      const excl = exclusionSentinelPath(run);
      const counter = path.join(run, "count.json");
      const dead = spawnSync(process.execPath, ["-e", ""]).pid as number;
      fs.writeFileSync(
        excl,
        JSON.stringify({ schema_version: LOCK_HOLDER_SCHEMA, pid: dead, host: os.hostname(), started_at: Date.now() - 5, acquired_at: Date.now(), token: "dd".repeat(12) }),
      );
      const b = launch(rt, ["pause-after-dead", excl, counter]);
      const bDone = collect(b);
      await waitForLine(b, "saw-dead");
      await waitStopped(b);
      // Waiter A clears the dead holder and takes the lock while B is suspended.
      const a = acquireExclusion(excl, { timeoutMs: 2_000 });
      const write = (n: number): void => fs.writeFileSync(counter, JSON.stringify({ n }));
      const read = (): number => (fs.existsSync(counter) ? JSON.parse(fs.readFileSync(counter, "utf8")).n : 0);
      const seen = read();
      b.kill("SIGCONT");
      await sleep(400);
      // B resumed with a stale "dead" verdict: it must not have removed A's file.
      expect(readLockHolder(excl)).toMatchObject({ state: "held", holder: { token: a.holder.token } });
      expect(fs.existsSync(breakFilePath(excl))).toBe(false);
      write(seen + 1);
      expect(releaseExclusion(a)).toBe(true);
      const r = await bDone;
      expect(r.code).toBe(0);
      expect(r.stdout).toContain("done 1");
      expect(read()).toBe(2);
      expect(fs.existsSync(excl)).toBe(false);
    }, 60_000);
  }
});
