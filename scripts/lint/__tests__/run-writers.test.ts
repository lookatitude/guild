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
    expect(findRunWriters(root)).toEqual([{ file: "src/domains/x/notes.ts", function: "writeNote", converted: false }]);
  });

  test("fails on a writer that is not in the inventory", () => {
    const r = lintRunWriters(root, []);
    expect(r.unlisted).toEqual([{ file: "src/domains/x/notes.ts", function: "writeNote" }]);
  });

  test("passes once the writer is listed with a kind, and fails on a stale or unknown-kind row", () => {
    const row = { file: "src/domains/x/notes.ts", function: "writeNote", kind: "binding_writer" as const };
    expect(lintRunWriters(root, [{ ...row, kind: "close" as const }])).toEqual({ unlisted: [], stale: [], bad_kind: [], unconverted: [] });
    const stale = { file: "src/domains/x/notes.ts", function: "gone", kind: "close" as const };
    expect(lintRunWriters(root, [row, stale]).stale).toEqual([stale]);
    expect(lintRunWriters(root, [row]).unconverted).toEqual([row]);
    const odd = { ...row, kind: "whatever" as never };
    expect(lintRunWriters(root, [odd]).bad_kind).toEqual([odd]);
  });

  test("a binding writer is converted only when every write runs inside the guard, directly or through a guarded local helper", () => {
    fs.writeFileSync(path.join(root, "src", "domains", "x", "guarded.ts"), `import * as fs from "node:fs";
import * as path from "node:path";
import { guardRunWrite } from "../state";
function withBus<T>(runDir: string, fn: () => T): T {
  return guardRunWrite(runDir, () => { fs.mkdirSync(runDir, { recursive: true }); return fn(); });
}
export function direct(runDir: string): void {
  guardRunWrite(runDir, () => fs.writeFileSync(path.join(runDir, "a"), "x"));
}
export function viaHelper(runDir: string): void {
  withBus(runDir, () => fs.appendFileSync(path.join(runDir, "b"), "x"));
}
export function partly(runDir: string): void {
  guardRunWrite(runDir, () => fs.writeFileSync(path.join(runDir, "c"), "x"));
  fs.writeFileSync(path.join(runDir, "d"), "x");
}
export function keyOnly(p: string, write: (o: { runDir: string }) => void): void {
  fs.writeFileSync(p, "x");
  write({ runDir: p });
}
`);
    const found = findRunWriters(root).filter((f) => f.file.endsWith("guarded.ts"));
    expect(found).toEqual([
      { file: "src/domains/x/guarded.ts", function: "withBus", converted: true },
      { file: "src/domains/x/guarded.ts", function: "direct", converted: true },
      { file: "src/domains/x/guarded.ts", function: "viaHelper", converted: true },
      { file: "src/domains/x/guarded.ts", function: "partly", converted: false },
    ]);
  });

  test("the plugin's own inventory is complete, uses only the seven kinds, and every binding writer is converted", () => {
    expect(RUN_WRITER_KINDS).toHaveLength(7);
    expect(lintRunWriters(PLUGIN_ROOT)).toEqual({ unlisted: [], stale: [], bad_kind: [], unconverted: [] });
  });
});
