/**
 * Local vectors: hybrid recall, the embedding store and its jobs, against
 * layout 3 fixtures (released activation). The embedder is the real local
 * endpoint provider behind the real egress gate; only the transport is fake.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../../tests/fixtures/layout-3-knowledge";
import { createGuildStorage } from "../../state";
import { knowledgeLinksFile, mutateEdgeDocument } from "../sources/graph/edge-document";
import { runEmbeddingJob, runMergeJob } from "../embed/embedding-job";
import { decodeSegment, loadModelVectors, modelDir, readManifest, reclaimSegments } from "../embed/embedding-store";
import { createLocalStore } from "./store-local";
import { readCurrent, reclaimSnapshots } from "./store-snapshot";
import { FAKE_ENDPOINT, fakeEmbedFetch, writeEmbeddingsSettings, type FakeCall } from "../../../../tests/fixtures/fake-embed";

const WORKER = path.join(import.meta.dir, "..", "..", "..", "..", "tests", "fixtures", "embed-worker.ts");
const BUN = Bun.which("bun") ?? "bun";
const DAY = 24 * 60 * 60 * 1000;

let fx: KnowledgeFixture;
let calls: FakeCall[];
beforeEach(() => {
  fx = buildKnowledgeFixture();
  calls = [];
  // recall.backend: hybrid through the real policy file.
  const policy = createGuildStorage(fx.project).project!.config();
  fs.mkdirSync(path.dirname(policy), { recursive: true });
  fs.writeFileSync(policy, JSON.stringify({ recall: { backend: "hybrid" } }) + "\n");
  writeEmbeddingsSettings(fx.project, {});
  fx.writePage(fx.project, "concepts/storage.md", "# Storage engine\n\nPersisted rows live in a relational database file on disk.", { title: "Storage engine", type: "concept" });
  fx.writePage(fx.project, "concepts/retention.md", "# Retention\n\nOld copies are removed after a day.", { title: "Retention", type: "concept" });
});
afterEach(() => fx.cleanup());

const store = (extra: Partial<Parameters<typeof createLocalStore>[0]> = {}) =>
  createLocalStore({ root: fx.project, activation: RELEASED, composite: null, egressFetch: fakeEmbedFetch(calls), ...extra });

const embedAll = async (s = store()) => {
  const { embedder, reason } = s.embedder();
  if (!embedder) throw new Error(reason ?? "no embedder");
  return runEmbeddingJob({ store: s, embedder, mergeThreshold: 1000 });
};

/** Items of the current snapshot with a chunk that has no vector for the fake model. */
function missingVectors(s: ReturnType<typeof store>): string[] {
  const have = loadModelVectors(s.storage, "local/fake-embed").vectors;
  const { snap } = s.openVerified();
  try {
    const rows = snap.db.prepare("SELECT chunk_sha256, item_id FROM chunks").all() as Array<{ chunk_sha256: string; item_id: string }>;
    return [...new Set(rows.filter((r) => !have.has(r.chunk_sha256)).map((r) => r.item_id))].sort();
  } finally {
    snap.close();
  }
}

function linkUseSqliteToRetention(): void {
  mutateEdgeDocument(knowledgeLinksFile(createGuildStorage(fx.project)), (d) => ({
    ...d,
    links: [...d.links, { from: "wiki:decisions/use-sqlite.md", to: "wiki:concepts/retention.md", type: "relates", run_id: "r1" }],
  }));
}

function runWorker(args: string[]): Promise<{ code: number; out: string; err: string }> & { done: () => boolean } {
  let finished = false;
  const p = new Promise<{ code: number; out: string; err: string }>((resolve) => {
    const child = spawn(BUN, [WORKER, ...args], { env: fx.env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += String(d)));
    child.stderr.on("data", (d) => (err += String(d)));
    child.on("close", (code) => {
      finished = true;
      resolve({ code: code ?? -1, out, err });
    });
  });
  return Object.assign(p, { done: () => finished });
}

/** Wait for a worker's signal file; a worker that exits first fails the wait with its output. */
async function waitFor(file: string, worker: ReturnType<typeof runWorker>, ms = 30_000): Promise<void> {
  const end = Date.now() + ms;
  while (!fs.existsSync(file)) {
    if (worker.done()) {
      const r = await worker;
      throw new Error(`worker exited ${r.code} before ${path.basename(file)}: ${r.err}${r.out}`);
    }
    if (Date.now() > end) throw new Error(`timed out waiting for ${file}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

describe("hybrid recall", () => {
  it("recall.backend: hybrid returns results fused from keyword, vector and graph candidates", async () => {
    linkUseSqliteToRetention();
    await embedAll();
    const res = await store().query({ text: "sqlite keyed", limit: 10 });
    expect(res.backend).toBe("hybrid");
    expect(res.degraded_reason).toBeNull();
    const by = (id: string) => res.hits.find((h) => h.id === id)?.retrieved_by ?? [];
    // Keyword and vector both found the decision.
    expect(by("wiki:decisions/use-sqlite")).toEqual(expect.arrayContaining(["keyword", "vector"]));
    // Only the vector scan found the storage page: it shares no word with the query.
    expect(by("wiki:concepts/storage")).toEqual(["vector"]);
    // Only graph expansion found the retention page.
    const retention = res.hits.find((h) => h.id === "wiki:concepts/retention")!;
    expect(retention.retrieved_by).toEqual(["graph"]);
    expect(retention.via).toBe("wiki:decisions/use-sqlite");
    // Fusion ranks the item found by two lists first.
    expect(res.hits[0]!.id).toBe("wiki:decisions/use-sqlite");
    expect(res.sources[0]!.embed_model).toBe("local/fake-embed");
    expect(res.sources[0]!.vector_coverage).toBe(1);
  });

  it("with no embedder configured it returns keyword and graph results and reports the degradation", async () => {
    linkUseSqliteToRetention();
    writeEmbeddingsSettings(fx.project, { provider: "none" });
    const res = await store().query({ text: "sqlite keyed" });
    expect(res.backend).toBe("bm25");
    expect(res.degraded_reason).toMatch(/no embedder configured/);
    expect(res.hits.find((h) => h.id === "wiki:decisions/use-sqlite")?.retrieved_by).toEqual(["keyword"]);
    expect(res.hits.find((h) => h.id === "wiki:concepts/retention")?.retrieved_by).toEqual(["graph"]);
    expect(res.hits.some((h) => h.id === "wiki:concepts/storage")).toBe(false);
    expect(res.sources[0]!.embed_model).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("a hook caller and a synchronous caller never embed, and say so", async () => {
    await embedAll();
    calls.length = 0;
    const s = store();
    const sync = s.querySync({ text: "sqlite" });
    expect(sync.backend).toBe("bm25");
    expect(sync.degraded_reason).toMatch(/synchronous caller/);
    const hook = await s.query({ text: "sqlite", hook: { budget_ms: 50 } });
    expect(hook.degraded_reason).toMatch(/hook caller never embeds/);
    expect(calls).toHaveLength(0);
  });

  it("query text is scrubbed before it is sent for embedding", async () => {
    await embedAll();
    calls.length = 0;
    const secret = "AKIAABCDEFGHIJKLMNOP";
    const res = await store().query({ text: `sqlite access with ${secret}` });
    expect(res.backend).toBe("hybrid");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.input.join("\n")).not.toContain(secret);
    expect(calls[0]!.input[0]).toContain("<SECRET-REDACTED:AWS access key>");
  });
});

describe("egress consent", () => {
  it("no network call happens without consent for that destination; changing the destination blocks calls until consent is given again", async () => {
    // A key or a configured endpoint is not consent.
    writeEmbeddingsSettings(fx.project, { consented_destinations: [] });
    const blocked = await embedAll();
    expect(blocked.status).toBe("blocked");
    const q0 = await store().query({ text: "sqlite" });
    expect(q0.backend).toBe("bm25");
    expect(q0.degraded_reason).toMatch(/no consent for knowledge egress/);
    expect(calls).toHaveLength(0);

    writeEmbeddingsSettings(fx.project, {});
    expect((await embedAll()).status).toBe("embedded");
    expect((await store().query({ text: "sqlite" })).backend).toBe("hybrid");
    const consented = calls.length;
    expect(consented).toBeGreaterThan(0);
    expect(calls.every((c) => c.url === FAKE_ENDPOINT)).toBe(true);

    // Same model, new destination: blocked, though the old one stays consented.
    const moved = "http://127.0.0.1:11500/api/embed";
    writeEmbeddingsSettings(fx.project, { endpoint: moved });
    fx.writePage(fx.project, "concepts/new.md", "# New\n\nA page that needs a vector.");
    expect((await embedAll()).status).toBe("blocked");
    const q1 = await store().query({ text: "sqlite" });
    expect(q1.degraded_reason).toMatch(/no consent/);
    expect(calls).toHaveLength(consented);

    writeEmbeddingsSettings(fx.project, { endpoint: moved, consented_destinations: [moved] });
    expect((await embedAll()).status).toBe("embedded");
    expect(calls.length).toBeGreaterThan(consented);
    expect(calls.slice(consented).every((c) => c.url === moved)).toBe(true);
  });

  it("the hosted provider needs both a key and consent: a key alone is not consent", async () => {
    const hosted = "https://embeddings.example.com/v1/embeddings";
    writeEmbeddingsSettings(fx.project, { provider: "hosted", endpoint: hosted, model: "text-embed", consented_destinations: [] });
    expect(store({ env: {} }).embedder().reason).toMatch(/no key in GUILD_EMBEDDINGS_API_KEY/);
    const withKey = store({ env: { GUILD_EMBEDDINGS_API_KEY: "k-123" } });
    expect((await embedAll(withKey)).status).toBe("blocked");
    expect(calls).toHaveLength(0);
    writeEmbeddingsSettings(fx.project, { provider: "hosted", endpoint: hosted, model: "text-embed", consented_destinations: [hosted] });
    const ok = store({ env: { GUILD_EMBEDDINGS_API_KEY: "k-123" } });
    expect((await embedAll(ok)).status).toBe("embedded");
    expect(calls[0]!.headers["authorization"]).toBe("Bearer k-123");
    const res = await ok.query({ text: "sqlite keyed" });
    expect(res.backend).toBe("hybrid");
    expect(res.sources[0]!.embed_model).toBe("hosted/text-embed");
  });

  it("items above the sensitivity ceiling are never sent", async () => {
    fx.writePage(fx.project, "concepts/secret-plan.md", "# Secret plan\n\nRestricted launch details.", { title: "Secret plan", sensitivity: "restricted" });
    const res = await embedAll();
    expect(res.skipped_sensitive).toBeGreaterThan(0);
    expect(calls.flatMap((c) => c.input).some((t) => t.includes("Restricted launch details"))).toBe(false);
  });
});

describe("embedding store", () => {
  it("changing the embedding model leaves the snapshot key unchanged and starts vector coverage at zero for the new model", async () => {
    await embedAll();
    const a = await store().query({ text: "sqlite" });
    expect(a.sources[0]!.vector_coverage).toBe(1);
    writeEmbeddingsSettings(fx.project, { model: "other-model" });
    const b = await store().query({ text: "sqlite" });
    expect(b.snapshot_key).toBe(a.snapshot_key);
    expect(b.sources[0]!.embed_model).toBe("local/other-model");
    expect(b.sources[0]!.vector_coverage).toBe(0);
    expect(b.degraded_reason).toMatch(/no vectors for local\/other-model/);
  });

  it("editing one page re-embeds only that page's changed chunks", async () => {
    fx.writePage(fx.project, "concepts/two-parts.md", "# Two parts\n\n## First\n\nThe first section stays.\n\n## Second\n\nThe second section changes.", { title: "Two parts" });
    const first = await embedAll();
    expect(first.embedded).toBeGreaterThan(3);
    calls.length = 0;
    fx.writePage(fx.project, "concepts/two-parts.md", "# Two parts\n\n## First\n\nThe first section stays.\n\n## Second\n\nThe second section was rewritten.", { title: "Two parts" });
    const second = await embedAll();
    expect(second.embedded).toBe(1);
    const sent = calls.flatMap((c) => c.input);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("was rewritten");
    expect(second.vector_coverage).toBe(1);
    expect((await embedAll()).status).toBe("up_to_date");
  });

  it("two embedding jobs running at once each write their own segment and lose no vectors", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = fakeEmbedFetch(calls, { delay: () => gate });
    const s1 = store({ egressFetch: slow });
    const j1 = runEmbeddingJob({ store: s1, embedder: s1.embedder().embedder!, mergeThreshold: 1000 });
    await new Promise((r) => setTimeout(r, 20));
    fx.writePage(fx.project, "concepts/late.md", "# Late\n\nA page added while the first job runs.");
    const s2 = store({ egressFetch: slow });
    const j2 = runEmbeddingJob({ store: s2, embedder: s2.embedder().embedder!, mergeThreshold: 1000 });
    await new Promise((r) => setTimeout(r, 20));
    release();
    const [r1, r2] = await Promise.all([j1, j2]);
    expect(r1.segment).not.toBe(r2.segment);
    const m = readManifest(s1.storage, "local/fake-embed");
    expect(m.segments.map((x) => x.file).sort()).toEqual([r1.segment!, r2.segment!].sort());
    const res = await store().query({ text: "late page" });
    expect(res.sources[0]!.vector_coverage).toBe(1);
  });

  it("a model with more than ten segments is searched correctly", async () => {
    await embedAll();
    for (let i = 0; i < 11; i++) {
      fx.writePage(fx.project, `concepts/extra-${i}.md`, `# Extra ${i}\n\nTopic word zebra${i} appears only here.`);
      expect((await embedAll()).status).toBe("embedded");
    }
    const s = store();
    expect(readManifest(s.storage, "local/fake-embed").segments).toHaveLength(12);
    const res = await s.query({ text: "relational", limit: 20 });
    // "relational" shares a vector dimension with "database" only through the vector scan.
    expect(res.hits.find((h) => h.id === "wiki:concepts/storage")?.retrieved_by).toContain("vector");
    for (const i of [0, 10]) {
      const r = await s.query({ text: `zebra${i}` });
      expect(r.hits[0]!.id).toBe(`wiki:concepts/extra-${i}`);
      expect(r.hits[0]!.retrieved_by).toEqual(expect.arrayContaining(["keyword", "vector"]));
    }
    expect(res.sources[0]!.vector_coverage).toBe(1);
  });

  it("vectors older than a day survive snapshot reclamation and compaction; a replaced segment is removed after a day; a reader that loaded the old manifest finishes its query", async () => {
    const s = store();
    const first = await embedAll(s);
    const dir = modelDir(s.storage, "local/fake-embed");
    const old = new Date(Date.now() - 2 * DAY);
    fs.utimesSync(path.join(dir, first.segment!), old, old);
    const oldKey = readCurrent(s.storage)!.snapshot_key;
    fx.writePage(fx.project, "concepts/retention.md", "# Retention\n\nOld copies are removed after two days.", { title: "Retention", type: "concept" });
    await s.query({ text: "retention" });
    expect(readCurrent(s.storage)!.snapshot_key).not.toBe(oldKey);
    expect(reclaimSnapshots(s.storage, { maxAgeMs: 0 })).toContain(`${oldKey}.db`);

    const merged = runMergeJob(s.storage, "local/fake-embed");
    expect(merged.merged).toEqual([first.segment!]);
    expect(merged.dropped_vectors).toBe(1); // the edited chunk's old vector
    const res = await s.query({ text: "sqlite keyed" });
    expect(res.hits.find((h) => h.id === "wiki:concepts/storage")?.retrieved_by).toContain("vector");
    // Every chunk of the current snapshot but the edited one still has a vector.
    expect(missingVectors(s)).toEqual(["wiki:concepts/retention"]);

    // The replaced segment is retired, kept for a day, then removed.
    expect(fs.existsSync(path.join(dir, first.segment!))).toBe(true);
    expect(reclaimSegments(s.storage, "local/fake-embed")).toEqual([]);
    expect(fs.existsSync(path.join(dir, first.segment!))).toBe(true);
    const later = Date.now() + DAY + 60_000;

    // A reader that read the old manifest loses its segment to compaction and
    // reclamation before reading it: it starts again and finishes its query.
    fx.writePage(fx.project, "concepts/more.md", "# More\n\nAnother relational page.");
    const second = await embedAll(s);
    let raced = false;
    const reader = store({
      embeddingFaults: {
        afterManifestRead: () => {
          if (raced) return;
          raced = true;
          runMergeJob(s.storage, "local/fake-embed");
          reclaimSegments(s.storage, "local/fake-embed", { now: later + DAY });
        },
      },
    });
    const r = await reader.query({ text: "relational" });
    expect(raced).toBe(true);
    expect(fs.existsSync(path.join(dir, first.segment!))).toBe(false);
    expect(fs.existsSync(path.join(dir, second.segment!))).toBe(false);
    expect(r.backend).toBe("hybrid");
    expect(r.hits.find((h) => h.id === "wiki:concepts/more")?.retrieved_by).toContain("vector");
    // The second job embedded the edited chunk and the new page; nothing was lost.
    expect(missingVectors(s)).toEqual([]);
  });

  it("two embedding jobs finishing together, and a job finishing during a compaction, leave every completed segment in the manifest and lose no vector", async () => {
    const sig = (n: string) => path.join(fx.base, n);
    // Two jobs, each held just before the manifest lock, then released together.
    const a = runWorker(["job", fx.project, sig("a.wait"), sig("go1")]);
    const b = runWorker(["job", fx.project, sig("b.wait"), sig("go1")]);
    await Promise.all([waitFor(sig("a.wait"), a), waitFor(sig("b.wait"), b)]);
    fs.writeFileSync(sig("go1"), "go");
    const [ra, rb] = await Promise.all([a, b]);
    expect(ra.code).toBe(0);
    expect(rb.code).toBe(0);
    const ja = JSON.parse(ra.out) as { segment: string };
    const jb = JSON.parse(rb.out) as { segment: string };
    const storage = createGuildStorage(fx.project);
    const listed = () => readManifest(storage, "local/fake-embed").segments.map((s) => s.file);
    expect(listed().sort()).toEqual([ja.segment, jb.segment].sort());

    // A merge that read those two segments is held before its lock while a job
    // embeds a new page and publishes its segment.
    fx.writePage(fx.project, "concepts/during.md", "# During\n\nWritten while a merge runs.");
    const m = runWorker(["merge", fx.project, sig("m.wait"), sig("go2")]);
    await waitFor(sig("m.wait"), m);
    const j = runWorker(["job", fx.project, sig("j.wait"), sig("go3")]);
    await waitFor(sig("j.wait"), j);
    fs.writeFileSync(sig("go3"), "go");
    const rj = await j;
    expect(rj.code).toBe(0);
    const jj = JSON.parse(rj.out) as { segment: string; embedded: number };
    expect(jj.embedded).toBe(1);
    fs.writeFileSync(sig("go2"), "go");
    const rm = await m;
    expect(rm.code).toBe(0);
    const merge = JSON.parse(rm.out) as { segment: string; merged: string[] };
    expect(merge.merged.sort()).toEqual([ja.segment, jb.segment].sort());
    expect(listed().sort()).toEqual([jj.segment, merge.segment].sort());
    for (const f of listed()) expect(decodeSegment(fs.readFileSync(path.join(modelDir(storage, "local/fake-embed"), f))).chunks.length).toBeGreaterThan(0);
    const res = await store().query({ text: "written while a merge runs" });
    expect(res.sources[0]!.vector_coverage).toBe(1);
    expect(missingVectors(store())).toEqual([]);
  }, 60_000);
});
