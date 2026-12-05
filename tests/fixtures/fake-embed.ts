/**
 * A deterministic stand-in for an embedding server, used as the egress gate's
 * transport in tests: each token is hashed to one of DIM dimensions, and a few
 * synonyms share a dimension so a page can match a query with no shared word.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import type { EgressFetch } from "../../src/domains/security";

export const FAKE_DIM = 1024;
export const FAKE_ENDPOINT = "http://127.0.0.1:11434/api/embed";
const SYNONYMS: Record<string, string> = { database: "sqlite", relational: "sqlite" };

export function fakeEmbed(text: string): number[] {
  const v: number[] = new Array<number>(FAKE_DIM).fill(0);
  for (const raw of text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []) {
    const t = SYNONYMS[raw] ?? raw;
    if (t.length < 2) continue;
    v[crypto.createHash("sha256").update(t).digest().readUInt32LE(0) % FAKE_DIM]! += 1;
  }
  if (!v.some((x) => x !== 0)) v[0] = 1;
  return v;
}

export interface FakeCall {
  url: string;
  input: string[];
  headers: Record<string, string>;
}

export function fakeEmbedFetch(calls: FakeCall[] = [], opts: { delay?: () => Promise<void> } = {}): EgressFetch & { calls: FakeCall[] } {
  const f = (async (url: string, init: { body: string; headers: Record<string, string> }) => {
    const body = JSON.parse(init.body) as { input: string[] };
    calls.push({ url, input: body.input, headers: init.headers });
    if (opts.delay) await opts.delay();
    // The hosted shape answers `data[]`, the local one `embeddings`.
    const json = url.includes("/v1/") ? { data: body.input.map((t, index) => ({ index, embedding: fakeEmbed(t) })) } : { embeddings: body.input.map(fakeEmbed) };
    return { ok: true, status: 200, json: async () => json };
  }) as unknown as EgressFetch & { calls: FakeCall[] };
  f.calls = calls;
  return f;
}

/** Write `.guild/settings.json` with an embeddings block (and keep other keys). */
export function writeEmbeddingsSettings(root: string, block: Record<string, unknown>): void {
  const file = path.join(root, ".guild", "settings.json");
  let doc: Record<string, unknown> = {};
  try {
    doc = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    /* new file */
  }
  doc["embeddings"] = { provider: "local", endpoint: FAKE_ENDPOINT, model: "fake-embed", consented_destinations: [FAKE_ENDPOINT], ...block };
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
}
