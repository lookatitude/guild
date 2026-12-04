/**
 * An agent's host-tool write into a run that has its close record is denied by
 * the PreToolUse handler; the same write into an open run, or outside runs/,
 * is not; a host-tool write whose content carries a session token is refused.
 * Exercised through the shipped hook launcher over stdin.
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { closedRunWriteTarget } from "../lib/security/closed-run-guard";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..");
const LAUNCHER = path.join(PLUGIN_ROOT, "hooks", "guild-hook.sh");
let root = "";
const runs = (): string => path.join(root, ".guild", "runs");

function hook(tool: string, input: Record<string, unknown>, runtime: "node" | "bun" = "node"): { status: number | null; stdout: string } {
  const r = spawnSync("sh", [LAUNCHER, "PreToolUse"], {
    cwd: root,
    input: JSON.stringify({ hook_event_name: "PreToolUse", cwd: root, tool_name: tool, tool_input: input }),
    encoding: "utf8",
    env: {
      PATH: process.env["PATH"] ?? "",
      HOME: path.join(root, "..", path.basename(root) + "-home"),
      CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT,
      GUILD_PLUGIN_ROOT: PLUGIN_ROOT,
      GUILD_HOOK_RUNTIME: runtime,
      GUILD_UPDATE_CHECK: "off",
      GUILD_STATE_HOME: path.join(root, "..", path.basename(root) + "-state"),
    },
    timeout: 30_000,
  });
  return { status: r.status, stdout: r.stdout ?? "" };
}

const denied = (stdout: string): boolean => /"permissionDecision":"deny"/.test(stdout) && stdout.includes("run_closed");

beforeAll(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-closed-run-")));
  fs.mkdirSync(path.join(root, ".git"));
  fs.mkdirSync(root + "-home");
  fs.mkdirSync(path.join(runs(), "run-closed", "handoffs"), { recursive: true });
  fs.writeFileSync(path.join(runs(), "run-closed", "provenance.json"), "{}\n");
  fs.mkdirSync(path.join(runs(), "run-open"), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "kind: project\nid: closed-run\n");
});
afterAll(() => {
  for (const d of [root, root + "-home", root + "-state"]) fs.rmSync(d, { recursive: true, force: true });
});

describe("a host-tool write into a closed run", () => {
  it("is denied for Write, Edit and MultiEdit, by absolute or relative path, under Node and Bun", () => {
    expect(denied(hook("Write", { file_path: path.join(runs(), "run-closed", "handoffs", "late.md"), content: "x" }).stdout)).toBe(true);
    expect(denied(hook("Write", { file_path: path.join(runs(), "run-closed", "handoffs", "late.md"), content: "x" }, "bun").stdout)).toBe(true);
    expect(denied(hook("Edit", { file_path: path.join(runs(), "run-closed", "provenance.json"), old_string: "{}", new_string: "{ }" }).stdout)).toBe(true);
    expect(denied(hook("MultiEdit", { file_path: ".guild/runs/run-closed/review.md", edits: [] }).stdout)).toBe(true);
  }, 60_000);

  it("is allowed into an open run and outside runs/", () => {
    expect(denied(hook("Write", { file_path: path.join(runs(), "run-open", "notes.md"), content: "x" }).stdout)).toBe(false);
    expect(denied(hook("Write", { file_path: path.join(root, "src.ts"), content: "x" }).stdout)).toBe(false);
  }, 60_000);

  it("resolves a path that climbs into the closed run, and ignores containers", () => {
    const sneaky = path.join(runs(), "run-open", "..", "run-closed", "x.md");
    expect(closedRunWriteTarget("Write", { file_path: sneaky }, runs(), root)).toEqual({ target: sneaky, run_id: "run-closed" });
    fs.mkdirSync(path.join(runs(), "_failed-start", "run-x"), { recursive: true });
    fs.writeFileSync(path.join(runs(), "_failed-start", "run-x", "provenance.json"), "{}");
    expect(closedRunWriteTarget("Write", { file_path: path.join(runs(), "_failed-start", "run-x", "a.md") }, runs(), root)).toBeNull();
    expect(closedRunWriteTarget("Read", { file_path: path.join(runs(), "run-closed", "x.md") }, runs(), root)).toBeNull();
  });
});

describe("a host-tool write containing a session token", () => {
  // Assembled in pieces so this fixture never carries a scannable token.
  const TOKEN = `gst_${"Qw3-".repeat(10)}abc`;

  it("is refused before anything is written, under Node and Bun", () => {
    for (const rt of ["node", "bun"] as const) {
      const out = path.join(runs(), "run-open", "handoffs", `lane-${rt}.md`);
      const r = hook("Write", { file_path: out, content: `# Receipt\n\nresumed with --session ${TOKEN}\n` }, rt);
      expect(r.stdout).toContain('"permissionDecision":"deny"');
      expect(r.stdout).toContain("secret_scrub_blocked");
      expect(r.stdout).not.toContain(TOKEN);
      expect(fs.existsSync(out)).toBe(false);
    }
  }, 60_000);
});
