/**
 * Runs one publish job in its own process for the team-store kill tests.
 *
 *   bun remote-publish-worker.ts '<json>'   json: { root, policy, user, credential, kill?: "before_switch" | "after_switch" }
 *
 * With `kill` set the process SIGKILLs itself at that point of the job, the
 * way a CI runner dies, leaving whatever the job wrote in place.
 */

import { createLocalEndpointEmbedder } from "../../src/domains/knowledge/embed/embedder";
import { createRemoteStore } from "../../src/domains/knowledge/remote/remote-factory";
import { publishRepo } from "../../src/domains/knowledge/remote/remote-publisher";
import { createKnowledgeEgressGate } from "../../src/domains/security";
import { FAKE_ENDPOINT, fakeEmbedFetch } from "./fake-embed";

const cfg = JSON.parse(process.argv[2] ?? "{}") as { root: string; policy: Parameters<typeof createRemoteStore>[0]["policy"]; user: string; credential: string; kill?: string };
const store = createRemoteStore({ policy: cfg.policy, user: cfg.user, credential: cfg.credential })!;
const embedder = createLocalEndpointEmbedder({ model: "fake-embed", endpoint: FAKE_ENDPOINT, gate: createKnowledgeEgressGate({ consented: [FAKE_ENDPOINT], fetch: fakeEmbedFetch() }) });
const die = (): never => {
  process.kill(process.pid, "SIGKILL");
  throw new Error("unreachable");
};
const res = await publishRepo({
  root: cfg.root,
  policy: cfg.policy,
  store,
  embedder,
  faults: { ...(cfg.kill === "before_switch" ? { beforeSwitch: die } : {}), ...(cfg.kill === "after_switch" ? { afterSwitch: die } : {}) },
});
process.stdout.write(JSON.stringify(res) + "\n");
