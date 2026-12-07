/**
 * tool-guard.test.ts — a model may not write a tool's approval pin or run approve.
 */

import { describe, expect, it } from "bun:test";

import { toolApprovalWriteDenial } from "..";
import { isToolApprovalPath } from "./tool-guard";

describe("approval write guard", () => {
  it("recognizes approval pins only under .guild/tools/<name>/", () => {
    expect(isToolApprovalPath("/r/.guild/tools/x/approval.json")).toBe(true);
    expect(isToolApprovalPath(".guild/tools/proposed-x/approval.json")).toBe(true);
    expect(isToolApprovalPath("/r/.guild/tools/x/tool.yaml")).toBe(false);
    expect(isToolApprovalPath("/r/approval.json")).toBe(false);
  });

  it("denies edit tools that target a pin", () => {
    for (const tool of ["Write", "Edit", "MultiEdit"]) {
      expect(toolApprovalWriteDenial(tool, { file_path: "/r/.guild/tools/x/approval.json" })).not.toBeNull();
    }
    expect(toolApprovalWriteDenial("apply_patch", { input: "*** Add File: .guild/tools/x/approval.json\n+{}" })).not.toBeNull();
    expect(toolApprovalWriteDenial("Write", { file_path: "/r/.guild/tools/x/tool.yaml" })).toBeNull();
  });

  it("denies shell commands that touch a pin or run approve", () => {
    expect(toolApprovalWriteDenial("Bash", { command: "echo {} > .guild/tools/x/approval.json" })).not.toBeNull();
    expect(toolApprovalWriteDenial("exec_command", { command: ["sh", "-c", "cp a .guild/tools/x/approval.json"] })).not.toBeNull();
    expect(toolApprovalWriteDenial("Bash", { command: "guild tool approve x --approver me" })).not.toBeNull();
    expect(toolApprovalWriteDenial("Bash", { command: "node runtime/scripts/tool.js approve x --approver me" })).not.toBeNull();
    expect(toolApprovalWriteDenial("Bash", { command: "guild tool run x" })).toBeNull();
    expect(toolApprovalWriteDenial("Read", { file_path: "/r/.guild/tools/x/approval.json" })).toBeNull();
  });
});
