/**
 * capabilities.test.ts — capability_list / capability_get and project tools on
 * the wiki server, through a real MCP client over the SDK's in-memory transport.
 *
 * Done when: a tool created in a session is callable in that session after
 * approval (the server re-lists without a restart); a tool with no pin, or a
 * changed one, is refused at call time. Also: the .mcp.json declaration covers
 * what the server reads and writes for capabilities.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { buildServerWithCapabilities } from "../../../src/runtime/mcp/guild-memory/index";
import { approveTool } from "../../../src/domains/dispatch";
import { buildLayout3Fixture, CLAUDE_ENV, ECHO_SCRIPT, RELEASED, writeTool, type Layout3Fixture } from "../../../tests/fixtures/layout-3-capabilities";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..", "..");
let fx: Layout3Fixture;
let client: Client;

async function connect(activation = RELEASED): Promise<Client> {
  const { server } = buildServerWithCapabilities({ projectRoot: fx.project, activation, env: { ...CLAUDE_ENV }, pluginRoot: PLUGIN_ROOT });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const c = new Client({ name: "capabilities-test", version: "0" });
  await c.connect(b);
  return c;
}

const textOf = (r: unknown): string => ((r as { content: { text: string }[] }).content[0]?.text ?? "");

beforeEach(() => {
  fx = buildLayout3Fixture();
});
afterEach(async () => {
  await client?.close();
  fx.cleanup();
});

describe("capability tools", () => {
  it("capability_list shows project, inherited workspace and machinery definitions", async () => {
    client = await connect();
    const r = await client.callTool({ name: "capability_list", arguments: { cwd: fx.project } });
    const doc = JSON.parse(textOf(r)) as { capabilities: { kind: string; name: string; home: string }[] };
    const names = doc.capabilities.map((c) => `${c.kind}:${c.name}:${c.home}`);
    expect(names).toContain("agent:builder:project");
    expect(names).toContain("agent:shared-reviewer:workspace");
    expect(names).toContain("agent:advisor:plugin");
    expect(names).toContain("skill:shared-skill:workspace");
    expect(names).not.toContain("agent:ws-only:workspace");
  });

  it("capability_get loads a definition created in this session", async () => {
    client = await connect();
    fs.writeFileSync(path.join(fx.project, ".guild", "agents", "fresh.md"), "---\nname: fresh\ndescription: new\n---\nBody of fresh.\n");
    const r = await client.callTool({ name: "capability_get", arguments: { kind: "agent", name: "fresh", cwd: fx.project } });
    expect(JSON.parse(textOf(r)).body).toContain("Body of fresh.");
    const missing = await client.callTool({ name: "capability_get", arguments: { kind: "skill", name: "nope", cwd: fx.project } });
    expect(missing.isError).toBe(true);
  });

  it("refuses on an inactive build", async () => {
    client = await connect({ layout: 3, released: false });
    const r = await client.callTool({ name: "capability_list", arguments: { cwd: fx.project } });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain("Layout 3 release");
  });
});

describe("project tools", () => {
  it("a tool created in a session is callable in that session after approval", async () => {
    client = await connect();
    const before = (await client.listTools()).tools.map((t) => t.name);
    expect(before).not.toContain("tool_echo_args");
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: "args_schema:\n  properties:\n    q: { type: string }\n  required: [q]", proposed: true });
    expect((await client.listTools()).tools.map((t) => t.name)).not.toContain("tool_echo_args");
    const approved = approveTool({ cwd: fx.project, name: "echo-args", approver: "P", confirm: () => true, env: { ...CLAUDE_ENV }, activation: RELEASED });
    expect(approved.ok).toBe(true);
    const listed = (await client.listTools()).tools.find((t) => t.name === "tool_echo_args");
    expect(listed?.inputSchema.required).toEqual(["q"]);
    const r = await client.callTool({ name: "tool_echo_args", arguments: { q: "mcp" } });
    expect(r.isError).toBeFalsy();
    expect(textOf(r)).toBe('got:{"q":"mcp"}');
  });

  it("refuses at call time when the pin no longer matches, and drops a removed tool", async () => {
    const dir = writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT, yaml: "args_schema:\n  properties:\n    q: { type: string }" });
    approveTool({ cwd: fx.project, name: "echo-args", approver: "P", confirm: () => true, env: { ...CLAUDE_ENV }, activation: RELEASED });
    client = await connect();
    expect((await client.listTools()).tools.map((t) => t.name)).toContain("tool_echo_args");
    fs.appendFileSync(path.join(dir, "run.js"), "\n// changed\n");
    const r = await client.callTool({ name: "tool_echo_args", arguments: { q: "x" } });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain("refused (approval)");
    fs.rmSync(dir, { recursive: true });
    expect((await client.listTools()).tools.map((t) => t.name)).not.toContain("tool_echo_args");
  });

  it("an unpinned tool is listed but refused when called", async () => {
    writeTool({ root: fx.project, name: "echo-args", script: ECHO_SCRIPT });
    client = await connect();
    const r = await client.callTool({ name: "tool_echo_args", arguments: {} });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain("no approval pin");
  });

  it("serves no project tools when started outside a project (--describe)", async () => {
    const { server } = buildServerWithCapabilities({ activation: RELEASED });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await server.connect(a);
    client = new Client({ name: "describe", version: "0" });
    await client.connect(b);
    const names = (await client.listTools()).tools.map((t) => t.name);
    expect(names).toContain("capability_list");
    expect(names.some((n) => n.startsWith("tool_"))).toBe(false);
  });
});

describe(".mcp.json declaration", () => {
  it("declares the definition trees capability reads touch and the tool scratch it writes", () => {
    const decl = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, ".mcp.json"), "utf8")) as {
      mcpServers: Record<string, { mcp_capability: { read_paths: string[]; write_paths: string[]; tool_execution?: { sandbox: string[] } } }>;
    };
    const cap = decl.mcpServers["guild-knowledge"]!.mcp_capability;
    for (const p of [".guild/storage-layout.json", ".guild/agents/**", ".guild/skills/**", ".guild/tools/**", "<workspace>/.guild/agents/**", "<workspace>/.guild/skills/**", "<workspace>/.guild/tools/**", "${CLAUDE_PLUGIN_ROOT}/agents/**"]) {
      expect(cap.read_paths).toContain(p);
    }
    expect(cap.write_paths).toContain("<temporary>/tools/**");
    expect(cap.tool_execution?.sandbox).toEqual(["host", "bubblewrap", "seatbelt"]);
  });
});
