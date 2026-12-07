/**
 * security — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/security/ may reach a sibling module directly.
 *
 * Folded here (KTD36): security.
 */


// ── from src/modules/security ──────────────────────────────────────────
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

export { isProtoPoisonKey, PROTO_POISON_KEYS } from "./policy/safe-object";
export { classifyEnvelope, sanitizeForInjection, type InjectionClean, type SanitizeResult } from "./injection/injection-guard";
// The authorization table: actor x resource class x operation, one evaluator.
export { authorize, resolveActor } from "./policy/authorization";
export {
  scrubbedWrite,
  type ScrubbedWriteResult,
  type ScrubSurface,
  writeScrubApprovalRequest,
} from "./scrub/scrubbed-write";
// #108 / D2: prose surfaces refuse credential spans instead of rewriting in place.
export {
  classifyGuildScrubSurface,
  describeProseRefusal,
  evaluateProseContent,
  hookToolUseId,
  isProseScrubTarget,
  priorFromToolResponse,
  proposedWriteContent,
  PROSE_CREDENTIAL_PATTERNS,
  PROSE_SNAPSHOT_SEGMENT,
  PROSE_WRITE_TOOLS,
  type ProseCredentialSpan,
  proseFileLabel,
  proseSnapshotKey,
  proseTargetSurface,
  type ProseVerdict,
  recordProseSnapshot,
  restoreProseSnapshot,
  takeProseSnapshot,
} from "./scrub/prose-scrub";
export {
  FIELD_SIZE_CAP_BYTES,
  HIGH_ENTROPY_PATTERN,
  HIGH_ENTROPY_REDACTED,
  HOME_DIR_PATTERN,
  isRelativePathToken,
  isWhitelistedHighEntropy,
  KV_REDACTED,
  KV_SECRET_PATTERN,
  PATH_REDACTED,
  REDACTABLE_FIELDS,
  redactEventFields,
  redactField,
  redactHighEntropy,
  redactHomeDirPaths,
  redactKeyValueSecrets,
  redactTokenShapes,
  SENSITIVE_HOME_DIRS,
  TOKEN_REDACTED,
  TOKEN_SHAPE_PATTERNS,
  truncateToCap,
  TRUNCATION_SUFFIX,
} from "./scrub/redact-log";
export {
  CANONICAL_RUN_LOG,
  inShareSet,
  isCanonicalRunLog,
  isHandoffFile,
  isPayloadFile,
  isShareableRunDir,
  SHARED_SCRUBBED_NAMES,
  wouldScrubChange,
} from "./policy/share-set";
// T6b: the canonical redaction applier + its pattern SoT are published so
// consuming modules (e.g. capability's `guild models inspect` emit path) scrub
// through the SAME code as the share scrubber and the package leak audit,
// instead of re-spelling patterns or wiring a private import.
export { redact, type RedactResult, redactShareableFile, type SecretHit } from "./scrub/scrub-redact";
export { SECRET_PATTERNS } from "./scrub/secret-patterns";
// T09 (R53): the D-AUDIT security-event record + writer. Harvest is the one
// UNATTENDED durable-write path in Guild, so the knowledge domain must be able to
// emit its audit twin through this module's public entrypoint rather than
// reaching into `workflows/`.
export {
  appendSecurityEvent,
  buildSecurityEvent,
  emitRecallQuarantine,
  type HostResolution,
  KNOWN_GUILD_HOST_KINDS,
  resolveHostResolution,
  resolveRunDir,
  SECURITY_EVENT_SCHEMA_VERSION,
  SECURITY_EVENT_TYPES,
  type SecurityDecision,
  type SecurityEventInput,
  type SecurityEventType,
  type SecurityEventV1,
} from "./events/events";
// T15 (D5): the permission-content classifier. Every automatic writer of a
// prompt-loaded file screens through this one copy — evolve, its rollback, and
// the harvest playbook span-replace.
export {
  type BlockUnit,
  blockUnits,
  classifyPermissionContent,
  isPermissionSentence,
  type PermissionContentReason,
  type PermissionContentVerdict,
  sentences,
} from "./policy/d5-permission-content";
// T15 rework: the wiki-ingest pause marker the PreToolUse hook enforces.
export {
  clearIngestPause,
  INGEST_PAUSE_SCHEMA,
  ingestPauseBlocking,
  type IngestPauseEntry,
  type IngestPauseFile,
  ingestPausePath,
  readIngestPause,
  recordIngestPause,
} from "./policy/ingest-pause";
// W02: the one privileged-action classifier the lifecycle protected-path verifier consumes.
export { classifyActionTokens } from "./policy/privileged-actions";

// ── consumed outside the domain (T16: every importer goes through this index) ──
export {
  type AutonomyMode,
  type BypassPolicy,
  parseAutonomyMode,
  parseSecurityConfig,
  readSecurityConfig,
  resolveRunAutonomyMode,
  type SecretsPolicy,
  securityDefaults,
} from "./policy/config";
export {
  applySecretsPolicy,
  resolveTelemetryField,
  type ScrubResult,
} from "./scrub/secrets";

// ── 3.4.0 Capabilities: project tool manifest, approval pin, sandbox, guard ──
export {
  PROPOSED_TOOL_PREFIX,
  readToolManifest,
  TOOL_MANIFEST_FILE,
  TOOL_NAME_RE,
  validateToolArgs,
  type ToolArgsSchema,
  type ToolManifest,
} from "./tools/tool-manifest";
export {
  approvalDigest,
  approvalSummary,
  buildExecutionManifest,
  readToolApproval,
  UNCONFINED_LINE,
  verifyToolApproval,
  writeToolApproval,
  type ToolApproval,
  type ToolExecutionManifest,
} from "./tools/tool-approval";
export {
  HOST_SANDBOX_LAUNCHERS,
  planConfinement,
  SANDBOX_PROVIDERS,
  selectSandboxProvider,
  type ConfinementSpec,
  type HostSandboxLauncher,
  type SandboxProvider,
} from "./tools/tool-sandbox";
export { toolApprovalWriteDenial } from "./tools/tool-guard";
// 3.4.0 Local vectors: the destination-bound knowledge egress gate.
export {
  canonicalDestination,
  createKnowledgeEgressGate,
  EgressConsentError,
  sensitivityRank,
  type EgressFetch,
  type EgressHttpResponse,
  type EgressPurpose,
  type EgressText,
  type KnowledgeEgressGate,
} from "./egress/knowledge-egress";

// Dispatch policy rows (KTD61 advisor budget, instance cap, isolation, launch
// admission, confirmation, accidental-write guard): moved down from dispatch once
// the TaskCell contract moved to kernel.
export {
  ADVISOR_BUDGET_CONTRACT,
  ADVISOR_BUDGET_SCHEMA,
  type AdvisorBudgetV1,
  CONSULT_KINDS,
  type ConsultKind,
  type ConsultResult,
  DEFAULT_ADVISOR_ROUNDS,
  advisorBudgetPath,
  consultDecrements,
  consumeConsult,
  initAdvisorBudget,
  readAdvisorBudget,
  resolveAdvisorRounds,
} from "./policy/advisor-budget";
export {
  CONFIRMATION_KEY_COMPONENTS,
  type ConfirmationDecision,
  type ConfirmationKey,
  type ConfirmationKeyComponent,
  type RunLocalConfirmationState,
  claimPrompt,
  createRunLocalState,
  decisionFor,
  recordDecision,
} from "./policy/confirmation-arbiter";
export {
  type PreviewConfirmationSession,
  claimConfirmation,
  createPreviewConfirmationSession,
  loadConfirmationEntries,
  previewConfirmation,
  recordConfirmationDecision,
} from "./policy/confirmation-gate";
export {
  DEFAULT_MAX_INSTANCES,
  INSTANCE_CAP_CONTRACT,
  INSTANCE_CAP_FAILURE,
  INSTANCE_RESERVATION_SCHEMA,
  type InstanceCapRefusal,
  type InstanceReservation,
  type InstanceReservationV1,
  type ReserveBatchResult,
  type ReserveInstanceInput,
  type ReserveResult,
  countLiveRunInstances,
  countOpenReservations,
  instanceCapFailure,
  isInstanceReservation,
  reserveInstance,
  reserveInstanceBatch,
  reserveRefused,
  resolveMaxInstances,
} from "./policy/instance-cap";
export {
  ISOLATED_LAUNCH_CLAIM_SCHEMA,
  ISOLATED_SPAWN_REFUSED,
  type IsolatedLaunchLane,
  IsolatedSpawnRefused,
  admitRelaunch,
  assertIsolatedLaneAdmitted,
  assertLaneInstanceExported,
  assertReservationAdmitsInstance,
  claimIsolatedLaunches,
  launchClaimPath,
} from "./policy/isolated-launch-admission";
export {
  type BusPathVerdict,
  ISOLATION_CONTRACT,
  type IsolatedSpawnVerdict,
  type ProjectedToolCheck,
  type ToolProjectionVerdict,
  authorizeProjectedToolCall,
  checkBusChannel,
  checkProjectedTool,
  privateBusChannels,
  projectionNarrowsOnly,
  projectionRefused,
  resolveIsolatedSpawn,
} from "./policy/isolation-guard";
export {
  type AccidentalWriteOpts,
  type AccidentalWriteResult,
  type AccidentalWriteViolation,
  DOCS_KNOWLEDGE_FRONTMATTER_REQUIRED_KEYS,
  PROVENANCE_JSON_REQUIRED_KEYS,
  type ProtectedSurface,
  SETTINGS_JSON_KNOWN_KEYS,
  SETTINGS_JSON_REQUIRED_KEYS,
  TRACE_JSONL_REQUIRED_KEYS,
  WORKSPACE_JSON_REQUIRED_KEYS,
  checkAccidentalWrite,
} from "./policy/no-accidental-write";
export {
  redactRunString,
  type RunExportPolicy,
} from "./egress/sanitized-run-export";
export {
  binaryVouchesForDescription,
  effectivePins,
  GUILD_MCP_SERVER_IDS,
  isMcpTool,
  isWellFormedShippedPins,
  type ShippedMcpPins,
  type ShippedPinFailure,
  shippedPinFor,
  verifyMcpDescription,
} from "./mcp/mcp-hash-pin";
export {
  BINDING_GUARD_LIMITS,
  laneBindingPathTarget,
} from "./policy/binding-path-guard";
export {
  type ClosedRunWrite,
  closedRunWriteTarget,
} from "./policy/closed-run-guard";
export {
  effectiveBypassPolicy,
  readScopeContext,
  readScopeFile,
  resolveScopeDecision,
} from "./policy/enforce";
export {
  bashWikiPath,
  bashWords,
  isLaneWorker,
  isWithin,
  laneWikiWriteTarget,
  resolvesUnderWiki,
  wikiDirectWriteTarget,
} from "./policy/lane-wiki-guard";
export {
  ALWAYS_ASK_HARD_SET,
  type BaselineConfig,
  cellKey,
  evaluateSafetyRails,
  GATE_TYPES,
  gateRequired,
  gatesPermittedToSkip,
  type GateType,
  GUILD_GATES,
  type GuildGate,
  HOST_MODES,
  type HostMode,
  NEVER_AUTONOMOUS_GATES,
  type PermissionDecision,
  type Phase,
  PHASES,
  resolveBaselineGolden,
  type SafetyRailEvaluation,
  validateBaselineGoldenTable,
} from "./policy/permission-policy-schema";
export { validateCloudTaskPacket } from "./egress/cloud-task-packet";
