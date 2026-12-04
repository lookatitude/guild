/**
 * scripts/lib/session-verbs.ts — `guild run ensure` and `guild run close`.
 *
 *   guild run ensure [--session <token>] [--cwd <root>]
 *   guild run close --session <token> [--cwd <root>]
 *
 * ensure with no token creates a session, its session run and its token, and
 * prints both: it is the bootstrap that issues a token, so it takes no
 * credential. With a valid token it returns that token's run after recording
 * an activity event in it under the session's lock and then the run's lock, so
 * the sweep that follows sees the run as active. An unknown or closed token is
 * refused. Either way it then runs the session-file sweep.
 *
 * close parks the token's run (close status resumable) without a prompt and
 * writes the session closed.
 *
 * Output is one JSON line. The token appears in it only when ensure issues it.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import {
  closeSessionIfNamesRun,
  createRealEnv,
  createRunLifecycle,
  ensureSessionRun,
  resolveSessionToken,
  resolveTokenAuthority,
  sweepSessionFiles,
  withRunWrite,
  withSessionLock,
} from "../../src/domains/lifecycle";
import { resolveGuildRoot } from "../../src/domains/state";
import { defaultResolveHost, startReservedRun } from "../../hooks/lib/run-trace";

export interface VerbResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** The host id for sessions created from the command line, with no host session key. */
export const CLI_SESSION_HOST = "cli" as const;

function flag(argv: readonly string[], name: string): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === `--${name}`) return argv[i + 1];
    if (a.startsWith(`--${name}=`)) return a.slice(name.length + 3);
  }
  return undefined;
}

const json = (v: unknown): string => JSON.stringify(v) + "\n";
const refuse = (reason: string, detail: string): VerbResult => ({ code: 1, stdout: "", stderr: `guild run: refused (${reason}): ${detail}\n` });

export function isSessionVerb(argv: readonly string[]): boolean {
  return argv[0] === "ensure" || argv[0] === "close";
}

export function runSessionVerb(argv: readonly string[], env: NodeJS.ProcessEnv = process.env): VerbResult {
  const [verb] = argv;
  const root = resolveGuildRoot(flag(argv, "cwd") ?? env["GUILD_CWD"] ?? process.cwd());
  const token = flag(argv, "session");
  if (verb === "ensure") return ensure(root, token, env);
  if (verb === "close") return token === undefined ? refuse("no-token", "guild run close needs --session <token>") : park(root, token, env);
  return { code: 2, stdout: "", stderr: "usage: guild run ensure [--session <token>] | guild run close --session <token>\n" };
}

function ensure(root: string, token: string | undefined, env: NodeJS.ProcessEnv): VerbResult {
  let result: VerbResult;
  if (token === undefined) {
    const r = ensureSessionRun({
      root,
      host_id: CLI_SESSION_HOST,
      session_key: `cli-${crypto.randomUUID()}`,
      env,
      lockTimeoutMs: 5_000,
      start: (reserved) => void startReservedRun(root, defaultResolveHost, reserved, { cwd: root }),
    });
    if (r.status === "worker") return refuse("worker", "a dispatched worker has no session");
    if (r.status !== "ready" || r.token === null) return refuse(r.status, r.status === "failed" ? r.error : "the session run could not start");
    result = { code: 0, stdout: json({ run_id: r.run_id, token: r.token }), stderr: "" };
  } else {
    const session = resolveSessionToken(root, token);
    const auth = resolveTokenAuthority(root, token, { env });
    if (session === null || auth.ok === false) return refuse(auth.ok === false ? auth.reason : "unknown-token", "the token names no open session run");
    // Session lock, then run lock. The run must still be open, and the
    // activity event makes the sweep treat it as active.
    try {
      withSessionLock(session.paths, () =>
        withRunWrite({ root, run_id: auth.run_id, binding_ref: auth.binding_ref }, (runDir) => {
          const line = JSON.stringify({ ts: new Date().toISOString(), event: "SessionActivity", tool: "", specialist: "", payload_digest: "", ok: true, ms: 0 }) + "\n";
          fs.appendFileSync(path.join(runDir, "events.ndjson"), line, "utf8");
        }),
      );
    } catch (err) {
      return refuse("run-closed", err instanceof Error ? err.message : String(err));
    }
    result = { code: 0, stdout: json({ run_id: auth.run_id }), stderr: "" };
  }
  sweepSessionFiles(root);
  return result;
}

function park(root: string, token: string, env: NodeJS.ProcessEnv): VerbResult {
  const session = resolveSessionToken(root, token);
  const auth = resolveTokenAuthority(root, token, { env });
  if (session === null || auth.ok === false) return refuse(auth.ok === false ? auth.reason : "unknown-token", "the token names no open session run");
  const cwd = process.cwd();
  try {
    process.chdir(root);
    createRunLifecycle(createRealEnv(root, defaultResolveHost as never)).closeRun(auth.run_id, { status: "resumable", binding_ref: auth.binding_ref });
  } catch (err) {
    return refuse("close-failed", err instanceof Error ? err.message : String(err));
  } finally {
    process.chdir(cwd);
  }
  closeSessionIfNamesRun(root, session.paths, auth.run_id);
  return { code: 0, stdout: json({ run_id: auth.run_id, status: "resumable" }), stderr: "" };
}
