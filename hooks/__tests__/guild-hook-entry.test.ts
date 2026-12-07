/**
 * The one hook entry, end to end on the COMPILED bundle through the launcher
 * hooks.json registers: one process per event, nothing outside a Guild root,
 * fail closed on a tool call, and no child processes on the paths that used to
 * start them.
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..");
const LAUNCHER = path.join(PLUGIN_ROOT, "hooks", "guild-hook.sh");
const EVENTS = ["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "PreCompact", "SubagentStop", "Stop", "TaskCreated", "TaskCompleted", "TeammateIdle"];

let scratch: string;
let spawnLog: string;
let preload: string;

function tree(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(`${path.relative(dir, p)}:${fs.statSync(p).size}`);
    }
  };
  walk(dir);
  return out.sort();
}

function payload(event: string, cwd: string): Record<string, unknown> {
  return {
    hook_event_name: event,
    session_id: "guild-hook-entry-test",
    cwd,
    source: "startup",
    prompt: "help me with a react component",
    tool_name: "Write",
    tool_input: { file_path: path.join(cwd, "a.txt"), content: "x" },
    tool_response: { success: true },
  };
}

function run(event: string, cwd: string, input: string, runtime: "node" | "bun" = "node", extraEnv: Record<string, string> = {}) {
  const env: Record<string, string> = {
    PATH: process.env["PATH"] ?? "",
    HOME: path.join(scratch, "home"),
    TMPDIR: scratch,
    CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT,
    GUILD_PLUGIN_ROOT: PLUGIN_ROOT,
    GUILD_HOOK_RUNTIME: runtime,
    GUILD_UPDATE_CHECK: "off",
    ...extraEnv,
  };
  const r = spawnSync("sh", [LAUNCHER, event], { cwd, input, encoding: "utf8", env, timeout: 60_000 });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

beforeAll(() => {
  scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-hook-entry-")));
  fs.mkdirSync(path.join(scratch, "home"));
  spawnLog = path.join(scratch, "spawns.log");
  preload = path.join(scratch, "count-spawns.cjs");
  // Records every child process this hook process starts, by any child_process API.
  fs.writeFileSync(
    preload,
    `const cp = require("node:child_process"); const fs = require("node:fs");
for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) {
  const real = cp[name];
  cp[name] = function (...args) { fs.appendFileSync(${JSON.stringify(spawnLog)}, name + " " + String(args[0]) + " " + JSON.stringify(args[1] ?? null) + "\\n"); return real.apply(this, args); };
}\n`,
  );
});

afterAll(() => fs.rmSync(scratch, { recursive: true, force: true }));

function guildRoot(name: string): string {
  const root = path.join(scratch, name);
  fs.mkdirSync(path.join(root, ".guild", "runs"), { recursive: true });
  // A current layout marker, so session start takes the budgeted path.
  fs.writeFileSync(path.join(root, ".guild", "storage-layout.json"), JSON.stringify({ storage_layout_version: 3 }) + "\n");
  return root;
}

describe("guild-hook entry · activation", () => {
  it("outside a Guild root every event exits 0 with no output and writes nothing", () => {
    const outside = path.join(scratch, "not-a-guild-root");
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, "README.md"), "plain project\n");
    const homeBefore = tree(path.join(scratch, "home"));
    const before = tree(outside);
    for (const event of EVENTS) {
      const r = run(event, outside, JSON.stringify(payload(event, outside)));
      expect({ event, status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ event, status: 0, stdout: "", stderr: "" });
    }
    expect(tree(outside)).toEqual(before);
    expect(tree(path.join(scratch, "home"))).toEqual(homeBefore);
  });

  it("under Bun too, nothing is written outside a Guild root (its transpile cache is off there)", () => {
    if (spawnSync("sh", ["-c", "command -v bun"], { encoding: "utf8" }).status !== 0) return;
    const outside = path.join(scratch, "not-a-guild-root-bun");
    const home = path.join(scratch, "home-bun");
    fs.mkdirSync(outside);
    fs.mkdirSync(home);
    for (const event of ["SessionStart", "PreToolUse", "Stop"]) {
      const r = run(event, outside, JSON.stringify(payload(event, outside)), "bun", { HOME: home });
      expect({ event, status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ event, status: 0, stdout: "", stderr: "" });
    }
    expect(tree(outside)).toEqual([]);
    expect(tree(home)).toEqual([]);
  });

  it("an event this build does not know is refused, not guessed", () => {
    const root = guildRoot("unknown-event");
    const r = run("MadeUpEvent", root, JSON.stringify(payload("MadeUpEvent", root)));
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain("unknown event 'MadeUpEvent'");
  });
});

describe("guild-hook entry · fail closed", () => {
  it("unreadable input on PreToolUse denies the tool call", () => {
    const root = guildRoot("bad-input");
    const r = run("PreToolUse", root, "{not json", "node", { GUILD_CWD: root });
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout) as { hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string } };
    expect(out.hookSpecificOutput.permissionDecision).toBe("deny");
    expect(out.hookSpecificOutput.permissionDecisionReason).toBe("hook_input_unreadable");
  });

  it("unreadable input on an event with no closed handler never blocks", () => {
    const root = guildRoot("bad-input-open");
    const r = run("PostToolUse", root, "{not json", "node", { GUILD_CWD: root });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("");
  });

  it("with no runtime on PATH the launcher blocks a tool call and lets other events through", () => {
    const root = guildRoot("no-runtime");
    const bare = (event: string) =>
      spawnSync("/bin/sh", [LAUNCHER, event], { cwd: root, input: "{}", encoding: "utf8", env: { PATH: "/nonexistent", GUILD_HOOK_RUNTIME: "" } });
    expect(bare("PreToolUse").status).toBe(2);
    const stop = bare("Stop");
    expect(stop.status).toBe(0);
    expect(stop.stderr).toContain("Node 22.13 or later, or Bun");
  });
});

describe("guild-hook launcher · runtime.bun", () => {
  // Fake runtimes that only say which one the launcher picked.
  function fakeBin(names: readonly string[]): string {
    const dir = fs.mkdtempSync(path.join(scratch, "bin-"));
    for (const n of names) {
      fs.writeFileSync(path.join(dir, n), `#!/bin/sh\necho ran:${n}\n`, { mode: 0o755 });
    }
    return dir;
  }
  function launch(event: string, root: string, bin: string, extra: Record<string, string> = {}) {
    return spawnSync("/bin/sh", [LAUNCHER, event], {
      cwd: root,
      input: "{}",
      encoding: "utf8",
      env: { PATH: `${bin}:/usr/bin:/bin`, GUILD_HOOK_RUNTIME: "", ...extra },
    });
  }
  function rootWith(name: string, bun: string | null): string {
    const root = guildRoot(name);
    const settings = bun === null ? { wiki: { autopromote: true } } : { wiki: { autopromote: true }, runtime: { bun } };
    fs.writeFileSync(path.join(root, ".guild", "settings.json"), `${JSON.stringify(settings, null, 2)}\n`);
    return root;
  }

  it("auto (and an absent key) runs Bun when it is on PATH, else Node", () => {
    const both = fakeBin(["bun", "node"]);
    const nodeOnly = fakeBin(["node"]);
    expect(launch("Stop", rootWith("rt-absent", null), both).stdout).toBe("ran:bun\n");
    expect(launch("Stop", rootWith("rt-auto", "auto"), both).stdout).toBe("ran:bun\n");
    expect(launch("Stop", rootWith("rt-auto-node", "auto"), nodeOnly).stdout).toBe("ran:node\n");
  });

  it("never runs Node even with Bun on PATH; always needs Bun", () => {
    const both = fakeBin(["bun", "node"]);
    const nodeOnly = fakeBin(["node"]);
    expect(launch("Stop", rootWith("rt-never", "never"), both).stdout).toBe("ran:node\n");
    const always = rootWith("rt-always", "always");
    expect(launch("Stop", always, both).stdout).toBe("ran:bun\n");
    const missing = launch("PreToolUse", always, nodeOnly);
    expect(missing.status).toBe(2);
    expect(missing.stderr).toContain("Node 22.13 or later, or Bun");
  });

  it("GUILD_HOOK_RUNTIME overrides the key, and an unknown value reads as auto", () => {
    const both = fakeBin(["bun", "node"]);
    expect(launch("Stop", rootWith("rt-env", "never"), both, { GUILD_HOOK_RUNTIME: "bun" }).stdout).toBe("ran:bun\n");
    expect(launch("Stop", rootWith("rt-bad", "sometimes"), both).stdout).toBe("ran:bun\n");
  });
});

describe("guild-hook entry · one process per event", () => {
  it("SessionStart on a Guild root answers with one envelope carrying the banner and the gateway", () => {
    const root = guildRoot("session-start");
    const r = run("SessionStart", root, JSON.stringify(payload("SessionStart", root)));
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout) as { hookSpecificOutput: { hookEventName: string; additionalContext: string } };
    expect(out.hookSpecificOutput.hookEventName).toBe("SessionStart");
    expect(out.hookSpecificOutput.additionalContext).toContain("self-evolving specialist teams");
    expect(out.hookSpecificOutput.additionalContext).toContain("using-guild");
  });

  it("no child process starts on the session-start, reflection or prompt paths of a current root", () => {
    const root = guildRoot("no-children");
    fs.rmSync(spawnLog, { force: true });
    for (const event of ["SessionStart", "UserPromptSubmit", "PostToolUse", "SubagentStop", "Stop"]) {
      const r = run(event, root, JSON.stringify(payload(event, root)), "node", { NODE_OPTIONS: `--require ${preload}`, GUILD_CWD: root });
      expect({ event, status: r.status }).toEqual({ event, status: 0 });
    }
    const spawned = fs.existsSync(spawnLog) ? fs.readFileSync(spawnLog, "utf8").trim().split("\n").filter(Boolean) : [];
    expect(spawned).toEqual([]);
  });

  it("anti-vacuity: the spawn counter sees a child process when one is started", () => {
    const probe = path.join(scratch, "probe.log");
    const r = spawnSync(process.execPath, ["--require", preload.replace("count-spawns", "count-spawns"), "-e", 'require("node:child_process").spawnSync(process.execPath, ["-e", "0"])'], {
      encoding: "utf8",
      env: { PATH: process.env["PATH"] ?? "" },
    });
    expect(r.status).toBe(0);
    expect(fs.readFileSync(spawnLog, "utf8")).toContain("spawnSync");
    fs.rmSync(probe, { force: true });
  });

  it("Bun and Node give the same answer for the same event", () => {
    if (spawnSync("sh", ["-c", "command -v bun"], { encoding: "utf8" }).status !== 0) return;
    // Each runtime gets its own root, so both see the session's first prompt;
    // the run id, token and root are the only parts allowed to differ.
    const roots = { node: guildRoot("bun-parity-node"), bun: guildRoot("bun-parity-bun") };
    const norm = (out: string, root: string): string =>
      out.split(root).join("<root>").replace(/gst_[A-Za-z0-9_-]{43}/g, "<token>").replace(/run-\d{8}-\d{6}-session-[0-9a-f]{8}/g, "<run>");
    for (const event of ["PreToolUse", "UserPromptSubmit", "Stop"]) {
      const node = run(event, roots.node, JSON.stringify(payload(event, roots.node)), "node", { GUILD_CWD: roots.node });
      const bun = run(event, roots.bun, JSON.stringify(payload(event, roots.bun)), "bun", { GUILD_CWD: roots.bun });
      expect({ event, status: bun.status, stdout: norm(bun.stdout, roots.bun) }).toEqual({ event, status: node.status, stdout: norm(node.stdout, roots.node) });
    }
  });
});
