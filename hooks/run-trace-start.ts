#!/usr/bin/env -S npx tsx
/**
 * hooks/run-trace-start.ts
 *
 * Event:   UserPromptSubmit
 * Purpose: Emit the run_started guild.trace_event.v1 marker into the active
 *          run's logs/v1.4-events.jsonl exactly once per run (SC-B, Lane B3).
 *
 * Why UserPromptSubmit (not SessionStart): a Claude session may host several
 * distinct /guild runs, and the run-id sentinel is only written once an
 * entrypoint has called B2's startRun. UserPromptSubmit fires after that, and
 * emitRunStarted is idempotent (a run_started already present short-circuits),
 * so the FIRST prompt of a run emits the marker and subsequent prompts are
 * no-ops. If no run-id is resolvable yet (no /guild run started), this is a
 * silent no-op.
 *
 * Run-id resolution: GUILD_RUN_ID env ONLY (session_context §5 / T3b —
 * sentinels are interactive intake, never a writer identity); the emit itself
 * is binding-gated inside emitRunStarted. See lib/run-trace.ts.
 *
 * Stdin:  Claude Code UserPromptSubmit hook payload (JSON). cwd is read from it.
 * Stdout: Silent (Claude Code may consume it).
 * Stderr: Diagnostics only.
 * Exit:   Always 0 — a trace failure must never block the session.
 *
 * Runner: bundled to dist/run-trace-start.js via esbuild (hooks/package.json).
 */

import { defineHook, hookExit } from "../src/runtime/hooks/hook-io.js";
import { resolveGuildRoot } from "../src/domains/state/index.js";
import { emitRunStarted, resolveRunIdForTrace } from "../src/runtime/hooks/run-trace.js";
// L5a: host-neutral hook payload + Claude emitter. The local HookPayload is now
// the shared `GuildHookEvent`; for Claude the emitter mapping is the identity, so
// the run_started trace behavior is preserved byte-for-byte.
import { emitClaudeHookEvent, type GuildHookEvent } from "../src/domains/kernel/index.js";
import { readHookStdin } from "../src/runtime/hooks/hook-io.js";

async function main(): Promise<void> {
  const raw = await readHookStdin();
  let payload: GuildHookEvent = {};
  try {
    payload = emitClaudeHookEvent(raw);
  } catch {
    hookExit(0); // no payload → nothing to do
  }

  const cwd = process.env["GUILD_CWD"] ?? payload.cwd ?? process.cwd();
  const root = resolveGuildRoot(cwd);

  const runId = resolveRunIdForTrace(root, { GUILD_RUN_ID: process.env["GUILD_RUN_ID"] });
  if (!runId) {
    // No active /guild run — silent no-op (a bare chat session emits nothing).
    hookExit(0);
  }

  emitRunStarted(root, runId);
  hookExit(0);
}

export const hook = defineHook({
  name: "run-trace-start",
  main,
  fatal: (err: unknown) => {
    process.stderr.write(
      `[run-trace-start] FATAL: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    hookExit(0);
  },
});
