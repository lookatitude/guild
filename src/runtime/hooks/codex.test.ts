import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import CODEX_MAP from "../../adapters/codex/map.json";
import QODER_MAP from "../../adapters/qoder/map.json";
import { decodeClaudeCode } from "./claude-code";
import { codexDelivered, decodeCodex, encodeCodex } from "./codex";
import { runEvent } from "../../../hooks/guild-hook";

const FIXTURES = path.join(__dirname, "fixtures");
const fixture = (host: string, name: string): string => fs.readFileSync(path.join(FIXTURES, host, name), "utf8");
const fixtureNames = (host: string): string[] => fs.readdirSync(path.join(FIXTURES, host)).filter((n) => n.endsWith(".json"));

/** The value at a dotted path in an encoded answer. */
function at(obj: unknown, dotted: string): unknown {
  return dotted.split(".").reduce<unknown>((o, k) => (o !== null && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

describe("Codex golden payloads (captured from codex-cli 0.172.0; documented-* from the hooks docs)", () => {
  test("every fixture decodes, and names an event the Codex map knows", () => {
    const hostEvents = new Set(Object.values(CODEX_MAP.events).filter((e): e is string => e !== null));
    for (const name of fixtureNames("codex")) {
      const { payload } = decodeCodex(fixture("codex", name));
      expect(typeof payload["session_id"]).toBe("string");
      const event = payload["hook_event_name"] as string;
      // PermissionRequest is a Codex event Guild does not map; it is kept as a documented fixture.
      if (event !== "PermissionRequest") expect(hostEvents.has(event)).toBe(true);
    }
  });

  test("the live payloads carry the keys the Codex map decodes from", () => {
    const d = CODEX_MAP.decode;
    for (const name of ["pre-tool-use-bash.json", "post-tool-use-bash.json"]) {
      const raw = JSON.parse(fixture("codex", name)) as Record<string, unknown>;
      for (const key of [d.session_key, d.cwd, d.tool, d.input, d.call_id]) expect(raw).toHaveProperty(key);
    }
    expect(JSON.parse(fixture("codex", "post-tool-use-bash.json"))).toHaveProperty(d.result);
  });

  test("an apply_patch becomes an Edit with the file path the gates read", () => {
    const { payload, patchCalls, stringInput } = decodeCodex(fixture("codex", "pre-tool-use-apply-patch.json"));
    expect(payload["tool_name"]).toBe("Edit");
    expect((payload["tool_input"] as Record<string, unknown>)["file_path"]).toBe("b.txt");
    expect(patchCalls).toBeNull();
    expect(stringInput).toBe(true);
  });

  test("a multi-file apply_patch yields one call per file", () => {
    const patch = "*** Begin Patch\n*** Add File: a.txt\n+x\n*** Update File: .guild/wiki/p.md\n@@\n-y\n+z\n*** End Patch";
    const { patchCalls } = decodeCodex(JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "apply_patch", tool_input: { command: patch } }));
    expect(patchCalls?.map((c) => c["file_path"])).toEqual(["a.txt", ".guild/wiki/p.md"]);
  });

  test("an apply_patch with no patch string, or an unreadable payload, throws so the kernel denies", () => {
    expect(() => decodeCodex(JSON.stringify({ tool_name: "apply_patch", tool_input: { path: "x" } }))).toThrow();
    expect(() => decodeCodex("not json")).toThrow();
    expect(() => decodeCodex("[]")).toThrow();
  });

  test("a Bash payload passes through unchanged", () => {
    const raw = fixture("codex", "pre-tool-use-bash.json");
    expect(decodeCodex(raw)).toEqual({ payload: JSON.parse(raw), patchCalls: null, stringInput: false });
  });
});

describe("Codex encoding follows the Codex map", () => {
  test("an ask is delivered as a deny, because Codex has no ask", () => {
    expect(codexDelivered({ kind: "ask", reason: "r" })).toEqual({ kind: "deny", reason: "r (Codex has no ask; denied)" });
    const out = JSON.parse(encodeCodex("PreToolUse", { kind: "ask", reason: "r" }, {}).stdout);
    expect(at(out, "hookSpecificOutput.permissionDecision")).toBe("deny");
    expect(CODEX_MAP.encode.PreToolUse.ask).toBe("hookSpecificOutput.permissionDecision=deny");
  });

  test("deny, context and block land where the map says Codex reads them", () => {
    const deny = JSON.parse(encodeCodex("PreToolUse", { kind: "deny", reason: "no" }, {}).stdout);
    const [denyPath, denyValue] = CODEX_MAP.encode.PreToolUse.deny.split("=");
    expect(at(deny, denyPath!)).toBe(denyValue);

    const ctx = JSON.parse(encodeCodex("SessionStart", { kind: "text", context: "c", banner: "", exitCode: 0 }, {}).stdout);
    expect(at(ctx, CODEX_MAP.encode.SessionStart.context)).toBe("c");

    const block = JSON.parse(encodeCodex("Stop", { kind: "block", reason: "b" }, {}).stdout);
    expect(at(block, "decision")).toBe("block");
    expect(CODEX_MAP.encode.Stop.block).toBe("decision=block");
  });

  test("Stop context goes to stderr, never dropped", () => {
    const out = encodeCodex("Stop", { kind: "text", context: "note", banner: "", exitCode: 0 }, {});
    expect(out).toEqual({ stdout: "", stderr: "note\n", exitCode: 0 });
    expect(CODEX_MAP.encode.Stop.context).toBe("stderr");
  });
});

describe("Codex through the hook entry", () => {
  function guildRoot(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-codex-"));
    fs.mkdirSync(path.join(dir, ".guild", "wiki"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "kind: project\n");
    return dir;
  }

  test("a lane worker's apply_patch into the wiki is denied in the form Codex reads", async () => {
    const dir = guildRoot();
    const prior = process.env["GUILD_LANE_ID"];
    try {
      process.env["GUILD_LANE_ID"] = "lane-1";
      const raw = JSON.parse(fixture("codex", "pre-tool-use-apply-patch.json")) as Record<string, unknown>;
      raw["cwd"] = dir;
      raw["tool_input"] = { command: "*** Begin Patch\n*** Add File: src/ok.ts\n+x\n*** Add File: .guild/wiki/page.md\n+y\n*** End Patch" };
      const out = await runEvent("PreToolUse", JSON.stringify(raw), process.env, dir, "codex");
      const decision = JSON.parse(out.stdout).hookSpecificOutput;
      expect(decision.permissionDecision).toBe("deny");
      expect(decision.permissionDecisionReason).toContain("wiki");
    } finally {
      if (prior === undefined) delete process.env["GUILD_LANE_ID"];
      else process.env["GUILD_LANE_ID"] = prior;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("an unreadable Codex tool payload is denied", async () => {
    const dir = guildRoot();
    try {
      const out = await runEvent("PreToolUse", "{truncated", {}, dir, "codex");
      expect(JSON.parse(out.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Qoder documented payloads (from docs.qoder.com/cli/hooks-reference)", () => {
  test("every fixture decodes with the Claude codec the Qoder map names, and carries the decoded keys", () => {
    expect(QODER_MAP.codec).toEqual({ id: "claude", revision: 1 });
    expect(QODER_MAP.register).toBe("none");
    const hostEvents = new Set(Object.values(QODER_MAP.events).filter((e): e is string => e !== null));
    for (const name of fixtureNames("qoder")) {
      const payload = decodeClaudeCode(fixture("qoder", name));
      expect(payload[QODER_MAP.decode.session_key]).toBeDefined();
      expect(payload[QODER_MAP.decode.cwd]).toBeDefined();
      expect(hostEvents.has(payload["hook_event_name"] as string)).toBe(true);
    }
    const pre = decodeClaudeCode(fixture("qoder", "documented-pre-tool-use.json"));
    for (const key of [QODER_MAP.decode.tool, QODER_MAP.decode.input, QODER_MAP.decode.call_id]) expect(pre).toHaveProperty(key);
  });
});
