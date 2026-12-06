/**
 * config — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/config/ may reach a sibling module directly.
 *
 * Folded here (KTD36): config, capability, prompting.
 */


// ── from src/modules/host-runtime (T14) ──────────────────────────────────────
// Host identity is truth, so it lives in a domain (KTD27: adapters map, they do
// not own truth). src/adapters keeps only the per-host runtime that implements
// these contracts; a domain never imports it (KTD4). The names are exactly the
// ones host-runtime published, so the fold stays bijective. First, on purpose:
// these modules depend only on the kernel, and evaluating them before the rest
// of config keeps a lifecycle -> config cycle from reading them uninitialised.
export type { HostKind } from "./host-types";
export type { HostCapabilityManifest } from "./host-capability-manifest";
export { HOSTKIND_TO_REGISTRY_ID, hostKindToRegistryId, normalizeHostId } from "./host-id-namespace";
export { resolveRung, type DegradationReceipt } from "./adapter-fallback-ladders";
export { filterHostProfiles } from "./host-profiles-validate";
export { getRegistryEntry } from "./host-registry";
export {
  HOST_FAMILIES,
  HOST_IDS,
  HOST_REGISTRY_ROWS,
  type AdapterBinding,
  type AuthProbe,
  type HostFamilyId,
  type HostId,
  type HostRegistryEntry,
  type Installability,
} from "./host-registry-schema";
export {
  HOST_ADAPTER_CONTRACT_VERSION,
  HOST_ADAPTER_OPERATIONS,
  type BootstrapRequest,
  type CollectRequest,
  type DispatchRequest,
  type HostAdapter,
  type HostAdapterCapabilityProfile,
  type HostAdapterOperation,
  type HostAdapterReceipt,
  type HostAdapterResult,
  type HostAdapterStatus,
  type MemoryRequest,
  type PreflightRequest,
  type RenderCommandSurfaceRequest,
  type RenderPackageRequest,
  type RenderPermissionDecisionRequest,
  type ResolveModelParamsRequest,
} from "./host-adapter-contract";
export {
  defaultProbeEnv,
  detectProviders,
  recommendProvider,
  resolveAuthorHost,
  selectReviewer,
  type AuthorIdentityTrust,
  type DetectedProvider,
  type DetectionResult,
  type DetectOptions,
  type HostFamily,
  type ProbeEnv,
  type ProviderKind,
  type RecommendResult,
  type ResolvedReview,
  type SelectResult,
} from "./models/provider-detect";
export {
  buildSessionContext,
  loadOrCreateFingerprintSalt,
  loadSessionContext,
  makeFingerprint,
  restoreSessionContext,
  sessionContextPath,
  writeSessionContext,
  type AuthMode,
  type BuildSessionContextInput,
  type ExecutionTargetBlock,
  type GuildSessionContextV1,
  type HostHandshakeIdentity,
  type HostSurface,
  type IdentityConfidence,
  type IdentitySource,
  type IdentityTrust,
  type NativeAdapterIdentity,
  type SessionContextFs,
  type SessionHostBlock,
  type SessionHostFamily,
  type SessionIdentityBlock,
  type TargetProviderKind,
} from "./session-context";
// The model-discovery PORT. Concrete per-target adapters implement it in
// src/adapters/model-discovery; the catalog normalizes what they return.
export {
  compareVersions,
  DEFAULT_DISCOVERY_BUDGET_MS,
  DiscoveryBudgetExceeded,
  DiscoveryParseRejected,
  FAILURE_REASONS,
  failureResult,
  fingerprintOrUnknown,
  isFailureReason,
  nullIo,
  runAdapter,
  toolVersionInRange,
  withBudget,
  type DiscoveryAdapter,
  type DiscoveryIo,
  type DiscoveryMethod,
  type DiscoveryStatus,
  type FailureReason,
  type ListingSource,
  type RawDiscoveryResult,
  type RawModelEntry,
  type ToolVersionRange,
} from "./models/model-discovery-contract";

// Native-host configuration identity parsing (C-UPDATE): the one shared,
// read-only, fail-closed parser for host registry/config files.
export {
  claudeConfigRoots,
  codexConfigHome,
  NativeConfigParseError,
  parseNativeToml,
  selectCodexMarketplaceIdentity,
  type CodexIdentitySelection,
  type NativeChannelIdentity,
  type NativeConfigRefusalCode,
  type NativeTomlTable,
  type NativeTomlValue,
} from "./native-config-parser";

// ── from src/modules/config ──────────────────────────────────────────
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

export {
  CAPABILITY_AUTO_CREATE_POLICIES,
  CAPABILITY_RESOLVER_MODE_AFTER_F7,
  CAPABILITY_RESOLVER_MODE_DEFAULT,
  CAPABILITY_RESOLVER_MODES,
  CAPABILITY_ROLE_SLUG_MAX_LEN,
  CAPABILITY_SUGGESTION_BUDGET_MAX,
  CAPABILITY_SUGGESTION_BUDGET_MIN,
  type CapabilityAutoCreatePolicy,
  type CapabilityResolverMode,
  DEFAULT_ESCALATION_MARKERS,
  DEFAULTS,
  isCanonicalRoleSlug,
  isValidCapabilityValue,
  LOG_ROTATION_THRESHOLD_BYTES,
  NON_INHERITABLE_KEYS,
  roleSlugDedupKey,
  SIDECAR_MAX_BYTES,
} from "./settings/config-defaults";
export {
  assertPolicyWrite,
  canonicalPolicyKey,
  findHostIdentity,
  findModelNameInText,
  getByPath,
  HOST_FAMILY_TOKENS,
  type HostIdentityHit,
  type HostIdentityKind,
  isPolicyKey,
  MODEL_FAMILY_TOKENS,
  POLICY_KEY_ALIASES,
  POLICY_KEYS,
  policyDefaults,
  policyKeySpec,
  type PolicyKeySpec,
  type PolicyKeyType,
  PolicyRejectedError,
  scanHostIdentity,
  setByPath,
  validatePolicyValue,
} from "./policy/policy-keys";
export {
  type LegacyAliasRecord,
  POLICY_FILES,
  POLICY_OVERLAY_FILE,
  policyFilesFor,
  policyOverlayFile,
  type PolicySource,
  policyValue,
  type ResolvedPolicy,
  resolvePolicy,
  type ResolvePolicyOptions,
  writePolicyOverlay,
} from "./policy/policy-resolver";
export {
  type BindForRunOptions,
  type BindFsSeam,
  type BindResult,
  bindSession,
  bindSessionForRun,
  type BindSessionOptions,
  type DetectedSession,
  detectSession,
  type EvidenceGrade,
  isUnknownHost,
  modelFamilyForHostFamily,
  type PromptComposeRef,
  readSessionBinding,
  SESSION_BINDING_FILE,
  SESSION_BINDING_V1_FIELDS,
  type SessionBinding,
  sessionBindingPath,
  UNKNOWN_HOST_FAMILY,
  UNKNOWN_MODEL_FAMILY,
} from "./session-binding";
export {
  validateCrossHostBlock,
  validateDefaults,
  validateMcp,
  validateModels,
  validateSecretsPolicy,
  validateSecurity,
} from "./settings/config-validation";
export {
  deepMerge,
  initiativeIsWorkspaceScoped,
  isPlainObject,
  type ResolvedConfig,
  type ResolveOptions,
  RESOLVER_TIER1_KEYS,
  type ResolveResult,
  resolveSettings,
  rigorProfile,
  type RigorProfile,
  type Source,
} from "./settings/settings-resolver";
export {
  resolveWorkspaceMode,
} from "./settings/workspace-mode";
export {
  type ResolvedTierModel,
  resolveTierModel,
  type TierHostValue,
  type TierModelSpec,
} from "./models/tier-model";

// ── from src/modules/capability ──────────────────────────────────────────
export {
  CACHE_KEY_COMPONENTS,
  CACHED_INSPECTION_BUDGET_MS,
  type CacheKeyIdentity,
  canonicalYamlFlat,
  type CatalogCacheKey,
  type CatalogStore,
  createCacheKey,
  createStore,
  DEFAULT_CATALOG_TTL_SECONDS,
  type FileStoreOptions,
  invalidateKey,
  isModelCatalogCachePath,
  isReusableCacheKey,
  isRunLocalCacheKey,
  isSnapshotStale,
  legacyModelCatalogCacheDir,
  MODEL_CATALOG_CACHE_DIRNAME,
  MODEL_CATALOG_CACHE_REL,
  MODEL_CATALOG_CACHE_REL_SEGMENTS,
  MODEL_CATALOG_SCHEMA_VERSION,
  modelCatalogCacheDir,
  nextGeneration,
  type PublishResult,
  publishSnapshot,
  purgeRunLocalEntries,
  readSnapshot,
  readUnderLockTimeout,
  type ReusableCacheKey,
  type RunLocalCacheKey,
  runScopeFor,
  sha256Hex,
  singleflight,
  singleflightDiscover,
  type SingleflightOptions,
  type SingleflightOutcome,
  type StoredSnapshot,
  UNCACHED_DISCOVERY_BUDGET_MS,
  UnknownOrgQuarantineViolation,
} from "./capability/catalog-cache";
export {
  buildCompatibilityCatalog,
  COMPATIBILITY_ASSET_ROOTS,
  COMPATIBILITY_CATALOG_SCHEMA,
  COMPATIBILITY_DEPRECATION_STATES,
  type CompatibilityCatalog,
  type CompatibilityCatalogEntry,
  type CompatibilityDeprecationState,
  type CompatibilityUsageEmission,
  compatibilityUsageForRead,
  readCatalogEntry,
  requiredAssetIdsForG5,
  SHIPPED_COMPATIBILITY_ASSET_COUNT,
  SHIPPED_DOMAIN_SKILL_COUNT,
  SHIPPED_DOMAIN_SKILL_IDS,
  SHIPPED_TEMPLATE_COUNT,
  suggestableAssets,
  type SuggestableAssets,
} from "./capability/compatibility-catalog";
export {
  BENIGN_COMPATIBILITY_READ_REASONS,
  COMPATIBILITY_ASSET_KINDS,
  COMPATIBILITY_READ_REASONS,
  COMPATIBILITY_USAGE_DISPOSITION,
  COMPATIBILITY_USAGE_EVENT_NAME,
  COMPATIBILITY_USAGE_OUTCOME_TYPE,
  COMPATIBILITY_USAGE_SCHEMA,
  type CompatibilityAssetKind,
  type CompatibilityReadReason,
  type CompatibilityUsageRollup,
  type CompatibilityUsageRollupInput,
  type CompatibilityUsageV1,
  DEPENDENCE_COMPATIBILITY_READ_REASONS,
  evaluateG5,
  G5_MIN_CLEAN_RELEASES,
  type G5Input,
  type G5Verdict,
  isCompatibilityUsageV1,
  isDependenceRead,
  parseCompatibilityUsageV1,
  rollupCompatibilityUsage,
} from "./capability/compatibility-usage";
export {
  claimPrompt,
  CONFIRMATION_KEY_COMPONENTS,
  type ConfirmationDecision,
  type ConfirmationKey,
  type ConfirmationKeyComponent,
  createRunLocalState,
  decisionFor,
  recordDecision,
  type RunLocalConfirmationState,
} from "./policy/confirmation-arbiter";
export {
  adjudicateIndependence,
  type AdjudicationRef,
  buildIndependenceAdjudication,
  type IndependenceAdjudication,
  type ReviewPartyFacts,
  validateAdjudicationRef,
  validateWrittenAdjudication,
  type WrittenAdjudication,
} from "./policy/independence-predicates";
export {
  assertPersistableIndependence,
  findBoundAdjudications,
  INDEPENDENCE_DIR,
  type IndependenceBinding,
  independenceDirForRunDir,
  loadWrittenAdjudications,
  persistIndependenceAdjudication,
  validateIndependenceBinding,
} from "./policy/independence-record";
export {
  persistInspectionReport,
} from "./models/inspection-persist";
export {
  DEFAULT_INSPECTION_LABEL,
  recordRunInspectionEvidence,
  type RecordRunInspectionInput,
  type RecordRunInspectionOutcome,
} from "./models/inspection-record";
export {
  appendEvidenceEvent,
  type AvailableEvidenceTransition,
  type CatalogDiscovery,
  type CatalogModel,
  type CatalogSnapshot,
  type CatalogTarget,
  type CatalogTier,
  confidenceForListing,
  defaultEvidenceStateForTarget,
  type DispatchReceiptAvailableEvent,
  dispatchUpgrade,
  eligibleForPurpose,
  EVIDENCE_STATES,
  type EvidenceConfidence,
  type EvidenceEvent,
  type EvidenceState,
  evidenceStateForListing,
  freezeSnapshot,
  LEGAL_EVIDENCE_TRANSITIONS,
  LISTING_AUTHORITY,
  listingAuthorityFor,
  type ListingAuthorityRow,
  type ListingAvailableEvent,
  type ModelEvidence,
  type NonAvailableEvidenceEvent,
  type NonAvailableEvidenceTransition,
  normalizeDiscovery,
  type NormalizeOptions,
  projectionAllowed,
  type PurposeClass,
  purposeClassFor,
  TIER_MAPPING_VERSION,
  tierForCanonicalId,
} from "./models/model-catalog";
export {
  type BuildInspectionInput,
  buildModelInspection,
  type InspectionCatalogBlock,
  type InspectionCatalogModelRow,
  MODEL_INSPECTION_SCHEMA,
  type ModelInspectionV1,
} from "./models/model-inspect";
export {
  COMPLEXITIES,
  CONDITION_KINDS,
  INDEPENDENCE_LEVELS,
  type IndependenceLevel,
  isReviewClassPurpose,
  maxComplexity,
  type ModelPolicyV2,
  OPERATOR_BASELINE_POLICY,
  type ParsedSelector,
  parseSelector,
  POLICY_PURPOSES,
  POLICY_TIERS,
  type PolicyComplexity,
  type PolicyPurpose,
  type PolicyRoute,
  type PolicySelectorEntry,
  type PolicyTier,
  type PolicyValidationCatalogModel,
  purposeComplexityFloor,
  type PurposePolicy,
  purposeTierFloor,
  reachableComplexities,
  REVIEW_CLASS_PURPOSES,
  type ReviewClassPurpose,
  type RouteComplexity,
  type RouteCondition,
  type RouteConditionKind,
  tierForComplexity,
  validateModelPolicy,
} from "./models/model-policy";
export {
  advanceChain,
  type AttemptRecord,
  type CatalogSnapshotModel,
  classifyServedAttempt,
  expandSelector,
  FALLBACK_FAILURE_TAXONOMY,
  fallbackHash,
  finalizeInterrupted,
  finalizeReceipt,
  freezeChain,
  type FrozenFallbackEntry,
  persistResolutionReceipt,
  type ReceiptVerification,
  recordAttempt,
  RESOLUTION_STATUSES,
  type ResolutionReceipt,
  type ResolutionStatus,
  resolve,
  type ResolveInputs,
  type ResolveRequest,
  type RouteSelectionResult,
  selectRoute,
  simulateCatalogChange,
  type SubstitutionClass,
  totalCatalogOrder,
  verifyResolutionReceipt,
} from "./models/model-resolver";
export {
  type DualReadResolution,
  LEGACY_FILLABLE_PURPOSES,
  type LegacyConflict,
  migrationPreview,
  type MigrationPreview,
  resolveWithLegacy,
} from "./policy/policy-migration";
export {
  AUTHORITATIVE_PURPOSE_SOURCES,
  type DispatchTreeEvent,
  type EffectivePurposeResolution,
  type RejectedLabel,
  resolveEffectivePurpose,
} from "./policy/purpose-provenance";
export {
  CAPABILITY_RESOLUTION_INTENTS,
  type CapabilityResolutionIntent,
  type CapabilityResolutionOutcome,
  type CapabilityResolutionRequest,
  classifyCompatibilityRead,
  type CompatibilityReadClassification,
  isResolverModeFailure,
  MODE_TRANSITION_DIRECTIONS,
  type ModeTransitionDirection,
  type ModeTransitionOutcome,
  planModeTransition,
  resolveCapability,
  RESOLVER_AUTHORITIES,
  RESOLVER_MODE_FAILURES,
  RESOLVER_MODE_OUTCOME_SCHEMA,
  RESOLVER_MODE_POLICIES,
  type ResolverAuthority,
  type ResolverModeFailure,
  resolverModePolicy,
  type ResolverModePolicy,
  resolverModeRank,
} from "./capability/resolver-mode";
export {
  affinityBoost,
  backendForMode,
  getDefaultModelTierMap,
  isAntigravityCli,
  isClaudeCli,
  isClaudeHost,
  isCodexCli,
  isCodexHost,
  isPiCli,
  rankScore,
} from "./settings/rank";
export {
  resolveRoles,
  type Role,
  ROLE_STRENGTHS,
  type RoleResolution,
  type RoleResolutionSet,
  type RoleResolveInput,
  ROLES,
  type RoleStrength,
  validateRoleResolutionSet,
  type ValidationResult,
} from "./models/role-model-schema";
export {
  gateM2,
  loadVerifiedM0Reports,
  type M2EvidenceRefs,
  type M2Gate,
  readRoutingFlags,
  rollbackV2Routing,
  ROUTING_FLAG_DEFAULTS,
  ROUTING_FLAG_KEYS,
  type RoutingFlagKey,
  type RoutingFlagReadResult,
  type RoutingFlags,
  type RoutingFlagValue,
} from "./capability/routing-rollout";
export {
  ADVISORY_SUBSTRATES,
  type AdvisorySubstrate,
  advisorySubstrateFromRoles,
  availableRegistryRows,
  resolveRolesForRun,
} from "./models/role-resolver";
export {
  type AgentMode,
  type BackendCapability,
  type CapabilityRequirements,
  type HostCapabilitySet,
  type LaneRequest,
  type ModelParams,
  planTeamRouting,
  type PlanTeamRoutingOpts,
  type RejectedHost,
  resolveModel,
  resolveModelParams,
  type RoutableHost,
  route,
  RouteError,
  type RouteOptions,
  type RouteTarget,
  type RoutingDecision,
  type SpecialistBackend,
  type SpecialistRoute,
  type Tier,
  type WorkType,
} from "./settings/router";
export type { SpecialistDispatchContract, SpecialistModelProvenance } from "./settings/specialist-contract";
export {
  hostKindRank,
} from "./policy/tiebreak";
export {
  CLAUDE_TIER_FALLBACK,
  defaultTierModels,
  defaultTiersMap,
  type HostTierMap,
  tierDefaults,
  tierDefaultsForHost,
  tierForModel,
} from "./models/tier-defaults";

// ── from src/modules/prompting ──────────────────────────────────────────
export {
  approxTokens,
  type ComposedPrompt,
  type ComposeExtensions,
  composePrompt,
  composeSessionPrompt,
  concreteModelNameIn,
  DIALECT_TOKEN_BUDGET,
  DIALECTS_DIRNAME,
  type LoadedPromptExtensions,
  loadPromptExtensions,
  MODEL_FAMILIES,
  PLUGIN_DIALECTS_REL,
  type PromptFragment,
  type PromptIdentityHit,
  promptIdentityIn,
  type PromptIdentityKind,
  PromptRejectedError,
  PROMPTS_DIRNAME,
  type SessionComposeInput,
  type SkipReason,
  USING_GUILD_BASE_RELS,
  USING_GUILD_OVERLAY,
} from "./prompting/compose-prompt";
export {
  buildPrompt,
  type TeamPromptSpecialist,
} from "./prompting/team-prompt";

// ── consumed outside the domain (T16: every importer goes through this index) ──
export {
  ADAPTER_SURFACES,
  type AdapterSurface,
  FALLBACK_LADDER_TABLE,
  INFERRED_HOSTS,
  isHostInferred,
  type Rung,
  rungLoss,
  RUNGS,
  validateDegradationReceipt,
  validateLadderTableComplete,
} from "./adapter-fallback-ladders";
export {
  createHostAdapter,
} from "./host-adapter-contract";
export {
  CLAUDE_CAPABILITIES,
  CODEX_CAPABILITIES,
  type GuildHostCapabilitiesV1,
  INJECTION_SUPPORT,
  type PermissionMode,
  REQUIRED_HOOK_EVENTS,
  UPDATE_COMMANDS,
  type UpdateCaps,
  validateHostCapabilitiesV1,
} from "./host-capabilities-schema";
export {
  registryIdToCanonicalHostKind,
} from "./host-id-namespace";
export {
  CLI_NATIVE_HOSTS,
  hostOpenPreflight,
} from "./host-open-preflight";
export {
  validateHostProfiles,
} from "./host-profiles-validate";
export {
  isHostRegistryEntry,
  validateHostRegistryEntry,
} from "./host-registry-schema";
export {
  DERIVED_HOST_CAPABILITY_ROWS,
  getRegistryEntryForHostKind,
  resultAdapterForFamily,
} from "./host-registry";
export {
  parseModelsArgs,
  runModelsCommand,
} from "./models/models-command";
export {
  resolveSettings as resolveSettingsUntraced,
} from "./settings/settings-reader";
export { toolHostGate } from "./tool-host-gate";
export { DEFAULT_LIFETIME_POLICY, lifetimePolicyFrom, readLifetimePolicy, type LifetimePolicy } from "./policy/lifetime-policy";
export { readEmbeddingsPolicy, type EmbeddingsPolicy } from "./policy/embeddings-policy";
export { DEFAULT_KNOWLEDGE_POLICY, readKnowledgePolicy, type KnowledgePolicy } from "./policy/knowledge-policy";
export { DEFAULT_RUNTIME_POLICY } from "./policy/runtime-policy";
export {
  DEFAULT_REMOTE_STORE_POLICY,
  readRemoteStorePolicy,
  RemoteStoreConfigError,
  remoteStorePolicyFrom,
  remoteStorePolicyProblems,
  validRemoteStorePolicy,
  type RemoteStorePolicy,
} from "./policy/remote-store-policy";
export {
  ADOPTION_MANIFEST_SCHEMA,
  ADOPTION_REASONS,
  ADOPTION_RESOLUTIONS,
  type AdoptionEntry,
  type AdoptionManifestV1,
  type AdoptionReason,
  entryDigest,
  LEGACY_HOMES,
  type LegacyHome,
  type LegacyLocator,
  manifestCommitment,
  resolveCurrentDefinitionRef,
  resolveHistorical,
  validateAdoptionEntry,
  validateAdoptionManifestV1,
  validateLegacyLocator,
  verifyAgainstTip,
} from "./capability/adoption-manifest";
export {
  surfaceCapabilityCandidates,
} from "./capability/candidate-surface";
export {
  classifyContextManagerWrite,
} from "./capability/context-manager-contract";
export {
  FEDERATION_DEFINITION_MANIFEST_REF_SCHEMA,
  validateFederationDefinitionManifestRefV1,
} from "./capability/federation-definition-manifest-ref";
export {
  baselineBinding,
  type BoundBaseline,
  type DerivedFacts,
  emitCapabilityProfile,
  hashTree,
  profileRelPath,
  readCapabilityProfile,
  snapshotFeedstock,
  snapshotTreeHashes,
} from "./capability/profile-emit";
export {
  validateProjectCapabilityProfileV1,
} from "./capability/project-capability-profile";
export {
  DEFINITION_KINDS,
  type DefinitionLayer,
  PROJECT_DEFINITION_REF_SCHEMA,
  type ProjectDefinitionRefV1,
  REF_VERIFICATION_FAILURES,
  validateProjectDefinitionRefV1,
} from "./capability/project-definition-ref";
export {
  type CapabilityFeatureGateRegistryV1,
  executeResolverRollback,
  FEATURE_GATE_REGISTRY_SCHEMA,
  FEATURE_GATE_RELPATH,
  readFeatureGateRegistry,
  shadowCompareCapability,
  validateFeatureGateRegistry,
  writeFeatureGateRegistry,
} from "./capability/strangler-control";
export {
  writeBackScoredTier,
} from "./capability/write-back-scored-tier";
export {
  coerceCapabilityBlock,
  HELP,
  loadFileConfig,
  loadLocalOverride,
  parseArgs,
  type ParsedArgs,
  scaffold,
  validateCapability,
  validateCrossHostBlock as validateCliCrossHostBlock,
  validateDefaults as validateCliDefaults,
  validateMcp as validateCliMcp,
  validateModels as validateCliModels,
  validateRoles,
  validateSecretsPolicy as validateCliSecretsPolicy,
  validateSecurity as validateCliSecurity,
} from "./settings/config-cli";
export {
  advanceResolverModeOnApproval,
  type ConfigFieldSpec,
  defaultIsValidValue,
  type FieldProvenance,
  type MaterializedField,
  mayReconcileWrite,
  reconcile,
  RECONCILE_MODES,
  type ReconcileMode,
  type ReconcileResult,
  validateConfigFieldSpec,
} from "./settings/config-reconcile-contract";
export {
  applyResolverModeAdvanceOnApproval,
  defaultReconcileIO,
  reconcileConfig,
  type ReconcileIO,
  RESOLVER_ADVANCE_TARGET,
  summarizeReconcile,
} from "./settings/config-reconcile";
export {
  type ConfigSource,
  renderAllHostConfigs,
  type RenderConfigLike,
} from "./settings/config-render";
export {
  CONFIG_SCHEMA,
  getFieldSpec,
  isSecuritySensitiveKey,
} from "./settings/config-schema";
export {
  type ConfigScope,
  type ConfigUiMeta,
  type ConfirmationStrength,
} from "./settings/config-ui-metadata";
export { CONFIG_UI_METADATA } from "./settings/config-ui-metadata";
export {
  CONFIG_UI_GROUP_ORDER,
  getByPath as configUiGetByPath,
  requiredConfirmationFor,
  safeErrorMessage,
  SECRET_MASK,
  sourceForKey,
  UNRENDERABLE_ERROR,
} from "./settings/config-ui-surface";
export {
  buildHostConfigUiSurface,
  type ConfigUiKeyView,
  type HostConfigUiSurface,
  parseConfirmation,
  planConfigUiEdit,
} from "./settings/config-ui-surface";
export {
  isUnstampedAdoption,
  MAX_ENTRIES,
} from "./capability/adoption-manifest";
export {
  DEFINITION_LAYERS,
  layerAgreesWithPath,
  MAX_DEFINITION_ID,
  MAX_PROJECT_ID,
  MAX_RELATIVE_PATH,
  MAX_SKILLS,
} from "./capability/project-definition-ref";
export {
  canonicalJSON,
  compareRoutingAb,
  deepEqualCanonical,
} from "./capability/routing-ab-contract";
