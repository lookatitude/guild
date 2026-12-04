/**
 * The local knowledge store: sources plus one immutable SQLite snapshot in the
 * cache root. Eligibility is read from the snapshot (recomputed on every build);
 * ranking settings and protection are applied at query time.
 *
 * Freshness is per channel. For a verifying caller, wiki, memory, candidate and
 * edge rows are current_for_basis once the hashes match, because those files are
 * the source. Graph rows carry the state of the K03 channel they came from,
 * compared against the source tree now. A hook caller never verifies: it answers
 * from CURRENT and reports pending, or unknown when nothing is built.
 *
 * Only layout 3 roots under a build that has released layout 3 open a store.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import type { DatabaseSync } from "node:sqlite";

import { createGuildStorage, durableGuildDir, knowledgeIndexesDir, LAYOUT_3_ACTIVATION, layout3Active, layout3InactiveReason, type GuildStorage, type LayoutActivation } from "../state";
import { publicationStatus } from "./publication-boundary";
import type { BasisRef } from "./publication";
import { compositeScore, resolveCompositeConfig, type CompositeConfig } from "./recall-score";
import { protectChunks, RECALL_INTEGRITY_DIRECTIVE, type RawRecallHit } from "./recall-protect";
import type { ChannelState } from "./source-basis";
import type {
  KnowledgeChannel,
  KnowledgeHit,
  KnowledgeIndexStatus,
  KnowledgeItemWithText,
  KnowledgeProposal,
  KnowledgeQuery,
  KnowledgeReceipt,
  KnowledgeResult,
  KnowledgeSourceRecord,
  KnowledgeStore,
  NeighborOptions,
  ScopeItem,
} from "./store-model";
import {
  acquireCurrent,
  acquireVerified,
  countSnapshots,
  readCurrent,
  readOutOfDate,
  type OpenSnapshot,
  type SnapshotFaults,
} from "./store-snapshot";
import { loadSqlite, type SqliteLoader } from "./store-sqlite";
import { renderWikiPage } from "./wiki-render";
import { candidatesDir, knowledgeSources, type KnowledgeSource, type SourceContext } from "./store-sources";

export class KnowledgeStoreInactiveError extends Error {
  constructor(detail: string) {
    super(`knowledge store unavailable: ${detail}`);
    this.name = "KnowledgeStoreInactiveError";
  }
}

export interface LocalStoreOptions {
  root: string;
  activation?: LayoutActivation;
  storage?: GuildStorage;
  sources?: readonly KnowledgeSource[];
  faults?: SnapshotFaults;
  loader?: SqliteLoader;
  /** Observes the source basis now, for graph freshness. Absent: graph rows are unknown. */
  observeGraphBasis?: () => BasisRef;
  now?: () => Date;
  /** Reclaim age passed to the reclamation pass after a publish. */
  reclaimAgeMs?: number;
  /** Composite ranking config; defaults to the root's settings, read per query. */
  composite?: CompositeConfig | null;
  /** Test seam: called after each source file's bytes are read. */
  onFileRead?: (absPath: string) => void;
}

const SENSITIVITY_ORDER = ["public", "internal", "confidential", "restricted"];
const rankOf = (s: string): number => {
  const i = SENSITIVITY_ORDER.indexOf(s);
  return i < 0 ? 1 : i;
};

/** Tokens of a free-text query, as FTS5 phrase terms. Empty when nothing is searchable. */
export function ftsMatchExpression(text: string): string {
  const tokens = [...new Set((text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).filter((t) => t.length > 1))].slice(0, 32);
  return tokens.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ");
}

interface ItemRow {
  id: string;
  kind: string;
  scope: string;
  tier: string;
  status: string;
  channel: string;
  source_path: string;
  source_sha256: string;
  title: string;
  frontmatter_text: string;
  supersedes: string;
  metadata: string;
}

function rowToItem(r: ItemRow): ScopeItem {
  return {
    id: r.id,
    kind: r.kind as ScopeItem["kind"],
    scope: r.scope as ScopeItem["scope"],
    tier: r.tier as ScopeItem["tier"],
    status: r.status as ScopeItem["status"],
    channel: r.channel as KnowledgeChannel,
    source_path: r.source_path,
    source_sha256: r.source_sha256,
    title: r.title,
    frontmatter_text: r.frontmatter_text,
    supersedes: JSON.parse(r.supersedes) as string[],
    metadata: JSON.parse(r.metadata) as ScopeItem["metadata"],
  };
}

interface Candidate {
  item: ScopeItem;
  eligible: boolean;
  reason: string;
  text: string;
  score: number;
  via?: string;
}

/** The query core: one code path for every recall against an open snapshot. */
export function querySnapshot(
  db: DatabaseSync,
  q: KnowledgeQuery,
  opts: { composite: CompositeConfig | null; freshness: (channel: KnowledgeChannel) => ChannelState; now: Date },
): KnowledgeHit[] {
  const limit = Math.max(1, Math.min(q.limit ?? 10, 200));
  const match = ftsMatchExpression(q.text);
  if (match === "") return [];
  const ceiling = rankOf((q.sensitivity_ceiling ?? "internal").toLowerCase());
  const rows = db
    .prepare(
      `SELECT c.item_id AS item_id, c.text AS text, bm25(chunks_fts) AS rank
         FROM chunks_fts JOIN chunks c ON c.chunk_sha256 = chunks_fts.chunk_sha256
        WHERE chunks_fts MATCH ? ORDER BY rank LIMIT 1000`,
    )
    .all(match) as Array<{ item_id: string; text: string; rank: number }>;
  const best = new Map<string, { text: string; rank: number }>();
  for (const r of rows) if (!best.has(r.item_id)) best.set(r.item_id, { text: r.text, rank: r.rank });

  const itemStmt = db.prepare("SELECT i.*, e.eligible AS eligible, e.reason AS reason FROM items i JOIN eligibility e ON e.item_id = i.id WHERE i.id = ?");
  const load = (id: string): { item: ScopeItem; eligible: boolean; reason: string } | null => {
    const row = itemStmt.get(id) as (ItemRow & { eligible: number; reason: string }) | undefined;
    return row ? { item: rowToItem(row), eligible: row.eligible === 1, reason: row.reason } : null;
  };
  const admitted = (c: { item: ScopeItem; eligible: boolean; reason: string }): boolean => {
    if (rankOf(c.item.metadata.sensitivity) > ceiling) return false;
    if (c.eligible) return true;
    return q.include_candidates === true && c.reason === "candidate";
  };
  const rescore = (relevance: number, item: ScopeItem): number => {
    if (!opts.composite) return relevance;
    const imp = item.metadata.importance ?? 3;
    const t = item.metadata.updated_at ? Date.parse(item.metadata.updated_at) : NaN;
    const age = Number.isFinite(t) ? opts.now.getTime() - t : 0;
    return compositeScore(relevance, imp, age, opts.composite.halfLifeDays);
  };

  const found: Candidate[] = [];
  for (const [id, b] of best) {
    const c = load(id);
    if (!c || !admitted(c)) continue;
    found.push({ ...c, text: b.text, score: rescore(-b.rank, c.item) });
  }

  // Graph expansion over live (untombstoned) edges.
  if (q.expand !== false) {
    const seen = new Set(found.map((f) => f.item.id));
    const edgeStmt = db.prepare("SELECT src, dst FROM edges WHERE tombstoned = 0 AND (src = ? OR dst = ?)");
    const firstChunk = db.prepare("SELECT text FROM chunks WHERE item_id = ? ORDER BY span_start LIMIT 1");
    const tops = [...found].filter((f) => f.eligible).sort((a, b) => b.score - a.score).slice(0, 5);
    for (const top of tops) {
      for (const e of edgeStmt.all(top.item.id, top.item.id) as Array<{ src: string; dst: string }>) {
        const other = e.src === top.item.id ? e.dst : e.src;
        if (seen.has(other)) continue;
        const c = load(other);
        if (!c || !c.eligible || !admitted(c)) continue;
        seen.add(other);
        const t = (firstChunk.get(other) as { text?: string } | undefined)?.text ?? c.item.title;
        found.push({ ...c, text: t, score: top.score * 0.5, via: top.item.id });
      }
    }
  }

  // Active first, candidates after every active item; then by score.
  found.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score || (a.item.id < b.item.id ? -1 : 1));
  const top = found.slice(0, limit);
  return protectHits(top, opts.freshness);
}

function protectHits(found: Candidate[], freshness: (channel: KnowledgeChannel) => ChannelState): KnowledgeHit[] {
  const raw = (c: Candidate): RawRecallHit => ({ source_path: c.item.source_path || c.item.id, content: `${c.item.frontmatter_text}${c.text}`, render: c.text });
  const out: KnowledgeHit[] = new Array(found.length);
  const graphIdx: number[] = [];
  const otherIdx: number[] = [];
  found.forEach((c, i) => (c.item.channel === "graph" || c.item.channel === "edges" ? graphIdx : otherIdx).push(i));
  const apply = (idx: number[], noOperator: boolean): void => {
    if (idx.length === 0) return;
    const res = protectChunks(idx.map((i) => raw(found[i]!)), { callerTool: "knowledgeStore", noOperator });
    idx.forEach((i, k) => {
      const c = found[i]!;
      const p = res.chunks[k]!;
      out[i] = {
        id: c.item.id,
        kind: c.item.kind,
        channel: c.item.channel,
        status: c.item.status,
        title: c.item.title,
        source_path: c.item.source_path,
        text: p.rendered,
        score: Math.round(c.score * 10000) / 10000,
        trust_tier: p.trust_tier,
        quarantined: p.quarantined,
        unapproved: c.reason === "candidate",
        freshness: freshness(c.item.channel),
        ...(c.via ? { via: c.via } : {}),
      };
    });
  };
  apply(otherIdx, false);
  apply(graphIdx, true);
  return out;
}

export class LocalKnowledgeStore implements KnowledgeStore {
  readonly root: string;
  readonly storage: GuildStorage;
  private readonly opts: LocalStoreOptions;

  constructor(opts: LocalStoreOptions) {
    const activation = opts.activation ?? LAYOUT_3_ACTIVATION;
    if (!layout3Active(opts.root, activation)) throw new KnowledgeStoreInactiveError(layout3InactiveReason(opts.root, activation));
    loadSqlite(opts.loader); // runtime-floor refusal before anything else
    this.root = opts.root;
    this.storage = opts.storage ?? createGuildStorage(opts.root);
    this.opts = opts;
  }

  private ctx(): SourceContext {
    return { root: this.root, storage: this.storage, scope: this.storage.project ? "project" : "workspace", onFileRead: this.opts.onFileRead };
  }

  private now(): Date {
    return this.opts.now ? this.opts.now() : new Date();
  }

  private composite(): CompositeConfig | null {
    if (this.opts.composite !== undefined) return this.opts.composite;
    return resolveCompositeConfig(this.root) ?? null;
  }

  /** The graph channel's state now: the K03 channel compared against the source tree. */
  graphState(): ChannelState {
    if (!this.opts.observeGraphBasis) return "unknown";
    try {
      const st = publicationStatus({ indexesDir: knowledgeIndexesDir(this.root), guildDir: durableGuildDir(this.root), observe: this.opts.observeGraphBasis });
      if (!st) return "unknown";
      return st.channels.find((c) => c.channel === "structural_graph")?.state ?? "unknown";
    } catch {
      return "unknown";
    }
  }

  /** Open the verified snapshot: the one whose key the inputs hash to now. */
  openVerified(): { snap: OpenSnapshot; manifest: Array<{ id: string; digest: string | null }> } {
    const { snap, set } = acquireVerified({ ctx: this.ctx(), sources: this.opts.sources ?? knowledgeSources(), faults: this.opts.faults, loader: this.opts.loader, reclaimAgeMs: this.opts.reclaimAgeMs });
    return { snap, manifest: set.manifest };
  }

  private sourceRecord(snap: OpenSnapshot, state: ChannelState): KnowledgeSourceRecord {
    const manifest = JSON.parse(snap.meta["manifest"] ?? "[]") as Array<{ id: string; digest: string | null }>;
    const digest = (id: string): string | null => manifest.find((m) => m.id === id)?.digest ?? null;
    return {
      kind: "local_snapshot",
      snapshot_key: snap.key,
      k03_generation: snap.meta["graph.k03_generation"] || null,
      publication_sha256: snap.meta["graph.publication_sha256"] || null,
      wiki_digest: digest("wiki"),
      memory_digest: digest("memory"),
      basis_state: state,
      cache_age_s: this.ageOf(snap),
      embed_model: null,
      vector_coverage: 0,
    };
  }

  private ageOf(snap: OpenSnapshot): number {
    const t = Date.parse(snap.built_at);
    return Number.isFinite(t) ? Math.max(0, Math.round((this.now().getTime() - t) / 1000)) : 0;
  }

  /** The synchronous query core every recall surface uses. */
  querySync(q: KnowledgeQuery): KnowledgeResult {
    if (q.hook) return this.hookQuery(q);
    const { snap } = this.openVerified();
    try {
      let graph: ChannelState | null = null;
      const freshness = (ch: KnowledgeChannel): ChannelState => (ch === "graph" ? (graph ??= this.graphState()) : "current_for_basis");
      const hits = querySnapshot(snap.db, q, { composite: this.composite(), freshness, now: this.now() });
      const state: ChannelState = hits.some((h) => h.channel === "graph") ? (graph ?? "unknown") : "current_for_basis";
      return {
        hits,
        snapshot_key: snap.key,
        verified: true,
        cache_age_s: this.ageOf(snap),
        directive: hits.some((h) => !h.quarantined && h.trust_tier !== "operator") ? RECALL_INTEGRITY_DIRECTIVE : null,
        sources: [this.sourceRecord(snap, state)],
      };
    } finally {
      snap.close();
    }
  }

  private hookQuery(q: KnowledgeQuery): KnowledgeResult {
    const snap = acquireCurrent(this.storage, { faults: this.opts.faults, loader: this.opts.loader });
    if (!snap) return { hits: [], snapshot_key: null, verified: false, cache_age_s: 0, directive: null, sources: [] };
    try {
      const hits = querySnapshot(snap.db, q, { composite: this.composite(), freshness: () => "pending", now: this.now() });
      return {
        hits,
        snapshot_key: snap.key,
        verified: false,
        cache_age_s: this.ageOf(snap),
        directive: hits.some((h) => !h.quarantined && h.trust_tier !== "operator") ? RECALL_INTEGRITY_DIRECTIVE : null,
        sources: [this.sourceRecord(snap, "pending")],
      };
    } finally {
      snap.close();
    }
  }

  async query(q: KnowledgeQuery): Promise<KnowledgeResult> {
    return this.querySync(q);
  }

  getSync(id: string): KnowledgeItemWithText | null {
    const { snap } = this.openVerified();
    try {
      const row = snap.db.prepare("SELECT * FROM items WHERE id = ?").get(id) as ItemRow | undefined;
      if (!row) return null;
      const item = rowToItem(row);
      const text = (snap.db.prepare("SELECT text FROM chunks WHERE item_id = ? ORDER BY span_start").all(id) as Array<{ text: string }>).map((r) => r.text).join("\n\n");
      const p = protectChunks([{ source_path: item.source_path || item.id, content: `${item.frontmatter_text}${text}`, render: text }], { callerTool: "knowledgeStore", noOperator: item.channel === "graph" }).chunks[0]!;
      return { ...item, text: p.rendered, trust_tier: p.trust_tier, quarantined: p.quarantined };
    } finally {
      snap.close();
    }
  }

  async get(id: string): Promise<KnowledgeItemWithText | null> {
    return this.getSync(id);
  }

  neighborsSync(id: string, opts: NeighborOptions = {}): ScopeItem[] {
    const { snap } = this.openVerified();
    try {
      const edges = snap.db.prepare("SELECT src, dst, type FROM edges WHERE tombstoned = 0 AND (src = ? OR dst = ?)").all(id, id) as Array<{ src: string; dst: string; type: string }>;
      const itemStmt = snap.db.prepare("SELECT * FROM items WHERE id = ?");
      const out = new Map<string, ScopeItem>();
      for (const e of edges) {
        if (opts.types && !opts.types.includes(e.type)) continue;
        const other = e.src === id ? e.dst : e.src;
        if (out.has(other)) continue;
        const row = itemStmt.get(other) as ItemRow | undefined;
        out.set(
          other,
          row
            ? rowToItem(row)
            : {
                id: other,
                kind: "source",
                scope: this.storage.project ? "project" : "workspace",
                tier: "derived",
                status: "active",
                supersedes: [],
                channel: "edges",
                source_path: other.replace(/^[a-z]+:/, ""),
                source_sha256: "",
                title: other,
                frontmatter_text: "",
                metadata: { applies_to: [], sensitivity: "internal", confidence: null, importance: null, author: null, updated_at: null, source_refs: [] },
              },
        );
      }
      return [...out.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
    } finally {
      snap.close();
    }
  }

  async neighbors(id: string, opts?: NeighborOptions): Promise<ScopeItem[]> {
    return this.neighborsSync(id, opts);
  }

  /** Write a candidate file. A query that asks for candidates finds it at once. */
  proposeSync(c: KnowledgeProposal): KnowledgeReceipt {
    const title = c.title.trim();
    if (title === "" || c.body.trim() === "") throw new Error("a proposal needs a title and a body");
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "proposal";
    const name = `${slug}-${crypto.randomBytes(4).toString("hex")}`;
    const dir = candidatesDir(this.root);
    fs.mkdirSync(dir, { recursive: true });
    const fm: Record<string, unknown> = {
      title,
      status: "candidate",
      kind: c.kind ?? "page",
      created_at: this.now().toISOString(),
      ...(c.author ? { author: c.author } : {}),
      ...(c.applies_to?.length ? { applies_to: c.applies_to } : {}),
      ...(c.supersedes?.length ? { supersedes: c.supersedes } : {}),
    };
    const file = path.join(dir, `${name}.md`);
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, renderWikiPage(fm, `# ${title}\n\n${c.body.trim()}\n`), { encoding: "utf8", flag: "wx" });
    fs.renameSync(tmp, file);
    return { id: `candidate:${name}`, path: path.relative(this.root, file).split(path.sep).join("/"), status: "candidate" };
  }

  async propose(c: KnowledgeProposal): Promise<KnowledgeReceipt> {
    return this.proposeSync(c);
  }

  statusSync(): KnowledgeIndexStatus {
    const cur = readCurrent(this.storage);
    const ood = readOutOfDate(this.storage);
    return {
      root: this.root,
      current: cur ? { snapshot_key: cur.snapshot_key, built_at: cur.built_at } : null,
      out_of_date: !!ood && (!cur || Date.parse(ood.at) >= Date.parse(cur.built_at)),
      snapshots: countSnapshots(this.storage),
      sources: cur ? cur.inputs : (this.opts.sources ?? knowledgeSources()).map((s) => ({ id: s.id, version: s.version, digest: null })),
    };
  }

  async status(): Promise<KnowledgeIndexStatus> {
    return this.statusSync();
  }
}

export function createLocalStore(opts: LocalStoreOptions): LocalKnowledgeStore {
  return new LocalKnowledgeStore(opts);
}

/** True when this root answers recall through the store. */
export function knowledgeStoreActive(root: string, activation: LayoutActivation = LAYOUT_3_ACTIVATION): boolean {
  return layout3Active(root, activation);
}
