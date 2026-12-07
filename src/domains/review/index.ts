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
