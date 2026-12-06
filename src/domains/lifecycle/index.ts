/**
 * lifecycle — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/lifecycle/ may reach a sibling module directly.
 *
 * Folded here (KTD36): lifecycle, documents, initiatives, intake, loops, operations.
 */


// ── from src/modules/lifecycle ──────────────────────────────────────────
// MH-02 host-neutral core (`guild.runtime.contracts.v1`). Exported here because
// this index is the module's stable public entrypoint, and the module-boundary
// checker requires cross-module consumers (MH-03 adapters, MH-04 transports,
// MH-06 observability) to import through it rather than reach into `workflows/`.
// The dependency direction is one-way: these five files import nothing outside
// the declared core, so exporting them cannot pull a host, hook, wrapper,
// launcher, transport, benchmark, or website surface into a consumer.
//
// ORDERING INVARIANT — the neutral block stays FIRST in this file. It is the
// only import-closed region of the module: it has no outward module edges, so
// nothing it requires can re-enter this index. Everything below it does have
// outward edges (config, dispatch, state, host-runtime, …), and host-runtime's
// public entrypoint imports the neutral core back out of here. Re-entering this
// index while a lane export is still initializing must therefore find the
// neutral surface already bound; listing the neutral block last leaves
// `neutralFreeze` and friends undefined on that path.
export {
  NEUTRAL_CONTRACT_VERSION,
  NEUTRAL_DISPOSITIONS,
  NEUTRAL_EVENT_NAMES,
  NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V3,
  NEUTRAL_EVENT_NAMES_V2,
  NEUTRAL_NORMATIVE_EVENT_VERSION,
  NEUTRAL_OUTCOME_TYPES,
  NEUTRAL_REASON_CODES,
  isNeutralDisposition,
  isNeutralEventName,
  isNeutralReasonCode,
  mapLegacyNeutralEventName,
  neutralCanonicalJson,
  neutralFreeze,
  neutralOutcome,
  neutralSha256Hex,
  type NeutralDisposition,
  type NeutralEventName,
  type NeutralOutcome,
  type NeutralOutcomeBinding,
  type NeutralOutcomeType,
  type NeutralReasonCode,
  type NeutralSupportStatus,
} from "./neutral-runtime-contracts";
export {
  evaluateNeutralAdmission,
  evaluateNeutralCapability,
  evaluateNeutralGate,
  evaluateNeutralPolicy,
  freezeNeutralCapabilitySnapshot,
  neutralCapabilitySnapshotHash,
  type NeutralCapabilityFact,
  type NeutralCapabilitySnapshot,
  type NeutralGate,
  type NeutralPolicy,
} from "./neutral-gate-policy";
export {
  applyNeutralLifecycleEvent,
  neutralAdmissionContextSnapshotHash,
  neutralInitialLifecycleState,
  neutralLifecycleEquivalent,
  neutralLifecycleFingerprint,
  type NeutralLifecycleEvent,
  type NeutralLifecycleState,
} from "./neutral-lifecycle-machine";
// KTD36/R52: named re-export — the four NEUTRAL_FULL_SUITE_*/RUNTIME_MAJORS
// decision tables stay domain-internal (no outside consumer; coverage orphan rule).
export {
  NEUTRAL_SCENARIO_SUITE_ID,
  NEUTRAL_SCENARIO_SUITE_VERSION,
  NEUTRAL_CORE_WAVE_OWNER,
  NEUTRAL_EVIDENCE_PROFILES,
  NEUTRAL_CORE_SCENARIOS,
  validateNeutralScenarioRegistry,
  NEUTRAL_UNEVALUATED_SUPPORT,
  NEUTRAL_SUPPORT_TRANSITIONS,
  applyNeutralSupportTransition,
  deriveNeutralSupportClaim,
  NEUTRAL_REQUIRED_CORE_SCENARIO_IDS,
  NEUTRAL_RECEIPT_REF_SCHEMA,
  NEUTRAL_RECOGNIZED_RUNTIME_MAJOR,
  NEUTRAL_RECOGNIZED_PLATFORMS,
  NEUTRAL_RECOGNIZED_HOST_IDS,
  NEUTRAL_RECOGNIZED_ADAPTER_MAJOR,
  NEUTRAL_EVIDENCE_FRESHNESS_VERDICTS,
  NEUTRAL_CONFORMANCE_AUTHORITY_SCHEMA,
  NEUTRAL_ATTESTATION_REF_SCHEMA,
  NEUTRAL_ATTESTATION_SCHEME,
  NEUTRAL_ATTESTATION_CHAIN_LENGTH,
  NEUTRAL_ATTESTATION_MESSAGE_CHAINS,
  NEUTRAL_ATTESTATION_CHECKSUM_CHAINS,
  NEUTRAL_ATTESTATION_CHAINS,
  NEUTRAL_ATTESTATION_TREE_HEIGHT,
  NEUTRAL_ATTESTOR_TRUST_ROOT,
  NEUTRAL_RECOGNIZED_JOURNAL_ATTESTORS,
  NEUTRAL_MINIMUM_ATTESTOR_QUORUM,
  NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN,
  NEUTRAL_EVIDENCE_IDENTITY_FIELDS,
  isNeutralRecognizedRuntimeVersion,
  unrecognizedNeutralIdentityFields,
  unrecognizedNeutralHostFields,
  neutralReceiptReference,
  neutralJournalGenesis,
  neutralJournalEntryCommitment,
  neutralAttestationDigest,
  neutralAttestationReference,
  neutralAttestorVerificationKey,
  neutralVerifyAttestationSignature,
  neutralAttestationVerifies,
  evaluateNeutralConformanceDecision,
} from "./neutral-conformance-core";
export type {
  NeutralWaveOwner,
  NeutralEvidenceProfile,
  NeutralScenarioEvidenceRequirement,
  NeutralScenarioDefinition,
  NeutralSupportRecord,
  NeutralSupportTransitionRule,
  NeutralSupportTransitionResult,
  NeutralSupportClaim,
  NeutralEvidenceFreshnessVerdict,
  NeutralEvidenceIdentity,
  NeutralRuntimeBinding,
  NeutralConformanceAuthority,
  NeutralReceiptJournalEntry,
  NeutralJournalAttestation,
  NeutralAttestorVerificationKey,
  NeutralScenarioResult,
  NeutralConformanceEvidence,
} from "./neutral-conformance-core";
export {
  NEUTRAL_CORE_MEMBERS,
} from "./neutral-core-boundary";
// A21-S — the owner-packet assembly spine. Pure, and import-closed against the
// two neutral-core files above; exported here for the same reason they are, so
// the release emitter and the promotion gate reach it through the module's
// public entrypoint rather than into `workflows/`.
export {
  NEUTRAL_ASSEMBLY_PACKET_SCHEMA,
  NEUTRAL_CONFORMANCE_OWNER_KEYS,
  NEUTRAL_CONFORMANCE_OWNER_SCENARIO_COUNTS,
  NEUTRAL_OWNER_SCENARIO_IDS,
  NEUTRAL_REQUIRED_SUITE_SCENARIO_COUNT,
  NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS,
  assembleNeutralConformanceEvidence,
  type NeutralOwnerConformancePacket,
} from "./neutral-conformance-assembly";
// A21-7 — the MH-07 owner evaluator. Exported here for the same reason as the
// spine above, so the conformance assembler reaches this owner through the
// module's public entrypoint rather than into `workflows/`. It consumes the
// neutral files above plus the already-declared `kernel` public contract, so it
// adds no module dependency.
export {
  MH07_DOMAIN_GRAPH_SCOPE,
  MH07_DOMAIN_TREE_ROLES,
  MH07_MODULE_FOLD_INDEX,
  MH07_SCENARIO_IDS,
  evaluateNeutralModuleBoundaries,
  mh07ScanDependencyGraph,
  mh07UnclassifiedSources,
  type Mh07ConformanceResult,
} from "./module-boundary-conformance-evaluator";
// A21-8 — the MH-08 owner evaluator (module `migrations`). Here beside MH-07, not in
// `state`, because it consumes the neutral files above and state sits below lifecycle.
export {
  MH08_MODES,
  MH08_PROVENANCE_ALLOWLIST,
  MH08_SCOPE_FIELDS,
  appendMigrationDecision,
  compareMigrationOutcomes,
  evaluateHostCutoverConformance,
  openMigrationJournal,
  readMigrationJournal,
  resolveEffectiveSelection,
  type Mh08ComparisonDifference,
  type Mh08ComparisonVerdict,
  type Mh08DecisionRecord,
  type Mh08EvaluationResult,
  type Mh08JournalHandle,
  type Mh08OwnerPacket,
  type Mh08Scope,
} from "./runs/controller/host-cutover-controller";

export {
  markLaneDeadFromArgs,
  parseMarkLaneDeadArgs,
  type MarkLaneDeadArgs,
} from "./runs/record/mark-lane-dead";
export {
  parseResumeLanesArgs,
  scanResumableLanes,
  type ResumableLane,
  type ResumeLanesArgs,
} from "./runs/record/resume-lanes";
export {
  calcDelayMs,
  loadRetryOpts,
  runWithRetry,
  type BackoffStrategy,
  type ExhaustionSignal,
  type RetryOpts,
  type RetryOutcome,
  type SleepFn,
} from "./loops/retry-lane";
export {
  BindingRejectedError,
  assertWritableBinding,
  closeRunBinding,
  completePendingSubstantiveOperation,
  initializeRunBindingExclusion,
  loadRunBinding,
  mintRunBinding,
  pendingSubstantiveOperationPath,
  readHookBindingEnvelope,
  readPendingSubstantiveOperation,
  readRunBindingRecord,
  reopenRunBinding,
  runBindingPath,
  stagePendingSubstantiveOperation,
  validateRunBindingRecord,
  verifyRunBinding,
  withRunBindingExclusion,
  type BindingFs,
  type BindingRejectReason,
} from "./runs/controller/run-binding";
export {
  CANONICAL_PHASES,
  CAPABILITY_RUN_START_SNAPSHOT_SCHEMA,
  ResolvedSettingsIntegrityError,
  appendGateOutcome,
  appendPhase,
  assertCanonicalRunId,
  capabilityRunStartIdentityHash,
  createRealEnv,
  createRunLifecycle,
  isCanonicalPhase,
  isCanonicalRunId,
  makeCanonicalRunId,
  readRecordStatusRuns,
  readResolvedSettingsSnapshot,
  readRunStartedAt,
  readWorkspaceKnowledgeConfig,
  updateRunAttachment,
  validateRunId,
  writePluginConfigSnapshot,
  writeResolvedSettingsSnapshot,
  type CapabilityBaselineCaptureEvidence,
  type CloseGateReconciler,
  type CloseRunOpts,
  type CloseRunResult,
  type RunLifecycleEnv,
  type StagedRunStart,
  type StartRunOpts,
  type TargetKind,
} from "./runs/record/run-lifecycle";
export {
  PROGRAM_STATUSES,
  WAVE_STATUSES,
  buildMultiWaveProgram,
  validateRunManifest,
  wireRunManifest,
  type ValidationResult,
  type WireResult,
} from "./runs/record/run-manifest-wiring";
export {
  defaultPreflightProbe,
  detectClaudeNativeAdapterIdentity,
  persistTmuxTeamArgv,
  resolveRunStartDispatchBackend,
  runStartPreflight,
  type PreflightOptions,
  type PreflightProbe,
  type PreflightResult,
  type ResolvedSettingsSnapshot,
} from "./runs/record/runstart-preflight";
export {
  initRunManifest,
  manifestPathFor,
  readRunManifest,
  setProgramStatus,
  upsertWave,
  writeRunManifest,
  type ProgramStatus,
  type RunManifest,
  type Wave,
  type WavePatch,
  type WaveStatus,
} from "./runs/record/write-run-manifest";
export {
  readTaskRunCapReqs,
  taskRunPath,
  writeTaskRun,
  type ApprovalPolicy,
  type AutonomyPolicy,
  type LoopsApplicable,
  type NetworkPolicy,
  type TaskRun,
  type TaskRunBudget,
  type TaskRunBudgetParams,
  type TaskRunCapabilityRequirements,
  type TaskRunCapabilityRequirementsParams,
  type TaskRunDocument,
  type TaskRunHost,
  type TaskRunHostParams,
  type TaskRunIds,
  type TaskRunModelParams,
  type TaskRunParams,
  type TaskRunPermissions,
  type TaskRunPermissionsParams,
  type TaskRunTrace,
} from "./runs/record/write-task-run";

// KTD40/KTD42 — the class-graph overlay merge + validator. User-facing class
// graphs are YAML data (src/surfaces/graphs/); the lifecycle domain owns
// load / merge / validate, and the layout lint executes this export.
export {
  CLASS_DEFAULT_ENTRIES,
  END_NODE_ID,
  PROTECTED_NODE_IDS,
  PROTECTED_NODE_ROLES,
  PROTECTED_NODE_STATIONS,
  RELEASE_GATE,
  RELEASE_ROLE,
  WORKFLOW_CLASSES,
  applyWorkflowGraphOverlay,
  isReleaseShaped,
  validateWorkflowGraphDocument,
  validateWorkflowGraphOverlay,
  type WorkflowClass,
  type WorkflowGraph,
} from "./workflows/graphs/workflow-graph-overlay";
// W01/W02: component compiler and post-expansion protected-path verifier (C8 v2).
// W01-W03: the compiler and phase-composition names consumed outside the domain.
export { COMPONENT_DEFINITION_SEGMENT, compileAttachedComponent, createComponentRegistry, loadComponentRegistry } from "./workflows/components/workflow-component-compiler";
export { PHASE_BINDING_PREFIX, QA_POLICY_SCHEMA_VERSION, composePhase, loadPhaseCompositionInputs, phaseBinding } from "./workflows/components/phase-composition";
// U-TIER (T08 rework-r2): the per-run stable lock. Exported so the dispatch
// instance cap can make "count the run's slots" and "claim one" a single atomic
// step rather than an observation followed by a hopeful write.
export { LOCK_HOLDER_SCHEMA, StableLockTimeoutError, type WithStableLockOpts, breakFilePath, clearReportedLock, clearStaleExclusionSentinel, exclusionSentinelPath, initStableLockfile, inspectExclusion, stableLockPath, withStableLock, withStableLockAsync } from "../state";
// Authority channel: session state, session tokens, and the run-write helper.
// Only the names used outside the domain are published here.
export {
  FAILED_START_DIR,
  closeSessionIfNamesRun,
  countFailedStarts,
  ensureSessionRun,
  isWorkerProcess,
  replaceSessionRun,
  readSessionRecord,
  replaceSessionToken,
  resolveSessionAuthority,
  resolveSessionToken,
  resolveTokenAuthority,
  withSessionLock,
} from "./runs/record/session-run";
export { RUN_CLOSE_RECORD_FILE, hasCloseRecord as hasRunCloseRecord, withRunWrite, type RunWriteFaults } from "./runs/record/run-write";
export { CellsOpenError, recordCellOpen, recordCellSettled } from "./runs/record/cell-records";
// Close sequence: its commit point, repair, and reconcile.
export { ActiveWorkError, collectCorroboratedTouchedTasks, findActiveWork, findTerminalCheckpoint } from "./runs/record/close-facts";
export { ReconcileRefusedError, reconcileParkedRun, repairRunClose } from "./runs/record/close-sequence";
export { finalizeRetrievalRecords, publishClaims, writeClaimFile, writeWorkerClaim, type ClaimContext } from "./runs/controller/worker-claims";

// ── T09 work loop (U-LOOP) ───────────────────────────────────────────────────
// The RUNTIME half of the class graphs: load/merge the authored YAML, carry the
// cursor on the run, and route one closed decision per node. The 5-way
// LearningCheckpoint is a domain function here for the same reason — it rides an
// existing phase boundary and is not a skill (KTD57).
export {
  learningCheckpoint,
} from "./loops/learning-checkpoint-5";
export {
  loadAllClassGraphs,
  loadClassGraph,
} from "./workflows/graphs/workflow-graph-load";
// Workflow dispatch: a class-graph node runs the component it names.
export {
  ComponentDispatchError,
  acceptAssurance,
  admitComponent,
  beginComponentStep,
  bindAttachedPhase,
  completeComponentRound,
  completeComponentStep,
  componentRouteGuard,
  composeAttachedPhase,
  enterComponent,
  exitComponent,
  latestActivationReceipts,
  takeLaneDelivery,
  workflowStatusLines,
  type ComponentPhaseInputs,
  type ComponentRunContext,
  type ComponentStatus,
} from "./workflows/components/workflow-dispatch";
export {
  bindWorkflowCursor,
  normalizeWorkflowDecision,
  readWorkflowCursor,
  routeWorkflowDecision,
  routeWorkflowDecisionAtRun,
  writeWorkflowCursor,
  type CursorBindSource,
  type WorkflowCursor,
} from "./workflows/graphs/workflow-router";
// T16I (KTD33/KTD43): T0-owned writes (redirect harvest, evolve apply) are enqueued
// by their CLIs and drained only by the lead session's hook.
export {
  bindCursorAtRun,
  drainT0Request,
  enqueueT0Request,
  parseT0Receipts,
  routeAtPersistedCursor,
  type T0DrainOutcome,
} from "./runs/queue/t0-queue";
// T09 (KTD38): the KTD16 JSONL append path. The four additive work-loop kinds
// (harvest / redirect / CAS / curator) ride the EXISTING run log, so the
// knowledge domain reaches the writer through this index — there is no third
// JSONL and no second writer.
export {
  appendEvent,
  type AppendOptions,
  archiveDir,
  archivePath,
  assertSafeLaneId,
  assertSafeRunId,
  type AssumptionLoggedEvent,
  type CasEvent,
  type CodexReviewRoundEvent,
  type CuratorEvent,
  type EscalationEvent,
  EVENT_TYPES,
  type GateDecisionEvent,
  type HarvestEvent,
  HOOK_EVENT_NAMES,
  type HookEvent,
  type HookEventName,
  isSafeLaneId,
  isSafeRunId,
  type JsonlEvent,
  LANE_ID_RE,
  laneFallbackPath,
  listArchives,
  liveLogPath,
  lockfileInode,
  lockfileSize,
  lockPath,
  type LoopLayer,
  type LoopRoundEndEvent,
  type LoopRoundStartEvent,
  nextRotationIndex,
  type Phase,
  type PhaseEndEvent,
  type PhaseStartEvent,
  readAllEvents,
  type ReadAllOptions,
  readArchive,
  type ReadSkipRecord,
  type RedirectEvent,
  rotate,
  ROTATION_THRESHOLD_BYTES,
  RUN_ID_RE,
  sidecarPath,
  snapshotLiveLog,
  type SpecialistDispatchEvent,
  type SpecialistReceiptEvent,
  summaryPath,
  TOOL_CALL_TOOL_VALUES,
  type ToolCallEvent,
  type ToolCallTool,
  validateEventIds,
} from "../telemetry";

// ── from src/modules/documents ──────────────────────────────────────────
/**
 * src/modules/documents/index.ts
 *
 * Public entrypoint for the documents module — HTML-native typed document
 * contracts (DC-01..DC-09).
 *
 * Consumers must import from this file only; the `workflows/` files are
 * private. The module depends on no other module and never on host internals
 * (DC-08), so importing it cannot pull a host, hook, wrapper or transport
 * surface into a consumer.
 *
 * The entrypoints machine consumers want:
 *
 *   validateDocumentRecord     untrusted value → validated, normalized record
 *   projectDocumentRecord      record → compact execution projection
 *   resolveDocumentAuthority   sources → who, if anyone, may speak
 *   decideFromDocumentSources  sources → an actionable, fail-closed decision
 *   decideFromReceiptDocument  receipt text → the same decision
 *   renderDocumentHtml         record → deterministic, inert HTML
 *   importLegacyMarkdown       Markdown → explicitly partial legacy record
 *   migrateDocumentRecord      versioned payload → current record or refusal
 */

export {
  deepFreeze,
  issue,
  sha256Of,
} from "./documents/document-safe";
export {
  decideFromReceiptDocument,
  hasCanonicalReceiptWrapper,
  readReceiptFrontmatter,
  validateFrozenReceiptDocument,
} from "./documents/document-receipts";
export {
  type BoundaryOptions,
} from "./documents/document-service-boundary";

// ── from src/modules/initiatives ──────────────────────────────────────────
export {
  classifyProposal,
  type ClassifierTarget,
  type ClassifyProposalInput,
  type ClassifyProposalResult,
} from "./initiatives/classify-proposal";
export {
  DERIVED_STATUS,
  DOCUMENTATION_STATUS,
  EXECUTION_STATUS,
  RELEASE_STATUS,
  d8CloseGate,
  deriveInitiativeStatus,
  validateInitiativeManifest,
  type D8Input,
  type D8Result,
  type DerivedStatus,
  type DocumentationStatus,
  type ExecutionStatus,
  type InitiativeAxes,
  type ReleaseStatus,
} from "./initiatives/initiative";
export {
  ACTIVITY_EVENTS,
  ACTIVITY_SCHEMA,
  appendActivity,
  isValidActivityRow,
  makeActivityRow,
  readActivity,
} from "./initiatives/initiative-activity";
export {
  populateReleaseDocsWorkItems,
  type WorkItem,
} from "./initiatives/initiative-workitems";

// ── from src/modules/intake ──────────────────────────────────────────
export {
  INTAKE_SMOKE_FIXTURE,
  PRODUCT_LOOP_ENTRY_SKILL,
  THRESHOLD,
  classifyIntake,
  intakeRouteTarget,
  runIntakeSmoke,
  type Intake,
  type IntakeResult,
} from "./intake/classify-intake";
// T09: the six-way widening of the binary product classifier (KTD41/R55/R58).
export {
  classifyWorkClass,
} from "./intake/work-class";

// ── from src/modules/loops ──────────────────────────────────────────
export {
  OWNER_ARCHITECT_LAYER,
  terminationReached,
} from "./loops/owner-architect-loop";

// ── from src/modules/operations ──────────────────────────────────────────
export {
  listOperationsRunbooks,
  listOperationsSkillIds,
} from "./phases/operations-catalog";

// ── consumed outside the domain (T16: every importer goes through this index) ──
export {
  isCanonicalLaneReceipt,
  laneReceiptContractDefects,
  RUN_RECORD_VALIDATION_SCHEMA,
  type RunRecordValidation,
  scanRunsRoot,
  validateRunRecordDir,
} from "./runs/record/run-record-validate";
export {
  type LanePatch,
  type LaneStatus,
  type LaneTier,
  loadRunState,
  markLaneDead,
  markLaneInProgress,
  type RunStateInit,
  upsertLane,
} from "./runs/record/run-state";
export {
  genSpanId,
  isLlmCallEvent,
  normalizeTokens,
  payloadRef,
  type PayloadSidecarInput,
  payloadSidecarPath,
  pruneUndefined,
  type ResolveTraceOpts,
  resolveTraceV2Fields,
  SIDECAR_MAX_BYTES as TRACE_V2_SIDECAR_MAX_BYTES,
  TRACE_EVENT_SCHEMA,
  TRACE_PAYLOAD_SCHEMA,
  type TraceTokens,
  type TraceV2Fields,
  writePayloadSidecar,
} from "../telemetry";

export {
  StackFacade,
  stackCanonical,
  stackManagedReview,
  stackPreviewHash,
  type ManagedFacadeRuntime,
  type StackFacadeOptions,
} from "./stack/stack-operations";
export {
  stackContained,
  StackError,
  stackHash,
  StackScope,
} from "./stack/stack-scope";

import stackContractBundleJson from './stack/stack-contracts.generated.json';
import stackP05SchemasJson from "./stack/stack-p05.schemas.json";
import stackManagedSchemasJson from "./runs/controller/managed-run.schemas.json";
import { deepFreeze as deepFreezeStack } from "../kernel";
/** The generated contract bundle and schemas, deep-frozen at the public index (closed collections). */
export const stackContractBundle = deepFreezeStack(stackContractBundleJson);

export { loadInitiativeManifest, buildD8Input, checkInitiativeEvidenceRefs, type InitiativeEvidenceCheck, type LoadedManifest, type BuiltD8Input } from "./initiatives/initiative-evidence";
export const stackP05Schemas = deepFreezeStack(stackP05SchemasJson);

// recoverManagedSegmentSeal stays domain-internal (no consumer outside lifecycle).
export {
  managedLaunchHash,
  readManagedAttempt,
  claimManagedAttempt,
  reconcileManagedAttempt,
  assertManagedBudgetAdmission,
  managedNonceMatches,
  runManagedWorker,
  prepareManagedWorker,
  readManagedWorkerRequest,
  recordManagedWorkerAcceptance,
  readManagedWorkerAcceptance,
  markManagedAttemptUncertain,
  type ManagedAttemptInput,
  type ManagedAttemptIdentity,
  type ManagedAttemptClaim,
  type ManagedUsageObservation,
  type ManagedRunOutcome,
  type ManagedLaunchSpec,
  type ManagedOwnedProcess,
  type ManagedProcessPort,
  type ManagedControlPort,
  type ManagedWorkerPackage,
  type ManagedWorkerRequest,
  type ManagedWorkerAcceptance,
} from "./runs/controller/managed-run";

export const stackManagedSchemas = deepFreezeStack(stackManagedSchemasJson);
export { RUN_META_FILE, isMarkedRun, readRunMeta } from "./runs/record/run-meta";
export { managedLaunchInFlight } from "./runs/record/run-activity";

export {
  createContinuationMarker,
  readRunIndex,
  readRunSummary,
  runIndexDir,
  runIndexPending,
  runStateOf,
  runViewById,
  syncRunIndex,
} from "./runs/record/run-index";
export {
  listLiveMemoryFiles,
  sweepMemoryLifetimes,
  writeMemorySummaryOnce,
} from "./runs/lifetime/memory-lifetime";
export { finishOrParkRun, parkRun, sweepRunLifetimes } from "./runs/lifetime/lifetime-sweep";
export {
  sweepExpiredRuns,
} from "./runs/lifetime/retention";
export { buildIntakeBlock, INTAKE_LIST_LIMIT, isSessionRunDir, recordClassSuggestion, renderIntakeBlock } from "./intake/session-intake";
export { resolveCurrentRun } from "./runs/record/current-run";
export {
  digestEvidence,
  gatesNotHolding,
  resolveGateReport,
  resolveRunReceipts,
} from "./phases/gate-evidence";
export {
  continueParkedRun,
} from "./runs/record/run-continuation";
export { readPlanLaneEntries, readPlanOwnerTaskIds, readPlanTaskIdSet } from "./documents/plan-lanes";
export { exportRunShare, planRunShare, readSharedRun } from "./runs/record/run-share";
export {
  appendGateRecord,
  currentRoutingSeq,
  invalidGateCheckpoint,
  journalEndsAtEnd,
  lastRoutingRecord,
  nodeActivation,
  readTransitionJournal,
} from "./workflows/graphs/transition-journal";
export { verificationReportVerdict } from "./phases/gate-verdict";
export { reportVerdict } from "./phases/gate-verdict";
export { GATE_INPUT_ROWS, buildGateManifest, writeGateManifest } from "./phases/gate-inputs";
export { GATE_EVALUATORS, completionBlockedGates, evaluateInitiativeClose, lintGateEvaluatorTable, reconcileRunGates, recordReportGate, recordTeamApproval, reportGateOf } from "./phases/gate-evaluators";
// ── documents: the explore and define artifact schemas ──
export {
  DEFINE_SCHEMA_VERSION,
  DEFINE_V1_EXAMPLE,
  acceptanceCriterionIds,
  isDefineV1,
  validateDefineV1,
  type AcceptanceCriterion,
  type DefineV1,
  type ValidationResult as DefineValidationResult,
} from "./documents/define-schema";
export {
  EXPLORE_SCHEMA_VERSION,
  EXPLORE_V1_EXAMPLE,
  isExploreV1,
  runSelfCheck as runExploreSelfCheck,
  validateExploreV1,
  type ExploreV1,
  type ValidationResult as ExploreValidationResult,
} from "./documents/explore-schema";

// ── intake: session binding and session context, the write side (KTD22) ──
export {
  bindSession,
  bindSessionForRun,
  type BindForRunOptions,
  type BindFsSeam,
  type BindResult,
  type BindSessionOptions,
} from "./intake/session-binding";
export {
  buildSessionContext,
  loadOrCreateFingerprintSalt,
  restoreSessionContext,
  writeSessionContext,
} from "./intake/session-context";

// ── consumed outside the domain: run records, loops, documents, stack ──
export {
  DEFAULT_HEARTBEAT_TIMEOUT_MS,
  TIER_HEARTBEAT_TIMEOUTS_MS,
  assessLiveness,
  heartbeatPath,
  readExplicitHeartbeatTimeoutMs,
  readHeartbeat,
  readHeartbeatTimeoutMs,
  resolveHeartbeatTimeoutMs,
  resolveLaneTier,
  type Liveness,
} from "./runs/record/heartbeat";
export { POLICY_EFFECTIVE_DATE, isRunInScope, type RunScopeResult } from "./runs/record/run-date";
export { evaluateContextCompliance, recordContextCompliance } from "./runs/record/context-compliance";
export { LOOP_EVENT_KINDS, emitLoopEvent } from "./loops/loop-events";
export {
  ALLOWED_INJECTION_CLEAN_VALUES,
  ALLOWED_TOP_LEVEL_KEYS,
  NOTES_MAX_CHARS,
  SUMMARY_MAX_CHARS,
  extractHandoffEnvelope,
  isHandoffV2,
  validateHandoffV2,
  type HandoffStatus,
  type HandoffTier,
  type HandoffV2,
  type HandoffValidationResult,
} from "./documents/handoff-v2";
export {
  needsMinBuild,
  resolveMinBuildSpec,
  validateMinBuildSpec,
  type InitState,
  type ProjectFacts,
} from "./documents/ideation-min-build";

// ── module-fold rows the lifecycle domain publishes (KTD36) ──
export {
  decideFromDocumentSources,
  decisionAllowsAdvance,
  decisionIsTrusted,
  resolveDocumentAuthority,
  type DocumentAuthority,
  type DocumentAuthorityResolution,
  type DocumentDecision,
  type DocumentGateSignal,
  type DocumentSources,
} from "./documents/document-decisions";
export {
  documentContentHash,
  hashDocumentRecord,
} from "./documents/document-hash";
export {
  DOCUMENT_DISPOSITIONS,
  DOCUMENT_PROJECTION_SCHEMA_VERSION,
  PROJECTABLE_DOCUMENT_KINDS,
  projectDocumentRecord,
  projectValidatedRecord,
  validateDocumentProjection,
  verifyProjectionAgainstRecord,
  type DocumentDisposition,
  type DocumentProjection,
  type DocumentProjectionResult,
  type ProjectionValidationResult,
} from "./documents/document-projection";
export {
  CANONICAL_RECEIPT_SECTIONS,
  RECEIPT_FRONTMATTER_SCHEMA_VERSION,
  RECEIPT_MACHINE_SCHEMA_VERSION,
  RECEIPT_PARSE_BOUNDS,
  missingReceiptSections,
  parseReceiptDocument,
  readReceiptMachineBlock,
  topLevelFencedBlocks,
  type ReceiptParseResult,
} from "./documents/document-receipts";
export {
  DOCUMENT_ID_PATTERN,
  DOCUMENT_ITEM_ID_PATTERN,
  DOCUMENT_KINDS,
  DOCUMENT_PROVENANCE_SOURCES,
  DOCUMENT_SCHEMA_VERSION,
  DOCUMENT_TIMESTAMP_PATTERN,
  HANDOFF_STATUSES,
  PLAN_STEP_STATUSES,
  REVIEW_SEVERITIES,
  REVIEW_VERDICTS,
  SPEC_REQUIREMENT_PRIORITIES,
  VERIFY_CHECK_RESULTS,
  VERIFY_OUTCOMES,
  isDocumentRecord,
  validateDocumentRecord,
  type DocumentKind,
  type DocumentProvenance,
  type DocumentProvenanceSource,
  type DocumentRecord,
  type DocumentValidationResult,
  type HandoffBody,
  type HandoffDocumentRecord,
  type PlanBody,
  type PlanDocumentRecord,
  type PlanStep,
  type PlanStepStatus,
  type ReviewBody,
  type ReviewDocumentRecord,
  type ReviewFinding,
  type ReviewSeverity,
  type ReviewVerdict,
  type SpecBody,
  type SpecDocumentRecord,
  type SpecRequirement,
  type SpecRequirementPriority,
  type VerifyBody,
  type VerifyCheck,
  type VerifyCheckResult,
  type VerifyDocumentRecord,
  type VerifyOutcome,
} from "./documents/document-records";
export {
  DOCUMENTS_ERROR_NAMESPACE,
  DOCUMENT_HASH_PATTERN,
  MAX_ARRAY_ITEMS,
  MAX_CANONICAL_DEPTH,
  MAX_CANONICAL_NODES,
  MAX_ISSUES,
  MAX_OBJECT_KEYS,
  MAX_STRING_LENGTH,
  canonicalDocumentJson,
  hashCanonicalValue,
  isObjectLike,
  pushIssue,
  safeArrayLength,
  safeGet,
  safeHasOwn,
  safeIsArray,
  safeOwnKeys,
  sortIssues,
  type CanonicalJsonResult,
  type DocumentHashResult,
  type DocumentIssue,
  type SafeRead,
} from "./documents/document-safe";
export {
  DOCUMENTS_ALLOWED_EXTERNAL_PACKAGES,
  DOCUMENTS_ALLOWED_MODULE_DEPENDENCIES,
  DOCUMENTS_MODULE_ID,
  DOCUMENTS_MODULE_SOURCE_FILES,
  evaluateDocumentServiceBoundary,
  type BoundarySourceFile,
  type BoundaryViolationReason,
  type DocumentBoundaryReport,
  type DocumentBoundaryViolation,
} from "./documents/document-service-boundary";
export {
  type ActivityEvent,
  type ActivityRow,
} from "./initiatives/initiative-activity";
export {
  WORK_ITEM_STATUS,
  WORK_ITEM_TYPES,
  validateWorkItem,
  type WorkItemStatus,
  type WorkItemType,
} from "./initiatives/initiative-workitems";
export {
  DEFINITION_CATEGORIES,
  DEFINITION_ITEM_STATUS,
  DEFINITION_STATUS,
  INITIATIVE_SCHEMA,
  blockingUnresolved,
  ledgerReady,
  validateDefinitionItem,
  type DefinitionCategory,
  type DefinitionItem,
  type DefinitionItemStatus,
  type DefinitionStatus,
  type DerivationFacts,
  type InitiativeManifest,
} from "./initiatives/initiative";
export {
  type IntakeRoute,
  type IntakeSignal,
  type SignalCategory,
  type SmokeCase,
} from "./intake/classify-intake";
export {
  CLASS_THRESHOLD,
  TYPED_VERB_CLASS,
  WORK_CLASSES,
  bindWorkClass,
  type ClassBindInput,
  type ClassBindSource,
  type ClassBinding,
  type WorkClass,
  type WorkClassResult,
  type WorkClassSignal,
  type WorkClassVerdict,
} from "./intake/work-class";
export {
  CHECKPOINT_SCHEMA,
  CHECKPOINT_VERDICTS,
  VERDICT_ROUTE,
  type CheckpointInput,
  type CheckpointResult,
  type CheckpointSignals,
  type CheckpointVerdict,
} from "./loops/learning-checkpoint-5";
export {
  ESCALATION_OUTCOMES,
  FINDING_SEVERITIES,
  OWNER_ARCHITECT_CAP_MAX,
  OWNER_ARCHITECT_CAP_MIN,
  OWNER_ARCHITECT_DEFAULT_CAP,
  OWNER_ARCHITECT_SENTINEL,
  checkMalformedStreak,
  checkRestartCap,
  checkRoundCap,
  dismissalTerminates,
  forcePassAssumptions,
  makeRoundState,
  shouldRestart,
  validateEscalationOutcome,
  validateFinding,
  validateRoundState,
  type ArchitectFinding,
  type CapCheckResult,
  type EscalationOutcome,
  type FindingSeverity,
  type ForcePassAssumptionsRecord,
  type MalformedGuardResult,
  type MalformedStreakState,
  type NoRestartSignal,
  type OwnerArchitectRoundState,
  type RestartDecision,
  type RestartSignal,
  type TerminationResult,
  type ValidateResult,
} from "./loops/owner-architect-loop";
export {
  MH07_DESTINATION_CLASSES,
  MH07_EDGE_FORMS,
  MH07_EVALUATOR_VERSION,
  MH07_EVIDENCE_PROFILE_ID,
  MH07_GRAPH_SCOPE,
  MH07_LIFECYCLE_DECISION_SYMBOLS,
  MH07_MODULE_ROLES,
  MH07_NATIVE_EVENT_BINDING_SYMBOLS,
  MH07_OWNER_KEY,
  MH07_PACKET_SCHEMA,
  MH07_PRODUCTION_SCANNER,
  MH07_ROLES,
  MH07_SCANNER_VERSION,
  MH07_SCENARIOS,
  type Mh07ConformanceRequest,
  type Mh07DependencyGraph,
  type Mh07GraphEdge,
  type Mh07OwnerPacket,
  type Mh07ScannerPort,
} from "./module-boundary-conformance-evaluator";
export {
  NEUTRAL_ASSEMBLY_CONTROLS,
  NEUTRAL_ASSEMBLY_REFUSAL_CONTROLS,
  NEUTRAL_ASSEMBLY_REQUEST_MEMBERS,
  runNeutralAssemblyControls,
  type NeutralAssemblyClaim,
  type NeutralAssemblyControl,
  type NeutralAssemblyControlReport,
  type NeutralAssemblyFunction,
  type NeutralAssemblyRequest,
  type NeutralAssemblyResult,
  type NeutralScenarioOwnerRegistration,
} from "./neutral-conformance-assembly";
export {
  NEUTRAL_FORBIDDEN_BOUNDARY_MATCHERS,
  NEUTRAL_PROTOTYPE_CHAIN_PROPERTIES,
  NEUTRAL_PURE_INTRINSIC_ROOTS,
  NEUTRAL_REFLECTION_METHOD_NAMES,
  analyzeNeutralCapabilityUse,
  collectNeutralBoundNames,
  evaluateNeutralCoreBoundary,
  extractNeutralImportEdges,
  extractNeutralImportSpecifiers,
  tokenizeNeutralSource,
  tokenizeNeutralSourceWithDiagnostics,
  type NeutralAmbientCapability,
  type NeutralCapabilityAlias,
  type NeutralCapabilityReach,
  type NeutralCoreAmbientCapability,
  type NeutralCoreBoundaryEdge,
  type NeutralCoreCapabilityAlias,
  type NeutralCoreCapabilityReach,
  type NeutralCoreIndirectCallee,
  type NeutralCoreMember,
  type NeutralCoreSourceAmbiguity,
  type NeutralCoreSourceFile,
  type NeutralCoreUnresolvedEdge,
  type NeutralForbiddenBoundaryMatcher,
  type NeutralImportEdge,
  type NeutralIndirectCallee,
  type NeutralSourceAmbiguity,
  type NeutralSourceAmbiguityKind,
} from "./neutral-core-boundary";
export {
  type NeutralAdmissionInput,
  type NeutralAdmissionRequest,
  type NeutralCapabilitySnapshotInput,
  type NeutralOperationClass,
} from "./neutral-gate-policy";
export {
  NEUTRAL_RUN_STATUSES,
  NEUTRAL_TERMINAL_RUN_STATUSES,
  applyNeutralLifecycleEvents,
  neutralAdmissionContextSemanticView,
  neutralLifecycleSemanticView,
  type NeutralAdmissionContext,
  type NeutralInitialLifecycleStateInput,
  type NeutralNotApplicableRule,
  type NeutralObservationRecord,
  type NeutralRunStatus,
  type NeutralTransition,
} from "./neutral-lifecycle-machine";
export {
  NEUTRAL_CONTRACTS_SCHEMA_VERSION,
  NEUTRAL_EVENT_COMPATIBILITY_KINDS,
  NEUTRAL_EVENT_COMPATIBILITY_RULES,
  NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V2,
  NEUTRAL_LIFECYCLE_PHASES,
  NEUTRAL_NORMALIZED_EVENT_VOCABULARY,
  NEUTRAL_OBSERVATION_STATES,
  NEUTRAL_SCENARIO_CATEGORIES,
  NEUTRAL_SUPERSEDED_EVENT_NAMES_V1,
  NEUTRAL_SUPPORT_STATES,
  NEUTRAL_SUPPORT_STATUS_VALUES,
  isNeutralCleanObservation,
  isNeutralLifecyclePhase,
  isNeutralObservationState,
  isNeutralOutcomeType,
  isNeutralScenarioCategory,
  isNeutralSupportState,
  isNeutralSupportStatus,
  neutralCanonicalDigest,
  neutralFingerprint,
  type NeutralEventCompatibilityKind,
  type NeutralEventCompatibilityRule,
  type NeutralLifecyclePhase,
  type NeutralObservationState,
  type NeutralOutcomeInput,
  type NeutralScenarioCategory,
  type NeutralSupportState,
} from "./neutral-runtime-contracts";
export {
  OPERATIONS_ROUTER_SKILL_ID,
  OPERATIONS_RUNBOOK_SKILLS,
  isOperationsSkillId,
  type OperationsRunbook,
  type OperationsSkillId,
} from "./phases/operations-catalog";
export {
  MH08_DECISION_SCHEMA,
  MH08_DIVERGENCE_REASON_CODE,
  MH08_OWNER_KEY,
  MH08_SCENARIO_IDS,
  type Mh08AppendInput,
  type Mh08EvaluationRequest,
} from "./runs/controller/host-cutover-controller";
export {
  HOOK_BINDING_ENV_BINDING_REF,
  HOOK_BINDING_ENV_RUN_ID,
  PENDING_SUBSTANTIVE_OPERATION_SCHEMA,
  assertNoPendingSubstantiveOperation,
  type BindingVerdict,
  type HookBindingEnvelope,
  type PendingSubstantiveOperationRecord,
  type RunBindingLocator,
  type RunBindingReadResult,
  type RunBindingRecord,
  type VerifyRunBindingInput,
} from "./runs/controller/run-binding";
export {
  type AttachmentConfidence,
  type AttachmentSource,
  type CanonicalPhase,
  type GateOutcomeRecord,
  type RunClass,
  type RunLifecycle,
  type RunScope,
  type RunStatus,
  type TerminalStatus,
} from "./runs/record/run-lifecycle";
export {
  MANIFEST_REQUIRED_KEYS,
  WAVE_REQUIRED_KEYS,
  type MultiWaveProgramOpts,
  type WireRunManifestOpts,
} from "./runs/record/run-manifest-wiring";
export {
  type ProvenanceFsSeam,
  type WorkspaceKnowledgeConfig,
  type WriteSnapshotOpts,
} from "./runs/record/run-provenance";
export {
  CLAUDE_CODE_NATIVE_ADAPTER_VERSION,
  type RunStartDispatchBackend,
  type RunStartDispatchFacts,
  type RunStartDispatchResolution,
} from "./runs/record/runstart-preflight";
export {
  OVERLAY_GRAPH_SEGMENT,
  PLUGIN_GRAPH_DIRS,
  WorkflowGraphLoadError,
  overlayGraphPath,
  pluginGraphPath,
  type LoadGraphOptions,
  type LoadedClassGraph,
} from "./workflows/graphs/workflow-graph-load";
export {
  WORKFLOW_EDGE_OUTCOMES,
  type NodeRole,
  type OverlayValidationResult,
  type OverlayViolation,
  type WorkflowGraphEdge,
  type WorkflowGraphNode,
} from "./workflows/graphs/workflow-graph-overlay";
export {
  WORKFLOW_CURSOR_SCHEMA,
  WORKFLOW_DECISION_SCHEMA,
  currentNode,
  workflowCursorPath,
  type BindCursorInput,
  type RouteAtRunInput,
  type RouteInput,
  type RouteRejection,
  type RouteResult,
  type WorkflowDecision,
  type WorkflowOutcome,
} from "./workflows/graphs/workflow-router";
export {
  escapeHtml,
  extractDocumentHtmlBinding,
  renderDocumentHtml,
  renderValidatedRecordHtml,
  scanHtmlForActivePayloads,
  unescapeHtmlStrict,
  verifyRenderedDocumentBinding,
  type DocumentHtmlBinding,
  type DocumentHtmlBindingResult,
  type DocumentHtmlResult,
} from "./documents/document-html";
export {
  LEGACY_DOCUMENT_SCHEMA_VERSION,
  LEGACY_IMPORT_BOUNDS,
  LEGACY_INFERABLE_KINDS,
  importLegacyMarkdown,
  isLegacyDocumentRecord,
  type LegacyDocumentRecord,
  type LegacyDocumentSection,
  type LegacyImportIssue,
  type LegacyImportResult,
  type LegacyImportWarning,
} from "./documents/document-legacy-import";
export {
  MIGRATABLE_DOCUMENT_SCHEMA_VERSIONS,
  SUPPORTED_DOCUMENT_SCHEMA_VERSIONS,
  documentRoundTripEvidence,
  migrateDocumentRecord,
  type DocumentMigrationResult,
  type DocumentMigrationStatus,
  type RoundTripCheck,
  type RoundTripEvidence,
} from "./documents/document-versioning";
