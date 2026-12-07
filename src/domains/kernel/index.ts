/**
 * kernel — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/kernel/ may reach a sibling module directly.
 *
 * Folded here (KTD36): kernel. Named exports only (KTD1): an `export *` pulls
 * every module into every bundle that touches the index.
 */

export {
  formatBoundaryValidation,
  formatModuleHealthValidation,
  formatOwnershipValidation,
  loadModuleManifests,
  MODULE_MANIFEST_SCHEMA_VERSION,
  type ModuleBoundaryValidationResult,
  type ModuleBoundaryViolation,
  type ModuleHealthFinding,
  type ModuleHealthFindingReason,
  type ModuleHealthSummary,
  type ModuleHealthValidationResult,
  type ModuleImplementationMode,
  type ModuleInventory,
  type ModuleInventoryCategory,
  type ModuleInventoryEntry,
  type ModuleKind,
  type ModuleManifest,
  moduleManifestFiles,
  type ModuleOwns,
  type ModuleValidationResult,
  OWNED_INVENTORY_CATEGORIES,
  type OwnedInventoryCategory,
  ownersFor,
  type OwnershipFinding,
  type OwnershipValidationResult,
  validateModuleBoundaries,
  validateModuleHealth,
  validateModuleOwnership,
} from "./module-registry/module-manifest";
export { KTD29_DEEP_IMPORTS } from "./module-registry/deep-import-allowlist";
export {
  loadYamlApi,
  type YamlApi,
} from "./yaml/yaml-loader";
export {
  splitCamel,
  TOKEN_RE,
  tokenizeIdentifierAware,
} from "./ids/identifier-tokenize";
export {
  deepFreeze,
  type DeepFreezeOptions,
  freezeRegExpSafely,
  frozenList,
  isSealedCollection,
  type RegExpFreezePolicy,
  regExpWritesLastIndex,
  sealedCollectionValues,
  sealMap,
  sealSet,
} from "./collections/sealed-collections";
export {
  assertContained,
  canonicalizeRealPath,
  checkContained,
  type ContainedWriteResult,
  CONTAINMENT_REFUSAL_CODES,
  type ContainmentOk,
  type ContainmentOptions,
  type ContainmentPolicy,
  type ContainmentRefusalCode,
  type ContainmentRefused,
  type ContainmentResult,
  isRefused,
  isWithin,
  prepareContainedWrite,
  type PreparedWrite,
  type PrepareResult,
  writeContainedFile,
} from "./containment/path-containment";
// U-TIER (T08): the T0/T1/T2 bus contract. Here rather than in `dispatch` so the
// communication domain's artifact bus can enforce it without a dependency cycle.
export {
  authenticateBusTier,
  BUS_TIERS,
  busAuthFailed,
  type BusAuthResult,
  type BusDefect,
  type BusIdentity,
  type BusIdentityFacts,
  type BusMessage,
  busRefused,
  type BusTier,
  busTierForRole,
  busTierForTopic,
  type BusVerdict,
  checkBusMessage,
  checkBusPublish,
  LEAD_ROLE_IDS,
  TIER_BUS_CONTRACT,
} from "./ports/tier-bus";
export {
  provideRunBindingPort,
  runBindingPort,
  type RunBindingReadResult,
  type RunBindingRecord,
} from "./ports/run-binding";
export {
  packageIdentityPort,
  providePackageIdentityPort,
  type VerifiedReleaseIdentity,
} from "./ports/package-identity";
export { provideRungEnvPort, rungEnvFor } from "./ports/rung-env";
export {
  evolveApplyPort,
  provideEvolveApplyPort,
} from "./ports/evolve-apply";
export {
  provideTeamApprovalPort,
  teamApprovalPort,
  type TeamGateVerdict,
  type TeamProposalView,
} from "./ports/team-approval";
export {
  findPluginRoot,
  ownPluginRoot,
  PLUGIN_ROOT_MARKER,
  resolvePluginRoot,
  resolveValidatedPluginRoot,
} from "./bootstrap/plugin-root";
export {
  isSafeLaneId,
  isSafeRunId,
  LANE_ID_RE,
  RUN_ID_RE,
} from "./ids/safe-ids";
// The §1 canonical-hash rule (team-contracts). Pure (crypto only), so config and
// teams both reach it here without a teams -> config -> teams cycle.
export {
  canonicalYaml,
  cloneArtifact,
  codePointCompare,
  doubleQuoted,
  isPlainSafe,
  isSha256Hex,
  selfReferentialHash,
  sha256Hex,
} from "./hash/canonical-hash";
// R01: v2 identity field names v1 readers refuse instead of silently dropping.
export {
  RESERVED_IDENTITY_FIELDS,
  reservedIdentityFieldsIn,
} from "./ids/reserved-identity-fields";
// The Node 22.13-or-Bun floor, checked at session start and by the installer.
export { RUNTIME_FLOOR_REQUIREMENT, runtimeFloorViolation, type RuntimeVersions } from "./bootstrap/runtime-floor";

// The TaskCell contract (D3-D6): record shapes, state machine and path builders
// shared by dispatch, teams and the security policy rows. Pure: no I/O.
export {
  type AcceptHandoffRequest,
  type AcceptHandoffResult,
  type AcceptanceAuthority,
  type AgentInstanceV1,
  type AssignmentChannels,
  type AssignmentDependency,
  type AttemptLineage,
  type AuthorityDecision,
  type AwaitAssignmentAckResult,
  type AwaitReadyResult,
  type AwaitTerminatedResult,
  type CellFanout,
  type CellHandle,
  type CollectHandoffResult,
  type DeliverAssignmentResult,
  type DependencyGateResult,
  type GoalV1,
  type HandoffAcceptanceV1,
  type HandoffValidationV1,
  type HeartbeatResult,
  type InstanceHandle,
  type InstanceObservation,
  type InstanceRef,
  type LeadBinding,
  type ModelTier,
  type OpFailure,
  type ReapResult,
  type ReconstructedAttempt,
  type ReconstructedCell,
  type RejectHandoffRequest,
  type RejectHandoffResult,
  type SpawnCellRequest,
  type SpawnInstanceRequest,
  type SubmittedHandoff,
  type TaskAssignmentV2,
  type TaskAssignmentV2Base,
  type TaskAttemptV1,
  type TaskCellBackend,
  type TaskCellBudgets,
  type TaskCellFailure,
  type TaskCellRecordSet,
  type TaskCellRecordStore,
  type TaskCellState,
  type TaskCellSubstrate,
  type TerminalOutcome,
  type TerminalState,
  type TerminateRequest,
  type TerminateResult,
  type ToolPermissionProjection,
  type WaitOptions,
  ACCEPTANCE_AUTHORITIES,
  AGENT_INSTANCE_SCHEMA,
  GOAL_SCHEMA,
  HANDOFF_ACCEPTANCE_SCHEMA,
  HANDOFF_VALIDATION_SCHEMA,
  IllegalTransitionError,
  LEGAL_TRANSITIONS,
  TASK_ASSIGNMENT_V2_SCHEMA,
  TASK_ATTEMPT_SCHEMA,
  TASK_CELL_STATES,
  TERMINAL_STATES,
  assertTransition,
  assignmentId,
  attemptLineage,
  canTransition,
  dependencyGate,
  isHeartbeatStale,
  isTerminal,
  leadBinding,
  outOfScopeFiles,
  reconstructCellState,
  releasedLogicalTasks,
  validateAgentInstanceV1,
  validateTaskAttemptV1,
} from "./ports/task-cell";
export { type GuildHookEvent, emitClaudeHookEvent } from "./hooks/guild-hook-event";
