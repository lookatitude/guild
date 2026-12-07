/**
 * The session's run through the shipped hook launcher, with no Guild
 * environment variables: the first prompt yields a complete session run, a
 * ready session file and a token; later telemetry writes into that run; the
 * token never reaches a run file, trace or log; compaction issues a
 * replacement that writes to the same run; a worker does nothing; and a
 * session command takes the token, without which it is refused.
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..");
const LAUNCHER = path.join(PLUGIN_ROOT, "hooks", "guild-hook.sh");
const GUILD = path.join(PLUGIN_ROOT, "bin", "guild");
const TOKEN_RE = /gst_[A-Za-z0-9_-]{43}/;

let scratch = "";
let root = "";
let stateHome = "";

function env(runtime: "node" | "bun", extra: Record<string, string> = {}): Record<string, string> {
  return {
    PATH: process.env["PATH"] ?? "",
    HOME: path.join(scratch, "home"),
    TMPDIR: scratch,
    CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT,
    GUILD_PLUGIN_ROOT: PLUGIN_ROOT,
    GUILD_HOOK_RUNTIME: runtime,
    GUILD_UPDATE_CHECK: "off",
    GUILD_STATE_HOME: stateHome,
    ...extra,
  };
}

function hook(event: string, payload: Record<string, unknown>, runtime: "node" | "bun" = "node", extra: Record<string, string> = {}) {
  const r = spawnSync("sh", [LAUNCHER, event], { cwd: root, input: JSON.stringify({ hook_event_name: event, cwd: root, ...payload }), encoding: "utf8", env: env(runtime, extra), timeout: 60_000 });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function guild(args: string[], input = "") {
  const r = spawnSync("sh", [GUILD, ...args], { cwd: root, input, encoding: "utf8", env: env("node", { CLAUDECODE: "1" }), timeout: 60_000 });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(p);
    }
  };
  walk(dir);
  return out;
}

const containing = (dir: string, needle: string): string[] => filesUnder(dir).filter((f) => fs.readFileSync(f, "utf8").includes(needle));
const runs = (): string[] => fs.readdirSync(path.join(root, ".guild", "runs")).filter((n) => n.startsWith("run-"));

beforeAll(() => {
  scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-session-hook-")));
  fs.mkdirSync(path.join(scratch, "home"));
  root = path.join(scratch, "project");
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  fs.mkdirSync(path.join(root, ".git"));
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "kind: project\nid: session-hook\n");
  stateHome = path.join(scratch, "state");
});
afterAll(() => fs.rmSync(scratch, { recursive: true, force: true }));

describe("a plain session", () => {
  let runId = "";
  let token = "";

  it("first prompt: a complete session run, a ready session file, and the token in the context block", () => {
    const r = hook("UserPromptSubmit", { session_id: "plain-1", prompt: "what does this repo do?" });
    expect(r.status).toBe(0);
    const out = r.stdout;
    expect(out).toContain("<guild-session>");
    token = (TOKEN_RE.exec(out) ?? [""])[0];
    expect(token).not.toBe("");
    expect(runs()).toHaveLength(1);
    runId = runs()[0] as string;
    expect(out).toContain(runId);
    for (const f of ["binding.json", "run.yaml", "session-context.json"]) expect(fs.existsSync(path.join(root, ".guild", "runs", runId, f))).toBe(true);
    const sessionFiles = filesUnder(stateHome).filter((f) => /\/sessions\/claude\/[a-f0-9]{64}\.json$/.test(f));
    expect(sessionFiles).toHaveLength(1);
    const record = JSON.parse(fs.readFileSync(sessionFiles[0] as string, "utf8")) as Record<string, unknown>;
    expect(record).toMatchObject({ state: "ready", run_id: runId });
    expect(JSON.stringify(record)).not.toMatch(/rb-[a-f0-9]{32}/);
  }, 60_000);

  it("a second prompt appends to the same run and shows no new token", () => {
    const r = hook("UserPromptSubmit", { session_id: "plain-1", prompt: "and the tests?" }, "bun");
    expect(r.stdout).not.toMatch(TOKEN_RE);
    expect(runs()).toEqual([runId]);
  }, 60_000);

  it("a later telemetry write succeeds with no Guild environment variables, and the token is replaced in it", () => {
    const r = hook("PostToolUse", {
      session_id: "plain-1",
      tool_name: "Bash",
      tool_input: { command: `guild run ensure --session ${token}` },
      tool_response: { stdout: `{"run_id":"${runId}","token":"${token}"}`, success: true },
    });
    expect(r.status).toBe(0);
    const runDir = path.join(root, ".guild", "runs", runId);
    const telemetry = ["events.ndjson", path.join("logs", "v1.4-events.jsonl")].filter((f) => fs.existsSync(path.join(runDir, f)));
    expect(telemetry.length).toBeGreaterThan(0);
    expect(fs.readFileSync(path.join(runDir, "events.ndjson"), "utf8")).toContain("PostToolUse");
    expect(containing(path.join(root, ".guild"), token)).toEqual([]);
    expect(containing(stateHome, token)).toEqual([]);
  }, 60_000);

  it("a session command with the token writes to the session's run; without, unknown, or closed, it is refused", () => {
    const ok = guild(["run-trace", "skipped", "--session", token], "[]");
    expect(ok.status).toBe(0);
    expect(ok.stdout.trim()).toBe(path.join(root, ".guild", "runs", runId, "learn", "skipped-files.json"));
    expect(guild(["run-trace", "skipped"], "[]").status).toBe(3);
    expect(guild(["run-trace", "skipped", "--session", `gst_${"B".repeat(43)}`], "[]").status).toBe(3);
    expect(guild(["mark-lane-dead", path.join(root, ".guild", "runs", runId), "lane-a", "--attempts", "1"]).status).toBe(3);
  }, 60_000);

  it("after compaction the model receives a replacement token that writes to the same run", () => {
    const r = hook("SessionStart", { session_id: "plain-1", source: "compact" });
    const replacement = (TOKEN_RE.exec(r.stdout) ?? [""])[0];
    expect(replacement).not.toBe("");
    expect(replacement).not.toBe(token);
    expect(r.stdout).toContain(runId);
    const ensured = guild(["run", "ensure", "--session", replacement]);
    expect(ensured.status).toBe(0);
    expect((JSON.parse(ensured.stdout) as { run_id: string; token?: string }).run_id).toBe(runId);
    expect((JSON.parse(ensured.stdout) as { token?: string }).token).toBeUndefined();
    // The original still works until the following replacement.
    expect(guild(["run", "ensure", "--session", token]).status).toBe(0);
    hook("SessionStart", { session_id: "plain-1", source: "resume" });
    expect(guild(["run", "ensure", "--session", token]).status).toBe(3);
    expect(guild(["run", "ensure", "--session", replacement]).status).toBe(0);
  }, 60_000);

  it("parking the run through the token refuses the token afterwards, and the closed session's token is refused", () => {
    const fresh = hook("SessionStart", { session_id: "plain-1", source: "resume" });
    const t = (TOKEN_RE.exec(fresh.stdout) ?? [""])[0];
    const closed = guild(["run", "close", "--session", t]);
    expect(closed.status).toBe(0);
    expect(fs.existsSync(path.join(root, ".guild", "runs", runId, "provenance.json"))).toBe(true);
    expect(guild(["run-trace", "skipped", "--session", t], "[]").status).toBe(3);
    // The next prompt starts a new run for the session.
    const next = hook("UserPromptSubmit", { session_id: "plain-1", prompt: "new topic" });
    expect(next.stdout).toMatch(TOKEN_RE);
    expect(runs()).toHaveLength(2);
  }, 60_000);
});

describe("workers and run ensure", () => {
  it("each worker variable alone disables the session path", () => {
    for (const k of ["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"]) {
      const before = runs().length;
      const r = hook("UserPromptSubmit", { session_id: `worker-${k}`, prompt: "hi" }, "node", { [k]: "t1" });
      expect(r.stdout).not.toMatch(TOKEN_RE);
      expect(runs().length).toBe(before);
    }
  }, 60_000);

  it("two callers without a session key get two tokens and two runs", () => {
    const a = guild(["run", "ensure"]);
    const b = guild(["run", "ensure"]);
    const pa = JSON.parse(a.stdout) as { run_id: string; token: string };
    const pb = JSON.parse(b.stdout) as { run_id: string; token: string };
    expect(pa.token).not.toBe(pb.token);
    expect(pa.run_id).not.toBe(pb.run_id);
    const again = JSON.parse(guild(["run", "ensure", "--session", pa.token]).stdout) as { run_id: string; token?: string; parked: string[] };
    expect(again.run_id).toBe(pa.run_id);
    expect(again.token).toBeUndefined();
    expect(again.parked).toEqual([]);
    expect(guild(["run", "ensure", "--session", `gst_${"C".repeat(43)}`]).status).toBe(3);
  }, 60_000);
});

describe("session start and session end", () => {
  const backdate = (dir: string, ms: number): void => {
    const t = new Date(Date.now() - ms);
    for (const f of filesUnder(dir)) fs.utimesSync(f, t, t);
  };
  const closeStatus = (id: string): string | null => {
    const p = path.join(root, ".guild", "runs", id, "provenance.json");
    return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, "utf8")) as { status: string }).status : null;
  };

  it("session start parks an idle run of another session and never this session's own", () => {
    const idle = hook("UserPromptSubmit", { session_id: "idle-1", prompt: "hi" });
    const idleRun = (/run: (run-[A-Za-z0-9._-]+)/.exec(idle.stdout) ?? [])[1] as string;
    const own = hook("UserPromptSubmit", { session_id: "own-1", prompt: "hi" });
    const ownRun = (/run: (run-[A-Za-z0-9._-]+)/.exec(own.stdout) ?? [])[1] as string;
    backdate(path.join(root, ".guild", "runs", idleRun), 3 * 60 * 60_000);
    backdate(path.join(root, ".guild", "runs", ownRun), 3 * 60 * 60_000);
    expect(hook("SessionStart", { session_id: "own-1", source: "resume" }).status).toBe(0);
    expect(closeStatus(idleRun)).toBe("resumable");
    expect(closeStatus(ownRun)).toBeNull();
  }, 60_000);

  it("session end parks the session's run as resumable and closes the session", () => {
    const r = hook("UserPromptSubmit", { session_id: "end-1", prompt: "hi" });
    const runId = (/run: (run-[A-Za-z0-9._-]+)/.exec(r.stdout) ?? [])[1] as string;
    const token = (TOKEN_RE.exec(r.stdout) ?? [""])[0];
    const ended = hook("SessionEnd", { session_id: "end-1", reason: "exit" });
    expect(ended.status).toBe(0);
    expect(closeStatus(runId)).toBe("resumable");
    expect(guild(["run", "ensure", "--session", token]).status).toBe(3);
  }, 60_000);
});
