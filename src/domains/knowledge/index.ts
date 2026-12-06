/**
 * knowledge — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/knowledge/ may reach a sibling module directly.
 *
 * Folded here (KTD36): knowledge, context, learning.
 */


// ── from src/modules/knowledge ──────────────────────────────────────────
export {
  bm25Score,
  TOKEN_RE,
  tokenize,
  tokenizeIdentifierAware,
} from "./index/bm25";
export {
  buildProximityBonuses,
  confidenceBonus,
  importanceMultiplier,
  PROXIMITY_WEIGHT,
  rankKgNodes,
  scoreNode,
  termMatchScore,
} from "./sources/graph/graph-scoring";
export {
  ingestImportanceScore,
  isRecallImportancePinned,
  isValidScore,
  parseRecallImportance,
  RECALL_IMPORTANCE_KEY,
  RECALL_IMPORTANCE_PINNED_KEY,
  resolveRecallImportance,
  stampRecallImportance,
  type StampResult,
  wikiPageCategory,
} from "./write/ingest-importance";
export {
  type CanonicalEdge,
  type CanonicalNode,
  KNOWLEDGE_LINKS_EDGE_SCHEMA_VERSION,
  KNOWLEDGE_LINKS_PROVENANCE_SCHEMA_VERSION,
  KNOWLEDGE_RECALL_SCHEMA_VERSION,
  type KnowledgeLinksDoc,
} from "./sources/graph/knowledge-links-contract";
export {
  isWikiConfidenceLevel,
  isWikiPageType,
  isWikiSensitivityLevel,
  WIKI_CONFIDENCE_LEVELS,
  WIKI_FRONTMATTER_FIELDS,
  WIKI_PAGE_TYPES,
  WIKI_SENSITIVITY_LEVELS,
  WIKI_TYPE_TO_DIR,
  type WikiConfidenceLevel,
  type WikiFrontmatterField,
  type WikiPageType,
  type WikiSensitivityLevel,
} from "./sources/wiki/wiki-frontmatter-contract";

// ── T09 work loop (U-LOOP) ───────────────────────────────────────────────────
// The knowledge domain owns the whole recall→research→harvest inner loop: the
// working-set card and its fingerprint, the lazy BM25 index (glossary included),
// the two context sizes, the cheap after-edit refresh, and the ONE automatic wiki
// writer with its journal and revert. Exported here because that writer is the
// only auto wiki writer there is — reaching into `workflows/` for it would be a
// second door onto the same durable surface.
export {
  type Glossary,
  GLOSSARY_SCHEMA,
  GLOSSARY_TERM_TOKEN_CAP,
  type GlossaryTerm,
  type MatchedTerms,
  matchTerms,
  parseGlossary,
  readGlossaryAt,
  renderTermsChapter,
  resolveGlossary,
  type ResolveGlossaryOptions,
} from "./sources/wiki/glossary";
export {
  DECISION_SCHEMA, HARVEST_WRITER_ID, SCRUBBED_WRITER_BRAND, type WikiWriter, scrubbedWikiWriter, HarvestRefusal, assertScrubbedWriter, guardWikiWrite, assertThisCwdWiki, playbooksRoot, assertThisCwdPlaybook, FORBIDDEN_HARVEST_KEYS, type DecisionPage, renderDecisionPage, type HarvestInput, type NextNeed, type HarvestResult, harvestCasLockDir, harvestDecision, type PlaybookSpanLocation, locatePlaybookSpan, renderPlaybookSpan, type PlaybookSpanInput, type PlaybookSpanContext, type PlaybookSpanResult, replacePlaybookSpan, type PlaybookSpanPlan, planPlaybookSpan, applyPlaybookSpanPlan, locateAnchorOffset, type RevertBlock, type RevertResult, revertHarvest,
} from "./write/harvest";
export {
  findOp,
  HARVEST_JOURNAL_SCHEMA,
  harvestHistoryPath,
  type HarvestInverse,
  type HarvestInverseFile,
  type HarvestJournal,
  harvestJournalPath,
  type HarvestOp,
  type HarvestRefuseReason,
  type HarvestStatus,
  type HarvestTrigger,
  isTerminalHarvestStatus,
  type JournalOptions,
  newOpId,
  readHarvestJournal,
  readInverse,
  recordInverse,
  RESUMABLE_STATUSES,
  resumableOps,
  sha256,
  TERMINAL_STATUSES,
  upsertOp,
  writeHarvestJournal,
} from "./write/harvest-journal";
export {
  assertNoSpecialistBundle,
  buildLaneBundle,
  type BuildLaneBundleInput,
  type BundleCheck,
  type BundleViolation,
  LANE_BUNDLE_SCHEMA,
  LANE_BUNDLE_TOKEN_CAP,
  type LaneBundle,
  type LaneBundleHit,
  renderSpecialistBundle,
  SPECIALIST_BUNDLE_MARKER,
  SPECIALIST_BUNDLE_TOKEN_CAP,
  type SpecialistBundleInput,
  validateLaneBundle,
} from "./context/lane-bundle";
export {
  CORRECTION_MAX_CHARS,
  type LedgerOptions,
  readRedirectLedger,
  recordRedirect,
  type RecordRedirectInput,
  type RecordRedirectResult,
  REDIRECT_HARVEST_THRESHOLD,
  REDIRECT_LEDGER_SCHEMA,
  type RedirectEntry,
  type RedirectLedger,
  RedirectLedgerError,
  redirectLedgerPath,
  TOPIC_KEY_RE,
  writeRedirectLedger,
} from "./write/redirect-ledger";
export {
  type RedirectPlaybookTarget,
  renderRedirectReplacement,
  routeRedirect,
  type RouteRedirectInput,
  type RouteRedirectResult,
} from "./write/redirect-route";
export {
  knowledgeLinksPath,
  refreshTouched,
  type RefreshTouchedOptions,
  type RefreshTouchedResult,
} from "./publish/refresh-touched";
export {
  buildResearchPacket,
  MAX_CONCLUSIONS,
  MAX_QUESTIONS,
  type PacketOptions,
  readResearchPacket,
  RESEARCH_PACKET_SCHEMA,
  type ResearchEvidence,
  type ResearchPacket,
  researchPacketPath,
  researchScratchDir,
  storeResearchSource,
  type WritePacketInput,
  writeResearchPacket,
} from "./context/research-packet";
export {
  DEFAULT_MAX_HITS,
  DEFAULT_MIN_SCORE,
  type IndexOptions,
  rankWikiDocuments,
  type RecallBackend,
  type Reranker,
  type SearchHit,
  type SearchOptions,
  type SearchResult,
  searchWiki,
} from "./index/wiki-index";
export {
  buildWorkingSetCard,
  type BuildWorkingSetInput,
  computeFingerprint,
  estimateTokens,
  type FingerprintOptions,
  fingerprintsMatch,
  hashOpenQuestions,
  loadWorkingSet,
  readWorkingSet,
  WORKING_SET_SCHEMA,
  WORKING_SET_TOKEN_CAP,
  type WorkingSet,
  workingSetCardPath,
  type WorkingSetFingerprint,
  type WorkingSetLoad,
  writeWorkingSet,
} from "./context/working-set";

// ── from src/modules/context ──────────────────────────────────────────
export {
  fsScan,
  type FsScanHit,
  type FsScanOpts,
  type FsScanResult,
} from "./sources/wiki/fs-scanner";
export {
  type MemoryCapabilities,
  type MemoryPayload,
  type MemoryQuery,
  type MemoryReceipt,
  type MemoryTransport,
  queryGuildMemory,
  selectMemoryTransport,
} from "./remote/memory-adapter";
export {
  classifyStructuralIntent,
  type CompositeConfig,
  compositeScore,
  DEFAULT_RECALL_HALF_LIFE_DAYS,
  DEFAULT_RECALL_SCORE_THRESHOLD,
  hashQuery,
  instrumentedRetrieval,
  readRetrievalLedger,
  recall,
  type RecallOpts,
  type RecallResult,
  recallRetrievalContext,
  type RecallSource,
  recencyDecay,
  resolveCompositeConfig,
  resolveRecallBeforeRead,
  resolveRecallScoreThreshold,
  retrievalLedgerReport,
} from "./retrieval/recall";
export {
  type ClassifyOpts,
  classifyTrustTier,
  containsRecallTag,
  neutralizeRecallTags,
  protectChunks,
  type ProtectChunksOpts,
  type ProtectChunksResult,
  type ProtectedChunk,
  protectFields,
  type RawRecallHit,
  RECALL_INTEGRITY_DIRECTIVE,
  type TrustTier,
} from "./retrieval/recall-protect";

// ── from src/modules/learning ──────────────────────────────────────────
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

export { type GraphEdge, type GraphNode, NODE_CATEGORIES } from "./sources/graph/knowledge-graph-contract";
export {
  type DeadCodeOptions,
  type DeadCodeResult,
  type Direction,
  ENTRY_POINT_NAMES,
  type EntryPointSources,
  EVIDENCE_TIER,
  type EvidenceNode,
  type EvidenceTier,
  type GraphView,
  isEntryPoint,
  kgDeadCode,
  kgEntryPoints,
  kgNeighbors,
  kgTrace,
  type NeighborsResult,
  nodeRelPath,
  resolveEntryPointConfig,
  resolveSeeds,
  simpleName,
  type TraceEdge,
  type TraceResult,
} from "./sources/graph/graph-query";
// The /guild:learn router (G10 R1-R2): only what the compiled CLI consumes is public.
export { parseLearnArgs, routeLearn, SPARSE_TRACKED_FILE_LIMIT, type LearnTargetFacts } from "./sources/graph/learn-route";
export { type KnowledgeLintFinding, lintKnowledgeNodes } from "./sources/wiki/wiki-lint-knowledge";

// ── Knowledge core (3.4.0, layout 3) ─────────────────────────────────────────
export { writeWikiPage, recoverWikiWrites, type WikiWriteResult } from "./write/wiki-write";
export { recordReflectionLessons } from "./sources/memory/memory-lessons";
export { allocateRetrievalId, writeCallBinding, finalizeRetrievalLocked, finalizeRunClaims, writeRetrievalEnvelope, finalizeWithSessionBinding, sweepRetrievalSpool, retrievalSpoolStatus } from "./retrieval/retrieval-spool";
export { contentDigest } from "./retrieval/retrieval-ledger";
export { type KnowledgeItemKind, type KnowledgeResult } from "./model/store-model";
export { createLocalStore, KnowledgeStoreInactiveError } from "./index/store-local";
export { queryWithWorkspaceScope, queryWorkspaceSync } from "./index/store-workspace";
export { mutateEdgeDocument } from "./sources/graph/edge-document";
export { recallQueryKey } from "./retrieval/query-key";
export { intakeKnowledgeBlock, storeHitPath } from "./retrieval/store-recall";

// ── Local vectors (3.4.0) ────────────────────────────────────────────────────
export { configuredEmbeddingModelId } from "./embed/embedder";
export { readManifest } from "./embed/embedding-store";
export { mergeIfNeeded, runEmbeddingJob, runMergeJob } from "./embed/embedding-job";

// ── Remote stores (3.4.0) ────────────────────────────────────────────────────
export { createKnowledgeStore } from "./index/store-composite";
export { createRemoteStore } from "./remote/remote-factory";
export { publishRepo } from "./remote/remote-publisher";

// ── Wiki lint and the importance grader's shared predicates ──────────────────
export { DEFAULT_CONCERN_ENUM, type LabelTaxonomy, lintWiki, readLabelTaxonomy } from "./sources/wiki/wiki-lint-checks";
export {
  type FmSplit,
  STRUCTURAL_BASENAMES,
  fmValue,
  isProvenance,
  splitFrontmatter as wikiImportanceSplitFrontmatter,
} from "./index/wiki-importance";

// ── Recall CLI (src/runtime/cli/recall.ts) ───────────────────────────────────
export { type ConsumerKind, recordKnowledgeUse } from "./retrieval/retrieval-ledger";
export { phaseStartRecall } from "./context/phase-start";
export {
  buildUnifiedGraph,
  deriveGraphFromProductMap,
  type FsReadSeam,
  guardChildWikiReads,
  isChildWikiPath,
  loadDependencyGraphArtifact,
  type ReaderResult,
  realReadSeam,
} from "./publish/dependency-graph-reader";
export {
  DEPENDENCY_GRAPH_SCHEMA_VERSION,
  DEPENDENCY_GRAPH_V1_EXAMPLE,
  type DependencyEdge,
  type DependencyGraphV1,
  type DependencyNode,
  isDependencyGraphV1,
  REASON_MAX_LEN,
  runSelfCheck,
  validateDependencyGraphV1,
  type ValidationResult,
} from "./publish/dependency-graph-schema";
export {
  type IngestCandidate,
  ingestSimilarity,
  type IngestSimilarityResult,
  normalizeCategory,
  readIngestGate,
} from "./write/ingest-similarity";
export {
  type KBDiffItem,
  type KBManifest,
  type KBManifestEntry,
  rollbackKB,
  type RollbackPlan,
  snapshotKB,
  type SnapshotResult,
  verifyAgainstSnapshot,
  type VerifyResult,
} from "./sources/graph/kb-snapshot";
