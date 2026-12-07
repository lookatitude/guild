/**
 * telemetry — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/telemetry/ may reach a sibling module directly.
 *
 * Folded here (KTD36): telemetry.
 */


// ── from src/modules/telemetry ──────────────────────────────────────────
// Keep the receipt boundary first: state/run-analysis can re-enter telemetry
// through dispatch during barrel initialization, and these bindings must
// already exist when that happens.
export {
  analyzeReceiptRecords,
  type AppendFailureCode,
  appendReceipt,
  type CheckpointAgreement,
  type CheckpointAgreementCode,
  type CheckpointReadResult,
  type CheckpointReadState,
  checkpointsIdentical,
  compareCheckpointToJournal,
  highestSequenceRecord,
  isValidCheckpointShape,
  isValidReceiptRecordShape,
  type JournalIntegrity,
  type JournalScanResult,
  type Lineage,
  makeReceiptInput,
  OBSERVATION_STATES,
  type ObservationState,
  type OrderViolation,
  readCheckpoint,
  readCheckpointState,
  RECEIPT_CONTRACT_VERSION,
  RECEIPT_DISPOSITIONS,
  RECEIPT_EVENT_NAMES,
  RECEIPT_OUTCOME_TYPES,
  type ReceiptAppendInput,
  type ReceiptAppendOptions,
  type ReceiptAppendOutcome,
  type ReceiptCheckpointV1,
  type ReceiptDisposition,
  type ReceiptEventName,
  type ReceiptOutcomeType,
  type ReceiptRecordAnalysis,
  type ReceiptRecordV1,
  type ReceiptVersions,
  type RejectedLine,
  type RejectionReason,
  repairTornTail,
  scanReceiptJournal,
  sealReceiptRecord,
  type SequenceRange,
  type TornTailRepairFailureCode,
  type TornTailRepairOutcome,
  verifyReceiptRecord,
} from "./capture/receipt-journal";
export {
  acquireJournalAuthority,
  acquireJournalLock,
  canonicalJournalPath,
  defaultJournalIo,
  JOURNAL_LOCK_MAX_ATTEMPTS,
  JOURNAL_LOCK_WAIT_MS,
  type JournalAccess,
  JournalAuthorityDetachedError,
  type JournalAuthorityFailure,
  type JournalAuthorityFailureCode,
  type JournalAuthorityResult,
  type JournalHandle,
  type JournalIdentity,
  journalIdentityDrift,
  JournalIdentityError,
  type JournalIdentityFailure,
  type JournalIdentityFailureCode,
  type JournalIdentityResult,
  type JournalIo,
  type JournalLockGrant,
  type JournalLockOptions,
  journalLockPath,
  type JournalPaths,
  type LockFailure,
  type LockFailureCode,
  releaseJournalLock,
  resolveJournalIdentity,
  type RetainedJournalAuthority,
} from "./capture/receipt-journal-authority";
export {
  type CheckpointDisagreement,
  type CheckpointDisagreementCode,
  type CheckpointRepairFailureCode,
  type CheckpointRepairOutcome,
  type ConflictGroup,
  type DuplicateGroup,
  type EventIdentityConflict,
  type ProducerCheckpoint,
  type ReconcileOptions,
  reconcileReceiptJournal,
  type ReconciliationOutcomeV1,
  type RecoveryRejectionReason,
  type RejectedRecovery,
  type SequenceGap,
} from "./capture/receipt-reconcile";
export {
  buildDebugBundle,
  type BuildDebugBundleOptions,
  DEBUG_BUNDLE_SECTION_KINDS,
  type DebugBundleRegistry,
  type DebugBundleV1,
  type DebugLink,
  type DebugLinkBinding,
  type DebugLinkInput,
  type DebugSection,
  type DebugSectionKind,
  type EvidenceResolver,
  filesystemEvidenceResolver,
  type LinkRejectionReason,
  type NotApplicableDeclaration,
  type NotApplicableRejectionReason,
  type RejectedLink,
  type RejectedNotApplicable,
  type ResolvedEvidence,
} from "./trace/debug-bundle";
export {
  evaluateReceiptJournalConformance,
  MH06_OWNER_KEY,
  MH06_PACKET_SCHEMA,
  MH06_PRODUCTION_JOURNAL,
  MH06_REFUSAL_CONTROLS,
  MH06_SCENARIO_IDS,
  MH06_SCENARIOS,
  type Mh06ConformanceRequest,
  type Mh06ConformanceResult,
  type Mh06EvaluationOutcome,
  type Mh06EvidenceIdentity,
  type Mh06JournalPort,
  type Mh06OwnerPacket,
  type Mh06ScenarioDefinition,
  type Mh06ScenarioResult,
} from "./capture/receipt-journal-conformance-evaluator";

export {
  emitTraceEvent,
} from "./capture/guild-trace-emit";
// Named (not star) re-exports for the two modules whose B03 additions carry
// internal-only analysis machinery: an index export with no outside-domain
// consumer is a coverage-bijection orphan (KTD36) — new names join this list
// only WITH a consumer. In-domain files import the modules directly.
export {
  ANALYSIS_EVENT_CLASSES,
  GUILD_TRACE_SCHEMA_VERSIONS,
  collapseSpanTwins,
  makeAnalysisTraceEvent,
  makeConfigResolutionEvent,
  makeDegradationEvent,
  makeDispatchEvent,
  makeModelInspectionEvent,
  makeRecallDecisionEvent,
  makeRecallEvent,
  makeSecurityDecisionEvent,
  toolActionSignature,
  toolDenialSignature,
  validateAnalysisTraceEvent,
  validateConfigResolutionEvent,
  validateDegradationEvent,
  validateDispatchEvent,
  validateGuildTraceEvent,
  validateModelInspectionEvent,
  validateRecallDecisionEvent,
  validateRecallEvent,
  validateSecurityDecisionEvent,
} from "./capture/guild-trace-events";
export type {
  AnalysisActorType,
  AnalysisEventClass,
  AnalysisEventStatus,
  ConfigResolutionLayers,
  DegradationSurface,
  DispatchBackend,
  GuildTraceAnalysisV2,
  GuildTraceConfigResolutionV1,
  GuildTraceDegradationV1,
  GuildTraceDispatchV1,
  GuildTraceEvent,
  GuildTraceEventBase,
  GuildTraceModelInspectionV1,
  GuildTraceRecallDecisionV1,
  GuildTraceRecallV1,
  GuildTraceSchemaVersion,
  GuildTraceSecurityDecisionV1,
  LaneOutcome,
  RecallBranch,
  SecurityDecisionOutcome,
  ToolDenialCause,
} from "./capture/guild-trace-events";
export {
  appendTaskCellLifecycleEvent,
  importTaskCellUsageFromTrace,
  readTaskCellLifecycleEvents,
  recordTaskCellUsage,
  summarizeTaskCellTelemetry,
  TASK_CELL_LIFECYCLE_EVENT_SCHEMA,
  TASK_CELL_LIFECYCLE_EVENTS,
  TASK_CELL_USAGE_SCHEMA,
  type TaskCellInstanceTelemetry,
  type TaskCellLifecycleEventInput,
  type TaskCellLifecycleEventName,
  type TaskCellLifecycleEventV1,
  type TaskCellTelemetryMechanicsMode,
  type TaskCellTelemetrySubstrate,
  type TaskCellTelemetrySummary,
  type TaskCellTraceUsageImportResult,
  type TaskCellUsageV1,
} from "./capture/task-cell-telemetry";
export {
  analyzeRun,
  compareRuns,
  decideRecommendation,
  type ExpectedDecisionContext,
  inspectAnalysisArtifact,
  loadOrAnalyzeRun,
  resolveComparisonTarget,
  routeRecommendation,
  updateRecommendationStatus,
  writeRunAnalysis,
  writeRunComparison,
} from "./analysis/run-analysis";
export {
  type AnalysisFinding,
  type AssessmentStatus,
  type ComparisonTarget,
  type EvidenceCategory,
  type Recommendation,
  type RecommendationDecisionResult,
  type RecommendationKind,
  type RecommendationRouting,
  type RecommendationScope,
  type RecommendationStatus,
  type RunAnalysis,
  type RunComparison,
  withRecommendationLock,
} from "./analysis/run-analysis-records";
// The run's two dispatch-integrity sinks, read by the audit-run-sinks and
// trace-summarize CLIs.
export {
  type InheritedSinkOrigin,
  isRunSinkDirty,
  loadRunSinks,
  loadRunSinksThroughChain,
  renderSinkAuditSection,
  type RunSinkAudit,
  sinkAuditFrontmatterLines,
  sinkAuditReflectionHint,
} from "./analysis/run-sinks";

// K05: knowledge recall reuses the T01 capture scrubber; the rest of trace-capture-v3
// stays off this index until activation.
export { scrubTraceText, traceStringIsUnsafe } from "./capture/trace-capture-v3";

// The run event log (schema, writer, trace v2 fields). Lifecycle re-exports it;
// knowledge appends harvest and redirect events through it.
export {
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
  type LoopLayer,
  type LoopRoundEndEvent,
  type LoopRoundStartEvent,
  type Phase,
  type PhaseEndEvent,
  type PhaseStartEvent,
  type RedirectEvent,
  RUN_ID_RE,
  type SpecialistDispatchEvent,
  type SpecialistReceiptEvent,
  TOOL_CALL_TOOL_VALUES,
  type ToolCallEvent,
  type ToolCallTool,
  validateEventIds,
} from "./trace/event-log-schema";
export {
  appendEvent,
  type AppendOptions,
  archiveDir,
  archivePath,
  laneFallbackPath,
  listArchives,
  liveLogPath,
  lockfileInode,
  lockfileSize,
  lockPath,
  nextRotationIndex,
  readAllEvents,
  type ReadAllOptions,
  readArchive,
  type ReadSkipRecord,
  rotate,
  ROTATION_THRESHOLD_BYTES,
  sidecarPath,
  snapshotLiveLog,
  summaryPath,
} from "./trace/event-log-writer";
export {
  genSpanId,
  isLlmCallEvent,
  normalizeTokens,
  pruneUndefined,
  resolveTraceV2Fields,
  type TraceTokens,
  writePayloadSidecar,
} from "./trace/trace-v2";

// MHRC-MOD-004: this domain binds host-facing contracts (the lifecycle public
// index), so it states the public-API contract version it was built against.
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

// ── the tool-call sidecar (pre/post pairing and orphan sweep) ──
export {
  appendSidecarPre,
  buildOrphanedToolCall,
  buildToolCallFromPair,
  buildToolCallFromPostOnly,
  consumeSidecarPre,
  ORPHAN_LATENCY_MS,
  ORPHAN_RESULT_EXCERPT,
  type OrphanSweepResult,
  SIDECAR_MAX_BYTES as EVENT_LOG_SIDECAR_MAX_BYTES,
  type SidecarMatchKey,
  type SidecarPreEntry,
  sweepOrphanedSidecar,
  sweepOrphanedSidecarFull,
} from "./trace/event-log-sidecar";
export {
  loadRunEvents,
  type RunEvent,
} from "./trace/run-events";
export {
  emitReadbackDegradation,
} from "./capture/emit-readback-degradation";
export {
  isWorkerInvocation,
  resolveLaneAttribution,
} from "./capture/lane-attribution";
export {
  emitRemoteOrphan,
  REMOTE_ORPHAN_EVENT,
  REMOTE_ORPHAN_SCHEMA,
  REMOTE_ORPHAN_SINK_RELPATH,
} from "./capture/emit-remote-orphan";
