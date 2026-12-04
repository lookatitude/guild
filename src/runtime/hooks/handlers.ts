/**
 * The handler table: which hook runs on which event, in what order, and whether
 * its failure blocks. This is the single registration point; `hooks/hooks.json`
 * only names the event.
 */

import * as fs from "node:fs";
import type { StandaloneHook } from "../../../hooks/lib/hook-io";
import { resolveGuildRoot } from "../../../hooks/lib/guild-root";
import { CLAUDE_DOCUMENTED_EVENT_BINDINGS } from "../../adapters";
import { durableGuildDir } from "../../domains/state";
import handlerTable from "../../../hooks/handlers.json";
import { isHookEvent, type Handler, type HookEvent } from "./kernel";
import { knowledgeEvidenceHandlers } from "./knowledge-evidence";
import { legacyHandler } from "./legacy";

/** What every handler is given. Built once per event, after the activation check. */
export interface HookContext {
  /** The Guild root this event belongs to. */
  root: string;
}

/**
 * Every hook, by the name of its entry file, as a loader. A hook's module is
 * initialised only when something runs it: one entry process pays for the hooks
 * of its own event, not for all of them (KTD29 budgets the after-edit path).
 * TRAP: a static `import` of a hook module here initialises it in every process.
 */
export const HOOK_LOADERS: Readonly<Record<string, () => Promise<StandaloneHook>>> = Object.freeze({
  "capture-telemetry": () => import("../../../hooks/capture-telemetry").then((m) => m.hook),
  "comms-format-lint": () => import("../../../hooks/comms-format-lint").then((m) => m.hook),
  "detect-guild-version": () => import("../../../hooks/detect-guild-version").then((m) => m.hook),
  "gate-outcome-writer": () => import("../../../hooks/gate-outcome-writer").then((m) => m.hook),
  "lean-lead-guard": () => import("../../../hooks/lean-lead-guard").then((m) => m.hook),
  "learning-backstop": () => import("../../../hooks/learning-backstop").then((m) => m.hook),
  "lifecycle-gate": () => import("../../../hooks/lifecycle-gate").then((m) => m.hook),
  "maybe-reflect": () => import("../../../hooks/maybe-reflect").then((m) => m.hook),
  "post-tool-use": () => import("../../../hooks/post-tool-use").then((m) => m.hook),
  "pre-compact": () => import("../../../hooks/pre-compact").then((m) => m.hook),
  "pre-tool-use": () => import("../../../hooks/pre-tool-use").then((m) => m.hook),
  "prompt-gate": () => import("../../../hooks/prompt-gate").then((m) => m.hook),
  "run-trace-close": () => import("../../../hooks/run-trace-close").then((m) => m.hook),
  "run-trace-start": () => import("../../../hooks/run-trace-start").then((m) => m.hook),
  "session-banner": () => import("../../../hooks/session-banner").then((m) => m.hook),
  "session-reanchor": () => import("../../../hooks/session-reanchor").then((m) => m.hook),
  "session-run": () => import("../../../hooks/session-run").then((m) => m.hook),
  "update-check": () => import("../../../hooks/update-check").then((m) => m.hook),
  "using-guild-bootstrap": () => import("../../../hooks/using-guild-bootstrap").then((m) => m.hook),
  "task-completed": () => import("../../../hooks/agent-team/task-completed").then((m) => m.hook),
  "task-created": () => import("../../../hooks/agent-team/task-created").then((m) => m.hook),
  "teammate-idle": () => import("../../../hooks/agent-team/teammate-idle").then((m) => m.hook),
  // Command-line tools that ship in the hook bundle. Neither has a handler row.
  "run-trace": () => import("../../../hooks/run-trace").then((m) => m.hook),
  "emit-learning-checkpoint": () => import("../../../hooks/emit-learning-checkpoint").then((m) => m.hook),
});

/**
 * Handlers written against the kernel directly. The knowledge call binding is one:
 * it returns an input patch, which a legacy hook envelope cannot carry.
 */
export function NATIVE_HANDLERS(): Handler<HookContext>[] {
  return knowledgeEvidenceHandlers<HookContext>();
}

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
export const HANDLERS: readonly Handler<HookContext>[] = Object.freeze([
  ...HANDLER_ROWS.map((row) => {
    const load = HOOK_LOADERS[row.handler];
    if (load === undefined) throw new Error(`hooks/handlers.json names '${row.handler}', which is not a registered hook`);
    if (!isHookEvent(row.event)) throw new Error(`hooks/handlers.json names unknown event '${String(row.event)}'`);
    if (CLAUDE_DOCUMENTED_EVENT_BINDINGS.some((b) => b.native_event === row.event)) {
      // A handler on an event the adapter still lists as documented-but-unbound
      // would run on a name the adapter refuses. Move the binding first.
      throw new Error(`hooks/handlers.json registers '${row.handler}' on ${row.event}, which the Claude Code adapter does not bind yet`);
    }
    return legacyHandler<HookContext>({
      name: row.handler,
      load,
      events: [row.event],
      order: row.order,
      failMode: row.fail,
      ...(row.matcher !== undefined && row.matcher !== "*" ? { matcher: row.matcher } : {}),
    });
  }),
  // Native handlers: typed results, no hook process body, no per-hook bundle.
  // They are not rows because a row names a standalone hook entry file.
  ...NATIVE_HANDLERS(),
]);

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
