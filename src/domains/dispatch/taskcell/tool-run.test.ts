/**
 * tool-run.test.ts — `guild tool run|mcp|dry-run|approve` behind every gate.
 *
 * Done when (each named in a test title):
 *   - a tool created in a session is callable in that session after approval
 *   - a tool with no approval pin is refused; changing a pinned input voids it
 *   - with no provider, a tool runs only when its approval carries the unconfined line
 *   - tools are refused on a host whose deny pair is not verified
 *   - an MCP tool whose launch arguments change while its description is
 *     unchanged does not start until approved again
 *   - a confined MCP tool cannot read a path or reach a network address outside
 *     its declaration
 *   - worker admission by live assignment and the specialist's tool list
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";
import * as path from "node:path";

import { approveTool, dryRunProposedTool, launchMcpTool, runProjectTool } from "./tool-run";
import { prepareToolLaunch } from "./tool-run";
import { readToolManifest, selectSandboxProvider, UNCONFINED_LINE, type SandboxProvider } from "../../security";
import {
  buildLayout3Fixture,
  CLAUDE_ENV,
  ECHO_SCRIPT,
  PROBE_SCRIPT,
  RELEASED,
  UNRELEASED,
  writeTool,
  type Layout3Fixture,
} from "../../../../tests/fixtures/layout-3-capabilities";
import { AGENT_INSTANCE_SCHEMA } from "../../kernel";
import { buildTaskAssignmentV2, taskCellPaths } from "../../state";

const SANDBOXED = process.platform === "darwin" || process.platform === "linux";
/** The platform provider that is really usable here, or null. */
const PLATFORM_SANDBOX = selectSandboxProvider(null)?.id ?? null;
const NO_PROVIDER: readonly SandboxProvider[] = [];
/** A pass-through provider: lets the gate logic run on any platform. */
const PASS: readonly SandboxProvider[] = [{ id: "pass", available: () => true, wrap: (s) => ({ argv: [...s.argv] }) }];

let fx: Layout3Fixture;
const env = (): NodeJS.ProcessEnv => ({ ...CLAUDE_ENV });
const ECHO_YAML = "args_schema:\n  properties:\n    q: { type: string }\n  required: [q]";

function approveAs(name: string, opts: { providers?: readonly SandboxProvider[] } = {}) {
  return approveTool({ cwd: fx.project, name, approver: "Test Person", confirm: () => true, env: env(), activation: RELEASED, ...opts });
}

/** Write a worker's assignment and instance records; returns its env identity. */
function writeWorker(root: string, o: { specialist: string; instance?: string; terminal?: string }) {
  const ids = { run_id: "run-1", logical_task_id: "t1", attempt: 1, instance_id: o.instance ?? "i-1" };
  const paths = taskCellPaths(ids);
  const common = {
    run_id: ids.run_id, cell_id: "c1", logical_task_id: ids.logical_task_id, task_run_id: "tr1", attempt: 1, attempt_id: "a1",
    instance_id: ids.instance_id, worker_role: o.specialist, specialist_type_id: o.specialist, specialist_type_version: "1",
    specialist_type_hash: "sha256:t", specialist_profile_id: o.specialist, specialist_profile_hash: "sha256:p",
    context_bundle_id: "ctx", context_bundle_hash: "sha256:c", host_id: "claude-code-cli", adapter_id: "claude-code-cli@1",
    host_capabilities_hash: "sha256:h", projection: { tools: [], permissions: [], recorded_losses: [] },
    budgets: { tokens: null, wall_clock_ms: null, cost_usd: null },
  };
  const assignment = buildTaskAssignmentV2({
    ...common, goal_id: "g1", phase_id: "build", step_id: "s1", team_id: "team", previous_attempt_id: null, retry_reason: null,
    lead_binding_id: "lead-1", team_lead_instance_id: null, objective: "o", non_goals: [], scope_paths: [], output_schema: "x",
    acceptance_tests: [], dependencies: [], autonomy_policy: "supervised", deadline: null, written_at: "2026-12-01T00:00:00Z",
  });
  const instance = {
    ...common, schema_version: AGENT_INSTANCE_SCHEMA, substrate: "in-process", model_tier: "mid", model_id: null,
    created_at: "2026-12-01T00:00:00Z", started_at: null, terminated_at: null, terminal_state: o.terminal ?? null, terminal_reason: null,
  };
  const abs = (rel: string) => path.join(root, rel);
  fs.mkdirSync(abs(paths.instance_dir), { recursive: true });
  fs.writeFileSync(abs(paths.assignment_path), JSON.stringify(assignment));
  fs.writeFileSync(abs(paths.instance_path), JSON.stringify(instance));
  return {
    env: { GUILD_RUN_ID: ids.run_id, GUILD_TASK_ID: ids.logical_task_id, GUILD_TASK_CELL_INSTANCE_ID: ids.instance_id, GUILD_TASK_ATTEMPT: "1" },
    cancelPath: abs(paths.cancel_channel),
  };
}

beforeEach(() => {
  fx = buildLayout3Fixture();
});
afterEach(() => fx.cleanup());

describe("approval and run", () => {
  it("a tool created in a session is callable in that session after approval", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML, proposed: true });
    expect(runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "x" }, providers: PASS }).ok).toBe(false);
    const approved = approveAs("proposed-echo-args");
    expect(approved.ok && approved.registered).toBe(true);
    expect(fs.existsSync(path.join(fx.project, ".guild", "tools", "proposed-echo-args"))).toBe(false);
    const r = runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "hello" }, providers: PASS });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.stdout).toBe('got:{"q":"hello"}');
  });

  it.skipIf(!SANDBOXED)("runs inside the platform sandbox by default", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML });
    expect(approveAs("echo-args").ok).toBe(true);
    const r = runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "s" } });
    if (process.platform === "linux" && !r.ok) {
      // Linux without usable bwrap and no unconfined line: refused, never unconfined.
      expect(r.stage).toBe("confinement");
      return;
    }
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.confinement).toBe(process.platform === "darwin" ? "seatbelt" : "bubblewrap");
      expect(r.stdout).toBe('got:{"q":"s"}');
    }
  });

  it("a tool with no approval pin is refused", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML });
    const r = runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "x" }, providers: PASS });
    expect(r.ok || r.stage).toBe("approval");
  });

  it("changing a pinned input voids the approval until a person approves again", () => {
    const dir = writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML });
    approveAs("echo-args");
    fs.appendFileSync(path.join(dir, "run.js"), "process.stdout.write('!');\n");
    const r = runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "x" }, providers: PASS });
    expect(r.ok || r.stage).toBe("approval");
    if (!r.ok) expect(r.reason).toContain("approval is void");
    approveAs("echo-args");
    expect(runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "x" }, providers: PASS }).ok).toBe(true);
  });

  it("refuses arguments outside the schema and a tool of the other kind", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML });
    writeTool({ root: fx.project, name: "srv", kind: "mcp", script: "1;\n" });
    approveAs("echo-args");
    approveAs("srv");
    const bad = runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { nope: 1 }, providers: PASS });
    expect(bad.ok || bad.stage).toBe("arguments");
    const kind = runProjectTool({ cwd: fx.project, name: "srv", env: env(), activation: RELEASED, providers: PASS });
    expect(kind.ok || kind.stage).toBe("kind");
  });

  it("refuses on a root that is not active (unreleased build, or layout 2)", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML });
    const unreleased = runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: UNRELEASED, args: { q: "x" } });
    expect(unreleased.ok || unreleased.stage).toBe("inactive");
    const old = buildLayout3Fixture({ layout: 2 });
    try {
      writeTool({ root: old.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML });
      const r = runProjectTool({ cwd: old.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "x" } });
      expect(r.ok || r.stage).toBe("inactive");
      expect(approveTool({ cwd: old.project, name: "echo-args", approver: "P", confirm: () => true, env: env(), activation: RELEASED }).ok).toBe(false);
    } finally {
      old.cleanup();
    }
  });

  it("an approval the person declines writes nothing and registers nothing", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML, proposed: true });
    let shown: readonly string[] = [];
    const r = approveTool({ cwd: fx.project, name: "echo-args", approver: "P", confirm: (s) => ((shown = s), false), env: env(), activation: RELEASED });
    expect(r.ok).toBe(false);
    expect(shown.some((l) => l.includes("run.js"))).toBe(true);
    expect(fs.existsSync(path.join(fx.project, ".guild", "tools", "proposed-echo-args", "approval.json"))).toBe(false);
    expect(fs.existsSync(path.join(fx.project, ".guild", "tools", "echo-args"))).toBe(false);
  });
});

describe("host gate", () => {
  it("tools are refused on a host whose deny pair is not verified", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML });
    approveAs("echo-args");
    for (const hostEnv of [{ PATH: process.env["PATH"] }, { PATH: process.env["PATH"], CURSOR_TRACE_ID: "t" }]) {
      const r = runProjectTool({ cwd: fx.project, name: "echo-args", env: hostEnv, activation: RELEASED, args: { q: "x" }, providers: PASS });
      expect(r.ok || r.stage).toBe("host");
      const m = launchMcpTool({ cwd: fx.project, name: "echo-args", env: hostEnv, activation: RELEASED, providers: PASS });
      expect(m.ok || m.stage).toBe("host");
    }
  });
});

describe("unconfined rule", () => {
  it("with no provider, a tool runs only when its approval carries the unconfined line", () => {
    const dir = writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML });
    // Approved where a sandbox existed: no unconfined line.
    expect(approveAs("echo-args", { providers: PASS }).ok).toBe(true);
    const refused = runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "x" }, providers: NO_PROVIDER });
    expect(refused.ok || refused.stage).toBe("confinement");
    // Approved where none exists: the person saw the unconfined line and accepted it.
    let shown: readonly string[] = [];
    const again = approveTool({
      cwd: fx.project, name: "echo-args", approver: "P", env: env(), activation: RELEASED, providers: NO_PROVIDER,
      confirm: (s) => ((shown = s), true),
    });
    expect(again.ok && again.unconfined).toEqual([process.platform]);
    expect(shown.filter((l) => l.includes(UNCONFINED_LINE))).toHaveLength(1);
    const approval = JSON.parse(fs.readFileSync(path.join(dir, "approval.json"), "utf8")) as { unconfined: string[] };
    expect(approval.unconfined).toEqual([process.platform]);
    const ran = runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "x" }, providers: NO_PROVIDER });
    expect(ran.ok && ran.confinement).toBe("unconfined");
    // The line is per platform.
    const other = runProjectTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "x" }, providers: NO_PROVIDER, platform: "plan9" });
    expect(other.ok || other.stage).toBe("confinement");
  });

  it("a draft dry-runs only inside a sandbox, never unconfined", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML, proposed: true });
    const none = dryRunProposedTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "x" }, providers: NO_PROVIDER });
    expect(none.ok || none.stage).toBe("confinement");
    const ok = dryRunProposedTool({ cwd: fx.project, name: "echo-args", env: env(), activation: RELEASED, args: { q: "d" }, providers: PASS });
    expect(ok.ok && ok.stdout).toBe('got:{"q":"d"}');
    expect(fs.existsSync(path.join(fx.project, ".guild", "tools", "proposed-echo-args", "approval.json"))).toBe(false);
  });
});

describe("MCP broker", () => {
  it("an MCP tool whose launch arguments change while its description is unchanged does not start until approved again", () => {
    const dir = writeTool({ root: fx.project, name: "srv", kind: "mcp", script: "process.exit(0);\n", yaml: "args: [--port, '1']" });
    approveAs("srv");
    const f = path.join(dir, "tool.yaml");
    const before = fs.readFileSync(f, "utf8");
    const described = readToolManifest(dir).description;
    fs.writeFileSync(f, before.replace("args: [--port, '1']", "args: [--port, '2']"));
    expect(readToolManifest(dir)).toEqual(expect.objectContaining({ description: described, args: ["--port", "2"] }));
    const r = launchMcpTool({ cwd: fx.project, name: "srv", env: env(), activation: RELEASED, providers: PASS });
    expect(r.ok || r.stage).toBe("approval");
    approveAs("srv");
    const started = launchMcpTool({ cwd: fx.project, name: "srv", env: env(), activation: RELEASED, providers: PASS });
    expect(started.ok).toBe(true);
    if (started.ok) started.child.kill();
  });

  describe("confinement", () => {
    let server: net.Server;
    let port = 0;
    beforeAll(async () => {
      server = net.createServer((s) => s.destroy());
      await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
      port = (server.address() as net.AddressInfo).port;
    });
    afterAll(() => server.close());

    it.skipIf(PLATFORM_SANDBOX === null)("a confined MCP tool cannot read a path or reach a network address outside its declaration", () => {
      fs.mkdirSync(path.join(fx.project, "data"));
      fs.writeFileSync(path.join(fx.project, "data", "in.txt"), "in");
      fs.writeFileSync(path.join(fx.project, "secret.txt"), "s");
      writeTool({ root: fx.project, name: "probe-srv", kind: "mcp", script: PROBE_SCRIPT, yaml: "read_paths: [data]\nwrite_paths: [out]" });
      fs.mkdirSync(path.join(fx.project, "out"));
      approveAs("probe-srv");
      const launch = prepareToolLaunch({ cwd: fx.project, name: "probe-srv", env: env(), activation: RELEASED }, "mcp");
      expect(launch.ok && launch.confinement).toBe(PLATFORM_SANDBOX as string);
      if (!launch.ok) return;
      // Exactly the argv the broker spawns, with piped stdio so the probe can report.
      const [cmd, ...rest] = launch.argv;
      const r = spawnSync(cmd as string, rest, {
        cwd: launch.cwd,
        env: launch.env,
        encoding: "utf8",
        timeout: 20_000,
        input: JSON.stringify({
          inside_read: path.join(fx.project, "data", "in.txt"),
          outside_read: path.join(fx.project, "secret.txt"),
          inside_write: path.join(fx.project, "out", "w.txt"),
          outside_write: path.join(fx.project, "w.txt"),
          net: `127.0.0.1:${port}`,
        }),
      });
      expect(JSON.parse(r.stdout)).toEqual({ inside_read: true, outside_read: false, inside_write: true, outside_write: false, net: false });
      expect(fs.existsSync(path.join(fx.project, "w.txt"))).toBe(false);
    });
  });
});

describe("worker admission", () => {
  it("a worker runs a tool only through a live assignment whose specialist lists it", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML });
    writeTool({ root: fx.project, name: "other", script: ECHO_SCRIPT });
    approveAs("echo-args");
    approveAs("other");
    const call = (workerEnv: NodeJS.ProcessEnv, name = "echo-args") =>
      runProjectTool({ cwd: fx.project, name, env: { ...env(), ...workerEnv }, activation: RELEASED, args: name === "echo-args" ? { q: "w" } : {}, providers: PASS });

    const anon = call({ GUILD_TASK_ID: "t1" });
    expect(!anon.ok && anon.reason).toContain("live assignment");
    const live = writeWorker(fx.project, { specialist: "builder" });
    const ok = call(live.env);
    expect(ok.ok && ok.stdout).toBe('got:{"q":"w"}');
    const notListed = call(live.env, "other");
    expect(notListed.ok || notListed.stage).toBe("authority");

    const plain = writeWorker(fx.project, { specialist: "plain", instance: "i-plain" });
    const pl = call(plain.env);
    expect(!pl.ok && pl.reason).toContain("does not list tool echo-args");

    const cancelled = writeWorker(fx.project, { specialist: "builder", instance: "i-cancel" });
    expect(call(cancelled.env).ok).toBe(true);
    fs.writeFileSync(cancelled.cancelPath, "");
    const can = call(cancelled.env);
    expect(!can.ok && can.reason).toContain("no longer live");

    const finished = writeWorker(fx.project, { specialist: "builder", instance: "i-done", terminal: "terminated" });
    const fin = call(finished.env);
    expect(!fin.ok && fin.reason).toContain("no longer live");

    const mismatched = { ...live.env, GUILD_TASK_ID: "another-task" };
    const mm = call(mismatched);
    expect(!mm.ok && mm.stage).toBe("authority");
  });

  it("a worker cannot approve or dry-run", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: ECHO_YAML, proposed: true });
    const live = writeWorker(fx.project, { specialist: "builder" });
    const a = approveTool({ cwd: fx.project, name: "echo-args", approver: "P", confirm: () => true, env: { ...env(), ...live.env }, activation: RELEASED });
    expect(a.ok).toBe(false);
    const d = dryRunProposedTool({ cwd: fx.project, name: "echo-args", env: { ...env(), ...live.env }, activation: RELEASED, args: { q: "x" }, providers: PASS });
    expect(d.ok || d.stage).toBe("authority");
  });
});
