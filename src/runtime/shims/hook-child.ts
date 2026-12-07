/**
 * The one way a module shim (Pi extension, OpenCode plugin) reaches Guild's
 * hook kernel: spawn `guild-hook-entry.js <Event> --host <id>` beside the shim,
 * write the event payload on stdin, and read the answer back.
 *
 * The shim never imports the kernel: the host's own process stays free of
 * Guild's 3 MB bundle and of any state it would keep between events.
 */

import { spawn } from "node:child_process";
import * as path from "node:path";

export interface HookChildAnswer {
  /** The parsed stdout object, or null when the entry printed nothing. */
  answer: Record<string, unknown> | null;
  stderr: string;
  /** Set when the child could not run or answer: on a tool call this blocks it. */
  failure: string | null;
}

/** Default wall-clock budget for one event; GUILD_SHIM_TIMEOUT_MS overrides it. */
const DEFAULT_TIMEOUT_MS = 60_000;

function timeoutMs(env: NodeJS.ProcessEnv): number {
  const n = Number(env["GUILD_SHIM_TIMEOUT_MS"]);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_TIMEOUT_MS;
}

/**
 * The runtimes to try, in order. Under Node the host's own binary runs the
 * entry. A Bun-compiled host (OpenCode) is not a usable runtime, so `node` and
 * then `bun` are taken from PATH. GUILD_NODE pins one.
 */
export function hookRuntimes(env: NodeJS.ProcessEnv = process.env): string[] {
  const pinned = env["GUILD_NODE"];
  if (typeof pinned === "string" && pinned.length > 0) return [pinned];
  if (process.versions.bun === undefined) return [process.execPath];
  return ["node", "bun"];
}

function runOnce(runtime: string, entry: string, args: string[], stdin: string, cwd: string, env: NodeJS.ProcessEnv): Promise<{ code: number | null; stdout: string; stderr: string; spawnError: NodeJS.ErrnoException | null; timedOut: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(runtime, [entry, ...args], { cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let timedOut = false;
    let settled = false;
    const finish = (code: number | null, spawnError: NodeJS.ErrnoException | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout: Buffer.concat(out).toString("utf8"), stderr: Buffer.concat(err).toString("utf8"), spawnError, timedOut });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs(env));
    child.stdout.on("data", (c: Buffer) => out.push(c));
    child.stderr.on("data", (c: Buffer) => err.push(c));
    child.on("error", (e: NodeJS.ErrnoException) => finish(null, e));
    child.on("close", (code) => finish(code, null));
    child.stdin.on("error", () => undefined);
    child.stdin.end(stdin);
  });
}

/**
 * Run one Guild event. `dir` is the folder holding guild-hook-entry.js (the
 * shim's own folder). A non-zero exit, a timeout, an unparsable answer or a
 * missing runtime is a failure; the caller decides what a failure means.
 */
export async function runHookChild(
  dir: string,
  host: string,
  event: string,
  payload: Record<string, unknown>,
  cwd: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<HookChildAnswer> {
  const entry = path.join(dir, "guild-hook-entry.js");
  const stdin = JSON.stringify({ ...payload, hook_event_name: event });
  // The package root is two folders above hooks/dist/. Hooks that read shipped
  // files (the SessionStart bootstrap) resolve it from GUILD_PLUGIN_ROOT, which
  // must name the package whose hook bundle runs, not another Guild install.
  const childEnv: NodeJS.ProcessEnv = { ...env, GUILD_PLUGIN_ROOT: path.resolve(dir, "..", "..") };
  const runtimes = hookRuntimes(env);
  let last = "no runtime to run the Guild hook";
  for (const runtime of runtimes) {
    const r = await runOnce(runtime, entry, [event, "--host", host], stdin, cwd, childEnv);
    if (r.spawnError !== null) {
      last = `cannot run ${runtime}: ${r.spawnError.message}`;
      if (r.spawnError.code === "ENOENT") continue;
      return { answer: null, stderr: "", failure: last };
    }
    if (r.timedOut) return { answer: null, stderr: r.stderr, failure: `Guild ${event} hook timed out` };
    if (r.code !== 0) {
      const detail = r.stderr.trim().split("\n").pop() ?? "";
      return { answer: null, stderr: r.stderr, failure: `Guild ${event} hook exited ${r.code}${detail.length > 0 ? `: ${detail}` : ""}` };
    }
    const text = r.stdout.trim();
    if (text.length === 0) return { answer: null, stderr: r.stderr, failure: null };
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      return { answer: parsed as Record<string, unknown>, stderr: r.stderr, failure: null };
    } catch {
      return { answer: null, stderr: r.stderr, failure: `Guild ${event} hook printed an answer that is not a JSON object` };
    }
  }
  return { answer: null, stderr: "", failure: last };
}

/** One `guild.hook_observe.v1` line: the kernel withheld an answer it is not verified to deliver. */
export function isObserveLine(line: string): boolean {
  return line.startsWith('{"schema_version":"guild.hook_observe.v1"');
}
