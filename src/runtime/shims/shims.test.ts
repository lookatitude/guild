/**
 * The compiled Pi extension, OpenCode, Cline and Amp plugins, driven through
 * fake host APIs shaped as pi 0.80.10, opencode 2.4.1, cline 3.0.76 and the Amp
 * plugin API call them (evidence/host-proofs/).
 * Each event really spawns hooks/dist/guild-hook-entry.js.
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { hookRuntimes, isObserveLine } from "./hook-child";

const DIST = path.resolve(__dirname, "..", "..", "..", "hooks", "dist");
const T = 60_000;

type Handler = (event: Record<string, unknown>, ctx?: Record<string, unknown>) => Promise<unknown> | unknown;

let dir = "";
const saved: Record<string, string | undefined> = {};

function setEnv(key: string, value: string | undefined): void {
  if (!(key in saved)) saved[key] = process.env[key];
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-shims-"));
  fs.mkdirSync(path.join(dir, ".guild", "wiki"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "kind: project\n");
  // The test runner may be Bun; the entry runs under the same binary.
  setEnv("GUILD_NODE", process.execPath);
  setEnv("GUILD_LANE_ID", "lane-1");
});

afterAll(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

function loadPi(): Map<string, Handler> {
  const handlers = new Map<string, Handler>();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const factory = require(path.join(DIST, "pi-extension.js")) as (pi: { on(e: string, h: Handler): void }) => void;
  factory({ on: (e, h) => void handlers.set(e, h) });
  return handlers;
}

async function loadOpenCode(): Promise<{ tool: Map<string, Handler>; session: Map<string, Handler> }> {
  const tool = new Map<string, Handler>();
  const session = new Map<string, Handler>();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const plugin = require(path.join(DIST, "opencode-plugin.js")) as { id: string; setup(ctx: unknown): Promise<void> };
  expect(plugin.id).toBe("guild");
  await plugin.setup({
    location: { directory: dir },
    tool: { hook: (n: string, fn: Handler) => void tool.set(n, fn) },
    session: { hook: (n: string, fn: Handler) => void session.set(n, fn) },
  });
  return { tool, session };
}

const piCtx = () => ({ cwd: dir, hasUI: false, sessionManager: { getSessionId: () => "pi-session-1" } });

describe("Pi extension", () => {
  test("registers the seven Pi events Guild maps", () => {
    expect([...loadPi().keys()].sort()).toEqual(["agent_end", "before_agent_start", "session_before_compact", "session_shutdown", "session_start", "tool_call", "tool_result"]);
  });

  test("a lane worker's wiki write is blocked; another write passes", async () => {
    const pi = loadPi();
    const call = pi.get("tool_call")!;
    const blocked = (await call({ toolName: "bash", toolCallId: "c1", input: { command: "echo x > .guild/wiki/p.md" } }, piCtx())) as { block: boolean; reason: string };
    expect(blocked.block).toBe(true);
    expect(blocked.reason).toContain("wiki");
    expect(await call({ toolName: "write", toolCallId: "c2", input: { path: "notes/ok.txt", content: "ok" } }, piCtx())).toBeUndefined();
  }, T);

  test("SessionStart context reaches the model with the first prompt, once", async () => {
    const pi = loadPi();
    await pi.get("session_start")!({ reason: "startup" }, piCtx());
    const first = (await pi.get("before_agent_start")!({ prompt: "hi" }, piCtx())) as { message: { content: string; customType: string } };
    expect(first.message.customType).toBe("guild");
    expect(first.message.content).toContain("using-guild");
    const second = (await pi.get("before_agent_start")!({ prompt: "again" }, piCtx())) as { message?: { content: string } } | undefined;
    expect(second?.message?.content ?? "").not.toContain("using-guild");
  }, T);

  test("a tool call fails closed when the hook entry cannot run", async () => {
    setEnv("GUILD_NODE", path.join(dir, "no-such-runtime"));
    try {
      const out = (await loadPi().get("tool_call")!({ toolName: "write", toolCallId: "c3", input: { path: "a", content: "b" } }, piCtx())) as { block: boolean; reason: string };
      expect(out.block).toBe(true);
      expect(out.reason).toContain("cannot run");
    } finally {
      setEnv("GUILD_NODE", process.execPath);
    }
  }, T);
});

describe("OpenCode plugin", () => {
  test("a lane worker's wiki write throws, which blocks the tool; another write passes", async () => {
    const { tool } = await loadOpenCode();
    const before = tool.get("execute.before")!;
    await expect(Promise.resolve(before({ tool: "shell", sessionID: "s1", id: "c1", input: { command: "echo x > .guild/wiki/p.md" } }))).rejects.toThrow(/wiki/);
    await expect(Promise.resolve(before({ tool: "write", sessionID: "s1", id: "c2", input: { path: "notes/ok.txt", content: "ok" } }))).resolves.toBeUndefined();
  }, T);

  test("the first prompt of a session runs SessionStart, and its context is pushed onto every model request", async () => {
    const { session } = await loadOpenCode();
    await session.get("prompt")!({ sessionID: "s2", messageID: "m1", prompt: { text: "hi", files: [] } });
    for (let i = 0; i < 2; i++) {
      const e = { sessionID: "s2", system: [] as Array<{ type: string; text: string }> };
      await session.get("context")!(e);
      expect(e.system.some((s) => s.type === "text" && s.text.includes("using-guild"))).toBe(true);
    }
    const other = { sessionID: "unknown", system: [] as unknown[] };
    await session.get("context")!(other);
    expect(other.system).toEqual([]);
  }, T);
});

type ClineHooks = Record<"beforeRun" | "beforeTool" | "afterTool" | "afterRun", (ctx: Record<string, unknown>) => Promise<unknown>>;

function loadCline(): { name: string; manifest: { capabilities: string[] }; hooks: ClineHooks } {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require(path.join(DIST, "cline-plugin.js")) as { name: string; manifest: { capabilities: string[] }; hooks: ClineHooks };
}

async function inDir<T>(fn: () => Promise<T>): Promise<T> {
  const prior = process.cwd();
  process.chdir(dir);
  try {
    return await fn();
  } finally {
    process.chdir(prior);
  }
}

const clineTool = (conversationId: string, toolName: string, input: Record<string, unknown>) => ({
  tool: { name: toolName },
  toolCall: { toolCallId: "c1", toolName, input },
  input,
  snapshot: { conversationId },
});

describe("Cline plugin", () => {
  test("is an AgentPlugin with the hooks capability", () => {
    const plugin = loadCline();
    expect(plugin.name).toBe("guild");
    expect(plugin.manifest.capabilities).toEqual(["hooks"]);
    expect(Object.keys(plugin.hooks).sort()).toEqual(["afterRun", "afterTool", "beforeRun", "beforeTool"]);
  });

  test("a lane worker's run_commands into the wiki is skipped; an editor write passes", async () => {
    const { hooks } = loadCline();
    const skipped = (await inDir(() => hooks.beforeTool(clineTool("cl-1", "run_commands", { commands: ["echo x > .guild/wiki/p.md"] })))) as { skip: boolean; reason: string };
    expect(skipped.skip).toBe(true);
    expect(skipped.reason).toContain("wiki");
    expect(await inDir(() => hooks.beforeTool(clineTool("cl-1", "editor", { path: "notes/ok.txt", new_text: "ok" })))).toBeUndefined();
  }, T);

  test("the first run of a conversation appends the SessionStart context, once", async () => {
    const { hooks } = loadCline();
    const snapshot = { conversationId: "cl-2", messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }] };
    const first = (await inDir(() => hooks.beforeRun({ snapshot }))) as { appendContext: string };
    expect(first.appendContext).toContain("using-guild");
    const second = (await inDir(() => hooks.beforeRun({ snapshot }))) as { appendContext?: string } | undefined;
    expect(second?.appendContext ?? "").not.toContain("using-guild");
  }, T);

  test("a tool call is skipped when the hook entry cannot run", async () => {
    setEnv("GUILD_NODE", path.join(dir, "no-such-runtime"));
    try {
      const out = (await inDir(() => loadCline().hooks.beforeTool(clineTool("cl-3", "editor", { path: "a", new_text: "b" })))) as { skip: boolean; reason: string };
      expect(out.skip).toBe(true);
      expect(out.reason).toContain("cannot run");
    } finally {
      setEnv("GUILD_NODE", process.execPath);
    }
  }, T);
});

function loadAmp(): Map<string, Handler> {
  const handlers = new Map<string, Handler>();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const plugin = require(path.join(DIST, "amp-plugin.js")) as (amp: { on(e: string, h: Handler): void }) => void;
  plugin({ on: (e, h) => void handlers.set(e, h) });
  return handlers;
}

describe("Amp plugin", () => {
  test("registers the five Amp events Guild maps", () => {
    expect([...loadAmp().keys()].sort()).toEqual(["agent.end", "agent.start", "session.start", "tool.call", "tool.result"]);
  });

  test("Amp's deny is documented, not verified, so a wiki write is observed and allowed", async () => {
    const out = (await inDir(async () => loadAmp().get("tool.call")!({ tool: "Bash", toolUseId: "t1", input: { cmd: "echo x > .guild/wiki/p.md" }, thread: { id: "T-1" } }, {}))) as { action: string };
    expect(out.action).toBe("allow");
  }, T);

  test("a tool call is rejected when the hook entry cannot run", async () => {
    setEnv("GUILD_NODE", path.join(dir, "no-such-runtime"));
    try {
      const out = (await inDir(async () => loadAmp().get("tool.call")!({ tool: "create_file", input: { path: "a", content: "b" } }, {}))) as { action: string; message: string };
      expect(out.action).toBe("reject-and-continue");
      expect(out.message).toContain("cannot run");
    } finally {
      setEnv("GUILD_NODE", process.execPath);
    }
  }, T);
});

describe("hook runtime choice", () => {
  test("GUILD_NODE pins the runtime; under Node the host's own binary runs the entry", () => {
    expect(hookRuntimes({ GUILD_NODE: "/x/node" })).toEqual(["/x/node"]);
    const runtimes = hookRuntimes({});
    expect(runtimes).toEqual(process.versions.bun === undefined ? [process.execPath] : ["node", "bun"]);
  });

  test("observe lines are recognized", () => {
    expect(isObserveLine('{"schema_version":"guild.hook_observe.v1","host_id":"pi-cli"}')).toBe(true);
    expect(isObserveLine("plain text")).toBe(false);
  });
});
