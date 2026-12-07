/**
 * evolve — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/evolve/ may reach a sibling module directly.
 *
 * Subfolders: evals/, pipeline/, reflect/. Named exports only.
 */
// ── evals — eval matrices, traceability, routing A/B, TaskCell policy, goal/task schema ──
export {
  GOAL_SCHEMA_VERSION,
  GOAL_V1_EXAMPLE,
  TASK_GROUP_SCHEMA_VERSION,
  TASK_GROUP_V1_EXAMPLE,
  isGoalV1,
  isTaskGroupV1,
  selectGoalSurface,
  validateGoalV1,
  validateTaskGroupV1,
  type GoalSurface,
  type PoverGoalV1,
  type TaskGroupTask,
  type TaskGroupV1,
  type ValidationResult as GoalTaskValidationResult,
} from "./evals/goal-task-schema";
export {
  TASK_CELL_POLICY_EVAL_OBSERVATION_SCHEMA,
  evaluateTaskCellPolicyPromotion,
  type TaskCellPolicyEvalObservationV1,
  type TaskCellPolicyPromotionThresholds,
  type TaskCellPolicyPromotionInput,
  type TaskCellPolicyPromotionResult,
} from "./evals/task-cell-policy-eval";
export {
  generateTestMatrix,
  type TestMatrixReport,
} from "./evals/define-test-matrix";
export {
  TRACE_STAGES,
  checkTraceability,
  TRACE_CHAIN_EXAMPLE,
  runSelfCheck as runTraceabilitySelfCheck,
  type TraceChain,
  type TraceUnmet,
  type TraceOrphan,
  type TraceabilityReport,
} from "./evals/define-traceability";
export {
  canonicalJSON,
  deepEqualCanonical,
  compareRoutingAb,
} from "./evals/routing-ab-contract";
export {
  collectBenchmarkGuildArtifacts,
} from "./evals/benchmark-guild-artifacts";
export {
  buildReport as buildFlipReport,
  validateGrading,
  type Grading,
} from "./evals/flip-report";

// ── pipeline — evolve targets, delta, apply, compact history, run plan ──
export {
  EVOLVE_DELTA_SCHEMA,
  EVOLVE_TARGETS,
  HUMAN_ONLY_TARGETS,
  AUTO_PATH_TARGETS,
  isEvolveTarget,
  evolveHome,
  EvolveTargetRefusal,
  classifyAutoPath,
  assertAutoPathAllowed,
  assertNotPermissionEdit,
  blockUnits,
  classifyPermissionContent,
  isPermissionSentence,
  sentences,
  classifyFileClass,
  routeCheckpointVerdict,
  type EvolveTarget,
  type EvolveHome,
  type EvolveRefusalKind,
  type AutoPathVerdict,
  type BlockUnit,
  type PermissionContentReason,
  type PermissionContentVerdict,
  type FileClassVerdict,
  type CheckpointRoute,
} from "./pipeline/evolve-targets";
export {
  EVOLVE_DELTA_OPS,
  sha256,
  findLatestOnlyViolation,
  lintReplacement,
  renderCuratorSpan,
  isCuratorSpan,
  assertCheapCurator,
  planEvolveDelta,
  type EvolveDeltaOp,
  type EvolveDelta,
  type CuratorSpanInput,
  type EvolveDeltaPlan,
} from "./pipeline/evolve-delta";
export {
  EVOLVE_HISTORY_SCHEMA,
  compactHistoryPath,
  readCompactHistory,
  recordEvolveDelta,
  rollbackEvolve,
  type EvolveHistoryEntry,
  type EvolveHistory,
  type HistoryOptions,
  type RollbackStatus,
  type RollbackStep,
  type RollbackResult,
} from "./pipeline/compact-history";
export {
  projectTargetRoot,
  assertProjectHome,
  candidatePath,
  applyEvolveDelta,
  type EvolveApplyContext,
  type EvolveApplyResult,
} from "./pipeline/evolve-apply";
export {
  findLiveSkillDir,
  baselineHash,
  buildPipelineMd,
} from "./pipeline/evolve-loop";

// ── reflect — learning candidates, signatures, checkpoints, backstop ──
export {
  LEARNING_CANDIDATE_SCHEMA,
  LEARNING_CANDIDATE_TYPES,
  recommendedDestination,
  promotionGate,
  makeLearningCandidate,
  isValidLearningCandidate,
  deriveLearningCandidates,
  type LearningCandidateType,
  type Confidence,
  type Impact,
  type CandidateScope,
  type RecommendedDestination,
  type PromotionGate,
  type LearningCandidate,
} from "./reflect/learning-candidate";
export {
  classifyMemory,
  classifyWiki,
  classifyKnowledgeGraph,
  classifyDomainModel,
  classifyAgentDef,
  classifySkillDef,
  classifyAgentTemplate,
  classifySkillTemplate,
  classifyConfig,
  classifyTaskTracking,
  classifyWorkflowRules,
  classifyReviewPolicy,
  classifyPhase,
  type ArtifactSet,
  type HandoffV2Block,
  type ProvenanceTouched,
  type Verdict,
  type PhaseVerdict,
} from "./reflect/learning-signatures";
export {
  VALID_PHASES,
  DECISION_TARGETS,
  ALL_NONE_DECISIONS,
  VALID_EDGE_TYPES,
  ALLOWED_NODE_PREFIXES,
  FORBIDDEN_NODE_PREFIXES,
  writeCheckpoint,
  type CheckpointPhase,
  type CheckpointDecisions,
  type KnowledgeLink,
} from "./reflect/learning-checkpoint";
export {
  PHASE_TOKEN_TO_CHECKPOINT,
  parsePhasesLogPhases,
  runLearningBackstop,
  type BackstopResult,
} from "./reflect/learning-backstop";
export {
  classifyRunLearning,
  decideGitHubIssueFiling,
  draftPluginGitHubIssue,
  type RunLearningFinding,
  type RunLearningClassification,
  type GitHubIssueDraft,
} from "./reflect/run-learning-classifier";

// MHRC-MOD-004: this domain binds host-facing contracts (the lifecycle public
// index), so it states the public-API contract version it was built against.
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;
