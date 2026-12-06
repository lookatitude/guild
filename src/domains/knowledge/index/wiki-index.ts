/**
 * wiki-index.ts — keyword search over this root's wiki, ranked in memory (R29 / R77 / KTD67).
 *
 * Nothing is persisted. Layout 3 roots answer from the knowledge store; a layout 2
 * root, and the guild-memory server on one, scan the markdown and rank it here on
 * each call. One ranker (`rankWikiDocuments`) serves both callers.
 *
 *   1. The GLOSSARY IS IN IT (KTD70). It is a wiki page, so it is ranked like one.
 *   2. `recall.backend: hybrid` RERANKS, and FAILS OPEN (R77). A missing embedding
 *      model or a reranker that throws returns the BM25 order rather than an error.
 *      Hybrid can only reorder what BM25 found; it cannot add a document.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { bm25Score, tokenize } from "./bm25";
import { createGuildStorage, type GuildStorage } from "../../state";

export type RecallBackend = "bm25" | "hybrid";

export interface IndexOptions {
  cwd?: string;
  storage?: GuildStorage;
}

function storageFor(opts: IndexOptions): GuildStorage {
  return opts.storage ?? createGuildStorage(opts.cwd ?? process.cwd());
}

function wikiRoot(storage: GuildStorage): string | null {
  const scope = storage.project ?? storage.workspace;
  return scope ? scope.knowledge() : null;
}

function listMarkdown(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, prefix: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const rel = prefix === "" ? e.name : `${prefix}/${e.name}`;
      if (e.isDirectory()) {
        // `_archive` is preserved history, explicitly non-canonical; ranking it
        // would let a superseded page outrank the page that superseded it.
        if (e.name === "_archive" || e.name === "node_modules") continue;
        walk(path.join(dir, e.name), rel);
      } else if (e.name.endsWith(".md")) {
        out.push(rel);
      }
    }
  };
  walk(root, "");
  return out.sort();
}

function titleOf(rel: string, body: string): string {
  const h = /^#\s+(.+)$/m.exec(body);
  return h ? h[1].trim() : path.basename(rel, ".md");
}

/** A page as the ranker sees it: its wiki-relative path, title and body. */
interface RankableWikiDoc {
  rel: string;
  title: string;
  body: string;
}

/**
 * The one wiki ranker. BM25 over title (weighted twice) plus body, scores at or
 * above `minScore`, best first, ties by path.
 */
export function rankWikiDocuments<T extends { rel: string; title: string; body: string }>(
  docs: readonly T[],
  query: string,
  opts: { limit: number; minScore?: number },
): { doc: T; score: number }[] {
  const qTokens = tokenize(String(query ?? ""));
  if (qTokens.length === 0) return [];
  const scores = bm25Score(qTokens, docs.map((d) => ({ tokens: tokenize(`${d.title}\n${d.title}\n${d.body}`) })));
  const min = opts.minScore ?? 0;
  return docs
    .map((doc, i) => ({ doc, score: scores[i] ?? 0 }))
    .filter((h) => h.score > 0 && h.score >= min)
    .sort((a, b) => b.score - a.score || a.doc.rel.localeCompare(b.doc.rel))
    .slice(0, opts.limit);
}

function readWikiDocs(root: string): RankableWikiDoc[] {
  const docs: RankableWikiDoc[] = [];
  for (const rel of listMarkdown(root)) {
    let body: string;
    try {
      body = fs.readFileSync(path.join(root, rel), "utf8");
    } catch {
      continue;
    }
    docs.push({ rel, title: titleOf(rel, body), body });
  }
  return docs;
}

export interface SearchHit {
  rel: string;
  title: string;
  score: number;
}

export interface SearchResult {
  hits: SearchHit[];
  /** The backend that actually produced this order. */
  backend: RecallBackend;
  /** Set when `hybrid` was asked for and BM25 order was served instead. */
  degraded_reason?: string;
  /** Always false: nothing is built or persisted. Kept for the result shape. */
  built_index: boolean;
}

/** Optional reranker. Returning anything unusable is a fail-open, not an error. */
export type Reranker = (query: string, hits: readonly SearchHit[]) => SearchHit[] | null | undefined;

export interface SearchOptions extends IndexOptions {
  backend?: RecallBackend;
  max_hits?: number;
  min_score?: number;
  /** Injected in tests; in production this is the embedding-cache reranker. */
  reranker?: Reranker;
}

export const DEFAULT_MAX_HITS = 8;
export const DEFAULT_MIN_SCORE = 0.1;

/** Search the wiki: read the pages, rank them in memory. */
export function searchWiki(query: string, opts: SearchOptions = {}): SearchResult {
  const storage = storageFor(opts);
  const root = wikiRoot(storage);
  const docs = root && fs.existsSync(root) ? readWikiDocs(root) : [];
  const bm25Hits: SearchHit[] = rankWikiDocuments(docs, query, {
    limit: opts.max_hits ?? DEFAULT_MAX_HITS,
    minScore: opts.min_score ?? DEFAULT_MIN_SCORE,
  }).map(({ doc, score }) => ({ rel: doc.rel, title: doc.title, score }));
  const built = false;

  if ((opts.backend ?? "bm25") !== "hybrid") {
    return { hits: bm25Hits, backend: "bm25", built_index: built };
  }

  // ── hybrid: rerank in cache, fail OPEN to the BM25 order (R77) ──────────────
  const failOpen = (reason: string): SearchResult => ({
    hits: bm25Hits,
    backend: "bm25",
    degraded_reason: reason,
    built_index: built,
  });
  if (!opts.reranker) return failOpen("no embedding model available; served BM25");
  let reranked: SearchHit[] | null | undefined;
  try {
    reranked = opts.reranker(String(query ?? ""), bm25Hits);
  } catch (err) {
    return failOpen(`reranker threw (${(err as Error).message}); served BM25`);
  }
  if (!Array.isArray(reranked) || reranked.length === 0) {
    return failOpen("reranker returned no order; served BM25");
  }
  // A reranker may only REORDER. Anything it invented is dropped, so a broken
  // embedding cache can never inject a document BM25 did not find.
  const allowed = new Set(bm25Hits.map((h) => h.rel));
  const kept = reranked.filter((h) => h && allowed.has(h.rel));
  if (kept.length === 0) return failOpen("reranker returned no known documents; served BM25");
  return { hits: kept, backend: "hybrid", built_index: built };
}
