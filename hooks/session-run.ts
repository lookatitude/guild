#!/usr/bin/env -S npx tsx
/**
 * hooks/session-run.ts
 *
 * Events:  UserPromptSubmit, SessionStart, SessionEnd
 * Purpose: Give every session in a Guild root its own run and a session token,
 *          and end the run's life with the session.
 *
 *   UserPromptSubmit  Make sure the session owns an open run (ensureSessionRun),
 *                     starting a lightweight session run under the session's
 *                     lock when it has none. When a run is started, the prompt
 *                     is classified and the class recorded in the run as a
 *                     suggestion (no cursor: that belongs to a full run), and
 *                     the intake block is injected once: run id, token,
 *                     suggestion, initiatives and unfinished runs from the
 *                     run index. Later prompts append to the same run.
 *                     On a layout 3 root the prompt's knowledge block follows:
 *                     approved store items that match the prompt, cited.
 *   SessionStart      On source=compact|resume, issue a replacement token under
 *                     the session's lock and inject it: the model may have
 *                     lost the earlier one with the context that carried it.
 *                     Every SessionStart then runs the bounded lifetime sweep,
 *                     which never parks this session's own run.
 *   SessionEnd        Park the session's run as resumable, writing no memory,
 *                     or finish it with status closed when its transition
 *                     journal ends at the end node; then close the session. A
 *                     run with work in flight, a managed launch whose host is
 *                     running (its host exit closes it), and a run started by
 *                     an earlier version are left as they are.
 *
 * A worker (GUILD_TASK_ID, GUILD_LANE_ID or GUILD_TASK_CELL_INSTANCE_ID) does
 * nothing here. When the session lock is busy past this hook's budget (another
 * hook of the same event is starting the run), the event proceeds with no run
 * and nothing is written. Exit is always 0: this never blocks a prompt.
 */

import { defineHook, hookExit, currentHookSessionKey } from "../src/runtime/hooks/hook-io.js";
import { readHookStdin } from "../src/runtime/hooks/hook-io.js";
import { resolveGuildRoot } from "../src/domains/state/index.js";
import { defaultResolveHost, startReservedRun } from "../src/runtime/hooks/run-trace.js";
import {
  buildIntakeBlock,
  closeSessionIfNamesRun,
  ensureSessionRun,
  isWorkerProcess,
  parkRun,
  readSessionRecord,
  recordClassSuggestion,
  replaceSessionToken,
  resolveSessionAuthority,
  sweepRunLifetimes,
} from "../src/domains/lifecycle";
import { intakeKnowledgeBlock } from "../src/domains/knowledge";
import { durableGuildDir, LAYOUT_3_ACTIVATION, layout3Active, type LayoutActivation } from "../src/domains/state";
import * as fs from "node:fs";

/** How long a prompt waits for the session lock before going on without a run. */
const LOCK_BUDGET_MS = 1_500;
/** How long the session-start sweep waits for any one run's lock. */
const SWEEP_LOCK_BUDGET_MS = 250;

/** The block the model sees. The token is shown here and nowhere else. */
export function sessionBlock(runId: string, token: string, replacement: boolean): string {
  return [
    "<guild-session>",
    `run: ${runId}`,
    `session token: ${token}`,
    replacement
      ? "This replaces the session token you were given earlier; use this one from now on."
      : "Guild commands that act for this session take --session <token>. Never pass the token to a subagent, a pane, or a file.",
    "</guild-session>",
  ].join("\n");
}

/** The prompt's knowledge block, or "" (inactive root, no prompt, no approved match, or a store error). */
export function promptKnowledgeBlock(root: string, prompt: unknown, activation: LayoutActivation): string {
  if (typeof prompt !== "string" || prompt.trim() === "" || !layout3Active(root, activation)) return "";
  try {
    const block = intakeKnowledgeBlock(prompt, { cwd: root, activation });
    return block.text === "" ? "" : `<guild-knowledge>\n${block.text}\n</guild-knowledge>`;
  } catch (err) {
    process.stderr.write(`[session-run] knowledge block skipped: ${err instanceof Error ? err.message : String(err)}\n`);
    return "";
  }
}

/** The handler body. `activation` is the layout 3 release switch; tests pass a released one. */
export async function sessionRunMain(opts: { activation?: LayoutActivation } = {}): Promise<void> {
  const raw = await readHookStdin();
  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw.trim()) as unknown;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) hookExit(0);
    payload = parsed as Record<string, unknown>;
  } catch {
    hookExit(0);
  }
  if (isWorkerProcess(process.env)) hookExit(0);
  const key = currentHookSessionKey();
  if (key === null) hookExit(0);
  const cwd = process.env["GUILD_CWD"] ?? (typeof payload["cwd"] === "string" ? (payload["cwd"] as string) : process.cwd());
  const root = resolveGuildRoot(cwd);
  if (!fs.existsSync(durableGuildDir(root))) hookExit(0);
  const loc = { root, host_id: key.host_id, session_key: key.session_key };
  const event = payload["hook_event_name"];

  if (event === "SessionEnd") {
    const runId = readSessionRecord(loc)?.run_id;
    if (runId) {
      const why = parkRun(root, runId, { lockTimeoutMs: LOCK_BUDGET_MS });
      if (why === null || why === "already closed") closeSessionIfNamesRun(root, loc, runId);
      else process.stderr.write(`[session-run] session end left ${runId} open: ${why}\n`);
    }
    hookExit(0);
  }

  if (event === "SessionStart") {
    const source = payload["source"];
    let ownRun: string | null = readSessionRecord(loc)?.run_id ?? null;
    if (source === "compact" || source === "resume") {
      const token = replaceSessionToken(loc, { lockTimeoutMs: LOCK_BUDGET_MS });
      const record = token === null ? null : readSessionRecord(loc);
      if (record?.run_id) ownRun = record.run_id;
      if (token !== null && record?.run_id) process.stdout.write(sessionBlock(record.run_id, token, true) + "\n");
    }
    try {
      sweepRunLifetimes(root, { exclude: ownRun === null ? [] : [ownRun], lockTimeoutMs: SWEEP_LOCK_BUDGET_MS });
    } catch (err) {
      process.stderr.write(`[session-run] lifetime sweep skipped: ${err instanceof Error ? err.message : String(err)}\n`);
    }
    hookExit(0);
  }

  const result = ensureSessionRun({
    ...loc,
    lockTimeoutMs: LOCK_BUDGET_MS,
    start: (reserved) => {
      startReservedRun(root, defaultResolveHost, reserved, { cwd });
    },
  });
  if (result.status === "failed") {
    process.stderr.write(`[session-run] session run could not start: ${result.error}\n`);
  } else if (result.status === "ready" && result.token !== null) {
    const prompt = typeof payload["prompt"] === "string" ? (payload["prompt"] as string) : "";
    let suggestion: ReturnType<typeof recordClassSuggestion>["class"] = "other";
    const auth = resolveSessionAuthority(loc);
    try {
      if (auth.ok) suggestion = recordClassSuggestion({ root, run_id: auth.run_id, binding_ref: auth.binding_ref }, prompt).class;
    } catch (err) {
      process.stderr.write(`[session-run] class suggestion not recorded: ${err instanceof Error ? err.message : String(err)}\n`);
    }
    process.stdout.write(buildIntakeBlock({ root, run_id: result.run_id, token: result.token, suggestion }) + "\n");
  }
  const knowledge = promptKnowledgeBlock(root, payload["prompt"], opts.activation ?? LAYOUT_3_ACTIVATION);
  if (knowledge !== "") process.stdout.write(knowledge + "\n");
  hookExit(0);
}

export const hook = defineHook({
  name: "session-run",
  main: () => sessionRunMain(),
  fatal: (err: unknown) => {
    process.stderr.write(`[session-run] FATAL: ${err instanceof Error ? err.message : String(err)}\n`);
    hookExit(0);
  },
});
