/**
 * review — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/review/ may reach a sibling module directly.
 *
 * Folded here (KTD36): review, quality. receipts/ holds the review, handoff and
 * result contracts (moved from distribution); quality/ the quality gate catalog.
 */

export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

export {
  type AdvisorEntry,
  type AdvisorRecommendation,
  ADVISORY_BACKENDS,
  ADVISORY_CONFIDENCE,
  ADVISORY_PHASES,
  ADVISORY_RECORD_SCHEMA,
  ADVISORY_SUBSTRATES,
  type AdvisoryBackend,
  type AdvisoryConfidence,
  type AdvisoryPhase,
  type AdvisoryRecord,
  type AdvisorySubstrate,
  appendAdvisoryRecord,
  type AppendFsSeam,
  type AppendResult,
  DEFAULT_ADVISORY_SUBSTRATE,
  makeAdvisoryRecord,
  validateAdvisoryRecord,
} from "./receipts/advisory-record";
export {
  ALLOWED_FINAL_STATUS,
  verifyCodexReviewTrail,
} from "./broker/codex-review-trail";
export {
  ALLOWED_INJECTION_CLEAN_VALUES,
  ALLOWED_TOP_LEVEL_KEYS,
  extractHandoffEnvelope,
  type HandoffStatus,
  type HandoffTier,
  type HandoffV2,
  type HandoffValidationResult,
  isHandoffV2,
  NOTES_MAX_CHARS,
  SUMMARY_MAX_CHARS,
  validateHandoffV2,
} from "./receipts/handoff-v2";
export {
  CONTRACT_VALIDATORS,
  type ContractStatus,
  DEFERRED_CONTRACTS,
  EXISTING_CONTRACTS,
  findContract,
  PHASE1_NORMALIZER_TARGETS,
  RESULT_CONTRACTS,
  type ResultContractEntry,
  type ValidatorKind,
} from "./receipts/result-contracts";
export {
  evaluateGatePass,
  type GatePassConditions,
  type GatePassVerdict,
  sha256Hex,
} from "./receipts/review-gate-pass";
export {
  type FileRefV1,
  INVOCATION_ADAPTER_JOIN_FIELDS,
  invocationAdapterMismatch,
  REVIEW_INVOCATION_SCHEMA,
  type ReviewInvocationV1,
  validateReviewInvocationV1,
} from "./receipts/review-invocation";
export {
  planReviewPairing,
  type PlanReviewPairingInput,
  progressForOutcome,
  progressScenariosForPair,
  type ReviewIdentityTrust,
  type ReviewLifecycleOutcome,
  type ReviewPairingPlan,
  type ReviewPairingStatus,
  type ReviewServedEvidence,
} from "./receipts/review-pairing";
export {
  isReviewProgressState,
  makePolicySkipProgress,
  makeReviewProgressEvent,
  REVIEW_PROGRESS_SCHEMA,
  REVIEW_PROGRESS_STATES,
  type ReviewIndependence,
  type ReviewProgressContext,
  type ReviewProgressEvent,
  type ReviewProgressInput,
  type ReviewProgressState,
  validateReviewProgressEvent,
  type ValidationResult,
} from "./receipts/review-progress";
export {
  parseReviewResult,
  type ReviewFindingV1,
  type ReviewResultMinimal,
  type ReviewResultV1,
  validateReviewResultV1Strict,
} from "./receipts/review-result";
export {
  isQualitySkillId,
  listQualitySkillIds,
  QUALITY_GATE_SKILL_ID,
  type QualitySkillId,
} from "./quality/quality-catalog";
export {
  type BoundedRepairResult,
  normalizeResult,
  normalizeWithRepair,
} from "./receipts/result-normalizer";
