/**
 * The run-write guard: a write into a run directory takes the run lock and is
 * refused once the run has a close record, except for the files a close may
 * still write; a write outside any run is untouched; a holder of the run lock
 * passes straight through.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { RunClosedError, guardRunWrite, runOfTarget, withCloseWrites } from "./run-write-guard";
import { holdsExclusionSync, exclusionSentinelPath, withStableLock } from "./stable-lock";

let root = "";
let run = "";
beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-guard-")));
  run = path.join(root, ".guild", "runs", "run-20261204-000000-guard");
  fs.mkdirSync(run, { recursive: true });
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("guardRunWrite", () => {
  test("names the run of a target inside a run directory, and nothing for one outside", () => {
    expect(runOfTarget(path.join(run, "logs", "x.jsonl"))).toEqual({ run_dir: run, run_id: "run-20261204-000000-guard", rel: "logs/x.jsonl" });
    expect(runOfTarget(path.join(root, ".guild", "wiki", "a.md"))).toBeNull();
    expect(runOfTarget(path.join(root, ".guild", "runs", "_failed-start", "x"))).toBeNull();
  });

  test("runs the change under the run lock while the run is open", () => {
    const target = path.join(run, "note.md");
    const held = guardRunWrite(target, () => {
      fs.writeFileSync(target, "x");
      return holdsExclusionSync(exclusionSentinelPath(run));
    });
    expect(held).toBe(true);
    expect(fs.readFileSync(target, "utf8")).toBe("x");
  });

  test("refuses after the close record and writes nothing, but lets the close's own files through", () => {
    fs.writeFileSync(path.join(run, "provenance.json"), "{}");
    const target = path.join(run, "late.md");
    expect(() => guardRunWrite(target, () => fs.writeFileSync(target, "x"))).toThrow(RunClosedError);
    expect(fs.existsSync(target)).toBe(false);
    // An ordinary event write is refused too: only the close appends its line.
    const log = path.join(run, "logs", "v1.4-events.jsonl");
    expect(() => guardRunWrite(log, () => fs.appendFileSync(log, "{}\n"))).toThrow(RunClosedError);
    expect(fs.existsSync(log)).toBe(false);
    withCloseWrites(run, () =>
      guardRunWrite(log, () => {
        fs.mkdirSync(path.dirname(log), { recursive: true });
        fs.appendFileSync(log, "{}\n");
      }),
    );
    expect(fs.existsSync(log)).toBe(true);
    // The close of an unmarked run rewrites the close record itself.
    const record = path.join(run, "provenance.json");
    expect(() => guardRunWrite(record, () => fs.writeFileSync(record, "x"))).toThrow(RunClosedError);
    withCloseWrites(run, () => guardRunWrite(record, () => fs.writeFileSync(record, '{"status":"closed"}')));
    expect(fs.readFileSync(record, "utf8")).toBe('{"status":"closed"}');
    // Inside the close scope, a file the close does not write is still refused.
    expect(() => withCloseWrites(run, () => guardRunWrite(target, () => fs.writeFileSync(target, "x")))).toThrow(RunClosedError);
  });

  test("a holder of the run lock passes through without taking it again", () => {
    const target = path.join(run, "nested.md");
    withStableLock(run, () => guardRunWrite(target, () => fs.writeFileSync(target, "y")));
    expect(fs.readFileSync(target, "utf8")).toBe("y");
  });

  test("a target outside any run, or in a run not created yet, is written as it is", () => {
    const outside = path.join(root, "elsewhere.txt");
    guardRunWrite(outside, () => fs.writeFileSync(outside, "z"));
    expect(fs.existsSync(outside)).toBe(true);
    const fresh = path.join(root, ".guild", "runs", "run-20261204-000001-new", "run.yaml");
    guardRunWrite(fresh, () => {
      fs.mkdirSync(path.dirname(fresh), { recursive: true });
      fs.writeFileSync(fresh, "status: open\n");
    });
    expect(fs.existsSync(fresh)).toBe(true);
  });
});
