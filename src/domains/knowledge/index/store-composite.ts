/**
 * The composite store: the local store plus the team store, local first.
 *
 * Local precedence: rows of the repo this session has checked out (and of any
 * other repo the caller names as checked out) come only from local data; their
 * remote copies are dropped whether or not the content matches, so an
 * uncommitted edit is what a query returns. Rows of other repos are returned
 * labelled with the repo and the commit they were published from, never as
 * current for the local worktree, at the lowest trust tier.
 *
 * The team store is optional: with none configured, no consent for its
 * destination, an invalid configuration, an unreachable store or a query past
 * its deadline, the answer is the local one and the sources record says why
 * the remote source was unavailable. Query text is embedded at most once and
 * only when a consented consumer needs the vector.
 */

import { canonicalDestination, sensitivityRank, type EgressFetch } from "../../security";
import { readRemoteStorePolicy, type RemoteStorePolicy } from "../../config";
import { createRemoteStore } from "../remote/remote-factory";
import { REMOTE_RRF_K, type RemoteHit, type RemoteSearchFaults, type RemoteStore } from "../remote/remote-store";
import { neutralizeRecallTags, protectChunks, RECALL_INTEGRITY_DIRECTIVE } from "../retrieval/recall-protect";
import { createLocalStore, type LocalKnowledgeStore, type LocalStoreOptions, type QueryEmbedding } from "./store-local";
import type {
  KnowledgeHit,
  KnowledgeIndexStatus,
  KnowledgeItemWithText,
  KnowledgeProposal,
  KnowledgeQuery,
  KnowledgeReceipt,
  KnowledgeResult,
  KnowledgeStore,
  NeighborOptions,
  RemoteSourceRecord,
  ScopeItem,
} from "../model/store-model";

export interface CompositeStoreOptions extends LocalStoreOptions {
  /** The team store; null for none; absent: built from the root's `remote_store` settings. */
  remote?: RemoteStore | null;
  remotePolicy?: RemoteStorePolicy;
  /** The team store gate's HTTP transport (tests). */
  remoteFetch?: EgressFetch;
  remoteFaults?: RemoteSearchFaults;
  /** Repos checked out locally besides this root's own; their remote rows are dropped. */
  localRepoIds?: readonly string[];
}

function remoteHitToKnowledge(h: RemoteHit, store: RemoteStore): KnowledgeHit {
  // Remote rows get the lowest trust tier: classified with no operator path and
  // no frontmatter, and wrapped untrusted whatever the classifier says.
  const p = protectChunks([{ source_path: `${h.repo_id}/${h.source_path}`, content: h.text, render: h.text }], { callerTool: "knowledgeStore", noOperator: true }).chunks[0]!;
  const text = p.quarantined || p.trust_tier === "untrusted" ? p.rendered : `<guild:recall trust_tier="untrusted">${neutralizeRecallTags(h.text)}</guild:recall>`;
  return {
    id: `${store.namespace}/${h.repo_id}/${h.item_id}`,
    kind: h.kind as KnowledgeHit["kind"],
    channel: "remote",
    status: "active",
    title: h.title,
    source_path: h.source_path,
    text,
    score: h.score,
    trust_tier: "untrusted",
    quarantined: p.quarantined,
    unapproved: false,
    freshness: "unknown",
    retrieved_by: [...h.retrieved_by],
    root_label: `${h.repo_id}@${h.commit.slice(0, 12)}`,
    remote: { store_id: store.store_id, repo_id: h.repo_id, commit: h.commit, published_at: h.published_at, generation: h.generation },
  };
}

/** Local and remote hits in one list by reciprocal rank; local wins ties; candidates last. */
export function mergeLocalFirst(local: readonly KnowledgeHit[], remote: readonly KnowledgeHit[], limit: number): KnowledgeHit[] {
  const ranked = [
    ...local.map((h, i) => ({ h, r: 1 / (REMOTE_RRF_K + i + 1), local: 1 })),
    ...remote.map((h, i) => ({ h, r: 1 / (REMOTE_RRF_K + i + 1), local: 0 })),
  ];
  ranked.sort((a, b) => Number(a.h.unapproved) - Number(b.h.unapproved) || b.r - a.r || b.local - a.local);
  return ranked.slice(0, limit).map((x) => x.h);
}

export class CompositeKnowledgeStore implements KnowledgeStore {
  readonly local: LocalKnowledgeStore;
  private readonly opts: CompositeStoreOptions;

  constructor(opts: CompositeStoreOptions) {
    this.local = createLocalStore(opts);
    this.opts = opts;
  }

  get root(): string {
    return this.local.root;
  }

  policy(): RemoteStorePolicy {
    return this.opts.remotePolicy ?? readRemoteStorePolicy(this.local.root);
  }

  async query(q: KnowledgeQuery): Promise<KnowledgeResult> {
    if (q.hook) return this.local.querySync(q);
    const policy = this.policy();
    if (this.opts.remote === null || (policy.provider === "none" && !this.opts.remote)) return this.local.query(q);
    let store: RemoteStore;
    let storeId = `${policy.provider}:${policy.url}`;
    try {
      storeId = `${policy.provider}:${canonicalDestination(policy.url)}`;
      store = this.opts.remote ?? createRemoteStore({ policy, ...(this.opts.env ? { env: this.opts.env } : {}), ...(this.opts.remoteFetch ? { fetch: this.opts.remoteFetch } : {}) })!;
    } catch (e) {
      return this.withRemote(await this.local.query(q), [this.unavailable(storeId, (e as Error).message)]);
    }
    const consented = store.gate.allows(policy.url);
    const localHybrid = this.local.backend() === "hybrid";
    // Embed once, only for a consumer allowed to use the vector.
    const embedded: QueryEmbedding | undefined = localHybrid || consented ? await this.local.embedQuery(q.text) : undefined;
    const local = await this.local.query(q, localHybrid ? embedded : undefined);
    if (!consented) return this.withRemote(local, [this.unavailable(store.store_id, `no consent for knowledge egress to ${canonicalDestination(policy.url)}; add it to remote_store.consented_destinations`)]);
    const limit = Math.max(1, Math.min(q.limit ?? 10, 200));
    let found;
    try {
      found = await store.search(
        { text: q.text, vector: embedded?.vector ?? null, embed_model: embedded?.embedder?.id ?? null, limit },
        this.opts.remoteFaults ? { faults: this.opts.remoteFaults } : {},
      );
    } catch (e) {
      return this.withRemote(local, [this.unavailable(store.store_id, (e as Error).message)]);
    } finally {
      await store.close();
    }
    const own = new Set([policy.repo_id, ...(this.opts.localRepoIds ?? [])]);
    const ceiling = sensitivityRank(q.sensitivity_ceiling ?? "internal");
    const remoteHits = found.hits
      .filter((h) => !own.has(h.repo_id) && sensitivityRank(h.sensitivity) <= ceiling)
      .map((h) => remoteHitToKnowledge(h, store));
    const records: RemoteSourceRecord[] = found.pinned
      .filter((h) => !own.has(h.repo_id))
      .map((h) => ({
        kind: "remote",
        store_id: store.store_id,
        repo_id: h.repo_id,
        published_commit: h.commit,
        remote_generation: h.generation,
        available: true,
        reason: found.degraded.find((d) => d.startsWith(`${h.repo_id}:`)) ?? null,
        restarted: found.restarted,
      }));
    if (records.length === 0) records.push({ kind: "remote", store_id: store.store_id, repo_id: null, published_commit: null, remote_generation: null, available: true, reason: null, restarted: found.restarted });
    const hits = mergeLocalFirst(local.hits, remoteHits, limit);
    return {
      ...local,
      hits,
      verified: local.verified,
      directive: hits.some((h) => !h.quarantined && h.trust_tier !== "operator") ? RECALL_INTEGRITY_DIRECTIVE : null,
      sources: [...local.sources, ...records],
    };
  }

  private unavailable(store_id: string, reason: string): RemoteSourceRecord {
    return { kind: "remote", store_id, repo_id: null, published_commit: null, remote_generation: null, available: false, reason };
  }

  private withRemote(local: KnowledgeResult, records: RemoteSourceRecord[]): KnowledgeResult {
    return { ...local, sources: [...local.sources, ...records] };
  }

  get(id: string): Promise<KnowledgeItemWithText | null> {
    return this.local.get(id);
  }

  neighbors(id: string, opts?: NeighborOptions): Promise<ScopeItem[]> {
    return this.local.neighbors(id, opts);
  }

  propose(candidate: KnowledgeProposal): Promise<KnowledgeReceipt> {
    return this.local.propose(candidate);
  }

  status(): Promise<KnowledgeIndexStatus> {
    return this.local.status();
  }
}

/** The store a root answers async queries with: composite when a team store is configured. */
export function createKnowledgeStore(opts: CompositeStoreOptions): KnowledgeStore {
  return new CompositeKnowledgeStore(opts);
}
