/**
 * memory-lessons.test.ts — the reflection handler writes a reflection's lessons to memory.
 *
 *   [x] each lesson lands once in .guild/memory/lessons/ with id, kind, created_at, run_id, source
 *   [x] a second pass rewrites nothing
 *   [x] an unreleased build or a layout 2 root writes nothing
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import { parseFrontmatter } from "../../../state";
import { recordReflectionLessons } from "./memory-lessons";
import { buildLayout3Fixture, markLayout, RELEASED, UNRELEASED, type Layout3Fixture } from "../../../../../tests/fixtures/layout-3-capabilities";

let fx: Layout3Fixture;
beforeEach(() => {
  fx = buildLayout3Fixture();
  const dir = path.join(fx.project, ".guild", "reflections");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "run-20261204-a.md"),
    "---\nrun_id: run-20261204-a\ndate: 2026-12-01\nlessons:\n  - Take the page lock before reading the digest.\n  - text: Stage writes beside the wiki, never inside it.\n---\n\n## Followups\n",
  );
  fs.writeFileSync(path.join(dir, "run-20261204-b.md"), "---\nrun_id: run-20261204-b\n---\n\nNo lessons.\n");
});
afterEach(() => fx.cleanup());

const lessonsDir = () => path.join(fx.project, ".guild", "memory", "lessons");

describe("reflection lessons", () => {
  it("writes each lesson once, dated from the reflection", () => {
    const first = recordReflectionLessons(fx.project, { activation: RELEASED });
    expect(first.written.map((f) => path.basename(f))).toEqual(["run-20261204-a-1.md", "run-20261204-a-2.md"]);
    const text = fs.readFileSync(path.join(lessonsDir(), "run-20261204-a-2.md"), "utf8");
    expect(parseFrontmatter(text)).toEqual({
      id: "memory:run-20261204-a-2",
      kind: "lesson",
      created_at: "2026-12-01T00:00:00.000Z",
      run_id: "run-20261204-a",
      source: "reflections/run-20261204-a.md",
    });
    expect(text).toContain("Stage writes beside the wiki, never inside it.");

    const before = fs.statSync(path.join(lessonsDir(), "run-20261204-a-1.md")).mtimeMs;
    const second = recordReflectionLessons(fx.project, { activation: RELEASED });
    expect(second.written).toEqual([]);
    expect(second.kept).toHaveLength(2);
    expect(fs.statSync(path.join(lessonsDir(), "run-20261204-a-1.md")).mtimeMs).toBe(before);
    expect(fs.readdirSync(lessonsDir()).sort()).toEqual(["run-20261204-a-1.md", "run-20261204-a-2.md"]);
  });

  it("writes nothing on an unreleased build or a layout 2 root", () => {
    expect(recordReflectionLessons(fx.project, { activation: UNRELEASED }).written).toEqual([]);
    markLayout(fx.project, 2);
    expect(recordReflectionLessons(fx.project, { activation: RELEASED }).written).toEqual([]);
    expect(fs.existsSync(lessonsDir())).toBe(false);
  });
});
