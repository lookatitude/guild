/**
 * distribution — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/distribution/ may reach a sibling module directly.
 *
 * Folded here (KTD36): distribution, docs-sync. Named exports only.
 */

export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

export * as InventorySchema from "./inventory/inventory-schema";
export * as SurfaceManifestApi from "./inventory/surface-manifest";
export {
  ADOPTION_CONFLICTS,
  ADOPTION_DISPOSITIONS,
  ADOPTION_MANIFEST_RELPATH,
  ADOPTION_PROVENANCE_KEY,
  ADOPTION_REPORT_SCHEMA,
  REFERENCE_SITES,
  adoptionCommitmentJournalRelpath,
  applyAdoptionPlan,
  buildAdoptionReport,
  commitAdoptionManifest,
  readAdoptionManifest,
  rollbackAdoption,
} from "./capability/adoption-migrate";
export {
  definitionRefForDispatch,
  readCommittedAdoptionManifest,
} from "./capability/definition-ref-for-dispatch";
export {
  collectCompatibilityUsageWindow,
  writeFrozenCompatibilityCatalog,
} from "./capability/compatibility-loader";
export {
  createMigrationBoundary,
  createMigrationObservation,
  loadAttestedMigrationBoundary,
  type MigrationRuntimeHost,
  type MigrationRuntimePackageV1,
  sealMigrationObservationRun,
  snapshotMigrationRuntimePackage,
  verifyInstalledMigrationRuntimePackage,
  verifySubstantiveMigrationObservation,
  writeMigrationBoundary,
  writeMigrationObservation,
} from "./capability/migration-evidence";
export {
  advanceMigrationWindow,
  inspectMigrationWindow,
  legacyRemovalEligibility,
  recordMigrationRelease,
  restartMigrationWindow,
  startMigrationWindow,
} from "./capability/migration-window";
export {
  canonicalizeSelfBuildDefinitions,
  federateSelfBuildDefinitions,
  prepareSelfBuildRollbackBundle,
  runSelfBuildRollbackDrill,
} from "./capability/self-build-canonicalize";
export {
  applyWorkspaceRoleLocalization,
  type WorkspaceRoleLocalizationPlan,
} from "./capability/workspace-role-localize";
export {
  checkClaudeEquivalence,
  EQUIVALENCE_SURFACES,
  type EquivalenceResult,
  type ExpectedSurfaces,
  INTENTIONAL_EXCLUSIONS,
  type IntentionalExclusion,
  jsonEquivalent,
  type LogicalPackage,
  normalizeJson,
  normalizeText,
  PROVENANCE_FIELDS,
  SORTED_MANIFEST_ARRAYS,
  textEquivalent,
} from "./conformance/equivalence-contract";
export {
  checkCoverage,
  checkParity,
  checkSubset,
  COVERAGE_ENFORCED_CATEGORIES,
  type CoverageCategoryResult,
  type CoverageResult,
  type CoverageResult as CheckCommandCoverageCoverageResult,
  type DiscoveredSurfaces,
  DISCOVERY_RULES,
  type DiscoveryRule,
  type PackageReferences,
  type ParityResult,
  type SubsetResult,
} from "./conformance/parity-contract";
export {
  evaluateReleaseConformance,
  MH09_EVALUATOR_VERSION,
  MH09_MAX_REQUEST_CHARS,
  MH09_MAX_REQUEST_DEPTH,
  MH09_MODES,
  MH09_OWNER_KEY,
  MH09_REQUEST_MEMBERS,
  MH09_STABLE_IDS,
  type Mh09EvaluationRequest,
  type Mh09EvaluationResult,
} from "./conformance/release-conformance-evaluator";
export {
  evaluateTransportedReleaseConformance,
  type HostAdapterConformanceOwner,
  type HostAdapterConformanceOwnerRequest,
  installHostAdapterConformanceOwner,
  RELEASE_INTEGRATION_CONTROLS,
  RELEASE_INTEGRATION_MAX_REQUEST_CHARS,
  RELEASE_INTEGRATION_MAX_REQUEST_DEPTH,
  RELEASE_INTEGRATION_OWNER_BOUNDARIES,
  RELEASE_INTEGRATION_OWNER_INPUT_MEMBERS,
  RELEASE_INTEGRATION_OWNER_KEYS,
  RELEASE_INTEGRATION_REFUSAL_CONTROLS,
  RELEASE_INTEGRATION_REQUEST_MEMBERS,
  type ReleaseIntegrationControl,
  type ReleaseIntegrationControlReport,
  type ReleaseIntegrationFunction,
  type ReleaseIntegrationResult,
  runNeutralConformanceReleaseIntegration,
  runNeutralReleaseIntegrationControls,
  type TransportedReleaseDecision,
} from "./conformance/release-conformance-integration";
export {
  ACCEPTED_CONFORMANCE_ARTIFACTS,
  buildOperationEvidence,
  buildReleaseClaim,
  type EvidenceClass,
  OPERATION_KINDS,
  type OperationEvidence,
  type OperationKind,
  RELEASE_CLAIM_SCHEMA,
  type ReleaseClaim,
  type ReleaseClaimInput,
  serializeReleaseClaim,
  verifyReleaseClaim,
} from "./conformance/release-distribution-contract";
export {
  buildInventory,
  discoverSurfaces,
  type DiscoveryOutput,
  PLUGIN_ROOT,
  serializeInventory,
  UNSTAMPED_GENERATED_AT,
} from "./inventory/build-inventory";
export {
  type CommandRegistryV1,
  type CommandV1,
  renderCommandV1,
  validateCommandRegistryV1,
} from "./inventory/command-registry";
export {
  buildDescription,
  type Evals as DescriptionOptimizerEvals,
  findEvalsFile,
  parseDescriptionOptimizerArgs,
} from "./inventory/description-optimizer";
export {
  ADAPTER_TREE,
  checkDomainBijection,
  DOMAIN_IDS,
  type DomainBijection,
  type DomainCoverageRow,
  domainTree,
  MODULE_TO_DOMAIN,
} from "./inventory/domain-fold";
export {
  type GuildInventoryV1,
  type InventoryCategory,
  validateInventoryV1,
} from "./inventory/inventory-schema";
export {
  buildModuleResourcePlan,
  MODULE_RESOURCES_SCHEMA_VERSION,
  type ModuleResourceEntry,
  type ModuleResourcePlan,
} from "./inventory/module-resources";
export {
  loadSkillRegistry,
  parseCliArgs as parseSkillSourceCliArgs,
  renderSkillFromRegistry,
  renderSkillToStaging,
  type SkillSrcRegistryV1,
  type SkillSrcV1,
  validateSkillSrcRegistryV1,
  WAVE2_SKILL_IDS,
} from "./inventory/skill-source-transform";
export {
  type SurfaceManifest,
  validateSurfaceManifest,
} from "./inventory/surface-manifest";
export {
  assertLockedScriptRuntimeDependencies,
  assertNativeClaudePackageIdentityCurrent,
  computePhysicalNativeClaudePayloadDigest,
  computeReleaseIdentityId,
  computeReleasePackageDigest,
  computeTrackedNativeClaudePayloadDigest,
  NATIVE_CLAUDE_PACKAGE_IDENTITY_FILE,
  NATIVE_CLAUDE_PACKAGE_IDENTITY_SCHEMA,
  readVerifiedNativeClaudePackageIdentity,
  readVerifiedReleasePackageIdentity,
  RELEASE_PACKAGE_IDENTITY_FILE,
  RELEASE_PACKAGE_NAMES,
  writeNativeClaudePackageIdentity,
  writeReleasePackageIdentitySet,
} from "./package/release-package-identity";
// A21-7 — the MH-07 module-boundary owner evaluator.
export {
  evaluateNeutralModuleBoundaries,
  MH07_DESTINATION_CLASSES,
  MH07_DOMAIN_GRAPH_SCOPE,
  MH07_DOMAIN_TREE_ROLES,
  MH07_EDGE_FORMS,
  MH07_EVALUATOR_VERSION,
  MH07_EVIDENCE_PROFILE_ID,
  MH07_GRAPH_SCOPE,
  MH07_LIFECYCLE_DECISION_SYMBOLS,
  MH07_MODULE_FOLD_INDEX,
  MH07_MODULE_ROLES,
  MH07_NATIVE_EVENT_BINDING_SYMBOLS,
  MH07_OWNER_KEY,
  MH07_PACKET_SCHEMA,
  MH07_PRODUCTION_SCANNER,
  MH07_ROLES,
  MH07_SCANNER_VERSION,
  MH07_SCENARIO_IDS,
  MH07_SCENARIOS,
  mh07ScanDependencyGraph,
  mh07UnclassifiedSources,
  type Mh07ConformanceRequest,
  type Mh07ConformanceResult,
  type Mh07DependencyGraph,
  type Mh07GraphEdge,
  type Mh07OwnerPacket,
  type Mh07ScannerPort,
} from "./conformance/module-boundary-conformance-evaluator";
// Installer host expectations read by the installer verifier and host-membership checks.
export {
  DOCUMENTED_HOSTS,
  INSTALLER_HOST_EXPECTATIONS,
  SLICE3_HOSTS,
  type InstallerHost,
  type InstallerHostExpectation,
} from "./package/installer-expectations";
