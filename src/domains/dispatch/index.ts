/**
 * dispatch — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/dispatch/ may reach a sibling module directly.
 *
 * Folded here (KTD36): dispatch, communication.
 */


// ── from src/modules/dispatch ──────────────────────────────────────────
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

// The specialist routing contract lives in config (its router reads it); dispatch keeps publishing it.
export type { SpecialistDispatchContract, SpecialistModelProvenance } from "../config";
export * from "./shadow-routing";
export * from "./task-cell-contract";
export * from "./task-cell-artifact-join";
export * from "./task-cell-runtime";
export * from "./task-cell-scale-audit";
export * from "./task-cell-telemetry-reconcile";
export * from "./task-cell-host-conformance";
export { recordRetrievalForCaller, recordToolRunClaim, resolveAssignmentAuthority } from "./worker-authority";

// MH-04 execution transports (`guild.execution.transports.v1`). Exported here
// because this index is the module's stable public entrypoint and the
// module-boundary checker requires cross-module consumers to import through it.
// The dependency direction is one-way: the ports module imports only the public
// lifecycle index (`guild.runtime.contracts.v1`) and reaches every concrete
// substrate through structural seams, so exporting it cannot pull a host adapter,
// tmux/ssh implementation, wrapper, or launcher into a consumer.
export * from "./execution-transport-ports";
export * from "./execution-transport-adapters";

// U-TIER (T08): cell completion oracles + ledger, the instance cap, structural
// isolation, the advisor round budget, and the session-binding copy that gives
// an assignment its host/model ids.
export * from "./progress-ledger";
export * from "./instance-cap";
export * from "./isolation-guard";
export * from "./isolated-launch-admission";
// T14: the closed adapter rung matrix as dispatch policy (KTD5, KTD28).
export * from "./adapter-rungs";
export * from "./advisor-budget";
export * from "./assignment-binding";

// E00 TaskCell controller facade (CD14). Named exports only: the source-only
// controller composition stays out of the public surface.
export {
  approveOraclePlan,
  classifyControllerOwner,
  ControllerRefusal,
  deriveReviewerCellAuthority,
  findQualifiedRunAcceptances,
  isQualifiedDownstreamRelease,
  locateAssignment,
  readApprovedOraclePlan,
  readControllerStatus,
  readRootIdentity,
  recordAuthorityDecision,
  recordControllerLoss,
  reviewPacketId,
  startTaskCellController,
  submitObservedHandoff,
  TASK_CELL_CONTROLLER_STATUS_VIEW,
  writeAckClaim,
  type ConsumerSpec,
  type ExpectedPaneIdentity,
  type LossTeardownPort,
  type ReleaseConsumerContext,
  type ReviewedBasisInput,
  type PaneIdentityPort,
  type QualificationVerdict,
  type ReviewerAuthority,
  type TaskCellController,
} from "./task-cell-controller";
export * from "./principal-provider";

// ── from src/modules/communication ──────────────────────────────────────────
export * from "./comms-format-lint";
export * from "./no-accidental-write";
export * from "./artifact-bus";
export { readTeamPlan, readTeamResult, writeTeamPlan, writeTeamResult } from "./station-artifacts";

// ── consumed outside the domain (T16: every importer goes through this index) ──
export {
  main as commsFormatLintMain,
} from "./comms-format-lint.cli";
export {
  claimConfirmation,
  createPreviewConfirmationSession,
  loadConfirmationEntries,
  previewConfirmation,
  recordConfirmationDecision,
} from "./confirmation-gate";
export {
  main as noAccidentalWriteMain,
} from "./no-accidental-write.cli";
export {
  buildTaskCell,
  deriveResolveInputsFromM0Evidence,
  planProductionDispatchModel,
  type ProductionDispatchModelOutcome,
  readTaskAssignmentV2,
  type TaskCellDispatchInput,
  writeTaskCell,
} from "./task-assignment-v2";
export {
  buildTaskAssignment,
  readTaskAssignment,
  taskAssignmentPath,
} from "./task-assignment";
export {
  buildAcceptance,
  classifyPersistedAcceptance,
  classifyPersistedTerminal,
  classifyPersistedValidation,
  type IntendedAcceptance,
  type IntendedTerminal,
  type PersistedLifecycleKind,
  type PersistedPublication,
  type PersistedRecordClass,
  publishPersistedLifecycleRecord,
  findOrphanedAttempts,
  findRunAcceptances,
  findRunTaskCells,
  isTerminationAuthorized,
  markAttemptOrphaned,
  publishSubmittedHandoffPointer,
  readAssignmentForInstance,
  readAttemptForInstance,
  type RunAcceptance,
  runDeterministicFloor,
  sealTerminalAttempt,
  type TaskCellInstanceIds,
  writeAcceptanceRecord,
} from "./task-cell-acceptance";
// ── 3.4.0 Capabilities: project tool admission, run, MCP broker, approval ──
export {
  approveTool,
  dryRunProposedTool,
  launchMcpTool,
  runProjectTool,
  type ToolRefusal,
} from "./tool-run";
