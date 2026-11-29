#!/usr/bin/env node
/**
 * hooks/guild-hook.ts — the one hook entry (3.4.0 Hook kernel).
 *
 * Usage: guild-hook <Event>      stdin: the host's hook payload
 *
 * One host-launched process per event: every handler registered for the event
 * runs here, their results are merged, and one answer goes back to the host.
 * The per-hook files beside the compiled copy of this one are thin entries that
 * call `standalone(name)`, so each old hook path still runs that hook alone.
 */

import { runStandalone } from "./lib/hook-io.js";
import { decodeClaudeCode, encodeClaudeCode, type EncodedHookOutput } from "../src/runtime/hooks/claude-code";
import { buildHookContext, HANDLERS, HOOK_LOADERS } from "../src/runtime/hooks/handlers";
import { dispatch } from "../src/runtime/hooks/kernel";

/** Run one hook as its own process, exactly as its own bundle used to. */
export function standalone(name: string): void {
  const load = HOOK_LOADERS[name];
  if (load === undefined) {
    process.stderr.write(`guild-hook: unknown hook '${name}'\n`);
    process.exitCode = 1;
    return;
  }
  load().then(
    (hook) => runStandalone(hook),
    (err: unknown) => {
      // The hook's module failed to load. On the security gate that must not read as "allow".
      process.stderr.write(`guild-hook: ${name} failed to load: ${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = name === "pre-tool-use" ? 2 : 0;
    },
  );
}

/** Run every handler of one event and encode the merged answer for Claude Code. */
export async function runEvent(eventName: string, raw: string, env: NodeJS.ProcessEnv = process.env, cwd: string = process.cwd()): Promise<EncodedHookOutput> {
  let toolInput: Record<string, unknown> = {};
  const outcome = await dispatch({
    eventName,
    raw,
    handlers: HANDLERS,
    decode: (text) => {
      const payload = decodeClaudeCode(text);
      const input = payload["tool_input"];
      if (input !== null && typeof input === "object" && !Array.isArray(input)) toolInput = input as Record<string, unknown>;
      return payload;
    },
    buildContext: (payload) => buildHookContext(payload, env, cwd),
    warn: (message) => void process.stderr.write(`${message}\n`),
  });
  if (outcome.event === null) {
    return { stdout: "", stderr: `guild-hook: unknown event '${eventName}'\n`, exitCode: 0 };
  }
  return encodeClaudeCode(outcome.event, outcome.merged, toolInput);
}

/**
 * The payload, or whatever arrived when the deadline passes. A host that never
 * closes stdin must not hang the session; what is read by then is decoded as
 * usual, so a truncated payload on a tool call still denies.
 */
function readPayload(): Promise<string> {
  if (process.stdin.isTTY) return Promise.resolve("");
  const raw = Number(process.env["GUILD_HOOK_STDIN_TIMEOUT_MS"]);
  const deadlineMs = Number.isInteger(raw) && raw > 0 ? raw : 5000;
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      process.stdin.pause();
      resolve(Buffer.concat(chunks).toString("utf8"));
    };
    const timer = setTimeout(finish, deadlineMs);
    process.stdin.on("data", (c: Buffer) => chunks.push(c));
    process.stdin.on("end", finish);
    process.stdin.on("error", finish);
  });
}

/** The whole process for one event: read stdin, run, answer, set the exit code. */
export function runEventProcess(eventName: string): void {
  readPayload()
    .then((raw) => runEvent(eventName, raw))
    .then((out) => {
      if (out.stderr.length > 0) process.stderr.write(out.stderr);
      if (out.stdout.length > 0) process.stdout.write(out.stdout);
      process.exitCode = out.exitCode;
    })
    .catch((err: unknown) => {
      // The kernel itself failed. On a tool call that must not read as "allow".
      process.stderr.write(`guild-hook: FATAL: ${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = eventName === "PreToolUse" ? 2 : 0;
    });
}

if (require.main === module && /^guild-hook\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runEventProcess(process.argv[2] ?? "");
}
