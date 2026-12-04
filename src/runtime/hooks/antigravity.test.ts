import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import ANTIGRAVITY_MAP from "../../adapters/antigravity/map.json";
import KIRO_MAP from "../../adapters/kiro/map.json";
import TRAE_MAP from "../../adapters/trae/map.json";
import { antigravityWorkingDir, decodeAntigravity, encodeAntigravity } from "./antigravity";
import { decodeClaudeCode } from "./claude-code";
import { answerFor, deliveredPairs, workingDirFor } from "./hosts";
import { runEvent } from "../../../hooks/guild-hook";

const FIXTURES = path.join(__dirname, "fixtures");
const fixture = (host: string, name: string): string => fs.readFileSync(path.join(FIXTURES, host, name), "utf8");
const fixtureNames = (host: string): string[] => fs.readdirSync(path.join(FIXTURES, host)).filter((n) => n.endsWith(".json"));

describe("Antigravity golden payloads (captured from agy 1.0.8)", () => {
  test("every fixture decodes to the Claude keys the gates read, and names an event the map knows", () => {
    const hostEvents = new Set(Object.values(ANTIGRAVITY_MAP.events).filter((e): e is string => e !== null));
    for (const name of fixtureNames("antigravity")) {
      const raw = JSON.parse(fixture("antigravity", name)) as Record<string, unknown>;
      expect(raw).toHaveProperty(ANTIGRAVITY_MAP.decode.session_key);
      expect(raw).toHaveProperty(ANTIGRAVITY_MAP.decode.cwd);
      expect(hostEvents.has(raw["hookEventName"] as string)).toBe(true);
      const { payload } = decodeAntigravity(fixture("antigravity", name));
      expect(payload["session_id"]).toBe(raw["conversationId"]);
      expect(payload["hook_event_name"]).toBe(raw["hookEventName"]);
    }
  });

  test("run_command, write_file and edit_file become Bash, Write and Edit", () => {
    const bash = decodeAntigravity(fixture("antigravity", "pre-tool-use-run-command.json"));
    expect(bash.payload["tool_name"]).toBe("Bash");
    expect(bash.payload["tool_input"]).toEqual({ command: "echo a > .guild/wiki/probe-cmd.md" });
    expect(bash.rewritten).toBe(true);

    const write = decodeAntigravity(fixture("antigravity", "pre-tool-use-write-file-wiki.json")).payload;
    expect(write["tool_name"]).toBe("Write");
    expect(write["tool_input"]).toEqual({ file_path: "/work/project/.guild/wiki/probe-write.md", content: "b" });

    const edit = decodeAntigravity(fixture("antigravity", "pre-tool-use-edit-file.json")).payload;
    expect(edit["tool_name"]).toBe("Edit");
    expect(edit["tool_input"]).toEqual({ file_path: "/work/project/notes/ok.txt", old_string: "c", new_string: "d" });
    expect(edit["tool_use_id"]).toBe("call_17640745400980992572");
  });

  test("other tools keep their Antigravity name and args; PostToolUse result becomes tool_response", () => {
    const read = decodeAntigravity(fixture("antigravity", "pre-tool-use-read-file.json"));
    expect(read.payload["tool_name"]).toBe("read_file");
    expect(read.rewritten).toBe(false);
    const post = decodeAntigravity(fixture("antigravity", "post-tool-use-run-command.json")).payload;
    expect(post["tool_response"]).toBe("Command exited with code 0.\n\nNo output from the command.");
  });

  test("a tool event with no toolCall, or an unreadable payload, throws so the kernel denies", () => {
    expect(() => decodeAntigravity(JSON.stringify({ hookEventName: "PreToolUse", conversationId: "c" }))).toThrow();
    expect(() => decodeAntigravity(JSON.stringify({ hookEventName: "PreToolUse", toolCall: { args: {} } }))).toThrow();
    expect(() => decodeAntigravity("{truncated")).toThrow();
    expect(() => decodeAntigravity("[]")).toThrow();
  });

  test("the hook process moves to the payload cwd, because Antigravity starts it in the plugin root", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-agy-cwd-"));
    try {
      expect(workingDirFor("antigravity", JSON.stringify({ cwd: dir }))).toBe(dir);
      expect(antigravityWorkingDir(JSON.stringify({ cwd: path.join(dir, "missing") }))).toBeNull();
      expect(antigravityWorkingDir("not json")).toBeNull();
      expect(workingDirFor("codex", JSON.stringify({ cwd: dir }))).toBeNull();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Antigravity encoding follows the map", () => {
  test("deny and ask are decisions with a reason; no opinion is empty stdout", () => {
    expect(JSON.parse(encodeAntigravity("PreToolUse", { kind: "deny", reason: "no" }).stdout)).toEqual({ decision: "deny", reason: "no" });
    expect(ANTIGRAVITY_MAP.encode.PreToolUse.deny).toBe("decision=deny");
    expect(JSON.parse(encodeAntigravity("PreToolUse", { kind: "ask", reason: "r" }).stdout)).toEqual({ decision: "ask", reason: "r" });
    expect(encodeAntigravity("PreToolUse", { kind: "allow", patch: {} })).toEqual({ stdout: "", stderr: "", exitCode: 0 });
    expect(JSON.parse(encodeAntigravity("PreToolUse", { kind: "allow", patch: { k: 1 } }).stdout)).toEqual({ decision: "allow", overwrite: { k: 1 } });
  });

  test("SessionStart context is a systemMessage step; Stop block is continue; PostToolUse context goes to stderr", () => {
    const ss = JSON.parse(encodeAntigravity("SessionStart", { kind: "text", context: "c", banner: "", exitCode: 0 }).stdout);
    expect(ss).toEqual({ injectSteps: [{ systemMessage: { systemMessage: "c" } }] });
    expect(JSON.parse(encodeAntigravity("Stop", { kind: "block", reason: "b" }).stdout)).toEqual({ decision: "continue", reason: "b" });
    expect(ANTIGRAVITY_MAP.encode.Stop.block).toBe("decision=continue");
    expect(encodeAntigravity("PostToolUse", { kind: "text", context: "note", banner: "", exitCode: 0 })).toEqual({ stdout: "", stderr: "note\n", exitCode: 0 });
  });

  test("observe mode: a verified deny is delivered, an unverified ask is withheld", () => {
    expect(deliveredPairs("antigravity", "PreToolUse", { kind: "deny", reason: "no" })).toEqual(["PreToolUse:deny"]);
    expect(JSON.parse(answerFor("antigravity", "PreToolUse", { kind: "deny", reason: "no" }, {}).stdout).decision).toBe("deny");
    const ask = answerFor("antigravity", "PreToolUse", { kind: "ask", reason: "r" }, {});
    expect(ask.stdout).toBe("");
    expect(JSON.parse(ask.stderr).pairs).toEqual({ "PreToolUse:ask": "documented" });
  });
});

describe("Antigravity through the hook entry", () => {
  function guildRoot(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-agy-"));
    fs.mkdirSync(path.join(dir, ".guild", "wiki"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "kind: project\n");
    return dir;
  }

  test("a lane worker's run_command and write_file into the wiki are denied in the form Antigravity reads", async () => {
    const dir = guildRoot();
    const prior = process.env["GUILD_LANE_ID"];
    try {
      process.env["GUILD_LANE_ID"] = "lane-1";
      for (const name of ["pre-tool-use-run-command.json", "pre-tool-use-write-file-wiki.json"]) {
        const raw = JSON.parse(fixture("antigravity", name)) as Record<string, unknown>;
        raw["cwd"] = dir;
        const call = raw["toolCall"] as { args: Record<string, unknown> };
        if ("Path" in call.args) call.args["Path"] = path.join(dir, ".guild", "wiki", "probe-write.md");
        const out = await runEvent("PreToolUse", JSON.stringify(raw), process.env, dir, "antigravity");
        const answer = JSON.parse(out.stdout) as { decision: string; reason: string };
        expect(answer.decision).toBe("deny");
        expect(answer.reason).toContain("wiki");
      }
    } finally {
      if (prior === undefined) delete process.env["GUILD_LANE_ID"];
      else process.env["GUILD_LANE_ID"] = prior;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("an unreadable Antigravity tool payload is denied", async () => {
    const dir = guildRoot();
    try {
      const out = await runEvent("PreToolUse", "{truncated", {}, dir, "antigravity");
      expect(JSON.parse(out.stdout).decision).toBe("deny");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Kiro and Trae documented payloads", () => {
  test("Kiro (kiro.dev/docs/hooks/types): every fixture carries the keys the Kiro map decodes", () => {
    for (const name of fixtureNames("kiro")) {
      const payload = decodeClaudeCode(fixture("kiro", name));
      expect(payload[KIRO_MAP.decode.session_key]).toBeDefined();
      expect(payload[KIRO_MAP.decode.cwd]).toBeDefined();
    }
    const pre = decodeClaudeCode(fixture("kiro", "documented-pre-tool-use.json"));
    for (const key of [KIRO_MAP.decode.tool, KIRO_MAP.decode.input]) expect(pre).toHaveProperty(key);
    expect(decodeClaudeCode(fixture("kiro", "documented-subagent-stop.json"))).toHaveProperty(KIRO_MAP.decode.agent_id);
  });

  test("Trae (docs.trae.cn hook reference): every fixture names a mapped event and carries the decoded keys", () => {
    const hostEvents = new Set(Object.values(TRAE_MAP.events).filter((e): e is string => e !== null));
    for (const name of fixtureNames("trae")) {
      const payload = decodeClaudeCode(fixture("trae", name));
      expect(payload[TRAE_MAP.decode.session_key]).toBeDefined();
      expect(payload[TRAE_MAP.decode.cwd]).toBeDefined();
      expect(hostEvents.has(payload["hook_event_name"] as string)).toBe(true);
    }
    const post = decodeClaudeCode(fixture("trae", "documented-post-tool-use.json"));
    for (const key of [TRAE_MAP.decode.tool, TRAE_MAP.decode.input, TRAE_MAP.decode.result, TRAE_MAP.decode.call_id]) expect(post).toHaveProperty(key);
  });
});
