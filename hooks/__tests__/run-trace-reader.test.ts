/**
 * The run-trace reader skips invalid lines instead of discarding the log.
 */
import { describe, expect, it } from "bun:test";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import { readTraceLines } from "../../src/runtime/hooks/run-trace";

function logWith(text: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "run-trace-reader-"));
  const file = path.join(dir, "v1.4-events.jsonl");
  fs.writeFileSync(file, text);
  return file;
}

const line = (event_name: string): string =>
  JSON.stringify({ schema_version: "guild.trace_event.v1", event_id: `evt-${event_name}`, event_name, run_id: "run-r", at: "2026-12-01T00:00:00.000Z" });

describe("readTraceLines", () => {
  it("reads a log whose last line was truncated, skipping that line", () => {
    const full = line("run_closed");
    const file = logWith(`${line("run_started")}\n${line("phase")}\n${full.slice(0, full.length / 2)}`);
    expect(readTraceLines(file).map((e) => e.event_name)).toEqual(["run_started", "phase"]);
  });

  it("reads a log with an invalid line in the middle, skipping that line", () => {
    const file = logWith(`${line("run_started")}\n{"broken": \n[1,2]\n${line("run_closed")}\n`);
    expect(readTraceLines(file).map((e) => e.event_name)).toEqual(["run_started", "run_closed"]);
  });

  it("returns nothing for a missing log", () => {
    expect(readTraceLines(path.join(os.tmpdir(), "definitely-missing-guild-log.jsonl"))).toEqual([]);
  });
});
