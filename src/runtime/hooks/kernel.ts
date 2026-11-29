/**
 * The hook kernel: one host-launched process per event runs every handler
 * registered for that event, merges their results by the event's rule, and fails
 * closed stage by stage (input, context, handler, output).
 *
 * Pure over its inputs. Reading stdin, encoding for a host and exiting belong to
 * the entry and the host adapter, not here.
 */

export const HOOK_EVENTS = Object.freeze([
  "SessionStart",
  "UserPromptSubmit",
  "PreToolUse",
  "PostToolUse",
  "PreCompact",
  "SubagentStop",
  "Stop",
  "TaskCreated",
  "TaskCompleted",
  "TeammateIdle",
  "SessionEnd",
  "SubagentStart",
] as const);

export type HookEvent = (typeof HOOK_EVENTS)[number];

export function isHookEvent(name: unknown): name is HookEvent {
  return typeof name === "string" && (HOOK_EVENTS as readonly string[]).includes(name);
}

/** What one handler may return. Which kinds are legal depends on the event. */
export type HandlerResult =
  | { kind: "none"; exitCode?: number }
  | { kind: "allow"; patch?: Readonly<Record<string, unknown>> }
  | { kind: "ask"; reason: string }
  | { kind: "deny"; reason: string }
  | { kind: "context"; text: string; exitCode?: number }
  | { kind: "banner"; text: string; exitCode?: number }
  | { kind: "block"; reason: string };

/**
 * `exitCode` on a non-blocking result is the host signal some events use in place
 * of a decision: a PostToolUse lint that feeds its findings back to the model, a
 * SessionStart that failed closed, a task event that rejects the task. It is not
 * legal on PreToolUse or UserPromptSubmit, which decide through their result kind.
 */

export type HandlerResultKind = HandlerResult["kind"];

/** The result kinds each event accepts. Anything else is a handler bug. */
export const RESULT_KINDS_BY_EVENT: Readonly<Record<HookEvent, readonly HandlerResultKind[]>> = Object.freeze({
  PreToolUse: Object.freeze(["none", "allow", "ask", "deny"] as const),
  UserPromptSubmit: Object.freeze(["none", "context", "block"] as const),
  SessionStart: Object.freeze(["none", "context", "banner"] as const),
  Stop: Object.freeze(["none", "context", "block"] as const),
  SubagentStop: Object.freeze(["none", "context", "block"] as const),
  PostToolUse: Object.freeze(["none", "context"] as const),
  PreCompact: Object.freeze(["none", "context"] as const),
  TaskCreated: Object.freeze(["none", "context"] as const),
  TaskCompleted: Object.freeze(["none", "context"] as const),
  TeammateIdle: Object.freeze(["none", "context"] as const),
  // A session is already over: nothing a handler returns can change that.
  SessionEnd: Object.freeze(["none"] as const),
  // The context a handler returns is delivered to the starting worker.
  SubagentStart: Object.freeze(["none", "context"] as const),
});

/** The merged outcome of one event, before a host adapter encodes it. */
export type MergedResult =
  | { kind: "none"; exitCode: number }
  | { kind: "allow"; patch: Readonly<Record<string, unknown>> }
  | { kind: "ask"; reason: string }
  | { kind: "deny"; reason: string }
  | { kind: "block"; reason: string }
  | { kind: "text"; context: string; banner: string; exitCode: number };

export interface HookInput {
  event: HookEvent;
  /** The host payload, already decoded by the host adapter. */
  payload: Readonly<Record<string, unknown>>;
  /** Tool name for tool events; absent otherwise. */
  tool?: string | undefined;
}

export interface Handler<Ctx> {
  id: string;
  events: readonly HookEvent[];
  /** A regular expression over the tool name; absent matches every tool. */
  matcher?: string;
  /** closed: a throw denies or blocks. open: a throw is logged and ignored. */
  failMode: "closed" | "open";
  /** Lower runs first. Ties break on id so the order is total. */
  order: number;
  /** Tools whose input this handler may patch (PreToolUse only). */
  patches?: readonly string[];
  run(input: HookInput, ctx: Ctx): HandlerResult | Promise<HandlerResult>;
}

/** Reason codes the kernel itself produces. */
export const KERNEL_REASONS = Object.freeze({
  inputUnreadable: "hook_input_unreadable",
  contextFailed: "hook_context_failed",
  handlerFailed: "hook_handler_failed",
  resultInvalid: "hook_result_invalid",
  patchRefused: "hook_input_patch_refused",
} as const);

export function handlersFor<Ctx>(handlers: readonly Handler<Ctx>[], event: HookEvent, tool: string | undefined): Handler<Ctx>[] {
  return handlers
    .filter((h) => h.events.includes(event))
    .filter((h) => {
      if (h.matcher === undefined || h.matcher === "*" || h.matcher === "") return true;
      if (tool === undefined) return false;
      return new RegExp(`^(?:${h.matcher})$`).test(tool);
    })
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The event's blocking result: a deny for a tool call, a block elsewhere, nothing where the event cannot block. */
export function refusal(event: HookEvent, reason: string): MergedResult {
  if (event === "PreToolUse") return { kind: "deny", reason };
  if (event === "UserPromptSubmit" || event === "Stop" || event === "SubagentStop") return { kind: "block", reason };
  return { kind: "none", exitCode: 0 };
}

interface Attributed {
  handler: { id: string; patches?: readonly string[] | undefined };
  result: HandlerResult;
}

/**
 * Merge by the event's rule.
 *   PreToolUse: deny over ask over allow. Patches are add-only, only from a
 *     handler registered for the tool, and two different values for one key deny.
 *   UserPromptSubmit: a block wins; contexts concatenate in handler order.
 *   SessionStart: context and banner text concatenate.
 *   Stop, SubagentStop: the first block wins; otherwise contexts concatenate.
 *   Everything else: contexts concatenate.
 * Where no result blocks, the first non-zero exit code a handler attached is kept.
 */
export function mergeResults(input: HookInput, results: readonly Attributed[]): MergedResult {
  const { event } = input;
  const legal = RESULT_KINDS_BY_EVENT[event];
  for (const r of results) {
    if (!legal.includes(r.result.kind)) {
      const bad = `${KERNEL_REASONS.resultInvalid}: handler ${r.handler.id} returned '${r.result.kind}' for ${event}`;
      const refused = refusal(event, bad);
      if (refused.kind !== "none") return refused;
    }
  }

  if (event === "PreToolUse") {
    const deny = results.find((r) => r.result.kind === "deny");
    if (deny && deny.result.kind === "deny") return { kind: "deny", reason: deny.result.reason };

    const original = (input.payload["tool_input"] ?? {}) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    for (const r of results) {
      if (r.result.kind !== "allow" || r.result.patch === undefined) continue;
      const keys = Object.keys(r.result.patch);
      if (keys.length === 0) continue;
      if (input.tool === undefined || !(r.handler.patches ?? []).includes(input.tool)) {
        return { kind: "deny", reason: `${KERNEL_REASONS.patchRefused}: handler ${r.handler.id} is not registered to patch ${input.tool ?? "(no tool)"}` };
      }
      for (const key of keys) {
        const value = r.result.patch[key];
        if (Object.prototype.hasOwnProperty.call(original, key)) {
          return { kind: "deny", reason: `${KERNEL_REASONS.patchRefused}: handler ${r.handler.id} would change existing key '${key}'` };
        }
        if (Object.prototype.hasOwnProperty.call(patch, key) && JSON.stringify(patch[key]) !== JSON.stringify(value)) {
          return { kind: "deny", reason: `${KERNEL_REASONS.patchRefused}: conflicting patches for key '${key}'` };
        }
        patch[key] = value;
      }
    }

    const ask = results.find((r) => r.result.kind === "ask");
    if (ask && ask.result.kind === "ask") return { kind: "ask", reason: ask.result.reason };
    if (Object.keys(patch).length > 0 || results.some((r) => r.result.kind === "allow")) return { kind: "allow", patch };
    return { kind: "none", exitCode: 0 };
  }

  if (event === "UserPromptSubmit" || event === "Stop" || event === "SubagentStop") {
    const block = results.find((r) => r.result.kind === "block");
    if (block && block.result.kind === "block") return { kind: "block", reason: block.result.reason };
  }

  const context = results.flatMap((r) => (r.result.kind === "context" && r.result.text.length > 0 ? [r.result.text] : []));
  const banner = results.flatMap((r) => (r.result.kind === "banner" && r.result.text.length > 0 ? [r.result.text] : []));
  const exitCode = event === "UserPromptSubmit" ? 0 : (results.map((r) => ("exitCode" in r.result ? (r.result.exitCode ?? 0) : 0)).find((c) => c !== 0) ?? 0);
  if (context.length === 0 && banner.length === 0) return { kind: "none", exitCode };
  return { kind: "text", context: context.join("\n\n"), banner: banner.join("\n"), exitCode };
}

export interface DispatchRequest<Ctx> {
  /** The event name the host launched the process for. */
  eventName: string;
  /** Raw stdin. */
  raw: string;
  handlers: readonly Handler<Ctx>[];
  /** Host adapter: raw stdin to a payload object. Throws on unreadable input. */
  decode(raw: string): Record<string, unknown>;
  /**
   * Activation and context. Returns null when there is no Guild root here, which
   * is the one case that is always "do nothing". A throw is a context failure.
   */
  buildContext(payload: Readonly<Record<string, unknown>>): Ctx | null | Promise<Ctx | null>;
  /** Where the kernel reports a swallowed fail-open error. */
  warn(message: string): void;
}

export interface DispatchOutcome {
  event: HookEvent | null;
  merged: MergedResult;
  /** Handler ids that ran, in order; empty when the kernel stopped earlier. */
  ran: string[];
  /** True when there was no Guild root: no output and no write. */
  inactive: boolean;
}

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * Run one event. Never throws: every failure is turned into the event's refusal
 * when a closed handler is registered for it, and into "none" otherwise.
 */
export async function dispatch<Ctx>(req: DispatchRequest<Ctx>): Promise<DispatchOutcome> {
  if (!isHookEvent(req.eventName)) {
    // An event this build does not know is never guessed at.
    return { event: null, merged: { kind: "none", exitCode: 0 }, ran: [], inactive: false };
  }
  const event = req.eventName;
  const registered = req.handlers.filter((h) => h.events.includes(event));
  const hasClosed = registered.some((h) => h.failMode === "closed");
  const fail = (reason: string): DispatchOutcome => ({
    event,
    merged: hasClosed ? refusal(event, reason) : { kind: "none", exitCode: 0 },
    ran: [],
    inactive: false,
  });

  // Stage 1: input.
  let payload: Record<string, unknown>;
  try {
    payload = req.decode(req.raw);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) throw new Error("payload is not an object");
  } catch (err) {
    req.warn(`[guild-hooks] ${event}: unreadable input: ${message(err)}`);
    return fail(KERNEL_REASONS.inputUnreadable);
  }

  // Stage 2: activation and context. No Guild root is the one silent exit.
  let ctx: Ctx | null;
  try {
    ctx = await req.buildContext(payload);
  } catch (err) {
    req.warn(`[guild-hooks] ${event}: context failed: ${message(err)}`);
    return fail(`${KERNEL_REASONS.contextFailed}: ${message(err)}`);
  }
  if (ctx === null) return { event, merged: { kind: "none", exitCode: 0 }, ran: [], inactive: true };

  // Stage 3: handlers.
  const tool = typeof payload["tool_name"] === "string" ? (payload["tool_name"] as string) : undefined;
  const input: HookInput = { event, payload, tool };
  const results: Attributed[] = [];
  const ran: string[] = [];
  for (const h of handlersFor(req.handlers, event, tool)) {
    ran.push(h.id);
    try {
      results.push({ handler: h, result: await h.run(input, ctx) });
    } catch (err) {
      req.warn(`[guild-hooks] ${event}: handler ${h.id} failed: ${message(err)}`);
      if (h.failMode === "closed") {
        const refused = refusal(event, `${KERNEL_REASONS.handlerFailed}: ${h.id}: ${message(err)}`);
        if (refused.kind !== "none") return { event, merged: refused, ran, inactive: false };
      }
    }
  }
  return { event, merged: mergeResults(input, results), ran, inactive: false };
}
