import { describe, expect, test } from "bun:test";

import { ADAPTER_LOCK } from "../../adapters/core/maps";
import { answerFor, deliveredPairs, OBSERVE_SCHEMA } from "./hosts";

const deny = { kind: "deny", reason: "no" } as const;
const context = { kind: "text", context: "c", banner: "", exitCode: 0 } as const;

describe("observe mode", () => {
  test("a verified deny is delivered on Claude Code, Copilot and Codex", () => {
    for (const host of ["claude", "copilot", "codex"] as const) {
      const out = answerFor(host, "PreToolUse", deny, {});
      expect(JSON.parse(out.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
    }
  });

  test("an answer that uses a pair not verified on the host delivers nothing and records the hypothetical decision", () => {
    // Codex UserPromptSubmit context is documented, not verified (0.172.0 proof).
    const out = answerFor("codex", "UserPromptSubmit", context, {});
    expect(out.stdout).toBe("");
    expect(out.exitCode).toBe(0);
    const record = JSON.parse(out.stderr);
    expect(record).toEqual({
      schema_version: OBSERVE_SCHEMA,
      host_id: "codex-cli",
      event: "UserPromptSubmit",
      hypothetical: "text",
      reason: null,
      pairs: { "UserPromptSubmit:context": "documented" },
    });
  });

  test("Codex SessionStart context is delivered: it is verified", () => {
    const out = answerFor("codex", "SessionStart", context, {});
    expect(JSON.parse(out.stdout).hookSpecificOutput.additionalContext).toBe("c");
  });

  test("an answer that delivers nothing is not gated", () => {
    expect(deliveredPairs("codex", "PreToolUse", { kind: "none", exitCode: 0 })).toEqual([]);
    expect(answerFor("codex", "PreToolUse", { kind: "none", exitCode: 0 }, {})).toEqual({ stdout: "", stderr: "", exitCode: 0 });
  });

  test("a Codex ask is gated as the deny it is delivered as", () => {
    expect(deliveredPairs("codex", "PreToolUse", { kind: "ask", reason: "r" })).toEqual(["PreToolUse:deny"]);
    expect(deliveredPairs("claude", "PreToolUse", { kind: "ask", reason: "r" })).toEqual(["PreToolUse:ask"]);
  });

  test("observe mode leaves the rung matrix as it is: verified hooks rungs keep their verified deny", () => {
    for (const [family, entry] of Object.entries(ADAPTER_LOCK.families)) {
      const hooks = (entry.rungs as Record<string, { evidence: string }>)["hooks"];
      if (hooks?.evidence !== "verified") continue;
      const host = entry.evidence.find((e) => e.pair === "PreToolUse:deny" && e.level === "verified")?.host_id;
      expect(host, `${family} has a verified PreToolUse:deny`).toBeDefined();
    }
  });
});
