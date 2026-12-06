/**
 * teams — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/teams/ may reach a sibling module
 * directly. Named exports only.
 *
 * roster/     roster resolution, mint, scope, profile creation, capability resolution
 * compose/    station composer, team files, proposal, decision, schedule, dispatch approval
 * templates/  template schema and instantiation
 */

export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

// The canonical-YAML hasher lives in kernel; re-exported so the teams surface keeps it.
export { canonicalYaml, selfReferentialHash } from "../kernel";

// ── roster ──
export {
  AUGMENTING_AGENT_IDS,
  checkWorkspaceRosterScopes,
  deriveAgentsRegistry,
  deriveSkillsRegistry,
  GENERATED_MARKER,
  HOST_NATIVE_MARKER,
  listSpecialistTemplates,
  migrateTeamRoster,
  mintFromTemplate,
  projectInstanceToHostNative,
  resolveRoster,
  SPECIALIST_TEMPLATE_VERSION,
  tierForModel,
} from "./roster/roster";
export {
  type RosterAgentEntry,
  type RosterResolution,
  type RosterSkillEntry,
  type RosterSource,
  type Tier,
} from "./roster/roster-contract";
export {
  isMachineryAgentId,
  isSpecialistSkillId,
  isSpecialistTemplateId,
  listMachineryAgentIds,
  listSpecialistSkillPrefixes,
  listSpecialistTemplateIds,
  MACHINERY_AGENT_IDS,
  type MachineryAgentId,
  SPECIALIST_SKILL_PREFIXES,
  SPECIALIST_TEMPLATE_IDS,
  type SpecialistSkillPrefix,
  type SpecialistTemplateId,
} from "./roster/specialist-roster";
export {
  classMaysMintDeliveryRoster,
  COMPOSE_SCOPE_CONTRACT,
  COMPOSE_SCOPES,
  type ComposeScope,
  MINTING_CLASSES,
  type MintScopeVerdict,
  resolveMintScope,
  type RosterMember,
  type RosterSliceResult,
  sliceRosterForGoal,
} from "./roster/compose-scope";
export {
  gateProfileCreation,
  type MintedProfile,
  type ProfileCreationGate,
  readMintedProfiles,
  sliceMintedRosterForGoal,
} from "./roster/profile-create";
export {
  CAPABILITY_KINDS,
  type CapabilityKind,
  findCapability,
  inheritanceRoot,
  resolveCapabilities,
  toolDirOf,
} from "./roster/capability-resolve";
export {
  reconcileProjection,
} from "./roster/capability-projection";

// ── compose ──
export {
  type AdvisoryChallenger,
  type AdvisoryChallengerSignal,
  type AdvisoryPanelPolicy,
  type AdvisoryPanelV1,
  buildTierIndex,
  type CellFanout,
  composeStationTeam,
  COMPOSITION_TRACE_SCHEMA,
  type CompositionTraceV1,
  COST_GATE_POLICY,
  type CostBand,
  type CostEstimate,
  type DecompositionSignals,
  deriveDecompositionSignals,
  type FanoutOverride,
  type FanoutOverrideRecord,
  type FanoutSignalsFired,
  IMPLIED_RULES,
  type ImpliedRule,
  isNonEmptyString,
  isNonEmptyStringArray,
  isStation,
  type LaneSource,
  type LeadBindingKind,
  scoreFanoutMode,
  STATION_POLICY,
  STATION_POLICY_SCHEMA,
  type StationComposeConfig,
  type StationDefault,
  type StationId,
  STATIONS,
  type StationSignals,
  TEAM_PLAN_SCHEMA,
  TEAM_RESULT_SCHEMA,
  TEAM_SIZE_POLICY,
  type TeamPlanLane,
  type TeamPlanV1,
  type TeamResultLane,
  type TeamResultV1,
  validateTeamPlanV1,
  validateTeamResultV1,
} from "./compose/station-composer";
export {
  type EmitOptions,
  emptyStationSignalsV1,
  readContainedTeamArtifact,
  signalsOf,
  STATION_SIGNAL_KEYS,
  STATION_SIGNALS_SCHEMA,
  type StationSignalKey,
  type StationSignalsV1,
  TEAM_PLAN_DIR,
  TEAM_RESULT_DIR,
  type TeamArtifactKind,
  teamArtifactPath,
  validateStationSignalsV1,
  writeRunArtifact,
  writeTeamArtifactBytes,
} from "./compose/station-signals";
export {
  collectStringLeaves,
  findNestedForbiddenSchema,
  foldOrchestratorContext,
  GOAL_CONTRACT,
  GOAL_SCHEMA,
  GOAL_STATUS_SCHEMA,
  GOAL_STATUS_STATES,
  type GoalStatusState,
  type GoalStatusV1,
  type GoalV1,
  lintOrchestratorContext,
  NEXT_NEEDS,
  type NextNeed,
  ORCHESTRATOR_WINDOW,
  type OrchestratorContext,
  type OrchestratorLintFinding,
  type OrchestratorLintInput,
  SUMMARY_TOKEN_CAP,
  validateGoalStatusV1,
  validateGoalV1,
  WORKFLOW_CLASSES,
  type WorkflowClass,
} from "./compose/goal-contract";
export {
  legacyTeamFilePath,
  phaseFromTeamPath,
  readActivePhase,
  readCurrentPhasePointer,
  readPlanOwnerTaskIds,
  readPlanTaskIdSet,
  resolveDeadLaneKeys,
  resolveTeamFile,
  slugFromTeamPath,
  teamFilePath,
  writeCurrentPhasePointer,
} from "./compose/team-file";
export {
  composeProposal,
  validateProposal,
  type TeamProposalV2,
  writeProposal,
} from "./compose/team-proposal";
export {
  dispatchGate,
  type DispatchGateVerdict,
  proposalHashOf,
  recordDecision,
  type TeamDecisionV1,
  writeDecision,
} from "./compose/team-decision";
export {
  buildProposalReview,
  DECISION_VOCABULARY,
  kindCoverage,
  type LoadedDecision,
  loadPersistedDecisions,
  parseDecisionVerb,
  planRestructure,
  preDispatchGate,
  renderProposalReview,
  renderRestructurePlan,
  scanCapReintroduction,
  teamPlanDir,
} from "./compose/team-decision-surface";
export {
  type TeamScheduleV1,
} from "./compose/team-schedule";
export {
  assertDispatchApproved,
  resolveApprovalOverride,
} from "./compose/dispatch-approval";

// ── templates ──
export {
  type ArtifactSkeletons,
  type DefineSkeleton,
  type ExploreSkeleton,
  type InstantiateResult,
  instantiateTemplate,
  isTemplateV1,
  runSelfCheck,
  TEMPLATE_SCHEMA_VERSION,
  TEMPLATE_V1_EXAMPLE,
  type TemplateV1,
  validateTemplateV1,
  type ValidationResult,
} from "./templates/template-schema";
