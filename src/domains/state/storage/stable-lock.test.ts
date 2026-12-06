/**
 * The per-run lock: complete exclusion file, identity-checked release, dead
 * holder recovery under a break file, unknown and other-host holders reported,
 * and the sync and async forms sharing one implementation.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  LOCK_HOLDER_SCHEMA,
  StableLockTimeoutError,
  acquireExclusion,
  breakFilePath,
  clearReportedLock,
  exclusionHeldBy,
  exclusionSentinelPath,
  inspectExclusion,
  readLockHolder,
  releaseExclusion,
  stableLockPath,
  withStableLock,
  withStableLockAsync,
  type StableLockHolder,
} from "./stable-lock";

function tmpRun(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-lock-"));
  fs.mkdirSync(path.join(dir, "logs"), { recursive: true });
  return dir;
}

function deadPid(): number {
  return spawnSync(process.execPath, ["-e", ""]).pid as number;
}

function holderRecord(over: Partial<StableLockHolder> = {}): StableLockHolder {
  return {
    schema_version: LOCK_HOLDER_SCHEMA,
    pid: process.pid,
    host: os.hostname(),
    started_at: Date.now() - 1000,
    acquired_at: Date.now(),
    token: "ab".repeat(12),
    ...over,
  };
}

function writeHolder(file: string, h: StableLockHolder): void {
  fs.writeFileSync(file, JSON.stringify(h) + "\n");
}

function timeoutOf(fn: () => unknown): StableLockTimeoutError {
  try {
    fn();
  } catch (err) {
    if (err instanceof StableLockTimeoutError) return err;
    throw err;
  }
  throw new Error("expected a timeout");
}

describe("stable lock", () => {
  test("the exclusion file is complete while held and gone after release; the lock file stays", () => {
    const run = tmpRun();
    let seen: ReturnType<typeof readLockHolder> | null = null;
    withStableLock(run, () => {
      seen = readLockHolder(exclusionSentinelPath(run));
    });
    expect(seen!).toMatchObject({ state: "held", holder: { pid: process.pid, host: os.hostname() } });
    expect(fs.existsSync(exclusionSentinelPath(run))).toBe(false);
    expect(fs.existsSync(stableLockPath(run))).toBe(true);
    expect(fs.readdirSync(path.join(run, "logs")).sort()).toEqual([".lock"]);
  });

  test("release removes the file only while it carries the releaser's identity", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    const h = acquireExclusion(excl);
    expect(exclusionHeldBy(h)).toBe(true);
    const other = holderRecord({ token: "cd".repeat(12) });
    writeHolder(excl, other);
    expect(exclusionHeldBy(h)).toBe(false);
    expect(releaseExclusion(h)).toBe(false);
    expect(readLockHolder(excl)).toMatchObject({ state: "held", holder: { token: other.token } });
  });

  test("a dead holder is cleared under the break file and the lock is taken", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    writeHolder(excl, holderRecord({ pid: deadPid() }));
    let ran = false;
    withStableLock(run, () => {
      ran = true;
      expect(fs.existsSync(breakFilePath(excl))).toBe(false);
    }, { timeoutMs: 2_000 });
    expect(ran).toBe(true);
    expect(fs.existsSync(excl)).toBe(false);
  });

  test("a live holder is never displaced", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    const live = holderRecord({ acquired_at: Date.now() });
    writeHolder(excl, live);
    const err = timeoutOf(() => withStableLock(run, () => undefined, { timeoutMs: 300 }));
    expect(err.reason).toBe("live-holder");
    expect(err.clearCommand).toBeNull();
    expect(readLockHolder(excl)).toMatchObject({ state: "held", holder: { token: live.token } });
  });

  test("a holder on another host is reported with the clear command and not displaced", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    writeHolder(excl, holderRecord({ host: "elsewhere.invalid", pid: deadPid() }));
    const err = timeoutOf(() => withStableLock(run, () => undefined, { timeoutMs: 200 }));
    expect(err.reason).toBe("other-host");
    expect(err.clearCommand).toBe(`guild run-lock clear ${JSON.stringify(excl)}`);
    expect(err.message).toContain("guild run-lock clear");
    expect(readLockHolder(excl)).toMatchObject({ state: "held", holder: { host: "elsewhere.invalid" } });
  });

  test("a holder whose liveness cannot be determined is reported and not displaced", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    const h = holderRecord({ pid: deadPid() });
    writeHolder(excl, h);
    const err = timeoutOf(() => withStableLock(run, () => undefined, { timeoutMs: 200, liveness: () => "unknown" }));
    expect(err.reason).toBe("unknown-holder");
    expect(err.clearCommand).not.toBeNull();
    expect(readLockHolder(excl)).toMatchObject({ state: "held", holder: { token: h.token } });
  });

  test("an exclusion file without an identity is unknown: reported, not taken", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    fs.writeFileSync(excl, "");
    const err = timeoutOf(() => withStableLock(run, () => undefined, { timeoutMs: 200 }));
    expect(err.reason).toBe("no-identity");
    expect(err.clearCommand).not.toBeNull();
    expect(fs.readFileSync(excl, "utf8")).toBe("");
  });

  test("without hard links the file is created exclusively and still carries the identity", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    const noLink = (): void => {
      throw Object.assign(new Error("not supported"), { code: "EPERM" });
    };
    let inside: ReturnType<typeof readLockHolder> | null = null;
    withStableLock(run, () => {
      inside = readLockHolder(excl);
    }, { faults: { link: noLink } });
    expect(inside!).toMatchObject({ state: "held", holder: { pid: process.pid } });
    expect(fs.existsSync(excl)).toBe(false);
    // A second taker on the same filesystem still excludes.
    const h = acquireExclusion(excl, { faults: { link: noLink } });
    const err = timeoutOf(() => acquireExclusion(excl, { timeoutMs: 100, faults: { link: noLink } }));
    expect(err.reason).toBe("live-holder");
    releaseExclusion(h);
  });

  test("a break file left by a dead breaker is reported and never cleared automatically", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    writeHolder(excl, holderRecord({ pid: deadPid(), token: "11".repeat(12) }));
    writeHolder(breakFilePath(excl), holderRecord({ pid: deadPid(), token: "22".repeat(12) }));
    const err = timeoutOf(() => withStableLock(run, () => undefined, { timeoutMs: 200 }));
    expect(err.reason).toBe("stuck-breaker");
    expect(err.clearCommand).not.toBeNull();
    expect(fs.existsSync(excl)).toBe(true);
    expect(fs.existsSync(breakFilePath(excl))).toBe(true);
    expect(inspectExclusion(excl).needs_operator).toBe(true);
    expect(clearReportedLock(excl)).toMatchObject({ cleared: true });
    expect(fs.existsSync(excl) || fs.existsSync(breakFilePath(excl))).toBe(false);
    withStableLock(run, () => undefined, { timeoutMs: 200 });
  });

  test("the operator clear refuses a holder verified alive", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    writeHolder(excl, holderRecord());
    expect(clearReportedLock(excl)).toMatchObject({ cleared: false, refused: "live-holder" });
    expect(fs.existsSync(excl)).toBe(true);
  });

  test("a waiter whose break finds a different holder leaves it in place", () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    const dead = holderRecord({ pid: deadPid(), token: "33".repeat(12) });
    writeHolder(excl, dead);
    const replacement = holderRecord({ token: "44".repeat(12) });
    // While this waiter holds the break file, another process takes the lock.
    const err = timeoutOf(() =>
      withStableLock(run, () => undefined, {
        timeoutMs: 150,
        faults: { whileBreakHeld: () => writeHolder(excl, replacement) },
      }),
    );
    expect(err.reason).toBe("live-holder");
    expect(readLockHolder(excl)).toMatchObject({ state: "held", holder: { token: replacement.token } });
    expect(fs.existsSync(breakFilePath(excl))).toBe(false);
  });

  test("sync and async forms share the implementation; async waits without blocking", async () => {
    const run = tmpRun();
    const excl = exclusionSentinelPath(run);
    writeHolder(excl, holderRecord({ pid: deadPid() }));
    expect(await withStableLockAsync(run, async () => 7, { timeoutMs: 2_000 })).toBe(7);
    const h = acquireExclusion(excl);
    let ticks = 0;
    const timer = setInterval(() => (ticks += 1), 10);
    setTimeout(() => releaseExclusion(h), 150);
    const v = await withStableLockAsync(run, async () => "after", { timeoutMs: 3_000 });
    clearInterval(timer);
    expect(v).toBe("after");
    expect(ticks).toBeGreaterThan(3);
    await expect(
      withStableLockAsync(run, async () => {
        throw new Error("inner");
      }),
    ).rejects.toThrow("inner");
    expect(fs.existsSync(excl)).toBe(false);
  });

  test("a throwing critical section releases the lock", () => {
    const run = tmpRun();
    expect(() => withStableLock(run, () => {
      throw new Error("boom");
    })).toThrow("boom");
    expect(fs.existsSync(exclusionSentinelPath(run))).toBe(false);
  });
});

describe("stable lock re-entry", () => {
  test("a nested synchronous withStableLock on the same run runs at once and releases only at the outer exit", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-lock-reentry-"));
    try {
      const sentinel = exclusionSentinelPath(dir);
      const order: string[] = [];
      withStableLock(dir, () => {
        order.push("outer");
        withStableLock(dir, () => {
          order.push("inner");
          expect(fs.existsSync(sentinel)).toBe(true);
        }, { timeoutMs: 0 });
        expect(fs.existsSync(sentinel)).toBe(true);
      });
      expect(order).toEqual(["outer", "inner"]);
      expect(fs.existsSync(sentinel)).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
