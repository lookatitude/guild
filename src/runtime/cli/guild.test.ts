/**
 * The guild command line, end to end on the COMPILED dispatcher through the
 * shipped launcher. The central claim is that `guild <command>` and the old
 * `node <compiled file>` are the same program: same stdout, same exit code.
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { ALIASES, AUTHORITIES, COMMANDS, helpText, resolveCommand, usageOf } from "./guild";
import { LIBRARY, RUNTIME_USAGE } from "../../../scripts/runtime-usage";

const ROOT = path.resolve(__dirname, "..", "..", "..");
const GUILD = path.join(ROOT, "bin", "guild");
const HAS_BUN = spawnSync("sh", ["-c", "command -v bun"], { encoding: "utf8" }).status === 0;

let scratch: string;
beforeAll(() => {
  scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-cli-")));
});
afterAll(() => fs.rmSync(scratch, { recursive: true, force: true }));

function env(extra: Record<string, string> = {}): Record<string, string> {
  return { PATH: process.env["PATH"] ?? "", HOME: scratch, TMPDIR: scratch, GUILD_PLUGIN_ROOT: ROOT, CLAUDE_PLUGIN_ROOT: ROOT, GUILD_HOOK_RUNTIME: "node", ...extra };
}

function viaGuild(args: string[], cwd: string, extra: Record<string, string> = {}, input = "") {
  const r = spawnSync("sh", [GUILD, ...args], { cwd, encoding: "utf8", env: env(extra), input, timeout: 60_000 });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function direct(command: string, args: string[], cwd: string, input = "") {
  const r = spawnSync(process.execPath.endsWith("bun") ? "node" : process.execPath, [path.join(ROOT, (COMMANDS[command] as { script: string }).script), ...args], {
    cwd,
    encoding: "utf8",
    env: env(),
    input,
    timeout: 60_000,
  });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

describe("guild · the command table", () => {
  it("has a row for every runtime script that is not a library, and for nothing that is", () => {
    const executables = Object.entries(RUNTIME_USAGE).filter(([, u]) => u !== LIBRARY).map(([id]) => id).sort();
    const runtimeRows = Object.entries(COMMANDS).filter(([name, row]) => row.script === `runtime/scripts/${name}.js`).map(([name]) => name).sort();
    expect(runtimeRows).toEqual(executables);
    for (const [id, usage] of Object.entries(RUNTIME_USAGE)) {
      if (usage === LIBRARY) expect(COMMANDS[id]).toBeUndefined();
    }
  });

  it("every row names a compiled file that exists and declares who may run it", () => {
    for (const [name, row] of Object.entries(COMMANDS)) {
      expect({ name, exists: fs.existsSync(path.join(ROOT, row.script)) }).toEqual({ name, exists: true });
      expect(row.authority.length).toBeGreaterThan(0);
      for (const a of row.authority) expect(AUTHORITIES).toContain(a);
      expect(usageOf(name).length).toBeGreaterThan(0);
    }
  });

  it("the host launcher is one command, reachable as `run` and as `guild-run`", () => {
    expect(ALIASES["run"]).toBe("guild-run");
    expect(resolveCommand("run")).toBe("guild-run");
    expect(resolveCommand("guild-run")).toBe("guild-run");
    expect(resolveCommand("no-such-command")).toBeNull();
  });
});

describe("guild · help", () => {
  it("`guild --help` lists every command with its synopsis and exits 0", () => {
    const r = viaGuild(["--help"], scratch);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(helpText());
    for (const name of Object.keys(COMMANDS)) expect(r.stdout).toContain(`\n  ${name} `);
    expect(r.stdout).toContain("run -> guild-run");
  });

  it("no command at all prints the list and exits 2; an unknown one says so", () => {
    expect(viaGuild([], scratch).status).toBe(2);
    const r = viaGuild(["classify-intak"], scratch);
    expect(r.status).toBe(2);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain("unknown command 'classify-intak'");
    expect(r.stderr).toContain("classify-intake");
  });
});

describe("guild · a command and its old path are the same program", () => {
  it("every command's --help is byte-identical through guild and through its own file", () => {
    const differing: string[] = [];
    for (const name of Object.keys(COMMANDS).sort()) {
      // The two hook-folder tools read no --help flag; their real run is compared below.
      if (!COMMANDS[name]!.script.startsWith("runtime/scripts/")) continue;
      const a = direct(name, ["--help"], scratch);
      const b = viaGuild([name, "--help"], scratch);
      if (a.status !== b.status || a.stdout !== b.stdout || a.stderr !== b.stderr) differing.push(name);
    }
    expect(differing).toEqual([]);
  }, 300_000);

  it("a real run gives the same output and exit code, including a failing one", () => {
    const cases: Array<[string, string[]]> = [
      ["classify-intake", ["fix", "the", "typo", "in", "the", "readme"]],
      ["workspace-detect", ["--cwd", scratch]],
      ["score-tier", []],
    ];
    for (const [name, args] of cases) {
      const a = direct(name, args, scratch);
      const b = viaGuild([name, ...args], scratch);
      expect({ name, status: b.status, stdout: b.stdout }).toEqual({ name, status: a.status, stdout: a.stdout });
    }
  }, 120_000);

  it("the alias runs the same program as the name it stands for", () => {
    const a = viaGuild(["guild-run", "--help"], scratch);
    const b = viaGuild(["run", "--help"], scratch);
    expect(b).toEqual(a);
    expect(a.status).toBe(0);
  });
});

/** A session token for the root at `dir`, issued the way a host without hooks gets one. */
function sessionToken(dir: string): string {
  const r = viaGuild(["run", "ensure", "--cwd", dir], dir);
  expect(r.status).toBe(0);
  return (JSON.parse(r.stdout) as { token: string }).token;
}

describe("guild · authority", () => {
  function sessionRoot(name: string): string {
    const dir = path.join(scratch, name);
    fs.mkdirSync(path.join(dir, ".guild"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "kind: project\nid: cli-auth\n");
    return dir;
  }

  it("a command that accepts only a session token is refused without one, and with an unknown one", () => {
    const dir = sessionRoot("auth-a");
    for (const args of [["trace-summarize", "--cwd", dir], ["run-trace", "skipped"], ["trace-summarize", "--cwd", dir, "--session", `gst_${"D".repeat(43)}`]]) {
      const r = viaGuild(args, dir);
      expect({ args, status: r.status }).toEqual({ args, status: 3 });
      expect(r.stderr).toContain("refused");
    }
  });

  it("with a valid token the command runs as its own file does", () => {
    const dir = sessionRoot("auth-b");
    const token = sessionToken(dir);
    const a = direct("trace-summarize", ["--cwd", dir], dir);
    const b = viaGuild(["trace-summarize", "--cwd", dir, "--session", token], dir);
    expect({ status: b.status, stdout: b.stdout }).toEqual({ status: a.status, stdout: a.stdout });
  });

  it("an operator command runs at a terminal and is refused inside a session's shell unless a token is given", () => {
    const dir = sessionRoot("auth-c");
    expect(viaGuild(["run-lock", "inspect", dir], dir).status).toBe(0);
    expect(viaGuild(["run-lock", "inspect", dir], dir, { CLAUDECODE: "1" }).status).toBe(3);
    expect(viaGuild(["run-lock", "inspect", dir, "--session", sessionToken(dir)], dir, { CLAUDECODE: "1" }).status).toBe(0);
  });

  it("a read-only command needs nothing; an assignment command needs a worker", () => {
    expect(viaGuild(["score-tier"], scratch, { CLAUDECODE: "1" }).status).not.toBe(3);
    expect(viaGuild(["task-cell-ack", "--help"], scratch).status).not.toBe(3);
    expect(viaGuild(["task-cell-ack"], scratch).status).toBe(3);
    // A worker must present a live assignment; a path that is not one is refused.
    expect(viaGuild(["task-cell-ack"], scratch, { GUILD_TASK_CELL_INSTANCE_ID: "i-1" }).status).toBe(3);
    expect(viaGuild(["task-cell-ack", "--assignment", path.join(scratch, "nope.json")], scratch, { GUILD_TASK_CELL_INSTANCE_ID: "i-1" }).status).toBe(3);
  });

  it("every verb override names known authorities", () => {
    for (const row of Object.values(COMMANDS)) for (const list of Object.values(row.verbs ?? {})) for (const a of list) expect(AUTHORITIES).toContain(a);
    expect(COMMANDS["guild-run"]?.verbs?.["ensure"]).toEqual(["bootstrap"]);
  });
});

describe("guild · library bundles are reached through their real callers", () => {
  function root(name: string, marked: boolean): string {
    const dir = path.join(scratch, name);
    fs.mkdirSync(path.join(dir, ".guild", "wiki"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "kind: project\nid: cli-test\n");
    if (marked) fs.writeFileSync(path.join(dir, ".guild", "storage-layout.json"), JSON.stringify({ storage_layout_version: 2 }) + "\n");
    return dir;
  }

  it("a layout upgrade loads the upgrade chain from beside the command", () => {
    const a = root("upgrade-a", false);
    const b = root("upgrade-b", false);
    const viaOld = direct("ensure-storage-layout", [`--cwd=${a}`, "--print"], a);
    const viaNew = viaGuild(["ensure-storage-layout", `--cwd=${b}`, "--print", "--session", sessionToken(b)], b);
    expect(viaNew.status).toBe(viaOld.status);
    const state = (out: string) => (JSON.parse(out) as { state: string; upgrade?: { state: string } });
    expect(state(viaNew.stdout).state).toBe(state(viaOld.stdout).state);
    expect(state(viaNew.stdout).upgrade?.state).toBe(state(viaOld.stdout).upgrade?.state as string);
    // The chain really ran: both roots now carry the layout marker.
    expect(fs.existsSync(path.join(a, ".guild", "storage-layout.json"))).toBe(true);
    expect(fs.existsSync(path.join(b, ".guild", "storage-layout.json"))).toBe(true);
  });

  it("a config command loads its lazy domain chunk", () => {
    const dir = root("config", true);
    const a = direct("config-cmd", ["show", "--cwd", dir], dir);
    const b = viaGuild(["config-cmd", "show", "--cwd", dir, "--session", sessionToken(dir)], dir);
    expect({ status: b.status, stdout: b.stdout }).toEqual({ status: a.status, stdout: a.stdout });
    expect(a.stdout.length).toBeGreaterThan(0);
  });

  it("a capability profile command loads the profile evidence library", () => {
    const dir = root("capability", true);
    const a = direct("capability-profile", ["hash-tree", "--cwd", dir, "--json"], dir);
    const b = viaGuild(["capability-profile", "hash-tree", "--cwd", dir, "--json", "--session", sessionToken(dir)], dir);
    expect({ status: b.status, stdout: b.stdout }).toEqual({ status: a.status, stdout: a.stdout });
  });
});

describe("guild · under Bun", () => {
  it("gives the same output and exit code as under Node", () => {
    if (!HAS_BUN) return;
    for (const args of [["--help"], ["classify-intake", "fix", "the", "typo"], ["no-such-command"], ["score-tier"]]) {
      const node = viaGuild(args, scratch);
      const bun = viaGuild(args, scratch, { GUILD_HOOK_RUNTIME: "bun" });
      expect({ args, status: bun.status, stdout: bun.stdout }).toEqual({ args, status: node.status, stdout: node.stdout });
    }
  });
});
