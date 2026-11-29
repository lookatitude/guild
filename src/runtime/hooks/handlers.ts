/**
 * The handler table: which hook runs on which event, in what order, and whether
 * its failure blocks. This is the single registration point; `hooks/hooks.json`
 * only names the event.
 */

import * as fs from "node:fs";
import type { StandaloneHook } from "../../../hooks/lib/hook-io";
import { resolveGuildRoot } from "../../../hooks/lib/guild-root";
import { hook as captureTelemetry } from "../../../hooks/capture-telemetry";
import { hook as commsFormatLint } from "../../../hooks/comms-format-lint";
import { hook as detectGuildVersion } from "../../../hooks/detect-guild-version";
import { hook as gateOutcomeWriter } from "../../../hooks/gate-outcome-writer";
import { hook as leanLeadGuard } from "../../../hooks/lean-lead-guard";
import { hook as learningBackstop } from "../../../hooks/learning-backstop";
import { hook as lifecycleGate } from "../../../hooks/lifecycle-gate";
import { hook as maybeReflect } from "../../../hooks/maybe-reflect";
import { hook as postToolUse } from "../../../hooks/post-tool-use";
import { hook as preCompact } from "../../../hooks/pre-compact";
import { hook as preToolUse } from "../../../hooks/pre-tool-use";
import { hook as promptGate } from "../../../hooks/prompt-gate";
import { hook as runTraceClose } from "../../../hooks/run-trace-close";
import { hook as runTraceStart } from "../../../hooks/run-trace-start";
import { hook as sessionBanner } from "../../../hooks/session-banner";
import { hook as sessionReanchor } from "../../../hooks/session-reanchor";
import { hook as updateCheck } from "../../../hooks/update-check";
import { hook as usingGuildBootstrap } from "../../../hooks/using-guild-bootstrap";
import { hook as taskCompleted } from "../../../hooks/agent-team/task-completed";
import { hook as taskCreated } from "../../../hooks/agent-team/task-created";
import { hook as teammateIdle } from "../../../hooks/agent-team/teammate-idle";
import { durableGuildDir } from "../../domains/state";
import handlerTable from "../../../hooks/handlers.json";
import { isHookEvent, type Handler, type HookEvent } from "./kernel";
import { legacyHandler } from "./legacy";

/** What every handler is given. Built once per event, after the activation check. */
export interface HookContext {
  /** The Guild root this event belongs to. */
  root: string;
}

/** Every hook that can also run as its own process, by the name of its entry file. */
export const STANDALONE_HOOKS: Readonly<Record<string, StandaloneHook>> = Object.freeze({
  "capture-telemetry": captureTelemetry,
  "comms-format-lint": commsFormatLint,
  "detect-guild-version": detectGuildVersion,
  "gate-outcome-writer": gateOutcomeWriter,
  "lean-lead-guard": leanLeadGuard,
  "learning-backstop": learningBackstop,
  "lifecycle-gate": lifecycleGate,
  "maybe-reflect": maybeReflect,
  "post-tool-use": postToolUse,
  "pre-compact": preCompact,
  "pre-tool-use": preToolUse,
  "prompt-gate": promptGate,
  "run-trace-close": runTraceClose,
  "run-trace-start": runTraceStart,
  "session-banner": sessionBanner,
  "session-reanchor": sessionReanchor,
  "update-check": updateCheck,
  "using-guild-bootstrap": usingGuildBootstrap,
  "task-completed": taskCompleted,
  "task-created": taskCreated,
  "teammate-idle": teammateIdle,
});

/** One row of hooks/handlers.json. */
export interface HandlerRow {
  event: HookEvent;
  handler: string;
  /** The hook's source file, repo-relative. */
  source: string;
  order: number;
  fail: "closed" | "open";
  matcher?: string;
}

/** The checked-in handler table. Adding a hook to an event is one row there. */
export const HANDLER_ROWS: readonly HandlerRow[] = Object.freeze(
  (handlerTable as { handlers: HandlerRow[] }).handlers.map((row) => Object.freeze({ ...row })),
);

/**
 * One kernel handler per hook, registered on every event its rows name. A hook
 * with different orders or matchers on different events gets one handler each.
 */
export const HANDLERS: readonly Handler<HookContext>[] = Object.freeze(
  HANDLER_ROWS.map((row) => {
    const hook = STANDALONE_HOOKS[row.handler];
    if (hook === undefined) throw new Error(`hooks/handlers.json names '${row.handler}', which is not a registered hook`);
    if (!isHookEvent(row.event)) throw new Error(`hooks/handlers.json names unknown event '${String(row.event)}'`);
    return legacyHandler<HookContext>({
      hook,
      events: [row.event],
      order: row.order,
      failMode: row.fail,
      ...(row.matcher !== undefined && row.matcher !== "*" ? { matcher: row.matcher } : {}),
    });
  }),
);

/**
 * The activation check: a read-only look for a Guild root at the event's working
 * directory. With none, the kernel does nothing and writes nothing.
 */
export function buildHookContext(payload: Readonly<Record<string, unknown>>, env: NodeJS.ProcessEnv, cwd: string): HookContext | null {
  const payloadCwd = typeof payload["cwd"] === "string" ? (payload["cwd"] as string) : undefined;
  const start = env["GUILD_CWD"] ?? payloadCwd ?? cwd;
  const root = resolveGuildRoot(start);
  return fs.existsSync(durableGuildDir(root)) ? { root } : null;
}
