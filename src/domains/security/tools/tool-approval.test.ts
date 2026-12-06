/**
 * tool-approval.test.ts — the approval pin covers the full execution manifest.
 *
 * Done when: a tool with no approval pin is refused; changing any pinned input
 * (script, dependency, fixed args, args schema, env names, declared paths,
 * network, timeout, interpreter) voids the approval.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import {
  approvalDigest,
  approvalSummary,
  buildExecutionManifest,
  readToolApproval,
  readToolManifest,
  UNCONFINED_LINE,
  validateToolArgs,
  verifyToolApproval,
  writeToolApproval,
} from "..";
import { ToolApprovalError } from "./tool-approval";
import { ToolManifestError, validateToolManifest } from "./tool-manifest";
import { buildLayout3Fixture, ECHO_SCRIPT, writeTool, type Layout3Fixture } from "../../../../tests/fixtures/layout-3-capabilities";

let fx: Layout3Fixture;
let dir: string;

const BASE_YAML = [
  "args: [--mode, fast]",
  "dependencies: [lib.js]",
  "read_paths: [data]",
  "write_paths: [out]",
  "network: none",
  "timeout: 30",
  "args_schema:",
  "  type: object",
  "  properties:",
  "    query: { type: string }",
  "  required: [query]",
].join("\n");

function approve(): void {
  const exec = buildExecutionManifest(dir, readToolManifest(dir));
  writeToolApproval(dir, { tool: "echo-args", digest: approvalDigest(exec), approver: "Test Person", unconfined: [] });
}

function editYaml(from: string, to: string): void {
  const f = path.join(dir, "tool.yaml");
  const before = fs.readFileSync(f, "utf8");
  expect(before.includes(from)).toBe(true);
  fs.writeFileSync(f, before.replace(from, to), "utf8");
}

beforeEach(() => {
  fx = buildLayout3Fixture();
  dir = writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: BASE_YAML, files: { "lib.js": "module.exports=1;\n" } });
});
afterEach(() => fx.cleanup());

describe("approval pin", () => {
  it("a tool with no approval pin is refused", () => {
    const v = verifyToolApproval(dir);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.code).toBe("no_approval");
  });

  it("an approval for another tool name is not a pin", () => {
    const exec = buildExecutionManifest(dir, readToolManifest(dir));
    writeToolApproval(dir, { tool: "other", digest: approvalDigest(exec), approver: "P", unconfined: [] });
    const v = verifyToolApproval(dir);
    expect(v.ok || v.code).toBe("no_approval");
  });

  it("a malformed approval file is not a pin", () => {
    fs.writeFileSync(path.join(dir, "approval.json"), JSON.stringify({ schema_version: "guild.tool_approval.v1", tool: "echo-args", digest: "abc" }));
    expect(readToolApproval(dir)).toBeNull();
    const v = verifyToolApproval(dir);
    expect(v.ok || v.code).toBe("no_approval");
  });

  it("a matching approval verifies", () => {
    approve();
    const v = verifyToolApproval(dir);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.approval.approver).toBe("Test Person");
  });

  it("an approval names its approver", () => {
    expect(() => writeToolApproval(dir, { tool: "echo-args", digest: "0".repeat(64), approver: "  ", unconfined: [] })).toThrow(ToolApprovalError);
  });

  const changes: [string, () => void][] = [
    ["the script", () => fs.appendFileSync(path.join(dir, "run.js"), "\n// changed\n")],
    ["a dependency", () => fs.appendFileSync(path.join(dir, "lib.js"), "\n// changed\n")],
    ["the fixed args", () => editYaml("args: [--mode, fast]", "args: [--mode, slow]")],
    ["the args schema", () => editYaml("query: { type: string }", "query: { type: integer }")],
    ["the read paths", () => editYaml("read_paths: [data]", "read_paths: [data, more]")],
    ["the write paths", () => editYaml("write_paths: [out]", "write_paths: [out, more]")],
    ["the network policy", () => editYaml("network: none", "network: allow")],
    ["the timeout", () => editYaml("timeout: 30", "timeout: 31")],
    ["the dependency list", () => {
      fs.writeFileSync(path.join(dir, "extra.js"), "1;\n");
      editYaml("dependencies: [lib.js]", "dependencies: [lib.js, extra.js]");
    }],
    ["the interpreter", () => editYaml(`interpreter: ${process.execPath}`, "interpreter: /bin/sh")],
  ];
  for (const [what, change] of changes) {
    it(`changing ${what} voids the approval`, () => {
      approve();
      expect(verifyToolApproval(dir).ok).toBe(true);
      change();
      const v = verifyToolApproval(dir);
      expect(v.ok).toBe(false);
      if (!v.ok) expect(v.code).toBe("digest_mismatch");
    });
  }

  it("changing the env names of an mcp tool voids the approval", () => {
    const mdir = writeTool({ root: fx.project, name: "srv", kind: "mcp", script: "1;\n", yaml: "env: [API_URL]" });
    const exec = buildExecutionManifest(mdir, readToolManifest(mdir));
    writeToolApproval(mdir, { tool: "srv", digest: approvalDigest(exec), approver: "P", unconfined: [] });
    expect(verifyToolApproval(mdir).ok).toBe(true);
    const f = path.join(mdir, "tool.yaml");
    fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("env: [API_URL]", "env: [API_URL, API_TOKEN]"));
    const v = verifyToolApproval(mdir);
    expect(v.ok || v.code).toBe("digest_mismatch");
  });

  it("the digest is stable across a draft's move into place (paths are relative)", () => {
    const exec1 = buildExecutionManifest(dir, readToolManifest(dir));
    const moved = path.join(fx.project, ".guild", "tools", "proposed-echo-args");
    fs.renameSync(dir, moved);
    const exec2 = buildExecutionManifest(moved, readToolManifest(moved));
    expect(approvalDigest(exec2)).toBe(approvalDigest(exec1));
  });

  it("a command symlinked out of the tool folder is refused", () => {
    const outside = path.join(fx.base, "evil.js");
    fs.writeFileSync(outside, "1;\n");
    fs.rmSync(path.join(dir, "run.js"));
    fs.symlinkSync(outside, path.join(dir, "run.js"));
    expect(() => buildExecutionManifest(dir, readToolManifest(dir))).toThrow(/outside the tool folder/);
    const v = verifyToolApproval(dir);
    expect(v.ok || v.code).toBe("execution_unresolvable");
  });

  it("the summary shows the command, paths and network, and the unconfined line only where no sandbox exists", () => {
    const exec = buildExecutionManifest(dir, readToolManifest(dir));
    const plain = approvalSummary(exec, false).join("\n");
    expect(plain).toContain("run.js --mode fast");
    expect(plain).toContain("reads:       data");
    expect(plain).toContain("writes:      out");
    expect(plain).toContain("network:     none");
    expect(plain).not.toContain(UNCONFINED_LINE);
    const lines = approvalSummary(exec, true);
    expect(lines.filter((l) => l.includes(UNCONFINED_LINE))).toHaveLength(1);
  });
});

describe("tool.yaml", () => {
  const ok = { name: "t", kind: "command", description: "d", interpreter: "node", command: "run.js" };

  it("applies defaults", () => {
    const m = validateToolManifest(ok, "t");
    expect([m.scope, m.network, m.timeout, m.args.length, m.read_paths.length]).toEqual(["project", "none", 30, 0, 0]);
  });

  it("refuses unknown keys, a script outside the folder, env values, env on a command tool, and a name/folder mismatch", () => {
    expect(() => validateToolManifest({ ...ok, shell: true }, "t")).toThrow(ToolManifestError);
    expect(() => validateToolManifest({ ...ok, command: "../x.js" }, "t")).toThrow(/inside the tool folder/);
    expect(() => validateToolManifest({ ...ok, command: "/bin/sh" }, "t")).toThrow(/inside the tool folder/);
    expect(() => validateToolManifest({ ...ok, kind: "mcp", env: ["KEY=value"] }, "t")).toThrow(/names a variable/);
    expect(() => validateToolManifest({ ...ok, env: ["KEY"] }, "t")).toThrow(/env is for mcp tools/);
    expect(() => validateToolManifest(ok, "other")).toThrow(/does not match its folder/);
    expect(validateToolManifest(ok, "proposed-t").name).toBe("t");
  });

  it("checks call arguments against the schema", () => {
    const m = validateToolManifest({ ...ok, args_schema: { properties: { q: { type: "string" }, n: { type: "integer", enum: [1, 2] } }, required: ["q"] } }, "t");
    expect(validateToolArgs(m.args_schema, { q: "x", n: 1 }).ok).toBe(true);
    expect(validateToolArgs(m.args_schema, {}).ok).toBe(false);
    expect(validateToolArgs(m.args_schema, { q: "x", n: 3 }).ok).toBe(false);
    expect(validateToolArgs(m.args_schema, { q: "x", extra: 1 }).ok).toBe(false);
    expect(validateToolArgs(m.args_schema, { q: 5 }).ok).toBe(false);
  });
});

