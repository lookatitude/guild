import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { applyPatchFiles, decodeCopilot } from "./copilot";
import { hookHostFromArgs, runEvent } from "../../../hooks/guild-hook";

const FIXTURES = path.join(__dirname, "fixtures", "copilot");
const fixture = (name: string): string => fs.readFileSync(path.join(FIXTURES, name), "utf8");

describe("Copilot golden payloads (captured from Copilot CLI 1.0.120)", () => {
  test("every fixture decodes to an object carrying the Claude event name", () => {
    for (const name of fs.readdirSync(FIXTURES)) {
      const { payload } = decodeCopilot(fixture(name));
      expect(typeof payload["hook_event_name"]).toBe("string");
      expect(typeof payload["session_id"]).toBe("string");
    }
  });

  test("a tool result becomes the tool_response the handlers read", () => {
    const { payload } = decodeCopilot(fixture("post-tool-use-bash.json"));
    expect(payload["tool_response"]).toEqual({
      success: true,
      result_type: "success",
      output: "hi\n<shellId: 0 completed with exit code 0>",
    });
    expect(payload["tool_input"]).toEqual({ command: "echo hi", description: "Prints hi" });
  });

  test("an Edit patch string becomes a file_path input the path gates read", () => {
    const { payload, patchCalls } = decodeCopilot(fixture("pre-tool-use-edit-patch.json"));
    expect((payload["tool_input"] as Record<string, unknown>)["file_path"]).toBe("made2.txt");
    expect(patchCalls).toBeNull();
  });
});

describe("apply_patch splitting", () => {
  const patch = [
    "*** Begin Patch",
    "*** Add File: a.txt",
    "+x",
    "*** Update File: src/b.ts",
    "*** Move to: src/c.ts",
    "@@",
    "-y",
    "+z",
    "*** Delete File: d.md",
    "*** Update File: a.txt",
    "*** End Patch",
  ].join("\n");

  test("names every touched file once, in order, including a move target", () => {
    expect(applyPatchFiles(patch)).toEqual(["a.txt", "src/b.ts", "src/c.ts", "d.md"]);
  });

  test("a multi-file patch yields one call per file", () => {
    const raw = JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: patch });
    const { payload, patchCalls } = decodeCopilot(raw);
    expect((payload["tool_input"] as Record<string, unknown>)["file_path"]).toBe("a.txt");
    expect(patchCalls?.map((c) => c["file_path"])).toEqual(["a.txt", "src/b.ts", "src/c.ts", "d.md"]);
  });

  test("a patch naming no file gives the gates no path to guess from", () => {
    const { payload, patchCalls } = decodeCopilot(JSON.stringify({ tool_name: "Edit", tool_input: "garbage" }));
    expect(payload["tool_input"]).toEqual({ patch: "garbage" });
    expect(patchCalls).toBeNull();
  });

  test("an unreadable payload throws, so the kernel denies", () => {
    expect(() => decodeCopilot("not json")).toThrow();
    expect(() => decodeCopilot("[]")).toThrow();
  });
});

describe("hook entry host selection", () => {
  test("Claude Code when no host is named; a known host when asked; anything else refused", () => {
    expect(hookHostFromArgs([])).toBe("claude");
    expect(hookHostFromArgs(["--host", "copilot"])).toBe("copilot");
    expect(hookHostFromArgs(["--host", "codex"])).toBe("codex");
    expect(hookHostFromArgs(["--host", "qoder"])).toBeNull();
    expect(hookHostFromArgs(["--host"])).toBeNull();
  });

  test("outside a Guild root a Copilot event produces no output", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-copilot-"));
    try {
      const out = await runEvent("PreToolUse", fixture("pre-tool-use-edit-patch.json"), {}, dir, "copilot");
      expect(out).toEqual({ stdout: "", stderr: "", exitCode: 0 });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("an unreadable Copilot tool payload is denied in the Claude form Copilot reads", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-copilot-"));
    try {
      fs.mkdirSync(path.join(dir, ".guild"));
      fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "kind: project\n");
      const out = await runEvent("PreToolUse", "{truncated", {}, dir, "copilot");
      expect(JSON.parse(out.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a lane worker's multi-file patch is denied when a later file is in the wiki", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-copilot-"));
    const prior = process.env["GUILD_LANE_ID"];
    try {
      fs.mkdirSync(path.join(dir, ".guild", "wiki"), { recursive: true });
      fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "kind: project\n");
      process.env["GUILD_LANE_ID"] = "lane-1";
      const patch = "*** Begin Patch\n*** Add File: src/ok.ts\n+x\n*** Add File: .guild/wiki/page.md\n+y\n*** End Patch\n";
      const raw = JSON.stringify({ hook_event_name: "PreToolUse", session_id: "s", cwd: dir, tool_name: "Edit", tool_input: patch });
      const out = await runEvent("PreToolUse", raw, process.env, dir, "copilot");
      const decision = JSON.parse(out.stdout).hookSpecificOutput;
      expect(decision.permissionDecision).toBe("deny");
      expect(decision.permissionDecisionReason).toContain("wiki");

      // The same patch without the wiki file is not denied by that gate.
      const clean = JSON.stringify({ hook_event_name: "PreToolUse", session_id: "s", cwd: dir, tool_name: "Edit", tool_input: "*** Begin Patch\n*** Add File: src/ok.ts\n+x\n*** Add File: src/two.ts\n+y\n*** End Patch\n" });
      const ok = await runEvent("PreToolUse", clean, process.env, dir, "copilot");
      expect(ok.stdout.includes("lane worker may not write the wiki")).toBe(false);
    } finally {
      if (prior === undefined) delete process.env["GUILD_LANE_ID"];
      else process.env["GUILD_LANE_ID"] = prior;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
