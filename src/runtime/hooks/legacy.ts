/**
 * Wraps a hook that was written as its own process (it reads stdin, writes a
 * Claude Code envelope to stdout and exits) as a kernel handler with a typed
 * result. The hook body is unchanged; this is the only place that reads the
 * envelope back.
 */

import { runInKernel, type StandaloneHook } from "../../../hooks/lib/hook-io";
import type { Handler, HandlerResult, HookEvent } from "./kernel";

/** Events on which Claude Code adds plain (non-JSON) stdout to the model's context. */
const PLAIN_TEXT_IS_CONTEXT: ReadonlySet<HookEvent> = new Set<HookEvent>(["SessionStart", "UserPromptSubmit"]);

/** Read one hook's captured output back into a typed result. */
export function resultFromOutput(event: HookEvent, stdout: string, exitCode: number): HandlerResult {
  const text = stdout.trim();
  const withExit = <T extends { kind: "none" | "context" | "banner" }>(r: T): T & { exitCode?: number } =>
    exitCode !== 0 && event !== "PreToolUse" && event !== "UserPromptSubmit" ? { ...r, exitCode } : r;
  if (text.length === 0) {
    // On PreToolUse a bare exit 2 is how a hook blocks without an envelope.
    if (event === "PreToolUse" && exitCode === 2) return { kind: "deny", reason: "blocked by hook (exit 2)" };
    return withExit({ kind: "none" });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return PLAIN_TEXT_IS_CONTEXT.has(event) ? withExit({ kind: "context", text: stdout.replace(/\n+$/, "") }) : withExit({ kind: "none" });
  }
  const obj = parsed as Record<string, unknown>;
  if (obj["decision"] === "block") return { kind: "block", reason: typeof obj["reason"] === "string" ? obj["reason"] : "" };
  const specific = obj["hookSpecificOutput"];
  if (specific !== null && typeof specific === "object") {
    const hso = specific as Record<string, unknown>;
    const decision = hso["permissionDecision"];
    const reason = typeof hso["permissionDecisionReason"] === "string" ? (hso["permissionDecisionReason"] as string) : "";
    if (decision === "deny") return { kind: "deny", reason };
    if (decision === "ask") return { kind: "ask", reason };
    if (decision === "allow") return { kind: "allow" };
    if (typeof hso["additionalContext"] === "string") return withExit({ kind: "context", text: hso["additionalContext"] as string });
  }
  if (typeof obj["systemMessage"] === "string") return withExit({ kind: "banner", text: obj["systemMessage"] as string });
  // An envelope this adapter does not know is a bug to surface, never to guess at.
  throw new Error(`unrecognized hook envelope: ${text.slice(0, 120)}`);
}

export interface LegacyHandlerSpec {
  name: string;
  /** Loads the hook's module on first use. */
  load: () => Promise<StandaloneHook>;
  events: readonly HookEvent[];
  order: number;
  failMode: "closed" | "open";
  matcher?: string;
}

export function legacyHandler<Ctx>(spec: LegacyHandlerSpec): Handler<Ctx> {
  const handler: Handler<Ctx> = {
    id: spec.name,
    events: Object.freeze([...spec.events]),
    order: spec.order,
    failMode: spec.failMode,
    ...(spec.matcher !== undefined ? { matcher: spec.matcher } : {}),
    async run(input) {
      const raw = JSON.stringify(input.payload);
      const hook = await spec.load();
      // The hook's own fatal path runs inside the same frame, so what it writes
      // and the code it exits with are honoured exactly as when it ran alone.
      const captured = await runInKernel(raw, async () => {
        try {
          await hook.main();
        } catch (err) {
          if (err instanceof Error && err.name === "HookExit") throw err;
          hook.fatal(err);
        }
      });
      return resultFromOutput(input.event, captured.stdout, captured.exitCode);
    },
  };
  return Object.freeze(handler);
}
