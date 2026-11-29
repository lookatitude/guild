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

import { readHookStdin } from "./lib/guild-hook-event.js";
import { runStandalone } from "./lib/hook-io.js";
import { decodeClaudeCode, encodeClaudeCode, type EncodedHookOutput } from "../src/runtime/hooks/claude-code";
import { buildHookContext, HANDLERS, STANDALONE_HOOKS } from "../src/runtime/hooks/handlers";
import { dispatch } from "../src/runtime/hooks/kernel";

/** Run one hook as its own process, exactly as its own bundle used to. */
export function standalone(name: string): void {
  const hook = STANDALONE_HOOKS[name];
  if (hook === undefined) {
    process.stderr.write(`guild-hook: unknown hook '${name}'\n`);
    process.exitCode = 1;
    return;
  }
  runStandalone(hook);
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

async function main(): Promise<void> {
  const eventName = process.argv[2] ?? "";
  const out = await runEvent(eventName, await readHookStdin());
  if (out.stderr.length > 0) process.stderr.write(out.stderr);
  if (out.stdout.length > 0) process.stdout.write(out.stdout);
  process.exitCode = out.exitCode;
}

if (require.main === module && /^guild-hook\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  main().catch((err: unknown) => {
    // The kernel itself failed. On a tool call that must not read as "allow".
    process.stderr.write(`guild-hook: FATAL: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = process.argv[2] === "PreToolUse" ? 2 : 0;
  });
}
