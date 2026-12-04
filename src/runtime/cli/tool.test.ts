/**
 * tool.test.ts — the `guild tool` CLI verbs.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import { toolMain } from "./tool";
import { buildLayout3Fixture, CLAUDE_ENV, markLayout, ECHO_SCRIPT, RELEASED, writeTool, type Layout3Fixture } from "../../../tests/fixtures/layout-3-capabilities";

let fx: Layout3Fixture;
let out = "";
let err = "";
const deps = (extra: Record<string, unknown> = {}) => ({
  cwd: fx.project,
  env: { ...CLAUDE_ENV },
  activation: RELEASED,
  stdout: (s: string) => void (out += s),
  stderr: (s: string) => void (err += s),
  ensureLayout: () => undefined,
  ...extra,
});

beforeEach(() => {
  fx = buildLayout3Fixture();
  out = "";
  err = "";
  writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: "args_schema:\n  properties:\n    q: { type: string }", proposed: true });
});
afterEach(() => fx.cleanup());

describe("guild tool", () => {
  it("runs the layout bootstrap first and refuses a layout this build does not understand", () => {
    const seen: boolean[] = [];
    toolMain(["list"], deps({ ensureLayout: (_: string, o: { detectOnly: boolean }) => void seen.push(o.detectOnly) }));
    toolMain(["approve", "echo-args", "--approver", "P"], deps({ isTty: false, ensureLayout: (_: string, o: { detectOnly: boolean }) => void seen.push(o.detectOnly) }));
    expect(seen).toEqual([true, false]);
    const { ensureLayout: _drop, ...real } = deps();
    void _drop;
    markLayout(fx.project, 99);
    expect(toolMain(["list"], real)).toBe(3);
    expect(err).toContain("this build understands");
  });

  it("prints usage and exits 2 with no verb or an unknown verb", () => {
    expect(toolMain([], deps())).toBe(2);
    expect(toolMain(["frobnicate"], deps())).toBe(2);
    expect(toolMain(["run", "x", "--args", "{bad"], deps())).toBe(2);
  });

  it("approve needs a person at a terminal", () => {
    expect(toolMain(["approve", "echo-args", "--approver", "P"], deps({ isTty: false }))).toBe(3);
    expect(err).toContain("person at a terminal");
    expect(fs.existsSync(path.join(fx.project, ".guild", "tools", "echo-args"))).toBe(false);
  });

  it("approve pins only when the person types the tool name, then run works in the same session", () => {
    expect(toolMain(["approve", "echo-args", "--approver", "P"], deps({ isTty: true, readLine: () => "no" }))).toBe(3);
    expect(toolMain(["run", "echo-args", "--args", '{"q":"a"}'], deps())).toBe(3);
    expect(toolMain(["approve", "echo-args", "--approver", "P"], deps({ isTty: true, readLine: () => "echo-args" }))).toBe(0);
    expect(out).toContain("registered at .guild/tools/echo-args");
    expect(err).toContain("run.js");
    out = "";
    expect(toolMain(["run", "echo-args", "--args", '{"q":"a"}'], deps())).toBe(0);
    expect(out).toBe('got:{"q":"a"}');
    // A worker's run passes --assignment through and is recorded as a claim; one
    // whose assignment cannot be read keeps the tool's result and says so.
    out = "";
    err = "";
    const missing = path.join(fx.project, "no-assignment.json");
    expect(toolMain(["run", "echo-args", "--assignment", missing, "--args", '{"q":"b"}'], deps({ env: { ...CLAUDE_ENV, GUILD_ASSIGNMENT_PATH: missing } }))).toBe(0);
    expect(out).toBe('got:{"q":"b"}');
    expect(err).toContain("run not recorded");
  });

  it("list and verify report the pin state", () => {
    fs.renameSync(path.join(fx.project, ".guild", "tools", "proposed-echo-args"), path.join(fx.project, ".guild", "tools", "echo-args"));
    expect(toolMain(["verify", "echo-args"], deps())).toBe(1);
    expect(toolMain(["list"], deps())).toBe(0);
    expect((JSON.parse(out) as { tools: { name: string; approval: string }[] }).tools).toEqual([
      expect.objectContaining({ name: "echo-args", approval: "no_approval" }),
    ]);
  });

  it("refuses on an inactive build", () => {
    expect(toolMain(["list"], deps({ activation: { layout: 3, released: false } }))).toBe(3);
    expect(toolMain(["run", "echo-args"], deps({ activation: { layout: 3, released: false } }))).toBe(3);
    expect(err).toContain("Layout 3 release");
  });
});
