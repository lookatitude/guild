/**
 * Child process for the edge-document and working-set concurrency tests.
 *
 *   bun knowledge-edges-worker.ts refresh <root> <path>...   one after-edit refresh per path
 *   bun knowledge-edges-worker.ts append <file> <prefix> <n> n batch appends
 *   bun knowledge-edges-worker.ts rebuild <file> <n>          n full rebuilds (builder merge)
 *   bun knowledge-edges-worker.ts cards <root> <n>            n after-edit refreshes of one card
 */

import { refreshTouched } from "../../src/domains/knowledge";
import { createGuildStorage } from "../../src/domains/state";
import { appendKnowledgeLinksBatch, mutateKnowledgeLinksDoc } from "../../scripts/learn/lib/knowledge-links-io";

const RELEASED = { layout: 3, released: true };
const [mode, a, ...rest] = process.argv.slice(2);

if (mode === "refresh") {
  const storage = createGuildStorage(a!, { activeRoot: a!, profile: "standalone" });
  for (const p of rest) refreshTouched([p], { storage, activation: RELEASED });
} else if (mode === "append") {
  const [prefix, n] = rest;
  for (let i = 0; i < Number(n); i++) appendKnowledgeLinksBatch(a!, [{ from: `wiki:${prefix}.md`, to: `file:new/${prefix}-${i}.ts`, type: "cites", run_id: prefix! }]);
} else if (mode === "rebuild") {
  const n = Number(rest[0]);
  for (let i = 0; i < n; i++) {
    mutateKnowledgeLinksDoc(a!, (doc) => {
      const kept = doc.links.filter((l) => l.run_id !== "knowledge-links-builder");
      const built = [0, 1, 2].map((k) => ({ from: `decision:b${k}`, to: `wiki:built-${k}.md`, type: "decided_by", run_id: "knowledge-links-builder" }));
      return { schema_version: doc.schema_version, links: [...kept, ...built] };
    });
  }
} else if (mode === "cards") {
  const storage = createGuildStorage(a!, { activeRoot: a!, profile: "standalone" });
  const n = Number(rest[0]);
  for (let i = 0; i < n; i++) refreshTouched(["src/a.ts"], { storage, activation: RELEASED, phase: "build", run_id: "run-1", task_id: "t1", pinned_decision_ids: Array.from({ length: (i % 5) + 1 }, (_, k) => `decision:d${k}`) });
}
