/**
 * The run-writer inventory lint: every function that writes under a run
 * directory is listed with its kind; an unlisted writer fails, and so does a
 * row that names no writer.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { RUN_WRITER_KINDS, findRunWriters, lintRunWriters } from "../run-writers";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..", "..");
let root = "";

const WRITER = `import * as fs from "node:fs";
import * as path from "node:path";
export function writeNote(root: string, runId: string): void {
  const runDir = path.join(root, ".guild", "runs", runId);
  fs.writeFileSync(path.join(runDir, "note.md"), "x");
}
export function notAWriter(root: string): string {
  return path.join(root, ".guild", "runs");
}
export function writesElsewhere(p: string): void {
  fs.writeFileSync(p, "x");
}
`;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "guild-run-writers-"));
  fs.mkdirSync(path.join(root, "src", "domains", "x"), { recursive: true });
  fs.writeFileSync(path.join(root, "src", "domains", "x", "notes.ts"), WRITER);
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("run-writer inventory lint", () => {
  test("finds the function that names a run directory and writes, and nothing else", () => {
    expect(findRunWriters(root)).toEqual([{ file: "src/domains/x/notes.ts", function: "writeNote" }]);
  });

  test("fails on a writer that is not in the inventory", () => {
    const r = lintRunWriters(root, []);
    expect(r.unlisted).toEqual([{ file: "src/domains/x/notes.ts", function: "writeNote" }]);
  });

  test("passes once the writer is listed with a kind, and fails on a stale or unknown-kind row", () => {
    const row = { file: "src/domains/x/notes.ts", function: "writeNote", kind: "binding_writer" as const };
    expect(lintRunWriters(root, [row])).toEqual({ unlisted: [], stale: [], bad_kind: [] });
    const stale = { file: "src/domains/x/notes.ts", function: "gone", kind: "close" as const };
    expect(lintRunWriters(root, [row, stale]).stale).toEqual([stale]);
    const odd = { ...row, kind: "whatever" as never };
    expect(lintRunWriters(root, [odd]).bad_kind).toEqual([odd]);
  });

  test("the plugin's own inventory is complete and uses only the seven kinds", () => {
    expect(RUN_WRITER_KINDS).toHaveLength(7);
    expect(lintRunWriters(PLUGIN_ROOT)).toEqual({ unlisted: [], stale: [], bad_kind: [] });
  });
});
