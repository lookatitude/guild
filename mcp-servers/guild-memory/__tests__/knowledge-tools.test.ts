/**
 * knowledge-tools.test.ts — the renamed guild-knowledge server on a layout 3
 * root, through a real MCP client over the SDK's in-memory transport.
 *
 * Done when: a call to the renamed server is still pin-checked; the declaration
 * matches what the server does; an agent can propose knowledge and immediately
 * find it as a candidate, absent from a default query; the old tool names answer
 * through the same handlers.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { buildServerWithCapabilities } from "../../../src/runtime/mcp/guild-memory/index";
import { describeMcp } from "../../../src/runtime/mcp";
import { GUILD_MCP_SERVER_IDS, shippedPinFor, type ShippedMcpPins } from "../../../hooks/lib/security/mcp-hash-pin";
import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../tests/fixtures/layout-3-knowledge";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..", "..");
let fx: KnowledgeFixture;
let client: Client;

async function connect(activation = RELEASED): Promise<Client> {
  const { server } = buildServerWithCapabilities({ projectRoot: fx.project, activation, pluginRoot: PLUGIN_ROOT });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const c = new Client({ name: "knowledge-tools-test", version: "0" });
  await c.connect(b);
  return c;
}

const textOf = (r: unknown): string => ((r as { content: { text: string }[] }).content[0]?.text ?? "");
const call = async (name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> => {
  const r = await client.callTool({ name, arguments: { cwd: fx.project, ...args } });
  expect((r as { isError?: boolean }).isError ?? false).toBe(false);
  return JSON.parse(textOf(r)) as Record<string, unknown>;
};
type Hit = { id: string; unapproved: boolean; path: string };

function listFiles(dir: string): Map<string, number> {
  const out = new Map<string, number>();
  const walk = (d: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const abs = path.join(d, e.name);
      if (e.isDirectory()) walk(abs);
      else out.set(abs, fs.statSync(abs).mtimeMs);
    }
  };
  walk(dir);
  return out;
}

beforeEach(() => {
  fx = buildKnowledgeFixture();
});
afterEach(async () => {
  await client?.close();
  fx.cleanup();
});

describe("guild-knowledge server", () => {
  it("a proposed candidate is found with include_candidates and absent from a default query", async () => {
    client = await connect();
    const receipt = await call("knowledge_propose", { title: "Pelican caching rule", body: "Cache pelican lookups for one hour." });
    expect(String(receipt["id"])).toMatch(/^candidate:/);
    const withC = (await call("knowledge_query", { query: "pelican", include_candidates: true }))["results"] as Hit[];
    const found = withC.find((h) => h.id === receipt["id"]);
    expect(found?.unapproved).toBe(true);
    const plain = (await call("knowledge_query", { query: "pelican" }))["results"] as Hit[];
    expect(plain.some((h) => h.id === receipt["id"])).toBe(false);
  });

  it("wiki_search and wiki_get answer through the knowledge handlers on an active root", async () => {
    client = await connect();
    const viaNew = await call("knowledge_query", { query: "sqlite" });
    const viaOld = await call("wiki_search", { query: "sqlite" });
    expect((viaOld["results"] as Hit[]).map((h) => h.id)).toEqual((viaNew["results"] as Hit[]).map((h) => h.id));
    expect((viaOld["results"] as Hit[]).some((h) => h.path === "decisions/use-sqlite.md")).toBe(true);
    const got = await call("wiki_get", { path: "decisions/use-sqlite.md" });
    expect(got["id"]).toBe("wiki:decisions/use-sqlite");
    expect(typeof got["retrieval_id"]).toBe("string");
  });

  it("returns the retrieval id it wrote, and a session argument writes the attributed record", async () => {
    client = await connect();
    fs.mkdirSync(path.join(fx.project, ".guild", "runs", "run-k1"), { recursive: true });
    const res = await call("knowledge_query", { query: "sqlite", session: "sess-1", run_id: "run-k1", task_id: "t1" });
    expect(typeof res["retrieval_id"]).toBe("string");
    expect(res["recorded"]).toBe(true);
    const written = [...listFiles(path.join(fx.project, ".guild", "runs", "run-k1")).keys()].map((p) => path.relative(fx.project, p));
    expect(written.some((p) => p.includes(String(res["retrieval_id"])))).toBe(true);
  });

  it("an inactive root refuses the knowledge tools and keeps the layout 2 wiki_search", async () => {
    client = await connect({ layout: 3, released: false });
    const r = await client.callTool({ name: "knowledge_query", arguments: { cwd: fx.project, query: "sqlite" } });
    expect((r as { isError?: boolean }).isError).toBe(true);
    expect(textOf(r)).toContain("knowledge store unavailable");
    const old = await call("wiki_search", { query: "sqlite" });
    expect(old["wiki_root"]).toBe(path.join(fx.project, ".guild", "wiki"));
  });

  it("a call to the renamed server is pin-checked by the shipped description pins", () => {
    const pins = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, "runtime", "mcp-descriptions.pins.json"), "utf8")) as ShippedMcpPins;
    const described = describeMcp();
    expect(described.wiki.server).toBe("guild-knowledge");
    for (const tool of ["knowledge_query", "knowledge_get", "knowledge_neighbors", "knowledge_propose", "knowledge_status", "wiki_search", "wiki_get"]) {
      for (const spelling of [`mcp__guild-knowledge__${tool}`, `mcp__plugin_guild_guild-knowledge__${tool}`]) {
        const look = shippedPinFor(spelling, pins, undefined, GUILD_MCP_SERVER_IDS);
        expect(look.guildOwned).toBe(true);
        expect(look.sha256).toBe(pins.servers["guild-knowledge"]!.tools[tool]!);
        expect(typeof described.wiki.tools[tool]).toBe("string");
      }
    }
    expect(shippedPinFor("mcp__third_party_guild-knowledge__knowledge_query", pins, undefined, GUILD_MCP_SERVER_IDS).guildOwned).toBe(false);
  });

  it("the server writes only inside the declared write paths", async () => {
    const decl = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, ".mcp.json"), "utf8")) as {
      mcpServers: Record<string, { mcp_capability: { write_paths: string[]; read_paths: string[] } }>;
    };
    const cap = decl.mcpServers["guild-knowledge"]!.mcp_capability;
    expect(cap.write_paths).toContain(".guild/knowledge/candidates/**");
    expect(cap.write_paths).toContain("<cache>/knowledge/**");
    for (const r of [".guild/memory/summaries/**", ".guild/memory/lessons/**", ".guild/knowledge/candidates/**", "<knowledge-indexes>/**"]) expect(cap.read_paths).toContain(r);

    fs.mkdirSync(path.join(fx.project, ".guild", "runs", "run-k2"), { recursive: true });
    const before = new Map([...listFiles(fx.base)]);
    client = await connect();
    await call("knowledge_propose", { title: "Declared write", body: "Body." });
    await call("knowledge_query", { query: "sqlite", include_candidates: true, session: "sess-2", run_id: "run-k2" });
    await call("knowledge_get", { id: "wiki:decisions/use-sqlite" });
    await call("knowledge_neighbors", { id: "wiki:decisions/use-sqlite" });
    await call("knowledge_status", {});
    await call("wiki_search", { query: "snapshot" });
    const changed = [...listFiles(fx.base)].filter(([p, m]) => before.get(p) !== m).map(([p]) => p);
    expect(changed.length).toBeGreaterThan(0);
    const allowed = (abs: string): boolean => {
      const inProject = path.relative(fx.project, abs).split(path.sep).join("/");
      if (inProject.startsWith(".guild/knowledge/candidates/")) return true;
      if (/^\.guild\/runs\/[^/]+\/knowledge\//.test(inProject)) return true;
      // The session argument finishes the record under the run lock.
      if (/^\.guild\/runs\/[^/]+\/logs\/\.lock$/.test(inProject)) return true;
      const inCache = path.relative(fx.cacheHome, abs).split(path.sep).join("/");
      if (!inCache.startsWith("..") && inCache.split("/").includes("knowledge")) return true;
      const inState = path.relative(fx.stateHome, abs).split(path.sep).join("/");
      return !inState.startsWith("..") && inState.split("/").includes("telemetry");
    };
    expect(changed.filter((p) => !allowed(p))).toEqual([]);
  });
});
