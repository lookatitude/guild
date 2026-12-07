/**
 * The PreToolUse hook is the security gate: when the hook itself throws on a
 * Guild root, the tool call must be denied. Outside a Guild root it stays silent.
 */
import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { denyOnThrow, type FailClosedIo } from "../pre-tool-use";

function capture(cwd: string): { io: FailClosedIo; out: string[]; err: string[]; codes: number[] } {
  const out: string[] = [];
  const err: string[] = [];
  const codes: number[] = [];
  return {
    io: { cwd, stdout: (t) => out.push(t), stderr: (t) => err.push(t), exit: (c) => codes.push(c) },
    out,
    err,
    codes,
  };
}

function tempDir(withGuild: boolean): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-ptu-fail-closed-")));
  if (withGuild) fs.mkdirSync(path.join(dir, ".guild"));
  return dir;
}

describe("pre-tool-use fail-closed wrapper", () => {
  test("a thrown error on a Guild root denies the tool call", () => {
    const dir = tempDir(true);
    try {
      const c = capture(dir);
      denyOnThrow(new Error("boom"), c.io);
      expect(c.codes).toEqual([2]);
      expect(c.out).toHaveLength(1);
      const decision = JSON.parse(c.out[0] as string) as {
        hookSpecificOutput: { hookEventName: string; permissionDecision: string; permissionDecisionReason: string };
      };
      expect(decision.hookSpecificOutput.hookEventName).toBe("PreToolUse");
      expect(decision.hookSpecificOutput.permissionDecision).toBe("deny");
      expect(decision.hookSpecificOutput.permissionDecisionReason).toContain("boom");
      expect(c.err.join("")).toContain("fatal: [pre-tool-use] boom");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a non-Error throw still denies", () => {
    const dir = tempDir(true);
    try {
      const c = capture(dir);
      denyOnThrow("plain string", c.io);
      expect(c.codes).toEqual([2]);
      expect(c.out.join("")).toContain('"permissionDecision":"deny"');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("outside a Guild root the hook stays silent and does not block", () => {
    const dir = tempDir(false);
    try {
      const c = capture(dir);
      denyOnThrow(new Error("boom"), c.io);
      expect(c.codes).toEqual([0]);
      expect(c.out).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
