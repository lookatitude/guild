/**
 * src/domains/teams/roster/roster-workspace.test.ts — 3.4.0 Capabilities: roster resolution
 * inherits workspace-scoped definitions on a layout 3 root, with scope and tools
 * defaulted at read time, and leaves an inactive root exactly as before.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "fs";
import * as path from "path";

import { deriveAgentsRegistry, resolveRoster } from "./roster";
import { buildLayout3Fixture, RELEASED, UNRELEASED, type Layout3Fixture } from "../../../../tests/fixtures/layout-3-capabilities";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..", "..", "..");
let fx: Layout3Fixture;
beforeEach(() => {
  fx = buildLayout3Fixture();
});
afterEach(() => fx.cleanup());

describe("roster workspace inheritance", () => {
  it("inherits only scope: workspace agents, and the project wins a name clash", () => {
    const r = resolveRoster({ projectRoot: fx.project, pluginRoot: PLUGIN_ROOT, activation: RELEASED });
    expect(r.workspace.map((a) => a.name)).toEqual(["shared-reviewer"]);
    const byName = new Map(r.roster.map((a) => [a.name, a]));
    expect(byName.get("shared-reviewer")?.source).toBe("workspace");
    expect(byName.has("ws-only")).toBe(false);
    fs.writeFileSync(path.join(fx.project, ".guild", "agents", "shared-reviewer.md"), "---\nname: shared-reviewer\ndescription: local\n---\n");
    const again = resolveRoster({ projectRoot: fx.project, pluginRoot: PLUGIN_ROOT, activation: RELEASED });
    expect(again.roster.find((a) => a.name === "shared-reviewer")?.source).toBe("project");
  });

  it("defaults scope and tools at read time", () => {
    const r = resolveRoster({ projectRoot: fx.project, pluginRoot: PLUGIN_ROOT, activation: RELEASED });
    const plain = r.project.find((a) => a.name === "plain");
    const builder = r.project.find((a) => a.name === "builder");
    expect([plain?.scope, plain?.guild_tools]).toEqual(["project", []]);
    expect(builder?.guild_tools).toEqual(["echo-args"]);
  });

  it("an inactive build or a layout 2 root inherits nothing", () => {
    expect(resolveRoster({ projectRoot: fx.project, pluginRoot: PLUGIN_ROOT, activation: UNRELEASED }).workspace).toEqual([]);
    const old = buildLayout3Fixture({ layout: 2 });
    try {
      expect(resolveRoster({ projectRoot: old.project, pluginRoot: PLUGIN_ROOT, activation: RELEASED }).workspace).toEqual([]);
    } finally {
      old.cleanup();
    }
  });

  it("the derived registry text is unchanged by the new fields", () => {
    const r = resolveRoster({ projectRoot: fx.project, pluginRoot: PLUGIN_ROOT, activation: RELEASED });
    const res = deriveAgentsRegistry(r);
    expect(res.action).toBe("written");
    const text = fs.readFileSync(res.path, "utf8");
    expect(text).toContain("id: builder");
    expect(text).not.toContain("guild_tools");
    expect(text).not.toMatch(/^\s*scope:/m);
  });
});
