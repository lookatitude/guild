/**
 * Knowledge core: the local store against layout 3 fixtures (released activation).
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../../tests/fixtures/layout-3-knowledge";
import { LAYOUT_3_ACTIVATION } from "../../state";
import { basisDigest, sourceWorktreeId, type Sha256 } from "../publish/source-basis";
import { publishGeneration, type BasisRef } from "../publish/publication";
import { admitKnowledgeForCritical } from "../model/store-model";
import { createLocalStore, KnowledgeStoreInactiveError } from "./store-local";
import { KnowledgeRuntimeFloorError } from "./store-sqlite";
import { readCurrent, readSources, snapshotFile, snapshotsDir } from "./store-snapshot";
import { registerKnowledgeSource } from "../sources/store-sources";
import { mutateEdgeDocument, knowledgeLinksFile } from "../sources/graph/edge-document";
import { knowledgeIndexesDir } from "../../state";

let fx: KnowledgeFixture;
beforeEach(() => {
  fx = buildKnowledgeFixture();
});
afterEach(() => fx.cleanup());

const store = (extra: Partial<Parameters<typeof createLocalStore>[0]> = {}) => createLocalStore({ root: fx.project, activation: RELEASED, composite: null, ...extra });

describe("activation and runtime floor", () => {
  it("is switched on by the Layout 3 release; an unreleased build opens no store", () => {
    expect(LAYOUT_3_ACTIVATION.released).toBe(true);
    expect(() => createLocalStore({ root: fx.project, activation: { layout: 3, released: false } })).toThrow(KnowledgeStoreInactiveError);
  });

  it("with no SQLite driver the store refuses with the runtime-floor message and never parses files", () => {
    let read = 0;
    expect(() =>
      createLocalStore({
        root: fx.project,
        activation: RELEASED,
        loader: () => {
          throw new Error("Cannot find module 'node:sqlite'");
        },
        onFileRead: () => void read++,
      }),
    ).toThrow(KnowledgeRuntimeFloorError);
    expect(read).toBe(0);
  });
});

describe("snapshot key", () => {
  it("editing one wiki page changes the snapshot key", async () => {
    const s = store();
    const a = await s.query({ text: "sqlite snapshot" });
    fx.writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nA snapshot now also holds eligibility.");
    const b = await s.query({ text: "sqlite snapshot" });
    expect(a.snapshot_key).not.toBe(b.snapshot_key);
    expect(b.hits.some((h) => h.text.includes("eligibility"))).toBe(true);
  });

  it("an edit during the build: the published key matches the bytes that were indexed", async () => {
    const target = path.join(fx.project, ".guild", "wiki", "concepts", "snapshot.md");
    const original = fs.readFileSync(target, "utf8");
    let edited = false;
    const s = store({
      onFileRead: (abs) => {
        if (!edited && abs.endsWith(path.join("decisions", "use-sqlite.md"))) {
          edited = true;
          fs.writeFileSync(target, original.replace("full-text index", "mid-build rewrite"));
        }
      },
    });
    const r = await s.query({ text: "snapshot chunks" });
    // The key names the bytes that were read: the snapshot holds either the old
    // or the new text, and the key re-derived from what it holds is the same key.
    const hit = r.hits.find((h) => h.id === "wiki:concepts/snapshot")!;
    const indexedNew = hit.text.includes("mid-build rewrite");
    fs.writeFileSync(target, indexedNew ? original.replace("full-text index", "mid-build rewrite") : original);
    const s2 = store();
    const set = readSources({ root: fx.project, storage: s2.storage, scope: "project" });
    expect(set.key).toBe(r.snapshot_key!);
    // And the next verified query after the edit is current.
    fs.writeFileSync(target, original.replace("full-text index", "mid-build rewrite"));
    const after = await s2.query({ text: "rewrite" });
    expect(after.hits.some((h) => h.text.includes("mid-build rewrite"))).toBe(true);
  });

  it("a source added in a test changes the key with no change to index code", async () => {
    const s = store();
    const before = (await s.query({ text: "sqlite" })).snapshot_key;
    const off = registerKnowledgeSource({
      id: "zz-test",
      version: "1",
      read: () => ({ id: "zz-test", version: "1", digest: "f".repeat(64), inputs: [], items: [], chunks: [], edges: [] }),
    });
    try {
      const after = (await s.query({ text: "sqlite" })).snapshot_key;
      expect(after).not.toBe(before);
    } finally {
      off();
    }
  });
});

describe("eligibility and candidates", () => {
  it("a page that supersedes an unchanged page stops the old page being returned", async () => {
    const s = store();
    expect((await s.query({ text: "immutable sqlite file" })).hits.map((h) => h.id)).toContain("wiki:decisions/use-sqlite");
    fx.writePage(fx.project, "decisions/use-duckdb.md", "# Use DuckDB\n\nReplaces the immutable sqlite file decision.", { title: "Use DuckDB", supersedes: ["decisions/use-sqlite"] });
    const ids = (await s.query({ text: "immutable sqlite file" })).hits.map((h) => h.id);
    expect(ids).toContain("wiki:decisions/use-duckdb");
    expect(ids).not.toContain("wiki:decisions/use-sqlite");
  });

  it("a proposal is found at once with the candidates option, labelled unapproved and ranked last; a default query never returns it", async () => {
    const s = store();
    const receipt = await s.propose({ title: "Zebra caching", body: "Cache zebra stripes in sqlite for speed." });
    expect(receipt.status).toBe("candidate");
    const withC = await s.query({ text: "sqlite zebra", include_candidates: true });
    const c = withC.hits.find((h) => h.id === receipt.id)!;
    expect(c.unapproved).toBe(true);
    expect(withC.hits[withC.hits.length - 1]!.id).toBe(receipt.id);
    expect(admitKnowledgeForCritical(withC)).toBe(false);
    const plain = await s.query({ text: "sqlite zebra" });
    expect(plain.hits.map((h) => h.id)).not.toContain(receipt.id);
  });
});

describe("freshness", () => {
  function observe(root: string): BasisRef {
    const H = (c: string) => `sha256:${c.repeat(64)}` as Sha256;
    const inventory = fs.readdirSync(path.join(root, "src")).sort().map((f) => ({ path: `src/${f}`, sha256: basisDigest(fs.readFileSync(path.join(root, "src", f), "utf8")) }));
    const basis = { commit: null, tree: H("1"), dirty_blob_manifest: H("2"), file_inventory: basisDigest(inventory), resolver_policy: H("3"), scan_policy: H("4"), source_worktree_id: sourceWorktreeId(root) };
    return { basis, source_basis_hash: basisDigest(basis), inventory };
  }
  function publishGraph(): void {
    const b = observe(fx.project);
    const graph = JSON.stringify({ nodes: [{ id: "src/a.ts#a", name: "alphaConstant", type: "variable", path: "src/a.ts" }], edges: [] });
    const r = publishGeneration({
      indexesDir: knowledgeIndexesDir(fx.project),
      identity: { source_id: "owner", durable_owner_source_id: "owner", publication_scope_source_id: "owner" },
      layers: { structural_graph: { artifact: "knowledge-graph.json", digest: (a) => basisDigest(a["knowledge-graph.json"]!.toString()) } },
      channels: ["structural_graph"],
      base: null,
      basis: b,
      observe: () => b,
      artifacts: { "knowledge-graph.json": graph },
    });
    expect(r.status).toBe("published");
  }

  it("editing a source file with the publication unchanged leaves wiki results current and reports graph results stale", async () => {
    publishGraph();
    const s = store({ observeGraphBasis: () => observe(fx.project) });
    const before = await s.query({ text: "alphaConstant snapshot" });
    expect(before.hits.find((h) => h.channel === "graph")!.freshness).toBe("current_for_basis");
    fs.writeFileSync(path.join(fx.project, "src", "a.ts"), "export const a = 2;\n");
    const after = await s.query({ text: "alphaConstant snapshot" });
    expect(after.snapshot_key).toBe(before.snapshot_key);
    expect(after.hits.find((h) => h.channel === "wiki")!.freshness).toBe("current_for_basis");
    expect(after.hits.find((h) => h.channel === "graph")!.freshness).toBe("stale");
    expect(after.sources[0]!.k03_generation?.startsWith("sha256:")).toBe(true);
  });

  it("a hook query that cannot verify answers from CURRENT marked pending, and critical acceptance rejects it", async () => {
    const s = store();
    const verified = await s.query({ text: "sqlite" });
    expect(admitKnowledgeForCritical(verified)).toBe(true);
    fx.writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nEdited after the build; sqlite still.");
    const hook = await s.query({ text: "sqlite", hook: { budget_ms: 5 } });
    expect(hook.verified).toBe(false);
    expect(hook.snapshot_key).toBe(verified.snapshot_key);
    expect(hook.hits.length).toBeGreaterThan(0);
    expect(hook.hits.every((h) => h.freshness === "pending")).toBe(true);
    expect(admitKnowledgeForCritical(hook)).toBe(false);
  });
});

describe("edges", () => {
  it("adding one edge and pruning one edge each change the key and the neighbours; a tombstone keeps the record and removes the edge", async () => {
    const s = store();
    const file = knowledgeLinksFile(s.storage);
    mutateEdgeDocument(file, (d) => ({ ...d, links: [...d.links, { from: "wiki:decisions/use-sqlite.md", to: "wiki:concepts/snapshot.md", type: "implements", run_id: "r1" }] }));
    const k1 = (await s.query({ text: "sqlite" })).snapshot_key;
    expect((await s.neighbors("wiki:decisions/use-sqlite")).map((i) => i.id)).toContain("wiki:concepts/snapshot");
    // Expansion brings the neighbour in.
    const exp = await s.query({ text: "immutable" });
    expect(exp.hits.find((h) => h.id === "wiki:concepts/snapshot")?.via).toBe("wiki:decisions/use-sqlite");

    mutateEdgeDocument(file, (d) => ({ ...d, links: [...d.links, { from: "wiki:concepts/snapshot.md", to: "file:src/a.ts", type: "cites", run_id: "r1" }] }));
    const k2 = (await s.query({ text: "sqlite" })).snapshot_key;
    expect(k2).not.toBe(k1);
    expect((await s.neighbors("wiki:concepts/snapshot")).map((i) => i.id)).toContain("file:src/a.ts");

    mutateEdgeDocument(file, (d) => ({ ...d, links: d.links.filter((l) => l.to !== "file:src/a.ts") }));
    const k3 = (await s.query({ text: "sqlite" })).snapshot_key;
    expect(k3).not.toBe(k2);
    expect((await s.neighbors("wiki:concepts/snapshot")).map((i) => i.id)).not.toContain("file:src/a.ts");

    mutateEdgeDocument(file, (d) => ({ ...d, links: d.links.map((l) => ({ ...l, tombstoned: true, tombstoned_reason: "test" })) }));
    const k4 = (await s.query({ text: "sqlite" })).snapshot_key;
    expect(k4).not.toBe(k3);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).links).toHaveLength(1);
    expect(await s.neighbors("wiki:decisions/use-sqlite")).toEqual([]);
    expect((await s.query({ text: "immutable" })).hits.find((h) => h.via)).toBeUndefined();
  });
});

describe("memory", () => {
  it("indexes run summaries and lessons and never the archive", async () => {
    const mem = path.join(fx.project, ".guild", "memory");
    fs.mkdirSync(path.join(mem, "summaries"), { recursive: true });
    fs.mkdirSync(path.join(mem, "lessons"), { recursive: true });
    fs.mkdirSync(path.join(mem, "_archive", "summaries"), { recursive: true });
    fs.writeFileSync(path.join(mem, "summaries", "run-1.md"), "---\nkind: run_summary\n---\n\n# Run 1\n\nThe quokka migration finished.\n");
    fs.writeFileSync(path.join(mem, "lessons", "run-1-1.md"), "---\nkind: lesson\n---\n\n# Lesson\n\nQuokka tests need a fresh cache.\n");
    fs.writeFileSync(path.join(mem, "_archive", "summaries", "run-0.md"), "# Run 0\n\nAn archived quokka summary.\n");
    const ids = (await store().query({ text: "quokka" })).hits.map((h) => h.id);
    expect(ids).toContain("memory:summaries/run-1");
    expect(ids).toContain("memory:lessons/run-1-1");
    expect(ids.some((i) => i.includes("run-0"))).toBe(false);
  });
});

describe("snapshot files", () => {
  it("publishes CURRENT and leaves no journal beside an opened snapshot", async () => {
    const s = store();
    const r = await s.query({ text: "sqlite" });
    expect(readCurrent(s.storage)!.snapshot_key).toBe(r.snapshot_key!);
    expect(fs.existsSync(snapshotFile(s.storage, r.snapshot_key!))).toBe(true);
    expect(fs.readdirSync(snapshotsDir(s.storage)).filter((n) => /-(journal|wal|shm)$/.test(n))).toEqual([]);
  });
});
