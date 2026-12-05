/**
 * Guild's Amp plugin (compiled to hooks/dist/amp-plugin.js; the installer
 * writes <config>/amp/plugins/guild.js, which loads it). Written from the Amp
 * Plugin API docs (ampcode.com/docs/plugin-api, read 2026-12-05); Amp needs a
 * login to run, so no event here was observed live.
 *
 *   session.start -> SessionStart   context waits for the first agent turn
 *   agent.start   -> UserPromptSubmit  {message} is injected
 *   tool.call     -> PreToolUse     {action: "reject-and-continue", message} rejects
 *   tool.result   -> PostToolUse
 *   agent.end     -> Stop
 *
 * A tool call fails closed: if the kernel cannot answer, the call is rejected.
 */

import { isObserveLine, runHookChild } from "./hook-child";

const HOST = "amp";

type AmpEvent = Record<string, unknown>;
type AmpHandler = (event: AmpEvent, ctx: AmpEvent) => unknown;

interface AmpApi {
  on(event: string, handler: AmpHandler): void;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function threadOf(event: AmpEvent, ctx: AmpEvent): string {
  for (const src of [event["thread"], ctx?.["thread"]]) if (isObject(src) && typeof src["id"] === "string") return src["id"];
  return "amp";
}

function report(stderr: string): void {
  for (const line of stderr.split("\n")) {
    if (line.trim().length === 0) continue;
    if (isObserveLine(line) && process.env["GUILD_HOOK_STDERR"] !== "1") continue;
    process.stderr.write(`${line}\n`);
  }
}

function messageOf(answer: Record<string, unknown> | null): string | null {
  const m = answer?.["message"];
  return typeof m === "string" && m.length > 0 ? m : null;
}

function guildAmpPlugin(amp: AmpApi): void {
  const pending = new Map<string, string>();
  const run = async (event: string, payload: Record<string, unknown>) => {
    const cwd = process.cwd();
    const r = await runHookChild(__dirname, HOST, event, { cwd, ...payload }, cwd);
    report(r.stderr);
    return r;
  };

  amp.on("session.start", async (e, ctx) => {
    const threadId = threadOf(e, ctx);
    const r = await run("SessionStart", { host_event: "session.start", threadId, source: "startup" });
    if (r.failure !== null) report(r.failure);
    const m = messageOf(r.answer);
    if (m !== null) pending.set(threadId, m);
    return undefined;
  });

  amp.on("agent.start", async (e, ctx) => {
    const threadId = threadOf(e, ctx);
    const r = await run("UserPromptSubmit", { host_event: "agent.start", threadId, prompt: e["message"] });
    if (r.failure !== null) report(r.failure);
    const parts = [pending.get(threadId), messageOf(r.answer)].filter((t): t is string => typeof t === "string");
    pending.delete(threadId);
    return parts.length > 0 ? { message: { content: parts.join("\n\n"), display: false } } : undefined;
  });

  amp.on("tool.call", async (e, ctx) => {
    const r = await run("PreToolUse", { host_event: "tool.call", threadId: threadOf(e, ctx), tool: e["tool"], toolUseId: e["toolUseId"] ?? e["id"], input: e["input"] });
    if (r.failure !== null) return { action: "reject-and-continue", message: r.failure };
    const a = r.answer;
    if (a !== null && a["action"] === "reject-and-continue") return { action: "reject-and-continue", message: typeof a["message"] === "string" ? a["message"] : "Blocked by Guild" };
    return { action: "allow" };
  });

  amp.on("tool.result", async (e, ctx) => {
    const r = await run("PostToolUse", { host_event: "tool.result", threadId: threadOf(e, ctx), tool: e["tool"], toolUseId: e["toolUseId"] ?? e["id"], input: e["input"], output: e["output"] ?? e["result"] });
    if (r.failure !== null) report(r.failure);
    return undefined;
  });

  amp.on("agent.end", async (e, ctx) => {
    const r = await run("Stop", { host_event: "agent.end", threadId: threadOf(e, ctx) });
    if (r.failure !== null) report(r.failure);
    return undefined;
  });
}

// Amp imports the module's default export: the plugin function.
module.exports = guildAmpPlugin;
module.exports.default = guildAmpPlugin;
