/**
 * knowledge — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/knowledge/ may reach a sibling module directly.
 *
 * Folded here (KTD36): knowledge, context, learning.
 */


// ── from src/modules/knowledge ──────────────────────────────────────────
export * from "./bm25";
export * from "./graph-scoring";
export * from "./ingest-importance";
export * from "./knowledge-links-contract";
export * from "./wiki-frontmatter-contract";

// ── T09 work loop (U-LOOP) ───────────────────────────────────────────────────
// The knowledge domain owns the whole recall→research→harvest inner loop: the
// working-set card and its fingerprint, the lazy BM25 index (glossary included),
// the two context sizes, the cheap after-edit refresh, and the ONE automatic wiki
// writer with its journal and revert. Exported here because that writer is the
// only auto wiki writer there is — reaching into `workflows/` for it would be a
// second door onto the same durable surface.
export * from "./glossary";
export {
  DECISION_SCHEMA, HARVEST_WRITER_ID, SCRUBBED_WRITER_BRAND, type WikiWriter, scrubbedWikiWriter, HarvestRefusal, assertScrubbedWriter, guardWikiWrite, assertThisCwdWiki, playbooksRoot, assertThisCwdPlaybook, FORBIDDEN_HARVEST_KEYS, type DecisionPage, renderDecisionPage, type HarvestInput, type NextNeed, type HarvestResult, harvestCasLockDir, harvestDecision, type PlaybookSpanLocation, locatePlaybookSpan, renderPlaybookSpan, type PlaybookSpanInput, type PlaybookSpanContext, type PlaybookSpanResult, replacePlaybookSpan, type PlaybookSpanPlan, planPlaybookSpan, applyPlaybookSpanPlan, locateAnchorOffset, type RevertBlock, type RevertResult, revertHarvest,
} from "./harvest";
export * from "./harvest-journal";
export * from "./lane-bundle";
export * from "./redirect-ledger";
export * from "./redirect-route";
export * from "./refresh-touched";
export * from "./research-packet";
export * from "./wiki-index";
export * from "./working-set";

// ── from src/modules/context ──────────────────────────────────────────
export * from "./fs-scanner";
export * from "./memory-adapter";
export * from "./protect-chunks-cli";
export * from "./recall";
export * from "./recall-protect";

// ── from src/modules/learning ──────────────────────────────────────────
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

export * from "./knowledge-graph-contract";
export * from "./graph-query";
// The /guild:learn router (G10 R1-R2): only what the compiled CLI consumes is public.
export { parseLearnArgs, routeLearn, SPARSE_TRACKED_FILE_LIMIT, type LearnTargetFacts } from "./learn-route";
export * from "./wiki-lint-knowledge";

// ── Knowledge core (3.4.0, layout 3) ─────────────────────────────────────────
export { writeWikiPage, recoverWikiWrites, type WikiWriteResult } from "./wiki-write";
export { recordReflectionLessons } from "./memory-lessons";
export { allocateRetrievalId, writeCallBinding, finalizeRetrievalLocked, finalizeRunClaims, writeRetrievalEnvelope, finalizeWithSessionBinding, sweepRetrievalSpool, retrievalSpoolStatus } from "./retrieval-spool";
export { contentDigest } from "./retrieval-ledger";
export { type KnowledgeItemKind, type KnowledgeResult } from "./store-model";
export { createLocalStore, KnowledgeStoreInactiveError } from "./store-local";
export { queryWithWorkspaceScope, queryWorkspaceSync } from "./store-workspace";
export { mutateEdgeDocument } from "./edge-document";
export { recallQueryKey } from "./query-key";
export { intakeKnowledgeBlock, storeHitPath } from "./store-recall";

// ── Local vectors (3.4.0) ────────────────────────────────────────────────────
export { configuredEmbeddingModelId } from "./embedder";
export { readManifest } from "./embedding-store";
export { mergeIfNeeded, runEmbeddingJob, runMergeJob } from "./embedding-job";

// ── Remote stores (3.4.0) ────────────────────────────────────────────────────
export { createKnowledgeStore } from "./store-composite";
export { createRemoteStore } from "./remote-factory";
export { publishRepo } from "./remote-publisher";
