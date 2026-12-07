/**
 * Remote stores: the team-store tests, run against real Postgres with pgvector
 * and Qdrant instances in containers (tests/fixtures/team-stores.ts). Every
 * behaviour runs on both providers unless the line names one. The publisher
 * publishes real git checkouts; only the embedding server is a stand-in
 * (tests/fixtures/fake-embed.ts), behind the real egress gate.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../../tests/fixtures/layout-3-knowledge";
import { FAKE_ENDPOINT, fakeEmbedFetch, writeEmbeddingsSettings, type FakeCall } from "../../../../tests/fixtures/fake-embed";
import {
  adminSql,
  closedPort,
  countingProxy,
  policyFor,
  prepareTeamStore,
  requireTeamStores,
  storeAs,
  teamStoreTarget,
  type TeamStoreProvider,
  type TeamStoreTarget,
} from "../../../../tests/fixtures/team-stores";
import { RemoteStoreConfigError, type RemoteStorePolicy } from "../../config";
import { createKnowledgeEgressGate, EgressConsentError } from "../../security";
import { createLocalEndpointEmbedder } from "../embed/embedder";
import { createRemoteStore } from "./remote-factory";
import { publishRepo, RemotePublishRefusedError } from "./remote-publisher";
import { createKnowledgeStore, type CompositeStoreOptions } from "../index/store-composite";
import { admitKnowledgeForCritical, type KnowledgeResult, type RemoteSourceRecord } from "../model/store-model";

const WORKER = path.join(import.meta.dir, "..", "..", "..", "..", "tests", "fixtures", "remote-publish-worker.ts");
const BUN = Bun.which("bun") ?? "bun";
const T = 60_000;

function git(root: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=guild-test", "-c", "user.email=test@guild.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8" }).trim();
}

function commit(root: string, msg: string): string {
  git(root, "add", "-A");
  git(root, "commit", "-q", "--allow-empty", "-m", msg);
  return git(root, "rev-parse", "HEAD");
}

function initRepo(root: string, name: string): string {
  fs.rmSync(path.join(root, ".git"), { recursive: true, force: true });
  git(root, "init", "-q");
  git(root, "checkout", "-q", "-B", "main");
  git(root, "remote", "add", "origin", `https://git.example.test/team/${name}.git`);
  return commit(root, "initial");
}

const remoteOf = (res: KnowledgeResult): RemoteSourceRecord[] => res.sources.filter((s): s is RemoteSourceRecord => s.kind === "remote");

for (const provider of ["pgvector", "qdrant"] as TeamStoreProvider[]) {
  const target = teamStoreTarget(provider);
  if (!target && requireTeamStores()) {
    describe(`team store: ${provider}`, () => {
      it("has a test instance", () => {
        throw new Error(`GUILD_REQUIRE_TEAM_STORES=1 but no ${provider} test instance is configured (see tests/fixtures/team-stores.ts)`);
      });
    });
    continue;
  }

  describe.skipIf(!target)(`team store: ${provider}`, () => {
    const t = target as TeamStoreTarget;
    let fx: KnowledgeFixture;
    let calls: FakeCall[];
    let base: RemoteStorePolicy;
    let libCommit: string;

    beforeAll(async () => {
      await prepareTeamStore(t);
    });

    beforeEach(() => {
      fx = buildKnowledgeFixture();
      calls = [];
      base = policyFor(t);
      writeEmbeddingsSettings(fx.project, {});
      writeEmbeddingsSettings(fx.sibling, {});
      fx.writePage(fx.sibling, "concepts/cache-layout.md", "# Cache layout\n\nThe lib cache keeps one sqlite file per tenant.", { title: "Cache layout", type: "concept" });
      fx.writePage(fx.sibling, "concepts/eviction.md", "# Eviction\n\nThe lib cache evicts sqlite pages older than a week.", { title: "Eviction", type: "concept" });
      initRepo(fx.project, "app");
      libCommit = initRepo(fx.sibling, "lib");
    });
    afterEach(() => fx.cleanup());

    const embedder = () => createLocalEndpointEmbedder({ model: "fake-embed", endpoint: FAKE_ENDPOINT, gate: createKnowledgeEgressGate({ consented: [FAKE_ENDPOINT], fetch: fakeEmbedFetch(calls) }) });
    const pubPolicy = (repo: string, over: Partial<RemoteStorePolicy> = {}): RemoteStorePolicy => ({ ...base, repo_id: repo, user: t.publisher.user, ...over });
    const publish = (root: string, repo: string, over: Partial<RemoteStorePolicy> = {}, extra: Partial<Parameters<typeof publishRepo>[0]> = {}) => {
      const policy = pubPolicy(repo, over);
      return publishRepo({ root, policy, store: storeAs(t, policy, "publisher"), embedder: embedder(), ...extra });
    };
    const readerPolicy = (over: Partial<RemoteStorePolicy> = {}): RemoteStorePolicy => ({ ...base, repo_id: "app", ...over });
    const query = (text: string, over: Partial<CompositeStoreOptions> = {}, policyOver: Partial<RemoteStorePolicy> = {}) => {
      const policy = readerPolicy(policyOver);
      return createKnowledgeStore({ root: fx.project, activation: RELEASED, composite: null, egressFetch: fakeEmbedFetch(calls), remotePolicy: policy, remote: storeAs(t, policy, "reader"), ...over }).query({ text, limit: 30 });
    };
    const libHit = (res: KnowledgeResult, page: string) => res.hits.find((h) => h.id === `${base.namespace}/lib/wiki:${page}`);
    const headOf = async (repo: string) => (await storeAs(t, base, "reader").heads()).find((h) => h.repo_id === repo) ?? null;

    it(
      "a file deleted on the default branch is absent from results after the next publish",
      async () => {
        await publish(fx.sibling, "lib");
        expect(libHit(await query("lib cache eviction sqlite pages week"), "concepts/eviction")).toBeDefined();
        fs.rmSync(path.join(fx.sibling, ".guild", "wiki", "concepts", "eviction.md"));
        const c2 = commit(fx.sibling, "delete eviction");
        const r = await publish(fx.sibling, "lib");
        expect(r.commit).toBe(c2);
        const res = await query("lib cache eviction sqlite pages week");
        expect(libHit(res, "concepts/eviction")).toBeUndefined();
        expect(libHit(res, "concepts/cache-layout")).toBeDefined();
        expect(await storeAs(t, base, "reader").generationItems("lib", r.generation)).not.toContain("wiki:concepts/eviction");
      },
      T,
    );

    it(
      "a query during a publish returns one generation, and a query that started before the switch still finds its rows",
      async () => {
        const g1 = await publish(fx.sibling, "lib");
        fx.writePage(fx.sibling, "concepts/eviction.md", "# Eviction\n\nThe lib cache now evicts sqlite pages after a day.", { title: "Eviction", type: "concept" });
        fx.writePage(fx.sibling, "concepts/sharding.md", "# Sharding\n\nThe lib cache shards sqlite files by tenant hash.", { title: "Sharding", type: "concept" });
        commit(fx.sibling, "edit eviction, add sharding");
        // A query while the next generation is written but not yet switched to.
        let during: KnowledgeResult | null = null;
        const g2 = await publish(fx.sibling, "lib", {}, { faults: { beforeSwitch: async () => void (during = await query("lib cache sqlite tenant sharding eviction")) } });
        const duringLib = during!.hits.filter((h) => h.remote?.repo_id === "lib");
        expect(duringLib.length).toBeGreaterThan(0);
        expect(new Set(duringLib.map((h) => h.remote!.generation))).toEqual(new Set([g1.generation]));
        expect(libHit(during!, "concepts/sharding")).toBeUndefined();

        // A query that pinned the heads before the next switch.
        fx.writePage(fx.sibling, "concepts/sharding.md", "# Sharding\n\nThe lib cache shards sqlite files by region.", { title: "Sharding", type: "concept" });
        commit(fx.sibling, "edit sharding");
        let g3 = 0;
        const res = await query("lib cache sqlite tenant sharding eviction", {
          remoteFaults: {
            afterPin: async () => {
              g3 = (await publish(fx.sibling, "lib")).generation;
              // Postgres: even the replaced rows' removal does not reach a reader that began before it.
              if (provider === "pgvector") await adminSql(t, "DELETE FROM guild_knowledge.chunks WHERE namespace = $1 AND repo_id = 'lib' AND generation = $2", [base.namespace, g2.generation]);
            },
          },
        });
        expect(g3).toBe(g2.generation + 1);
        const lib = res.hits.filter((h) => h.remote?.repo_id === "lib");
        expect(new Set(lib.map((h) => h.remote!.generation))).toEqual(new Set([g2.generation]));
        expect(libHit(res, "concepts/sharding")?.text).toContain("tenant hash");
        expect(remoteOf(res).find((s) => s.repo_id === "lib")?.remote_generation).toBe(g2.generation);
      },
      T,
    );

    it(
      "an item unchanged between two commits is present in both generations",
      async () => {
        const g1 = await publish(fx.sibling, "lib");
        fx.writePage(fx.sibling, "concepts/eviction.md", "# Eviction\n\nThe lib cache evicts sqlite pages older than a month.", { title: "Eviction", type: "concept" });
        commit(fx.sibling, "edit eviction");
        const embedCallsBefore = calls.flatMap((c) => c.input).length;
        const g2 = await publish(fx.sibling, "lib");
        const reader = storeAs(t, base, "reader");
        expect(await reader.generations("lib")).toEqual([g1.generation, g2.generation]);
        for (const g of [g1.generation, g2.generation]) expect(await reader.generationItems("lib", g)).toContain("wiki:concepts/cache-layout");
        // Unchanged chunks were copied with their vectors; only the edited page was embedded.
        expect(g2.copied).toBe(g2.chunks - 1);
        expect(calls.flatMap((c) => c.input).slice(embedCallsBefore)).toEqual([expect.stringContaining("older than a month")]);
      },
      T,
    );

    it(
      "a publish job for a commit that is not a descendant of the published one is rejected, including when it arrives after a newer publish",
      async () => {
        const c1 = libCommit;
        fx.writePage(fx.sibling, "concepts/sharding.md", "# Sharding\n\nShards by tenant.", { title: "Sharding", type: "concept" });
        const c2 = commit(fx.sibling, "add sharding");
        await publish(fx.sibling, "lib");
        // A delayed job for the older commit: main checked out at c1 after c2 was published.
        git(fx.sibling, "checkout", "-q", "-B", "main", c1);
        await expect(publish(fx.sibling, "lib")).rejects.toThrow(/not a descendant/);
        // A commit on a line that never contained the published one.
        fx.writePage(fx.sibling, "concepts/fork.md", "# Fork\n\nA divergent page.", { title: "Fork", type: "concept" });
        const c3 = commit(fx.sibling, "diverge");
        await expect(publish(fx.sibling, "lib")).rejects.toBeInstanceOf(RemotePublishRefusedError);
        const head = await headOf("lib");
        expect(head?.commit).toBe(c2);
        expect(head?.commit).not.toBe(c3);
        // A descendant of the published commit is accepted.
        git(fx.sibling, "checkout", "-q", "-B", "main", c2);
        fx.writePage(fx.sibling, "concepts/later.md", "# Later\n\nAfter c2.", { title: "Later", type: "concept" });
        const c4 = commit(fx.sibling, "after c2");
        expect((await publish(fx.sibling, "lib")).commit).toBe(c4);
      },
      T,
    );

    function runWorker(policy: RemoteStorePolicy, kill?: string): Promise<{ code: number | null; signal: string | null; out: string; err: string }> {
      return new Promise((resolve) => {
        const arg = JSON.stringify({ root: fx.sibling, policy, user: t.publisher.user, credential: t.publisher.credential, ...(kill ? { kill } : {}) });
        const child = spawn(BUN, [WORKER, arg], { env: fx.env, stdio: ["ignore", "pipe", "pipe"] });
        let out = "";
        let err = "";
        child.stdout.on("data", (d) => (out += String(d)));
        child.stderr.on("data", (d) => (err += String(d)));
        child.on("close", (code, signal) => resolve({ code, signal, out, err }));
      });
    }

    it(
      "a publisher killed before the switch leaves the head unchanged; killed after it, the next publish removes the superseded generation",
      async () => {
        // Retention 2 s against a 200 ms deadline (the minimum ratio is 10).
        const policy = pubPolicy("lib", { query_deadline_ms: 200, retention_seconds: 2 });
        const ok = await runWorker(policy);
        expect(ok.code).toBe(0);
        const g1 = (JSON.parse(ok.out) as { generation: number }).generation;
        fx.writePage(fx.sibling, "concepts/sharding.md", "# Sharding\n\nShards by tenant.", { title: "Sharding", type: "concept" });
        const c2 = commit(fx.sibling, "add sharding");

        const before = await runWorker(policy, "before_switch");
        expect(before.signal).toBe("SIGKILL");
        expect((await headOf("lib"))?.generation).toBe(g1);
        expect((await headOf("lib"))?.commit).toBe(libCommit);
        const orphan = Math.max(...(await storeAs(t, base, "reader").generations("lib")));
        expect(orphan).toBe(g1 + 1);

        const next = await runWorker(policy);
        const n = JSON.parse(next.out) as { generation: number; commit: string; removed_generations: number[] };
        expect(n.commit).toBe(c2);
        expect(n.removed_generations).toContain(orphan);

        fx.writePage(fx.sibling, "concepts/later.md", "# Later\n\nAfter c2.", { title: "Later", type: "concept" });
        const c3 = commit(fx.sibling, "later");
        const after = await runWorker(policy, "after_switch");
        expect(after.signal).toBe("SIGKILL");
        const head = await headOf("lib");
        expect(head?.commit).toBe(c3);
        expect(await storeAs(t, base, "reader").generations("lib")).toContain(n.generation);

        await Bun.sleep(2_500);
        fx.writePage(fx.sibling, "concepts/last.md", "# Last\n\nAfter c3.", { title: "Last", type: "concept" });
        commit(fx.sibling, "last");
        const last = JSON.parse((await runWorker(policy)).out) as { removed_generations: number[]; generation: number };
        expect(last.removed_generations).toContain(n.generation);
        expect(await storeAs(t, base, "reader").generations("lib")).toEqual([head!.generation, last.generation]);
      },
      T,
    );

    it(
      "a local uncommitted edit to a page is returned in place of the remote copy of that page",
      async () => {
        const r = await publish(fx.project, "app");
        expect(await storeAs(t, base, "reader").generationItems("app", r.generation)).toContain("wiki:decisions/use-sqlite");
        fx.writePage(fx.project, "decisions/use-sqlite.md", "# Use SQLite\n\nUncommitted: the snapshot moves to a columnar sqlite layout.", { title: "Use SQLite", type: "decision" });
        const res = await query("snapshot sqlite columnar layout");
        const page = res.hits.filter((h) => h.source_path === ".guild/wiki/decisions/use-sqlite.md" || h.id.endsWith("wiki:decisions/use-sqlite"));
        expect(page).toHaveLength(1);
        expect(page[0]!.channel).toBe("wiki");
        expect(page[0]!.text).toContain("columnar");
        expect(res.hits.some((h) => h.remote?.repo_id === "app")).toBe(false);
        expect(remoteOf(res).every((s) => s.available)).toBe(true);
      },
      T,
    );

    it(
      "a page marked confidential is not uploaded with default config",
      async () => {
        fx.writePage(fx.sibling, "decisions/pricing.md", "# Pricing\n\nThe lib cache tier costs nine dollars per tenant.", { title: "Pricing", type: "decision", sensitivity: "confidential" });
        commit(fx.sibling, "pricing");
        const r = await publish(fx.sibling, "lib", { max_sensitivity: base.max_sensitivity });
        expect(base.max_sensitivity).toBe("internal");
        expect(r.withheld).toEqual(["wiki:decisions/pricing"]);
        expect(await storeAs(t, base, "reader").generationItems("lib", r.generation)).not.toContain("wiki:decisions/pricing");
        expect(calls.flatMap((c) => c.input).some((x) => x.includes("nine dollars"))).toBe(false);
        expect(libHit(await query("lib cache tier dollars tenant pricing"), "decisions/pricing")).toBeUndefined();
      },
      T,
    );

    it(
      "with the store unreachable the query succeeds from local data and the sources record says so",
      async () => {
        const port = await closedPort();
        const url = provider === "pgvector" ? `postgres://127.0.0.1:${port}/guild` : `http://127.0.0.1:${port}`;
        const policy = readerPolicy({ url, consented_destinations: [url] });
        const res = await query("snapshot sqlite", { remotePolicy: policy, remote: storeAs(t, policy, "reader") });
        expect(res.hits.map((h) => h.id)).toContain("wiki:decisions/use-sqlite");
        const rec = remoteOf(res);
        expect(rec).toHaveLength(1);
        expect(rec[0]!.available).toBe(false);
        expect(rec[0]!.reason).toMatch(/unreachable/);
      },
      T,
    );

    it(
      "changing the store URL blocks upload, embedding and query egress until consent is given again",
      async () => {
        await publish(fx.sibling, "lib");
        const proxy = await countingProxy(t.url);
        try {
          const moved = (p: RemoteStorePolicy): RemoteStorePolicy => ({ ...p, url: proxy.url });
          const embedsBefore = calls.length;
          // Upload (and the document embedding it needs): refused before any call.
          await expect(publish(fx.sibling, "lib", { url: proxy.url })).rejects.toBeInstanceOf(EgressConsentError);
          // Query: no remote search, and no query embedding for it.
          const q = moved(readerPolicy());
          const res = await query("lib cache sqlite", { remotePolicy: q, remote: storeAs(t, q, "reader") });
          expect(remoteOf(res)[0]).toMatchObject({ available: false });
          expect(remoteOf(res)[0]!.reason).toMatch(/no consent/);
          expect(res.hits.some((h) => h.channel === "remote")).toBe(false);
          expect(calls.length).toBe(embedsBefore);
          expect(proxy.connections()).toBe(0);
          // Consent to the new destination: both flows run through it.
          fx.writePage(fx.sibling, "concepts/sharding.md", "# Sharding\n\nThe lib cache shards sqlite files by tenant hash.", { title: "Sharding", type: "concept" });
          commit(fx.sibling, "sharding");
          await publish(fx.sibling, "lib", { url: proxy.url, consented_destinations: [proxy.url] });
          const q2 = { ...q, consented_destinations: [proxy.url] };
          const res2 = await query("lib cache sqlite tenant sharding", { remotePolicy: q2, remote: storeAs(t, q2, "reader") });
          expect(libHit(res2, "concepts/sharding")).toBeDefined();
          expect(proxy.connections()).toBeGreaterThan(0);
          expect(calls.length).toBeGreaterThan(embedsBefore);
        } finally {
          await proxy.close();
        }
      },
      T,
    );

    it(
      "a sibling repo's published items are returned labelled with their commit",
      async () => {
        const r = await publish(fx.sibling, "lib");
        const res = await query("lib cache sqlite tenant");
        const hit = libHit(res, "concepts/cache-layout");
        expect(hit).toBeDefined();
        expect(hit!.channel).toBe("remote");
        expect(hit!.remote).toMatchObject({ repo_id: "lib", commit: libCommit, generation: r.generation });
        expect(hit!.root_label).toBe(`lib@${libCommit.slice(0, 12)}`);
        expect(hit!.freshness).toBe("unknown");
        expect(hit!.trust_tier).toBe("untrusted");
        expect(hit!.text).toContain('trust_tier="untrusted"');
        expect(remoteOf(res).find((s) => s.repo_id === "lib")).toMatchObject({ available: true, published_commit: libCommit, remote_generation: r.generation });
        expect(admitKnowledgeForCritical({ ...res, hits: [hit!] })).toBe(false);
      },
      T,
    );

    it(
      "a reader role cannot write; a publisher role can",
      async () => {
        const policy = pubPolicy("lib");
        await expect(publishRepo({ root: fx.sibling, policy, store: storeAs(t, policy, "reader"), embedder: embedder() })).rejects.toThrow(/permission denied|403|Forbidden|manage access/i);
        expect(await headOf("lib")).toBeNull();
        expect((await publish(fx.sibling, "lib")).generation).toBeGreaterThan(0);
      },
      T,
    );

    it(
      `a ${provider} query that passes its deadline is abandoned and the caller gets local results with the remote store reported unavailable`,
      async () => {
        await publish(fx.sibling, "lib");
        const started = Date.now();
        const res = await query("lib cache sqlite", { remoteFaults: { afterPin: () => Bun.sleep(3_000) } }, { query_deadline_ms: 300, retention_seconds: 3 });
        expect(Date.now() - started).toBeLessThan(2_500);
        expect(res.hits.map((h) => h.id)).toContain("wiki:decisions/use-sqlite");
        expect(res.hits.some((h) => h.channel === "remote")).toBe(false);
        expect(remoteOf(res)[0]).toMatchObject({ available: false });
        expect(remoteOf(res)[0]!.reason).toMatch(/deadline/);
      },
      T,
    );

    it(
      "a configuration whose retention is under ten times the query deadline is refused",
      async () => {
        const bad = readerPolicy({ query_deadline_ms: 30_000, retention_seconds: 299 });
        expect(() => createRemoteStore({ policy: bad })).toThrow(RemoteStoreConfigError);
        await expect(publishRepo({ root: fx.sibling, policy: { ...bad, repo_id: "lib" }, embedder: embedder() })).rejects.toBeInstanceOf(RemoteStoreConfigError);
        const res = await createKnowledgeStore({ root: fx.project, activation: RELEASED, composite: null, egressFetch: fakeEmbedFetch(calls), remotePolicy: bad }).query({ text: "snapshot sqlite" });
        expect(res.hits.map((h) => h.id)).toContain("wiki:decisions/use-sqlite");
        expect(remoteOf(res)[0]).toMatchObject({ available: false });
        expect(remoteOf(res)[0]!.reason).toMatch(/at least 10 times/);
        // Exactly ten times is accepted.
        expect(createRemoteStore({ policy: readerPolicy({ query_deadline_ms: 30_000, retention_seconds: 300 }) })).not.toBeNull();
      },
      T,
    );

    if (provider === "qdrant") {
      it(
        "a qdrant query whose generation is removed while it is within its deadline restarts once from the alias and returns results from one generation only",
        async () => {
          const g1 = await publish(fx.sibling, "lib");
          fx.writePage(fx.sibling, "concepts/sharding.md", "# Sharding\n\nThe lib cache shards sqlite files by tenant hash.", { title: "Sharding", type: "concept" });
          commit(fx.sibling, "sharding");
          let g2 = 0;
          let attempts = 0;
          const res = await query("lib cache sqlite tenant sharding", {
            remoteFaults: {
              afterPin: async (attempt) => {
                attempts = attempt;
                if (attempt !== 1) return;
                g2 = (await publish(fx.sibling, "lib")).generation;
                // The pinned generation is removed (as by a sweep) while the query holds it.
                const admin = storeAs(t, base, "admin") as unknown as { collectionName(r: string, g: number): string };
                const resp = await fetch(`${t.url}/collections/${admin.collectionName("lib", g1.generation)}`, { method: "DELETE", headers: { "api-key": t.admin.credential } });
                expect(resp.ok).toBe(true);
              },
            },
          });
          expect(attempts).toBe(2);
          const lib = res.hits.filter((h) => h.remote?.repo_id === "lib");
          expect(lib.length).toBeGreaterThan(0);
          expect(new Set(lib.map((h) => h.remote!.generation))).toEqual(new Set([g2]));
          expect(libHit(res, "concepts/sharding")).toBeDefined();
          expect(remoteOf(res).find((s) => s.repo_id === "lib")).toMatchObject({ available: true, remote_generation: g2, restarted: true });
        },
        T,
      );
    }
  });
}
