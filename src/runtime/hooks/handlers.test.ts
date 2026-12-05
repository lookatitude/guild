/**
 * The handler table registers no hook on an event the Claude Code adapter lists
 * as documented but not bound yet: such a handler would run on a name the
 * adapter refuses. Checked here rather than when the table loads, so a hook
 * process does not load the adapters to check it (KTD29 after-edit budget).
 */
import { describe, expect, test } from "bun:test";

import { CLAUDE_DOCUMENTED_EVENT_BINDINGS } from "../../adapters";
import { HANDLER_ROWS } from "./handlers";

describe("the hook handler table", () => {
  test("registers no handler on an event the adapter has not bound yet", () => {
    const unbound = new Set(CLAUDE_DOCUMENTED_EVENT_BINDINGS.map((b) => b.native_event as string));
    expect(unbound.size).toBeGreaterThan(0);
    expect(HANDLER_ROWS.filter((r) => unbound.has(r.event)).map((r) => `${r.handler}@${r.event}`)).toEqual([]);
  });
});
