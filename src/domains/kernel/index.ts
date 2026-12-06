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
// U-RSI (T11): the AC37 no-self-edit guard. Here, not in `templates`, because every
// evolve writer asks the same question and a second copy is a second place to forget
// a newly-forbidden tree.
export {
  assertNotRuntimeTree,
  canonSegment,
  isForbiddenRuntimeSubtree,
  RUNTIME_SUBTREE_SEGMENTS,
} from "./containment/runtime-tree-guard";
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
  assertRunKindAllows,
  claimRunKind,
  parseRunKind,
  readRunKind,
  RESERVED_IDENTITY_FIELDS,
  reservedIdentityFieldsIn,
  RUN_KIND_FILE,
  RunKindConflictError,
} from "./ids/reserved-identity-fields";
// The Node 22.13-or-Bun floor, checked at session start and by the installer.
export { RUNTIME_FLOOR_REQUIREMENT, runtimeFloorViolation, type RuntimeVersions } from "./bootstrap/runtime-floor";
