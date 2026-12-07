/**
 * state — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/state/ may reach a sibling module directly.
 *
 * Folded here (KTD36): state, migrations, workspace.
 */


// ── from src/modules/state ──────────────────────────────────────────
export {
  atomicWrite,
  atomicWriteDurable,
} from "./storage/atomic-write";
export {
  type FrontmatterSplit,
  hasTopLevelKey,
  parseFrontmatter,
  type ParseOpts,
  parseYaml,
  readFrontmatterField,
  readFrontmatterString,
  readScalarField,
  replaceTopLevelLine,
  splitFrontmatter,
} from "./storage/frontmatter";
export {
  classifyMemoryPath,
  discoverGuild,
  type GuildDiscovery,
  type GuildLevel,
  isCanonicalGuildMemoryPath,
  type ReadThroughSource,
  readWorkspaceManifest,
  type WorkspaceManifest,
  workspaceReadThroughSources,
  type WorkspaceSubGuild,
} from "./storage/guild-discovery";
export {
  resolveGuildRoot,
} from "./storage/guild-root";
export {
  presentOnDisk,
  RESOLVED_SETTINGS_DIGEST_FILE,
  resolvedSettingsDigest,
  resolvedSettingsDigestRecord,
  type SnapshotDigestVerdict,
  verifyResolvedSettingsDigest,
} from "./storage/snapshot-digest";
export { laneRunPathOwner } from "./storage/lane-run-paths";
export {
  artifactPolicy,
  assertRegistered,
  resourceClassForGuildPath,
  STORAGE_ARTIFACT_REGISTRY,
  STORAGE_ARTIFACT_REGISTRY_SCHEMA,
  validateRegistry,
} from "./storage/storage-artifact-registry";
export {
  isContainedRealDir,
  lstatSafe,
  readdirSafe,
  removeContainedEmptyDir,
  removeContainedTree,
  resolveContainedRealDir,
} from "./storage/storage-fs";
export {
  type DurableFinding,
  formatGcReport,
  type GcOptions,
  type GcReport,
  runStorageGc,
  scanDurableDebris,
  SCRATCH_TTL_HOURS,
  type SweepEntry,
} from "./gc/storage-janitor";
export {
  independentIndexReadPath,
  indexesAreOffTree,
  knowledgeIndexReadPath,
  knowledgeIndexesDir,
  knowledgeIndexesReadDir,
  legacyIndexesDir,
} from "./storage/storage-indexes";
export {
  type CloseRunResult,
  createGuildStorage,
  type CreateStorageOptions,
  type GuildStorage,
  hostCapabilityCacheDir,
  hostCapabilityCacheFile,
  inheritanceRoot,
  modelCatalogCacheHome,
  POLICY_CONFIG_FILES,
  type RootProfile,
  type ScopedDurablePaths,
} from "./storage/storage-layout";
export { LAYOUT_3_ACTIVATION, layout3Active, layout3InactiveReason, type LayoutActivation } from "./migrations/layout-activation";
export {
  type ArtifactPolicy,
  assertClassPlacement,
  assertSafeSegments,
  type CleanupOwner,
  DURABLE_CLASSES,
  DURABLE_SUBTREES,
  type GuildScope,
  isKtd16FrozenPath,
  isUnderDurable,
  KTD16_FROZEN_PREFIXES,
  NON_DURABLE_CLASSES,
  RESOURCE_CLASSES,
  type ResourceClass,
  type RetentionPolicy,
  type StorageClass,
  StoragePlacementError,
} from "./storage/storage-policy";
export {
  durableGuildDir,
  GUILD_DIR_NAME,
  GUILD_NAMESPACE,
  guildRootId,
  type GuildStorageRoots,
  resolveStorageRoots,
  type StorageRootsOptions,
} from "./storage/storage-roots";
export {
  type BuildTaskAssignmentInput,
  type TaskCellPathIds,
  type TaskCellPaths,
  TASK_ASSIGNMENT_V2_FIELDS,
  assertWithinRunTree,
  buildTaskAssignmentV2,
  taskCellPaths,
  validateTaskAssignmentV2,
} from "./storage/task-cell-layout";
export {
  GLOSSARY_FEEDSTOCK,
} from "./migrations/upgrade-glossary";
export {
  acquireLock,
  inverseSteps,
  loadJournal,
  LOCK_STALE_MS,
  type LockHandle,
  newJournal,
  recordStep,
  saveJournal,
  settledSteps,
  type StepStatus,
  UPGRADE_JOURNAL_SCHEMA,
  type UpgradeJournal,
  type UpgradeJournalEntry,
  upgradeJournalPath,
  upgradeLockPath,
  type UpgradeState,
} from "./migrations/upgrade-journal";
export {
  defaultDirtyProbe,
  type DirtyProbe,
  formatUpgradeReport,
  runUpgrade,
  type UpgradeOptions,
  type UpgradeResult,
  validateUpgrade,
} from "./migrations/upgrade-runner";
export {
  classifyPath,
  commentsIn,
  NO_CLASSIFIER,
  splitInlineValue,
  stripHostIdentityFromYaml,
  UPGRADE_STEP_IDS,
  UPGRADE_STEPS,
  upgradeStep,
  type PathClass,
  type PolicyClassifier,
  type StepClass,
  type UpgradeStep,
  type UpgradeStepContext,
  type UpgradeStepResult,
  type V1ContentConverter,
  type YamlStripResult,
} from "./migrations/upgrade-steps";
export { LEGACY_LEFTOVERS_STEP } from "./migrations/upgrade-steps-v3";
export { readWikiTypeMap, STANDARD_WIKI_DIRS } from "./migrations/layout-v3";

// ── from src/modules/migrations ──────────────────────────────────────────
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;


// ── from src/modules/workspace ──────────────────────────────────────────
export {
  detect,
  type DetectionResult,
  type RepoKind,
  type SubGuild,
  type SubGuildKind,
  type WorkspaceMode,
  type WorkspaceModeReader,
} from "./workspace/detect";
export {
  federatedQuery,
} from "./workspace/federated-query";
export {
  type CollectOptions,
  collectUpstreamCandidates,
  readUpstreamSubGuilds,
  type UpstreamCandidate,
  type UpstreamCandidatesManifest,
  validateRunId,
} from "./workspace/promote-upstream";
export {
  writeManifest,
} from "./workspace/write-manifest";

// ── consumed outside the domain (T16: every importer goes through this index) ──



// ── the stable lock, process liveness and the run-write guard (authority channel) ──
export {
  LOCK_HOLDER_SCHEMA,
  StableLockTimeoutError,
  acquireExclusion,
  breakFilePath,
  clearReportedLock,
  clearStaleExclusionSentinel,
  exclusionSentinelPath,
  initStableLockfile,
  inspectExclusion,
  parseLockHolder,
  releaseExclusion,
  stableLockPath,
  withExclusion,
  withStableLock,
  withStableLockAsync,
  type ExclusionHandle,
  type WithStableLockOpts,
} from "./storage/stable-lock";
export { currentHost, holderLiveness, type Liveness } from "./io/process-liveness";
export { envVar, processEnv } from "./io/env";
export { RUN_CLOSE_RECORD_FILE, RunClosedError, WRITES_ALLOWED_AFTER_CLOSE, guardRunWrite, withCloseWrites } from "./storage/run-write-guard";
export { listRunDirs, locateRunDir, runArchiveDir, type LocatedRun, type RunLocation } from "./storage/run-locator";

// Kernel carry-over: the two checks that name the .guild tree live in storage (R5).
export {
  assertNotRuntimeTree,
  canonSegment,
  isForbiddenRuntimeSubtree,
  RUNTIME_SUBTREE_SEGMENTS,
} from "./storage/runtime-tree-guard";
export {
  assertRunKindAllows,
  claimRunKind,
  parseRunKind,
  readRunKind,
  RUN_KIND_FILE,
  RunKindConflictError,
} from "./storage/run-kind";
export {
  runDirOverride,
} from "./io/run-dir-override";
export {
  resolveDefinitionArtifact,
} from "./storage/definition-artifact-resolver";
export {
  isUnderGuildManagedRoot,
} from "./storage/guild-managed";
export {
  assembleReplayManifest,
  type ReplayManifest,
} from "./storage/replay-rundir";
export {
  ensureRunsGitignored,
} from "./storage/runs-gitignore";
export {
  resolveWorkspaceProjectRoot,
} from "./workspace/workspace-project-root";
export {
  CURRENT_LAYOUT_VERSION,
  detectLayout,
  ensureStorageLayout,
  type LayoutState,
  type LayoutStatus,
  markerPath,
} from "./storage/ensure-storage-layout";
export {
  advisoryMessage,
} from "./storage/init-config-copy";
export {
  eagerEntriesFor,
  lazyEntriesFor,
  requiredEntriesFor,
  type ScaffoldEntry,
  scaffoldFor,
} from "./storage/init-scaffold-manifest";
export {
  discoverWorkspace,
  parseWorkspaceManifest,
} from "./workspace/workspace-manifest";
export { assertProjectCreatedArtifactPath, resolveGuildArtifactPath } from "./storage/guild-artifact-paths";
export {
  detectSelfBuild,
} from "./workspace/self-build";

// ── contained write-once records (follow-up transfer, work closure) ──
export {
  DurableOnceError,
  canonicalJson,
  hashOf,
  listOnce,
  publishOnce,
  readOnce,
} from "./storage/durable-once";
