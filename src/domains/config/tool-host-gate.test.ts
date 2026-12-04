/**
 * tool-host-gate.test.ts — tools are refused on a host whose deny pair is not verified.
 */

import { describe, expect, it } from "bun:test";

import { toolHostGate } from ".";
import { denyPairVerified, sessionHostId } from "./tool-host-gate";

describe("tool host gate", () => {
  it("passes Claude Code CLI and Codex CLI, whose PreToolUse deny is verified", () => {
    expect(denyPairVerified("claude-code-cli")).toBe(true);
    expect(denyPairVerified("codex-cli")).toBe(true);
    const claude = toolHostGate({ CLAUDECODE: "1" });
    expect(claude).toEqual({ ok: true, host: "claude-code-cli" });
    expect(toolHostGate({ CODEX_HOME: "/x" }).ok).toBe(true);
  });

  it("refuses an unknown host and a host whose deny pair is not verified", () => {
    expect(toolHostGate({}).ok).toBe(false);
    expect(sessionHostId({})).toBeNull();
    const cursor = toolHostGate({ CURSOR_TRACE_ID: "t" });
    expect(cursor.ok).toBe(false);
    if (!cursor.ok) expect(cursor.reason).toContain("not verified");
    expect(denyPairVerified("no-such-host")).toBe(false);
    expect(denyPairVerified(null)).toBe(false);
  });
});
