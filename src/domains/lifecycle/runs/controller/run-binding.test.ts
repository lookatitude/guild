/**
 * binding.json is replaced by an owner-only temporary file renamed into place:
 * a process killed while closing or reopening it leaves a readable record.
 */
import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { closeRunBinding, mintRunBinding, readRunBindingRecord, runBindingPath } from "./run-binding";

const FIXTURE = path.join(__dirname, "__fixtures__", "binding-worker.ts");
const BUN = Bun.which("bun") ?? "bun";

function tmpRoot(): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-binding-")));
}

describe("run binding writes", () => {
  test("closing writes an owner-only record by rename", () => {
    const root = tmpRoot();
    const rec = mintRunBinding({ root, run_id: "run-bind-a" });
    const p = runBindingPath(root, "run-bind-a");
    const inode = fs.statSync(p).ino;
    closeRunBinding({ root, run_id: "run-bind-a" });
    expect(readRunBindingRecord({ root, run_id: "run-bind-a" })).toEqual({ status: "ok", record: { ...rec, state: "closed" } });
    expect(fs.statSync(p).ino).not.toBe(inode); // replaced, not rewritten in place
    if (process.platform !== "win32") expect(fs.statSync(p).mode & 0o777).toBe(0o600);
  });

  test("a process killed while closing or reopening a binding leaves a readable binding file", async () => {
    const root = tmpRoot();
    const rec = mintRunBinding({ root, run_id: "run-bind-k" });
    for (let i = 0; i < 15; i++) {
      const child = spawn(BUN, [FIXTURE, "flip", root, "run-bind-k", rec.binding_ref], { stdio: ["ignore", "pipe", "inherit"] });
      const closed = new Promise<NodeJS.Signals | null>((res) => child.on("close", (_c, sig) => res(sig)));
      await new Promise<void>((res) => child.stdout!.on("data", () => res()));
      await new Promise((r) => setTimeout(r, 5 + ((i * 7) % 40)));
      child.kill("SIGKILL");
      expect(await closed).toBe("SIGKILL");
      const read = readRunBindingRecord({ root, run_id: "run-bind-k" });
      expect(read.status).toBe("ok");
      if (read.status === "ok") expect(read.record.binding_ref).toBe(rec.binding_ref);
    }
  }, 120_000);
});
