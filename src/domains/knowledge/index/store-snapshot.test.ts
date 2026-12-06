/**
 * Knowledge core: snapshot build, publish and acquisition across processes.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../../tests/fixtures/layout-3-knowledge";
import { createLocalStore } from "./store-local";
import { acquireCurrent, readCurrent, readSources, reclaimSnapshots, snapshotFile, snapshotsDir } from "./store-snapshot";
import { querySnapshot } from "./store-local";

const WORKER = path.join(import.meta.dir, "__fixtures__", "store-worker.ts");
const BUN = (process.versions as Record<string, string | undefined>)["bun"] ? Bun.which("bun") ?? "bun" : "bun";

let fx: KnowledgeFixture;
beforeEach(() => {
  fx = buildKnowledgeFixture();
});
afterEach(() => fx.cleanup());

const store = () => createLocalStore({ root: fx.project, activation: RELEASED, composite: null });
const keyNow = (): string => {
  const s = store();
  return readSources({ root: fx.project, storage: s.storage, scope: "project" }).key;
};
const run = (args: string[]) => spawnSync(BUN, [WORKER, ...args], { env: fx.env, encoding: "utf8", timeout: 60_000 });

function runAsync(args: string[]): Promise<{ code: number | null; out: string; err: string }> {
  return new Promise((resolve) => {
    const p = spawn(BUN, [WORKER, ...args], { env: fx.env });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => resolve({ code, out, err }));
  });
}

async function waitFor(file: string, ms = 20_000): Promise<void> {
  const end = Date.now() + ms;
  while (!fs.existsSync(file)) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${file}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

function assertComplete(file: string): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    expect((db.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check).toBe("ok");
    expect((db.prepare("SELECT count(*) AS n FROM items").get() as { n: number }).n).toBeGreaterThan(0);
  } finally {
    db.close();
  }
}

describe("a builder killed at any step", () => {
  const STEPS = ["afterSourcesRead", "afterTempCreated", "beforeRename", "afterRename", "beforePointerLock", "insidePointerLock", "afterPointerTemp"];
  it("leaves readers the previous complete snapshot or the new one, and the next build recovers", () => {
    const s = store();
    let previous = s.querySync({ text: "sqlite" }).snapshot_key!;
    for (const [i, step] of STEPS.entries()) {
      fx.writePage(fx.project, "concepts/snapshot.md", `# Snapshot\n\nRevision ${i} of the snapshot page.`);
      const next = keyNow();
      const r = run(["exit-at", fx.project, step]);
      expect(r.status).toBe(0);
      const cur = readCurrent(s.storage)!.snapshot_key;
      expect([previous, next]).toContain(cur);
      const snap = acquireCurrent(s.storage)!;
      snap.close();
      assertComplete(snapshotFile(s.storage, cur));
      // A verified reader opens a complete snapshot of the files as they are now,
      // taking over a pointer lock left by the dead builder.
      const v = store().querySync({ text: "revision" });
      expect(v.snapshot_key).toBe(next);
      expect(v.hits.some((h) => h.text.includes(`Revision ${i}`))).toBe(true);
      assertComplete(snapshotFile(s.storage, next));
      previous = next;
    }
  }, 120_000);
});

describe("concurrent builders", () => {
  it("two processes building the same key at once both succeed and leave one usable snapshot", async () => {
    const [a, b] = await Promise.all([runAsync(["query", fx.project]), runAsync(["query", fx.project])]);
    expect(a.code).toBe(0);
    expect(b.code).toBe(0);
    expect(a.out.trim()).toBe(b.out.trim());
    const files = fs.readdirSync(snapshotsDir(store().storage));
    expect(files.filter((n) => n.endsWith(".db"))).toEqual([`${a.out.trim()}.db`]);
    expect(files.filter((n) => n.startsWith(".tmp-"))).toEqual([]);
    assertComplete(snapshotFile(store().storage, a.out.trim()));
  }, 60_000);

  it("with two builders finishing out of order, a verifying caller reads the snapshot matching the files and CURRENT is not moved back", async () => {
    const s = store();
    s.querySync({ text: "sqlite" });
    const signal = path.join(fx.base, "paused-a");
    // A reads the old files, builds, then stalls before taking the pointer lock.
    const a = runAsync(["pause-at", fx.project, "beforePointerLock", "1500", signal]);
    fx.writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nNot yet edited.");
    const old = keyNow();
    // (A started with the files above or the original; either way it is older than B.)
    await waitFor(signal);
    fx.writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nThe newest revision.");
    const newest = keyNow();
    const b = await runAsync(["query", fx.project]);
    expect(b.out.trim()).toBe(newest);
    const ra = await a;
    expect(ra.code).toBe(0);
    expect(ra.out.trim()).not.toBe(newest);
    expect(readCurrent(s.storage)!.snapshot_key).toBe(newest);
    const v = store().querySync({ text: "newest revision" });
    expect(v.snapshot_key).toBe(newest);
    void old;
  }, 60_000);

  it("a builder suspended after its last input check while a newer builder publishes does not move CURRENT back when it resumes", async () => {
    const s = store();
    s.querySync({ text: "sqlite" });
    fx.writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nRevision A.");
    const keyA = keyNow();
    const signal = path.join(fx.base, "paused-inside");
    // A passes its input check inside the pointer lock and stalls there.
    const a = runAsync(["pause-at", fx.project, "afterPointerTemp", "1500", signal]);
    await waitFor(signal);
    fx.writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nRevision B.");
    const keyB = keyNow();
    const b = runAsync(["query", fx.project]);
    const [ra, rb] = await Promise.all([a, b]);
    expect(ra.out.trim()).toBe(keyA);
    expect(rb.out.trim()).toBe(keyB);
    expect(readCurrent(s.storage)!.snapshot_key).toBe(keyB);
  }, 60_000);
});

describe("readers against reclamation", () => {
  it("a reader suspended between reading CURRENT and opening the snapshot, while a build switches CURRENT and reclamation removes the old one, answers from the new snapshot", () => {
    const s = store();
    const old = s.querySync({ text: "sqlite" }).snapshot_key!;
    let fired = false;
    const snap = acquireCurrent(s.storage, {
      faults: {
        afterReadCurrent: (key) => {
          if (fired) return;
          fired = true;
          expect(key).toBe(old);
          fx.writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nSwitched under the reader.");
          store().querySync({ text: "switched" });
          expect(reclaimSnapshots(s.storage, { maxAgeMs: 0 })).toContain(`${old}.db`);
        },
      },
    })!;
    try {
      expect(snap.key).not.toBe(old);
      const hits = querySnapshot(snap.db, { text: "switched" }, { composite: null, freshness: () => "pending", now: new Date() });
      expect(hits.some((h) => h.text.includes("Switched under the reader"))).toBe(true);
    } finally {
      snap.close();
    }
  });

  it("a reader that already opened the old snapshot finishes its query on it", () => {
    const s = store();
    const old = s.querySync({ text: "sqlite" }).snapshot_key!;
    const snap = acquireCurrent(s.storage)!;
    try {
      fx.writePage(fx.project, "concepts/snapshot.md", "# Snapshot\n\nA newer page.");
      store().querySync({ text: "newer" });
      // POSIX: the unlink succeeds and the open file stays readable.
      // Windows: the unlink fails on an open file and reclamation skips it.
      reclaimSnapshots(s.storage, { maxAgeMs: 0 });
      const hits = querySnapshot(snap.db, { text: "full-text index" }, { composite: null, freshness: () => "pending", now: new Date() });
      expect(snap.key).toBe(old);
      expect(hits.some((h) => h.id === "wiki:concepts/snapshot")).toBe(true);
    } finally {
      snap.close();
    }
  });
});

describe("Node and Bun", () => {
  it("a Node process and a Bun process read the same snapshot at the same time; no journal file appears beside it", async () => {
    const key = store().querySync({ text: "sqlite" }).snapshot_key!;
    const file = snapshotFile(store().storage, key);
    const script = `const {DatabaseSync}=require("node:sqlite");const db=new DatabaseSync(${JSON.stringify(file)},{readOnly:true});const r=db.prepare("SELECT count(*) AS n FROM chunks_fts WHERE chunks_fts MATCH 'sqlite'").get();const end=Date.now()+800;while(Date.now()<end){db.prepare("SELECT count(*) FROM items").get();}process.stdout.write(String(r.n));db.close();`;
    const node = spawnSync("node", ["--version"], { encoding: "utf8" });
    expect(node.status).toBe(0);
    const run1 = (cmd: string): Promise<{ code: number | null; out: string }> =>
      new Promise((resolve) => {
        const p = spawn(cmd, ["-e", script]);
        let out = "";
        p.stdout.on("data", (d) => (out += d));
        p.on("close", (code) => resolve({ code, out }));
      });
    const [n, b] = await Promise.all([run1("node"), run1(BUN)]);
    expect(n.code).toBe(0);
    expect(b.code).toBe(0);
    expect(Number(n.out)).toBeGreaterThan(0);
    expect(n.out).toBe(b.out);
    expect(fs.readdirSync(path.dirname(file)).filter((x) => /-(journal|wal|shm)$/.test(x))).toEqual([]);
  }, 30_000);
});
