import { describe, expect, test } from "bun:test";
import { decodeClaudeCode, encodeClaudeCode, PREBUILT_DENY } from "./claude-code";
import { dispatch, handlersFor, KERNEL_REASONS, mergeResults, type Handler, type HandlerResult, type HookEvent } from "./kernel";

type Ctx = { root: string };
const ctx: Ctx = { root: "/repo" };

function handler(id: string, events: HookEvent[], result: HandlerResult | (() => HandlerResult), extra: Partial<Handler<Ctx>> = {}): Handler<Ctx> {
  return { id, events, failMode: "open", order: 10, run: () => (typeof result === "function" ? result() : result), ...extra };
}

function run(eventName: string, handlers: Handler<Ctx>[], payload: unknown = { tool_name: "Bash", tool_input: { command: "ls" } }, build: () => Ctx | null = () => ctx) {
  const warnings: string[] = [];
  return dispatch<Ctx>({
    eventName,
    raw: typeof payload === "string" ? payload : JSON.stringify(payload),
    handlers,
    decode: decodeClaudeCode,
    buildContext: build,
    warn: (m) => warnings.push(m),
  }).then((outcome) => ({ outcome, warnings }));
}

describe("hook kernel · merge rules", () => {
  test("PreToolUse: deny beats ask beats allow", async () => {
    const hs = [handler("a", ["PreToolUse"], { kind: "allow" }), handler("b", ["PreToolUse"], { kind: "ask", reason: "check" }), handler("c", ["PreToolUse"], { kind: "deny", reason: "no" })];
    expect((await run("PreToolUse", hs)).outcome.merged).toEqual({ kind: "deny", reason: "no" });
    expect((await run("PreToolUse", hs.slice(0, 2))).outcome.merged).toEqual({ kind: "ask", reason: "check" });
    expect((await run("PreToolUse", hs.slice(0, 1))).outcome.merged).toEqual({ kind: "allow", patch: {} });
  });

  test("UserPromptSubmit: a block wins, otherwise contexts concatenate in order", async () => {
    const a = handler("a", ["UserPromptSubmit"], { kind: "context", text: "second" }, { order: 20 });
    const b = handler("b", ["UserPromptSubmit"], { kind: "context", text: "first" }, { order: 10 });
    expect((await run("UserPromptSubmit", [a, b], { prompt: "hi" })).outcome.merged).toEqual({ kind: "text", context: "first\n\nsecond", banner: "", exitCode: 0 });
    const c = handler("c", ["UserPromptSubmit"], { kind: "block", reason: "gate" });
    expect((await run("UserPromptSubmit", [a, b, c], { prompt: "hi" })).outcome.merged).toEqual({ kind: "block", reason: "gate" });
  });

  test("SessionStart: context and banner text both concatenate", async () => {
    const hs = [handler("a", ["SessionStart"], { kind: "context", text: "ctx" }), handler("b", ["SessionStart"], { kind: "banner", text: "hello" })];
    expect((await run("SessionStart", hs, {})).outcome.merged).toEqual({ kind: "text", context: "ctx", banner: "hello", exitCode: 0 });
  });

  test("Stop: the first block wins", async () => {
    const hs = [handler("a", ["Stop"], { kind: "block", reason: "one" }, { order: 1 }), handler("b", ["Stop"], { kind: "block", reason: "two" }, { order: 2 })];
    expect((await run("Stop", hs, {})).outcome.merged).toEqual({ kind: "block", reason: "one" });
  });

  test("a result kind the event does not accept is refused, not passed through", () => {
    const merged = mergeResults({ event: "PreToolUse", payload: {}, tool: "Bash" }, [{ handler: { id: "x" }, result: { kind: "block", reason: "r" } }]);
    expect(merged.kind).toBe("deny");
    if (merged.kind === "deny") expect(merged.reason).toContain(KERNEL_REASONS.resultInvalid);
  });
});

describe("hook kernel · input patches", () => {
  const patching = (id: string, patch: Record<string, unknown>, patches: string[] = ["Bash"]) =>
    handler(id, ["PreToolUse"], { kind: "allow", patch }, { patches });

  test("a registered handler's add-only patch reaches the encoded tool input", async () => {
    const { outcome } = await run("PreToolUse", [patching("p", { retrieval_id: "r1" })]);
    expect(outcome.merged).toEqual({ kind: "allow", patch: { retrieval_id: "r1" } });
    const encoded = encodeClaudeCode("PreToolUse", outcome.merged, { command: "ls" });
    expect(JSON.parse(encoded.stdout)).toEqual({ hookSpecificOutput: { hookEventName: "PreToolUse", updatedInput: { command: "ls", retrieval_id: "r1" } } });
  });

  test("a patch from a handler not registered for the tool is refused", async () => {
    const { outcome } = await run("PreToolUse", [patching("p", { x: 1 }, ["Read"])]);
    expect(outcome.merged.kind).toBe("deny");
    if (outcome.merged.kind === "deny") expect(outcome.merged.reason).toContain(KERNEL_REASONS.patchRefused);
  });

  test("a patch that changes an existing key is refused", async () => {
    const { outcome } = await run("PreToolUse", [patching("p", { command: "rm -rf /" })]);
    expect(outcome.merged.kind).toBe("deny");
  });

  test("two patches that disagree on a key are refused; agreeing ones merge", async () => {
    expect((await run("PreToolUse", [patching("a", { k: 1 }), patching("b", { k: 2 })])).outcome.merged.kind).toBe("deny");
    expect((await run("PreToolUse", [patching("a", { k: 1 }), patching("b", { k: 1, j: 2 })])).outcome.merged).toEqual({ kind: "allow", patch: { k: 1, j: 2 } });
  });
});

describe("hook kernel · fail closed, stage by stage", () => {
  const closed = handler("gate", ["PreToolUse"], { kind: "allow" }, { failMode: "closed" });

  test("stage 1: malformed input denies when a closed handler is registered", async () => {
    const { outcome } = await run("PreToolUse", [closed], "{not json");
    expect(outcome.merged).toEqual({ kind: "deny", reason: KERNEL_REASONS.inputUnreadable });
    expect((await run("PreToolUse", [closed], "[1,2]")).outcome.merged.kind).toBe("deny");
  });

  test("stage 2: a context throw denies; no Guild root is silent and runs nothing", async () => {
    const thrown = await run("PreToolUse", [closed], undefined, () => {
      throw new Error("layout unreadable");
    });
    expect(thrown.outcome.merged.kind).toBe("deny");
    let ran = false;
    const spy = handler("spy", ["PreToolUse"], () => ((ran = true), { kind: "deny", reason: "x" }), { failMode: "closed" });
    const off = await run("PreToolUse", [spy], undefined, () => null);
    expect(off.outcome).toEqual({ event: "PreToolUse", merged: { kind: "none", exitCode: 0 }, ran: [], inactive: true });
    expect(ran).toBe(false);
  });

  test("stage 3: a closed handler's throw denies with the error; an open one is logged and ignored", async () => {
    const boom = (failMode: "closed" | "open") => handler("boom", ["PreToolUse"], () => { throw new Error("kaput"); }, { failMode });
    const closedRun = await run("PreToolUse", [boom("closed")]);
    expect(closedRun.outcome.merged.kind).toBe("deny");
    if (closedRun.outcome.merged.kind === "deny") expect(closedRun.outcome.merged.reason).toContain("kaput");
    const openRun = await run("PreToolUse", [boom("open"), handler("ok", ["PreToolUse"], { kind: "allow" })]);
    expect(openRun.outcome.merged).toEqual({ kind: "allow", patch: {} });
    expect(openRun.warnings.join("\n")).toContain("handler boom failed: kaput");
  });

  test("stage 4: an unserializable result writes the pre-built deny", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic["self"] = cyclic;
    const encoded = encodeClaudeCode("PreToolUse", { kind: "allow", patch: { c: cyclic } }, {});
    expect(encoded).toEqual({ stdout: PREBUILT_DENY, stderr: "", exitCode: 2 });
    expect(JSON.parse(PREBUILT_DENY).hookSpecificOutput.permissionDecision).toBe("deny");
  });

  test("without a closed handler a failure never blocks", async () => {
    const open = handler("telemetry", ["PostToolUse"], { kind: "none" });
    expect((await run("PostToolUse", [open], "{bad")).outcome.merged).toEqual({ kind: "none", exitCode: 0 });
  });

  test("an unknown event is refused, not guessed", async () => {
    const { outcome } = await run("MadeUpEvent", [closed]);
    expect(outcome).toEqual({ event: null, merged: { kind: "none", exitCode: 0 }, ran: [], inactive: false });
  });
});

describe("hook kernel · exit codes on non-blocking results", () => {
  test("the first non-zero exit code is kept and reaches the host", async () => {
    const hs = [
      handler("lint", ["PostToolUse"], { kind: "none", exitCode: 2 }, { order: 1 }),
      handler("ctx", ["PostToolUse"], { kind: "context", text: "note", exitCode: 1 }, { order: 2 }),
    ];
    const { outcome } = await run("PostToolUse", hs);
    expect(outcome.merged).toEqual({ kind: "text", context: "note", banner: "", exitCode: 2 });
    expect(encodeClaudeCode("PostToolUse", outcome.merged, {}).exitCode).toBe(2);
  });

  test("Stop accepts advisory context, and a block still wins over it", async () => {
    const advisory = handler("advisory", ["Stop"], { kind: "context", text: "over budget" }, { order: 1 });
    const merged = (await run("Stop", [advisory], {})).outcome.merged;
    expect(merged).toEqual({ kind: "text", context: "over budget", banner: "", exitCode: 0 });
    expect(JSON.parse(encodeClaudeCode("Stop", merged, {}).stdout)).toEqual({ hookSpecificOutput: { hookEventName: "Stop", additionalContext: "over budget" } });
    const gate = handler("gate", ["Stop"], { kind: "block", reason: "verify first" }, { order: 2 });
    expect((await run("Stop", [advisory, gate], {})).outcome.merged).toEqual({ kind: "block", reason: "verify first" });
  });
});

describe("hook kernel · handler selection", () => {
  test("matcher and order select and sort the handlers of an event", () => {
    const hs = [
      handler("write-only", ["PostToolUse"], { kind: "none" }, { matcher: "Write|Edit", order: 5 }),
      handler("all", ["PostToolUse"], { kind: "none" }, { order: 1 }),
      handler("other-event", ["Stop"], { kind: "none" }),
    ];
    expect(handlersFor(hs, "PostToolUse", "Write").map((h) => h.id)).toEqual(["all", "write-only"]);
    expect(handlersFor(hs, "PostToolUse", "Bash").map((h) => h.id)).toEqual(["all"]);
  });
});

describe("hook kernel · session end and subagent start", () => {
  test("SessionEnd accepts no decision: a block returned for it is not passed through", async () => {
    const hs = [handler("park", ["SessionEnd"], { kind: "none" })];
    expect((await run("SessionEnd", hs, {})).outcome.merged).toEqual({ kind: "none", exitCode: 0 });
    const wrong = mergeResults({ event: "SessionEnd", payload: {} }, [{ handler: { id: "x" }, result: { kind: "block", reason: "r" } }]);
    expect(wrong).toEqual({ kind: "none", exitCode: 0 });
  });

  test("SubagentStart delivers a handler's context to the starting worker", async () => {
    const hs = [handler("bundle", ["SubagentStart"], { kind: "context", text: "lane context" })];
    const merged = (await run("SubagentStart", hs, {})).outcome.merged;
    expect(merged).toEqual({ kind: "text", context: "lane context", banner: "", exitCode: 0 });
    expect(JSON.parse(encodeClaudeCode("SubagentStart", merged, {}).stdout)).toEqual({ hookSpecificOutput: { hookEventName: "SubagentStart", additionalContext: "lane context" } });
  });
});

describe("hook kernel · tool batches", () => {
  test("each call of a batch is decided once, in order; a repeat is dropped; one denial does not skip the rest", async () => {
    const { dispatchToolBatch } = await import("./batch");
    const seen: string[] = [];
    const gate = handler("gate", ["PreToolUse"], { kind: "allow" }, {
      failMode: "closed",
      run: (input) => {
        seen.push(String(input.payload["tool_use_id"]));
        return input.tool === "Bash" ? { kind: "deny", reason: "no shell" } : { kind: "allow" };
      },
    });
    const delivered = new Set<string>(["tool.before:c0"]);
    const calls = [
      { call_id: "c0", tool_name: "Read", tool_input: {} },
      { call_id: "c1", tool_name: "Bash", tool_input: { command: "ls" } },
      { call_id: "c2", tool_name: "Read", tool_input: {} },
    ];
    const out = await dispatchToolBatch<Ctx>("PreToolUse", { session_id: "s" }, calls, delivered, { handlers: [gate], buildContext: () => ctx, warn: () => {} });
    expect(seen).toEqual(["c1", "c2"]);
    expect(out.map((o) => [o.call.call_id, o.outcome.merged.kind])).toEqual([["c1", "deny"], ["c2", "allow"]]);
    expect([...delivered].sort()).toEqual(["tool.before:c0", "tool.before:c1", "tool.before:c2"]);
  });
});
