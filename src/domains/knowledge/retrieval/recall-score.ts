/**
 * Composite recall scoring (relevance x recency x importance), read from current
 * settings at query time. Shared by recall and the knowledge store.
 */

/** Default recency half-life (days) for composite recall when none is supplied. */
export const DEFAULT_RECALL_HALF_LIFE_DAYS = 90;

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
    const { resolveSettings } = require("../../config") as typeof import("../../config");
    const models = (resolveSettings({ cwd }).config as {
      models?: { compositeRecall?: boolean; importanceGate?: number };
    }).models;
    if (models?.compositeRecall) {
      return { importanceGate: models.importanceGate ?? 3, halfLifeDays: DEFAULT_RECALL_HALF_LIFE_DAYS };
    }
  } catch { /* settings unreadable → BM25-only default */ }
  return undefined;
}
