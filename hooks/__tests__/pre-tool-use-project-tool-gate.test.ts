/**
 * hooks/__tests__/pre-tool-use-project-tool-gate.test.ts
 *
 * 3.4.0 Capabilities: the PreToolUse pin guard for project tools.
 *
 *   [x] a model write to a tool's approval.json                 → DENY (spawned hook)
 *   [x] a shell `guild tool approve`                             → DENY (spawned hook)
 *   [x] a Guild MCP tool_<name> with no definition (missing pin) → DENY
 *   [x] a tool with no approval pin, or a changed one            → DENY
 *   [x] a tool created and approved in this session              → PASS
 *   [x] an unreleased build or a layout 2 root                   → DENY (fail closed)
 *   [x] a non-Guild server's tool_* name                         → no opinion
 *   [x] a machinery agent, or a lane whose definition is unread  → DENY (authorization table)
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

import { projectToolGateReason } from "../pre-tool-use";
import { approveTool } from "../../src/domains/dispatch";
import { buildLayout3Fixture, CLAUDE_ENV, ECHO_SCRIPT, RELEASED, UNRELEASED, writeTool, type Layout3Fixture } from "../../tests/fixtures/layout-3-capabilities";

const SCRIPT = path.resolve(__dirname, "../pre-tool-use.ts");
const MCP = (tool: string) => `mcp__plugin_guild_guild-knowledge__${tool}`;
let fx: Layout3Fixture;

beforeEach(() => {
  fx = buildLayout3Fixture();
});
afterEach(() => fx.cleanup());

function runHook(payload: object): { exitCode: number; decision?: string; reason?: string } {
  const r = spawnSync("npx", ["tsx", SCRIPT], {
    input: JSON.stringify({ hook_event_name: "PreToolUse", cwd: fx.project, ...payload }),
    encoding: "utf8",
    env: { ...process.env, GUILD_CWD: fx.project, GUILD_RUN_DIR: "", CMUX_WORKSPACE_ID: "", TMUX: "" },
    timeout: 60_000,
  });
  for (const line of (r.stdout ?? "").split("\n")) {
    if (!line.trim().startsWith("{")) continue;
    try {
      const o = JSON.parse(line) as { hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string } };
      if (o.hookSpecificOutput) return { exitCode: r.status ?? 1, decision: o.hookSpecificOutput.permissionDecision, reason: o.hookSpecificOutput.permissionDecisionReason };
    } catch {
      /* not JSON */
    }
  }
  return { exitCode: r.status ?? 1 };
}

describe("approval write guard (spawned hook)", () => {
  // This build understands layout 2 and fails closed on a layout 3 root, so the
  // spawned hook runs on a layout 2 copy: the write guard holds before activation too.
  beforeEach(() => {
    fx.cleanup();
    fx = buildLayout3Fixture({ layout: 2 });
  });

  it("denies a model write to approval.json and a shell approve, on any layout", () => {
    const w = runHook({ tool_name: "Write", tool_input: { file_path: path.join(fx.project, ".guild", "tools", "x", "approval.json"), content: "{}" } });
    expect(w.decision).toBe("deny");
    expect(w.reason).toContain("guild tool approve");
    const b = runHook({ tool_name: "Bash", tool_input: { command: "guild tool approve x --approver me" } });
    expect(b.decision).toBe("deny");
  }, 120_000);
});

describe("project tool pin guard", () => {
  const reason = (tool: string, cwd = fx.project, activation = RELEASED) => projectToolGateReason(MCP(tool), {}, cwd, activation);

  it("denies a served tool with no definition (missing pin)", () => {
    expect(reason("tool_ghost")).toContain("missing pin");
  });

  it("denies a tool with no approval pin, and one whose pinned input changed", () => {
    const dir = writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT });
    expect(reason("tool_echo_args")).toContain("no approval pin");
    approveTool({ cwd: fx.project, name: "echo-args", approver: "P", confirm: () => true, env: { ...CLAUDE_ENV }, activation: RELEASED });
    expect(reason("tool_echo_args")).toBeNull();
    fs.appendFileSync(path.join(dir, "run.js"), "\n// changed\n");
    expect(reason("tool_echo_args")).toContain("approval is void");
  });

  it("passes a tool created and approved in this session", () => {
    writeTool({ root: fx.project, name: "new-tool", script: ECHO_SCRIPT, proposed: true });
    expect(reason("tool_new_tool")).toContain("missing pin");
    approveTool({ cwd: fx.project, name: "new-tool", approver: "P", confirm: () => true, env: { ...CLAUDE_ENV }, activation: RELEASED });
    expect(reason("tool_new_tool")).toBeNull();
  });

  it("fails closed on an unreleased build and on a layout 2 root", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT });
    approveTool({ cwd: fx.project, name: "echo-args", approver: "P", confirm: () => true, env: { ...CLAUDE_ENV }, activation: RELEASED });
    expect(projectToolGateReason(MCP("tool_echo_args"), {}, fx.project, UNRELEASED)).toContain("not active");
    fs.writeFileSync(path.join(fx.project, ".guild", "storage-layout.json"), JSON.stringify({ storage_layout_version: 2 }));
    expect(reason("tool_echo_args")).toContain("not active");
  });

  it("has no opinion on other servers' tools or on Guild's shipped tools", () => {
    expect(projectToolGateReason("mcp__someone_else__tool_echo_args", {}, fx.project, RELEASED)).toBeNull();
    expect(reason("wiki_search")).toBeNull();
  });

  it("decides by actor through the authorization table", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT });
    approveTool({ cwd: fx.project, name: "echo-args", approver: "P", confirm: () => true, env: { ...CLAUDE_ENV }, activation: RELEASED });
    expect(projectToolGateReason(MCP("tool_echo_args"), {}, fx.project, RELEASED, "guild:context-manager")).toContain("machinery agents run no project tools");
    const saved = { run: process.env["GUILD_RUN_ID"], task: process.env["GUILD_TASK_ID"], inst: process.env["GUILD_TASK_CELL_INSTANCE_ID"] };
    process.env["GUILD_RUN_ID"] = "run-20261204-000000-authz";
    process.env["GUILD_TASK_ID"] = "lane-a";
    delete process.env["GUILD_TASK_CELL_INSTANCE_ID"];
    try {
      expect(reason("tool_echo_args")).toContain("tool projection cannot be verified");
    } finally {
      for (const [k, v] of [["GUILD_RUN_ID", saved.run], ["GUILD_TASK_ID", saved.task], ["GUILD_TASK_CELL_INSTANCE_ID", saved.inst]] as const) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
    expect(reason("tool_echo_args")).toBeNull();
  });
});
