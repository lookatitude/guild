/**
 * No hook reads a per-root run pointer. With no current-run-id file, and with
 * stale ones (.guild/current-run-id and .guild/runs/current-run-id) naming
 * another open run, the intake path, SessionStart, pre-tool-use and the
 * gate-outcome writer all act for the session's own run, through the shipped
 * hook launcher.
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { startFixtureRun, type StartedRun } from "../../tests/fixtures/started-run";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..");
const LAUNCHER = path.join(PLUGIN_ROOT, "hooks", "guild-hook.sh");
const RUN_RE = /run: (run-[A-Za-z0-9._-]+)/;

let scratch = "";

function makeRoot(name: string): string {
  const root = path.join(scratch, name);
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  fs.mkdirSync(path.join(root, ".git"));
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), `kind: project\nid: ${name}\n`);
  return root;
}

function hook(root: string, event: string, payload: Record<string, unknown>) {
  const r = spawnSync("sh", [LAUNCHER, event], {
    cwd: root,
    input: JSON.stringify({ hook_event_name: event, cwd: root, ...payload }),
    encoding: "utf8",
    env: {
      PATH: process.env["PATH"] ?? "",
      HOME: path.join(scratch, "home"),
      TMPDIR: scratch,
      CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT,
      GUILD_PLUGIN_ROOT: PLUGIN_ROOT,
      GUILD_HOOK_RUNTIME: "node",
      GUILD_UPDATE_CHECK: "off",
      GUILD_STATE_HOME: path.join(scratch, "state"),
    },
    timeout: 60_000,
  });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

const events = (runDir: string): string => {
  const f = path.join(runDir, "logs", "v1.4-events.jsonl");
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "";
};
const toolCalls = (runDir: string): number => events(runDir).split("\n").filter((l) => l.includes('"event":"tool_call"')).length;

beforeAll(() => {
  scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-no-pointer-")));
  fs.mkdirSync(path.join(scratch, "home"));
});
afterAll(() => fs.rmSync(scratch, { recursive: true, force: true }));

for (const variant of ["no pointer file", "stale pointer files naming another open run"] as const) {
  describe(`a root with ${variant}`, () => {
    let root = "";
    let decoy: StartedRun | null = null;
    let runId = "";
    let runDir = "";
    const session = variant === "no pointer file" ? "np-1" : "np-2";

    beforeAll(() => {
      root = makeRoot(session);
      if (variant !== "no pointer file") {
        decoy = startFixtureRun(root, { label: "decoy" });
        fs.writeFileSync(path.join(root, ".guild", "runs", "current-run-id"), `${decoy.runId}\n`);
        fs.writeFileSync(path.join(root, ".guild", "current-run-id"), `${decoy.runId}\n`);
      }
    });

    it("the intake path opens and names the session's own run", () => {
      const r = hook(root, "UserPromptSubmit", { session_id: session, prompt: "what does this repo do?" });
      expect(r.status).toBe(0);
      runId = (RUN_RE.exec(r.stdout) ?? [])[1] as string;
      expect(runId).toMatch(/^run-.*-session-/);
      if (decoy) expect(runId).not.toBe(decoy.runId);
      runDir = path.join(root, ".guild", "runs", runId);
    }, 60_000);

    it("SessionStart binds and re-anchors the session's run, not the pointer's", () => {
      const before = decoy ? fs.existsSync(path.join(decoy.runDir, "session-binding.json")) : false;
      const r = hook(root, "SessionStart", { session_id: session, source: "resume" });
      expect(r.status).toBe(0);
      expect(r.stdout).toContain(runId);
      expect(fs.existsSync(path.join(runDir, "session-binding.json"))).toBe(true);
      if (decoy) {
        expect(r.stdout).not.toContain(decoy.runId);
        expect(fs.existsSync(path.join(decoy.runDir, "session-binding.json"))).toBe(before);
      }
    }, 60_000);

    it("pre-tool-use pairs its record into the session's run", () => {
      const call = { session_id: session, tool_name: "Edit", tool_use_id: `${session}-e1`, tool_input: { file_path: path.join(root, "a.txt"), old_string: "a", new_string: "b" } };
      const pre = hook(root, "PreToolUse", call);
      expect(pre.status).toBe(0);
      expect(pre.stderr).not.toContain("no session run");
      expect(hook(root, "PostToolUse", { ...call, tool_response: { success: true } }).status).toBe(0);
      expect(toolCalls(runDir)).toBe(1);
      expect(events(runDir)).toContain('"tool":"Edit"');
      if (decoy) expect(toolCalls(decoy.runDir)).toBe(0);
    }, 60_000);

    it("the gate-outcome writer records a gate report in the session's run, never in the pointer's", () => {
      const report = path.join(runDir, "review.md");
      fs.writeFileSync(report, "# Review\n\n- lane-a ✓\n");
      expect(hook(root, "PostToolUse", { session_id: session, tool_name: "Write", tool_use_id: `${session}-w1`, tool_input: { file_path: report, content: "" }, tool_response: { success: true } }).status).toBe(0);
      expect(fs.readFileSync(path.join(runDir, "run.yaml"), "utf8")).toMatch(/gates:[\s\S]*review/);
      if (decoy) {
        const decoyReport = path.join(decoy.runDir, "review.md");
        fs.writeFileSync(decoyReport, "# Review\n\n- lane-a ✓\n");
        const before = fs.readFileSync(path.join(decoy.runDir, "run.yaml"), "utf8");
        hook(root, "PostToolUse", { session_id: session, tool_name: "Write", tool_use_id: `${session}-w2`, tool_input: { file_path: decoyReport, content: "" }, tool_response: { success: true } });
        expect(fs.readFileSync(path.join(decoy.runDir, "run.yaml"), "utf8")).toBe(before);
      }
    }, 60_000);
  });
}
