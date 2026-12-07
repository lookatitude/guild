/**
 * The operator command that shows and clears a reported run lock.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { LOCK_HOLDER_SCHEMA, breakFilePath, exclusionSentinelPath } from "../src/domains/lifecycle";
import { resolveExclusionPath, runLockCli } from "../src/runtime/cli/run-lock";

const PLUGIN_ROOT = path.resolve(__dirname, "..");

function run(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-run-lock-"));
  fs.mkdirSync(path.join(dir, "logs"), { recursive: true });
  return dir;
}

function holder(over: Record<string, unknown> = {}): string {
  return JSON.stringify({ schema_version: LOCK_HOLDER_SCHEMA, pid: process.pid, host: os.hostname(), started_at: Date.now() - 1000, acquired_at: Date.now(), token: "ab".repeat(12), ...over });
}

describe("run-lock", () => {
  test("a run directory names its per-run exclusion file; a break file names its exclusion file", () => {
    const dir = run();
    expect(resolveExclusionPath(dir)).toBe(exclusionSentinelPath(dir));
    const lock = path.join(dir, "workflow-invocations.lock");
    expect(resolveExclusionPath(lock)).toBe(lock);
    expect(resolveExclusionPath(`${lock}.break`)).toBe(lock);
  });

  test("inspect reports a holder on another host as needing the operator; clear removes it and its break file", () => {
    const dir = run();
    const excl = exclusionSentinelPath(dir);
    fs.writeFileSync(excl, holder({ host: "elsewhere.invalid" }));
    fs.writeFileSync(breakFilePath(excl), holder({ host: "elsewhere.invalid", token: "cd".repeat(12) }));
    const shown = runLockCli(["inspect", dir]);
    expect(shown.code).toBe(0);
    expect(JSON.parse(shown.stdout)).toMatchObject({ needs_operator: true, exclusion: { state: "held", liveness: "unknown" } });
    const cleared = runLockCli(["clear", dir]);
    expect(cleared.code).toBe(0);
    expect(fs.existsSync(excl) || fs.existsSync(breakFilePath(excl))).toBe(false);
  });

  test("clear refuses a holder verified alive on this host", () => {
    const dir = run();
    const excl = exclusionSentinelPath(dir);
    fs.writeFileSync(excl, holder());
    const r = runLockCli(["clear", excl]);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("refused");
    expect(fs.existsSync(excl)).toBe(true);
  });

  test("usage errors exit 2", () => {
    expect(runLockCli([]).code).toBe(2);
    expect(runLockCli(["remove", "x"]).code).toBe(2);
  });

  test("the compiled command runs under Node as `guild run-lock`", () => {
    const dir = run();
    const excl = exclusionSentinelPath(dir);
    fs.writeFileSync(excl, "");
    const r = spawnSync("node", [path.join(PLUGIN_ROOT, "runtime", "guild.js"), "run-lock", "clear", dir], { encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({ cleared: true });
    expect(fs.existsSync(excl)).toBe(false);
  });
});
