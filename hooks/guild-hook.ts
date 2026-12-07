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

import { runStandalone } from "../src/runtime/hooks/hook-io.js";
import type { EncodedHookOutput } from "../src/runtime/hooks/claude-code";
import { answerFor, decodeFor, isHookHost, workingDirFor, type HookHost } from "../src/runtime/hooks/hosts";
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

export type { HookHost };

/** `--host <id>` after the event name; Claude Code when absent. An unknown host is refused. */
export function hookHostFromArgs(args: readonly string[]): HookHost | null {
  const i = args.indexOf("--host");
  if (i === -1) return "claude";
  const v = args[i + 1];
  return isHookHost(v) ? v : null;
}

/**
 * Run every handler of one event and answer the host. An answer whose pairs are
 * not verified on the host is observed, not delivered (src/runtime/hooks/hosts.ts).
 */
export async function runEvent(
  eventName: string,
  raw: string,
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
  host: HookHost = "claude",
): Promise<EncodedHookOutput> {
  let toolInput: Record<string, unknown> = {};
  let patchCalls: Array<Record<string, unknown>> | null = null;
  let stringInput = false;
  const base = {
    handlers: HANDLERS,
    buildContext: (payload: Readonly<Record<string, unknown>>) => buildHookContext(payload, env, cwd),
    warn: (message: string) => void process.stderr.write(`${message}\n`),
  };
  const outcome = await dispatch({
    ...base,
    eventName,
    raw,
    decode: (text) => {
      const decoded = decodeFor(host, text);
      // The session a hook acts for is named by the host and its session key.
      const payload = typeof decoded.payload["host"] === "string" ? decoded.payload : { ...decoded.payload, host };
      patchCalls = decoded.patchCalls;
      stringInput = decoded.stringInput;
      const input = payload["tool_input"];
      if (input !== null && typeof input === "object" && !Array.isArray(input)) toolInput = input as Record<string, unknown>;
      return payload;
    },
  });
  if (outcome.event === null) {
    return { stdout: "", stderr: `guild-hook: unknown event '${eventName}'\n`, exitCode: 0 };
  }
  let merged = outcome.merged;
  // A patch touching several files: the first file ran above; each other file runs
  // through the same gates. The tool call proceeds only if every file is allowed.
  const calls = patchCalls as Array<Record<string, unknown>> | null;
  if (calls !== null && outcome.event === "PreToolUse" && !outcome.inactive) {
    for (const call of calls.slice(1)) {
      if (merged.kind === "deny") break;
      const more = await dispatch({ ...base, eventName, raw: "", decode: () => ({ ...decodeFor(host, raw).payload, tool_input: call }) });
      if (more.merged.kind === "deny" || (more.merged.kind === "ask" && merged.kind !== "ask")) merged = more.merged;
      else if (more.merged.kind === "allow" && Object.keys(more.merged.patch).length > 0) merged = more.merged;
    }
  }
  // An input patch cannot be written back into a patch string: refuse rather than drop it.
  if (stringInput && merged.kind === "allow" && Object.keys(merged.patch).length > 0) {
    merged = { kind: "deny", reason: "Guild cannot write an input patch back into this host's tool input" };
  }
  return answerFor(host, outcome.event, merged, toolInput);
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
export function runEventProcess(eventName: string, args: readonly string[] = []): void {
  const host = hookHostFromArgs(args);
  if (host === null) {
    process.stderr.write(`guild-hook: unknown --host '${args[args.indexOf("--host") + 1] ?? ""}'\n`);
    process.exitCode = eventName === "PreToolUse" ? 2 : 0;
    return;
  }
  readPayload()
    .then((raw) => {
      const dir = workingDirFor(host, raw);
      if (dir !== null) process.chdir(dir);
      return runEvent(eventName, raw, process.env, process.cwd(), host);
    })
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
  runEventProcess(process.argv[2] ?? "", process.argv.slice(3));
}
