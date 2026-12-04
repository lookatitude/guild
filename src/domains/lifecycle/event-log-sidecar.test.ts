/**
 * The sidecar's three mutations (append, consume, sweep) go through one helper
 * that takes the run lock on every platform and replaces the file by rename.
 */
import { describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { appendSidecarPre, consumeSidecarPre, sweepOrphanedSidecarFull } from "./event-log-sidecar";
import { sidecarPath } from "./event-log-writer";
import { exclusionSentinelPath } from "../state";

const FIXTURE = path.join(__dirname, "__fixtures__", "sidecar-worker.ts");
const BUN = Bun.which("bun") ?? "bun";

function tmpRun(): string {
  // A real run path: the run-write guard locks only a directory under .guild/runs/.
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "guild-sidecar-")), ".guild", "runs", "run-20261204-000000-sidecar");
  fs.mkdirSync(path.join(dir, "logs"), { recursive: true });
  return dir;
}

function seed(runDir: string): string {
  const old = new Date(Date.now() - 3_600_000).toISOString();
  const lines = [
    { run_id: "run-sidecar", tool: "Bash", ts_pre: old, command_redacted: "echo stale", call_id: "stale-1" },
    { run_id: "run-sidecar", tool: "Bash", ts_pre: new Date().toISOString(), command_redacted: "echo keep", call_id: "keep-1" },
    { run_id: "run-sidecar", tool: "Bash", ts_pre: new Date().toISOString(), command_redacted: "echo keep2", call_id: "keep-2" },
  ];
  const text = lines.map((l) => JSON.stringify(l)).join("\n") + "\n";
  fs.writeFileSync(sidecarPath(runDir), text);
  return text;
}

function ids(runDir: string): string[] {
  const text = fs.readFileSync(sidecarPath(runDir), "utf8");
  return text.split("\n").filter(Boolean).map((l) => (JSON.parse(l) as { call_id: string }).call_id);
}

describe("sidecar mutations", () => {
  for (const op of ["append", "consume", "sweep"] as const) {
    for (const point of ["beforeRename", "afterRename"] as const) {
      test(`a process killed during ${op} (${point}) leaves the ${point === "beforeRename" ? "old" : "new"} sidecar, never a partial one`, () => {
        const run = tmpRun();
        const old = seed(run);
        const r = spawnSync(BUN, [FIXTURE, "kill", run, op, point], { encoding: "utf8" });
        expect(r.signal).toBe("SIGKILL");
        const after = fs.readFileSync(sidecarPath(run), "utf8");
        if (point === "beforeRename") {
          expect(after).toBe(old);
        } else {
          const expected = { append: ["stale-1", "keep-1", "keep-2", "new"], consume: ["stale-1", "keep-2"], sweep: ["keep-1", "keep-2"] }[op];
          expect(ids(run)).toEqual(expected);
        }
        // The killed process held the lock: the next mutation clears it and proceeds.
        expect(fs.existsSync(exclusionSentinelPath(run))).toBe(true);
        expect(consumeSidecarPre(run, "keep-2")).toMatchObject({ call_id: "keep-2" });
        expect(fs.existsSync(exclusionSentinelPath(run))).toBe(false);
      });
    }
  }

  test("each mutation applies its change in-process", () => {
    const run = tmpRun();
    seed(run);
    appendSidecarPre(run, { run_id: "run-sidecar", tool: "Bash", ts_pre: new Date().toISOString(), command_redacted: "x", call_id: "n" });
    expect(ids(run)).toEqual(["stale-1", "keep-1", "keep-2", "n"]);
    expect(consumeSidecarPre(run, "keep-1")?.call_id).toBe("keep-1");
    expect(consumeSidecarPre(run, "missing")).toBeNull();
    const swept = sweepOrphanedSidecarFull(run, Date.now(), 60_000);
    expect(swept.orphans.map((o) => o.call_id)).toEqual(["stale-1"]);
    expect(ids(run)).toEqual(["keep-2", "n"]);
    expect(fs.readdirSync(path.join(run, "logs")).sort()).toEqual([".lock", "tool-call-pre.jsonl"]);
  });

  for (const platform of ["win32", "native"] as const) {
    test(`two appenders running at once (${platform}) lose no entry`, async () => {
      const run = tmpRun();
      const n = 60;
      const kids = ["a", "b"].map((p) =>
        spawn(BUN, [FIXTURE, "append-many", run, p, String(n), ...(platform === "win32" ? ["win32"] : [])], { stdio: ["ignore", "pipe", "pipe"] }),
      );
      const outs = kids.map((k) => {
        let s = "";
        k.stdout!.on("data", (d) => (s += String(d)));
        return new Promise<{ code: number | null; out: string }>((res) => k.on("close", (code) => res({ code, out: s })));
      });
      fs.writeFileSync(path.join(run, "go"), "");
      const results = await Promise.all(outs);
      for (const r of results) {
        expect(r.code).toBe(0);
        if (platform === "win32") expect(r.out).toContain("done win32");
      }
      const got = ids(run).sort();
      const want = ["a", "b"].flatMap((p) => Array.from({ length: n }, (_, i) => `${p}-${i}`)).sort();
      expect(got).toEqual(want);
    }, 60_000);
  }
});
