/**
 * Guild's OpenCode plugin (compiled to hooks/dist/opencode-plugin.js; the
 * installer writes a plugins/guild.js that requires it).
 *
 * Each OpenCode hook below runs Guild's hook kernel as a child process
 * (hook-child.ts) and applies the answer the OpenCode codec printed
 * (src/runtime/hooks/module-shims.ts):
 *
 *   session.prompt         -> SessionStart (first prompt of a session), UserPromptSubmit
 *   session.context        -> hands the SessionStart and prompt context to the model
 *   tool execute.before    -> PreToolUse    {error} is thrown (blocks), {input} patches
 *   tool execute.after     -> PostToolUse
 *   session.compaction     -> PreCompact
 *
 * A tool call fails closed: if the kernel cannot answer, the call is blocked.
 */

import { isObserveLine, runHookChild } from "./hook-child";

const HOST = "opencode";

type Hook = (event: Record<string, unknown>) => unknown;

interface OpenCodeContext {
  location?: { directory?: string };
  tool: { hook(name: string, fn: Hook): Promise<unknown> | unknown };
  session: { hook(name: string, fn: Hook): Promise<unknown> | unknown };
}

/** Kernel stderr goes to the host's stderr only outside the TUI, or when GUILD_HOOK_STDERR=1. */
function report(stderr: string): void {
  if (process.stdout.isTTY && process.env["GUILD_HOOK_STDERR"] !== "1") return;
  for (const line of stderr.split("\n")) {
    if (line.trim().length > 0) process.stderr.write(`${line}\n`);
  }
}

function systemOf(answer: Record<string, unknown> | null): string | null {
  const s = answer?.["system"];
  return typeof s === "string" && s.length > 0 ? s : null;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

interface SessionText {
  start: string | null;
  prompt: string | null;
}

const plugin = {
  id: "guild",
  async setup(ctx: OpenCodeContext): Promise<void> {
    const directory = typeof ctx.location?.directory === "string" ? ctx.location.directory : process.cwd();
    const started = new Set<string>();
    const text = new Map<string, SessionText>();

    const run = async (event: string, payload: Record<string, unknown>) => {
      const r = await runHookChild(__dirname, HOST, event, { directory, ...payload }, directory);
      report(r.stderr.split("\n").filter((l) => !isObserveLine(l) || process.env["GUILD_HOOK_STDERR"] === "1").join("\n"));
      return r;
    };

    await ctx.session.hook("prompt", async (e) => {
      const sessionID = typeof e["sessionID"] === "string" ? e["sessionID"] : "";
      const entry = text.get(sessionID) ?? { start: null, prompt: null };
      if (!started.has(sessionID)) {
        started.add(sessionID);
        const r = await run("SessionStart", { host_event: "session.prompt", sessionID, source: "startup" });
        if (r.failure !== null) report(r.failure);
        entry.start = systemOf(r.answer);
      }
      const prompt = isObject(e["prompt"]) ? e["prompt"]["text"] : undefined;
      const r = await run("UserPromptSubmit", { host_event: "session.prompt", sessionID, prompt });
      if (r.failure !== null) report(r.failure);
      entry.prompt = systemOf(r.answer);
      text.set(sessionID, entry);
    });

    await ctx.session.hook("context", (e) => {
      const sessionID = typeof e["sessionID"] === "string" ? e["sessionID"] : "";
      const entry = text.get(sessionID);
      const system = e["system"];
      if (entry === undefined || !Array.isArray(system)) return;
      for (const t of [entry.start, entry.prompt]) if (t !== null) system.push({ type: "text", text: t });
    });

    await ctx.tool.hook("execute.before", async (e) => {
      const r = await run("PreToolUse", { host_event: "tool.execute.before", sessionID: e["sessionID"], tool: e["tool"], id: e["id"], input: e["input"] });
      if (r.failure !== null) throw new Error(r.failure);
      const a = r.answer;
      if (a === null) return;
      if (typeof a["error"] === "string") throw new Error(a["error"]);
      if (isObject(a["input"]) && isObject(e["input"])) Object.assign(e["input"], a["input"]);
    });

    await ctx.tool.hook("execute.after", async (e) => {
      const result = isObject(e["result"]) ? e["result"]["output"] : isObject(e["error"]) ? e["error"]["message"] : undefined;
      const r = await run("PostToolUse", { host_event: "tool.execute.after", sessionID: e["sessionID"], tool: e["tool"], id: e["id"], input: e["input"], result });
      if (r.failure !== null) report(r.failure);
    });

    await ctx.session.hook("compaction", async (e) => {
      const r = await run("PreCompact", { host_event: "session.compaction", sessionID: e["sessionID"] });
      if (r.failure !== null) report(r.failure);
    });
  },
};

// OpenCode reads a CommonJS module whose export is the plugin object itself.
module.exports = plugin;
