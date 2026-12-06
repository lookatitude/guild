/**
 * src/domains/lifecycle/intake/session-binding.ts — `guild.session_binding.v1` (KTD22).
 * The read side (detection, path, reader) is config/models/session-identity.ts.
 *
 * The run record is the ONLY home for host and model identity. Every new `/guild`
 * session detects the host family and model family from the T0 process, writes
 * this envelope once, and every dispatch in that run copies its ids from here.
 *
 * Three rules the shape enforces:
 *
 *   1. IMMUTABLE for the run. A crash resume re-reads the binding; it never
 *      re-detects, because in-flight assignments already named a host.
 *   2. A mid-run host change is REFUSED with a continuation offer — continue as a
 *      new run on this host, or return to the original host. Never a silent rebind.
 *   3. UNKNOWN IS UNKNOWN. A host Guild cannot identify does not resolve to Claude
 *      defaults; evidence stays `unknown` and the tier map stays empty, so the
 *      caller degrades honestly instead of dispatching to the wrong provider.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { reservedIdentityFieldsIn } from "../../kernel";
import { assertRunKindAllows, claimRunKind, processEnv } from "../../state";
import {
  detectSession,
  isUnknownHost,
  readSessionBinding,
  SESSION_BINDING_V1_FIELDS,
  sessionBindingPath,
  UNKNOWN_HOST_FAMILY,
  UNKNOWN_MODEL_FAMILY,
  type DetectedSession,
  type PromptComposeRef,
  type SessionBinding,
} from "../../config";

/** The one refusal text, so the race path and the read path cannot drift apart. */
function refusal(existing: SessionBinding, thisHost: string): string {
  return (
    `run ${existing.run_id} is bound to host family '${existing.host_family}'; ` +
    `this session is '${thisHost}'. Guild does not rebind a run in flight — ` +
    `in-flight assignments already named a host.\n` +
    `  Continue as a NEW run on this host:  guild resume --new-run\n` +
    `  Or return to the original host ('${existing.host_family}') and resume this run.`
  );
}

export type BindResult =
  | { ok: true; binding: SessionBinding; created: boolean }
  | { ok: false; reason: "host_changed_mid_run"; message: string; existing: SessionBinding };

export interface BindSessionOptions {
  runDir: string;
  runId: string;
  detected: DetectedSession;
  promptCompose: PromptComposeRef;
  /** Tier→model map from the adapter. Empty for an unknown host — never guessed. */
  models?: SessionBinding["models"];
  now?: () => Date;
}

/**
 * Bind this session to this run.
 *
 * - No binding yet → write one and return `created: true`.
 * - Binding exists for the SAME host family → return it unchanged (crash resume).
 * - Binding exists for a DIFFERENT host family → refuse with the continuation offer.
 */
export function bindSession(opts: BindSessionOptions): BindResult {
  const existing = readSessionBinding(opts.runDir);
  if (existing) {
    if (existing.host_family !== opts.detected.host_family) {
      return {
        ok: false,
        reason: "host_changed_mid_run",
        existing,
        message: refusal(existing, opts.detected.host_family),
      };
    }
    return { ok: true, binding: existing, created: false };
  }

  const now = (opts.now ?? (() => new Date()))().toISOString();
  const binding: SessionBinding = {
    schema_version: "guild.session_binding.v1",
    run_id: opts.runId,
    host_family: opts.detected.host_family,
    surface: opts.detected.surface,
    detected_at: now,
    // An unknown host gets NO tier map. An empty map is a blocked dispatch; a
    // guessed map is a wrong one.
    models: isUnknownHost(opts.detected) ? {} : (opts.models ?? {}),
    model_family: opts.detected.model_family,
    prompt_compose: opts.promptCompose,
    evidence: opts.detected.evidence,
  };

  fs.mkdirSync(opts.runDir, { recursive: true });
  // R01: a v1 session binding claims the run as v1 first; a v2 logical run
  // that claimed first makes this throw (RunKindConflictError) before any write.
  claimRunKind(opts.runDir, "v1");
  const created = createExclusive(sessionBindingPath(opts.runDir), binding);
  if (created) return { ok: true, binding, created: true };

  // Someone else won the race between the read above and this write. Re-read and
  // answer from THEIR binding, which is now the run's identity: same host family
  // is a resume, a different one is the refusal with the continuation offer. A
  // last-write-wins rename here would have let the loser silently overwrite the
  // winner and rebind a run mid-flight (codex G-lane r1 P1-5).
  const winner = readSessionBinding(opts.runDir);
  if (winner === null) {
    // The file exists but is unreadable or malformed. Refuse rather than clobber:
    // an unparseable binding is an operator problem, not a licence to rebind.
    return {
      ok: false,
      reason: "host_changed_mid_run",
      existing: binding,
      message:
        `run ${opts.runId} already has a session binding that cannot be read. ` +
        `Guild will not overwrite it. Inspect ${sessionBindingPath(opts.runDir)}, ` +
        `or continue as a NEW run on this host: guild resume --new-run`,
    };
  }
  if (winner.host_family !== opts.detected.host_family) {
    return { ok: false, reason: "host_changed_mid_run", existing: winner, message: refusal(winner, opts.detected.host_family) };
  }
  return { ok: true, binding: winner, created: false };
}

/**
 * Create `file` only if it does not exist, atomically.
 *
 * `wx` is the whole point: `open(O_CREAT|O_EXCL)` is one syscall, so of two
 * processes reaching it at the same instant exactly one creates the file and the
 * other gets EEXIST. The previous write went through a SHARED temp filename plus
 * `rename`, which is last-write-wins AND lets two binds interleave on the same
 * temp path — two hosts could both believe they had bound the run.
 *
 * Returns true when THIS caller created the file.
 */
function createExclusive(file: string, binding: SessionBinding): boolean {
  try {
    fs.writeFileSync(file, `${JSON.stringify(binding, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw e;
  }
}

// ── The one call a run-start entrypoint makes ────────────────────────────────

/**
 * Compose the session's prompt reference and bind it to `runId` on the run record.
 *
 * `writeFile` is the caller's fs seam so run-lifecycle can keep its single
 * injected writer (and its fixtures keep working); when omitted the real fs is
 * used. `composeHash` lets the caller pass the hash `composePrompt` produced —
 * config does not import the prompting domain, so the hash arrives as a value.
 */
/**
 * The caller's filesystem, when it has one of its own (run-lifecycle drives an
 * in-memory fs in its fixtures and must see this file in the same map as the rest
 * of the run record).
 *
 * `exists` is REQUIRED alongside `writeFile`: a seam cannot offer `O_EXCL`, so the
 * seam path is check-then-write. That is sound HERE and only here — `startRun`
 * mints a fresh, collision-guarded run id before it binds, so no second process is
 * writing this run's binding at creation time. The race the contract cares about is
 * two hosts binding an ALREADY EXISTING run, and that path goes through
 * `bindSession`, which is exclusive.
 */
export interface BindFsSeam {
  exists(absPath: string): boolean;
  writeFile(absPath: string, contents: string): void;
  /** Optional: without it an existing binding cannot be read back through the seam. */
  readFile?(absPath: string): string | null;
}

export interface BindForRunOptions {
  now?: () => Date;
  runDir: string;
  runId: string;
  env?: NodeJS.ProcessEnv;
  promptCompose?: PromptComposeRef;
  models?: SessionBinding["models"];
  /** Both members or neither; passing `writeFile` without `exists` is refused. */
  fs?: BindFsSeam;
}

export function bindSessionForRun(opts: BindForRunOptions): BindResult {
  const detected = detectSession(opts.env ?? processEnv());
  const promptCompose: PromptComposeRef =
    opts.promptCompose ?? { dialect_id: "dialect:none", overlay_ids: [], hash: "" };
  const seam = opts.fs;

  // No seam → the real filesystem, and the exclusive create with it.
  if (seam === undefined) {
    return bindSession({ runDir: opts.runDir, runId: opts.runId, detected, promptCompose, models: opts.models, now: opts.now });
  }

  const file = sessionBindingPath(opts.runDir);
  // R01: the seam cannot claim exclusively; refuse a run recorded as v2 before
  // reading, resuming or writing anything.
  assertRunKindAllows(opts.runDir, "v1", { readFile: (f) => seam.readFile?.(f) ?? null, exists: (f) => seam.exists(f) });
  if (seam.exists(file)) {
    // Already bound in the caller's fs: same host resumes, a different host is
    // refused with the continuation offer — never a silent rebind.
    const raw = seam.readFile?.(file) ?? null;
    let existing: SessionBinding | null = null;
    try {
      const parsed = raw === null ? null : (JSON.parse(raw) as SessionBinding);
      existing = parsed?.schema_version === "guild.session_binding.v1"
        && reservedIdentityFieldsIn(parsed, SESSION_BINDING_V1_FIELDS).length === 0 ? parsed : null;
    } catch {
      existing = null;
    }
    if (existing && existing.host_family !== detected.host_family) {
      return { ok: false, reason: "host_changed_mid_run", existing, message: refusal(existing, detected.host_family) };
    }
    if (existing) return { ok: true, binding: existing, created: false };
    // Present but unreadable (including a seam with no readFile), malformed, or
    // carrying reserved identity fields: refuse and keep its bytes, as bindSession does.
    {
      return {
        ok: false,
        reason: "host_changed_mid_run",
        existing: { schema_version: "guild.session_binding.v1", run_id: opts.runId, host_family: UNKNOWN_HOST_FAMILY, surface: "", detected_at: "", models: {}, model_family: UNKNOWN_MODEL_FAMILY, prompt_compose: promptCompose, evidence: { cheap: "unknown", mid: "unknown", powerful: "unknown" } },
        message: `run ${opts.runId} already has a session binding that cannot be read. Guild will not overwrite it. Inspect ${file}, or continue as a NEW run on this host: guild resume --new-run`,
      };
    }
  }

  const binding: SessionBinding = {
    schema_version: "guild.session_binding.v1",
    run_id: opts.runId,
    host_family: detected.host_family,
    surface: detected.surface,
    detected_at: (opts.now ?? (() => new Date()))().toISOString(),
    models: isUnknownHost(detected) ? {} : (opts.models ?? {}),
    model_family: detected.model_family,
    prompt_compose: promptCompose,
    evidence: detected.evidence,
  };
  seam.writeFile(file, `${JSON.stringify(binding, null, 2)}\n`);
  return { ok: true, binding, created: true };
}
