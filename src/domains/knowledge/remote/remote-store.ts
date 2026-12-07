/**
 * The team store port (3.4.0 Remote stores). A RemoteStore holds published,
 * generation-qualified copies of each repo's knowledge, filled only by the CI
 * publisher from a clean default-branch checkout and read by sessions through
 * the composite store.
 *
 * Every row's physical key includes its generation, so a new generation never
 * overwrites a row of the old one. A repo's head names one generation; a reader
 * pins every repo's head once at the start of a query and uses those numbers for
 * every request it makes. The whole query runs under one deadline the client
 * enforces across all of its requests; the retention period a replaced
 * generation is kept for is at least ten times that deadline (the config
 * refuses less), so a pinned generation outlives every reader holding it.
 *
 * Every byte goes through the knowledge egress gate built from the
 * `remote_store` consent list: a destination with no consent is never contacted.
 */

import type { EgressFetch, KnowledgeEgressGate } from "../../security";
import type { RemoteStorePolicy } from "../../config";
import type { KnowledgeEdge } from "../model/store-model";

/** The layout of published rows; a head written under another value is skipped until republished. */
export const REMOTE_INDEX_SCHEMA = "guild.remote_rows.v1" as const;

export type RemoteProviderKind = "pgvector" | "qdrant";

/** Facts recorded with a generation when it is created. */
export interface GenerationMeta {
  commit: string;
  index_schema: string;
  chunker_version: string;
  /** `<provider>/<model>` of the vectors, or null when none were published. */
  embed_model: string | null;
  /** Vector length; null with no vectors. */
  dim: number | null;
  /** sha256 of the normalized origin URL the repo id was published from. */
  origin_hash: string;
}

export interface RemoteHead extends GenerationMeta {
  repo_id: string;
  generation: number;
  published_at: string;
}

export interface RemoteItemRow {
  item_id: string;
  kind: string;
  title: string;
  source_path: string;
  content_sha256: string;
  sensitivity: string;
  metadata: Record<string, unknown>;
}

export interface RemoteChunkRow {
  item_id: string;
  chunk_sha256: string;
  heading_path: string;
  span_start: number;
  text: string;
  vector: Float32Array | null;
}

export type RemoteEdgeRow = Pick<KnowledgeEdge, "from" | "to" | "type">;

/** One publish job's hold on a repo. Released by `release`, also on failure. */
export interface PublisherSession {
  readonly repo_id: string;
  head(): Promise<RemoteHead | null>;
  /** Allocate the next generation number and record it as being built. */
  begin(meta: GenerationMeta): Promise<number>;
  /**
   * Copy the chunks named (by item and chunk hash) from `from` into `generation`
   * on the server, vectors included, when `from` used `embed_model`. Returns the
   * keys copied (`<item_id>\0<chunk_sha256>`).
   */
  copyUnchanged(generation: number, from: RemoteHead, keys: readonly string[], embed_model: string | null): Promise<Set<string>>;
  write(generation: number, rows: { items: readonly RemoteItemRow[]; chunks: readonly RemoteChunkRow[]; edges: readonly RemoteEdgeRow[]; embed_model: string | null }): Promise<void>;
  /**
   * Make `generation` the head, only if the head is still `expected` (compare
   * and swap). A different head aborts with RemoteHeadMovedError.
   */
  switchHead(expected: RemoteHead | null, generation: number, meta: GenerationMeta): Promise<void>;
  /**
   * Remove generations that can no longer be read: ones never made head, and
   * replaced ones past the retention period. Returns the generations removed.
   */
  sweep(): Promise<number[]>;
  release(): Promise<void>;
}

export interface RemoteSearchRequest {
  /** Scrubbed by the store's gate before it leaves. */
  text: string;
  vector: Float32Array | null;
  /** The model that produced `vector`. */
  embed_model: string | null;
  limit: number;
}

export interface RemoteHit {
  repo_id: string;
  item_id: string;
  chunk_sha256: string;
  kind: string;
  title: string;
  source_path: string;
  sensitivity: string;
  text: string;
  score: number;
  generation: number;
  commit: string;
  published_at: string;
  retrieved_by: Array<"keyword" | "vector">;
}

export interface RemoteSearchResult {
  hits: RemoteHit[];
  /** The heads this query pinned, one per repo it read. */
  pinned: RemoteHead[];
  /** Repos read lexically only or skipped, and why. */
  degraded: string[];
  /** True when a generation disappeared mid-query and the query restarted from the heads. */
  restarted: boolean;
}

/** Test seams in the read path. */
export interface RemoteSearchFaults {
  /** Called once per attempt, after the heads are pinned and before any row is read. */
  afterPin?: (attempt: number) => Promise<void> | void;
}

export interface RemoteStore {
  readonly provider: RemoteProviderKind;
  /** `<provider>:<canonical destination>`. */
  readonly store_id: string;
  readonly namespace: string;
  /** Full-text search runs in the store. */
  readonly lexical: boolean;
  readonly gate: KnowledgeEgressGate;
  /** Create the service schema (tables, roles). Needs administrative credentials. */
  ensureSchema(): Promise<void>;
  openPublisher(repo_id: string): Promise<PublisherSession>;
  /** Every repo's head in the namespace. */
  heads(): Promise<RemoteHead[]>;
  /** Generations that exist for a repo, ascending. */
  generations(repo_id: string): Promise<number[]>;
  /** Item ids stored in one generation. */
  generationItems(repo_id: string, generation: number): Promise<string[]>;
  /** One query under the whole-query deadline. */
  search(req: RemoteSearchRequest, opts?: { faults?: RemoteSearchFaults }): Promise<RemoteSearchResult>;
  close(): Promise<void>;
}

export class RemoteStoreUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RemoteStoreUnavailableError";
  }
}

export class RemoteDeadlineError extends RemoteStoreUnavailableError {
  constructor(ms: number) {
    super(`team store query passed its ${ms} ms deadline and was abandoned`);
    this.name = "RemoteDeadlineError";
  }
}

export class RemoteHeadMovedError extends Error {
  constructor(repo: string, expected: number | null, found: number | null) {
    super(`head of ${repo} moved from generation ${expected ?? "none"} to ${found ?? "none"} during the publish; aborted without switching`);
    this.name = "RemoteHeadMovedError";
  }
}

export class RemotePublishBusyError extends Error {
  constructor(repo: string) {
    super(`another publish job holds the publisher lock for ${repo}`);
    this.name = "RemotePublishBusyError";
  }
}

/** A generation was removed while a query held it. */
export class RemoteGenerationGoneError extends Error {
  constructor(what: string) {
    super(`generation gone: ${what}`);
    this.name = "RemoteGenerationGoneError";
  }
}

/**
 * Run `fn` under one deadline. The signal aborts every request `fn` made; the
 * returned promise rejects at the deadline even if `fn` ignores the signal.
 */
export async function withDeadline<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctl.abort();
      reject(new RemoteDeadlineError(ms));
    }, ms);
  });
  try {
    return await Promise.race([fn(ctl.signal), expired]);
  } finally {
    clearTimeout(timer);
    ctl.abort();
  }
}

/** Throw when the signal has fired. */
export function checkAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new RemoteStoreUnavailableError("aborted");
}

export interface RemoteStoreConnectOptions {
  policy: RemoteStorePolicy;
  /** The role and credential; default: the policy's user and its credential_env. */
  user?: string;
  credential?: string;
  env?: NodeJS.ProcessEnv;
  /** The gate's HTTP transport (tests). */
  fetch?: EgressFetch;
}

export function remoteKey(item_id: string, chunk_sha256: string): string {
  return `${item_id}\0${chunk_sha256}`;
}

/** Reciprocal-rank constant shared with local fusion. */
export const REMOTE_RRF_K = 60;
