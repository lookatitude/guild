/**
 * capability-projection.test.ts — the opt-in projection ledger.
 *
 * Done when: removing a definition removes its projection. Also: a file the
 * projection does not own is never overwritten (collision), a projected file a
 * person edited is released rather than deleted, turning projection off removes
 * what it owns, and an inactive root is untouched.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import { reconcileProjection } from "./capability-projection";
import { parseFrontmatter } from "../../state";
import { PROJECTION_MARKER, projectedAgentText, readProjectionLedger } from "./capability-projection";
import { buildLayout3Fixture, ECHO_SCRIPT, RELEASED, writeTool, type Layout3Fixture } from "../../../../tests/fixtures/layout-3-capabilities";

let fx: Layout3Fixture;
const PLUGIN = "/opt/guild-plugin";
const run = (extra: { enabled?: boolean; activation?: typeof RELEASED } = {}) =>
  reconcileProjection({ cwd: fx.project, pluginRoot: PLUGIN, activation: extra.activation ?? RELEASED, enabled: extra.enabled ?? true, nodeCommand: "node" });
const p = (...s: string[]) => path.join(fx.project, ...s);

beforeEach(() => {
  fx = buildLayout3Fixture();
});
afterEach(() => fx.cleanup());

describe("capability projection", () => {
  it("is off by default and does nothing on an inactive root", () => {
    const r = reconcileProjection({ cwd: fx.project, pluginRoot: PLUGIN, enabled: true, activation: { layout: 3, released: false } });
    expect(r.enabled).toBe(false);
    expect(fs.existsSync(p(".claude"))).toBe(false);
    const off = reconcileProjection({ cwd: fx.project, pluginRoot: PLUGIN, activation: RELEASED });
    expect(off.enabled).toBe(false);
    expect(fs.existsSync(p(".claude"))).toBe(false);
  });

  it("writes agents (with tools and scope dropped), skills and inherited definitions", () => {
    const r = run();
    expect(r.collisions).toEqual([]);
    for (const a of ["builder", "plain", "shared-reviewer"]) expect(fs.existsSync(p(".claude", "agents", `${a}.md`))).toBe(true);
    expect(fs.existsSync(p(".claude", "agents", "ws-only.md"))).toBe(false);
    expect(fs.existsSync(p(".claude", "skills", "local-skill", "SKILL.md"))).toBe(true);
    expect(fs.existsSync(p(".claude", "skills", "shared-skill", "SKILL.md"))).toBe(true);
    const builder = fs.readFileSync(p(".claude", "agents", "builder.md"), "utf8");
    expect(builder).toContain(PROJECTION_MARKER);
    const fm = parseFrontmatter(builder);
    expect(fm?.["tools"]).toBeUndefined();
    expect(fm?.["name"]).toBe("builder");
    expect(Object.keys(readProjectionLedger(fx.project, "claude").files).length).toBe(r.written.length);
    expect(run().written).toEqual([]);
  });

  it("removing a definition removes its projection", () => {
    run();
    fs.rmSync(p(".guild", "agents", "plain.md"));
    fs.rmSync(p(".guild", "skills", "local-skill"), { recursive: true });
    const r = run();
    expect(r.removed.sort()).toEqual([path.join(".claude", "agents", "plain.md"), path.join(".claude", "skills", "local-skill", "SKILL.md")]);
    expect(fs.existsSync(p(".claude", "agents", "plain.md"))).toBe(false);
    expect(fs.existsSync(p(".claude", "skills", "local-skill"))).toBe(false);
    expect(readProjectionLedger(fx.project, "claude").files[path.join(".claude", "agents", "plain.md")]).toBeUndefined();
  });

  it("narrowing a workspace definition to project scope removes the child's projection", () => {
    run();
    const f = path.join(fx.workspace, ".guild", "agents", "shared-reviewer.md");
    fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("scope: workspace\n", ""));
    expect(run().removed).toEqual([path.join(".claude", "agents", "shared-reviewer.md")]);
  });

  it("never overwrites a file it does not own", () => {
    fs.mkdirSync(p(".claude", "agents"), { recursive: true });
    fs.writeFileSync(p(".claude", "agents", "builder.md"), "mine\n");
    const r = run();
    expect(r.collisions).toEqual([path.join(".claude", "agents", "builder.md")]);
    expect(fs.readFileSync(p(".claude", "agents", "builder.md"), "utf8")).toBe("mine\n");
    fs.rmSync(p(".guild", "agents", "builder.md"));
    run();
    expect(fs.readFileSync(p(".claude", "agents", "builder.md"), "utf8")).toBe("mine\n");
  });

  it("releases a projected file a person edited instead of deleting or overwriting it", () => {
    run();
    fs.appendFileSync(p(".claude", "agents", "plain.md"), "\nlocal note\n");
    const r = run();
    expect(r.released).toEqual([path.join(".claude", "agents", "plain.md")]);
    fs.rmSync(p(".guild", "agents", "plain.md"));
    run();
    expect(fs.readFileSync(p(".claude", "agents", "plain.md"), "utf8")).toContain("local note");
  });

  it("turning projection off removes what it owns", () => {
    run();
    const r = run({ enabled: false });
    expect(r.removed.length).toBeGreaterThan(0);
    expect(fs.readdirSync(p(".claude"))).toEqual([]);
  });

  it("projects an mcp tool as a broker entry in .mcp.json, keeps other servers, and removes it with the tool", () => {
    fs.writeFileSync(p(".mcp.json"), JSON.stringify({ mcpServers: { other: { command: "x" } } }));
    writeTool({ root: fx.project, name: "srv", kind: "mcp", script: ECHO_SCRIPT });
    run();
    const doc = JSON.parse(fs.readFileSync(p(".mcp.json"), "utf8")) as { mcpServers: Record<string, { args: string[] }> };
    expect(doc.mcpServers["other"]).toEqual({ command: "x" } as never);
    expect(doc.mcpServers["guild-tool-srv"]?.args).toEqual([path.join(PLUGIN, "runtime", "guild.js"), "tool", "mcp", "srv"]);
    fs.rmSync(p(".guild", "tools", "srv"), { recursive: true });
    expect(run().removed).toEqual([".mcp.json#guild-tool-srv"]);
    const after = JSON.parse(fs.readFileSync(p(".mcp.json"), "utf8")) as { mcpServers: Record<string, unknown> };
    expect(Object.keys(after.mcpServers)).toEqual(["other"]);
  });

  it("an mcp server key it does not own is a collision", () => {
    fs.writeFileSync(p(".mcp.json"), JSON.stringify({ mcpServers: { "guild-tool-srv": { command: "mine" } } }));
    writeTool({ root: fx.project, name: "srv", kind: "mcp", script: ECHO_SCRIPT });
    expect(run().collisions).toEqual([".mcp.json#guild-tool-srv"]);
  });

  it("drops only the tools and scope keys from agent frontmatter", () => {
    const out = projectedAgentText("---\nname: a\ntools:\n  - x\n  - y\nscope: workspace\nmodel: m\n---\nbody\n");
    expect(out).toBe(`---\nname: a\nmodel: m\n${PROJECTION_MARKER}\n---\nbody\n`);
  });
});
