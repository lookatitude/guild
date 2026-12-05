import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import CURSOR_MAP from "../../adapters/cursor/map.json";
import OPENCODE_MAP from "../../adapters/opencode/map.json";
import PI_MAP from "../../adapters/pi/map.json";
import { runEvent } from "../../../hooks/guild-hook";
import { decodeCursor, encodeCursor } from "./cursor";
import { answerFor, deliveredPairs } from "./hosts";
import { decodeShim, encodeShim, hostInputPatch } from "./module-shims";

const FIXTURES = path.join(__dirname, "fixtures");
const fixture = (host: string, name: string): string => fs.readFileSync(path.join(FIXTURES, host, name), "utf8");
const fixtureNames = (host: string): string[] => fs.readdirSync(path.join(FIXTURES, host)).filter((n) => n.endsWith(".json"));

/** The value at a dotted path in an encoded answer. */
function at(obj: unknown, dotted: string): unknown {
  return dotted.split(".").reduce<unknown>((o, k) => (o !== null && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

function guildRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-shim-codec-"));
  fs.mkdirSync(path.join(dir, ".guild", "wiki"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".guild", "guild.yaml"), "kind: project\n");
  return dir;
}

async function withLane<T>(fn: () => Promise<T>): Promise<T> {
  const prior = process.env["GUILD_LANE_ID"];
  process.env["GUILD_LANE_ID"] = "lane-1";
  try {
    return await fn();
  } finally {
    if (prior === undefined) delete process.env["GUILD_LANE_ID"];
    else process.env["GUILD_LANE_ID"] = prior;
  }
}

describe("Pi and OpenCode golden payloads (captured from the shims on pi 0.80.10 and opencode 2.4.1)", () => {
  for (const [host, map] of [["pi", PI_MAP], ["opencode", OPENCODE_MAP]] as const) {
    test(`every ${host} fixture decodes to a Claude-shaped payload with the keys its map decodes from`, () => {
      const d = map.decode;
      for (const name of fixtureNames(host)) {
        const raw = JSON.parse(fixture(host, name)) as Record<string, unknown>;
        expect(raw).toHaveProperty(d.session_key);
        expect(raw).toHaveProperty(d.cwd);
        const { payload } = decodeShim(host, fixture(host, name));
        expect(payload["session_id"]).toBe(raw[d.session_key]);
        expect(payload["cwd"]).toBe(raw[d.cwd]);
        if (name.startsWith("pre-tool-use") || name.startsWith("post-tool-use")) {
          for (const key of [d.tool, d.input, d.call_id]) expect(raw).toHaveProperty(key);
          expect(payload["tool_use_id"]).toBe(raw[d.call_id]);
        }
        if (name.startsWith("post-tool-use")) expect(payload["tool_response"]).toEqual(raw[d.result]);
      }
    });
  }

  test("host tools and their path field are renamed to the Claude names the gates read", () => {
    const bash = decodeShim("pi", fixture("pi", "pre-tool-use-bash.json")).payload;
    expect(bash["tool_name"]).toBe("Bash");
    expect(bash["tool_input"]).toEqual({ command: "echo probe > .guild/wiki/probe-pi.md" });
    const write = decodeShim("pi", fixture("pi", "pre-tool-use-write.json")).payload;
    expect(write["tool_name"]).toBe("Write");
    expect((write["tool_input"] as Record<string, unknown>)["file_path"]).toBe("notes/ok.txt");
    expect(decodeShim("opencode", fixture("opencode", "pre-tool-use-shell.json")).payload["tool_name"]).toBe("Bash");
    expect(decodeShim("opencode", fixture("opencode", "pre-tool-use-write.json")).payload["tool_name"]).toBe("Write");
  });

  test("a patch-string input becomes one Edit call per file, and an unreadable payload throws", () => {
    const patch = "*** Begin Patch\n*** Add File: a.txt\n+x\n*** Update File: .guild/wiki/p.md\n@@\n-y\n+z\n*** End Patch";
    const d = decodeShim("opencode", JSON.stringify({ tool: "apply_patch", input: { patchText: patch }, sessionID: "s", directory: "/w" }));
    expect(d.payload["tool_name"]).toBe("Edit");
    expect(d.stringInput).toBe(true);
    expect(d.patchCalls?.map((c) => c["file_path"])).toEqual(["a.txt", ".guild/wiki/p.md"]);
    expect(() => decodeShim("pi", "not json")).toThrow();
    expect(() => decodeShim("pi", "[]")).toThrow();
  });
});

describe("Pi and OpenCode encoding follows the maps", () => {
  test("a deny and an ask become the block each shim applies", () => {
    const pi = JSON.parse(encodeShim("pi", "PreToolUse", { kind: "deny", reason: "no" }).stdout);
    expect(pi).toEqual({ block: true, reason: "no" });
    expect(PI_MAP.encode.PreToolUse.deny).toBe("block=true");
    expect(JSON.parse(encodeShim("pi", "PreToolUse", { kind: "ask", reason: "r" }).stdout).reason).toBe("r (Pi has no ask; denied)");
    const oc = JSON.parse(encodeShim("opencode", "PreToolUse", { kind: "ask", reason: "r" }).stdout);
    expect(at(oc, OPENCODE_MAP.encode.PreToolUse.ask)).toBe("r (OpenCode has no ask; denied)");
  });

  test("an input patch goes back with the host's path key", () => {
    const out = JSON.parse(encodeShim("pi", "PreToolUse", { kind: "allow", patch: { file_path: "x.md", content: "y" } }).stdout);
    expect(at(out, PI_MAP.encode.PreToolUse.input_patch)).toEqual({ path: "x.md", content: "y" });
    expect(hostInputPatch({ command: "ls" })).toEqual({ command: "ls" });
  });

  test("session and prompt context is handed to the model; other context goes to stderr", () => {
    const text = { kind: "text", context: "c", banner: "b", exitCode: 0 } as const;
    const pi = encodeShim("pi", "SessionStart", text);
    expect(at(JSON.parse(pi.stdout), PI_MAP.encode.SessionStart.context)).toBe("c");
    expect(pi.stderr).toBe("b\n");
    expect(at(JSON.parse(encodeShim("opencode", "UserPromptSubmit", text).stdout), OPENCODE_MAP.encode.UserPromptSubmit.context)).toBe("c");
    expect(encodeShim("pi", "Stop", text)).toEqual({ stdout: "", stderr: "c\nb\n", exitCode: 0 });
    expect(encodeShim("opencode", "UserPromptSubmit", { kind: "block", reason: "stop" })).toEqual({ stdout: "", stderr: "stop\n", exitCode: 0 });
  });

  test("an ask is gated as the deny it is delivered as", () => {
    expect(deliveredPairs("pi", "PreToolUse", { kind: "ask", reason: "r" })).toEqual(["PreToolUse:deny"]);
    expect(deliveredPairs("opencode", "PreToolUse", { kind: "ask", reason: "r" })).toEqual(["PreToolUse:deny"]);
  });

  test("an input patch is observed: it is documented, not verified, on both hosts", () => {
    for (const host of ["pi", "opencode"] as const) {
      const out = answerFor(host, "PreToolUse", { kind: "allow", patch: { command: "ls" } }, {});
      expect(out.stdout).toBe("");
      expect(JSON.parse(out.stderr).pairs).toEqual({ "PreToolUse:input_patch": "documented" });
    }
  });
});

describe("Pi and OpenCode through the hook entry", () => {
  test("a lane worker's wiki write is answered with the block each shim applies", async () => {
    const dir = guildRoot();
    try {
      await withLane(async () => {
        const pi = JSON.parse(fixture("pi", "pre-tool-use-bash.json")) as Record<string, unknown>;
        pi["cwd"] = dir;
        const piOut = JSON.parse((await runEvent("PreToolUse", JSON.stringify(pi), process.env, dir, "pi")).stdout);
        expect(piOut.block).toBe(true);
        expect(piOut.reason).toContain("wiki");

        const oc = JSON.parse(fixture("opencode", "pre-tool-use-shell.json")) as Record<string, unknown>;
        oc["directory"] = dir;
        oc["input"] = { command: "echo probe > .guild/wiki/probe-oc.md" };
        const ocOut = JSON.parse((await runEvent("PreToolUse", JSON.stringify(oc), process.env, dir, "opencode")).stdout);
        expect(ocOut.error).toContain("wiki");

        const ok = JSON.parse(fixture("pi", "pre-tool-use-write.json")) as Record<string, unknown>;
        ok["cwd"] = dir;
        expect((await runEvent("PreToolUse", JSON.stringify(ok), process.env, dir, "pi")).stdout).toBe("");
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("an unreadable tool payload is blocked", async () => {
    const dir = guildRoot();
    try {
      expect(JSON.parse((await runEvent("PreToolUse", "{truncated", {}, dir, "pi")).stdout).block).toBe(true);
      expect(typeof JSON.parse((await runEvent("PreToolUse", "{truncated", {}, dir, "opencode")).stdout).error).toBe("string");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Cursor documented payloads (docs.grok.com/build/agents-window/hooks)", () => {
  test("every fixture decodes with the keys the Cursor map decodes from, and names an event the map knows", () => {
    expect(CURSOR_MAP.codec).toEqual({ id: "cursor", revision: 1 });
    expect(CURSOR_MAP.register).toBe("json-hooks-file");
    const hostEvents = new Set(Object.values(CURSOR_MAP.events).filter((e): e is string => e !== null));
    for (const name of fixtureNames("cursor")) {
      const raw = JSON.parse(fixture("cursor", name)) as Record<string, unknown>;
      expect(hostEvents.has(raw["hook_event_name"] as string)).toBe(true);
      const payload = decodeCursor(fixture("cursor", name));
      expect(payload["session_id"]).toBe(raw[CURSOR_MAP.decode.session_key]);
      expect(typeof payload["cwd"]).toBe("string");
    }
    const pre = JSON.parse(fixture("cursor", "documented-pre-tool-use.json")) as Record<string, unknown>;
    for (const key of [CURSOR_MAP.decode.tool, CURSOR_MAP.decode.input, CURSOR_MAP.decode.call_id]) expect(pre).toHaveProperty(key);
    expect(decodeCursor(fixture("cursor", "documented-pre-tool-use.json"))["tool_name"]).toBe("Bash");
  });

  test("deny, ask, input patch, context and prompt block land where the map says Cursor reads them", () => {
    const deny = JSON.parse(encodeCursor("PreToolUse", { kind: "deny", reason: "no" }).stdout);
    expect(at(deny, "permission")).toBe("deny");
    expect(CURSOR_MAP.encode.PreToolUse.deny).toBe("permission=deny");
    expect(JSON.parse(encodeCursor("PreToolUse", { kind: "ask", reason: "r" }).stdout).permission).toBe("deny");
    const patch = JSON.parse(encodeCursor("PreToolUse", { kind: "allow", patch: { file_path: "a" } }).stdout);
    expect(at(patch, CURSOR_MAP.encode.PreToolUse.input_patch)).toEqual({ path: "a" });
    const ctx = JSON.parse(encodeCursor("SessionStart", { kind: "text", context: "c", banner: "", exitCode: 0 }).stdout);
    expect(at(ctx, CURSOR_MAP.encode.SessionStart.context)).toBe("c");
    expect(JSON.parse(encodeCursor("UserPromptSubmit", { kind: "block", reason: "b" }).stdout).continue).toBe(false);
  });

  test("every Cursor answer is observed: no pair is verified until a logged-in run proves it", () => {
    const out = answerFor("cursor", "PreToolUse", { kind: "deny", reason: "no" }, {});
    expect(out.stdout).toBe("");
    expect(JSON.parse(out.stderr)).toMatchObject({ host_id: "cursor", hypothetical: "deny", pairs: { "PreToolUse:deny": "documented" } });
  });
});
