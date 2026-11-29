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
import type { Handler } from "./kernel";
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

/**
 * Order within an event follows the order the hooks had in hooks.json, so the
 * merged output reads the way the separate processes' outputs did.
 */
export const HANDLERS: readonly Handler<HookContext>[] = Object.freeze([
  legacyHandler<HookContext>({ hook: sessionBanner, events: ["SessionStart"], order: 10, failMode: "open" }),
  legacyHandler<HookContext>({ hook: detectGuildVersion, events: ["SessionStart"], order: 20, failMode: "open" }),
  legacyHandler<HookContext>({ hook: updateCheck, events: ["SessionStart"], order: 30, failMode: "open" }),
  legacyHandler<HookContext>({ hook: usingGuildBootstrap, events: ["SessionStart"], order: 40, failMode: "open" }),
  legacyHandler<HookContext>({ hook: sessionReanchor, events: ["SessionStart"], order: 50, failMode: "open" }),

  // The lifecycle gate, then the once-per-session domain nudge when the gate is silent.
  legacyHandler<HookContext>({ hook: promptGate, events: ["UserPromptSubmit"], order: 10, failMode: "open" }),
  legacyHandler<HookContext>({ hook: captureTelemetry, events: ["UserPromptSubmit", "PostToolUse", "SubagentStop"], order: 20, failMode: "open" }),
  legacyHandler<HookContext>({ hook: runTraceStart, events: ["UserPromptSubmit"], order: 30, failMode: "open" }),

  // The security gate: the one handler whose failure blocks the tool call.
  legacyHandler<HookContext>({ hook: preToolUse, events: ["PreToolUse"], order: 10, failMode: "closed" }),

  legacyHandler<HookContext>({ hook: postToolUse, events: ["PostToolUse"], order: 30, failMode: "open" }),
  legacyHandler<HookContext>({ hook: commsFormatLint, events: ["PostToolUse"], order: 40, failMode: "open", matcher: "Write|Edit" }),
  legacyHandler<HookContext>({ hook: gateOutcomeWriter, events: ["PostToolUse"], order: 50, failMode: "open", matcher: "Write|Edit" }),

  legacyHandler<HookContext>({ hook: preCompact, events: ["PreCompact"], order: 10, failMode: "open" }),

  legacyHandler<HookContext>({ hook: maybeReflect, events: ["SubagentStop", "Stop"], order: 30, failMode: "open" }),
  legacyHandler<HookContext>({ hook: runTraceClose, events: ["Stop"], order: 40, failMode: "open" }),
  legacyHandler<HookContext>({ hook: learningBackstop, events: ["Stop"], order: 50, failMode: "open" }),
  legacyHandler<HookContext>({ hook: leanLeadGuard, events: ["Stop"], order: 60, failMode: "open" }),
  legacyHandler<HookContext>({ hook: lifecycleGate, events: ["Stop"], order: 70, failMode: "open" }),

  legacyHandler<HookContext>({ hook: taskCreated, events: ["TaskCreated"], order: 10, failMode: "open" }),
  legacyHandler<HookContext>({ hook: taskCompleted, events: ["TaskCompleted"], order: 10, failMode: "open" }),
  legacyHandler<HookContext>({ hook: teammateIdle, events: ["TeammateIdle"], order: 10, failMode: "open" }),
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
