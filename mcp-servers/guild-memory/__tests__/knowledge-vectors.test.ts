/**
 * Local vectors through the real guild-knowledge server and the real CLI, with
 * a real loopback HTTP embedding endpoint: the server's declared network
 * (consented destinations only) matches what it does.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { buildServerWithCapabilities } from "../../../src/runtime/mcp/guild-memory/index";
import { createIdleMerger } from "../../../src/runtime/mcp/guild-memory/idle-merge";
import { knowledgeMainAsync } from "../../../src/runtime/cli/knowledge";
import { createGuildStorage } from "../../../src/domains/state";
import { readManifest } from "../../../src/domains/knowledge";
import { fakeEmbed, writeEmbeddingsSettings } from "../../../tests/fixtures/fake-embed";
import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../tests/fixtures/layout-3-knowledge";

const PLUGIN_ROOT = path.resolve(__dirname, "..", "..", "..");
let fx: KnowledgeFixture;
let client: Client | undefined;
let server: http.Server;
let endpoint: string;
let requests: string[][];

beforeEach(async () => {
  fx = buildKnowledgeFixture();
  requests = [];
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += String(d)));
    req.on("end", () => {
      const input = (JSON.parse(body) as { input: string[] }).input;
      requests.push(input);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ embeddings: input.map(fakeEmbed) }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/embed`;
  const policy = createGuildStorage(fx.project).project!.config();
  fs.mkdirSync(path.dirname(policy), { recursive: true });
  fs.writeFileSync(policy, JSON.stringify({ recall: { backend: "hybrid" } }) + "\n");
  fx.writePage(fx.project, "concepts/storage.md", "# Storage engine\n\nPersisted rows live in a relational database file on disk.", { title: "Storage engine" });
});
afterEach(async () => {
  await client?.close();
  client = undefined;
  await new Promise<void>((r) => server.close(() => r()));
  fx.cleanup();
});

async function connect(): Promise<Client> {
  const { server: s } = buildServerWithCapabilities({ projectRoot: fx.project, activation: RELEASED, pluginRoot: PLUGIN_ROOT });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await s.connect(a);
  const c = new Client({ name: "knowledge-vectors-test", version: "0" });
  await c.connect(b);
  return c;
}

async function cli(argv: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = "";
  let err = "";
  const code = await knowledgeMainAsync([...argv, "--cwd", fx.project], { activation: RELEASED, stdout: (s) => (out += s), stderr: (s) => (err += s), ensureLayout: () => {}, env: {} });
  return { code, out, err };
}

async function query(text: string): Promise<{ backend: string; degraded_reason: string | null; results: Array<{ id: string; retrieved_by?: string[] }> }> {
  client ??= await connect();
  const r = await client.callTool({ name: "knowledge_query", arguments: { cwd: fx.project, query: text } });
  return JSON.parse((r as { content: { text: string }[] }).content[0]!.text);
}

describe("guild-knowledge with vectors", () => {
  it("without consent neither the embed job nor a query reaches the endpoint; with it, both do and the query is hybrid", async () => {
    writeEmbeddingsSettings(fx.project, { endpoint, consented_destinations: [] });
    const blocked = await cli(["embed"]);
    expect(blocked.code).toBe(3);
    expect(JSON.parse(blocked.out).status).toBe("blocked");
    const q0 = await query("sqlite keyed");
    expect(q0.backend).toBe("bm25");
    expect(q0.degraded_reason).toMatch(/no consent/);
    expect(requests).toHaveLength(0);

    writeEmbeddingsSettings(fx.project, { endpoint, consented_destinations: [endpoint] });
    const embedded = await cli(["embed"]);
    expect(embedded.code).toBe(0);
    expect(JSON.parse(embedded.out).status).toBe("embedded");
    const q1 = await query("sqlite keyed");
    expect(q1.backend).toBe("hybrid");
    expect(q1.results.find((h) => h.id === "wiki:concepts/storage")?.retrieved_by).toEqual(["vector"]);
    const viaCli = JSON.parse((await cli(["query", "sqlite", "keyed"])).out) as { backend: string };
    expect(viaCli.backend).toBe("hybrid");
    expect(requests.length).toBeGreaterThan(2);
  });

  it("guild knowledge merge, and the server's idle merge, merge a model's segments", async () => {
    writeEmbeddingsSettings(fx.project, { endpoint, consented_destinations: [endpoint] });
    for (let i = 0; i < 3; i++) {
      fx.writePage(fx.project, `concepts/p${i}.md`, `# P${i}\n\nPage ${i}.`);
      expect((await cli(["embed"])).code).toBe(0);
    }
    const st = createGuildStorage(fx.project);
    expect(readManifest(st, "local/fake-embed").segments.length).toBe(3);
    const merged = JSON.parse((await cli(["merge"])).out) as { merged: string[] };
    expect(merged.merged).toHaveLength(3);
    expect(readManifest(st, "local/fake-embed").segments.length).toBe(1);

    const ran: string[] = [];
    const idle = createIdleMerger({ delayMs: 20, run: (root) => void ran.push(root) });
    idle.touch(fx.project);
    idle.touch(fx.project);
    await new Promise((r) => setTimeout(r, 60));
    expect(ran).toEqual([fx.project]);
  });
});
