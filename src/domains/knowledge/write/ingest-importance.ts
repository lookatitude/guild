/**
 * src/domains/knowledge/write/ingest-importance.ts
 *
 * Write-time importance-at-ingest 1–5 scorer (docs/v2/knowledge-memory.html
 * §Importance-at-ingest). The 1–5 score is the MACHINE-FACING recall-ranking
 * weight — distinct from, and never conflated with, the human-curation
 * `importance: critical|high|medium|low` frontmatter grade (§Two importance axes).
 *
 * Two halves, both pure:
 *   - the SCORER: `ingestImportanceScore(category)` maps a wiki category to the
 *     1–5 weight (ADR→5 / contract→4 / summary→3 / context→2 design table);
 *   - the PERSISTENCE: `stampRecallImportance` / `parseRecallImportance` write &
 *     read the score as a `recall_importance:` frontmatter key, so recall reads a
 *     STABLE stored value at query time instead of re-deriving it every call —
 *     the "write-time scorer" the spec named as the missing implementer.
 *
 * `resolveRecallImportance` is the read-back resolver recall uses: persisted
 * value when present + valid, else the category-derived score (so an un-stamped
 * corpus behaves exactly as before this lane — byte-identical fallback).
 *
 * Frontmatter edits are SURGICAL (single-line insert/update), never a yaml.dump
 * round-trip (which would reformat the whole block — see frontmatter.ts §note).
 */

import * as path from "node:path";

import { readScalarField, splitFrontmatter } from "../../state";

/** The frontmatter key the persisted 1–5 machine recall weight is stored under. */
export const RECALL_IMPORTANCE_KEY = "recall_importance";
/** When this key is truthy in a page's frontmatter, the stamper never touches it. */
export const RECALL_IMPORTANCE_PINNED_KEY = "recall_importance_pinned";

/** Valid persisted scores: integers 1–5. */
export function isValidScore(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;
}

/**
 * Write-time importance score (1–5) for a wiki page by its category — the
 * machine-facing recall weight from the ADR→5 / contract→4 / summary→3 /
 * context→2 design table (docs/v2/knowledge-memory.html §Importance-at-ingest), mapped onto Guild's
 * `.guild/wiki/<category>/` convention. Pure + deterministic. Unknown/absent
 * category → 3 (the neutral middle, == the default importanceGate). A `sources/`
 * page is the synthesized summary of an ingested raw source (the raw copy lives
 * outside the wiki), so it scores as a summary (3), not as context (#233).
 */
export function ingestImportanceScore(category: string | undefined): number {
  switch ((category ?? "").toLowerCase()) {
    case "decisions": case "decision": case "adr":
      return 5;
    case "standards": case "standard": case "contracts": case "contract":
      return 4;
    case "recipes": case "recipe": case "concepts": case "concept": case "guides": case "guide":
    case "sources": case "source":
      return 3;
    case "context": case "notes": case "note": case "log": case "changelog": case "index":
      return 2;
    default:
      return 3;
  }
}

/** Root catalog files (wiki-query skips them); scored by their catalog category. */
const ROOT_CATALOG_CATEGORY: Record<string, string> = { "index.md": "index", "log.md": "log" };

/**
 * Wiki category of a page at `<wikiBase>/<category>/…`. Root `index.md` /
 * `log.md` map to their catalog category so they score below the gate instead
 * of defaulting to the neutral 3 and outranking content (#233). Shared by
 * recall and the write-time stamper so both derive the same score.
 */
export function wikiPageCategory(absPath: string, wikiBase: string): string | undefined {
  const segs = path.relative(wikiBase, absPath).split(path.sep);
  return segs.length > 1 ? segs[0] : ROOT_CATALOG_CATEGORY[segs[0].toLowerCase()];
}

/** Read the persisted 1–5 score from a page's frontmatter, or undefined when absent/invalid. */
export function parseRecallImportance(content: string): number | undefined {
  const { frontmatter } = splitFrontmatter(content);
  if (frontmatter === null) return undefined;
  // Shared reader (OD-3): the key is matched by the frontmatter reader, only the
  // VALUE shape is checked here.
  const raw = readScalarField(frontmatter, RECALL_IMPORTANCE_KEY);
  if (raw === undefined || !/^\d+$/.test(raw)) return undefined;
  const n = Number(raw);
  return isValidScore(n) ? n : undefined;
}

/** True when the page is pinned (`recall_importance_pinned: true`) — the stamper must skip it. */
export function isRecallImportancePinned(content: string): boolean {
  const { frontmatter } = splitFrontmatter(content);
  if (frontmatter === null) return false;
  return readScalarField(frontmatter, RECALL_IMPORTANCE_PINNED_KEY) === "true";
}

/**
 * The score recall should USE for a page: the persisted frontmatter value when
 * present + valid, else the category-derived score. This is the read-back path —
 * an un-stamped corpus resolves identically to pre-lane behavior.
 */
export function resolveRecallImportance(content: string, category: string | undefined): number {
  return parseRecallImportance(content) ?? ingestImportanceScore(category);
}

export interface StampResult {
  /** The (possibly unchanged) content. */
  content: string;
  /** Did the content actually change? (idempotent no-op ⇒ false) */
  changed: boolean;
  /** Why it was skipped, when changed=false and it wasn't already correct. */
  skipped?: "pinned" | "already" | "no-frontmatter-nocreate";
}

/**
 * Persist the 1–5 score into a page's `recall_importance:` frontmatter key,
 * SURGICALLY (single-line insert or update — never a yaml.dump reformat).
 *
 * Policy (write-once-at-ingest, author-respecting):
 *   - `recall_importance_pinned: true` ⇒ never touch (author override).
 *   - key absent ⇒ insert it (the write-time assignment).
 *   - key present:
 *       - `force=false` (default) ⇒ leave as-is (already assigned at ingest), even
 *         if the value differs — re-grading is an explicit `force` action.
 *       - `force=true` ⇒ update to the new score.
 *   - no frontmatter block: create a minimal one unless `createFrontmatter=false`.
 *
 * @throws never — pure string transform.
 */
export function stampRecallImportance(
  content: string,
  score: number,
  opts: { force?: boolean; createFrontmatter?: boolean } = {},
): StampResult {
  const force = opts.force ?? false;
  const createFrontmatter = opts.createFrontmatter ?? true;
  if (!isValidScore(score)) {
    // refuse to write an out-of-range score; treat as no-op
    return { content, changed: false, skipped: "already" };
  }
  if (isRecallImportancePinned(content)) return { content, changed: false, skipped: "pinned" };

  const { frontmatter, body } = splitFrontmatter(content);

  if (frontmatter === null) {
    if (!createFrontmatter) return { content, changed: false, skipped: "no-frontmatter-nocreate" };
    const block = `---\n${RECALL_IMPORTANCE_KEY}: ${score}\n---\n\n`;
    return { content: block + content, changed: true };
  }

  // Locate the existing score line by key prefix (column 0) and a digits-only
  // value; the replacement rewrites that one line and leaves the rest untouched.
  const prefix = `${RECALL_IMPORTANCE_KEY}:`;
  const fmLines = frontmatter.split("\n");
  // The value shape accepted here must equal what the shared reader unquotes, or a
  // quoted `"4"` is appended-after instead of replaced and reads back as 4 (codex r1).
  const unquote = (v: string) => v.replace(/^["'](.*)["']$/, "$1");
  const at = fmLines.findIndex(
    (ln) => ln.startsWith(prefix) && /^\d+$/.test(unquote(ln.slice(prefix.length).trim())),
  );
  if (at !== -1) {
    if (!force) return { content, changed: false, skipped: "already" };
    const existing = parseRecallImportance(content);
    if (existing === score) return { content, changed: false, skipped: "already" };
    fmLines[at] = `${prefix} ${score}`;
    return { content: rebuild(fmLines.join("\n"), body), changed: true };
  }

  // key absent in an existing block → append a line (preserve trailing newline shape)
  const sep = frontmatter.endsWith("\n") ? "" : "\n";
  const newFm = `${frontmatter}${sep}${RECALL_IMPORTANCE_KEY}: ${score}`;
  return { content: rebuild(newFm, body), changed: true };
}

/** Reassemble a document from a frontmatter block + body. */
function rebuild(frontmatter: string, body: string): string {
  return `---\n${frontmatter}\n---\n${body}`;
}
