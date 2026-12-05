/**
 * Guild's Pi extension (compiled to hooks/dist/pi-extension.js; the Pi package's
 * extensions/guild.js requires it).
 *
 * Each Pi event below runs Guild's hook kernel as a child process
 * (hook-child.ts) and applies the answer the Pi codec printed
 * (src/runtime/hooks/module-shims.ts):
 *
 *   session_start          -> SessionStart      context waits for the first prompt
 *   before_agent_start     -> UserPromptSubmit  {message} is injected
 *   tool_call              -> PreToolUse        {block, reason} blocks, {input} patches
 *   tool_result            -> PostToolUse
 *   session_before_compact -> PreCompact
 *   agent_end              -> Stop
 *   session_shutdown       -> SessionEnd
 *
 * A tool call fails closed: if the kernel cannot answer, the call is blocked.
 */

import { randomUUID } from "node:crypto";
import { isObserveLine, runHookChild } from "./hook-child";

const HOST = "pi";

interface PiContext {
  cwd?: string;
  hasUI?: boolean;
  ui?: { notify?: (message: string, level?: string) => void };
  sessionManager?: { getSessionId?: () => string | undefined; getSessionFile?: () => string | undefined };
}

type PiHandler = (event: Record<string, unknown>, ctx: PiContext) => Promise<unknown>;

interface PiApi {
  on(event: string, handler: PiHandler): void;
}

interface PiMessage {
  customType: string;
  content: string;
  display: boolean;
}

const processSession = randomUUID();

function sessionId(ctx: PiContext): string {
  const sm = ctx.sessionManager;
  const id = typeof sm?.getSessionId === "function" ? sm.getSessionId() : undefined;
  if (typeof id === "string" && id.length > 0) return id;
  const file = typeof sm?.getSessionFile === "function" ? sm.getSessionFile() : undefined;
  return typeof file === "string" && file.length > 0 ? file : processSession;
}

function cwdOf(ctx: PiContext): string {
  return typeof ctx.cwd === "string" && ctx.cwd.length > 0 ? ctx.cwd : process.cwd();
}

/** Kernel stderr: observe lines go to the log stream only; other text to the UI when there is one. */
function report(ctx: PiContext, stderr: string): void {
  for (const line of stderr.split("\n")) {
    if (line.trim().length === 0) continue;
    if (isObserveLine(line)) {
      if (!ctx.hasUI) process.stderr.write(`${line}\n`);
    } else if (ctx.hasUI && typeof ctx.ui?.notify === "function") {
      ctx.ui.notify(line, "info");
    } else {
      process.stderr.write(`${line}\n`);
    }
  }
}

function messageOf(answer: Record<string, unknown> | null): PiMessage | null {
  const m = answer?.["message"];
  if (m === null || typeof m !== "object") return null;
  const content = (m as Record<string, unknown>)["content"];
  return typeof content === "string" && content.length > 0 ? { customType: "guild", content, display: false } : null;
}

function guildPiExtension(pi: PiApi): void {
  /** SessionStart context per session, handed to the model with the first prompt. */
  const pending = new Map<string, string>();

  const run = async (event: string, payload: Record<string, unknown>, ctx: PiContext) => {
    const r = await runHookChild(__dirname, HOST, event, { session_id: sessionId(ctx), cwd: cwdOf(ctx), ...payload }, cwdOf(ctx));
    report(ctx, r.stderr);
    return r;
  };

  pi.on("session_start", async (e, ctx) => {
    const r = await run("SessionStart", { host_event: "session_start", source: e["reason"] }, ctx);
    if (r.failure !== null) report(ctx, r.failure);
    const m = messageOf(r.answer);
    if (m !== null) pending.set(sessionId(ctx), m.content);
    return undefined;
  });

  pi.on("before_agent_start", async (e, ctx) => {
    const r = await run("UserPromptSubmit", { host_event: "before_agent_start", prompt: e["prompt"] }, ctx);
    if (r.failure !== null) report(ctx, r.failure);
    const parts: string[] = [];
    const start = pending.get(sessionId(ctx));
    if (start !== undefined) {
      parts.push(start);
      pending.delete(sessionId(ctx));
    }
    const m = messageOf(r.answer);
    if (m !== null) parts.push(m.content);
    return parts.length > 0 ? { message: { customType: "guild", content: parts.join("\n\n"), display: false } } : undefined;
  });

  pi.on("tool_call", async (e, ctx) => {
    const r = await run("PreToolUse", { host_event: "tool_call", toolName: e["toolName"], toolCallId: e["toolCallId"], input: e["input"] }, ctx);
    if (r.failure !== null) return { block: true, reason: r.failure };
    const a = r.answer;
    if (a === null) return undefined;
    if (a["block"] === true) return { block: true, reason: typeof a["reason"] === "string" ? a["reason"] : "Blocked by Guild" };
    const patch = a["input"];
    const input = e["input"];
    if (patch !== null && typeof patch === "object" && input !== null && typeof input === "object") {
      Object.assign(input as Record<string, unknown>, patch as Record<string, unknown>);
    }
    return undefined;
  });

  pi.on("tool_result", async (e, ctx) => {
    const r = await run("PostToolUse", { host_event: "tool_result", toolName: e["toolName"], toolCallId: e["toolCallId"], input: e["input"], content: e["content"], isError: e["isError"] }, ctx);
    if (r.failure !== null) report(ctx, r.failure);
    return undefined;
  });

  const plain = (piEvent: string, guildEvent: string) =>
    pi.on(piEvent, async (_e, ctx) => {
      const r = await run(guildEvent, { host_event: piEvent }, ctx);
      if (r.failure !== null) report(ctx, r.failure);
      return undefined;
    });
  plain("session_before_compact", "PreCompact");
  plain("agent_end", "Stop");
  plain("session_shutdown", "SessionEnd");
}

// Pi reads a CommonJS module whose export is the extension factory itself.
module.exports = guildPiExtension;
