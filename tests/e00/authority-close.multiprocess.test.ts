/**
 * Close admission against a TaskCell controller in another process, under
 * Node and Bun. A close is refused while the controller holds an open cell
 * (after the attempt's terminal state, before the station result, before
 * shutdown) and goes through once the controller settles. A killed
 * controller's cell is recorded as unsettled, nothing is written after the
 * close record, and the worker's retrieval claim is published by the close.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { CellsOpenError } from "../../src/domains/lifecycle/cell-records";
import { createRealEnv, createRunLifecycle } from "../../src/domains/lifecycle/run-lifecycle";
import { validateRunRecordDir } from "../../src/domains/lifecycle/run-record-validate";

type Runtime = "node" | "bun";

const FIXTURE = path.join(__dirname, "support", "controller-proc.ts");
const BUN = Bun.which("bun") ?? "bun";
let buildDir = "";
let nodeProc = "";
let root = "";
let stateHome = "";
const savedState = process.env["GUILD_STATE_HOME"];
const savedCwd = process.cwd();
const children: ChildProcess[] = [];

beforeAll(() => {
  buildDir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-close-mp-build-"));
  nodeProc = path.join(buildDir, "controller-proc.cjs");
  const r = spawnSync(BUN, ["build", FIXTURE, "--target=node", "--format=cjs", "--outfile", nodeProc], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`bundling the node controller failed: ${r.stderr}`);
});
afterAll(() => fs.rmSync(buildDir, { recursive: true, force: true }));
beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-close-mp-")));
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  fs.mkdirSync(path.join(root, "src"), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nkind: project\n");
  stateHome = fs.mkdtempSync(path.join(os.tmpdir(), "guild-close-mp-state-"));
  process.env["GUILD_STATE_HOME"] = stateHome;
});
afterEach(() => {
  for (const c of children.splice(0)) {
    try {
      c.kill("SIGKILL");
    } catch {
      /* already gone */
    }
  }
  process.chdir(savedCwd);
  if (savedState === undefined) delete process.env["GUILD_STATE_HOME"];
  else process.env["GUILD_STATE_HOME"] = savedState;
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(stateHome, { recursive: true, force: true });
});

interface Proc {
  child: ChildProcess;
  lines: string[];
  next(prefix: string, timeoutMs?: number): Promise<string>;
  exited: Promise<number | null>;
}

function launch(rt: Runtime, mode: string, claim = false): Proc {
  const [cmd, file] = rt === "node" ? ["node", nodeProc] : [BUN, FIXTURE];
  const env: NodeJS.ProcessEnv = { ...process.env, GUILD_STATE_HOME: stateHome, CLAIM: claim ? "1" : "0" };
  for (const k of ["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID", "GUILD_RUN_ID", "GUILD_RUN_BINDING_REF", "GUILD_ASSIGNMENT_PATH"]) delete env[k];
  const child = spawn(cmd, [file, mode, root], { stdio: ["ignore", "pipe", "pipe"], env });
  children.push(child);
  const lines: string[] = [];
  const waiters: Array<() => void> = [];
  let buf = "";
  let stderr = "";
  child.stdout!.on("data", (d) => {
    buf += String(d);
    const parts = buf.split("\n");
    buf = parts.pop() ?? "";
    lines.push(...parts);
    for (const w of waiters.splice(0)) w();
  });
  child.stderr!.on("data", (d) => (stderr += String(d)));
  const exited = new Promise<number | null>((resolve) => child.on("close", (code) => {
    for (const w of waiters.splice(0)) w();
    resolve(code);
  }));
  const next = (prefix: string, timeoutMs = 60_000): Promise<string> =>
    new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error(`no "${prefix}" line; stdout=${lines.join("\n")} stderr=${stderr}`)), timeoutMs);
      const check = (): void => {
        const hit = lines.find((l) => l.startsWith(prefix));
        if (hit) {
          clearTimeout(deadline);
          resolve(hit);
          return;
        }
        const err = lines.find((l) => l.startsWith("error "));
        if (err || child.exitCode !== null) {
          clearTimeout(deadline);
          reject(new Error(`controller ended before "${prefix}": ${lines.join("\n")} ${stderr}`));
          return;
        }
        waiters.push(check);
      };
      check();
    });
  return { child, lines, next, exited };
}

async function runOf(p: Proc): Promise<{ runId: string; bindingRef: string; runDir: string }> {
  const [, runId, bindingRef] = (await p.next("run ")).split(" ") as [string, string, string];
  return { runId, bindingRef, runDir: path.join(root, ".guild", "runs", runId) };
}

function close(runId: string, bindingRef: string): void {
  process.chdir(root);
  try {
    const env = createRealEnv(root, (requested) => ({ requested, resolved: "unknown" as never }));
    createRunLifecycle(env).closeRun(runId, { status: "closed", binding_ref: bindingRef } as never);
  } finally {
    process.chdir(savedCwd);
  }
}

function provenance(runDir: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(runDir, "provenance.json"), "utf8"));
}

function cell(runDir: string): { state: string } {
  return JSON.parse(fs.readFileSync(path.join(runDir, "cells", "cell-T1.json"), "utf8"));
}

function expectCellsOpen(runId: string, bindingRef: string, runDir: string): void {
  let err: unknown = null;
  try {
    close(runId, bindingRef);
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(CellsOpenError);
  expect((err as CellsOpenError).cells).toEqual(["cell-T1"]);
  expect(fs.existsSync(path.join(runDir, "provenance.json"))).toBe(false);
}

function noLateWrite(runDir: string): void {
  const v = validateRunRecordDir(runDir);
  expect(v.findings.filter((f) => f.code === "late_write")).toEqual([]);
}

for (const rt of ["bun", "node"] as const) {
  describe(`close admission with the controller under ${rt}`, () => {
    for (const point of ["after-terminal", "before-station", "before-shutdown"] as const) {
      test(`a close is refused while the controller is stopped ${point}, and goes through once it settles`, async () => {
        const p = launch(rt, point);
        const { runId, bindingRef, runDir } = await runOf(p);
        await p.next(`paused ${point}`);
        expect(cell(runDir).state).toBe("open");
        expectCellsOpen(runId, bindingRef, runDir);
        p.child.kill("SIGCONT");
        await p.next("done");
        expect(await p.exited).toBe(0);
        expect(cell(runDir).state).toBe("settled");
        close(runId, bindingRef);
        expect(provenance(runDir)["unsettled_cells"]).toBeUndefined();
        noLateWrite(runDir);
      }, 120_000);
    }

    test("a killed controller's open cell is recorded as unsettled and its worker's claim is published", async () => {
      const p = launch(rt, "before-station", true);
      const { runId, bindingRef, runDir } = await runOf(p);
      await p.next("claimed ");
      await p.next("paused before-station");
      p.child.kill("SIGKILL");
      await p.exited;
      expect(fs.existsSync(path.join(runDir, "ledger", "retrieval.jsonl"))).toBe(false);
      close(runId, bindingRef);
      expect(provenance(runDir)["unsettled_cells"]).toEqual(["cell-T1"]);
      const retrieval = fs.readFileSync(path.join(runDir, "ledger", "retrieval.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
      expect(retrieval).toHaveLength(1);
      expect(retrieval[0]).toMatchObject({ run_id: runId, task_id: "T1", worker: "backend", query: "how is T1 built" });
      const claims = fs.readFileSync(path.join(runDir, "ledger", "claims.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
      expect(claims.map((c) => c.kind).sort()).toEqual(["ack", "retrieval"]);
      noLateWrite(runDir);
    }, 120_000);
  });
}
