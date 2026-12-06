/**
 * Knowledge core: the after-edit refresh on a layout 3 root, the working-set
 * card, and the edge document under concurrent writers.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../../tests/fixtures/layout-3-knowledge";
import { createGuildStorage } from "../../state";
import { knowledgeLinksFile, mutateEdgeDocument, readEdgeDocument } from "../sources/graph/edge-document";
import { refreshTouched } from "./refresh-touched";
import { createLocalStore } from "../index/store-local";
import { readCurrent, readOutOfDate, snapshotsDir } from "../index/store-snapshot";
import { loadWorkingSet, workingSetCardPath } from "../context/working-set";

const WORKER = path.join(import.meta.dir, "..", "..", "..", "..", "tests", "fixtures", "knowledge-edges-worker.ts");
const BUN = (process.versions as Record<string, string | undefined>)["bun"] ? Bun.which("bun") ?? "bun" : "bun";

let fx: KnowledgeFixture;
beforeEach(() => {
  fx = buildKnowledgeFixture();
});
afterEach(() => fx.cleanup());

const storage = () => createGuildStorage(fx.project, { activeRoot: fx.project, profile: "standalone" });

function worker(args: string[]): Promise<{ code: number | null; err: string }> {
  return new Promise((resolve) => {
    const p = spawn(BUN, [WORKER, ...args], { env: fx.env });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => resolve({ code, err }));
  });
}

describe("after-edit refresh on a layout 3 root", () => {
  it("writes no index, marks the snapshot out of date, and the next non-hook query returns the edited text", () => {
    const s = createLocalStore({ root: fx.project, activation: RELEASED, composite: null });
    const before = s.querySync({ text: "snapshot" });
    const snapshotsBefore = fs.readdirSync(snapshotsDir(s.storage)).sort();
    // The page changes through the journaled operation; the after-edit hook then runs.
    const page = fx.writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nNow with a pelican section.");
    const r = refreshTouched([page], { storage: storage(), activation: RELEASED });
    expect(r.snapshot_marked).toBe(true);
    expect(r.reindexed).toEqual([]);
    expect(fs.existsSync(storage().cache("wiki-index"))).toBe(false);
    expect(fs.readdirSync(snapshotsDir(s.storage)).sort()).toEqual(snapshotsBefore);
    expect(readCurrent(s.storage)!.snapshot_key).toBe(before.snapshot_key!);
    expect(readOutOfDate(s.storage)!.paths).toEqual(["concepts/snapshot.md"]);
    expect(s.statusSync().out_of_date).toBe(true);
    const after = s.querySync({ text: "pelican" });
    expect(after.hits.find((h) => h.id === "wiki:concepts/snapshot")!.text).toContain("pelican section");
    expect(s.statusSync().out_of_date).toBe(false);
  });

  it("keeps its working-set and link updates", () => {
    const file = knowledgeLinksFile(storage());
    mutateEdgeDocument(file, (d) => ({ ...d, links: [{ from: "wiki:concepts/snapshot.md", to: "file:src/a.ts", type: "cites", id: "l1" }, { from: "wiki:a.md", to: "file:src/b.ts", type: "cites", id: "l2" }] }));
    const r = refreshTouched([path.join(fx.project, "src", "a.ts")], { storage: storage(), activation: RELEASED, phase: "build", run_id: "run-1", task_id: "t1" });
    expect(r.relinked).toEqual(["l1"]);
    expect(readEdgeDocument(file).links.map((l) => l.id)).toEqual(["l2"]);
    expect(fs.existsSync(r.card_path)).toBe(true);
    expect(r.card.run_id).toBe("run-1");
  });
});

describe("working-set card", () => {
  it("two sessions in the same phase with different pinned decisions each get their own card", () => {
    const st = storage();
    const a = loadWorkingSet({ storage: st, phase: "build", run_id: "run-a", task_id: "t1", pinned_decision_ids: ["decision:one"] });
    const b = loadWorkingSet({ storage: st, phase: "build", run_id: "run-b", task_id: "t1", pinned_decision_ids: ["decision:two"] });
    expect(a.path).not.toBe(b.path);
    expect(loadWorkingSet({ storage: st, phase: "build", run_id: "run-a", task_id: "t1", pinned_decision_ids: ["decision:one"] }).card.pinned_decision_ids).toEqual(["decision:one"]);
    expect(loadWorkingSet({ storage: st, phase: "build", run_id: "run-b", task_id: "t1", pinned_decision_ids: ["decision:two"] }).card.pinned_decision_ids).toEqual(["decision:two"]);
    // Changing the pins inside one run misses the fingerprint and rebuilds.
    const changed = loadWorkingSet({ storage: st, phase: "build", run_id: "run-a", task_id: "t1", pinned_decision_ids: ["decision:three"] });
    expect(changed.fresh).toBe(false);
    expect(changed.card.pinned_decision_ids).toEqual(["decision:three"]);
  });

  it("a reader of the working-set file during repeated after-edit refreshes never sees a partial file", async () => {
    const card = workingSetCardPath(storage(), "build", { run_id: "run-1", task_id: "t1" });
    const done = worker(["cards", fx.project, "150"]);
    let finished = false;
    void done.then(() => (finished = true));
    let reads = 0;
    while (!finished) {
      try {
        const text = fs.readFileSync(card, "utf8");
        expect(() => JSON.parse(text)).not.toThrow();
        reads++;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      }
      await new Promise((r) => setTimeout(r, 1));
    }
    expect((await done).code).toBe(0);
    expect(reads).toBeGreaterThan(0);
    expect(fs.readdirSync(path.dirname(card)).filter((n) => n.endsWith(".tmp"))).toEqual([]);
  }, 60_000);
});

describe("edge document under concurrent writers", () => {
  function seed(): string {
    const file = knowledgeLinksFile(storage());
    const links = [
      ...Array.from({ length: 10 }, (_, i) => ({ from: "wiki:keep.md", to: `file:keep/k${i}.ts`, type: "cites", id: `keep-${i}` })),
      ...Array.from({ length: 10 }, (_, i) => ({ from: "wiki:pa.md", to: `file:src/pa${i}.ts`, type: "cites", id: `pa-${i}` })),
      ...Array.from({ length: 10 }, (_, i) => ({ from: "wiki:pb.md", to: `file:src/pb${i}.ts`, type: "cites", id: `pb-${i}` })),
    ];
    mutateEdgeDocument(file, (d) => ({ ...d, links }));
    return file;
  }

  it("two concurrent link refreshes lose no edge", async () => {
    const file = seed();
    const [a, b] = await Promise.all([
      worker(["refresh", fx.project, ...Array.from({ length: 10 }, (_, i) => `src/pa${i}.ts`)]),
      worker(["refresh", fx.project, ...Array.from({ length: 10 }, (_, i) => `src/pb${i}.ts`)]),
    ]);
    expect([a.code, b.code]).toEqual([0, 0]);
    const ids = readEdgeDocument(file).links.map((l) => l.id).sort();
    expect(ids).toEqual(Array.from({ length: 10 }, (_, i) => `keep-${i}`).sort());
  }, 60_000);

  it("a link refresh against a learn batch append and a full rebuild loses no edge and restores no pruned edge", async () => {
    const file = seed();
    const results = await Promise.all([
      worker(["refresh", fx.project, ...Array.from({ length: 10 }, (_, i) => `src/pa${i}.ts`)]),
      worker(["append", file, "batch", "20"]),
      worker(["rebuild", file, "10"]),
    ]);
    expect(results.map((r) => r.code)).toEqual([0, 0, 0]);
    const links = readEdgeDocument(file).links;
    const tos = new Set(links.map((l) => l.to));
    for (let i = 0; i < 10; i++) expect(tos.has(`file:keep/k${i}.ts`)).toBe(true);
    for (let i = 0; i < 20; i++) expect(tos.has(`file:new/batch-${i}.ts`)).toBe(true);
    for (let i = 0; i < 10; i++) expect(tos.has(`file:src/pa${i}.ts`)).toBe(false);
    for (let k = 0; k < 3; k++) expect(tos.has(`wiki:built-${k}.md`)).toBe(true);
    expect(links.filter((l) => l.run_id === "knowledge-links-builder")).toHaveLength(3);
  }, 60_000);
});
