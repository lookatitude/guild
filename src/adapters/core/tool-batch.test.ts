import { describe, expect, test } from "bun:test";
import { CLAUDE_DOCUMENTED_EVENT_BINDINGS, CLAUDE_NATIVE_EVENT_BINDINGS, expandToolBatch, NORMALIZED_EVENT_VOCABULARY_VERSION, type BatchedToolCall } from "..";
import { isNeutralEventName, NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V3, NEUTRAL_EVENT_NAMES_V2, NEUTRAL_NORMATIVE_EVENT_VERSION } from "../../domains/lifecycle";
import { RECEIPT_EVENT_NAMES } from "../../domains/telemetry";

const call = (id: string | null, tool = "Read"): BatchedToolCall => ({ call_id: id, tool_name: tool, tool_input: {} });

describe("tool.batch expansion", () => {
  test("a batch becomes one event per call, in the batch's order", () => {
    const out = expandToolBatch("tool.before", [call("a", "Read"), call("b", "Write"), call("c", "Bash")], new Set());
    expect(out.map((e) => [e.normalized_event, e.call.call_id, e.call.tool_name])).toEqual([
      ["tool.before", "a", "Read"],
      ["tool.before", "b", "Write"],
      ["tool.before", "c", "Bash"],
    ]);
  });

  test("a call already delivered for the session is dropped, within and across batches", () => {
    const delivered = new Set<string>();
    expect(expandToolBatch("tool.before", [call("a"), call("a"), call("b")], delivered).map((e) => e.call.call_id)).toEqual(["a", "b"]);
    expect(expandToolBatch("tool.before", [call("b"), call("c")], delivered).map((e) => e.call.call_id)).toEqual(["c"]);
  });

  test("before and after are separate deliveries of the same call", () => {
    const delivered = new Set<string>();
    expect(expandToolBatch("tool.before", [call("a")], delivered)).toHaveLength(1);
    expect(expandToolBatch("tool.after", [call("a")], delivered)).toHaveLength(1);
  });

  test("a call with no id cannot be de-duplicated and is always delivered", () => {
    const delivered = new Set<string>();
    expect(expandToolBatch("tool.before", [call(null), call(null)], delivered)).toHaveLength(2);
  });
});

describe("Claude Code events documented but not bound yet", () => {
  test("each has an image in the vocabulary and is not also in the bound table", () => {
    const bound = new Set(CLAUDE_NATIVE_EVENT_BINDINGS.map((b) => b.native_event));
    expect(CLAUDE_DOCUMENTED_EVENT_BINDINGS).toEqual([]);
    expect(CLAUDE_NATIVE_EVENT_BINDINGS.find((b) => b.native_event === "SubagentStart")?.normalized_event).toBe("subagent.start");
    expect(CLAUDE_NATIVE_EVENT_BINDINGS.find((b) => b.native_event === "SessionEnd")?.normalized_event).toBe("session.end");
    for (const b of CLAUDE_DOCUMENTED_EVENT_BINDINGS) {
      expect(isNeutralEventName(b.normalized_event)).toBe(true);
      expect(bound.has(b.native_event)).toBe(false);
    }
  });
});

describe("the three v3 names are accounted for everywhere they are listed", () => {
  test("Claude Code binds session.end and subagent.start and has no batch event; receipts accept all three", () => {
    const documented = ["subagent.start", "session.end"];
    for (const n of documented) expect(CLAUDE_NATIVE_EVENT_BINDINGS.some((b) => b.normalized_event === n)).toBe(true);
    expect([...documented, "tool.batch"].sort()).toEqual([...NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V3].sort());
    expect([...RECEIPT_EVENT_NAMES].filter((n) => !(NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V3 as readonly string[]).includes(n))).toEqual([...NEUTRAL_EVENT_NAMES_V2]);
  });
});

describe("the adapter's vocabulary version", () => {
  test("is the core's normative version, though the adapter may not import it at run time", () => {
    expect(NORMALIZED_EVENT_VOCABULARY_VERSION).toBe(NEUTRAL_NORMATIVE_EVENT_VERSION);
  });
});
