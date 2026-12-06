/**
 * The Postgres with pgvector team store. Postgres carries vectors, full text and
 * graph edges. One publish job per repo holds a session advisory lock for its
 * whole run; the head switch is one transaction that takes a transaction
 * advisory lock for the repo, checks the head is the one the job started from,
 * writes the head row, marks the replaced generation superseded and commits. A
 * reader runs its whole query in one REPEATABLE READ READ ONLY transaction, so
 * the heads it pinned and the rows of those generations stay visible to it even
 * when a publish switches and removes them mid-query.
 *
 * Roles: guild_reader may only SELECT; guild_publisher may write rows. Login
 * roles are granted one of them by the administrator.
 */

import { canonicalDestination, createKnowledgeEgressGate, sensitivityRank, type KnowledgeEgressGate } from "../../security";
import { PgConnection, type PgRow } from "./remote-pg-wire";
import {
  REMOTE_INDEX_SCHEMA,
  REMOTE_RRF_K,
  RemoteGenerationGoneError,
  RemoteHeadMovedError,
  RemotePublishBusyError,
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

export const PG_SCHEMA = "guild_knowledge";

/** The service schema. Applied by `guild knowledge remote-init` with an administrative role. */
export const PG_SERVICE_SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS vector;
CREATE SCHEMA IF NOT EXISTS ${PG_SCHEMA};
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.generations (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL,
  commit_sha text NOT NULL, state text NOT NULL CHECK (state IN ('building', 'head', 'superseded')),
  index_schema text NOT NULL, chunker_version text NOT NULL, embed_model text, dim integer, origin_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz, superseded_at timestamptz,
  PRIMARY KEY (namespace, repo_id, generation));
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.heads (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL,
  PRIMARY KEY (namespace, repo_id));
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.items (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL, item_id text NOT NULL,
  kind text NOT NULL, title text NOT NULL, source_path text NOT NULL, content_sha256 text NOT NULL,
  sensitivity text NOT NULL, metadata jsonb NOT NULL,
  PRIMARY KEY (namespace, repo_id, generation, item_id));
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.chunks (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL, item_id text NOT NULL,
  chunk_sha256 text NOT NULL, heading_path text NOT NULL, span_start integer NOT NULL, text text NOT NULL,
  embed_model text, embedding vector,
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', text)) STORED,
  PRIMARY KEY (namespace, repo_id, generation, item_id, chunk_sha256));
CREATE INDEX IF NOT EXISTS chunks_tsv ON ${PG_SCHEMA}.chunks USING gin (tsv);
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.edges (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL,
  src text NOT NULL, dst text NOT NULL, type text NOT NULL,
  PRIMARY KEY (namespace, repo_id, generation, src, dst, type));
DO $$ BEGIN CREATE ROLE guild_reader NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE guild_publisher NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA ${PG_SCHEMA} TO guild_reader, guild_publisher;
GRANT SELECT ON ALL TABLES IN SCHEMA ${PG_SCHEMA} TO guild_reader;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${PG_SCHEMA} TO guild_publisher;
`;

const BATCH = 200;
const T = (name: string): string => `${PG_SCHEMA}.${name}`;

function vectorLiteral(v: Float32Array): string {
  return `[${Array.from(v, (x) => (Number.isFinite(x) ? x : 0)).join(",")}]`;
}

/** FTS terms of a query, OR-ed. Empty when nothing is searchable. */
export function pgTsQuery(text: string): string {
  return [...new Set((text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).filter((t) => t.length > 1))].slice(0, 32).join(" | ");
}

interface PgTarget {
  host: string;
  port: number;
  database: string;
  ssl: false | "require" | "verify";
}

function pgTarget(url: string): PgTarget {
  const u = new URL(url);
  const mode = u.searchParams.get("sslmode");
  return { host: u.hostname, port: Number(u.port || 5432), database: decodeURIComponent(u.pathname.replace(/^\//, "")) || "postgres", ssl: mode === "require" ? "require" : mode === "verify-full" || mode === "verify-ca" ? "verify" : false };
}

function headOf(r: PgRow): RemoteHead {
  return {
    repo_id: r["repo_id"]!,
    generation: Number(r["generation"]),
    commit: r["commit_sha"]!,
    published_at: new Date(r["published_at"] ?? r["created_at"] ?? 0).toISOString(),
    index_schema: r["index_schema"]!,
    chunker_version: r["chunker_version"]!,
    embed_model: r["embed_model"],
    dim: r["dim"] === null || r["dim"] === undefined ? null : Number(r["dim"]),
    origin_hash: r["origin_hash"]!,
  };
}

const HEAD_SQL = `SELECT g.* FROM ${T("heads")} h JOIN ${T("generations")} g
  ON g.namespace = h.namespace AND g.repo_id = h.repo_id AND g.generation = h.generation WHERE h.namespace = $1`;

export class PgvectorRemoteStore implements RemoteStore {
  readonly provider = "pgvector" as const;
  readonly store_id: string;
  readonly namespace: string;
  readonly lexical = true;
  readonly gate: KnowledgeEgressGate;
  private readonly url: string;
  private readonly user: string;
  private readonly credential: string;
  private readonly deadlineMs: number;
  private readonly retentionS: number;

  constructor(opts: RemoteStoreConnectOptions) {
    const p = opts.policy;
    this.url = p.url;
    this.store_id = `pgvector:${canonicalDestination(p.url)}`;
    this.namespace = p.namespace;
    this.user = opts.user ?? p.user;
    this.credential = opts.credential ?? (opts.env ?? processEnv())[p.credential_env] ?? "";
    this.deadlineMs = p.query_deadline_ms;
    this.retentionS = p.retention_seconds;
    this.gate = createKnowledgeEgressGate({ consented: p.consented_destinations, maxSensitivity: p.max_sensitivity, setting: "remote_store.consented_destinations" });
  }

  /** Connect after the gate clears the destination. */
  private async connect(purpose: "upload_document" | "remote_search", signal?: AbortSignal): Promise<PgConnection> {
    this.gate.release(this.url, purpose);
    const t = pgTarget(this.url);
    try {
      return await PgConnection.connect({ ...t, user: this.user, password: this.credential, ...(signal ? { signal } : {}) });
    } catch (e) {
      throw new RemoteStoreUnavailableError(`team store ${this.store_id} unreachable: ${(e as Error).message}`);
    }
  }

  async ensureSchema(): Promise<void> {
    const c = await this.connect("upload_document");
    try {
      // Concurrent first-time setup races on CREATE ... IF NOT EXISTS; serialize it.
      await c.exec(`SELECT pg_advisory_lock(hashtext('guild-knowledge-schema'));${PG_SERVICE_SCHEMA_SQL}SELECT pg_advisory_unlock(hashtext('guild-knowledge-schema'));`);
    } finally {
      await c.close();
    }
  }

  async heads(): Promise<RemoteHead[]> {
    const c = await this.connect("remote_search");
    try {
      return (await c.query(HEAD_SQL, [this.namespace])).rows.map(headOf);
    } finally {
      await c.close();
    }
  }

  async generations(repo_id: string): Promise<number[]> {
    const c = await this.connect("remote_search");
    try {
      const r = await c.query(`SELECT generation FROM ${T("generations")} WHERE namespace = $1 AND repo_id = $2 ORDER BY generation`, [this.namespace, repo_id]);
      return r.rows.map((x) => Number(x["generation"]));
    } finally {
      await c.close();
    }
  }

  async generationItems(repo_id: string, generation: number): Promise<string[]> {
    const c = await this.connect("remote_search");
    try {
      const r = await c.query(`SELECT item_id FROM ${T("items")} WHERE namespace = $1 AND repo_id = $2 AND generation = $3 ORDER BY item_id`, [this.namespace, repo_id, generation]);
      return r.rows.map((x) => x["item_id"]!);
    } finally {
      await c.close();
    }
  }

  async openPublisher(repo_id: string): Promise<PublisherSession> {
    const c = await this.connect("upload_document");
    const ns = this.namespace;
    const lockKey = `guild-publish:${ns}/${repo_id}`;
    const got = await c.query("SELECT pg_try_advisory_lock(hashtext($1)) AS ok", [lockKey]);
    if (got.rows[0]?.["ok"] !== "t") {
      await c.close();
      throw new RemotePublishBusyError(repo_id);
    }
    const gate = this.gate;
    const url = this.url;
    const retention = this.retentionS;
    const readHead = async (): Promise<RemoteHead | null> => {
      const r = await c.query(`${HEAD_SQL} AND h.repo_id = $2`, [ns, repo_id]);
      return r.rows[0] ? headOf(r.rows[0]) : null;
    };
    return {
      repo_id,
      head: readHead,
      async begin(meta: GenerationMeta): Promise<number> {
        const r = await c.query(
          `INSERT INTO ${T("generations")} (namespace, repo_id, generation, commit_sha, state, index_schema, chunker_version, embed_model, dim, origin_hash)
           SELECT $1, $2, COALESCE(MAX(generation), 0) + 1, $3, 'building', $4, $5, $6, $7, $8 FROM ${T("generations")} WHERE namespace = $1 AND repo_id = $2
           RETURNING generation`,
          [ns, repo_id, meta.commit, meta.index_schema, meta.chunker_version, meta.embed_model, meta.dim, meta.origin_hash],
        );
        return Number(r.rows[0]!["generation"]);
      },
      async copyUnchanged(generation, from, keys, embed_model): Promise<Set<string>> {
        const out = new Set<string>();
        if (from.embed_model !== embed_model) return out;
        for (let i = 0; i < keys.length; i += BATCH) {
          const batch = keys.slice(i, i + BATCH).map((k) => {
            const [item_id, chunk_sha256] = k.split("\0");
            return { item_id, chunk_sha256 };
          });
          const r = await c.query(
            `INSERT INTO ${T("chunks")} (namespace, repo_id, generation, item_id, chunk_sha256, heading_path, span_start, text, embed_model, embedding)
             SELECT c.namespace, c.repo_id, $3, c.item_id, c.chunk_sha256, c.heading_path, c.span_start, c.text, c.embed_model, c.embedding
               FROM ${T("chunks")} c JOIN jsonb_to_recordset($5::jsonb) AS k(item_id text, chunk_sha256 text)
                 ON k.item_id = c.item_id AND k.chunk_sha256 = c.chunk_sha256
              WHERE c.namespace = $1 AND c.repo_id = $2 AND c.generation = $4 AND c.embed_model IS NOT DISTINCT FROM $6
             RETURNING item_id, chunk_sha256`,
            [ns, repo_id, generation, from.generation, JSON.stringify(batch), embed_model],
          );
          for (const row of r.rows) out.add(remoteKey(row["item_id"]!, row["chunk_sha256"]!));
        }
        return out;
      },
      async write(generation, rows): Promise<void> {
        const items = rows.items;
        for (let i = 0; i < items.length; i += BATCH) {
          const batch = items.slice(i, i + BATCH);
          const scrubbed = gate.release(url, "upload_document", batch.map((it) => ({ text: it.title, sensitivity: it.sensitivity })));
          await c.query(
            `INSERT INTO ${T("items")} (namespace, repo_id, generation, item_id, kind, title, source_path, content_sha256, sensitivity, metadata)
             SELECT $1, $2, $3, x.item_id, x.kind, x.title, x.source_path, x.content_sha256, x.sensitivity, x.metadata
               FROM jsonb_to_recordset($4::jsonb) AS x(item_id text, kind text, title text, source_path text, content_sha256 text, sensitivity text, metadata jsonb)`,
            [ns, repo_id, generation, JSON.stringify(batch.map((it, k) => ({ ...it, title: scrubbed[k] })))],
          );
        }
        const sens = new Map(items.map((it) => [it.item_id, it.sensitivity]));
        const chunks = rows.chunks;
        for (let i = 0; i < chunks.length; i += BATCH) {
          const batch = chunks.slice(i, i + BATCH);
          const scrubbed = gate.release(url, "upload_document", batch.map((ch) => ({ text: ch.text, sensitivity: sens.get(ch.item_id) ?? "internal" })));
          await c.query(
            `INSERT INTO ${T("chunks")} (namespace, repo_id, generation, item_id, chunk_sha256, heading_path, span_start, text, embed_model, embedding)
             SELECT $1, $2, $3, x.item_id, x.chunk_sha256, x.heading_path, x.span_start, x.text, x.embed_model, NULLIF(x.embedding, '')::vector
               FROM jsonb_to_recordset($4::jsonb) AS x(item_id text, chunk_sha256 text, heading_path text, span_start integer, text text, embed_model text, embedding text)`,
            [
              ns,
              repo_id,
              generation,
              JSON.stringify(
                batch.map((ch, k) => ({
                  item_id: ch.item_id,
                  chunk_sha256: ch.chunk_sha256,
                  heading_path: ch.heading_path,
                  span_start: ch.span_start,
                  text: scrubbed[k],
                  embed_model: ch.vector ? rows.embed_model : null,
                  embedding: ch.vector ? vectorLiteral(ch.vector) : "",
                })),
              ),
            ],
          );
        }
        for (let i = 0; i < rows.edges.length; i += BATCH) {
          const batch = rows.edges.slice(i, i + BATCH).map((e) => ({ src: e.from, dst: e.to, type: e.type }));
          await c.query(
            `INSERT INTO ${T("edges")} (namespace, repo_id, generation, src, dst, type)
             SELECT DISTINCT $1, $2, $3, x.src, x.dst, x.type FROM jsonb_to_recordset($4::jsonb) AS x(src text, dst text, type text) ON CONFLICT DO NOTHING`,
            [ns, repo_id, generation, JSON.stringify(batch)],
          );
        }
      },
      async switchHead(expected, generation, meta): Promise<void> {
        await c.query("BEGIN");
        try {
          await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`guild-head:${ns}/${repo_id}`]);
          const cur = await c.query(`SELECT h.generation, g.commit_sha FROM ${T("heads")} h JOIN ${T("generations")} g USING (namespace, repo_id, generation) WHERE h.namespace = $1 AND h.repo_id = $2 FOR UPDATE OF h`, [ns, repo_id]);
          const found = cur.rows[0] ? Number(cur.rows[0]["generation"]) : null;
          if (found !== (expected?.generation ?? null) || (expected && cur.rows[0]!["commit_sha"] !== expected.commit)) throw new RemoteHeadMovedError(repo_id, expected?.generation ?? null, found);
          await c.query(
            `INSERT INTO ${T("heads")} (namespace, repo_id, generation) VALUES ($1, $2, $3)
             ON CONFLICT (namespace, repo_id) DO UPDATE SET generation = EXCLUDED.generation`,
            [ns, repo_id, generation],
          );
          if (found !== null) await c.query(`UPDATE ${T("generations")} SET state = 'superseded', superseded_at = now() WHERE namespace = $1 AND repo_id = $2 AND generation = $3`, [ns, repo_id, found]);
          await c.query(`UPDATE ${T("generations")} SET state = 'head', published_at = now(), commit_sha = $4 WHERE namespace = $1 AND repo_id = $2 AND generation = $3`, [ns, repo_id, generation, meta.commit]);
          await c.query("COMMIT");
        } catch (e) {
          await c.query("ROLLBACK").catch(() => undefined);
          throw e;
        }
      },
      async sweep(): Promise<number[]> {
        const r = await c.query(
          `SELECT g.generation FROM ${T("generations")} g LEFT JOIN ${T("heads")} h ON h.namespace = g.namespace AND h.repo_id = g.repo_id
            WHERE g.namespace = $1 AND g.repo_id = $2 AND g.generation IS DISTINCT FROM h.generation
              AND (g.state = 'building' OR (g.state = 'superseded' AND g.superseded_at < now() - make_interval(secs => $3)))
            ORDER BY g.generation`,
          [ns, repo_id, retention],
        );
        const gens = r.rows.map((x) => Number(x["generation"]));
        for (const g of gens) {
          await c.query("BEGIN");
          for (const t of ["chunks", "items", "edges", "generations"]) await c.query(`DELETE FROM ${T(t)} WHERE namespace = $1 AND repo_id = $2 AND generation = $3`, [ns, repo_id, g]);
          await c.query("COMMIT");
        }
        return gens;
      },
      async release(): Promise<void> {
        try {
          await c.query("SELECT pg_advisory_unlock(hashtext($1))", [lockKey]);
        } finally {
          await c.close();
        }
      },
    };
  }

  async search(req: RemoteSearchRequest, opts: { faults?: RemoteSearchFaults } = {}): Promise<RemoteSearchResult> {
    return withDeadline(this.deadlineMs, async (signal) => {
      const [text] = this.gate.release(this.url, "remote_search", [{ text: req.text, sensitivity: null }]);
      const c = await this.connect("remote_search", signal);
      try {
        await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
        // The snapshot starts here: every later statement sees these heads and their rows.
        const pinned = (await c.query(HEAD_SQL, [this.namespace])).rows.map(headOf);
        await opts.faults?.afterPin?.(1);
        const degraded: string[] = [];
        const readable = pinned.filter((h) => {
          if (h.index_schema !== REMOTE_INDEX_SCHEMA || h.chunker_version !== CHUNKER_VERSION) {
            degraded.push(`${h.repo_id}: published with ${h.index_schema}/${h.chunker_version}; skipped until republished`);
            return false;
          }
          return true;
        });
        const vectorRepos = readable.filter((h) => req.vector && h.embed_model === req.embed_model && h.dim === req.vector.length);
        for (const h of readable) if (!vectorRepos.includes(h)) degraded.push(`${h.repo_id}: vectors ${h.embed_model ?? "absent"} do not match the query's ${req.embed_model ?? "none"}; lexical match only`);
        const pairs = (list: RemoteHead[]): string => JSON.stringify(list.map((h) => ({ repo_id: h.repo_id, generation: h.generation })));
        const limit = Math.max(1, Math.min(req.limit, 200)) * 3;
        const cols = `c.repo_id, c.generation, c.item_id, c.chunk_sha256, c.text, i.title, i.kind, i.source_path, i.sensitivity`;
        const join = `FROM ${T("chunks")} c JOIN ${T("items")} i ON i.namespace = c.namespace AND i.repo_id = c.repo_id AND i.generation = c.generation AND i.item_id = c.item_id
          JOIN jsonb_to_recordset($2::jsonb) AS p(repo_id text, generation bigint) ON p.repo_id = c.repo_id AND p.generation = c.generation`;
        const tsq = pgTsQuery(text ?? "");
        const lexical = readable.length === 0 || tsq === ""
          ? []
          : (await c.query(`SELECT ${cols}, ts_rank(c.tsv, q) AS score ${join}, to_tsquery('simple', $3) AS q WHERE c.namespace = $1 AND c.tsv @@ q ORDER BY score DESC, c.item_id LIMIT ${limit}`, [this.namespace, pairs(readable), tsq])).rows;
        const vector = vectorRepos.length === 0
          ? []
          : (await c.query(`SELECT ${cols}, 1 - (c.embedding <=> $3::vector) AS score ${join} WHERE c.namespace = $1 AND c.embedding IS NOT NULL ORDER BY c.embedding <=> $3::vector, c.item_id LIMIT ${limit}`, [this.namespace, pairs(vectorRepos), vectorLiteral(req.vector!)])).rows;
        await c.query("COMMIT");
        const byGen = new Map(pinned.map((h) => [`${h.repo_id}\0${h.generation}`, h]));
        const fused = new Map<string, RemoteHit & { fused: number }>();
        const add = (rows: PgRow[], by: "keyword" | "vector"): void => {
          let rank = 0;
          const seen = new Set<string>();
          for (const r of rows) {
            const key = `${r["repo_id"]}\0${r["item_id"]}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const h = byGen.get(`${r["repo_id"]}\0${r["generation"]}`);
            if (!h) throw new RemoteGenerationGoneError(`${r["repo_id"]} generation ${r["generation"]} was not pinned`);
            const score = 1 / (REMOTE_RRF_K + rank++ + 1);
            const have = fused.get(key);
            if (have) {
              have.fused += score;
              have.retrieved_by.push(by);
              continue;
            }
            fused.set(key, {
              repo_id: r["repo_id"]!,
              item_id: r["item_id"]!,
              chunk_sha256: r["chunk_sha256"]!,
              kind: r["kind"]!,
              title: r["title"]!,
              source_path: r["source_path"]!,
              sensitivity: r["sensitivity"]!,
              text: r["text"]!,
              score: 0,
              fused: score,
              generation: h.generation,
              commit: h.commit,
              published_at: h.published_at,
              retrieved_by: [by],
            });
          }
        };
        add(lexical, "keyword");
        add(vector, "vector");
        const hits = [...fused.values()]
          .sort((a, b) => b.fused - a.fused || (a.item_id < b.item_id ? -1 : 1))
          .slice(0, req.limit)
          .map(({ fused: f, ...h }) => ({ ...h, score: Math.round(f * 10000) / 10000 }));
        return { hits: hits.filter((h) => sensitivityRank(h.sensitivity) <= sensitivityRank(this.gate.maxSensitivity)), pinned, degraded, restarted: false };
      } finally {
        await c.close();
      }
    });
  }

  async close(): Promise<void> {
    /* connections are per call */
  }
}
