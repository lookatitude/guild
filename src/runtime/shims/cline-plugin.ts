/**
 * Guild's Cline plugin (compiled to hooks/dist/cline-plugin.js; the installer
 * writes ~/.cline/plugins/guild.js, which requires it).
 *
 * Each Cline hook below runs Guild's hook kernel as a child process
 * (hook-child.ts) and applies the answer the Cline codec printed
 * (src/runtime/hooks/module-shims.ts):
 *
 *   beforeRun   -> SessionStart (first run of a conversation), UserPromptSubmit   {appendContext}
 *   beforeTool  -> PreToolUse    {skip, reason} skips the call
 *   afterTool   -> PostToolUse
 *   afterRun    -> Stop
 *
 * A tool call fails closed: if the kernel cannot answer, the call is skipped.
 */

import { isObserveLine, runHookChild } from "./hook-child";

const HOST = "cline";

type Ctx = Record<string, unknown>;

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function conversationOf(ctx: Ctx): string {
  const snap = isObject(ctx["snapshot"]) ? ctx["snapshot"] : {};
  const id = snap["conversationId"] ?? snap["agentId"];
  return typeof id === "string" ? id : "cline";
}

/** The text of the last user message in the run's snapshot. */
function promptOf(ctx: Ctx): string | undefined {
  const snap = isObject(ctx["snapshot"]) ? ctx["snapshot"] : {};
  const messages = Array.isArray(snap["messages"]) ? snap["messages"] : [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!isObject(m) || m["role"] !== "user") continue;
    const content = m["content"];
    if (typeof content === "string") return content;
    if (Array.isArray(content)) return content.map((c) => (isObject(c) && typeof c["text"] === "string" ? c["text"] : "")).join("");
  }
  return undefined;
}

function report(stderr: string): void {
  for (const line of stderr.split("\n")) {
    if (line.trim().length === 0) continue;
    if (isObserveLine(line) && process.env["GUILD_HOOK_STDERR"] !== "1") continue;
    process.stderr.write(`${line}\n`);
  }
}

function contextOf(answer: Record<string, unknown> | null): string | null {
  const c = answer?.["appendContext"];
  return typeof c === "string" && c.length > 0 ? c : null;
}

const started = new Set<string>();

async function run(event: string, payload: Record<string, unknown>) {
  const cwd = process.cwd();
  const r = await runHookChild(__dirname, HOST, event, { cwd, ...payload }, cwd);
  report(r.stderr);
  return r;
}

const plugin = {
  name: "guild",
  manifest: { capabilities: ["hooks"] },
  setup(): void {},
  hooks: {
    async beforeRun(ctx: Ctx): Promise<unknown> {
      const conversationId = conversationOf(ctx);
      const parts: string[] = [];
      if (!started.has(conversationId)) {
        started.add(conversationId);
        const r = await run("SessionStart", { host_event: "beforeRun", conversationId, source: "startup" });
        if (r.failure !== null) report(r.failure);
        const c = contextOf(r.answer);
        if (c !== null) parts.push(c);
      }
      const r = await run("UserPromptSubmit", { host_event: "beforeRun", conversationId, prompt: promptOf(ctx) });
      if (r.failure !== null) report(r.failure);
      const c = contextOf(r.answer);
      if (c !== null) parts.push(c);
      return parts.length > 0 ? { appendContext: parts.join("\n\n") } : undefined;
    },
    async beforeTool(ctx: Ctx): Promise<unknown> {
      const call = isObject(ctx["toolCall"]) ? ctx["toolCall"] : {};
      const tool = typeof call["toolName"] === "string" ? call["toolName"] : isObject(ctx["tool"]) ? ctx["tool"]["name"] : undefined;
      const r = await run("PreToolUse", { host_event: "beforeTool", conversationId: conversationOf(ctx), tool, toolCallId: call["toolCallId"], input: ctx["input"] });
      if (r.failure !== null) return { skip: true, reason: r.failure };
      const a = r.answer;
      if (a === null) return undefined;
      if (a["skip"] === true) return { skip: true, reason: typeof a["reason"] === "string" ? a["reason"] : "Blocked by Guild" };
      return isObject(a["input"]) ? { input: a["input"] } : undefined;
    },
    async afterTool(ctx: Ctx): Promise<unknown> {
      const call = isObject(ctx["toolCall"]) ? ctx["toolCall"] : {};
      const result = isObject(ctx["result"]) ? ctx["result"]["output"] : undefined;
      const r = await run("PostToolUse", { host_event: "afterTool", conversationId: conversationOf(ctx), tool: call["toolName"], toolCallId: call["toolCallId"], input: ctx["input"], result });
      if (r.failure !== null) report(r.failure);
      return undefined;
    },
    async afterRun(ctx: Ctx): Promise<unknown> {
      const r = await run("Stop", { host_event: "afterRun", conversationId: conversationOf(ctx) });
      if (r.failure !== null) report(r.failure);
      return undefined;
    },
  },
};

// Cline reads a module whose export (default or named) is the AgentPlugin object.
module.exports = plugin;
module.exports.default = plugin;
