/**
 * The knowledge store model (3.4.0 Knowledge core): one item shape for wiki
 * pages, graph rows and memory, and the async store port every recall goes
 * through. The port is async so a remote store can sit behind it later; the
 * local store answers from an immutable SQLite snapshot.
 */

import type { ChannelState } from "../publish/source-basis";

/** Where a row came from. Protection and freshness are decided per channel. */
export type KnowledgeChannel = "wiki" | "graph" | "memory" | "candidate" | "edges" | "remote";

export type KnowledgeItemKind =
  | "rule"
  | "decision"
  | "concept"
  | "entity"
  | "context"
  | "pattern"
  | "research"
  | "glossary"
  | "source"
  | "code_symbol"
  | "lesson"
  | "run_summary"
  | "page";

export type KnowledgeItemStatus = "active" | "superseded" | "candidate";

export interface KnowledgeItemMetadata {
  applies_to: string[];
  /** public | internal | confidential | restricted; absent reads as internal. */
  sensitivity: string;
  confidence: string | null;
  /** 1–5; null when the page states none. */
  importance: number | null;
  author: string | null;
  updated_at: string | null;
  source_refs: string[];
}

/** One addressable piece of knowledge. `id` is source-derived and stable. */
export interface ScopeItem {
  id: string;
  kind: KnowledgeItemKind;
  scope: "workspace" | "project";
  tier: "curated" | "derived" | "memory";
  status: KnowledgeItemStatus;
  supersedes: string[];
  channel: KnowledgeChannel;
  /** Path relative to the root, POSIX. */
  source_path: string;
  source_sha256: string;
  title: string;
  /** The frontmatter block as written, for the trust-tier classifier. */
  frontmatter_text: string;
  metadata: KnowledgeItemMetadata;
}

/** A heading-bounded span of one item. */
export interface KnowledgeChunk {
  /** sha256(item_id, heading path, normalized text). */
  chunk_sha256: string;
  item_id: string;
  source_path: string;
  source_sha256: string;
  span_start: number;
  span_end: number;
  heading_path: string;
  text: string;
  chunker_version: string;
}

export interface KnowledgeEdge {
  from: string;
  to: string;
  type: string;
  channel: KnowledgeChannel;
  /** A tombstoned edge keeps its record and is never returned. */
  tombstoned: boolean;
}

export interface KnowledgeQuery {
  text: string;
  limit?: number;
  /** Also return candidate items, labelled unapproved and ranked after every active item. Off by default. */
  include_candidates?: boolean;
  /** Add the graph neighbours of the top hits (default true). */
  expand?: boolean;
  /** Highest sensitivity the caller may see (default internal). */
  sensitivity_ceiling?: string;
  /**
   * A hook caller: it does not verify. It answers from CURRENT and reports
   * pending (or unknown with no snapshot). `budget_ms` bounds the attempt.
   */
  hook?: { budget_ms: number };
}

export interface KnowledgeHit {
  id: string;
  kind: KnowledgeItemKind;
  channel: KnowledgeChannel;
  status: KnowledgeItemStatus;
  title: string;
  source_path: string;
  /** Protected text: trust-tier wrapped, or a quarantine marker. */
  text: string;
  score: number;
  trust_tier: "operator" | "trusted" | "untrusted";
  quarantined: boolean;
  /** True for a candidate: never usable as evidence for an acceptance. */
  unapproved: boolean;
  /** This row's own channel state. */
  freshness: ChannelState;
  /** Set when the hit came in by graph expansion. */
  via?: string;
  /** The candidate lists the hit was found in: keyword (full text), vector, graph. */
  retrieved_by?: Array<"keyword" | "vector" | "graph">;
  /** The root the hit came from (workspace composite results). */
  root?: string;
  root_label?: string;
  /** Set on a team-store hit: the repo and the commit it was published from. Never current for the local worktree. */
  remote?: RemoteHitOrigin;
}

export interface RemoteHitOrigin {
  store_id: string;
  repo_id: string;
  commit: string;
  published_at: string;
  generation: number;
}

/** One entry of the retrieval sources sidecar (`guild.retrieval_sources.v1`). */
export type KnowledgeSourceRecord = LocalSourceRecord | RemoteSourceRecord;

/** The team store's part of an answer: one record per repo read, or one saying it was unavailable. */
export interface RemoteSourceRecord {
  kind: "remote";
  store_id: string;
  repo_id: string | null;
  published_commit: string | null;
  remote_generation: number | null;
  available: boolean;
  /** Why the store was not used, or how this repo's rows were limited. */
  reason?: string | null;
  /** A generation vanished mid-query and the query restarted once from the heads. */
  restarted?: boolean;
  root?: string;
}

export interface LocalSourceRecord {
  kind: "local_snapshot";
  snapshot_key: string;
  k03_generation: string | null;
  publication_sha256: string | null;
  wiki_digest: string | null;
  memory_digest: string | null;
  basis_state: ChannelState;
  cache_age_s: number;
  /** The embedding model whose vectors were searched; null when none were. */
  embed_model: string | null;
  /** Fraction of the snapshot's chunks with a vector for that model. */
  vector_coverage: number;
  root?: string;
}

export interface KnowledgeResult {
  hits: KnowledgeHit[];
  snapshot_key: string | null;
  /** True only when the caller hashed the inputs and opened that key. */
  verified: boolean;
  /** Seconds since the snapshot answering this query was built. */
  cache_age_s: number;
  /** Integrity directive to place once before wrapped text; null when none is wrapped. */
  directive: string | null;
  sources: KnowledgeSourceRecord[];
  /** The backend that answered: hybrid only when vectors were searched and fused. */
  backend?: "bm25" | "hybrid";
  /** Set when hybrid was configured and keyword and graph results were served instead. */
  degraded_reason?: string | null;
}

export interface KnowledgeItemWithText extends ScopeItem {
  text: string;
  trust_tier: "operator" | "trusted" | "untrusted";
  quarantined: boolean;
}

export interface KnowledgeProposal {
  title: string;
  body: string;
  kind?: KnowledgeItemKind;
  applies_to?: string[];
  supersedes?: string[];
  author?: string;
}

export interface KnowledgeReceipt {
  id: string;
  /** Root-relative path of the candidate file. */
  path: string;
  status: "candidate";
}

export interface KnowledgeIndexStatus {
  root: string;
  current: { snapshot_key: string; built_at: string } | null;
  /** The after-edit refresh marked the snapshot out of date after CURRENT was built. */
  out_of_date: boolean;
  snapshots: number;
  sources: Array<{ id: string; version: string; digest: string | null }>;
}

export interface NeighborOptions {
  types?: string[];
}

export interface KnowledgeStore {
  query(q: KnowledgeQuery): Promise<KnowledgeResult>;
  get(id: string): Promise<KnowledgeItemWithText | null>;
  neighbors(id: string, opts?: NeighborOptions): Promise<ScopeItem[]>;
  propose(candidate: KnowledgeProposal): Promise<KnowledgeReceipt>;
  status(): Promise<KnowledgeIndexStatus>;
}

/**
 * Critical acceptance: only a verified answer whose every row is
 * current_for_basis, with no candidate in it, may be used.
 */
export function admitKnowledgeForCritical(result: KnowledgeResult): boolean {
  if (!result.verified) return false;
  return result.hits.every((h) => h.freshness === "current_for_basis" && !h.unapproved);
}
