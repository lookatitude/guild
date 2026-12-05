/**
 * The intake gate through the shipped hook launcher and the guild CLI: the
 * first prompt opens a session run with a class suggestion and the intake
 * block on each host whose prompt-submit pair is verified; a phase command
 * started with the session token starts a full run that continues the session
 * run; writing tool calls in a session run trigger the lifecycle gate at its
 * threshold; session end parks the run, writing no memory, or finishes the
 * session's full run when its journal ends at the end node.
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { pairLevel } from "../../src/adapters/host-evidence";
import { END_NODE_ID, classifyWorkClass, loadClassGraph, readWorkflowCursor } from "../../src/domains/lifecycle";
import { runWorkLoop } from "../../scripts/work-loop";
import { INTAKE_LIST_LIMIT, renderIntakeBlock } from "../../src/domains/lifecycle/session-intake";
import { HOOK_HOSTS, HOOK_HOST_REGISTRY_ID, type HookHost } from "../../src/runtime/hooks/hosts";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..");
const LAUNCHER = path.join(PLUGIN_ROOT, "hooks", "guild-hook.sh");
const GUILD = path.join(PLUGIN_ROOT, "bin", "guild");
const TOKEN_RE = /gst_[A-Za-z0-9_-]{43}/;
const RUN_RE = /run: (run-[A-Za-z0-9._-]+)/;
const THRESHOLD = 3;

let scratch = "";
let root = "";
let stateHome = "";

function env(extra: Record<string, string> = {}): Record<string, string> {
  return {
    PATH: process.env["PATH"] ?? "",
    HOME: path.join(scratch, "home"),
    TMPDIR: scratch,
    CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT,
    GUILD_PLUGIN_ROOT: PLUGIN_ROOT,
    GUILD_HOOK_RUNTIME: "node",
    GUILD_UPDATE_CHECK: "off",
    GUILD_STATE_HOME: stateHome,
    ...extra,
  };
}

function hook(event: string, payload: Record<string, unknown>, host?: HookHost) {
  const args = host === undefined ? [LAUNCHER, event] : [LAUNCHER, event, "--host", host];
  const r = spawnSync("sh", args, { cwd: root, input: JSON.stringify({ hook_event_name: event, cwd: root, ...payload }), encoding: "utf8", env: env(), timeout: 60_000 });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function guild(args: string[], input = "") {
  const r = spawnSync("sh", [GUILD, ...args], { cwd: root, input, encoding: "utf8", env: env({ CLAUDECODE: "1" }), timeout: 60_000 });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

const runsDir = (): string => path.join(root, ".guild", "runs");
const runs = (): string[] => fs.readdirSync(runsDir()).filter((n) => n.startsWith("run-")).sort();
const runFile = (id: string, f: string): string => path.join(runsDir(), id, f);
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;
const closeStatus = (id: string): string | null => (fs.existsSync(runFile(id, "provenance.json")) ? readJson<{ status: string }>(runFile(id, "provenance.json")).status : null);

/** The session file, under the hook host's folder, that names `runId`. */
function sessionRecord(host: string, runId: string): Record<string, unknown> | undefined {
  const re = new RegExp(`/sessions/${host}/[a-f0-9]{64}\\.json$`);
  const walk = (d: string): string[] =>
    fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : [];
  for (const f of walk(stateHome).filter((p) => re.test(p))) {
    const rec = readJson<Record<string, unknown>>(f);
    if (rec["run_id"] === runId) return rec;
  }
  return undefined;
}

/** Open a session with its first prompt; returns the session run and its token. */
function open(session: string, prompt: string): { runId: string; token: string; stdout: string } {
  const r = hook("UserPromptSubmit", { session_id: session, prompt });
  expect(r.status).toBe(0);
  return { runId: (RUN_RE.exec(r.stdout) ?? [])[1] as string, token: (TOKEN_RE.exec(r.stdout) ?? [""])[0], stdout: r.stdout };
}

function writeInitiative(id: string, ageDays: number): void {
  const dir = path.join(root, ".guild", "initiatives", "active", id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "initiative.yaml");
  fs.writeFileSync(file, `id: ${id}\nstatus: active\n`);
  const t = new Date(Date.now() - ageDays * 86_400_000);
  fs.utimesSync(file, t, t);
}

beforeAll(() => {
  scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-intake-gate-")));
  fs.mkdirSync(path.join(scratch, "home"));
  root = path.join(scratch, "project");
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  fs.mkdirSync(path.join(root, ".git"));
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "kind: project\nid: intake-gate\n");
  fs.writeFileSync(path.join(root, ".guild", "settings.json"), JSON.stringify({ defaults: { lifecycle_gate: { adhoc_activity_threshold: THRESHOLD } } }));
  stateHome = path.join(scratch, "state");
});
afterAll(() => fs.rmSync(scratch, { recursive: true, force: true }));

/** First-prompt payloads, per hook host. Every host with a verified prompt-submit pair needs one. */
const FIRST_PROMPT: Partial<Record<HookHost, (session: string, prompt: string) => Record<string, unknown>>> = {
  claude: (session, prompt) => ({ session_id: session, prompt }),
  codex: (session, prompt) => ({ session_id: session, prompt, turn_id: "turn-1", model: "gpt-5" }),
};
const verifiedHosts = HOOK_HOSTS.filter((h) => pairLevel(HOOK_HOST_REGISTRY_ID[h], "UserPromptSubmit:context") === "verified");

describe("the first prompt", () => {
  it("yields a session run and the intake block on each host whose prompt-submit pair is verified", () => {
    // A parked run from an earlier session, and one active and one dormant initiative.
    const earlier = open("earlier-1", "hello");
    expect(hook("SessionEnd", { session_id: "earlier-1", reason: "exit" }).status).toBe(0);
    expect(closeStatus(earlier.runId)).toBe("resumable");
    writeInitiative("checkout-revamp", 2);
    writeInitiative("old-migration", 90);

    expect(verifiedHosts.length).toBeGreaterThan(0);
    for (const host of verifiedHosts) {
      const payload = FIRST_PROMPT[host];
      expect({ host, fixture: payload !== undefined }).toEqual({ host, fixture: true });
      const prompt = "the login test fails with a stack trace, debug it";
      // The session starts (its sweep brings the run index up to date), then the first prompt.
      expect(hook("SessionStart", { session_id: `first-${host}`, source: "startup" }, host).status).toBe(0);
      const before = runs();
      const r = hook("UserPromptSubmit", payload!(`first-${host}`, prompt), host);
      expect(r.status).toBe(0);
      const added = runs().filter((id) => !before.includes(id));
      expect(added).toHaveLength(1);
      const runId = added[0] as string;
      expect(r.stdout).toContain("<guild-session>");
      expect(r.stdout).toContain(`run: ${runId}`);
      expect(r.stdout).toMatch(TOKEN_RE);
      const expected = classifyWorkClass(prompt).class;
      expect(r.stdout).toContain(`suggested class: ${expected}`);
      expect(readJson<{ class: string; run_id: string }>(runFile(runId, "intake.json"))).toMatchObject({ class: expected, run_id: runId });
      expect(r.stdout).toContain(`- ${earlier.runId} (parked)`);
      expect(r.stdout).toContain("A parked run continues with: guild run continue <run> --session <token>");
      expect(r.stdout).toContain("active initiatives: checkout-revamp");
      expect(r.stdout).toContain("dormant initiatives: old-migration");
      expect(sessionRecord(host, runId)).toMatchObject({ state: "ready", run_id: runId });
    }
  }, 120_000);

  it("on a host whose prompt-submit pair is only observed, opens the session run but delivers no block", () => {
    const host = HOOK_HOSTS.find((h) => !verifiedHosts.includes(h) && FIRST_PROMPT[h] !== undefined) as HookHost;
    expect(host).toBeDefined();
    const before = runs();
    const r = hook("UserPromptSubmit", FIRST_PROMPT[host]!(`observe-${host}`, "what does this repo do?"), host);
    expect(r.status).toBe(0);
    expect(runs().filter((id) => !before.includes(id))).toHaveLength(1);
    expect(r.stdout).not.toContain("<guild-session>");
    expect(r.stdout).not.toMatch(TOKEN_RE);
  }, 60_000);
});

describe("a plain question", () => {
  it("yields a session run with a class suggestion of other, no cursor and no full-run start", () => {
    const before = runs();
    const q = open("plain-q", "what does this repo do?");
    expect(runs().filter((id) => !before.includes(id))).toEqual([q.runId]);
    expect(q.stdout).toContain("suggested class: other");
    expect(readJson<{ class: string }>(runFile(q.runId, "intake.json")).class).toBe("other");
    expect(fs.existsSync(runFile(q.runId, "workflow-cursor.json"))).toBe(false);
    const manifest = fs.readFileSync(runFile(q.runId, "run.yaml"), "utf8");
    expect(manifest).toMatch(/command: "?\/guild:session"?/);
    expect(manifest).toMatch(/run_class: "?lightweight"?/);
  }, 60_000);

  it("a second prompt in the same session appends to the same run", () => {
    const s = open("plain-2", "what does this repo do?");
    const before = runs();
    const again = hook("UserPromptSubmit", { session_id: "plain-2", prompt: "and where are the tests?" });
    expect(again.status).toBe(0);
    expect(again.stdout).not.toMatch(TOKEN_RE);
    expect(runs()).toEqual(before);
    expect(sessionRecord("claude", s.runId)).toMatchObject({ state: "ready", run_id: s.runId });
  }, 60_000);
});

describe("a Guild phase command in a session", () => {
  it("starts a full run whose meta file names the session run, moves the session to it and closes the session run", () => {
    const s = open("phase-1", "plan the checkout revamp");
    const started = guild(["run-trace", "start", "--session", s.token, "--command=/guild:plan", "--phase=plan"]);
    expect(started.stderr).not.toContain("refused");
    expect(started.status).toBe(0);
    const fullRun = started.stdout.trim().split("\n").pop() as string;
    expect(fullRun).toMatch(/^run-/);
    expect(fullRun).not.toBe(s.runId);
    expect(readJson<{ continues?: string }>(runFile(fullRun, "run-meta.json")).continues).toBe(s.runId);
    expect(sessionRecord("claude", fullRun)).toMatchObject({ state: "ready", run_id: fullRun });
    expect(closeStatus(s.runId)).toBe("closed");
    // The token now acts for the full run.
    const ensured = guild(["run", "ensure", "--session", s.token]);
    expect(ensured.status).toBe(0);
    expect((JSON.parse(ensured.stdout) as { run_id: string }).run_id).toBe(fullRun);
  }, 120_000);

  it("when the session run's close is refused, the session still names the full run", () => {
    const s = open("phase-2", "plan the search rewrite");
    // Work in flight in the session run: its close is refused.
    fs.writeFileSync(runFile(s.runId, "run-state.json"), JSON.stringify({ schema_version: "guild.run_state.v1", lanes: { "lane-a": { status: "in_progress" } } }));
    const started = guild(["run-trace", "start", "--session", s.token, "--command=/guild:plan", "--phase=plan"]);
    expect(started.status).toBe(0);
    const fullRun = started.stdout.trim().split("\n").pop() as string;
    expect(started.stderr).toContain(`continues session run ${s.runId} (left open for the sweep`);
    expect(closeStatus(s.runId)).toBeNull();
    expect(readJson<{ continues?: string }>(runFile(fullRun, "run-meta.json")).continues).toBe(s.runId);
    expect(sessionRecord("claude", fullRun)).toMatchObject({ state: "ready", run_id: fullRun });
  }, 120_000);

  it("an unknown token is refused and starts nothing", () => {
    const before = runs();
    const r = guild(["run-trace", "start", "--session", `gst_${"D".repeat(43)}`, "--command=/guild:plan", "--phase=plan"]);
    expect(r.status).not.toBe(0);
    expect(runs()).toEqual(before);
  }, 60_000);
});

describe("the lifecycle gate in a session run", () => {
  const edit = (session: string, i: number) =>
    hook("PostToolUse", {
      session_id: session,
      tool_name: "Edit",
      tool_use_id: `${session}-t${i}`,
      tool_input: { file_path: path.join(root, `f${i}.txt`), old_string: "a", new_string: "b" },
      tool_response: { success: true },
    });

  it("writing tool calls trigger the gate at its threshold, and not below it", () => {
    const s = open("gate-1", "tweak the readme");
    for (let i = 1; i < THRESHOLD; i++) expect(edit("gate-1", i).status).toBe(0);
    const below = hook("UserPromptSubmit", { session_id: "gate-1", prompt: "keep going" });
    expect(below.stdout).not.toContain("LIFECYCLE GATE");
    // Reads do not count.
    hook("PostToolUse", { session_id: "gate-1", tool_name: "Read", tool_use_id: "gate-1-r", tool_input: { file_path: path.join(root, "f1.txt") }, tool_response: { success: true } });
    expect(hook("UserPromptSubmit", { session_id: "gate-1", prompt: "more" }).stdout).not.toContain("LIFECYCLE GATE");
    expect(edit("gate-1", THRESHOLD).status).toBe(0);
    const at = hook("UserPromptSubmit", { session_id: "gate-1", prompt: "and the next one" });
    expect(at.stdout).toContain(`[GUILD LIFECYCLE GATE] session run ${s.runId} has made ${THRESHOLD} writing tool calls (threshold ${THRESHOLD})`);
    expect(JSON.parse(at.stdout.slice(at.stdout.indexOf("{"))) as { decision: string }).toMatchObject({ decision: "block" });
  }, 120_000);
});

describe("session end", () => {
  it("parks the session run as resumable and writes no memory", () => {
    const s = open("end-1", "hi");
    const ended = hook("SessionEnd", { session_id: "end-1", reason: "exit" });
    expect(ended.status).toBe(0);
    expect(closeStatus(s.runId)).toBe("resumable");
    expect(fs.existsSync(path.join(root, ".guild", "memory", "summaries", `${s.runId}.md`))).toBe(false);
    expect(guild(["run", "ensure", "--session", s.token]).status).toBe(3);
  }, 60_000);

  it("finishes the session's full run with status closed when its journal ends at the end node", () => {
    const s = open("end-2", "fix the flaky retry test");
    const started = guild(["run-trace", "start", "--session", s.token, "--command=/guild:guild", "--phase=plan"]);
    expect(started.status).toBe(0);
    const fullRun = started.stdout.trim().split("\n").pop() as string;
    const loop = (...argv: string[]) => runWorkLoop([...argv, "--cwd", root]) as { code: number };
    expect(loop("bind", "--run-id", fullRun, "--class", "debug", "--source", "typed_verb").code).toBe(0);
    // Entry to harvest along next/skip edges, then complete.
    const g = loadClassGraph("debug", { cwd: root }).graph;
    const prev = new Map<string, { node: string; outcome: string }>();
    const queue = [g.entry!];
    while (queue.length > 0 && !prev.has("harvest")) {
      const at = queue.shift()!;
      for (const e of g.edges ?? []) {
        if (e.from !== at || typeof e.to !== "string" || !["next", "skip"].includes(e.on) || prev.has(e.to) || e.to === g.entry) continue;
        prev.set(e.to, { node: at, outcome: e.on });
        queue.push(e.to);
      }
    }
    const steps: Array<{ node: string; outcome: string }> = [];
    for (let n = "harvest"; prev.has(n); n = prev.get(n)!.node) steps.unshift(prev.get(n)!);
    for (const step of [...steps, { node: "harvest", outcome: "complete" }]) {
      expect(loop("route", "--run-id", fullRun, "--decision", JSON.stringify({ run_id: fullRun, node_id: step.node, outcome: step.outcome })).code).toBe(0);
    }
    expect(readWorkflowCursor(path.join(runsDir(), fullRun))?.node_id).toBe(END_NODE_ID);
    expect(hook("SessionEnd", { session_id: "end-2", reason: "exit" }).status).toBe(0);
    expect(closeStatus(fullRun)).toBe("closed");
    expect(fs.existsSync(path.join(root, ".guild", "memory", "summaries", `${fullRun}.md`))).toBe(true);
  }, 120_000);
});

describe("the intake block's size", () => {
  it("lists at most five runs and five ids per initiative list, and stays within the hook's 2048-byte budget", () => {
    const id = (p: string, i: number) => `${p}-${"x".repeat(40)}-${i}`;
    const initiatives = Array.from({ length: 16 }, (_, i) => ({ id: id("init", i), state: i < 8 ? ("active" as const) : ("dormant" as const), last_activity_ms: 0 }));
    const runs = Array.from({ length: 8 }, (_, i) => ({ run_id: `run-20261205-000000-${"y".repeat(40)}-${i}`, state: "parked" as const }));
    const block = renderIntakeBlock({ run_id: "run-20261205-000000-session", token: `gst_${"z".repeat(43)}`, suggestion: "other", initiatives, runs });
    expect(INTAKE_LIST_LIMIT).toBe(5);
    expect(block.split("\n").filter((l) => l.startsWith("- run-"))).toHaveLength(5);
    expect(block).toContain("- and 3 more");
    expect(block).toContain(`${id("init", 4)} and 3 more`);
    expect(block).toContain(`${id("init", 12)} and 3 more`);
    expect(block).not.toContain(id("init", 7));
    expect(Buffer.byteLength(block + "\n")).toBeLessThanOrEqual(2048);
  });
});
