/**
 * capability-resolve.test.ts — roster resolution inherits workspace-scoped
 * definitions, and scope and tools default at read time without rewriting files.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import { definitionDefaults, findCapability, inheritanceRoot, resolveCapabilities, toolDirOf } from "./capability-resolve";
import { buildLayout3Fixture, ECHO_SCRIPT, writeTool, type Layout3Fixture } from "../../../../tests/fixtures/layout-3-capabilities";

let fx: Layout3Fixture;
beforeEach(() => {
  fx = buildLayout3Fixture();
});
afterEach(() => fx.cleanup());

function snapshot(root: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.set(p, fs.readFileSync(p, "utf8"));
    }
  };
  walk(path.join(root, ".guild"));
  return out;
}

describe("capability resolution", () => {
  it("a child project inherits only the workspace's scope: workspace definitions", () => {
    expect(inheritanceRoot(fx.project)).toBe(fx.workspace);
    const set = resolveCapabilities(fx.project);
    const agents = set.agents.map((a) => `${a.name}:${a.home}`);
    expect(agents).toEqual(["builder:project", "plain:project", "shared-reviewer:workspace"]);
    expect(set.skills.map((s) => `${s.name}:${s.home}`)).toEqual(["local-skill:project", "shared-skill:workspace"]);
  });

  it("the project's own definition wins over an inherited one of the same name", () => {
    fs.writeFileSync(path.join(fx.project, ".guild", "agents", "shared-reviewer.md"), "---\nname: shared-reviewer\ndescription: local\n---\n");
    expect(findCapability(fx.project, "agent", "shared-reviewer")?.home).toBe("project");
  });

  it("a workspace root inherits from nobody and sees its own definitions", () => {
    expect(inheritanceRoot(fx.workspace)).toBeNull();
    expect(resolveCapabilities(fx.workspace).agents.map((a) => a.name)).toEqual(["shared-reviewer", "ws-only"]);
  });

  it("scope and tools default at read time, and resolution rewrites no file", () => {
    const before = [snapshot(fx.project), snapshot(fx.workspace)];
    const plain = findCapability(fx.project, "agent", "plain");
    expect([plain?.scope, plain?.tools]).toEqual(["project", []]);
    expect(findCapability(fx.project, "agent", "builder")?.tools).toEqual(["echo-args"]);
    expect(definitionDefaults(null)).toEqual({ scope: "project", tools: [] });
    expect(definitionDefaults({ scope: "workspace", tools: "a, b" })).toEqual({ scope: "workspace", tools: ["a", "b"] });
    expect([snapshot(fx.project), snapshot(fx.workspace)]).toEqual(before);
  });

  it("resolves tools (drafts excluded) with their approval state, and inherits workspace tools", () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT });
    writeTool({ root: fx.project, name: "draft", script: ECHO_SCRIPT, proposed: true });
    writeTool({ root: fx.workspace, name: "ws-tool", script: ECHO_SCRIPT, yaml: "scope: workspace" });
    writeTool({ root: fx.workspace, name: "ws-private", script: ECHO_SCRIPT });
    const tools = resolveCapabilities(fx.project).tools;
    expect(tools.map((t) => `${t.name}:${t.home}:${t.approved}`)).toEqual(["echo-args:project:false", "ws-tool:workspace:false"]);
    const t = findCapability(fx.project, "tool", "echo-args");
    expect(t && toolDirOf(t)).toBe(path.join(fx.project, ".guild", "tools", "echo-args"));
  });

  it("an invalid tool.yaml is skipped with a warning, not resolved", () => {
    const dir = writeTool({ root: fx.project, name: "bad", script: ECHO_SCRIPT, yaml: "shell: true" });
    const set = resolveCapabilities(fx.project);
    expect(set.tools.find((x) => x.name === "bad")).toBeUndefined();
    expect(set.warnings.some((w) => w.includes("bad") && w.includes("unknown key shell"))).toBe(true);
    expect(fs.existsSync(dir)).toBe(true);
  });

  it("starter feedstock and type templates are not resolved as capabilities", () => {
    const pluginRoot = path.resolve(__dirname, "..", "..", "..", "..");
    const set = resolveCapabilities(fx.project, { pluginRoot });
    const plugin = set.agents.filter((a) => a.home === "plugin").map((a) => a.name).sort();
    expect(plugin).toEqual(["advisor", "context-manager", "developer", "team-lead"]);
    expect(set.skills.every((s) => s.home !== "plugin")).toBe(true);
  });
});
