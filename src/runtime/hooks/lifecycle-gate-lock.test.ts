/**
 * The lifecycle gate performs no state write when it cannot take the run lock.
 *
 * The gate reads the trace under the same lock before its own transaction, so
 * holding the lock for the whole call would block the read instead. The lock
 * module is wrapped so that a live holder takes the lock at the exact moment
 * the gate asks for its transaction lock (the 1s gate timeout); the real lock
 * then refuses the gate.
 */
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import * as realLock from "../../domains/lifecycle";

let holdOnGateLock = false;
let heldBytes = "";

mock.module(path.join(import.meta.dir, "..", "..", "..", "hooks", "lib", "v1.4", "v1.4-lock.ts"), () => ({
  stableLockPath: realLock.stableLockPath,
  exclusionSentinelPath: realLock.exclusionSentinelPath,
  breakFilePath: realLock.breakFilePath,
  initStableLockfile: realLock.initStableLockfile,
  withStableLockAsync: realLock.withStableLockAsync,
  clearStaleExclusionSentinel: realLock.clearStaleExclusionSentinel,
  LOCK_HOLDER_SCHEMA: realLock.LOCK_HOLDER_SCHEMA,
  StableLockTimeoutError: realLock.StableLockTimeoutError,
  withStableLock: <T>(runDir: string, fn: () => T, opts: realLock.WithStableLockOpts = {}): T => {
    if (holdOnGateLock && opts.timeoutMs === 1_000) {
      const holder = {
        schema_version: realLock.LOCK_HOLDER_SCHEMA,
        pid: process.pid,
        host: os.hostname(),
        started_at: Date.now() - 1000,
        acquired_at: Date.now(),
        token: "9a".repeat(12),
      };
      heldBytes = JSON.stringify(holder);
      fs.mkdirSync(path.join(runDir, "logs"), { recursive: true });
      fs.writeFileSync(realLock.exclusionSentinelPath(runDir), heldBytes);
    }
    return realLock.withStableLock(runDir, fn, opts);
  },
}));

const gate = await import("./lifecycle-gate");
const { appendEvent } = await import("../../../hooks/lib/v1.4/log-jsonl");
const { upsertLane } = await import("../../domains/lifecycle");

const RUN_ID = "run-gate-lock";
let root = "";
let runDir = "";

function env(): NodeJS.ProcessEnv {
  const e: NodeJS.ProcessEnv = { ...process.env };
  delete e[gate.ENV_OVERRIDE_VAR];
  delete e["GUILD_LANE_ID"];
  delete e["GUILD_TASK_ID"];
  delete e["GUILD_RUN_DIR"];
  return e;
}

beforeEach(() => {
  holdOnGateLock = false;
  root = fs.mkdtempSync(path.join(os.tmpdir(), "lifecycle-gate-lock-"));
  runDir = path.join(root, ".guild", "runs", RUN_ID);
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "runs", "current-run-id"), RUN_ID);
  fs.writeFileSync(
    path.join(runDir, "run.yaml"),
    ["schema_version: guild.run.v1", `run_id: ${RUN_ID}`, "initiative_attachment: null", "phase: build", "gates: {}", "status: open", "phases_log: []", "settings_ref:", "  path: resolved-settings.json", "  effective_backend: team", ""].join("\n"),
  );
  fs.writeFileSync(path.join(root, ".guild", "settings.json"), JSON.stringify({ defaults: { lifecycle_gate: { adhoc_activity_threshold: 5 } } }));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("lifecycle gate without its lock", () => {
  it("evaluateLifecycleGate writes no gate state and delivers the firing as context, not a block", async () => {
    const base = Date.now() - 20 * 60 * 1000;
    for (let i = 0; i < 6; i++) {
      appendEvent(runDir, { ts: new Date(base + i * 1000).toISOString(), event: "tool_call", run_id: RUN_ID, tool: i < 3 ? "Edit" : "Bash", command_redacted: "x", status: "ok", latency_ms: 5, result_excerpt_redacted: "" });
    }
    holdOnGateLock = true;
    const r = await gate.evaluateLifecycleGate(root, RUN_ID, "keep going", env());
    expect(r.block).toBeNull();
    expect(r.context).toContain(gate.LIFECYCLE_GATE_MARKER);
    expect(fs.existsSync(gate.gateStatePath(runDir))).toBe(false);
    expect(fs.readFileSync(realLock.exclusionSentinelPath(runDir), "utf8")).toBe(heldBytes);

    // With the lock available the same crossing is recorded and blocks.
    holdOnGateLock = false;
    fs.rmSync(realLock.exclusionSentinelPath(runDir));
    const locked = await gate.evaluateLifecycleGate(root, RUN_ID, "keep going", env());
    expect(locked.block).toContain(gate.LIFECYCLE_GATE_MARKER);
    expect(gate.loadGateState(runDir)?.last_fired_at_count).toBe(6);
  });

  it("evaluateCloseGate writes no close state", async () => {
    upsertLane(runDir, { runId: RUN_ID }, "lane-a", { status: "done", receipt_ref: "handoffs/backend-t1.md" } as never);
    fs.mkdirSync(path.join(runDir, "handoffs"), { recursive: true });
    fs.writeFileSync(
      path.join(runDir, "handoffs", "backend-t1.md"),
      ["---", "schema_version: guild.handoff_receipt.v1", "task_id: backend-t1", "---", "", "```guild.handoff.v2", JSON.stringify({ work_item: "backend-t1", status: "done", pr_url: "https://example.test/pr/1", changed_files: ["a.ts"], evidence: ["e"], codex: { verdict: "SATISFIED", rounds: 1 } }), "```", ""].join("\n"),
    );
    holdOnGateLock = true;
    const r = await gate.evaluateCloseGate(root, RUN_ID, env());
    expect(r.advisory).toContain(gate.CLOSE_GATE_MARKER);
    expect(fs.existsSync(gate.closeStatePath(runDir))).toBe(false);
    expect(fs.readFileSync(realLock.exclusionSentinelPath(runDir), "utf8")).toBe(heldBytes);
  });
});
