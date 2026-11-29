/**
 * src/domains/knowledge/recall.ts
 *
 * D-RECALL (Wave-3 security) — single config-aware protected recall entry.
 *
 * `recall(query, opts)` picks the recall mechanism from config and routes ALL
 * hits through protectChunks (recall-protect.ts) before returning.
 * No raw recall output ever reaches the caller.
 *
 * Routing:
 *   WIKI (waterfall — first returning branch wins):
 *     A. SQLite FTS (wiki-recall.ts):
 *          `index.enabled=true` AND file count > `wiki_file_threshold`.
 *          Returns null when below threshold or disabled → fall through.
 *     B. File-BM25 (src/runtime/mcp/guild-memory/bm25.ts):
 *          Direct in-process BM25 over .guild/wiki/ recursively (*.md files).
 *          k1=1.5/b=0.75 — same parameters as guild-memory's MCP search path.
 *          Returns null when no wiki files match query terms → fall through.
 *     C. fsScan (fs-scanner.ts):
 *          Last-resort fallback. Always returns (may be empty array).
 *   KG (additive — always appended when the recall projection exists):
 *     D. kg-query (knowledge-recall.json projection):
 *          Ranks nodes from .guild/indexes/knowledge-recall.json — the
 *          recall-optimised projection written by learn/write-knowledge-links.ts —
 *          via the SHARED rankKgNodes pipeline (importance + confidence +
 *          topic-proximity), identical to the kg-query CLI. NOT a raw 2-hop walk
 *          over knowledge-graph.json.
 *          KG nodes are ALWAYS classified untrusted (DEFAULT-DENY; not wiki operator paths).
 *          Returns null when the projection file is absent or no matching nodes.
 *   STRUCTURAL (branch E — model-free graph routing, runs BEFORE the wiki sweep):
 *     E. graph-query (knowledge-graph.json):
 *          A deterministic classifier maps structural-intent queries
 *          (callers/callees/imports/dead-code/impact) to the committed graph-query
 *          lib over the FROZEN .guild/indexes/knowledge-graph.json. Returns null for
 *          non-structural queries (the common case). See structuralBranch below.
 *
 * Structural (E) + Wiki (A/B/C) + KG (D) results are combined into a single
 * protected chunks[]. If >1 channel contributes: source = "combined"; if only
 * one: source = that branch's id.
 *
 * Bundle invariant: every chunk in `chunks[]` is [QUARANTINED] /
 *   <guild:recall trust_tier="…"> / operator-unwrapped — NEVER raw.
 *
 * Federation: recall.ts is per-root. Pass `--cwd <sub-guild-root>` to target
 * any sub-guild root — context-assemble loops recall.ts per registered root.
 *
 * Skills wire context-assemble at this module. guild-memory MCP stays registered
 * for the model's ad-hoc queries but is OUT of the deterministic bundle-recall path.
 *
 * Usage (library):
 *   import { recall } from './recall'
 *   const { chunks, directive, source } = recall("authentication configure", { cwd })
 *
 * CLI:
 *   npx tsx scripts/lib/recall.ts --query "authentication" --cwd /repo
 *     [--category decisions] [--limit 10] [--run-id <id> [--run-dir <dir>]]
 *   stdout: { chunks: ProtectedChunk[], directive: string | null, source }
 *   Exit 0 on success; 1 on missing --query.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";

import { DEFAULT_INDEX_BLOCK, resolveMainRepoRoot, type IndexBlock } from "../state";
import { wikiRecall, isIdentifierAwareQuery } from "./wiki-recall";
import { fsScan } from "./fs-scanner";
import { supersededWikiPages } from "./wiki-supersede";
import { protectChunks, type ProtectedChunk } from "./recall-protect";
import { tokenizeIdentifierAware } from "../kernel";
import { bm25Score, tokenize } from "./bm25";
import { rankKgNodes } from "./graph-scoring";
import type { GraphEdge, GraphNode } from "./knowledge-graph-contract";
// G7 structural channel: reuse the COMMITTED model-free graph-query lib (G3) —
// kgTrace/kgNeighbors/kgDeadCode read the FROZEN knowledge-graph.json with
// per-node file:line provenance + trust tiering. Same cross-module import shape
// docs-sync/workflows already uses for scripts/learn/lib/*.
import { kgDeadCode, kgNeighbors, kgTrace, resolveEntryPointConfig } from "./graph-query";
import type { Direction as StructuralDirection, EvidenceNode, GraphView as StructuralGraphView } from "./graph-query";
import type { KnowledgeLinksDoc } from "./knowledge-links-contract";
import { ingestImportanceScore, resolveRecallImportance, wikiPageCategory } from "./ingest-importance";
// R-TRACE (Wave 6): additive trace emit — NEVER changes return value
import { emitTraceEvent } from "../telemetry";
import { makeAnalysisTraceEvent, makeRecallEvent, makeRecallDecisionEvent } from "../telemetry";
import { durableGuildDir, knowledgeIndexReadPath, knowledgeIndexesReadDir } from "../state";
import { phaseStartRecall } from "./phase-start";
import { scrubTraceText } from "../telemetry";
import { ephemeralQueryKey, keyedQueryDigest, recallQueryKey } from "./query-key";
import {
  instrumentRetrieval,
  readRetrievalLedger,
  recordKnowledgeUse,
  type ConsumerKind,
  type RetrievalContext,
  type RetrievalItem,
  type RetrievalStatus,
  type UseCapture,
} from "./retrieval-ledger";

// Re-export so existing importers (`recall.ts` was the original home of the scorer)
// keep resolving `ingestImportanceScore` from here; canonical impl now in ingest-importance.ts.
export { ingestImportanceScore };
/** K05: the verified ledger reader is public; its writer stays internal to this domain. */
export { readRetrievalLedger };

/** Default recency half-life (days) for composite recall when none is supplied. */
export const DEFAULT_RECALL_HALF_LIFE_DAYS = 90;

// ── Public types ──────────────────────────────────────────────────────────────

export type RecallSource =
  | "sqlite"
  | "file-bm25"
  | "fs-scan"
  | "kg-query"
  | "structural"
  | "combined"
  // DE-4: emitted by the CLI's gate-disabled full-read path (models.recallBeforeRead=false).
  | "disabled";

export interface RecallResult {
  /** Protected chunks — each passed through protectChunks on every branch. */
  chunks: ProtectedChunk[];
  /**
   * Integrity directive to prepend before all recall content when ≥1 wrapped
   * chunk exists; null when all chunks are operator-tier or no chunks returned.
   */
  directive: string | null;
  /** Which recall mechanism(s) were used — informational (telemetry / logging). */
  source: RecallSource;
  /**
   * G10: top raw relevance score of the winning branch (branch-native scale).
   * Informational — surfaced for recall-quality telemetry / threshold tuning.
   * Undefined when the branch does not expose a numeric score (sqlite/fs-scan).
   */
  topScore?: number;
  /**
   * DE-4: present (and `false`) ONLY on the CLI's gate-disabled output, when
   * `models.recallBeforeRead` is `false`. Signals the consumer to fall back to the
   * prior full-read assembly (no recall-before-read skip). Absent on the normal
   * recall path (gate on, the default).
   */
  recallBeforeRead?: boolean;
  /** K05: the retrieval record this call wrote; absent when no run is known or capture failed. */
  retrieval?: { query_id: string; use_capture: UseCapture; status: RetrievalStatus; generation: string | null };
}

export interface RecallOpts {
  /** Absolute path to the consuming repo root (where .guild/ lives). */
  cwd: string;
  /**
   * Scope wiki recall to a specific category (e.g. "decisions", "context").
   * When absent, all wiki files are candidates.
   * Has no effect on the KG branch (KG is always searched unscoped).
   */
  category?: string;
  /** Maximum number of chunks per mechanism (default 10). */
  limit?: number;
  /** Run directory for quarantine event emission. Derived from cwd+runId if absent. */
  runDir?: string;
  /** Run ID for quarantine event emission. Events not written when absent. */
  runId?: string;
  /**
   * TEST SEAM: override index config fields (merged over DEFAULT_INDEX_BLOCK).
   *   { enabled: false }                 → bypasses sqlite, goes to file-BM25/fsScan
   *   { enabled: true, wiki_file_threshold: 1 } → triggers sqlite at 2+ files
   */
  _indexConfig?: Partial<IndexBlock>;
  /**
   * TEST SEAM: disable the file-BM25 branch (branch B), forcing fsScan fallback.
   * Use ONLY in tests that specifically need to exercise the fsScan code path.
   */
  _bm25Disabled?: boolean;
  /**
   * TEST SEAM: disable the KG branch (branch D), so KG nodes are never appended.
   * Use in tests that verify wiki-only results and don't want KG interference.
   */
  _kgDisabled?: boolean;
  /**
   * Composite recall scoring + importance gate (items 6/7, docs/v2/knowledge-memory.html §Recall).
   * Absent → shipped BM25-only ranking (byte-identical default). Present →
   * wiki ranking becomes `relevance(BM25) × recency(exp-decay) × importance(1–5)`
   * and pages scoring below `importanceGate` are filtered from routine recall.
   * Resolved from `models.compositeRecall` + `models.importanceGate` by the CLI.
   */
  composite?: CompositeConfig;
  /**
   * G10: the `recallScoreThreshold` in effect (read-skip threshold). Drives the
   * recall-decision telemetry's `read_skip_fired` (top_score >= threshold). The
   * pure path defaults to 0.4 (config default); the CLI resolves it from
   * `models.recallScoreThreshold`.
   */
  recallScoreThreshold?: number;
  /**
   * G10: downstream lane outcome hook for the recall-decision event. Defaults to
   * "unknown" — a caller that knows whether the recall helped its lane can pass
   * "success"/"failure" so recall-stats can compute precision.
   */
  laneOutcome?: "success" | "failure" | "unknown";
  /**
   * K05: how this call's retrieval record is labelled. Recorded only when a run
   * is known (runDir or runId). Default: entry `recall_api`, use capture supported.
   */
  /** Internal (K05): receives the sha256 of the recall export bytes the KG branch read. */
  _onRecallExportRead?: (sha256: string) => void;
  retrieval?: Partial<Pick<RetrievalContext, "entry_point" | "use_capture" | "identity" | "query_id" | "capture_preview" | "private_literals" | "clock" | "launch_path">>;
}

/** G10: default read-skip threshold (mirrors config-defaults models.recallScoreThreshold). */
export const DEFAULT_RECALL_SCORE_THRESHOLD = 0.4;

// ── Composite recall scoring (docs/v2/knowledge-memory.html §Recall scoring) ──

/** Config for the composite recall re-ranker + importance gate. */
export interface CompositeConfig {
  /** 1–5 floor; wiki pages scoring below this are dropped from routine recall. */
  importanceGate: number;
  /** Recency exponential-decay half-life in days. */
  halfLifeDays: number;
  /** TEST SEAM: fixed "now" in ms for deterministic recency. Defaults to Date.now(). */
  nowMs?: number;
}

/** Exponential recency decay in (0,1]: 1.0 at age 0, 0.5 at one half-life. */
export function recencyDecay(ageMs: number, halfLifeDays: number): number {
  if (!(halfLifeDays > 0)) return 1;
  const ageDays = Math.max(0, ageMs) / 86_400_000;
  return Math.pow(0.5, ageDays / halfLifeDays);
}

/** Composite recall score = relevance(BM25) × recency × (importance/5). */
export function compositeScore(
  relevance: number,
  importance1to5: number,
  ageMs: number,
  halfLifeDays: number,
): number {
  return relevance * recencyDecay(ageMs, halfLifeDays) * (importance1to5 / 5);
}

/**
 * Resolve the composite-recall config from settings (`models.compositeRecall` +
 * `models.importanceGate`) for a cwd. Returns the `CompositeConfig` when composite
 * recall is enabled (the default), or `undefined` when disabled / settings are
 * unreadable (→ legacy BM25-only ranking). Kept OUT of the pure `recall()` fn so
 * the pure path never loads the settings resolver — both the CLI and the
 * host-adapter memory path call this so the config-driven default takes effect
 * on every recall surface, not just the CLI.
 */
export function resolveCompositeConfig(cwd: string): CompositeConfig | undefined {
  try {
    // Lazy require so the pure library path never loads the settings resolver.
    const { resolveSettings } = require("../config") as typeof import("../config");
    const models = (resolveSettings({ cwd }).config as {
      models?: { compositeRecall?: boolean; importanceGate?: number };
    }).models;
    if (models?.compositeRecall) {
      return { importanceGate: models.importanceGate ?? 3, halfLifeDays: DEFAULT_RECALL_HALF_LIFE_DAYS };
    }
  } catch { /* settings unreadable → BM25-only default */ }
  return undefined;
}

/**
 * G10: resolve `models.recallScoreThreshold` from settings for a cwd, falling
 * back to DEFAULT_RECALL_SCORE_THRESHOLD when unset/unreadable. Kept out of the
 * pure recall() path (which takes the value via opts) so the library never loads
 * the settings resolver.
 */
export function resolveRecallScoreThreshold(cwd: string): number {
  try {
    // Lazy require so the pure library path never loads the settings resolver.
    const { resolveSettings } = require("../config") as typeof import("../config");
    const models = (resolveSettings({ cwd }).config as {
      models?: { recallScoreThreshold?: number };
    }).models;
    if (typeof models?.recallScoreThreshold === "number" && models.recallScoreThreshold >= 0) {
      return models.recallScoreThreshold;
    }
  } catch { /* settings unreadable → default */ }
  return DEFAULT_RECALL_SCORE_THRESHOLD;
}

/**
 * DE-4: resolve `models.recallBeforeRead` from settings for a cwd. The canonical
 * contract (docs/v2/dispatch-execution.html, context-assemble/SKILL.md) is: the recall-before-read rule
 * is GATED by this key (default `true`); when `false`, the consumer falls back to
 * the prior full-read assembly. Kept out of the pure recall() path (which never
 * loads the settings resolver) — the CLI reads it and short-circuits to the
 * full-read path so an operator who sets `false` actually gets the documented
 * fallback. Defaults to `true` (gate on) when unset/unreadable.
 */
export function resolveRecallBeforeRead(cwd: string): boolean {
  try {
    // Lazy require so the pure library path never loads the settings resolver.
    const { resolveSettings } = require("../config") as typeof import("../config");
    const models = (resolveSettings({ cwd }).config as {
      models?: { recallBeforeRead?: boolean };
    }).models;
    if (typeof models?.recallBeforeRead === "boolean") {
      return models.recallBeforeRead;
    }
  } catch { /* settings unreadable → default on */ }
  return true;
}

/**
 * G10: stable, privacy-preserving query key — sha256[:16] of the full query.
 * The raw query is never logged; recall-stats groups by this hash.
 */
export function hashQuery(query: string): string {
  return crypto.createHash("sha256").update(query).digest("hex").slice(0, 16);
}


/**
 * Rank scored wiki docs. Default (no composite): BM25 desc, score>0, capped.
 * Composite: re-rank by `compositeScore` and drop pages whose 1–5 importance is
 * below the gate (lower pages stay reachable by an explicit category query).
 */
function rankWikiDocs(
  docs: { path: string; content: string; score: number }[],
  wikiBase: string,
  limit: number,
  composite: CompositeConfig | undefined,
): { path: string; content: string }[] {
  const scoring = docs.filter((d) => d.score > 0);
  if (!composite) {
    return scoring.sort((a, b) => b.score - a.score).slice(0, limit);
  }
  const now = composite.nowMs ?? Date.now();
  return scoring
    .map((d) => {
      // Prefer the persisted write-time `recall_importance:` score; fall back to the
      // category-derived value for an un-stamped page (byte-identical to pre-lane behavior).
      const importance = resolveRecallImportance(d.content, wikiPageCategory(d.path, wikiBase));
      let ageMs = 0;
      try { ageMs = now - fs.statSync(d.path).mtimeMs; } catch { /* unstattable → age 0 */ }
      return { d, importance, comp: compositeScore(d.score, importance, ageMs, composite.halfLifeDays) };
    })
    .filter((x) => x.importance >= composite.importanceGate)
    .sort((a, b) => b.comp - a.comp)
    .slice(0, limit)
    .map((x) => x.d);
}

// ── Internal: recursive .md file walker ──────────────────────────────────────

function walkMdFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const result: string[] = [];
  const stack: string[] = [dir];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && ent.name.endsWith(".md")) {
        result.push(full);
      }
    }
  }
  return result;
}

// ── Internal: KG node scorer ─────────────────────────────────────────────────
//
// G15: the KG branch now ranks via the SHARED `rankKgNodes` pipeline from
// src/domains/knowledge/graph-scoring.ts — the SAME ranking kg-query.ts
// uses (scoreNode importance+confidence + topic-proximity, then score-desc/id-asc).
// This closes the bundle-vs-CLI scoring drift (goals.md §2.2): an agent now gets
// identical KG recall ordering through the context bundle and the CLI. Previously
// this branch ranked on flat termMatchScore + id tiebreak, silently worse.

// ── Branch A: SQLite FTS (wiki-recall.ts) ─────────────────────────────────────
//
// wikiRecall already calls protectChunks internally (D-RECALL Wave-3 refactor).
// WikiChunk fields (path, text) are mapped to ProtectedChunk (source_path, rendered).
// Returns null when below threshold or disabled → fall through.

function sqliteBranch(
  query: string,
  cwd: string,
  indexConfig: IndexBlock,
  limit: number,
  runDir?: string,
  runId?: string,
): RecallResult | null {
  const runCtx = runDir && runId ? { runDir, runId } : {};
  const result = wikiRecall(query, cwd, indexConfig, { limit, ...runCtx });
  if (!result) return null;

  // WikiChunk is ProtectedChunk with renamed fields (backward-compat wrapper).
  const chunks: ProtectedChunk[] = result.chunks.map((c) => ({
    source_path: c.path,
    rendered: c.text,
    trust_tier: c.trust_tier,
    quarantined: c.quarantined,
  }));
  return { source: "sqlite", chunks, directive: result.directive };
}

// ── Branch B: File-BM25 (src/runtime/mcp/guild-memory/bm25.ts) ───────────────
//
// Direct in-process BM25 over .guild/wiki/<category?>/**/*.md.
// k1=1.5/b=0.75 — identical to guild-memory's search path.
// Returns null when no docs score >0 (fall through to fsScan).

function fileBm25Branch(
  query: string,
  cwd: string,
  category: string | undefined,
  limit: number,
  runDir?: string,
  runId?: string,
  composite?: CompositeConfig,
): RecallResult | null {
  const wikiBase = path.join(durableGuildDir(cwd), "wiki");
  const scanDir = category ? path.join(wikiBase, category) : wikiBase;

  // G12 R6: superseded pages never reach scoring, so they neither surface nor
  // take a limit slot.
  const superseded = supersededWikiPages(wikiBase);
  const files = walkMdFiles(scanDir).filter((f) => !superseded.has(f));
  if (files.length === 0) return null;

  // G7: identifier-aware tokenizer (camel/snake) on BOTH query and document side,
  // so `process_order` matches `processOrder`/`ProcessOrder`. Strict super-set of
  // `tokenize` — identical for plain prose, so existing wiki ranking is unchanged.
  const queryTokens = tokenizeIdentifierAware(query);
  if (queryTokens.length === 0) return null;

  // Read and tokenize all files
  const docs = files.map((f) => {
    let content = "";
    try { content = fs.readFileSync(f, "utf8"); } catch { /* unreadable: keep empty */ }
    return { path: f, content, tokens: tokenizeIdentifierAware(content) };
  });

  const scores = bm25Score(queryTokens, docs);
  // G10: top raw BM25 score (pre-rank) — the winning branch's relevance signal.
  const topScore = scores.length ? Math.max(0, ...scores) : 0;

  // BM25 desc by default; composite re-rank + importance gate when configured.
  const ranked = rankWikiDocs(
    docs.map((d, i) => ({ path: d.path, content: d.content, score: scores[i] ?? 0 })),
    wikiBase,
    limit,
    composite,
  );

  if (ranked.length === 0) return null;

  const rawHits = ranked.map((d) => ({
    source_path: path.relative(cwd, d.path),
    content: d.content,
  }));

  const { chunks, directive } = protectChunks(rawHits, {
    runDir,
    runId,
    callerTool: "recall:file-bm25",
  });
  return { source: "file-bm25", chunks, directive, topScore };
}

// ── Branch C: fsScan → protectChunks ─────────────────────────────────────────
//
// Last-resort fallback. Uses fs-scanner.ts (FDC-13 degraded-path reader) to get
// TF-ranked hits, then re-reads full file content for each hit (so parseFrontmatter
// can classify trust tier from frontmatter — the snippet alone is not enough).
// All hits feed through protectChunks — bundle invariant holds.

function fsScanBranch(
  query: string,
  cwd: string,
  category: string | undefined,
  limit: number,
  runDir?: string,
  runId?: string,
): RecallResult {
  // Scope the scan to .guild/wiki/<category> if given, else .guild/wiki entirely.
  const scanDirs = category ? [`wiki/${category}`] : ["wiki"];
  const scanResult = fsScan(query, cwd, {
    dirs: scanDirs,
    limit,
    extensions: [".md"],
  });

  if (!scanResult || scanResult.hits.length === 0) {
    return { source: "fs-scan", chunks: [], directive: null };
  }

  // Re-read each file for full content (needed for frontmatter + trust classification).
  // FsScanHit.path is absolute — convert to relative for source_path.
  const rawHits = scanResult.hits.map((hit) => {
    const absPath = hit.path;
    const relPath = path.relative(cwd, absPath);
    let content: string;
    try {
      content = fs.readFileSync(absPath, "utf8");
    } catch {
      // Unreadable after scan — use snippet as fallback (classifyTrustTier → untrusted).
      content = hit.snippet;
    }
    return { source_path: relPath, content };
  });

  const { chunks, directive } = protectChunks(rawHits, {
    runDir,
    runId,
    callerTool: "recall:fs-scan",
  });
  return { source: "fs-scan", chunks, directive };
}

// ── Branch D: kg-query (knowledge-recall.json projection) ────────────────────
//
// METRIC 6 (DECISION=B): reads .guild/indexes/knowledge-recall.json — the
// recall-OPTIMISED projection written by learn/write-knowledge-links.ts.
// G15: this branch ranks the projection nodes via the shared rankKgNodes pipeline
// (importance + confidence + topic-proximity) — identical to the kg-query CLI.
//
// Falls back gracefully when the projection file is absent: returns null (same
// behaviour as the previous absent-graph path). Never throws.
//
// KG nodes are ALWAYS classified untrusted (DEFAULT-DENY). The node "content"
// is a deterministic markdown summary — not a raw file, so no operator-path
// allowlist match is possible. The probe still runs on each node (injection guard).
//
// This branch is ADDITIVE — it appends to whatever the wiki branch returned.
// Returns null when the projection file is absent or no nodes match the query.

function kgQueryBranch(
  query: string,
  cwd: string,
  limit: number,
  runDir?: string,
  runId?: string,
  category?: string,
  onExportRead?: (sha256: string) => void,
): RecallResult | null {
  // METRIC 6: read the recall projection, not the raw knowledge-graph
  const projPath = knowledgeIndexReadPath(cwd, "knowledge-recall.json");
  if (!fs.existsSync(projPath)) return null;

  let proj: KnowledgeLinksDoc | null = null;
  try {
    const bytes = fs.readFileSync(projPath);
    // K05: the exact bytes this query read bind its retrieval record to a generation.
    try {
      onExportRead?.(`sha256:${crypto.createHash("sha256").update(bytes).digest("hex")}`);
    } catch {
      /* telemetry never changes the KG result */
    }
    proj = JSON.parse(bytes.toString("utf8")) as KnowledgeLinksDoc;
  } catch {
    return null;
  }

  if (!Array.isArray(proj?.nodes) || proj.nodes.length === 0) return null;

  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  // G7 scope honoring: when a category is requested, exclude out-of-scope KG nodes
  // BEFORE ranking (category field OR source-path segment), so a scoped query never
  // leaks an out-of-scope node. No category → all nodes (unchanged default).
  const allNodes = proj.nodes as unknown as GraphNode[];
  const scopedNodes = category
    ? allNodes.filter((n) => nodeInScope(category, n.category, n.source_refs))
    : allNodes;
  if (scopedNodes.length === 0) return null;

  // G15: rank via the shared pipeline (importance + confidence + topic-proximity),
  // identical to kg-query.ts. The projection carries nodes AND subtopic_of edges,
  // so proximity applies here exactly as it does in the CLI. SQLite-optional: this
  // reads the knowledge-recall.json projection directly and never requires the cache.
  const ranked = rankKgNodes(
    scopedNodes,
    (proj.edges ?? []) as unknown as GraphEdge[],
    terms,
    limit,
  );

  if (ranked.length === 0) return null;

  // G10: top rankKgNodes score — the KG branch's relevance signal.
  const topScore = ranked[0]?.s ?? 0;

  // Build a deterministic markdown summary for each node.
  // source_path uses the projection file path + node id so classifyTrustTier
  // can identify the origin without hitting the operator-path allowlist.
  const rawHits = ranked.map(({ n }) => {
    const sourceRefs = (n.source_refs ?? []).slice(0, 2).join(", ");
    const content =
      `# ${n.name} (${n.type})\n\n` +
      `confidence: ${n.confidence}\n` +
      (sourceRefs ? `source_refs: ${sourceRefs}\n` : "");
    return {
      source_path: `.guild/indexes/knowledge-recall.json#${n.id}`,
      content,
    };
  });

  const { chunks, directive } = protectChunks(rawHits, {
    runDir,
    runId,
    callerTool: "recall:kg-query",
    // G7 finding-2: KG nodes are DEFAULT-DENY untrusted and must never land as raw
    // operator content even if a node id coincides with an operator path pattern.
    noOperator: true,
  });
  return { source: "kg-query", chunks, directive, topScore };
}

// ── Scope honoring (G7): category/source filter for KG + structural nodes ─────
//
// Today `category` scopes only the wiki branch (it picks the scan dir). The KG
// (branch D) and structural (branch E) channels were appended UNSCOPED, so a
// scoped query could leak an out-of-scope node. This predicate extends the scope
// filter to graph nodes: a node is in-scope iff (a) no category is requested, OR
// (b) its `category` field equals the requested category, OR (c) one of its
// `source_refs` file paths contains the category as a path segment (source-scope
// for code nodes, which carry file:line refs but no wiki category). Deterministic
// and pure — never reads a file.
function nodeInScope(
  category: string | undefined,
  nodeCategory: unknown,
  sourceRefs: readonly string[] | undefined,
): boolean {
  if (!category) return true;
  if (typeof nodeCategory === "string" && nodeCategory === category) return true;
  for (const ref of sourceRefs ?? []) {
    if (typeof ref !== "string") continue;
    const filePart = ref.split("#")[0] ?? "";
    if (filePart.split("/").includes(category)) return true;
  }
  return false;
}

// ── Structural channel (branch E, G7): model-free graph-query routing ─────────
//
// A deterministic classifier maps structural-intent queries (callers/callees/
// imports/defines/dead-code/impact) to the committed G3 graph-query lib over the
// FROZEN knowledge-graph.json — 0 model tokens, SQLite-independent (the lib reads
// the JSON graph directly; it is the source of truth, never the FTS cache). Result
// nodes carry file:line `source_refs`; a node that retains a `#Lx-Ly` anchor is
// EVIDENCE (trusted), a node without is down-tiered to untrusted. Nothing is ever
// returned raw — every chunk still flows through protectChunks.

/** A resolved structural intent (which graph-query to run + its parameters). */
interface StructuralIntent {
  kind: "trace" | "neighbors" | "deadcode";
  /** target symbol for trace/neighbors (absent for deadcode). */
  target?: string;
  /** trace direction (inbound = callers, outbound = callees). */
  direction?: StructuralDirection;
}

/** Identifier token: a symbol name, optionally `Class.method` (dot kept). */
const STRUCT_SYMBOL = "([A-Za-z_$][A-Za-z0-9_$.]*)";

/**
 * Deterministic structural-intent classifier. Returns null for any non-structural
 * query (the common case) so the wiki/KG waterfall is the unchanged default —
 * PRECISION over recall: a query must clearly ask a structural question to route
 * here. Patterns are ordered; first match wins.
 */
export function classifyStructuralIntent(query: string): StructuralIntent | null {
  const q = query.trim();
  // Dead code — no target symbol.
  if (/\b(?:dead[\s-]?code|unused (?:functions?|code)|unreachable (?:functions?|code))\b/i.test(q)) {
    return { kind: "deadcode" };
  }
  // Callers / inbound ("what calls X", "who calls X", "callers of X", "who uses X").
  let m =
    new RegExp(`\\b(?:who|what)\\s+calls\\s+${STRUCT_SYMBOL}`, "i").exec(q) ??
    new RegExp(`\\bcallers?\\s+of\\s+${STRUCT_SYMBOL}`, "i").exec(q) ??
    new RegExp(`\\bwho\\s+(?:invokes|uses)\\s+${STRUCT_SYMBOL}`, "i").exec(q);
  if (m) return { kind: "trace", direction: "inbound", target: m[1] };
  // Impact / blast radius / dependents ("impact of X", "what depends on X").
  m =
    new RegExp(`\\b(?:impact|blast[\\s-]?radius|dependents?)\\s+of\\s+${STRUCT_SYMBOL}`, "i").exec(q) ??
    new RegExp(`\\bwhat\\s+depends\\s+on\\s+${STRUCT_SYMBOL}`, "i").exec(q);
  if (m) return { kind: "trace", direction: "inbound", target: m[1] };
  // Callees / outbound ("what does X call", "callees of X", "what X calls").
  m =
    new RegExp(`\\bwhat\\s+does\\s+${STRUCT_SYMBOL}\\s+call\\b`, "i").exec(q) ??
    new RegExp(`\\bcallees?\\s+of\\s+${STRUCT_SYMBOL}`, "i").exec(q) ??
    new RegExp(`\\bwhat\\s+${STRUCT_SYMBOL}\\s+calls\\b`, "i").exec(q);
  if (m) return { kind: "trace", direction: "outbound", target: m[1] };
  // Imports / defines / neighbours ("imports of X", "what imports X", "neighbors of X").
  // G7 finding-1 (PRECISION): the generic semantic phrase `related to X` was REMOVED —
  // it routed ordinary semantic recall (e.g. "related to billing") into the structural
  // channel. Every alternative here now requires an EXPLICIT graph/code term
  // (imports / defines / neighbors) plus a symbol-shaped token, so a plain semantic
  // query never misroutes; it falls through to the wiki/KG waterfall (returns null).
  m =
    new RegExp(`\\b(?:imports?\\s+of|what\\s+imports|neighbou?rs?\\s+of|defines?)\\s+${STRUCT_SYMBOL}`, "i").exec(q);
  if (m) return { kind: "neighbors", target: m[1] };
  return null;
}

/** Build the markdown summary for a structural evidence node (deterministic). */
function structuralNodeContent(n: EvidenceNode): string {
  const refsBlock = n.source_refs.map((r) => `  - ${r}`).join("\n");
  if (n.tier === "trusted" && n.source_refs.length > 0) {
    // confidence:high + source_refs → classifyTrustTier grants "trusted". The
    // file:line provenance is REAL (graph-query filtered to #Lx-Ly anchors only).
    return (
      `---\nconfidence: high\nsource_refs:\n${refsBlock}\n---\n` +
      `# ${n.name} (${n.type})\n\nstructural evidence (hop ${n.depth}) from knowledge-graph.json\n`
    );
  }
  // No line provenance → no high-confidence frontmatter → classifyTrustTier
  // DEFAULT-DENY → untrusted. The node is kept (traversal structure) but never
  // asserted as a grounded fact.
  return `# ${n.name} (${n.type})\n\nstructural node (hop ${n.depth}) — no line provenance, untrusted\n`;
}

function structuralBranch(
  query: string,
  cwd: string,
  category: string | undefined,
  limit: number,
  runDir?: string,
  runId?: string,
): RecallResult | null {
  const intent = classifyStructuralIntent(query);
  if (!intent) return null;

  // Read the FROZEN structural graph (source of truth; never the FTS cache).
  const graphPath = knowledgeIndexReadPath(cwd, "knowledge-graph.json");
  if (!fs.existsSync(graphPath)) return null;
  let doc: { nodes?: unknown; edges?: unknown } | null = null;
  try {
    doc = JSON.parse(fs.readFileSync(graphPath, "utf8")) as { nodes?: unknown; edges?: unknown };
  } catch {
    return null;
  }
  const nodes = Array.isArray(doc?.nodes) ? (doc!.nodes as GraphNode[]) : [];
  const edges = Array.isArray(doc?.edges) ? (doc!.edges as GraphEdge[]) : [];
  if (nodes.length === 0) return null;
  const view: StructuralGraphView = { nodes, edges };

  // Route to the committed model-free query.
  let evidence: EvidenceNode[];
  if (intent.kind === "deadcode") {
    // I14: exported flags (derived by default) + the repo's on-disk entry surface.
    evidence = kgDeadCode(view, { configEntryPoints: resolveEntryPointConfig({ repoRoot: cwd }) }).nodes;
  } else if (intent.kind === "neighbors") {
    evidence = kgNeighbors(view, intent.target ?? "", 1).nodes;
  } else {
    evidence = kgTrace(view, intent.target ?? "", intent.direction ?? "outbound", 3).nodes;
  }
  if (evidence.length === 0) return null;

  // Scope honoring: drop out-of-scope nodes (category field OR source-path segment).
  const byId = new Map(nodes.map((n) => [n.id, n] as const));
  const scoped = evidence.filter((e) =>
    nodeInScope(category, byId.get(e.id)?.category, e.source_refs),
  );
  if (scoped.length === 0) return null;

  const rawHits = scoped.slice(0, limit).map((n) => ({
    // source_path is the node's first source file (line anchor stripped); full
    // #Lx-Ly anchors live in the frontmatter refs. NOTE: this path can coincide
    // with an operator allowlist pattern (e.g. a code file under `principles/`),
    // so the protect call below runs in NO-OPERATOR mode — a structural hit is
    // ALWAYS trust-tier wrapped, never raw/operator (G7 finding-2).
    source_path: n.source_refs[0]?.split("#")[0] ?? `.guild/indexes/knowledge-graph.json#${n.id}`,
    content: structuralNodeContent(n),
  }));

  const { chunks, directive } = protectChunks(rawHits, {
    runDir,
    runId,
    callerTool: "recall:structural",
    // G7 finding-2: structural chunks never escape the trust wrapper as operator.
    noOperator: true,
  });
  return { source: "structural", chunks, directive };
}

// ── G7 finding-3 (FIX-T7.1-r2): corpus-aware SQLite bypass for identifier parity ──
//
// The file-BM25 path (index:off — the SOURCE OF TRUTH) tokenizes documents
// identifier-aware: a camelCase/Pascal/acronym run like `processOrder` yields the
// split sub-words `process` + `order` IN ADDITION to the concatenated
// `processorder`. The SQLite FTS path does NOT split camelCase — it indexes only
// `processorder`. So a PLAIN multi-word query (`process order`) — which is itself
// NOT identifier-shaped, so `isIdentifierAwareQuery` returns false — matches the
// doc via file-BM25 but NOT via FTS, breaking the core `index:on == index:off`
// invariant. `isIdentifierAwareQuery` keys off the QUERY shape and so cannot see
// this: `process order` and the prose query `invoice settlement` look identical at
// the query layer. The distinguishing signal is the CORPUS — whether a candidate
// doc carries a camelCase identifier whose split a query term relies on.
//
// This predicate supplies exactly that signal. SQLite is bypassed iff some
// candidate wiki doc carries a camelCase/Pascal/acronym identifier whose split
// sub-words intersect the query's identifier-aware token set — i.e. precisely the
// case where doc-side splitting changes the match. snake_case is NOT a divergence
// source (both TOKEN_RE and FTS5's tokenizer split on `_`), so only camel/acronym
// runs are inspected. Bypassing is ALWAYS parity-safe (both modes then read
// file-BM25); only NOT bypassing when divergence is possible is unsafe — so this
// must over-approximate, never under-approximate, the divergence set. A doc whose
// split term is ALSO present standalone would still match FTS (so the bypass was
// not strictly needed), but routing it through file-BM25 is harmless.
//
// Cost: the divergence only exists once SQLite actually engages — i.e. the wiki
// file count exceeds `wikiFileThreshold` (below it `ensureWikiFtsIndex` returns
// null and BOTH modes use file-BM25, so parity holds trivially and no read is
// needed). Below threshold this returns after a cheap readdir-only walk; above it,
// it reads candidate `.md` files and SHORT-CIRCUITS at the first proven divergence
// (a code-bearing wiki stops at its first identifier). The pure-prose worst case
// reads the corpus once — strictly cheaper than the file-BM25 ranking that runs
// when it returns true, and it preserves the parity invariant over the scan cost.
const CAMEL_OR_ACRONYM_BOUNDARY = /[a-z0-9][A-Z]|[A-Z]{2,}[a-z]/;

function corpusForcesIdentifierBypass(
  query: string,
  cwd: string,
  category: string | undefined,
  wikiFileThreshold: number,
): boolean {
  // Gate on the GLOBAL SQLite-engagement condition (Codex FIX-T7.1-r3 #2): SQLite
  // engages from the WHOLE-wiki .md count under resolveMainRepoRoot(cwd) — the EXACT
  // condition ensureWikiFtsIndex() uses (index-cache.ts: count > wiki_file_threshold,
  // wikiDir = resolveMainRepoRoot(cwd)/.guild/wiki). The previous gate counted only
  // the CATEGORY-scoped subset, so a category-scoped query whose scoped count was
  // ≤ threshold skipped the bypass while SQLite still engaged on the larger GLOBAL
  // count → index:on diverged from index:off. `walkMdFiles` enumerates identically
  // to ensureWikiFtsIndex's `collectMarkdownFiles` (recursive *.md), so the counts
  // agree. Below the global threshold the FTS cache never populates and BOTH modes
  // fall through to file-BM25 → parity holds without any bypass.
  const globalWikiBase = path.join(durableGuildDir(resolveMainRepoRoot(cwd)), "wiki");
  if (walkMdFiles(globalWikiBase).length <= wikiFileThreshold) return false;

  const querySet = new Set(tokenizeIdentifierAware(query));
  if (querySet.size === 0) return false;

  // SQLite WILL engage. Now scan the SCOPED corpus the file-BM25 path actually
  // ranks (raw-cwd base + category, matching fileBm25Branch's wikiBase) for a
  // doc-side identifier that file-BM25 splits but FTS5 does not — the divergence
  // the bypass exists to prevent.
  const wikiBase = path.join(durableGuildDir(cwd), "wiki");
  const scanDir = category ? path.join(wikiBase, category) : wikiBase;
  for (const f of walkMdFiles(scanDir)) {
    let content: string;
    try {
      content = fs.readFileSync(f, "utf8");
    } catch {
      continue;
    }
    const runs = content.match(/[A-Za-z0-9]+/g);
    if (!runs) continue;
    for (const run of runs) {
      // Only camelCase/Pascal/acronym runs can tokenize differently between
      // file-BM25 (splits) and FTS5 (does not). Skip everything else cheaply.
      if (!CAMEL_OR_ACRONYM_BOUNDARY.test(run)) continue;
      const lowerFull = run.toLowerCase();
      // The split sub-words that file-BM25 emits but FTS cannot reproduce.
      for (const t of tokenizeIdentifierAware(run)) {
        if (t !== lowerFull && querySet.has(t)) return true;
      }
    }
  }
  return false;
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * The K05 retrieval context every recall-shaped entry point records under: the
 * per-root HMAC query key (#342), no query preview unless the caller opts in,
 * and the task id from the environment. Undefined when no run is known.
 */
export function recallRetrievalContext(o: {
  cwd: string;
  runDir?: string;
  runId?: string;
  mode: string;
  retrieval?: RecallOpts["retrieval"];
  /** False for a producer that never reads the recall export (no generation to name). */
  bindGeneration?: boolean;
}): RetrievalContext | undefined {
  const runDir = o.runDir ?? (o.runId ? path.join(durableGuildDir(o.cwd), "runs", o.runId) : undefined);
  if (!runDir) return undefined;
  const r = o.retrieval ?? {};
  const taskId = process.env["GUILD_TASK_ID"] ?? process.env["GUILD_LANE_ID"];
  return {
    runDir: path.resolve(runDir),
    run_id: o.runId ?? path.basename(runDir),
    entry_point: r.entry_point ?? "recall_api",
    mode: o.mode,
    use_capture: r.use_capture ?? "supported",
    // The generation is named only from the bytes the KG branch actually read.
    ...(o.bindGeneration === false
      ? { unbound_reason: "the producer reads wiki pages, not a published knowledge generation" }
      : { indexesDir: knowledgeIndexesReadDir(o.cwd) }),
    ...(taskId ? { task_id: taskId } : {}),
    ...(r.identity ? { identity: r.identity } : {}),
    ...(r.query_id ? { query_id: r.query_id } : {}),
    ...(r.capture_preview ? { capture_preview: true } : {}),
    query_key: recallQueryKey(o.cwd),
    ...(r.private_literals ? { private_literals: r.private_literals } : {}),
    ...(r.clock ? { clock: r.clock } : {}),
    ...(r.launch_path ? { launch_path: r.launch_path } : {}),
  };
}

/**
 * Protected recall — single entry point for context-assemble.
 *
 * Routes wiki content through the A→B→C waterfall (first returning branch wins).
 * KG content (branch D) is always appended when knowledge-graph.json exists.
 * Every branch feeds all hits through protectChunks before returning.
 * The caller receives ONLY protected ProtectedChunk[] — never raw content.
 *
 * source: "sqlite"|"file-bm25"|"fs-scan" when only wiki contributes.
 *         "kg-query"                     when only KG contributes.
 *         "combined"                     when both contribute.
 */
export function recall(query: string, opts: RecallOpts): RecallResult {
  const ctx = recallRetrievalContext({
    cwd: opts.cwd,
    ...(opts.runDir ? { runDir: opts.runDir } : {}),
    ...(opts.runId ? { runId: opts.runId } : {}),
    mode: opts.category ? "recall_category" : "recall",
    ...(opts.retrieval ? { retrieval: opts.retrieval } : {}),
  });
  if (!ctx) return recallUninstrumented(query, opts);
  let exportRead: string | null = null;
  const done = instrumentRetrieval(
    query,
    ctx,
    () => recallUninstrumented(query, { ...opts, _onRecallExportRead: (s) => { exportRead = s; opts._onRecallExportRead?.(s); } }),
    (res) => res.chunks.map((c) => ({ ref: c.source_path, content: c.rendered })),
    () => ({ recall_export_sha256: exportRead }),
  );
  if (!done.record) return done.result;
  return {
    ...done.result,
    retrieval: {
      query_id: done.record.query_id,
      use_capture: done.record.use_capture,
      status: done.record.outcome.status,
      generation: done.record.generation.generation,
    },
  };
}

/**
 * Run a recall-shaped producer (e.g. the guild-memory MCP `wiki_search`) as one
 * K05 retrieval under `ctx`. No context: the producer runs unrecorded. Telemetry
 * never changes the producer's result or error.
 */
export function instrumentedRetrieval<T>(
  query: string,
  ctx: RetrievalContext | undefined,
  producer: () => T,
  toItems: (result: T) => readonly RetrievalItem[],
): { result: T; retrieval?: NonNullable<RecallResult["retrieval"]> } {
  if (!ctx) return { result: producer() };
  const done = instrumentRetrieval(query, ctx, producer, toItems, () => ({ recall_export_sha256: null }));
  if (!done.record) return { result: done.result };
  return {
    result: done.result,
    retrieval: {
      query_id: done.record.query_id,
      use_capture: done.record.use_capture,
      status: done.record.outcome.status,
      generation: done.record.generation.generation,
    },
  };
}

/**
 * The M26 read of one run's retrieval ledger (`recall --ledger`): hit ratio,
 * latency, duplicates and use ratio per generation, with coverage and losses.
 * Per-query records are left out; they carry result refs, never query text.
 */
export function retrievalLedgerReport(runDir: string): Omit<ReturnType<typeof readRetrievalLedger>, "records" | "uses"> & {
  run_id: string;
  record_count: number;
  use_count: number;
} {
  const { records, uses, ...rest } = readRetrievalLedger(runDir);
  return { run_id: path.basename(runDir), record_count: records.length, use_count: uses.length, ...rest };
}

/** Recall telemetry keeps only scrubbed, bounded query text (K05 / AT20). */
function scrubbedQueryText(query: string, maxBytes: number, literals: readonly string[]): string {
  if (Buffer.byteLength(query, "utf8") > 64 * 1024) return "<withheld>";
  return scrubTraceText(query, maxBytes, literals)?.content ?? "<withheld>";
}

/**
 * Query key for recall telemetry: HMAC-SHA256[:16] under the root's key, over the
 * scrubbed text, so a detected secret leaves no fingerprint and an undetected
 * low-entropy one cannot be enumerated from the trace (K05).
 */
function scrubbedQueryHash(query: string, literals: readonly string[], key: Buffer): string {
  const text = Buffer.byteLength(query, "utf8") > 64 * 1024
    ? "<withheld>"
    : scrubTraceText(query, 6 * 64 * 1024, literals)?.content ?? "<withheld>";
  return keyedQueryDigest(key, text).slice(0, 16);
}

function recallUninstrumented(query: string, opts: RecallOpts): RecallResult {
  const {
    cwd,
    category,
    limit = 10,
    runDir: rawRunDir,
    runId,
    _indexConfig,
    _bm25Disabled = false,
    _kgDisabled = false,
    composite,
    recallScoreThreshold = DEFAULT_RECALL_SCORE_THRESHOLD,
    laneOutcome = "unknown",
  } = opts;

  // R-TRACE: wall-clock start (additive timing — does not affect result)
  const _traceStart = Date.now();

  // Derive runDir from cwd + runId when not given explicitly.
  const runDir = rawRunDir ?? (runId ? path.join(durableGuildDir(cwd), "runs", runId) : undefined);

  // Merge test-seam overrides into DEFAULT_INDEX_BLOCK.
  const indexConfig: IndexBlock = { ...DEFAULT_INDEX_BLOCK, ..._indexConfig };

  // ── Structural (branch E, G7) — runs FIRST, BEFORE any wiki file sweep ──────
  // G7 finding-3: the structural channel answers a structural-intent query
  // (callers/callees/imports/dead-code/impact) from the FROZEN knowledge-graph.json
  // at 0 model tokens / 0 file sweep. It MUST be classified+run BEFORE the wiki
  // waterfall — otherwise the expensive SQLite/BM25/fs-scan file sweep runs first
  // and the "0-token structural before any file sweep" claim is false. When
  // structural FULLY answers, the wiki waterfall is SKIPPED entirely (no file
  // sweep at all). Returns null for non-structural queries (the common case), in
  // which case the wiki waterfall runs exactly as before (byte-identical default).
  const structuralResult: RecallResult | null = structuralBranch(
    query, cwd, category, limit, runDir, runId,
  );
  const structuralAnswered = (structuralResult?.chunks.length ?? 0) > 0;

  // ── Wiki waterfall: A → B → C (first non-null wins for wiki content) ────────
  // SKIPPED when structural fully answered (G7 finding-3): a structural query
  // never triggers a wiki file sweep. Otherwise:
  // Composite mode bypasses the sqlite-FTS cache: re-ranking by recency ×
  // importance + the gate is applied in the file-BM25 branch, which owns the
  // raw relevance score. (The sqlite cache returns pre-ranked chunks without
  // exposed scores.) Default mode is unchanged → byte-identical.
  // G7 finding-4: identifier-shaped QUERIES (camel/snake) bypass the sqlite branch —
  // the FTS path tokenizes them differently from the identifier-aware file-BM25
  // path, so routing them through file-BM25 keeps index:on == index:off.
  const identifierAware = isIdentifierAwareQuery(query);
  // G7 finding-3 (FIX-T7.1-r2): a PLAIN query (`process order`) is not itself
  // identifier-shaped, yet still diverges when a DOC carries a camelCase identifier
  // (`processOrder`) that file-BM25 splits and FTS does not. Consult the corpus to
  // catch that case too. Computed lazily — ONLY when the cheaper signals have not
  // already forced a bypass AND a real wiki sweep (not a structural answer, not the
  // bm25-disabled test seam) would otherwise reach SQLite — so the scan cost is
  // never paid on the structural / identifier / composite / bm25-off paths.
  const corpusBypass =
    !structuralAnswered &&
    !composite &&
    !identifierAware &&
    !_bm25Disabled &&
    indexConfig.enabled !== false &&
    corpusForcesIdentifierBypass(query, cwd, category, indexConfig.wiki_file_threshold);
  const bypassSqlite = composite || identifierAware || corpusBypass;
  const sqlite = structuralAnswered || bypassSqlite
    ? null
    : sqliteBranch(query, cwd, indexConfig, limit, runDir, runId);
  const bm25wiki = structuralAnswered || sqlite
    ? null
    : _bm25Disabled
      ? null
      : fileBm25Branch(query, cwd, category, limit, runDir, runId, composite);
  const wikiResult: RecallResult = structuralAnswered
    ? { source: "structural", chunks: [], directive: null }
    : sqlite ?? bm25wiki ?? fsScanBranch(query, cwd, category, limit, runDir, runId);

  // ── KG (branch D): additive — appended to wiki/structural results ──────────
  // KG reads a graph PROJECTION (knowledge-recall.json) — a single file read, not
  // a wiki file sweep — so it still runs alongside a structural answer (0 model
  // tokens, additive). Only the wiki file sweep is gated by structuralAnswered.
  const kgResult: RecallResult | null = _kgDisabled
    ? null
    : kgQueryBranch(query, cwd, limit, runDir, runId, category, opts._onRecallExportRead);

  // ── Combine structural + wiki + KG into ONE protected bundle ───────────────
  const structuralChunks = structuralResult?.chunks ?? [];
  const wikiChunks = wikiResult.chunks;
  const kgChunks = kgResult?.chunks ?? [];
  // Structural evidence first (highest-value, trusted), then wiki, then KG.
  const allChunks = [...structuralChunks, ...wikiChunks, ...kgChunks];

  const hasStructural = structuralChunks.length > 0;
  const hasWiki = wikiChunks.length > 0;
  const hasKg = kgChunks.length > 0;

  // >1 channel contributes → "combined"; exactly one → that channel's label.
  const contributing = [hasStructural, hasWiki, hasKg].filter(Boolean).length;
  const source: RecallSource =
    contributing > 1 ? "combined" :
    hasStructural ? "structural" :
    hasKg ? "kg-query" :
    wikiResult.source;

  // Directive: set when ANY wrapped chunk exists (structural, wiki, or KG).
  const directive =
    structuralResult?.directive ?? wikiResult.directive ?? kgResult?.directive ?? null;

  // G10 parity (SQLite-off==on): only branches that expose a COMPARABLE numeric
  // score may drive the read-skip decision. The SQLite (A) and fs-scan (C) wiki
  // branches expose none (sqlite's bm25() rank is a different, negative scale —
  // not comparable to file-BM25's positive score), so they are UNSCORED. Treating
  // an unscored branch's missing score as 0 is exactly the bug that made the same
  // recall report a different `read_skip_fired` with index:on (sqlite, →0) vs
  // index:off (file-bm25, real score). We instead mark the event `scored:false`
  // and exclude it downstream. A contribution counts only when it both returned
  // chunks AND exposed a numeric topScore.
  const wikiScored = hasWiki && wikiResult.topScore !== undefined;
  const kgScored = hasKg && kgResult?.topScore !== undefined;
  const scored = wikiScored || kgScored;

  // top relevance score across the SCORED contributing branches (branch-native
  // scale). 0 is a placeholder when unscored — never threshold-compared then.
  const scoredValues = [
    ...(wikiScored ? [wikiResult.topScore as number] : []),
    ...(kgScored ? [kgResult!.topScore as number] : []),
  ];
  const topScore = scoredValues.length ? Math.max(...scoredValues) : 0;

  const result: RecallResult = { source, chunks: allChunks, directive, topScore };

  // Lane/task identifier shared by both trace emits below. The dispatch adapters
  // export GUILD_TASK_ID (tmux-backend.ts, inprocess-backend.ts, pane-adapter.ts) —
  // NOT GUILD_LANE_ID — so the recall-decision event must read GUILD_TASK_ID to
  // carry the SAME key the handoff receipt's task_id uses. recall-stats joins
  // lane_outcome on this value (record.lane_id === receipt.task_id); reading the
  // wrong env var left lane_id empty in production, so precision never populated
  // from real receipts (G10 FIX-G10-r2 finding 2). Fall back to GUILD_LANE_ID for
  // any host that sets that instead.
  const _laneId = process.env["GUILD_TASK_ID"] ?? process.env["GUILD_LANE_ID"] ?? "";
  const _literals = opts.retrieval?.private_literals ?? [];
  // Query text reaches the trace only when the caller opted in (same flag as the ledger preview).
  const _capture = opts.retrieval?.capture_preview === true;
  const _queryHash = scrubbedQueryHash(query, _literals, runDir ? recallQueryKey(cwd) : ephemeralQueryKey());

  // Branch label shared by both trace emits below.
  const _traceBranch = allChunks.length === 0
    ? "empty" as const
    : source === "combined" ? "combined" as const
    : source === "structural" ? "structural" as const
    : source as "sqlite" | "file-bm25" | "fs-scan" | "kg-query";

  // RTE P2 semantic pair. The query is represented only by a hash and the
  // established recall record retains its bounded preview; raw query payloads
  // never land in the analysis event.
  try {
    const _analysisTs = new Date().toISOString();
    const _spanId = crypto.createHash("sha256").update(`${runId ?? ""}|recall|${_analysisTs}|${_laneId}`).digest("hex").slice(0, 16);
    emitTraceEvent(
      makeAnalysisTraceEvent({
        ts: new Date(_traceStart).toISOString(),
        run_id: runId ?? "",
        lane_id: _laneId,
        event_class: "knowledge_lookup_started",
        actor_type: "agent",
        actor_id: _laneId || "main",
        span_id: _spanId,
        prompt_hash: _queryHash,
        redaction: "omitted",
        status: "ok",
      }),
      runDir ?? null,
    );
    emitTraceEvent(
      makeAnalysisTraceEvent({
        ts: _analysisTs,
        run_id: runId ?? "",
        lane_id: _laneId,
        event_class: "knowledge_lookup_result",
        actor_type: "system",
        actor_id: "guild-recall",
        span_id: `${_spanId}-result`,
        parent_span_id: _spanId,
        prompt_hash: _queryHash,
        redaction: "omitted",
        status: allChunks.length > 0 ? "ok" : "incomplete",
        duration_ms: Date.now() - _traceStart,
        signature: `${_traceBranch}:${allChunks.length}`,
      }),
      runDir ?? null,
    );
  } catch {
    // Trace must never affect recall result.
  }

  // R-TRACE emit — additive, try/catch, never changes result (guild.trace.recall.v1)
  // emit-point: recall.ts, after result is fully assembled
  try {
    const _traceDurationMs = Date.now() - _traceStart;
    // ProtectedChunk exposes an explicit `quarantined` boolean — use it directly.
    // (The prior `c.content.includes("[QUARANTINED]")` referenced a property that does not
    // exist on ProtectedChunk — TS2339; the rendered text field is `rendered`, not `content`.)
    const _hadQuarantine = allChunks.some((c) => c.quarantined === true);
    emitTraceEvent(
      makeRecallEvent({
        ts: new Date().toISOString(),
        run_id: runId ?? "",
        lane_id: _laneId,
        query: _capture ? scrubbedQueryText(query, 200, _literals) : "<omitted>", // scrubbed and bounded when opted in
        branch: _traceBranch,
        chunk_count: allChunks.length,
        duration_ms: _traceDurationMs,
        had_quarantine: _hadQuarantine,
        cwd_redacted: cwd.replace(/\/Users\/[^/]+/, "<operator-home>"),
      }),
      runDir ?? null,
    );
  } catch {
    // Trace must never affect recall result — swallow all errors silently
  }

  // G10 emit — recall-quality decision (guild.trace.recall_decision.v1).
  // Additive + safe: no runDir → emitTraceEvent no-ops; never throws.
  // read_skip_fired = SCORED branch produced ≥1 chunk AND its (comparable) top
  // score cleared the threshold. An unscored branch (sqlite/fs-scan) can NEVER
  // fire a skip — its placeholder 0 is not threshold-comparable (parity fix).
  try {
    const readSkipFired = scored && allChunks.length > 0 && topScore >= recallScoreThreshold;
    emitTraceEvent(
      makeRecallDecisionEvent({
        ts: new Date().toISOString(),
        run_id: runId ?? "",
        lane_id: _laneId,
        query_hash: _queryHash,
        query_preview: _capture ? scrubbedQueryText(query, 60, _literals) : "",
        branch: _traceBranch,
        top_score: topScore,
        threshold: recallScoreThreshold,
        read_skip_fired: readSkipFired,
        chunk_count: allChunks.length,
        scored,
        lane_outcome: laneOutcome,
      }),
      runDir ?? null,
    );
  } catch {
    // Telemetry must never affect recall result — swallow all errors silently
  }

  return result;
}

// ── CLI entrypoint ────────────────────────────────────────────────────────────
//
// Used by skills/context-assemble to drive protected recall.
// Stdout: { chunks: ProtectedChunk[], directive: string | null, source }
// Exit 0 always; errors exit 1 with stderr.
//
// Flags (canonical): --query --cwd --run-id [--category --limit --run-dir]
//                   [--phase <p> --cell <id>] → + working set, BM25 via recall.backend, lane_bundle
// Test seams (env): GUILD_WIKI_THRESHOLD → wiki_file_threshold override
//                   GUILD_INDEX=off     → index.enabled=false (force file-BM25/fsScan)

export function runRecallCli(): void {
  const argv = process.argv.slice(2);
  let query = "";
  let cwd = process.env["GUILD_CWD"] ?? process.cwd();
  let category: string | undefined;
  let limit = 10;
  let runId = "";
  let runDir = "";
  let phase = "";
  let cellId = "";
  let recordUse = false;
  let ledger = false;
  let useQueryId = "";
  let useResult = -1;
  let consumerKind = "";
  let consumerId = "";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if ((arg === "--query" || arg === "-q") && argv[i + 1]) { query = argv[++i]!; }
    else if (arg === "--cwd" && argv[i + 1]) { cwd = argv[++i]!; }
    else if (arg === "--category" && argv[i + 1]) { category = argv[++i]!; }
    else if (arg === "--limit" && argv[i + 1]) { limit = Math.max(1, parseInt(argv[++i]!, 10) || 10); }
    else if (arg === "--run-id" && argv[i + 1]) { runId = argv[++i]!; }
    else if (arg === "--run-dir" && argv[i + 1]) { runDir = argv[++i]!; }
    else if (arg.startsWith("--query=")) { query = arg.slice("--query=".length); }
    else if (arg.startsWith("--cwd=")) { cwd = arg.slice("--cwd=".length); }
    else if (arg.startsWith("--category=")) { category = arg.slice("--category=".length); }
    else if (arg.startsWith("--limit=")) { limit = Math.max(1, parseInt(arg.slice("--limit=".length), 10) || 10); }
    else if (arg.startsWith("--run-id=")) { runId = arg.slice("--run-id=".length); }
    else if (arg.startsWith("--run-dir=")) { runDir = arg.slice("--run-dir=".length); }
    else if (arg === "--phase" && argv[i + 1]) { phase = argv[++i]!; }
    else if (arg === "--cell" && argv[i + 1]) { cellId = argv[++i]!; }
    else if (arg.startsWith("--phase=")) { phase = arg.slice("--phase=".length); }
    else if (arg.startsWith("--cell=")) { cellId = arg.slice("--cell=".length); }
    else if (arg === "--record-use") { recordUse = true; }
    else if (arg === "--ledger") { ledger = true; }
    else if (arg === "--query-id" && argv[i + 1]) { useQueryId = argv[++i]!; }
    else if (arg === "--result" && argv[i + 1]) { useResult = /^\d{1,6}$/.test(argv[i + 1]!) ? parseInt(argv[++i]!, 10) : (i++, -1); }
    else if (arg === "--consumer-kind" && argv[i + 1]) { consumerKind = argv[++i]!; }
    else if (arg === "--consumer-id" && argv[i + 1]) { consumerId = argv[++i]!; }
  }

  // K05: record one explicit downstream use of a returned result. Exit 1 on refusal.
  if (recordUse) {
    const useRunDir = runDir || (runId ? path.join(durableGuildDir(cwd), "runs", runId) : "");
    const res = useRunDir
      ? recordKnowledgeUse({
          runDir: path.resolve(useRunDir),
          query_id: useQueryId,
          ordinal: useResult,
          consumer: { kind: consumerKind as ConsumerKind, id: consumerId },
        })
      : { ok: false as const, code: "invalid" as const, detail: "--run-id or --run-dir is required" };
    process.stdout.write(JSON.stringify(res) + "\n");
    if (!res.ok) process.exit(1);
    return;
  }

  // K05 reader: the run's retrieval ledger as M26 metrics. Exit 1 when no run is named.
  if (ledger) {
    const ledgerRunDir = runDir || (runId ? path.join(durableGuildDir(cwd), "runs", runId) : "");
    if (!ledgerRunDir) {
      process.stderr.write("[recall] ERROR: --ledger needs --run-id or --run-dir\n");
      process.exit(1);
    }
    process.stdout.write(JSON.stringify(retrievalLedgerReport(path.resolve(ledgerRunDir))) + "\n");
    return;
  }

  if (!query) {
    process.stderr.write("[recall] ERROR: --query <text> is required\n");
    process.exit(1);
  }

  // DE-4: enforce the `models.recallBeforeRead` gate (canonical: gated, default
  // true). When an operator sets it false, skip recall entirely and emit the
  // full-read path — an empty recall result — so the consumer reads the source
  // file fully (the prior full-read assembly), instead of a silently-ignored key.
  if (!resolveRecallBeforeRead(cwd)) {
    const disabled = { chunks: [], directive: null, source: "disabled", recallBeforeRead: false };
    process.stdout.write(JSON.stringify(disabled) + "\n");
    return;
  }

  // Allow test seams via env.
  const thresholdOverride = parseInt(process.env["GUILD_WIKI_THRESHOLD"] ?? "", 10);
  const indexOff = (process.env["GUILD_INDEX"] ?? "auto") === "off";
  const _indexConfig: Partial<IndexBlock> = {};
  if (indexOff) _indexConfig.enabled = false;
  if (!isNaN(thresholdOverride) && thresholdOverride >= 0) {
    _indexConfig.wiki_file_threshold = thresholdOverride;
  }

  // Resolve composite recall config from settings (shared with memory-adapter so the
  // config-driven default takes effect on BOTH the CLI and the host-adapter recall path).
  const composite = resolveCompositeConfig(cwd);

  // G10: resolve the read-skip threshold from settings so recall-decision telemetry
  // records the threshold actually in effect for this repo.
  const recallScoreThreshold = resolveRecallScoreThreshold(cwd);

  const result = recall(query, {
    cwd,
    category,
    limit,
    recallScoreThreshold,
    retrieval: { entry_point: "recall_cli", use_capture: "supported" },
    ...(runId ? { runId } : {}),
    ...(runDir ? { runDir } : {}),
    ...(composite ? { composite } : {}),
    ...(_indexConfig.enabled !== undefined || _indexConfig.wiki_file_threshold !== undefined
      ? { _indexConfig }
      : {}),
  });

  // KTD50 phase start: the working-set card + BM25 (through recall.backend) +
  // the lane bundle a parent may see. Additive fields; the chunks are unchanged.
  if (phase) {
    const start = phaseStartRecall(query, {
      cwd,
      phase,
      cell_id: cellId || runId || phase,
      ...(runId ? { runId } : {}),
      ...(runDir ? { runDir } : {}),
    });
    process.stdout.write(JSON.stringify({ ...result, ...start }) + "\n");
    return;
  }

  process.stdout.write(JSON.stringify(result) + "\n");
}

// esbuild inlines this module into other bundles, where `require.main === module`
// is true for EVERY inlined module — gate on the exact argv basename so only a direct
// `recall` invocation runs the CLI, never a bundle that merely imports this file.
if (
  typeof module !== "undefined" && require.main === module &&
  /^recall\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")
) {
  runRecallCli();
}
