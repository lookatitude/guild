/**
 * src/runtime/hooks/hook-binding.ts
 *
 * T3b — the hook leg of guild.session_context.v1 §5 (run-binding authority).
 *
 * The SINGLE write-authorization guard for hook-owned runtime writers (trace,
 * telemetry, checkpoint, sidecar, run-state, reflection). Every hook writer
 * calls authorizeHookWrite() BEFORE its first write and refuses on a non-ok
 * verdict: no write, a structured `binding_rejected` diagnostic, and the
 * caller's refusal path (a session hook stays exit-0 — a trace failure must
 * never block a session; the run-trace CLI exits non-zero).
 *
 * Identity resolution (T3's published hook contract, run-binding.ts §"Hook-
 * facing run-binding contract"):
 *   1. An explicit caller-supplied runId (an explicitly-addressed run, e.g.
 *      CLI --run-id) or the GUILD_RUN_ID env of the bound run's process.
 *   2. The binding nonce is CALLER-PRESENTED ONLY (rework F1): explicit
 *      caller opt → the GUILD_RUN_BINDING_REF env envelope (accepted ONLY
 *      when it names this exact run). The guard NEVER reads binding.json to
 *      recover a nonce the caller did not present — possession of a run id
 *      plus filesystem readability is not write authorization. A missing/
 *      blank nonce refuses (`binding_absent`) even for a minted OPEN run
 *      (the open-unreferenced migration posture is deleted, run-binding.ts
 *      §T3 rework F2).
 *   3. verifyRunBinding() renders the verdict — absent / not-minted /
 *      malformed / closed / mismatched all REFUSE.
 *
 * No per-root pointer file (current-run-id) is read anywhere: a hook's run is
 * GUILD_RUN_ID or its session's run (resolveHookRunId).
 */

import {
  readHookBindingEnvelope,
  verifyRunBinding,
  type BindingRejectReason,
} from "../../domains/lifecycle";
import { isWorkerProcess, resolveCurrentRun, resolveSessionAuthority } from "../../domains/lifecycle";
import { currentHookSessionKey } from "../../../hooks/lib/hook-io.js";

export type { BindingRejectReason } from "../../domains/lifecycle";

/**
 * The run a hook acts for: GUILD_RUN_ID as given, else the run of the session
 * the event belongs to (never for a worker). No pointer file is read: a root
 * with none, or with one left by an earlier version naming another run,
 * resolves the same way. Identity only; a write still needs authorizeHookWrite.
 */
export function resolveHookRunId(root: string, env: Record<string, string | undefined> = process.env as Record<string, string | undefined>): string | undefined {
  const envRunId = env["GUILD_RUN_ID"]?.trim();
  if (envRunId) return envRunId;
  if (isWorkerProcess(env)) return undefined;
  return resolveCurrentRun(root, { env: {}, session: currentHookSessionKey() })?.run_id;
}

/** The verdict a hook writer branches on before its first write. */
export type HookWriteAuth =
  | { ok: true; run_id: string; binding_ref: string }
  | {
      ok: false;
      diagnostic: "binding_rejected";
      reason: BindingRejectReason;
      run_id: string | null;
    };

export interface AuthorizeHookWriteOpts {
  /** Explicitly-addressed run (CLI --run-id / a caller that already resolved it). */
  runId?: string;
  /** Explicit caller-held nonce (preferred over the env envelope). */
  bindingRef?: string;
  /** Env seam for tests; defaults to process.env. */
  env?: Record<string, string | undefined>;
  /** The host session; defaults to the session key in the event's payload. */
  sessionKey?: { session_key: string; host_id: string } | null;
}

/**
 * Authority through the session the event belongs to: its run, when the
 * session is ready, the run is open and its binding is owner-only. Null when
 * the event names no session or the process is a worker, so the caller falls
 * through to the launched-binding path and its refusal.
 */
function authorizeFromSession(
  root: string,
  env: Record<string, string | undefined>,
  given: { session_key: string; host_id: string } | null | undefined,
  runId: string | undefined,
): HookWriteAuth | null {
  if (isWorkerProcess(env)) return null;
  const key = given === undefined ? currentHookSessionKey() : given;
  if (key === null) return null;
  const auth = resolveSessionAuthority({ root, host_id: key.host_id, session_key: key.session_key }, { env });
  if (auth.ok === false) {
    if (auth.reason === "no-session") return null;
    return reject(auth.reason === "run-closed" ? "binding_closed" : "binding_unverifiable", auth.run_id);
  }
  // Only the session's own run.
  if (runId !== undefined && runId !== auth.run_id) return null;
  const verdict = verifyRunBinding({ root, run_id: auth.run_id, binding_ref: auth.binding_ref });
  if (verdict.ok === false) return reject(verdict.reason, auth.run_id);
  return { ok: true, run_id: auth.run_id, binding_ref: auth.binding_ref };
}

function reject(reason: BindingRejectReason, run_id: string | null): HookWriteAuth {
  return { ok: false, diagnostic: "binding_rejected", reason, run_id };
}

/**
 * Resolve + verify the write-authorizing run binding for a hook writer.
 * Never throws; never reads a sentinel. A non-ok verdict means NO WRITE.
 */
export function authorizeHookWrite(
  root: string,
  opts: AuthorizeHookWriteOpts = {},
): HookWriteAuth {
  const env = opts.env ?? (process.env as Record<string, string | undefined>);
  const envelope = readHookBindingEnvelope(env);
  const envRunId = env["GUILD_RUN_ID"]?.trim();
  const runId = opts.runId ?? envelope?.run_id ?? (envRunId || undefined);
  if (!runId || (opts.bindingRef === undefined && !(envelope && envelope.run_id === runId))) {
    // No launched binding: a hook acting for the session its payload names may
    // load that session's own run's nonce. Never for a worker.
    const viaSession = authorizeFromSession(root, env, opts.sessionKey, runId);
    if (viaSession !== null) return viaSession;
  }
  if (!runId) return reject("binding_absent", null);

  // Rework F1: the nonce must be PRESENTED by the caller — explicit opt or
  // the env envelope naming this exact run. There is NO recovery from the
  // run's own binding.json: a caller that cannot present the pair is refused
  // (binding_absent), even when a loadable open record exists on disk.
  const ref =
    opts.bindingRef ??
    (envelope && envelope.run_id === runId ? envelope.binding_ref : undefined);
  if (ref === undefined || ref.trim().length === 0) {
    return reject("binding_absent", runId);
  }

  const verdict = verifyRunBinding({ root, run_id: runId, binding_ref: ref });
  if (verdict.ok === false) return reject(verdict.reason, runId);
  return { ok: true, run_id: runId, binding_ref: verdict.binding.binding_ref };
}

/** One-line structured refusal diagnostic every refusing writer emits. */
export function formatBindingRejected(hook: string, auth: HookWriteAuth): string {
  // `!== false` (literal comparison), not truthiness: the test runners compile
  // without a tsconfig (non-strict), where truthiness narrowing of a boolean
  // discriminant does not apply but literal comparison does.
  if (auth.ok !== false) return "";
  return (
    `[${hook}] binding_rejected (${auth.reason}) for run ` +
    `${auth.run_id ?? "<unresolved>"} — no write performed ` +
    `(session_context §5: writers fail closed; sentinels are intake-only).\n`
  );
}
