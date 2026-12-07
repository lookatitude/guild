/**
 * AT48: live hosts in text mode print no session id or usage. These fixtures are
 * scrubbed real stdout from Claude Code 2.1.318 (`-p --output-format json`) and
 * Codex 0.172.0 (`exec --json`); ids are replaced, everything else is verbatim.
 */
import { describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { parseHostRunEnvelope, sumUsage } from "./host-run-envelope";
import { planWrapperInvocation } from "../../src/domains/dispatch/index";
import { wrapperExecutionIdentity, wrapperUsageRecord, type CliArgs } from "../../src/runtime/cli/guild-run";

const FIX = path.join(__dirname, "..", "..", "tests", "fixtures", "host-run-envelope");
const claude = fs.readFileSync(path.join(FIX, "claude-2.1.318-output-format-json.json"), "utf8");
const codex = fs.readFileSync(path.join(FIX, "codex-0.172.0-exec-json.jsonl"), "utf8");

describe("host run envelope (real host payloads)", () => {
  it("reads Claude session id, result text and inclusive usage", () => {
    const env = parseHostRunEnvelope("claude_json", claude);
    expect(env.envelope).toBe("claude_json");
    expect(env.text).toBe("ok");
    expect(env.session_id).toBe("00000000-0000-4000-8000-000000000001");
    expect(env.usage).toEqual({
      input_inclusive: 2 + 23832 + 29341,
      output: 4,
      cache_read_subset: 23832,
      cache_write_subset: 29341,
      reasoning_subset: 0,
      cost_usd: 0.006108720000000001,
    });
    expect(env.usage_reason).toBeNull();
  });

  it("reads Codex thread id, final agent message and usage", () => {
    const env = parseHostRunEnvelope("codex_jsonl", codex);
    expect(env.envelope).toBe("codex_jsonl");
    expect(env.text).toBe("ok");
    expect(env.session_id).toBe("00000000-0000-7000-8000-000000000003");
    expect(env.usage).toEqual({
      input_inclusive: 26195,
      output: 5,
      cache_read_subset: 13952,
      cache_write_subset: 0,
      reasoning_subset: 0,
      cost_usd: null,
    });
  });

  it("falls back to raw text with usage unavailable for text-mode stdout", () => {
    const env = parseHostRunEnvelope("claude_json", "ok\n");
    expect(env).toEqual({
      envelope: "text", text: "ok\n", session_id: null, usage: null,
      usage_reason: "host output was not a recognized envelope", error: null,
    });
  });

  it("keeps failures reported only inside the envelope", () => {
    const c = parseHostRunEnvelope("claude_json", JSON.stringify({ type: "result", subtype: "error_during_execution", is_error: true, errors: ["boom"], session_id: "s-1" }));
    expect(c.error).toBe("boom");
    expect(c.session_id).toBe("s-1");
    const x = parseHostRunEnvelope("codex_jsonl", '{"type":"thread.started","thread_id":"t-1"}\n{"type":"turn.failed","error":{"message":"quota"}}\n');
    expect(x.error).toBe("quota");
    expect(parseHostRunEnvelope("codex_jsonl", codex).error).toBeNull();
  });

  it("sums spawns and nulls a counter any spawn did not report", () => {
    const a = parseHostRunEnvelope("codex_jsonl", codex).usage;
    expect(sumUsage([a, a]).usage?.output).toBe(10);
    const partial = sumUsage([a, null]);
    expect(partial.complete).toBe(false);
    expect(partial.usage?.output).toBeNull();
  });
});

describe("guild-run record from real payloads", () => {
  const parsed = { record: "/x/run-at48.json" } as CliArgs;

  it("requests the machine-readable envelope from both hosts", () => {
    const c = planWrapperInvocation({ host: "claude", mode: "ask", cwd: "/tmp", writableRoots: [], prompt: "p" });
    expect(c.args).toContain("--output-format");
    expect(c.envelope).toBe("claude_json");
    const x = planWrapperInvocation({ host: "codex", mode: "ask", cwd: "/tmp", writableRoots: [], prompt: "p" });
    expect(x.args.slice(0, 2)).toEqual(["exec", "--json"]);
    expect(x.args[x.args.length - 1]).toContain("p");
    expect(x.envelope).toBe("codex_jsonl");
  });

  it("carries session, execution identity and usage", () => {
    const spawns = [parseHostRunEnvelope("claude_json", claude)];
    const id = wrapperExecutionIdentity(parsed, null, "claude-code-cli", spawns);
    expect(id.logical_run_id).toBe("run-at48");
    expect(id.execution_id).toMatch(/^exec-[0-9a-f-]{36}$/);
    expect(id.host_session_id).toBe("00000000-0000-4000-8000-000000000001");
    expect(id.segments).toHaveLength(1);
    const usage = wrapperUsageRecord(spawns);
    expect(usage.state).toBe("reported");
    expect(usage.cost_basis).toBe("host_reported_estimate");
  });

  it("states usage loss honestly when a host reported none", () => {
    const usage = wrapperUsageRecord([parseHostRunEnvelope("codex_jsonl", "not json")]);
    expect(usage.state).toBe("unavailable");
    expect(usage.output).toBeNull();
    expect(usage.reason).toBe("host output was not a recognized envelope");
  });
});
