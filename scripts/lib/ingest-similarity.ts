/**
 * scripts/lib/ingest-similarity.ts
 *
 * D-INGEST-GATE (Wave-3 security) — BM25 near-duplicate gate for wiki-ingest.
 *
 * Usage:
 *   ingestSimilarity(cwd, candidate, category?) → IngestSimilarityResult
 *
 * The gate prevents near-duplicate or poisoned-overwrite pages from ingesting
 * unchecked into the wiki. It computes the top-1 BM25 score of a candidate page
 * against all existing pages in the target category, normalized by the
 * candidate's self-score so it shares the gate's 0..1 scale (#222), reads the configured
 * threshold (models.ingestSimilarityGate, default 0.80), and returns
 * `should_pause: true` when the top score meets or exceeds the threshold.
 *
 * D-PROBE (ingest side, fail-closed — docs/v2/security.html §D-PROBE): the
 * same call also runs the deterministic directive-language probe
 * (src/domains/security/injection/injection-guard.ts patterns) over the candidate. A probe
 * HIT forces `should_pause: true` (`probe_hit: true`, `pause_reason`) — the
 * page write is BLOCKED pending explicit operator confirmation through the
 * same always-ask channel the similarity gate uses. Code, not model prose.
 *
 * Contract:
 *  - Same BM25 algorithm as src/runtime/mcp/knowledge/index.ts (k1=1.5, b=0.75,
 *    tokenize = /[A-Za-z0-9]+/g lowercase, length>1) — no re-implementation;
 *    these ARE the same constants and formula.
 *  - Category-scoped: only pages under .guild/wiki/<category>/ are compared.
 *    A similar page in a DIFFERENT category does NOT trip the gate (scope honored).
 *  - Config-driven: `gate` is read from models.ingestSimilarityGate in
 *    .guild/settings.json (default 0.80). Never hard-coded.
 *  - Deterministic: same candidate + same wiki state → same score.
 *  - Never throws (errors → null fallback). All functions are synchronous.
 *
 * Spec: .guild/initiatives/active/drift-remediation/contracts/wave3-dingest-gate-bm25.md
 */

import * as fs from "node:fs";
import * as path from "node:path";
// D-PROBE (ingest side): deterministic directive-language probe over the
// candidate content. Same regex detector the recall/handoff paths use
// (src/domains/security/injection/injection-guard.ts, HK-08) — code, not model self-scan.
import { clearIngestPause, recordIngestPause, sanitizeForInjection } from "../../src/domains/security";
import { ensureStorageLayout } from "../../src/domains/state/index";

// ── Public types ──────────────────────────────────────────────────────────

export interface IngestCandidate {
  /** Page title (used as a 2x-weighted input to tokenization, same as guild-memory). */
  title: string;
  /** Full page content (body text, may include frontmatter). */
  content: string;
}

export interface IngestSimilarityResult {
  /**
   * Top-1 NORMALIZED BM25 similarity of the candidate against existing pages in
   * the category: the page's BM25 score divided by the candidate's own score in
   * the same corpus, clamped to [0, 1]. A verbatim duplicate scores ~1; a novel
   * page scores 0. Same 0..1 scale as `gate`.
   */
  top_score: number;
  /**
   * Relative path (from repo root) of the most-similar existing page,
   * or null when no pages exist in the category or no overlap found.
   */
  top_path: string | null;
  /**
   * The configured gate threshold (models.ingestSimilarityGate, default 0.80).
   * Callers may surface this to the operator to explain the pause decision.
   */
  gate: number;
  /**
   * True when top_score >= gate OR probe_hit — the skill must pause and ask
   * the operator (the page write is BLOCKED pending explicit confirmation —
   * the same always-ask channel for both triggers).
   * False otherwise — ingest proceeds without a prompt.
   */
  should_pause: boolean;
  /**
   * D-PROBE (ingest side, fail-closed): true when the deterministic
   * directive-language probe (src/domains/security/injection/injection-guard.ts patterns)
   * matched agent-directed imperatives in the candidate content. A hit forces
   * `should_pause: true` — the write is blocked pending explicit operator
   * confirmation (docs/v2/security.html §D-PROBE: probe `yes` ⇒ flag +
   * explicit user confirmation before write).
   */
  probe_hit: boolean;
  /** Names of the directive patterns that matched (diagnostics; [] when clean). */
  probe_patterns: string[];
  /**
   * Why the gate paused: "similarity" | "directive_probe" | "both" | null
   * (null ⇔ should_pause === false).
   */
  pause_reason: "similarity" | "directive_probe" | "both" | null;
}

// ── BM25 implementation (canonical single-source, re-arch WAVE 1) ────────────
//
// The BM25 tokenizer + scorer now live in ONE place: scripts/lib/shared/bm25.ts
// (k1=1.5, b=0.75, IDF floor +0.5, tokenize = alphanum length>1 lowercase —
// identical to guild-memory's search path). Re-exported here so this module's
// historical export surface (tokenize/bm25Score) is unchanged for callers and
// tests. The former verbatim copy was deleted to enforce the single-source floor.
export { tokenize, bm25Score } from "../../src/domains/knowledge";
import { tokenize, bm25Score } from "../../src/domains/knowledge";
import { durableGuildDir } from "../../src/domains/state";

// ── Config reader ─────────────────────────────────────────────────────────────
//
// Reads models.ingestSimilarityGate from .guild/settings.json.
// Falls back to DEFAULT_GATE when absent, invalid, or I/O fails.

const DEFAULT_GATE = 0.80;

export function readIngestGate(cwd: string): number {
  try {
    const settingsPath = path.join(durableGuildDir(cwd), "settings.json");
    if (!fs.existsSync(settingsPath)) return DEFAULT_GATE;
    const raw = fs.readFileSync(settingsPath, "utf8");
    const settings = JSON.parse(raw) as Record<string, unknown>;
    const models = settings["models"];
    if (models && typeof models === "object") {
      const gate = (models as Record<string, unknown>)["ingestSimilarityGate"];
      if (typeof gate === "number" && gate >= 0 && gate <= 1) return gate;
    }
    return DEFAULT_GATE;
  } catch {
    return DEFAULT_GATE;
  }
}

// ── Category slug normalization ──────────────────────────────────────────────
//
// wiki-ingest SKILL passes SINGULAR hints (standard|product|entity|concept|source)
// while canonical wiki dirs are PLURAL (standards/products/entities/concepts/sources/).
// Without normalization, `--category concept` scans `.guild/wiki/concept/` (empty)
// → score=0 → should_pause=false ALWAYS (gate bypassed for every singular-category ingest).
//
// `context` is the one exception: its canonical dir IS `context/` (singular),
// matching the hint exactly — no normalization needed.
//
// Map: singular hint → canonical plural dir (pass-through if already plural/canonical).

const CATEGORY_SINGULAR_TO_PLURAL: Record<string, string> = {
  standard: "standards",
  product: "products",
  entity: "entities",
  concept: "concepts",
  source: "sources",
};

/**
 * Normalize a category slug from the SINGULAR hint form used by wiki-ingest
 * to the PLURAL canonical directory name used in `.guild/wiki/`.
 *
 * Already-plural or `context` pass through unchanged.
 *
 * @example
 *   normalizeCategory("concept")   // → "concepts"
 *   normalizeCategory("concepts")  // → "concepts"  (pass-through)
 *   normalizeCategory("context")   // → "context"   (canonical singular)
 */
export function normalizeCategory(category: string): string {
  return CATEGORY_SINGULAR_TO_PLURAL[category.toLowerCase()] ?? category;
}

// ── Category page scanner ─────────────────────────────────────────────────────
//
// Reads .md files from .guild/wiki/<category>/ (one directory level only).
// Returns an empty array when the category does not exist or I/O fails.

interface CategoryPage {
  relPath: string; // relative to repo root
  tokens: string[];
  /** Body only, no file-name title: a duplicate body under a new title still matches. */
  bodyTokens: string[];
}

function scanCategoryPages(cwd: string, category: string): CategoryPage[] {
  // Normalize singular → plural before scanning (standard→standards etc.)
  const canonicalCategory = normalizeCategory(category);
  const catDir = path.join(durableGuildDir(cwd), "wiki", canonicalCategory);
  let names: string[];
  try {
    names = fs.readdirSync(catDir).filter((n) => n.endsWith(".md"));
  } catch {
    return [];
  }

  const pages: CategoryPage[] = [];
  for (const name of names) {
    try {
      const abs = path.join(catDir, name);
      const content = fs.readFileSync(abs, "utf8");
      // Title-weighted: title 2x + body (same as guild-memory's rankPages)
      const title = name.replace(/\.md$/, "").replace(/[-_]/g, " ");
      const tokens = tokenize(title + "\n" + title + "\n" + content);
      pages.push({
        relPath: path.join(".guild", "wiki", canonicalCategory, name),
        tokens,
        bodyTokens: tokenize(content),
      });
    } catch {
      // Skip unreadable files
    }
  }
  return pages;
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Compute the top-1 BM25 similarity of a candidate page against all existing
 * pages in the target category, and return the gate decision.
 *
 * @param cwd       Absolute path to the consuming repo root.
 * @param candidate The page being considered for ingestion.
 * @param category  Wiki category subdirectory (e.g. "decisions", "context").
 *                  When empty/absent, the whole wiki is not scanned — the
 *                  category scope is required for the gate to be meaningful.
 *                  Passing an empty string scans `.guild/wiki/` root only.
 */
export function ingestSimilarity(
  cwd: string,
  candidate: IngestCandidate,
  category: string = "",
): IngestSimilarityResult {
  const gate = readIngestGate(cwd);

  // D-PROBE (ingest side, fail-closed): run the deterministic directive probe
  // over the FULL candidate (title + content) FIRST — it is independent of the
  // wiki state, so it must gate even when the category is empty or the
  // candidate has no tokens. A hit forces should_pause:true (the same
  // always-ask channel the similarity gate uses; never silent).
  const probe = sanitizeForInjection(candidate.title + "\n" + candidate.content);
  const probeHit = probe.result === "flagged";
  const probePatterns = probe.matchedPatterns;

  const compose = (topScore: number, topPath: string | null): IngestSimilarityResult => {
    const similarityPause = topScore >= gate;
    const shouldPause = similarityPause || probeHit;
    const pauseReason: IngestSimilarityResult["pause_reason"] = !shouldPause
      ? null
      : similarityPause && probeHit
        ? "both"
        : similarityPause
          ? "similarity"
          : "directive_probe";
    return {
      top_score: topScore,
      top_path: topPath,
      gate,
      should_pause: shouldPause,
      probe_hit: probeHit,
      probe_patterns: probePatterns,
      pause_reason: pauseReason,
    };
  };

  // Build candidate tokens (title 2x weighted, same as guild-memory)
  const candidateTokens = tokenize(
    candidate.title + "\n" + candidate.title + "\n" + candidate.content,
  );

  if (candidateTokens.length === 0) {
    return compose(0, null);
  }

  // Scan existing pages in the category
  const pages = scanCategoryPages(cwd, category);
  if (pages.length === 0) {
    return compose(0, null);
  }

  // BM25 over the existing pages PLUS the candidate itself. Raw BM25 is unbounded
  // and IDF-weighted, so comparing it to a 0..1 gate paused unrelated pages that
  // shared a few common words (#222). The candidate's self-score is the ceiling a
  // verbatim duplicate reaches, so `raw / self` puts top_score on the gate's scale:
  // a duplicate scores ~1, a page sharing only filler words scores low. The body is
  // scored on its own too, so a copied body under a different title still pauses.
  const normalized = (query: string[], docs: string[][]): number[] => {
    const scores = bm25Score(query, [...docs, query].map((tokens) => ({ tokens })));
    const self = scores[docs.length] ?? 0;
    return docs.map((_, i) => (self > 0 ? Math.min(1, scores[i]! / self) : 0));
  };
  const titled = normalized(candidateTokens, pages.map((p) => p.tokens));
  const bodyQuery = tokenize(candidate.content);
  const body = bodyQuery.length > 0 ? normalized(bodyQuery, pages.map((p) => p.bodyTokens)) : [];

  // Find top-1
  let topScore = 0;
  let topPath: string | null = null;
  for (let i = 0; i < pages.length; i++) {
    const score = Math.max(titled[i] ?? 0, body[i] ?? 0);
    if (score > topScore) {
      topScore = score;
      topPath = pages[i]!.relPath;
    }
  }

  return compose(topScore, topPath);
}

// ── CLI entry ─────────────────────────────────────────────────────────────────
//
// Usage (from wiki-ingest SKILL.md §BM25 + learn-graph SKILL.md §5):
//
//   npx tsx scripts/lib/ingest-similarity.ts \
//     --cwd <repo-root> --category <target-category> \
//     --title "<candidate title>" --content-file <path-to-candidate-text>
//
// Prints `{ top_score, top_path, gate, should_pause, probe_hit, probe_patterns,
// pause_reason }` as JSON to stdout (D-PROBE: a directive-probe hit forces
// should_pause:true — fail-closed; the skill's pause channel blocks the write).
// Exits 0 always (gate decision is surfaced in the JSON, not the exit code).
// Guard: require.main === module so the library import path is unaffected.

if (require.main === module) {
  const argv = process.argv.slice(2);
  let cwd = process.env["GUILD_CWD"] ?? process.cwd();
  ensureStorageLayout(cwd, { detectOnly: true });
  let category = "";
  let title = "";
  let contentFile = "";
  let clearPause = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if ((arg === "--cwd") && argv[i + 1]) { cwd = argv[++i]!; }
    else if ((arg === "--category") && argv[i + 1]) { category = argv[++i]!; }
    else if ((arg === "--title") && argv[i + 1]) { title = argv[++i]!; }
    else if ((arg === "--content-file") && argv[i + 1]) { contentFile = argv[++i]!; }
    else if (arg.startsWith("--cwd=")) { cwd = arg.slice("--cwd=".length); }
    else if (arg.startsWith("--category=")) { category = arg.slice("--category=".length); }
    else if (arg.startsWith("--title=")) { title = arg.slice("--title=".length); }
    else if (arg.startsWith("--content-file=")) { contentFile = arg.slice("--content-file=".length); }
    else if (arg === "--clear-pause") { clearPause = true; }
  }

  // Operator resume: the user chose supersede / skip / proceed. PreToolUse routes
  // this command to `ask`, so the clear is the operator's, not the model's.
  if (clearPause) {
    const cleared = clearIngestPause(cwd, contentFile ? path.resolve(cwd, contentFile) : undefined);
    process.stdout.write(JSON.stringify({ cleared }) + "\n");
    process.exit(0);
  }

  if (!category) {
    process.stderr.write("[ingest-similarity] ERROR: --category <category> is required\n");
    process.exit(1);
  }

  let content = "";
  if (contentFile) {
    try {
      content = fs.readFileSync(contentFile, "utf8");
    } catch (e) {
      process.stderr.write(
        `[ingest-similarity] ERROR: cannot read --content-file "${contentFile}": ${String(e)}\n`,
      );
      process.exit(1);
    }
  }

  const result = ingestSimilarity(cwd, { title, content }, category);
  // The pause is state, not a verdict the skill may ignore: PreToolUse refuses a
  // write to this candidate, or under the wiki, until the operator clears it.
  if (result.should_pause && result.pause_reason !== null) {
    recordIngestPause(cwd, {
      // No content file: the entry still blocks every write under the wiki.
      candidate_path: path.resolve(cwd, contentFile || `<inline:${title}>`),
      category,
      pause_reason: result.pause_reason,
      probe_patterns: result.probe_patterns,
    });
  }
  process.stdout.write(JSON.stringify(result) + "\n");
}
