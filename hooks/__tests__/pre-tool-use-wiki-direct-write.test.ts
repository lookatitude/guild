/**
 * hooks/__tests__/pre-tool-use-wiki-direct-write.test.ts
 *
 * Layout 3 authorization row: a direct write to the wiki is denied for every
 * caller, the lead included; the journaled wiki write operation is the only path.
 *
 *   [x] a lead's Write / Edit / MultiEdit / NotebookEdit / apply_patch under the wiki → DENY
 *   [x] the workspace wiki, from the workspace root                                   → DENY
 *   [x] a write outside the wiki, or a read of it                                     → no opinion
 *   [x] an unreleased build or a layout 2 root                                        → no opinion (old behaviour)
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "fs";
import * as path from "path";

import { wikiDirectWriteDenial } from "../pre-tool-use";
import { buildLayout3Fixture, RELEASED, type Layout3Fixture } from "../../tests/fixtures/layout-3-capabilities";

let fx: Layout3Fixture;
const LANE_KEYS = ["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"];
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  fx = buildLayout3Fixture();
  // The caller is the lead: no lane identity at all.
  for (const k of LANE_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const k of LANE_KEYS) if (saved[k] !== undefined) process.env[k] = saved[k];
  fx.cleanup();
});

describe("a direct wiki write is denied on a layout 3 root", () => {
  it("denies the lead's file-writing tools under the project wiki", () => {
    const page = path.join(fx.project, ".guild", "wiki", "standards", "naming.md");
    for (const [tool, input] of [
      ["Write", { file_path: page, content: "x" }],
      ["Edit", { file_path: page, old_string: "a", new_string: "b" }],
      ["MultiEdit", { file_path: ".guild/wiki/standards/naming.md", edits: [] }],
      ["NotebookEdit", { notebook_path: page }],
      ["apply_patch", { patch: `*** Begin Patch\n*** Add File: ${page}\n+x\n*** End Patch\n` }],
    ] as const) {
      const reason = wikiDirectWriteDenial(tool, input, fx.project, RELEASED);
      expect(reason, tool).toContain("a direct write to the wiki is denied");
      expect(reason).toContain("wiki-write");
    }
  });

  it("denies a write to the workspace wiki from the workspace root", () => {
    const page = path.join(fx.workspace, ".guild", "wiki", "index.md");
    expect(wikiDirectWriteDenial("Write", { file_path: page, content: "x" }, fx.workspace, RELEASED)).not.toBeNull();
  });

  it("has no opinion on a write elsewhere or on a read", () => {
    const page = path.join(fx.project, ".guild", "wiki", "standards", "naming.md");
    expect(wikiDirectWriteDenial("Write", { file_path: path.join(fx.project, "src", "a.ts"), content: "x" }, fx.project, RELEASED)).toBeNull();
    expect(wikiDirectWriteDenial("Write", { file_path: path.join(fx.project, ".guild", "knowledge", "candidates", "c.md") }, fx.project, RELEASED)).toBeNull();
    expect(wikiDirectWriteDenial("Read", { file_path: page }, fx.project, RELEASED)).toBeNull();
  });

  it("leaves an unreleased build and a layout 2 root as before", () => {
    const page = path.join(fx.project, ".guild", "wiki", "a.md");
    expect(wikiDirectWriteDenial("Write", { file_path: page }, fx.project)).toBeNull();
    fs.writeFileSync(path.join(fx.project, ".guild", "storage-layout.json"), JSON.stringify({ storage_layout_version: 2 }));
    expect(wikiDirectWriteDenial("Write", { file_path: page }, fx.project, RELEASED)).toBeNull();
  });
});
