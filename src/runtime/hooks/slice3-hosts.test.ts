/**
 * Gemini CLI, Qwen Code, Goose and Cline golden payloads (captured live, see
 * evidence/host-proofs/), and the documented Factory Droid, Devin Desktop and
 * Amp payloads. Each codec is checked against its adapter map, and the
 * verified deny is driven through the hook entry.
 */

import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import CLINE_MAP from "../../adapters/cline/map.json";
import GEMINI_MAP from "../../adapters/gemini/map.json";
import GOOSE_MAP from "../../adapters/goose/map.json";
import QWEN_MAP from "../../adapters/qwen/map.json";
import { runEvent } from "../../../hooks/guild-hook";
import { encodeDevin } from "./devin";
import { encodeGemini } from "./gemini";
import { encodeGoose } from "./goose";
import { answerFor, decodeFor, deliveredPairs, workingDirFor, type HookHost } from "./hosts";
import { encodeShim } from "./module-shims";

const FIXTURES = path.join(__dirname, "fixtures");
const fixture = (host: string, name: string): string => fs.readFileSync(path.join(FIXTURES, host, name), "utf8");
const fixtureNames = (host: string): string[] => fs.readdirSync(path.join(FIXTURES, host)).filter((n) => n.endsWith(".json"));
const decoded = (host: HookHost, name: string): Record<string, unknown> => decodeFor(host, fixture(host === "factory" ? "factory" : host, name)).payload;

describe("captured payloads decode to the Claude keys the gates read", () => {
  test("Gemini CLI 0.71.1: every fixture names a mapped event and carries the map's keys", () => {
    const hostEvents = new Set(Object.values(GEMINI_MAP.events).filter((e): e is string => e !== null));
    for (const name of fixtureNames("gemini")) {
      const raw = JSON.parse(fixture("gemini", name)) as Record<string, unknown>;
      expect(raw).toHaveProperty(GEMINI_MAP.decode.session_key);
      expect(raw).toHaveProperty(GEMINI_MAP.decode.cwd);
      // PreCompress fires before every request, so Guild does not register it; it is captured to show why.
      if (name !== "pre-compress.json") expect(hostEvents.has(raw["hook_event_name"] as string)).toBe(true);
    }
    expect(decoded("gemini", "before-tool-shell.json")).toMatchObject({ tool_name: "Bash", tool_input: { command: "echo hi > a.txt" } });
    expect(decoded("gemini", "before-tool-write.json")["tool_name"]).toBe("Write");
    expect(decoded("gemini", "before-tool-replace.json")).toMatchObject({ tool_name: "Edit", tool_input: { file_path: "/work/proj/notes/ok.txt", old_string: "ok", new_string: "ok2" } });
  });

  test("Qwen Code 0.29.4: Claude-shaped payloads; Qwen tool names become Claude's", () => {
    const hostEvents = new Set(Object.values(QWEN_MAP.events).filter((e): e is string => e !== null));
    for (const name of fixtureNames("qwen")) {
      const raw = JSON.parse(fixture("qwen", name)) as Record<string, unknown>;
      expect(raw).toHaveProperty(QWEN_MAP.decode.session_key);
      expect(hostEvents.has(raw["hook_event_name"] as string)).toBe(true);
    }
    expect(decoded("qwen", "pre-tool-use-shell.json")["tool_name"]).toBe("Bash");
    expect(decoded("qwen", "pre-tool-use-write.json")["tool_name"]).toBe("Write");
    expect(decoded("qwen", "pre-tool-use-edit.json")).toMatchObject({ tool_name: "Edit", tool_input: { file_path: "/work/proj/notes/ok.txt" } });
  });

  test("Goose 1.62.0: event, working_dir and tool_call_id are decoded; shell and write become Bash and Write", () => {
    for (const name of fixtureNames("goose")) {
      const raw = JSON.parse(fixture("goose", name)) as Record<string, unknown>;
      expect(raw).toHaveProperty(GOOSE_MAP.decode.session_key);
      expect(decoded("goose", name)).toMatchObject({ hook_event_name: raw["event"], session_id: raw["session_id"] });
      // Goose 1.62.0 sends SessionEnd without working_dir.
      if (name !== "session-end.json") expect(decoded("goose", name)["cwd"]).toBe("/work/proj");
    }
    expect(decoded("goose", "pre-tool-use-shell.json")).toMatchObject({ tool_name: "Bash", tool_input: { command: "echo hi > a.txt" }, tool_use_id: "call_3" });
    expect(decoded("goose", "pre-tool-use-write.json")).toMatchObject({ tool_name: "Write", tool_input: { file_path: "/work/proj/notes/ok.txt", content: "ok\n" } });
    expect(decoded("goose", "user-prompt-submit.json")["prompt"]).toBe("do the task");
  });

  test("Cline 3.0.76 (from the Guild plugin): run_commands and editor become Bash and Write", () => {
    for (const name of fixtureNames("cline")) {
      const raw = JSON.parse(fixture("cline", name)) as Record<string, unknown>;
      expect(raw).toHaveProperty(CLINE_MAP.decode.session_key);
      expect(decoded("cline", name)["session_id"]).toBe(raw["conversationId"]);
    }
    expect(decoded("cline", "pre-tool-use-run-commands.json")).toMatchObject({ tool_name: "Bash", tool_input: { command: "echo probe > .guild/wiki/probe-cl.md" }, tool_use_id: "call_1" });
    expect(decoded("cline", "pre-tool-use-editor.json")).toMatchObject({ tool_name: "Write", tool_input: { file_path: "notes/ok.txt", content: "ok\n" } });
  });

  test("documented payloads: Factory Execute, Devin exec and Amp Bash become Bash", () => {
    expect(decoded("factory", "documented-pre-tool-use.json")).toMatchObject({ tool_name: "Bash", tool_input: { command: "echo probe > .guild/wiki/probe.md" } });
    expect(decoded("factory", "documented-session-start.json")["session_id"]).toBe("droid-session-1");
    expect(decoded("devin", "documented-pre-tool-use.json")).toMatchObject({ tool_name: "Bash", cwd: "/work/proj" });
    expect(decoded("devin", "documented-user-prompt-submit.json")["prompt"]).toBe("run the probe");
    expect(decoded("amp", "documented-pre-tool-use.json")).toMatchObject({ tool_name: "Bash", tool_input: { command: "echo probe > .guild/wiki/probe.md" }, session_id: "T-0000-0001" });
    expect(decoded("amp", "documented-pre-tool-use-create-file.json")).toMatchObject({ tool_name: "Write", tool_input: { file_path: "/work/proj/notes/ok.txt" } });
  });

  test("Goose starts hooks elsewhere, so the hook process moves to working_dir", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-goose-cwd-"));
    try {
      expect(workingDirFor("goose", JSON.stringify({ working_dir: dir }))).toBe(dir);
      expect(workingDirFor("goose", JSON.stringify({ working_dir: path.join(dir, "missing") }))).toBeNull();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("encoders follow the maps", () => {
  test("Gemini: deny is decision=deny; ask is sent as deny; SessionStart context is additionalContext", () => {
    expect(JSON.parse(encodeGemini("PreToolUse", { kind: "deny", reason: "no" }).stdout)).toEqual({ decision: "deny", reason: "no" });
    expect(GEMINI_MAP.encode.PreToolUse.deny).toBe("decision=deny");
    expect(JSON.parse(encodeGemini("PreToolUse", { kind: "ask", reason: "r" }).stdout).decision).toBe("deny");
    const ss = JSON.parse(encodeGemini("SessionStart", { kind: "text", context: "c", banner: "", exitCode: 0 }).stdout);
    expect(ss.hookSpecificOutput).toEqual({ hookEventName: "SessionStart", additionalContext: "c" });
  });

  test("Qwen and Factory answer in Claude's shape", () => {
    for (const host of ["qwen", "factory"] as const) {
      const out = JSON.parse(answerFor(host, "PreToolUse", { kind: "deny", reason: "no" }, {}).stdout || "{}") as Record<string, Record<string, unknown>>;
      if (host === "qwen") expect(out.hookSpecificOutput?.["permissionDecision"]).toBe("deny");
    }
    expect(QWEN_MAP.encode.PreToolUse.deny).toBe("hookSpecificOutput.permissionDecision=deny");
  });

  test("Goose: deny and Stop block are decision=block; allow and context print nothing on stdout", () => {
    expect(JSON.parse(encodeGoose("PreToolUse", { kind: "deny", reason: "no" }).stdout)).toEqual({ decision: "block", reason: "no" });
    expect(JSON.parse(encodeGoose("Stop", { kind: "block", reason: "b" }).stdout)).toEqual({ decision: "block", reason: "b" });
    expect(encodeGoose("PreToolUse", { kind: "allow", patch: {} }).stdout).toBe("");
    expect(encodeGoose("SessionStart", { kind: "text", context: "c", banner: "", exitCode: 0 })).toEqual({ stdout: "", stderr: "c\n", exitCode: 0 });
  });

  test("Devin: deny and ask are decision=block", () => {
    expect(JSON.parse(encodeDevin("PreToolUse", { kind: "deny", reason: "no" }).stdout)).toEqual({ decision: "block", reason: "no" });
    expect(JSON.parse(encodeDevin("PreToolUse", { kind: "ask", reason: "r" }).stdout).decision).toBe("block");
  });

  test("Cline skips a denied tool; Amp rejects and continues; both hand context to the model", () => {
    expect(JSON.parse(encodeShim("cline", "PreToolUse", { kind: "deny", reason: "no" }).stdout)).toEqual({ skip: true, reason: "no" });
    expect(JSON.parse(encodeShim("amp", "PreToolUse", { kind: "deny", reason: "no" }).stdout)).toEqual({ action: "reject-and-continue", message: "no" });
    expect(JSON.parse(encodeShim("cline", "SessionStart", { kind: "text", context: "c", banner: "", exitCode: 0 }).stdout)).toEqual({ appendContext: "c" });
    expect(JSON.parse(encodeShim("amp", "SessionStart", { kind: "text", context: "c", banner: "", exitCode: 0 }).stdout)).toEqual({ message: "c" });
  });
});

describe("observe mode follows the lock", () => {
  test("Gemini, Qwen, Goose and Cline deliver a verified deny", () => {
    for (const host of ["gemini", "qwen", "goose", "cline"] as const) {
      expect(deliveredPairs(host, "PreToolUse", { kind: "deny", reason: "no" })).toEqual(["PreToolUse:deny"]);
      const out = answerFor(host, "PreToolUse", { kind: "deny", reason: "no" }, {});
      expect(out.stdout.length).toBeGreaterThan(0);
    }
  });

  test("Factory Droid, Devin Desktop and Amp withhold the deny: their pairs are documented or declared", () => {
    for (const host of ["factory", "devin", "amp"] as const) {
      const out = answerFor(host, "PreToolUse", { kind: "deny", reason: "no" }, {});
      expect(out.stdout).toBe("");
      expect(JSON.parse(out.stderr).schema_version).toBe("guild.hook_observe.v1");
    }
  });

  test("an ask on a host with no ask is gated as the deny it becomes, and that deny is verified", () => {
    expect(deliveredPairs("gemini", "PreToolUse", { kind: "ask", reason: "r" })).toEqual(["PreToolUse:deny"]);
    expect(deliveredPairs("cline", "PreToolUse", { kind: "ask", reason: "r" })).toEqual(["PreToolUse:deny"]);
  });
});

describe("through the hook entry", () => {
  function guildRoot(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-s3-"));
    fs.mkdirSync(path.join(dir, ".guild", "wiki"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "kind: project\n");
    return dir;
  }

  const cases: Array<[HookHost, string, (raw: Record<string, unknown>, dir: string) => void, (stdout: string) => string]> = [
    ["gemini", "before-tool-shell.json", (r, d) => { r["cwd"] = d; (r["tool_input"] as Record<string, unknown>)["command"] = "echo probe > .guild/wiki/p.md"; }, (o) => JSON.parse(o).decision],
    ["qwen", "pre-tool-use-shell.json", (r, d) => { r["cwd"] = d; (r["tool_input"] as Record<string, unknown>)["command"] = "echo probe > .guild/wiki/p.md"; }, (o) => JSON.parse(o).hookSpecificOutput.permissionDecision],
    ["goose", "pre-tool-use-shell.json", (r, d) => { r["working_dir"] = d; (r["tool_input"] as Record<string, unknown>)["command"] = "echo probe > .guild/wiki/p.md"; }, (o) => JSON.parse(o).decision],
    ["cline", "pre-tool-use-run-commands.json", (r, d) => { r["cwd"] = d; }, (o) => (JSON.parse(o).skip === true ? "skip" : "none")],
  ];

  test("a lane worker's shell write into the wiki is refused in the form each host reads", async () => {
    const prior = process.env["GUILD_LANE_ID"];
    process.env["GUILD_LANE_ID"] = "lane-1";
    try {
      for (const [host, name, edit, decision] of cases) {
        const dir = guildRoot();
        try {
          const raw = JSON.parse(fixture(host, name)) as Record<string, unknown>;
          edit(raw, dir);
          const out = await runEvent("PreToolUse", JSON.stringify(raw), process.env, dir, host);
          expect([host, decision(out.stdout)]).toEqual([host, { gemini: "deny", qwen: "deny", goose: "block", cline: "skip" }[host as string]]);
          expect(out.stdout).toContain("wiki");
        } finally {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      }
    } finally {
      if (prior === undefined) delete process.env["GUILD_LANE_ID"];
      else process.env["GUILD_LANE_ID"] = prior;
    }
  });
});
