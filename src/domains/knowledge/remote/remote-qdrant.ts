/**
 * The Qdrant team store. Qdrant carries vectors only: full text and graph
 * edges stay local. Each generation is its own collection,
 * `guild_<namespace>__<repo>__g<generation>`, and each repo has one alias,
 * `guild_<namespace>__<repo>`, switched to the new collection in a single
 * aliases request, which Qdrant applies atomically.
 *
 * Qdrant has no conditional update, so publish jobs are serialized outside it:
 * one job per repo at a time, by the CI system's concurrency setting (see the
 * publish workflow template). A job reads the head commit recorded on the
 * collection the alias names before it starts, and re-reads the alias before
 * switching.
 *
 * Each collection holds one manifest point (the nil UUID) recording the
 * generation's commit, model and schema, and, once it is switched to, when the
 * switch started and finished. A reader resolves every alias once and uses
 * those collections for the whole query. A collection reported missing makes
 * the query restart once, whole, from the aliases; results of the abandoned
 * attempt are dropped, so a query never mixes two generations.
 *
 * Roles: the publisher uses a key with write access; readers use the
 * read-only key.
 */

import * as crypto from "node:crypto";

import { canonicalDestination, createKnowledgeEgressGate, sensitivityRank, type EgressHttpResponse, type EgressPurpose, type EgressText, type KnowledgeEgressGate } from "../../security";
import {
  REMOTE_INDEX_SCHEMA,
  RemoteGenerationGoneError,
  RemoteHeadMovedError,
  RemoteStoreUnavailableError,
  remoteKey,
  withDeadline,
  type GenerationMeta,
  type PublisherSession,
  type RemoteHead,
  type RemoteHit,
  type RemoteSearchFaults,
  type RemoteSearchRequest,
  type RemoteSearchResult,
  type RemoteStore,
  type RemoteStoreConnectOptions,
} from "./remote-store";
import { CHUNKER_VERSION } from "../sources/store-sources";
import { processEnv } from "../../state";

export const QDRANT_MANIFEST_ID = "00000000-0000-0000-0000-000000000000";
const UPSERT_BATCH = 64;

/** A stable point id for one chunk of one item. */
export function qdrantPointId(item_id: string, chunk_sha256: string): string {
  const h = crypto.createHash("sha256").update(`${item_id}\0${chunk_sha256}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

interface ManifestPayload extends GenerationMeta {
  guild_manifest: true;
  generation: number;
  created_at: string;
  switch_started_at?: string;
  switched_at?: string;
}

const NOT_MANIFEST = { must_not: [{ key: "guild_manifest", match: { value: true } }] };

export class QdrantRemoteStore implements RemoteStore {
  readonly provider = "qdrant" as const;
  readonly store_id: string;
  readonly namespace: string;
  readonly lexical = false;
  readonly gate: KnowledgeEgressGate;
  private readonly base: string;
  private readonly key: string;
  private readonly deadlineMs: number;
  private readonly retentionMs: number;
  private readonly now: () => number;

  constructor(opts: RemoteStoreConnectOptions & { now?: () => number }) {
    const p = opts.policy;
    this.base = p.url.replace(/\/+$/, "");
    this.store_id = `qdrant:${canonicalDestination(p.url)}`;
    this.namespace = p.namespace;
    this.key = opts.credential ?? (opts.env ?? processEnv())[p.credential_env] ?? "";
    this.deadlineMs = p.query_deadline_ms;
    this.retentionMs = p.retention_seconds * 1000;
    this.now = opts.now ?? Date.now;
    this.gate = createKnowledgeEgressGate({ consented: p.consented_destinations, maxSensitivity: p.max_sensitivity, setting: "remote_store.consented_destinations", ...(opts.fetch ? { fetch: opts.fetch } : {}) });
  }

  private prefix(repo_id?: string): string {
    return repo_id === undefined ? `guild_${this.namespace}__` : `guild_${this.namespace}__${repo_id}`;
  }

  collectionName(repo_id: string, generation: number): string {
    return `${this.prefix(repo_id)}__g${String(generation).padStart(8, "0")}`;
  }

  private async call(
    purpose: EgressPurpose,
    method: "GET" | "POST" | "PUT" | "DELETE",
    p: string,
    body?: (texts: string[]) => unknown,
    opts: { texts?: readonly EgressText[]; signal?: AbortSignal; allow404?: boolean } = {},
  ): Promise<EgressHttpResponse> {
    let res: EgressHttpResponse;
    try {
      res = await this.gate.request({
        url: `${this.base}${p}`,
        destination: this.base,
        purpose,
        method,
        ...(opts.texts ? { texts: opts.texts } : {}),
        ...(body ? { body } : {}),
        headers: this.key ? { "api-key": this.key } : {},
        ...(opts.signal ? { signal: opts.signal } : {}),
      });
    } catch (e) {
      if ((e as Error).name === "EgressConsentError" || (e as Error).name === "EgressSensitivityError") throw e;
      throw new RemoteStoreUnavailableError(`team store ${this.store_id} unreachable: ${(e as Error).message}`);
    }
    if (res.status === 404 && opts.allow404) return res;
    if (!res.ok) {
      const detail = (res.json as { status?: { error?: string } } | null)?.status?.error ?? "";
      const err = new RemoteStoreUnavailableError(`team store ${method} ${p} failed with HTTP ${res.status}${detail ? `: ${detail}` : ""}`);
      (err as RemoteStoreUnavailableError & { status: number }).status = res.status;
      throw err;
    }
    return res;
  }

  async ensureSchema(): Promise<void> {
    // Collections are created per generation; nothing to set up.
    await this.call("upload_document", "GET", "/collections");
  }

  /** alias name -> collection name, for this namespace. */
  private async aliases(signal?: AbortSignal): Promise<Map<string, string>> {
    const r = await this.call("remote_search", "GET", "/aliases", undefined, signal ? { signal } : {});
    const list = ((r.json as { result?: { aliases?: Array<{ alias_name: string; collection_name: string }> } }).result?.aliases ?? []);
    return new Map(list.filter((a) => a.alias_name.startsWith(this.prefix())).map((a) => [a.alias_name, a.collection_name]));
  }

  private async manifest(collection: string, signal?: AbortSignal): Promise<ManifestPayload | null> {
    const r = await this.call("remote_search", "POST", `/collections/${collection}/points`, () => ({ ids: [QDRANT_MANIFEST_ID], with_payload: true, with_vector: false }), { allow404: true, ...(signal ? { signal } : {}) });
    if (r.status === 404) return null;
    const pts = (r.json as { result?: Array<{ payload?: ManifestPayload }> }).result ?? [];
    return pts[0]?.payload ?? null;
  }

  private headFrom(repo_id: string, m: ManifestPayload): RemoteHead {
    return {
      repo_id,
      generation: m.generation,
      commit: m.commit,
      published_at: m.switched_at ?? m.switch_started_at ?? m.created_at,
      index_schema: m.index_schema,
      chunker_version: m.chunker_version,
      embed_model: m.embed_model,
      dim: m.dim,
      origin_hash: m.origin_hash,
    };
  }

  private repoOfAlias(alias: string): string {
    return alias.slice(this.prefix().length);
  }

  async heads(signal?: AbortSignal): Promise<RemoteHead[]> {
    const out: RemoteHead[] = [];
    for (const [alias, coll] of await this.aliases(signal)) {
      const m = await this.manifest(coll, signal);
      if (m) out.push(this.headFrom(this.repoOfAlias(alias), m));
    }
    return out.sort((a, b) => (a.repo_id < b.repo_id ? -1 : 1));
  }

  private async collections(repo_id: string): Promise<Array<{ name: string; generation: number }>> {
    const r = await this.call("remote_search", "GET", "/collections");
    const names = ((r.json as { result?: { collections?: Array<{ name: string }> } }).result?.collections ?? []).map((c) => c.name);
    const pre = `${this.prefix(repo_id)}__g`;
    return names
      .filter((n) => n.startsWith(pre) && /^\d+$/.test(n.slice(pre.length)))
      .map((name) => ({ name, generation: Number(name.slice(pre.length)) }))
      .sort((a, b) => a.generation - b.generation);
  }

  async generations(repo_id: string): Promise<number[]> {
    return (await this.collections(repo_id)).map((c) => c.generation);
  }

  private async scroll(collection: string, withVector: boolean): Promise<Array<{ id: string; payload: Record<string, unknown>; vector?: number[] }>> {
    const out: Array<{ id: string; payload: Record<string, unknown>; vector?: number[] }> = [];
    let offset: unknown = null;
    for (;;) {
      const r = await this.call("remote_search", "POST", `/collections/${collection}/points/scroll`, () => ({ limit: 256, with_payload: true, with_vector: withVector, filter: NOT_MANIFEST, ...(offset !== null ? { offset } : {}) }));
      const res = (r.json as { result?: { points?: Array<{ id: string; payload: Record<string, unknown>; vector?: number[] }>; next_page_offset?: unknown } }).result;
      out.push(...(res?.points ?? []));
      offset = res?.next_page_offset ?? null;
      if (offset === null) return out;
    }
  }

  async generationItems(repo_id: string, generation: number): Promise<string[]> {
    const pts = await this.scroll(this.collectionName(repo_id, generation), false);
    return [...new Set(pts.map((p) => String(p.payload["item_id"])))].sort();
  }

  async openPublisher(repo_id: string): Promise<PublisherSession> {
    const store = this;
    const alias = this.prefix(repo_id);
    const readHead = async (): Promise<RemoteHead | null> => {
      const coll = (await store.aliases()).get(alias);
      if (!coll) return null;
      const m = await store.manifest(coll);
      return m ? store.headFrom(repo_id, m) : null;
    };
    const setManifest = async (collection: string, payload: Partial<ManifestPayload>): Promise<void> => {
      await store.call("upload_document", "POST", `/collections/${collection}/points/payload?wait=true`, () => ({ payload, points: [QDRANT_MANIFEST_ID] }));
    };
    return {
      repo_id,
      head: readHead,
      async begin(meta: GenerationMeta): Promise<number> {
        if (!meta.dim || !meta.embed_model) throw new Error("the qdrant team store needs vectors: configure embeddings before publishing");
        const existing = await store.collections(repo_id);
        const generation = (existing[existing.length - 1]?.generation ?? 0) + 1;
        const name = store.collectionName(repo_id, generation);
        await store.call("upload_document", "PUT", `/collections/${name}`, () => ({ vectors: { size: meta.dim, distance: "Cosine" } }));
        const manifestVec = new Array<number>(meta.dim).fill(0);
        manifestVec[0] = 1;
        const payload: ManifestPayload = { ...meta, guild_manifest: true, generation, created_at: new Date(store.now()).toISOString() };
        await store.call("upload_document", "PUT", `/collections/${name}/points?wait=true`, () => ({ points: [{ id: QDRANT_MANIFEST_ID, vector: manifestVec, payload }] }));
        return generation;
      },
      async copyUnchanged(generation, from, keys, embed_model): Promise<Set<string>> {
        const out = new Set<string>();
        if (from.embed_model !== embed_model || from.dim === null) return out;
        const want = new Set(keys);
        const pts = (await store.scroll(store.collectionName(repo_id, from.generation), true)).filter((p) => want.has(remoteKey(String(p.payload["item_id"]), String(p.payload["chunk_sha256"]))));
        const target = store.collectionName(repo_id, generation);
        for (let i = 0; i < pts.length; i += UPSERT_BATCH) {
          const batch = pts.slice(i, i + UPSERT_BATCH);
          await store.call("upload_document", "PUT", `/collections/${target}/points?wait=true`, () => ({ points: batch.map((p) => ({ id: p.id, vector: p.vector, payload: p.payload })) }));
          for (const p of batch) out.add(remoteKey(String(p.payload["item_id"]), String(p.payload["chunk_sha256"])));
        }
        return out;
      },
      async write(generation, rows): Promise<void> {
        const target = store.collectionName(repo_id, generation);
        const items = new Map(rows.items.map((it) => [it.item_id, it]));
        const chunks = rows.chunks.filter((c) => c.vector);
        for (let i = 0; i < chunks.length; i += UPSERT_BATCH) {
          const batch = chunks.slice(i, i + UPSERT_BATCH);
          const texts = batch.flatMap((c) => {
            const it = items.get(c.item_id);
            return [{ text: c.text, sensitivity: it?.sensitivity ?? "internal" }, { text: it?.title ?? "", sensitivity: it?.sensitivity ?? "internal" }];
          });
          await store.call(
            "upload_document",
            "PUT",
            `/collections/${target}/points?wait=true`,
            (scrubbed) => ({
              points: batch.map((c, k) => {
                const it = items.get(c.item_id)!;
                return {
                  id: qdrantPointId(c.item_id, c.chunk_sha256),
                  vector: Array.from(c.vector!),
                  payload: {
                    item_id: c.item_id,
                    chunk_sha256: c.chunk_sha256,
                    heading_path: c.heading_path,
                    span_start: c.span_start,
                    text: scrubbed[2 * k],
                    title: scrubbed[2 * k + 1],
                    kind: it.kind,
                    source_path: it.source_path,
                    content_sha256: it.content_sha256,
                    sensitivity: it.sensitivity,
                    metadata: it.metadata,
                    embed_model: rows.embed_model,
                  },
                };
              }),
            }),
            { texts },
          );
        }
        // Edges stay local with Qdrant.
      },
      async switchHead(expected, generation, _meta): Promise<void> {
        const current = (await store.aliases()).get(alias) ?? null;
        const want = expected ? store.collectionName(repo_id, expected.generation) : null;
        if (current !== want) throw new RemoteHeadMovedError(repo_id, expected?.generation ?? null, current ? Number(current.slice(current.lastIndexOf("__g") + 3)) : null);
        const target = store.collectionName(repo_id, generation);
        await setManifest(target, { switch_started_at: new Date(store.now()).toISOString() });
        const actions = [...(current ? [{ delete_alias: { alias_name: alias } }] : []), { create_alias: { collection_name: target, alias_name: alias } }];
        await store.call("upload_document", "POST", "/collections/aliases?timeout=30", () => ({ actions }));
        await setManifest(target, { switched_at: new Date(store.now()).toISOString() });
      },
      async sweep(): Promise<number[]> {
        const head = (await store.aliases()).get(alias) ?? null;
        const colls = await store.collections(repo_id);
        const manifests = new Map<number, ManifestPayload | null>();
        for (const c of colls) manifests.set(c.generation, await store.manifest(c.name));
        const headGen = head ? Number(head.slice(head.lastIndexOf("__g") + 3)) : null;
        // When a generation stopped being readable: the first later switch, or,
        // for a switch whose end was not recorded, its start plus the request bound.
        const switchedAt = (m: ManifestPayload | null | undefined): number | null => {
          if (!m?.switch_started_at) return null;
          return m.switched_at ? Date.parse(m.switched_at) : Date.parse(m.switch_started_at) + store.deadlineMs;
        };
        const removed: number[] = [];
        for (const c of colls) {
          if (c.generation === headGen) continue;
          const m = manifests.get(c.generation);
          let remove = false;
          if (!m?.switch_started_at || headGen === null || c.generation > headGen) remove = true; // never readable
          else {
            const later = colls.filter((o) => o.generation > c.generation).map((o) => switchedAt(manifests.get(o.generation))).filter((t): t is number => t !== null);
            const superseded = later.length ? Math.min(...later) : null;
            remove = superseded !== null && store.now() >= superseded + store.retentionMs;
          }
          if (!remove) continue;
          await store.call("upload_document", "DELETE", `/collections/${c.name}`, undefined, { allow404: true });
          removed.push(c.generation);
        }
        return removed;
      },
      async release(): Promise<void> {
        /* serialized by CI concurrency; nothing held here */
      },
    };
  }

  async search(req: RemoteSearchRequest, opts: { faults?: RemoteSearchFaults } = {}): Promise<RemoteSearchResult> {
    return withDeadline(this.deadlineMs, async (signal) => {
      // The query text never leaves for Qdrant: only its vector does.
      for (let attempt = 1; ; attempt++) {
        try {
          return await this.searchOnce(req, signal, attempt, opts.faults, attempt > 1);
        } catch (e) {
          if (e instanceof RemoteGenerationGoneError && attempt === 1) continue;
          if (e instanceof RemoteGenerationGoneError) throw new RemoteStoreUnavailableError(`${e.message}; already restarted once`);
          throw e;
        }
      }
    });
  }

  private async searchOnce(req: RemoteSearchRequest, signal: AbortSignal, attempt: number, faults: RemoteSearchFaults | undefined, restarted: boolean): Promise<RemoteSearchResult> {
    // Pin: resolve every alias once, and read each collection's manifest.
    const pinned: Array<RemoteHead & { collection: string }> = [];
    for (const [alias, coll] of await this.aliases(signal)) {
      const m = await this.manifest(coll, signal);
      if (!m) throw new RemoteGenerationGoneError(coll);
      pinned.push({ ...this.headFrom(this.repoOfAlias(alias), m), collection: coll });
    }
    await faults?.afterPin?.(attempt);
    const degraded: string[] = [];
    const hits: RemoteHit[] = [];
    for (const h of pinned) {
      if (h.index_schema !== REMOTE_INDEX_SCHEMA || h.chunker_version !== CHUNKER_VERSION) {
        degraded.push(`${h.repo_id}: published with ${h.index_schema}/${h.chunker_version}; skipped until republished`);
        continue;
      }
      if (!req.vector || h.embed_model !== req.embed_model || h.dim !== req.vector.length) {
        degraded.push(`${h.repo_id}: vectors ${h.embed_model ?? "absent"} do not match the query's ${req.embed_model ?? "none"}; skipped`);
        continue;
      }
      const r = await this.call(
        "remote_search",
        "POST",
        `/collections/${h.collection}/points/search`,
        () => ({ vector: Array.from(req.vector!), limit: Math.max(1, Math.min(req.limit, 200)) * 3, with_payload: true, filter: NOT_MANIFEST }),
        { signal, allow404: true },
      );
      if (r.status === 404) throw new RemoteGenerationGoneError(h.collection);
      const seen = new Set<string>();
      for (const p of (r.json as { result?: Array<{ score: number; payload: Record<string, unknown> }> }).result ?? []) {
        const item = String(p.payload["item_id"]);
        if (seen.has(item)) continue;
        seen.add(item);
        hits.push({
          repo_id: h.repo_id,
          item_id: item,
          chunk_sha256: String(p.payload["chunk_sha256"]),
          kind: String(p.payload["kind"]),
          title: String(p.payload["title"]),
          source_path: String(p.payload["source_path"]),
          sensitivity: String(p.payload["sensitivity"]),
          text: String(p.payload["text"]),
          score: Math.round(p.score * 10000) / 10000,
          generation: h.generation,
          commit: h.commit,
          published_at: h.published_at,
          retrieved_by: ["vector"],
        });
      }
    }
    hits.sort((a, b) => b.score - a.score || (a.item_id < b.item_id ? -1 : 1));
    return {
      hits: hits.filter((h) => sensitivityRank(h.sensitivity) <= sensitivityRank(this.gate.maxSensitivity)).slice(0, req.limit),
      pinned: pinned.map(({ collection: _c, ...h }) => h),
      degraded,
      restarted,
    };
  }

  async close(): Promise<void> {
    /* stateless HTTP */
  }
}
