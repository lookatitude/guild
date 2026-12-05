import { describe, expect, it } from "bun:test";

import { canonicalDestination, createKnowledgeEgressGate, EgressConsentError, EgressSensitivityError, prepareEgressText, type EgressFetch } from "./knowledge-egress";

function recorder(): EgressFetch & { bodies: string[] } {
  const bodies: string[] = [];
  const f = (async (_url: string, init: { body: string }) => {
    bodies.push(init.body);
    return { ok: true, status: 200, json: async () => ({ ok: 1 }) };
  }) as EgressFetch & { bodies: string[] };
  f.bodies = bodies;
  return f;
}

const req = (url: string, texts: Array<{ text: string; sensitivity?: string }>) => ({
  url,
  purpose: "embed_query" as const,
  texts,
  body: (t: string[]) => ({ input: t }),
  parse: (j: unknown) => j,
});

describe("knowledge egress gate", () => {
  it("a destination is scheme, host, port and path; query, fragment and case do not change it; credentials are refused", () => {
    expect(canonicalDestination("https://API.example.com/v1/embeddings/?x=1#f")).toBe("https://api.example.com:443/v1/embeddings");
    expect(canonicalDestination("http://127.0.0.1:11434/api/embed")).toBe("http://127.0.0.1:11434/api/embed");
    expect(canonicalDestination("https://api.example.com/v1/embeddings")).not.toBe(canonicalDestination("https://api.example.com/v2/embeddings"));
    expect(() => canonicalDestination("https://u:p@api.example.com/")).toThrow(/credentials/);
    expect(() => canonicalDestination("file:///etc/passwd")).toThrow(/scheme/);
  });

  it("makes no call to a destination without consent, and calls one with it", async () => {
    const f = recorder();
    const gate = createKnowledgeEgressGate({ consented: ["https://api.example.com/v1/embeddings"], fetch: f });
    await expect(gate.send(req("https://other.example.com/v1/embeddings", [{ text: "q" }]))).rejects.toBeInstanceOf(EgressConsentError);
    await expect(gate.send(req("https://api.example.com/v1/other", [{ text: "q" }]))).rejects.toBeInstanceOf(EgressConsentError);
    expect(f.bodies).toHaveLength(0);
    await gate.send(req("https://api.example.com/v1/embeddings?k=1", [{ text: "q" }]));
    expect(f.bodies).toHaveLength(1);
    expect(gate.log).toEqual([{ destination: "https://api.example.com:443/v1/embeddings", purpose: "embed_query", texts: 1, redactions: 0 }]);
  });

  it("refuses text above the sensitivity ceiling and scrubs secrets from the rest before sending", async () => {
    const f = recorder();
    const gate = createKnowledgeEgressGate({ consented: ["https://api.example.com/e"], fetch: f, maxSensitivity: "internal" });
    await expect(gate.send(req("https://api.example.com/e", [{ text: "plan", sensitivity: "confidential" }]))).rejects.toBeInstanceOf(EgressSensitivityError);
    expect(f.bodies).toHaveLength(0);
    await gate.send(req("https://api.example.com/e", [{ text: "token ghp_abcdefghijklmnopqrstuvwxyz0123456789 here" }]));
    expect(f.bodies[0]).not.toContain("ghp_abcdefghijklmnopqrstuvwxyz0123456789");
    expect(f.bodies[0]).toContain("SECRET-REDACTED");
    expect(prepareEgressText({ text: "public words", sensitivity: "public" }, "public").text).toBe("public words");
  });
});

describe("knowledge egress gate: team stores", () => {
  it("a postgres destination is host, port and database; credentials are refused", () => {
    expect(canonicalDestination("postgresql://DB.example.com/guild?sslmode=require")).toBe("postgres://db.example.com:5432/guild");
    expect(canonicalDestination("postgres://db.example.com:6543/guild")).toBe("postgres://db.example.com:6543/guild");
    expect(() => canonicalDestination("postgres://u:p@db.example.com/guild")).toThrow(/credentials/);
  });

  it("a store's API paths are allowed under its consented base URL and nowhere else", async () => {
    const f = recorder();
    const gate = createKnowledgeEgressGate({ consented: ["http://127.0.0.1:6333"], fetch: f, setting: "remote_store.consented_destinations" });
    expect(gate.allowsUnder("http://127.0.0.1:6333", "http://127.0.0.1:6333/collections/x")).toBe(true);
    expect(gate.allowsUnder("http://localhost:6333", "http://localhost:6333/collections/x")).toBe(false);
    await expect(gate.request({ url: "http://127.0.0.1:7333/aliases", destination: "http://127.0.0.1:6333", purpose: "remote_search", method: "GET" })).rejects.toThrow(/not under/);
    await expect(gate.request({ url: "http://localhost:6333/aliases", destination: "http://localhost:6333", purpose: "remote_search", method: "GET" })).rejects.toThrow(/remote_store\.consented_destinations/);
    expect(f.bodies).toHaveLength(0);
    const res = await gate.request({ url: "http://127.0.0.1:6333/points", destination: "http://127.0.0.1:6333", purpose: "upload_document", method: "PUT", texts: [{ text: "key ghp_abcdefghijklmnopqrstuvwxyz0123456789" }], body: (t) => ({ t }) });
    expect(res.ok).toBe(true);
    expect(f.bodies[0]).toContain("SECRET-REDACTED");
    expect(() => gate.release("http://127.0.0.1:6333", "upload_document", [{ text: "x", sensitivity: "confidential" }])).toThrow(/confidential/);
  });
});
