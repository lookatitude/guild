/**
 * scripts/lib/session-verbs.ts — `guild run ensure` and `guild run close`.
 *
 *   guild run ensure [--session <token>] [--cwd <root>]
 *   guild run close --session <token> [--cwd <root>]
 *   guild run sweep [--cwd <root>]
 *   guild run reconcile <run> --status closed|failed --reason <text> [--operator <name>] [--cwd <root>]
 *   guild run continue <run> --session <token> [--cwd <root>]
 *
 * ensure with no token creates a session, its session run and its token, and
 * prints both: it is the bootstrap that issues a token, so it takes no
 * credential. With a valid token it returns that token's run after recording
 * an activity event in it under the session's lock and then the run's lock, so
 * the sweep that follows sees the run as active. An unknown or closed token is
 * refused. Either way it then runs the lifetime sweep, which never parks the
 * run it returns, and reports the runs it parked and the parked runs that may
 * be continued.
 *
 * close parks the token's run (close status resumable) without a prompt and
 * writes the session closed.
 *
 * sweep runs the lifetime sweep once, for /guild:maintain gc, and prints its
 * report. It never parks the run of the token it is given.
 *
 * reconcile settles a parked run with a final status and a reason: one
 * disposition file in the run, and the memory summary for closed. It needs no
 * token and no nonce, and is refused for a run that is not parked or is
 * already reconciled.
 *
 * continue starts, for the token's session, a new run that names a parked run
 * in its run meta file, replays the parked run's workflow up to its first gate
 * that no longer holds, inherits its completed lanes in place and re-enters its
 * resumable ones. The parked run is not written. The session moves to the new
 * run (its token still works) and its previous run is ended as at session end.
 *
 * Output is one JSON line. The token appears in it only when ensure issues it.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import {
  ReconcileRefusedError,
  closeSessionIfNamesRun,
  continueParkedRun,
  ensureSessionRun,
  finishOrParkRun,
  reconcileParkedRun,
  resolveSessionToken,
  resolveTokenAuthority,
  sweepRunLifetimes,
  withRunWrite,
  withSessionLock,
} from "../../src/domains/lifecycle";
import { resolveGuildRoot } from "../../src/domains/state";
import { defaultResolveHost, startReservedContinuation, startReservedRun } from "../../hooks/lib/run-trace";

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
  return argv[0] === "ensure" || argv[0] === "close" || argv[0] === "sweep" || argv[0] === "reconcile" || argv[0] === "continue";
}

export function runSessionVerb(argv: readonly string[], env: NodeJS.ProcessEnv = process.env): VerbResult {
  const [verb] = argv;
  const root = resolveGuildRoot(flag(argv, "cwd") ?? env["GUILD_CWD"] ?? process.cwd());
  const token = flag(argv, "session");
  if (verb === "ensure") return ensure(root, token, env);
  if (verb === "close") return token === undefined ? refuse("no-token", "guild run close needs --session <token>") : park(root, token, env);
  if (verb === "sweep") return sweep(root, token, env);
  if (verb === "reconcile") return reconcile(root, argv);
  if (verb === "continue") return token === undefined ? refuse("no-token", "guild run continue needs --session <token>") : continueRun(root, argv, token, env);
  return { code: 2, stdout: "", stderr: "usage: guild run ensure [--session <token>] | guild run close --session <token> | guild run sweep | guild run reconcile <run> --status closed|failed --reason <text> | guild run continue <run> --session <token>\n" };
}

function ensure(root: string, token: string | undefined, env: NodeJS.ProcessEnv): VerbResult {
  let runId: string;
  let issued: string | undefined;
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
    runId = r.run_id;
    issued = r.token;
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
    runId = auth.run_id;
  }
  // The locks are released: the bounded lifetime sweep runs on every host, so
  // one with no hooks still parks idle runs. The run being returned is never
  // parked, and the parked runs are offered for continuation.
  let lifetime: { parked: readonly string[]; continuable: readonly string[] } = { parked: [], continuable: [] };
  try {
    lifetime = sweepRunLifetimes(root, { exclude: [runId] });
  } catch {
    // the sweep never blocks the session
  }
  return {
    code: 0,
    stdout: json({ run_id: runId, ...(issued !== undefined ? { token: issued } : {}), parked: lifetime.parked, continuable: lifetime.continuable.filter((id) => id !== runId) }),
    stderr: "",
  };
}

function sweep(root: string, token: string | undefined, env: NodeJS.ProcessEnv): VerbResult {
  const auth = token === undefined ? null : resolveTokenAuthority(root, token, { env });
  const own = auth !== null && auth.ok ? [auth.run_id] : [];
  try {
    return { code: 0, stdout: json(sweepRunLifetimes(root, { exclude: own })), stderr: "" };
  } catch (err) {
    return refuse("sweep-failed", err instanceof Error ? err.message : String(err));
  }
}

function park(root: string, token: string, env: NodeJS.ProcessEnv): VerbResult {
  const session = resolveSessionToken(root, token);
  const auth = resolveTokenAuthority(root, token, { env });
  if (session === null || auth.ok === false) return refuse(auth.ok === false ? auth.reason : "unknown-token", "the token names no open session run");
  const cwd = process.cwd();
  let status: "closed" | "resumable";
  try {
    process.chdir(root);
    // A run whose journal ends at the end node is finished, not parked.
    status = finishOrParkRun(root, auth.run_id, auth.binding_ref);
  } catch (err) {
    return refuse("close-failed", err instanceof Error ? err.message : String(err));
  } finally {
    process.chdir(cwd);
  }
  closeSessionIfNamesRun(root, session.paths, auth.run_id);
  return { code: 0, stdout: json({ run_id: auth.run_id, status }), stderr: "" };
}

function reconcile(root: string, argv: readonly string[]): VerbResult {
  const runId = argv[1];
  if (runId === undefined || runId.startsWith("--") || !/^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/.test(runId)) {
    return refuse("no-run", "guild run reconcile needs a run id");
  }
  const operator = flag(argv, "operator");
  try {
    const d = reconcileParkedRun(root, runId, {
      status: flag(argv, "status") ?? "",
      reason: flag(argv, "reason") ?? "",
      ...(operator !== undefined ? { operator } : {}),
    });
    return { code: 0, stdout: json({ run_id: d.run_id, status: d.status, reconciled: true }), stderr: "" };
  } catch (err) {
    if (err instanceof ReconcileRefusedError) return refuse(err.reason, err.message);
    return refuse("reconcile-failed", err instanceof Error ? err.message : String(err));
  }
}

function continueRun(root: string, argv: readonly string[], token: string, env: NodeJS.ProcessEnv): VerbResult {
  const runId = argv[1];
  if (runId === undefined || runId.startsWith("--") || !/^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/.test(runId)) {
    return refuse("no-run", "guild run continue needs a run id");
  }
  const cwd = process.cwd();
  try {
    process.chdir(root);
    const r = continueParkedRun({
      root,
      token,
      parked_run_id: runId,
      env,
      lockTimeoutMs: 5_000,
      start: (reserved, opts) => void startReservedContinuation(root, defaultResolveHost, reserved, opts),
    });
    if (r.status === "refused") return refuse(r.reason, r.detail);
    return { code: 0, stdout: json(r), stderr: "" };
  } catch (err) {
    return refuse("continue-failed", err instanceof Error ? err.message : String(err));
  } finally {
    process.chdir(cwd);
  }
}
