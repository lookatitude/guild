/**
 * Child process for the knowledge store's multi-process tests.
 *
 *   bun store-worker.ts query <root>                    verified query; prints the key
 *   bun store-worker.ts exit-at <root> <step>           builds and exits at <step>
 *   bun store-worker.ts pause-at <root> <step> <ms> <signal-file>
 *                                                       builds; at <step> writes the signal file and sleeps
 *
 * The activation is the released one (layout 3 fixtures).
 */

import * as fs from "node:fs";

import { createLocalStore } from "../store-local";
import type { SnapshotFaults } from "../store-snapshot";

const [mode, root, step, ms, signal] = process.argv.slice(2);
const RELEASED = { layout: 3, released: true };

function sleep(n: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, n);
}

const faults: SnapshotFaults = {};
if (mode === "exit-at" || mode === "pause-at") {
  const act = (): void => {
    if (mode === "exit-at") process.exit(0);
    fs.writeFileSync(signal!, "paused");
    sleep(Number(ms));
  };
  (faults as Record<string, () => void>)[step!] = act;
}

const store = createLocalStore({ root: root!, activation: RELEASED, composite: null, faults });
const r = store.querySync({ text: "sqlite snapshot" });
process.stdout.write(`${r.snapshot_key}\n`);
