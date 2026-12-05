/**
 * state — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/state/ may reach a sibling module directly.
 *
 * Folded here (KTD36): state, migrations, workspace.
 */


// ── from src/modules/state ──────────────────────────────────────────
export * from "./atomic-write";
export * from "./dependency-graph-reader";
export * from "./dependency-graph-schema";
export * from "./frontmatter";
export * from "./guild-discovery";
export * from "./guild-root";
export * from "./snapshot-digest";
export { laneRunPathOwner } from "./lane-run-paths";
export * from "./storage-artifact-registry";
export * from "./storage-fs";
export * from "./storage-janitor";
export {
  independentIndexReadPath,
  indexesAreOffTree,
  knowledgeIndexReadPath,
  knowledgeIndexesDir,
  knowledgeIndexesReadDir,
  legacyIndexesDir,
} from "./storage-indexes";
export * from "./storage-layout";
export { LAYOUT_3_ACTIVATION, layout3Active, layout3InactiveReason, type LayoutActivation } from "./layout-activation";
export * from "./storage-policy";
export * from "./storage-roots";
export * from "./upgrade-glossary";
export * from "./upgrade-journal";
export * from "./upgrade-runner";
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
} from "./upgrade-steps";
export { LEGACY_LEFTOVERS_STEP } from "./upgrade-steps-v3";
export { readWikiTypeMap, STANDARD_WIKI_DIRS } from "./layout-v3";

// ── from src/modules/migrations ──────────────────────────────────────────
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

export {
  type FmSplit,
  STRUCTURAL_BASENAMES,
  fmValue,
  isProvenance,
  splitFrontmatter as wikiImportanceSplitFrontmatter,
} from "./wiki-importance";

// ── from src/modules/workspace ──────────────────────────────────────────
export * from "./detect";
export * from "./federated-query";
export * from "./promote-upstream";
export * from "./write-manifest";

// ── consumed outside the domain (T16: every importer goes through this index) ──
export {
  assertNotUnderPluginInstall,
} from "./plugin-install-guard";

export * from "./stack-scope";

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
} from "./stable-lock";
export { currentHost, holderLiveness, type Liveness } from "./process-liveness";
export { RUN_CLOSE_RECORD_FILE, RunClosedError, WRITES_ALLOWED_AFTER_CLOSE, guardRunWrite, withCloseWrites } from "./run-write-guard";
export { listRunDirs, locateRunDir, runArchiveDir, type LocatedRun, type RunLocation } from "./run-locator";
