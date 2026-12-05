/**
 * Child process for the embedding store's multi-process tests.
 *
 *   bun embed-worker.ts job <root> <signal-file> <go-file>    embedding job; waits before the manifest lock
 *   bun embed-worker.ts merge <root> <signal-file> <go-file>  merge job; waits before the manifest lock
 *
 * The root's settings configure the fake local embedder with consent. Prints the
 * job's result as JSON.
 */

import * as fs from "node:fs";

import { createLocalStore } from "../store-local";
import { runEmbeddingJob, runMergeJob } from "../embedding-job";
import { fakeEmbedFetch } from "../../../../tests/fixtures/fake-embed";

const [mode, root, signal, go] = process.argv.slice(2);
const RELEASED = { layout: 3, released: true };

function waitForGo(): void {
  fs.writeFileSync(signal!, "waiting");
  const deadline = Date.now() + 30_000;
  while (!fs.existsSync(go!)) {
    if (Date.now() > deadline) throw new Error("go file never appeared");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
  }
}

async function main(): Promise<void> {
  const store = createLocalStore({ root: root!, activation: RELEASED, composite: null, egressFetch: fakeEmbedFetch() });
  if (mode === "job") {
    const { embedder } = store.embedder();
    const res = await runEmbeddingJob({ store, embedder: embedder!, faults: { beforeManifestLock: waitForGo }, mergeThreshold: 1000 });
    process.stdout.write(JSON.stringify(res) + "\n");
  } else {
    const id = store.embedder().embedder!.id;
    const res = runMergeJob(store.storage, id, { faults: { beforeCompactionLock: waitForGo } });
    process.stdout.write(JSON.stringify(res) + "\n");
  }
}

void main();
