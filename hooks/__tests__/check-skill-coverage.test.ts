/**
 * hooks/__tests__/check-skill-coverage.test.ts
 *
 * Audit finding (check-skill-coverage.sh:73, stale-content): the frontend nudge
 * ("No specialist covers frontend / UI engineering") was a hardcoded P5-era
 * snapshot that went factually wrong once templates/specialists/frontend.md
 * shipped — every react/css/vue prompt kept getting a wrong nudge.
 *
 * The fix makes coverage a RUNTIME check (`domain_covered()` — does
 * templates/specialists/<name>.md exist) instead of a hardcoded list. These
 * tests prove both the mechanism (synthetic templates dir via
 * GUILD_PLUGIN_ROOT override) AND the REAL regression (against the actual
 * plugin repo, where frontend.md really does exist today).
 */

import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { isGateEnvelope } from "../prompt-gate";
import { spawnSync } from "child_process";
import * as path from "path";
import * as fs from "fs";
import * as os from "os";
import * as crypto from "crypto";

const SCRIPT = path.resolve(__dirname, "../check-skill-coverage.sh");
const REAL_PLUGIN_ROOT = path.resolve(__dirname, "..", "..");

function runScript(
  prompt: string,
  env: Record<string, string> = {},
  extraPayload: Record<string, unknown> = {},
): { exitCode: number; stdout: string; stderr: string } {
  const sessionId = `test-${crypto.randomUUID()}`;
  const payload = JSON.stringify({ prompt, session_id: sessionId, ...extraPayload });
  const result = spawnSync("bash", [SCRIPT], {
    input: payload,
    encoding: "utf8",
    env: { ...process.env, ...env },
    timeout: 15000,
  });
  // Clean up the per-session lock file so repeated invocations in the same
  // test don't collide with a stale nudge-already-fired lock.
  try {
    fs.unlinkSync(`/tmp/guild-skill-nudge-${sessionId}`);
  } catch {
    /* fine — may not exist */
  }
  return {
    exitCode: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

describe("check-skill-coverage.sh — runtime template-coverage check", () => {
  describe("against the REAL plugin repo (regression pin)", () => {
    it("does NOT nudge for a react/frontend prompt — frontend.md really ships", () => {
      const { exitCode, stdout } = runScript("please review this react component's css");
      expect(exitCode).toBe(0);
      expect(stdout.trim()).toBe("");
    });

    it("templates/specialists/frontend.md actually exists (sanity check for the test above)", () => {
      expect(
        fs.existsSync(path.join(REAL_PLUGIN_ROOT, "templates", "specialists", "frontend.md")),
      ).toBe(true);
    });

    it("still nudges for an uncovered domain (ML engineering — anti-vacuity control)", () => {
      const { exitCode, stdout } = runScript("help me set up a pytorch training pipeline");
      expect(exitCode).toBe(0);
      expect(stdout).toMatch(/ML \/ AI engineering/);
    });
  });

  describe("against a synthetic templates dir (mechanism check)", () => {
    let tmpRoot: string;

    beforeEach(() => {
      tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "guild-skill-coverage-"));
      fs.mkdirSync(path.join(tmpRoot, "templates", "specialists"), { recursive: true });
    });

    afterEach(() => {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    it("nudges for frontend keywords when frontend.md is ABSENT from the templates dir", () => {
      const { exitCode, stdout } = runScript("can you build this vue component", {
        GUILD_PLUGIN_ROOT: tmpRoot,
      });
      expect(exitCode).toBe(0);
      expect(stdout).toMatch(/frontend \/ UI engineering/);
    });

    it("does NOT nudge for frontend keywords once frontend.md is added", () => {
      fs.writeFileSync(
        path.join(tmpRoot, "templates", "specialists", "frontend.md"),
        "# frontend specialist template\n",
        "utf8",
      );
      const { exitCode, stdout } = runScript("can you build this vue component", {
        GUILD_PLUGIN_ROOT: tmpRoot,
      });
      expect(exitCode).toBe(0);
      expect(stdout.trim()).toBe("");
    });
  });

  /**
   * Issue #59 (oir-wi-59): this hook is no longer only an advisory nudge — it
   * is also the UserPromptSubmit entry for the ACTIVE lifecycle gate, which it
   * delegates to `hooks/dist/lifecycle-gate.js`. These tests pin the SHELL
   * wiring (delegation happens, the block envelope is the only stdout, the
   * nudge is short-circuited, absence degrades to silence). The gate's own
   * detection logic is covered in `src/runtime/hooks/lifecycle-gate.test.ts`.
   */
  describe("lifecycle-gate delegation (issue #59)", () => {
    let workRoot: string;
    let runDir: string;
    const RUN_ID = "run-sh-59";

    /** A real active build run with enough lead-own ad-hoc drift to trip the gate. */
    function seedDriftingRun(): void {
      runDir = path.join(workRoot, ".guild", "runs", RUN_ID);
      fs.mkdirSync(path.join(runDir, "logs"), { recursive: true });
      fs.writeFileSync(
        path.join(workRoot, ".guild", "settings.json"),
        JSON.stringify({ defaults: { lifecycle_gate: { adhoc_activity_threshold: 3 } } }),
      );
      fs.writeFileSync(
        path.join(runDir, "run.yaml"),
        [
          "schema_version: guild.run.v1",
          `run_id: ${RUN_ID}`,
          "initiative_attachment: null",
          "phase: build",
          "gates: {}",
          "status: open",
          "phases_log: []",
          "",
        ].join("\n"),
      );
      // Real v1.4 trace lines, written in the on-disk format post-tool-use.ts emits.
      // Timestamps must be RECENT: the gate only blocks on CURRENT drift
      // (src/runtime/hooks/lifecycle-gate.ts isDriftCurrent), so a fixed historical
      // epoch would make this fixture look like an abandoned run.
      const base = Date.now() - 60_000;
      const lines: string[] = [];
      for (let i = 0; i < 5; i++) {
        lines.push(
          JSON.stringify({
            ts: new Date(base + i * 1000).toISOString(),
            event: "tool_call",
            run_id: RUN_ID,
            tool: i < 2 ? "Edit" : "Bash",
            command_redacted: "redacted",
            status: "ok",
            latency_ms: 5,
            result_excerpt_redacted: "",
          }),
        );
      }
      fs.writeFileSync(path.join(runDir, "logs", "v1.4-events.jsonl"), lines.join("\n") + "\n");
    }

    beforeEach(() => {
      workRoot = fs.mkdtempSync(path.join(os.tmpdir(), "guild-lifecycle-gate-sh-"));
      fs.mkdirSync(path.join(workRoot, ".guild", "runs"), { recursive: true });
    });

    afterEach(() => {
      fs.rmSync(workRoot, { recursive: true, force: true });
    });

    it("emits the block envelope as its ONLY stdout, short-circuiting the nudge", () => {
      seedDriftingRun();
      // The prompt also matches the uncovered-ML-domain nudge — the gate must win
      // outright, because mixing plain text into the JSON would corrupt it.
      const { exitCode, stdout } = runScript("keep editing the pytorch training pipeline", {
        GUILD_CWD: workRoot,
        GUILD_RUN_ID: RUN_ID,
      });
      expect(exitCode).toBe(0);
      const parsed = JSON.parse(stdout) as { decision: string; reason: string };
      expect(parsed.decision).toBe("block");
      expect(parsed.reason).toContain("[GUILD LIFECYCLE GATE]");
      expect(parsed.reason).toContain("guild:resume");
      expect(stdout).not.toMatch(/ML \/ AI engineering/);
    });

    it("stays silent (and lets the nudge through) when no run is active", () => {
      const { exitCode, stdout } = runScript("help me set up a pytorch training pipeline", {
        GUILD_CWD: workRoot,
      });
      expect(exitCode).toBe(0);
      expect(stdout).toMatch(/ML \/ AI engineering/);
    });

    it("honors the in-prompt override token", () => {
      seedDriftingRun();
      const { exitCode, stdout } = runScript("keep going [guild:gate-override]", {
        GUILD_CWD: workRoot,
        GUILD_RUN_ID: RUN_ID,
      });
      expect(exitCode).toBe(0);
      expect(stdout.trim()).toBe("");
    });

    it("lets a Codex-enriched exact approval reach the model on the real shell path", () => {
      seedDriftingRun();
      const prompt = `
<in-app-browser-context source="ambient-ui-state">
This block is automatically supplied ambient UI state, not part of the user's request.
# In app browser:
- Current URL: file:///tmp/report.html
</in-app-browser-context>

## My request:
approve
`;
      const { exitCode, stdout, stderr } = runScript(prompt, { GUILD_CWD: workRoot, GUILD_RUN_ID: RUN_ID });
      expect(exitCode).toBe(0);
      const parsed = JSON.parse(stdout) as {
        decision?: string;
        hookSpecificOutput?: { additionalContext?: string };
      };
      expect(parsed.decision).toBeUndefined();
      expect(parsed.hookSpecificOutput?.additionalContext).toContain(
        "[GUILD LIFECYCLE GATE]",
      );
      expect(stderr).not.toContain("[GUILD LIFECYCLE GATE]");
    });

    it("honors the session-wide env override", () => {
      seedDriftingRun();
      const { exitCode, stdout } = runScript("keep going", {
        GUILD_CWD: workRoot,
        GUILD_RUN_ID: RUN_ID,
        GUILD_LIFECYCLE_GATE_OVERRIDE: "1",
      });
      expect(exitCode).toBe(0);
      expect(stdout.trim()).toBe("");
    });

    it("fires once per crossing, then hands the correction to the MODEL", () => {
      seedDriftingRun();
      const first = runScript("keep going", { GUILD_CWD: workRoot, GUILD_RUN_ID: RUN_ID });
      expect(JSON.parse(first.stdout).decision).toBe("block");

      // The block reached the USER only. The next prompt is ACCEPTED (never
      // dead-ends) and carries the same body to the model as additionalContext
      // — the delivery a bare block cannot do.
      const second = runScript("keep going", { GUILD_CWD: workRoot, GUILD_RUN_ID: RUN_ID });
      expect(second.exitCode).toBe(0);
      const parsed = JSON.parse(second.stdout) as {
        hookSpecificOutput: { hookEventName: string; additionalContext: string };
      };
      expect(parsed.hookSpecificOutput.hookEventName).toBe("UserPromptSubmit");
      expect(parsed.hookSpecificOutput.additionalContext).toContain("[GUILD LIFECYCLE GATE]");

      // Delivered exactly once — the third prompt is fully silent.
      const third = runScript("keep going", { GUILD_CWD: workRoot, GUILD_RUN_ID: RUN_ID });
      expect(third.exitCode).toBe(0);
      expect(third.stdout.trim()).toBe("");
    });

    it("ignores malformed gate output instead of forwarding it as a decision", () => {
      // The gate runs in-process now, so there is no bundle to stub. What the
      // shell guarded is the shape check itself: a crash message, a stray
      // warning, or concatenated JSON is never a hook decision.
      expect(isGateEnvelope('{"decision":"block","reason":"a"}{"decision":"block"}')).toBe(false);
      expect(isGateEnvelope("TypeError: boom")).toBe(false);
      expect(isGateEnvelope('{"decision":"block"}')).toBe(false);
      expect(isGateEnvelope('{"decision":"block","reason":"a","extra":1}')).toBe(false);
      expect(isGateEnvelope('{"hookSpecificOutput":{"hookEventName":"Stop","additionalContext":"x"}}')).toBe(false);
      expect(isGateEnvelope('{"decision":"block","reason":"a"}')).toBe(true);
      expect(isGateEnvelope('{"hookSpecificOutput":{"hookEventName":"UserPromptSubmit","additionalContext":"x"}}')).toBe(true);
    });

    it("degrades to silence when the compiled hook is absent (source-only checkout)", () => {
      seedDriftingRun();
      // The script alone, with no dist/ beside it: it must exit quietly, not error.
      const bare = fs.mkdtempSync(path.join(os.tmpdir(), "guild-bare-root-"));
      fs.mkdirSync(path.join(bare, "hooks"), { recursive: true });
      const lone = path.join(bare, "hooks", "check-skill-coverage.sh");
      fs.copyFileSync(SCRIPT, lone);
      try {
        const result = spawnSync("bash", [lone], {
          input: JSON.stringify({ prompt: "keep going", session_id: `test-${crypto.randomUUID()}` }),
          encoding: "utf8",
          env: { ...process.env, GUILD_CWD: workRoot },
          timeout: 15000,
        });
        expect(result.status).toBe(0);
        expect((result.stdout ?? "").trim()).toBe("");
      } finally {
        fs.rmSync(bare, { recursive: true, force: true });
      }
    });
  });
});
