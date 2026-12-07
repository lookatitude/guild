import { execFileSync } from "node:child_process";

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseCompatibilityUsageV1 } from "../../config/index";
import { checkContained, isRefused, writeContainedFile } from "../../kernel/index";

import { appendReceipt, compareCheckpointToJournal, defaultJournalIo, makeReceiptInput, readCheckpointState, scanReceiptJournal, type ReceiptAppendInput, type ReceiptRecordV1 } from "../../telemetry/index";
import { reconcileReceiptJournal } from "../../telemetry/index";
import { validateProjectCapabilityProfileV1 } from "../../../../scripts/lib/core/contracts/project-capability-profile";
import { baselineBinding, type BoundBaseline } from "../../../../scripts/lib/capability/profile-emit";
import { GUILD_DIR_NAME } from "../../state";

import { CAPABILITY_RUN_START_SNAPSHOT_SCHEMA, capabilityRunStartIdentityHash } from "../../lifecycle/index";
import { completePendingSubstantiveOperation, readRunBindingRecord, stagePendingSubstantiveOperation, withRunBindingExclusion } from "../../lifecycle/index";

import { taskCellPaths } from "../../state";

import { durableGuildDir } from "../../state";
import { MIGRATION_BOUNDARY_SCHEMA, MIGRATION_BOUNDARY_CHANNEL, MIGRATION_OBSERVATION_SCHEMA, MIGRATION_RUN_BASELINE_SCHEMA, MIGRATION_SUBSTANTIVE_OPERATION_SCHEMA, SHA256, COMMIT, BETA, REPOSITORY, sha256, canonical, plainRecord, exactKeys, canonicalInstant, boundaryHash, validateMigrationRunBaseline, assertProfileMatchesCurrentCapabilityTrees, terminalSealOutputHash, migrationRunManifestFacts, migrationRunStartSnapshot, migrationRunCloseFacts, migrationRunCloseIdentityHash, canonicalRelativePath, readEvidenceFile, acceptedTaskCellFactFromBytes, readRegularFileNoFollow, snapshotRuntimeFiles, compatibilityProducerPaths, runtimePackageBinding, validateRuntimeBinding, validateRuntimePackage, persistedBoundaryRelativePath, loadMigrationBoundary, verifyMigrationBoundaryProvenance, validateMigrationObservation, verifyMigrationObservation, projectMigrationEvidenceBytes, validateMigrationBoundary } from "./migration-evidence-support";
import type { MigrationBoundaryV1, MigrationRuntimeHost, MigrationRuntimePackageV1, MigrationRuntimeBindingV1, MigrationEvidenceRefV1, MigrationRunBaselineV1, MigrationSubstantiveOperationV1, MigrationObservation, AcceptedTaskCellFacts } from "./migration-evidence-support";
export { MIGRATION_BOUNDARY_SCHEMA, MIGRATION_BOUNDARY_CHANNEL, MIGRATION_OBSERVATION_SCHEMA_V1, MIGRATION_OBSERVATION_SCHEMA, MIGRATION_RUN_BASELINE_SCHEMA, MIGRATION_SUBSTANTIVE_OPERATION_SCHEMA, MIGRATION_BOUNDARY_EVIDENCE_RELPATH, validateMigrationRunBaseline, hashCompatibilityRuntimeProducer, verifyInstalledMigrationRuntimePackage, loadAttestedMigrationBoundary, loadMigrationBoundary, validateMigrationObservation, verifyMigrationObservation, isSubstantiveMigrationObservation, verifySubstantiveMigrationObservation, createMigrationObservation, validateMigrationBoundary } from "./migration-evidence-support";
export type { MigrationBoundaryV1, MigrationRuntimeHost, MigrationRuntimePackageV1, MigrationRuntimeBindingV1, MigrationRuntimeFileV1, MigrationEvidenceRefV1, MigrationRunBaselineV1, MigrationObservationRunV1, MigrationObservationRunV2, MigrationSubstantiveOperationV1, MigrationObservationV1, MigrationObservationV2, MigrationObservation, AttestedMigrationBoundaryV1 } from "./migration-evidence-support";
const GITHUB_EVENT_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

interface BoundaryOptions {
  readonly pluginRoot: string;
  readonly claudePackageRoot: string;
  readonly codexPackageRoot: string;
  readonly eventPath: string;
  readonly repository: string;
  readonly runId: string;
  readonly runAttempt: number;
}

function git(root: string, args: readonly string[], encoding: BufferEncoding = "utf8"): string {
  return execFileSync("git", ["-C", root, ...args], { encoding }).trim();
}

function gitBytes(root: string, args: readonly string[]): Buffer {
  return execFileSync("git", ["-C", root, ...args], { maxBuffer: 256 * 1024 * 1024 });
}

function canonicalGitHubEventInstant(value: unknown): string | null {
  if (typeof value !== "string" || !GITHUB_EVENT_INSTANT.test(value) || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

export function profileBaselineFromMigrationRunBaseline(value: MigrationRunBaselineV1): BoundBaseline {
  return Object.freeze({
    agents: value.agents,
    skills: value.skills,
    registries: value.registries,
    bound_root: value.bound_root,
    bound_run_id: value.bound_run_id,
  });
}

function receiptPaths(projectRoot: string, runId: string): { journal: string; checkpoint: string } {
  const root = path.join(durableGuildDir(fs.realpathSync(projectRoot)), "runs", runId, "receipts");
  return { journal: path.join(root, "journal.jsonl"), checkpoint: path.join(root, "checkpoint.json") };
}

function requireLifecycleStartReceipt(
  paths: { journal: string; checkpoint: string },
  runId: string,
  startedAt: string,
  snapshotHash: string,
): ReceiptRecordV1 {
  const scan = scanReceiptJournal(paths.journal);
  if (scan.integrity !== "intact" || scan.blocks_clean_close
    || compareCheckpointToJournal(readCheckpointState(paths.checkpoint), scan, runId).length > 0) {
    throw new Error("migration baseline requires an intact checkpoint-bound lifecycle start receipt");
  }
  const operationId = `capability-start-snapshot:${runId}`;
  const receipts = scan.records.filter((record) => record.operation_id === operationId);
  const identityHash = capabilityRunStartIdentityHash(runId, startedAt, snapshotHash);
  const outputHash = `sha256:${snapshotHash}`;
  if (receipts.length !== 1) throw new Error("migration baseline requires one lifecycle-produced run-start snapshot receipt");
  const receipt = receipts[0];
  if (receipt.sequence !== 1 || receipt.scenario_id !== "PCL-09" || receipt.event_name !== "receipt.append"
    || receipt.outcome_type !== "guild.capability_outcome.v1" || receipt.disposition !== "succeeded"
    || receipt.observation_state !== "checked_clean" || receipt.input_hash !== identityHash
    || receipt.output_hash !== outputHash || receipt.terminal !== false
    || receipt.recorded_at !== startedAt || receipt.observed_at !== startedAt
    || receipt.versions.host_id !== "guild-lifecycle"
    || receipt.versions.runtime_version !== CAPABILITY_RUN_START_SNAPSHOT_SCHEMA
    || receipt.versions.source_version !== identityHash
    || receipt.versions.contract_version !== "guild.observability.v1") {
    throw new Error("migration lifecycle run-start snapshot receipt is invalid or detached");
  }
  return receipt;
}

/**
 * Append one operation receipt exactly once and repair the checkpoint when the
 * journal append won the crash race. The matching predicate is deliberately
 * supplied by each producer: an operation id alone is not enough to bless a
 * record with detached hashes or timestamps.
 */
function ensureDurableReceipt(
  paths: { journal: string; checkpoint: string },
  runId: string,
  operationId: string,
  input: ReceiptAppendInput,
  matches: (record: ReceiptRecordV1) => boolean,
): ReceiptRecordV1 {
  const inspect = (): { scan: ReturnType<typeof scanReceiptJournal>; matches: ReceiptRecordV1[] } => {
    const scan = scanReceiptJournal(paths.journal);
    return { scan, matches: scan.records.filter((record) => record.operation_id === operationId) };
  };
  const finish = (): ReceiptRecordV1 => {
    let state = inspect();
    if (state.matches.length !== 1 || !matches(state.matches[0])) {
      throw new Error(`${operationId} has no unique matching append-only receipt`);
    }
    if (state.scan.integrity !== "intact" || state.scan.blocks_clean_close) {
      throw new Error(`${operationId} receipt journal is not intact`);
    }
    if (compareCheckpointToJournal(readCheckpointState(paths.checkpoint), state.scan, runId).length > 0) {
      const repaired = reconcileReceiptJournal({
        journalPath: paths.journal,
        checkpointPath: paths.checkpoint,
        run_id: runId,
        producerCheckpoint: { last_sequence: state.scan.last_sequence, record_count: state.scan.records.length },
        reconciled_at: new Date().toISOString(),
        repair_checkpoint: true,
      });
      if (!repaired.checkpoint_repair.verified || repaired.blocks_clean_close) {
        throw new Error(`${operationId} receipt checkpoint recovery failed`);
      }
      state = inspect();
      if (compareCheckpointToJournal(readCheckpointState(paths.checkpoint), state.scan, runId).length > 0) {
        throw new Error(`${operationId} receipt checkpoint remains detached after recovery`);
      }
    }
    return state.matches[0];
  };

  const before = inspect();
  if (before.matches.length > 0) return finish();
  // `uniqueOperation` is enforced inside appendReceipt's retained journal
  // authority. The optimistic inspection above is only a retry fast-path; two
  // processes that both observe absence still cannot append two operation rows.
  const appended = appendReceipt(paths, input, defaultJournalIo, {}, { uniqueOperation: true });
  if (!appended.durable || appended.sequence === null) {
    // appendReceipt may have durably landed the journal line before a checkpoint
    // failure. Re-inspect and reconcile instead of deleting its bound evidence.
    const after = inspect();
    if (after.matches.length === 0) {
      throw new Error(`${operationId} receipt was not durable: ${appended.failure?.message ?? "unknown receipt failure"}`);
    }
  }
  return finish();
}

export function captureMigrationRunBaseline(options: { projectRoot: string; runId: string }): MigrationRunBaselineV1 {
  if (!/^run-\d{8}-\d{6}-[a-z0-9][a-z0-9-]*$/.test(options.runId)) throw new Error(`migration baseline run id is not canonical: ${options.runId}`);
  let runManifest: { readonly started_at: string; readonly capability_start_snapshot_sha256: string | null } | null = null;
  let runManifestBytes: Buffer | null = null;
  try {
    runManifestBytes = readEvidenceFile(options.projectRoot, `${GUILD_DIR_NAME}/runs/${options.runId}/run.yaml`);
    runManifest = migrationRunManifestFacts(runManifestBytes, options.runId, "open")
      ?? migrationRunManifestFacts(runManifestBytes, options.runId, "closed");
  }
  catch { runManifest = null; }
  if (!runManifest || !runManifestBytes) throw new Error("migration baseline requires the matching guild.run.v1 manifest with a valid started_at");
  const runStartedAt = runManifest.started_at;
  if (!runManifest.capability_start_snapshot_sha256) throw new Error("migration baseline requires a run-start transaction snapshot binding");
  const startSnapshotBytes = readEvidenceFile(options.projectRoot, `${GUILD_DIR_NAME}/runs/${options.runId}/capability/run-start-snapshot.json`);
  if (sha256(startSnapshotBytes) !== runManifest.capability_start_snapshot_sha256) throw new Error("migration run-start transaction snapshot hash does not match the start manifest");
  const startSnapshot = migrationRunStartSnapshot(startSnapshotBytes, options.runId, runStartedAt);
  if (!startSnapshot) throw new Error("migration run-start transaction snapshot is invalid or detached");
  const boundRoot = baselineBinding(options.projectRoot);
  if (!boundRoot || startSnapshot.bound_root !== boundRoot) throw new Error("migration baseline could not bind the run-start snapshot to this project root");
  const relativePath = `${GUILD_DIR_NAME}/runs/${options.runId}/capability/run-start-baseline.json`;
  const pendingRelativePath = `${GUILD_DIR_NAME}/runs/${options.runId}/capability/run-start-baseline.pending.json`;
  const destination = path.join(fs.realpathSync(options.projectRoot), relativePath);
  const pendingDestination = path.join(fs.realpathSync(options.projectRoot), pendingRelativePath);
  const paths = receiptPaths(options.projectRoot, options.runId);
  requireLifecycleStartReceipt(paths, options.runId, runStartedAt, runManifest.capability_start_snapshot_sha256);
  const operationId = `capability-baseline:${options.runId}`;
  const manifestHash = capabilityRunStartIdentityHash(options.runId, runStartedAt, runManifest.capability_start_snapshot_sha256);
  const priorReceipts = scanReceiptJournal(paths.journal).records.filter((record) => record.operation_id === operationId);
  if (priorReceipts.length > 1) throw new Error("migration baseline has duplicate append-only capture receipts");
  let value: MigrationRunBaselineV1 | null = null;
  let baselineBytes: Buffer | null = null;
  let source: "final" | "pending" | "receipt" | "new" = "new";
  for (const candidate of [{ rel: relativePath, kind: "final" as const }, { rel: pendingRelativePath, kind: "pending" as const }]) {
    try {
      const bytes = readEvidenceFile(options.projectRoot, candidate.rel);
      const parsed = validateMigrationRunBaseline(JSON.parse(bytes.toString("utf8")));
      if (!parsed || parsed.run_id !== options.runId || parsed.run_started_at !== runStartedAt || parsed.bound_root !== boundRoot) {
        throw new Error(`migration baseline ${candidate.kind} state is invalid or detached`);
      }
      value = parsed;
      baselineBytes = bytes;
      source = candidate.kind;
      break;
    } catch (error) {
      if (error instanceof Error && /invalid or detached/.test(error.message)) throw error;
    }
  }
  // A pending/final baseline is recoverable only when the journal already owns
  // the matching receipt. A caller-created JSON file is not a transaction intent
  // and must never be upgraded into tool evidence on retry.
  if (value && priorReceipts.length !== 1) {
    throw new Error(`migration baseline ${source} file has no prior append-only capture receipt`);
  }
  if (!value || !baselineBytes) {
    value = startSnapshot;
    baselineBytes = Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
    source = priorReceipts.length === 1 ? "receipt" : "new";
  }
  const baselineHash = `sha256:${sha256(baselineBytes)}`;
  if (priorReceipts.length === 1 && priorReceipts[0].output_hash !== baselineHash) {
    throw new Error("migration baseline receipt landed but the capability trees changed before baseline publication");
  }
  const receiptInput = makeReceiptInput({
      run_id: options.runId,
      operation_id: operationId,
      correlation_id: operationId,
      event_id: `${operationId}:${baselineHash.slice("sha256:".length, "sha256:".length + 12)}`,
      causation_id: null,
      scenario_id: "PCL-09",
      event_name: "receipt.append",
      outcome_type: "guild.capability_outcome.v1",
      disposition: "succeeded",
      observation_state: "checked_clean",
      input_hash: manifestHash,
      output_hash: baselineHash,
      terminal: false,
      recorded_at: value.captured_at,
      observed_at: value.captured_at,
      versions: {
        host_id: "guild-cli",
        host_version: "unknown",
        runtime_version: MIGRATION_RUN_BASELINE_SCHEMA,
        source_version: manifestHash,
        contract_version: "guild.observability.v1",
      },
      affected_event_range: null,
  });
  // The receipt is durable BEFORE any baseline file is created. Consequently a
  // crash can leave (receipt only), (receipt + pending), or the complete final
  // state; every one is recoverable, and a forged pending file alone is refused.
  ensureDurableReceipt(paths, options.runId, operationId, receiptInput, (record) =>
    record.input_hash === manifestHash && record.output_hash === baselineHash
      && record.recorded_at === value!.captured_at && record.observed_at === value!.captured_at
      && record.terminal === false && record.scenario_id === "PCL-09"
      && record.versions.runtime_version === MIGRATION_RUN_BASELINE_SCHEMA
      && record.versions.source_version === manifestHash);
  if (source === "new" || source === "receipt") {
    const staged = writeContainedFile(options.projectRoot, pendingDestination, baselineBytes, { policy: "physical" });
    if (!staged.written) throw new Error(`migration baseline staging refused [${staged.code}]: ${pendingRelativePath}`);
  }
  if (source !== "final") {
    try {
      const existing = readEvidenceFile(options.projectRoot, relativePath);
      if (!existing.equals(baselineBytes)) throw new Error(`migration baseline snapshot collision: ${relativePath}`);
    } catch (error) {
      if (error instanceof Error && error.message.includes("snapshot collision")) throw error;
      const published = writeContainedFile(options.projectRoot, destination, baselineBytes, { policy: "physical" });
      if (!published.written) throw new Error(`migration baseline publish refused [${published.code}]: ${relativePath}`);
    }
  }
  try { fs.unlinkSync(pendingDestination); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  return value;
}

/** Explicit terminal signal for PCL-09 evidence; the Stop hook never emits it. */
export function sealMigrationObservationRun(options: { projectRoot: string; runId: string }): ReceiptRecordV1 {
  return withRunBindingExclusion(options.projectRoot, options.runId, () =>
    sealMigrationObservationRunUnderExclusion(options));
}

function sealMigrationObservationRunUnderExclusion(
  options: { projectRoot: string; runId: string },
): ReceiptRecordV1 {
  const binding = readRunBindingRecord({ root: options.projectRoot, run_id: options.runId });
  if (binding.status !== "ok" || binding.record.state !== "closed") {
    throw new Error("migration run seal requires a valid closed run binding");
  }
  const manifestBytes = readEvidenceFile(options.projectRoot, `${GUILD_DIR_NAME}/runs/${options.runId}/run.yaml`);
  const manifest = migrationRunManifestFacts(manifestBytes, options.runId, "closed");
  if (!manifest) throw new Error("migration run seal requires a closed guild.run.v1 manifest");
  const provenanceBytes = readEvidenceFile(options.projectRoot, `${GUILD_DIR_NAME}/runs/${options.runId}/provenance.json`);
  const sessionContextBytes = readEvidenceFile(options.projectRoot, `${GUILD_DIR_NAME}/runs/${options.runId}/session-context.json`);
  let sessionContext: Record<string, unknown> | null = null;
  try { sessionContext = plainRecord(JSON.parse(sessionContextBytes.toString("utf8"))); } catch { sessionContext = null; }
  if (!sessionContext || sessionContext.schema_version !== "guild.session_context.v1" || sessionContext.run_id !== options.runId || sessionContext.started_at !== manifest.started_at) {
    throw new Error("migration run seal requires the run-time session context");
  }
  let terminalTraceLogBytes: Buffer;
  try { terminalTraceLogBytes = readEvidenceFile(options.projectRoot, `${GUILD_DIR_NAME}/runs/${options.runId}/logs/v1.4-events.jsonl`); }
  catch { throw new Error("migration run seal requires the referenced run_closed trace event"); }
  const closeFacts = migrationRunCloseFacts(provenanceBytes, terminalTraceLogBytes, options.runId);
  if (!closeFacts || closeFacts.started_at !== manifest.started_at) {
    throw new Error("migration run seal requires matching guild.provenance.v1 lifecycle close evidence");
  }
  let provenance: Record<string, unknown> | null = null;
  try { provenance = plainRecord(JSON.parse(provenanceBytes.toString("utf8"))); } catch { provenance = null; }
  const touched = plainRecord(provenance?.touched);
  const touchedTasks = Array.isArray(touched?.tasks) && touched.tasks.every((task) => typeof task === "string" && task.length > 0)
    ? touched.tasks as string[]
    : [];
  const profileBytes = readEvidenceFile(options.projectRoot, `${GUILD_DIR_NAME}/runs/${options.runId}/capability/profile.json`);
  let profile: ReturnType<typeof validateProjectCapabilityProfileV1> = null;
  try { profile = validateProjectCapabilityProfileV1(JSON.parse(profileBytes.toString("utf8"))); } catch { profile = null; }
  if (!profile || profile.run_id !== options.runId || profile.mutation_window !== "run" || profile.mutation_performed !== false) {
    throw new Error("migration run seal requires the final whole-run capability profile");
  }
  if (Date.parse(profile.generated_at) > Date.parse(closeFacts.closed_at)) {
    throw new Error("migration run seal requires the final profile before lifecycle close");
  }
  const compatibility = assertQualifyingCompatibilityBeforeClose(options.projectRoot, options.runId, profile.resolver_mode, closeFacts.closed_at);
  const terminalTrees = assertProfileMatchesCurrentCapabilityTrees(options.projectRoot, profile, "migration run seal");
  const sealedAt = new Date().toISOString();
  if (Date.parse(sealedAt) < Date.parse(closeFacts.closed_at)) throw new Error("migration run seal cannot predate lifecycle close");
  requirePreexistingSubstantiveOperationReceipts({
    projectRoot: options.projectRoot,
    runId: options.runId,
    touchedTasks,
    closedAt: closeFacts.closed_at,
    compatibility,
  });
  const operationId = `capability-terminal:${options.runId}`;
  const projectedProvenanceHash = sha256(projectMigrationEvidenceBytes(
    options.projectRoot,
    options.runId,
    `${GUILD_DIR_NAME}/runs/${options.runId}/provenance.json`,
    `${GUILD_DIR_NAME}/artifacts/capability/migration-evidence/seal/${options.runId}/provenance.json`,
    provenanceBytes,
  ));
  const projectedSessionContextHash = sha256(projectMigrationEvidenceBytes(
    options.projectRoot,
    options.runId,
    `${GUILD_DIR_NAME}/runs/${options.runId}/session-context.json`,
    `${GUILD_DIR_NAME}/artifacts/capability/migration-evidence/seal/${options.runId}/session-context.json`,
    sessionContextBytes,
  ));
  const closeHash = migrationRunCloseIdentityHash(
    options.runId,
    closeFacts,
    sha256(provenanceBytes),
    sha256(sessionContextBytes),
    projectedProvenanceHash,
    projectedSessionContextHash,
  );
  const profileHash = `sha256:${sha256(profileBytes)}`;
  const sealHash = terminalSealOutputHash(profileHash, terminalTrees);
  const input = makeReceiptInput({
    run_id: options.runId,
    operation_id: operationId,
    correlation_id: operationId,
    event_id: `${operationId}:${sealHash.slice("sha256:".length, "sha256:".length + 12)}`,
    causation_id: null,
    scenario_id: "PCL-09",
    event_name: "receipt.append",
    outcome_type: "guild.capability_outcome.v1",
    disposition: "succeeded",
    observation_state: "checked_clean",
    input_hash: closeHash,
    output_hash: sealHash,
    terminal: true,
    recorded_at: sealedAt,
    observed_at: sealedAt,
    versions: { host_id: "guild-cli", host_version: "unknown", runtime_version: MIGRATION_OBSERVATION_SCHEMA, source_version: closeHash, contract_version: "guild.observability.v1" },
    affected_event_range: null,
  });
  const paths = receiptPaths(options.projectRoot, options.runId);
  const sealed = ensureDurableReceipt(paths, options.runId, operationId, input, (record) =>
    record.scenario_id === "PCL-09" && record.event_name === "receipt.append"
      && record.disposition === "succeeded" && record.observation_state === "checked_clean"
      && record.input_hash === closeHash && record.output_hash === sealHash
      && record.terminal === true && record.versions.host_id === "guild-cli"
      && record.versions.runtime_version === MIGRATION_OBSERVATION_SCHEMA
      && record.versions.source_version === closeHash);
  const finalScan = scanReceiptJournal(paths.journal);
  if (finalScan.integrity !== "intact" || finalScan.blocks_clean_close || sealed.sequence !== finalScan.last_sequence
    || compareCheckpointToJournal(readCheckpointState(paths.checkpoint), finalScan, options.runId).length > 0) {
    throw new Error("migration run seal is stale because it is no longer the terminal receipt");
  }
  return sealed;
}

function evidenceRef(projectRoot: string, relativePath: string): MigrationEvidenceRefV1 {
  const bytes = readEvidenceFile(projectRoot, relativePath);
  return Object.freeze({ path: relativePath.split(path.sep).join("/"), sha256: sha256(bytes) });
}

interface QualifyingCompatibilityReceipt {
  readonly receipt: ReceiptRecordV1;
  readonly payload: NonNullable<ReturnType<typeof parseCompatibilityUsageV1>>;
}

function readQualifyingCompatibilityReceipts(projectRoot: string, runId: string): readonly QualifyingCompatibilityReceipt[] {
  const paths = receiptPaths(projectRoot, runId);
  const scan = scanReceiptJournal(paths.journal);
  if (scan.integrity === "absent") return Object.freeze([]);
  if (scan.integrity !== "intact" || scan.blocks_clean_close) {
    throw new Error("migration run seal requires an intact checkpoint-bound receipt journal");
  }
  const compatibilityRecords = scan.records.filter((receipt) => receipt.scenario_id === "PCL-09"
    && receipt.operation_id.startsWith("compatibility-read:") && receipt.output_hash !== null);
  if (compatibilityRecords.length === 0) return Object.freeze([]);
  if (compareCheckpointToJournal(readCheckpointState(paths.checkpoint), scan, runId).length > 0) {
    throw new Error("migration run seal requires an intact checkpoint-bound receipt journal");
  }
  const payloadDir = path.join(durableGuildDir(fs.realpathSync(projectRoot)), "runs", runId, "receipts", "payloads");
  const checked = checkContained(projectRoot, payloadDir, { policy: "physical" });
  if (isRefused(checked)) throw new Error(`migration run seal payload directory refused [${checked.code}]`);
  const payloads = new Map<string, ReturnType<typeof parseCompatibilityUsageV1>>();
  for (const name of fs.readdirSync(checked.realPath).filter((entry) => entry.endsWith(".compatibility-usage.json"))) {
    const bytes = readEvidenceFile(projectRoot, `${GUILD_DIR_NAME}/runs/${runId}/receipts/payloads/${name}`);
    let payload: ReturnType<typeof parseCompatibilityUsageV1> = null;
    try { payload = parseCompatibilityUsageV1(JSON.parse(bytes.toString("utf8"))); } catch { payload = null; }
    payloads.set(sha256(bytes), payload);
  }
  const qualifying = compatibilityRecords.flatMap((receipt): QualifyingCompatibilityReceipt[] => {
    if (receipt.output_hash === null) return [];
    const payload = payloads.get(receipt.output_hash);
    return payload?.synthetic === false
      ? [{ receipt, payload }]
      : [];
  });
  return Object.freeze(qualifying);
}

function assertQualifyingCompatibilityBeforeClose(projectRoot: string, runId: string, mode: string, closedAt: string): readonly QualifyingCompatibilityReceipt[] {
  const qualifying = readQualifyingCompatibilityReceipts(projectRoot, runId)
    .filter(({ payload }) => payload.resolver_mode === mode);
  if (qualifying.length === 0) throw new Error(`migration run seal found no non-synthetic PCL-09 ${mode} receipt before lifecycle close`);
  if (qualifying.some(({ receipt }) => Date.parse(receipt.recorded_at) > Date.parse(closedAt))) {
    throw new Error("migration run seal refuses compatibility evidence produced after lifecycle close");
  }
  return Object.freeze(qualifying);
}

interface AcceptedTaskCellOperationFacts extends AcceptedTaskCellFacts {
  readonly projected_assignment_sha256: string;
  readonly projected_handoff_sha256: string;
  readonly projected_handoff_receipt_sha256: string;
  readonly projected_validation_sha256: string;
  readonly projected_attempt_sha256: string;
  readonly projected_acceptance_sha256: string;
}

function acceptedTaskCellFacts(projectRoot: string, runId: string, touchedTasks: readonly string[], closedAt: string): readonly AcceptedTaskCellOperationFacts[] {
  const root = fs.realpathSync(projectRoot);
  const facts: AcceptedTaskCellOperationFacts[] = [];
  for (const taskId of [...new Set(touchedTasks)].sort()) {
    let taskRoot: string;
    try { taskRoot = taskCellPaths({ run_id: runId, logical_task_id: taskId, attempt: 1, instance_id: "probe" }).cell_dir; }
    catch { continue; }
    const attemptsPath = path.join(root, taskRoot, "attempts");
    const checkedAttempts = checkContained(root, attemptsPath, { policy: "physical" });
    if (isRefused(checkedAttempts)) continue;
    let attemptNames: string[];
    try { attemptNames = fs.readdirSync(checkedAttempts.realPath).sort(); } catch { continue; }
    for (const attemptName of attemptNames) {
      const attemptNumber = Number(attemptName);
      if (!Number.isInteger(attemptNumber) || attemptNumber < 1) continue;
      const instancesPath = path.join(checkedAttempts.realPath, attemptName, "instances");
      const checkedInstances = checkContained(root, instancesPath, { policy: "physical" });
      if (isRefused(checkedInstances)) continue;
      let instanceIds: string[];
      try { instanceIds = fs.readdirSync(checkedInstances.realPath).sort(); } catch { continue; }
      for (const instanceId of instanceIds) {
        let paths: ReturnType<typeof taskCellPaths>;
        try { paths = taskCellPaths({ run_id: runId, logical_task_id: taskId, attempt: attemptNumber, instance_id: instanceId }); }
        catch { continue; }
        let assignmentBytes: Buffer; let handoffBytes: Buffer; let validationBytes: Buffer; let attemptBytes: Buffer; let acceptanceBytes: Buffer;
        try {
          assignmentBytes = readEvidenceFile(projectRoot, paths.assignment_path);
          handoffBytes = readEvidenceFile(projectRoot, paths.handoff_path);
          validationBytes = readEvidenceFile(projectRoot, paths.validation_path);
          attemptBytes = readEvidenceFile(projectRoot, paths.attempt_path);
          acceptanceBytes = readEvidenceFile(projectRoot, paths.acceptance_path);
        } catch { continue; }
        let handoff: Record<string, unknown> | null = null;
        try {
          handoff = plainRecord(JSON.parse(handoffBytes.toString("utf8")));
        } catch { handoff = null; }
        const handoffReceiptPath = canonicalRelativePath(handoff?.receipt_path) ? handoff.receipt_path : null;
        let handoffReceiptBytes: Buffer | null = null;
        if (handoffReceiptPath !== null && handoffReceiptPath !== paths.handoff_path) {
          try { handoffReceiptBytes = readEvidenceFile(projectRoot, handoffReceiptPath); }
          catch { handoffReceiptBytes = null; }
        }
        if (!handoffReceiptBytes) continue;
        const fact = acceptedTaskCellFactFromBytes({
          runId, taskId, attemptNumber, instanceId, closedAt,
          bytes: { assignment: assignmentBytes, handoff: handoffBytes, handoff_receipt: handoffReceiptBytes, validation: validationBytes, attempt: attemptBytes, acceptance: acceptanceBytes },
        });
        if (fact) {
          const projected = (sourceRel: string, destinationName: string, bytes: Buffer): string => sha256(projectMigrationEvidenceBytes(
            projectRoot,
            runId,
            sourceRel,
            `${GUILD_DIR_NAME}/artifacts/capability/migration-evidence/seal/${runId}/${destinationName}`,
            bytes,
          ));
          facts.push(Object.freeze({
            ...fact,
            projected_assignment_sha256: projected(paths.assignment_path, "assignment.json", assignmentBytes),
            projected_handoff_sha256: projected(paths.handoff_path, "handoff.json", handoffBytes),
            projected_handoff_receipt_sha256: projected(handoffReceiptPath!, "handoff-receipt.md", handoffReceiptBytes),
            projected_validation_sha256: projected(paths.validation_path, "handoff-validation.json", validationBytes),
            projected_attempt_sha256: projected(paths.attempt_path, "attempt.json", attemptBytes),
            projected_acceptance_sha256: projected(paths.acceptance_path, "handoff-acceptance.json", acceptanceBytes),
          }));
        }
      }
    }
  }
  return Object.freeze(facts);
}

interface SubstantiveOperationCandidate {
  readonly payload: MigrationSubstantiveOperationV1;
  readonly bytes: Buffer;
  readonly relativePath: string;
  readonly identity: string;
  readonly linked: QualifyingCompatibilityReceipt;
}

function substantiveOperationCandidates(options: {
  readonly projectRoot: string;
  readonly runId: string;
  readonly touchedTasks: readonly string[];
  readonly closedAt: string;
  readonly compatibility: readonly QualifyingCompatibilityReceipt[];
}): readonly SubstantiveOperationCandidate[] {
  const accepted = acceptedTaskCellFacts(options.projectRoot, options.runId, options.touchedTasks, options.closedAt);
  const payloadDirectory = `${GUILD_DIR_NAME}/runs/${options.runId}/receipts/payloads`;
  const candidates: SubstantiveOperationCandidate[] = [];
  for (const task of accepted) {
    const expectedCompatibilityOperation = `compatibility-read:task-cell-identity-${task.task_id}-${task.specialist_id}`;
    const linked = options.compatibility.find(({ payload, receipt }) => payload.specialist_id === task.specialist_id
      && receipt.versions.host_id === task.host_id
      && receipt.operation_id === expectedCompatibilityOperation
      && Date.parse(receipt.recorded_at) < Date.parse(task.assignment_written_at));
    if (!linked || linked.receipt.output_hash === null) continue;
    const identity = sha256(canonical({ ...task, compatibility_operation_id: linked.receipt.operation_id, compatibility_payload_sha256: linked.receipt.output_hash }));
    const operationId = `substantive-operation:${options.runId}:${identity.slice(0, 16)}`;
    const payload: MigrationSubstantiveOperationV1 = Object.freeze({
      schema_version: MIGRATION_SUBSTANTIVE_OPERATION_SCHEMA,
      run_id: options.runId,
      operation_id: operationId,
      ...task,
      compatibility_operation_id: linked.receipt.operation_id,
      compatibility_payload_sha256: linked.receipt.output_hash,
    });
    const bytes = Buffer.from(`${JSON.stringify(payload, null, 2)}\n`, "utf8");
    const relativePath = `${payloadDirectory}/${identity}.substantive-operation.json`;
    candidates.push(Object.freeze({ payload, bytes, relativePath, identity, linked }));
  }
  return Object.freeze(candidates);
}

/**
 * Record the resolver's actual task-collection operation while the run is open.
 * Accepted TaskCell termination invokes the held-exclusion variant immediately
 * after sealing the terminal attempt; the later migration run seal only verifies
 * that pre-existing receipt and payload. A compatibility-only closed run cannot
 * manufacture substantive evidence while being sealed.
 */
export function recordMigrationSubstantiveTaskOperation(options: {
  readonly projectRoot: string;
  readonly runId: string;
  readonly taskId: string;
}): readonly MigrationSubstantiveOperationV1[] {
  return withRunBindingExclusion(options.projectRoot, options.runId, () => {
    const binding = readRunBindingRecord({ root: options.projectRoot, run_id: options.runId });
    if (binding.status !== "ok" || binding.record.state !== "open") {
      throw new Error("substantive migration operation must be recorded while the run binding is open");
    }
    stagePendingSubstantiveOperation({ root: options.projectRoot, run_id: options.runId, task_id: options.taskId });
    const emitted = recordMigrationSubstantiveTaskOperationUnderExclusion(options);
    completePendingSubstantiveOperation({ root: options.projectRoot, run_id: options.runId, task_id: options.taskId });
    return emitted;
  });
}

/** Recover or complete the terminal-evidence transaction under the run lock. */
export function reconcileMigrationSubstantiveTaskOperation(options: {
  readonly projectRoot: string;
  readonly runId: string;
  readonly taskId: string;
}): readonly MigrationSubstantiveOperationV1[] {
  return recordMigrationSubstantiveTaskOperation(options);
}

/**
 * Transactional variant for a caller that already holds the run-binding
 * exclusion. Keeping this separate avoids a nested stable-lock acquisition
 * when terminal-attempt sealing and evidence append must linearize together.
 */
export function recordMigrationSubstantiveTaskOperationUnderExclusion(options: {
  readonly projectRoot: string;
  readonly runId: string;
  readonly taskId: string;
}): readonly MigrationSubstantiveOperationV1[] {
  const binding = readRunBindingRecord({ root: options.projectRoot, run_id: options.runId });
  if (binding.status !== "ok" || binding.record.state !== "open") {
    throw new Error("substantive migration operation must be recorded while the run binding is open");
  }
  const recordedAt = canonicalInstant(new Date().toISOString());
  if (!recordedAt) throw new Error("substantive migration operation requires a canonical recording instant");
  const compatibility = readQualifyingCompatibilityReceipts(options.projectRoot, options.runId);
  const candidates = substantiveOperationCandidates({
    projectRoot: options.projectRoot,
    runId: options.runId,
    touchedTasks: [options.taskId],
    closedAt: recordedAt,
    compatibility,
  });
  const expectedCompatibility = compatibility.some(({ payload, receipt }) => typeof payload.specialist_id === "string"
    && receipt.operation_id === `compatibility-read:task-cell-identity-${options.taskId}-${payload.specialist_id}`);
  if (candidates.length === 0 && expectedCompatibility) {
    throw new Error(`expected substantive operation for ${options.taskId}, but its accepted task-cell evidence is incomplete or not linked in the required order`);
  }
  const emitted: MigrationSubstantiveOperationV1[] = [];
  const paths = receiptPaths(options.projectRoot, options.runId);
  for (const { payload, bytes, relativePath, identity, linked } of candidates) {
    const operationId = payload.operation_id;
    const destination = path.join(fs.realpathSync(options.projectRoot), relativePath);
    try {
      const existing = readEvidenceFile(options.projectRoot, relativePath);
      if (!existing.equals(bytes)) throw new Error(`substantive operation payload collision: ${relativePath}`);
    } catch (error) {
      if (error instanceof Error && error.message.includes("payload collision")) throw error;
      const written = writeContainedFile(options.projectRoot, destination, bytes, { policy: "physical" });
      if (!written.written) throw new Error(`substantive operation payload write refused [${written.code}]: ${relativePath}`);
    }
    const outputHash = sha256(bytes);
    const inputHash = `sha256:${identity}`;
    const input = makeReceiptInput({
      run_id: options.runId,
      operation_id: operationId,
      correlation_id: operationId,
      event_id: `${operationId}:${identity.slice(0, 12)}`,
      causation_id: linked.receipt.event_id,
      scenario_id: "PCL-09",
      event_name: "task.collect",
      outcome_type: "guild.capability_outcome.v1",
      disposition: "succeeded",
      observation_state: "checked_clean",
      input_hash: inputHash,
      output_hash: outputHash,
      terminal: false,
      recorded_at: recordedAt,
      observed_at: payload.completed_at,
      versions: linked.receipt.versions,
      affected_event_range: null,
    });
    ensureDurableReceipt(paths, options.runId, operationId, input, (record) => record.scenario_id === "PCL-09"
      && record.event_name === "task.collect" && record.disposition === "succeeded" && record.observation_state === "checked_clean"
      && record.input_hash === inputHash && record.output_hash === outputHash && record.terminal === false
      && canonicalInstant(record.recorded_at) === record.recorded_at && record.observed_at === payload.completed_at
      && Date.parse(record.recorded_at) >= Date.parse(payload.completed_at)
      && Date.parse(record.recorded_at) <= Date.parse(recordedAt)
      && canonical(record.versions) === canonical(linked.receipt.versions));
    emitted.push(payload);
  }
  return Object.freeze(emitted);
}

function requirePreexistingSubstantiveOperationReceipts(options: {
  readonly projectRoot: string;
  readonly runId: string;
  readonly touchedTasks: readonly string[];
  readonly closedAt: string;
  readonly compatibility: readonly QualifyingCompatibilityReceipt[];
}): readonly MigrationSubstantiveOperationV1[] {
  const candidates = substantiveOperationCandidates(options);
  const scan = scanReceiptJournal(receiptPaths(options.projectRoot, options.runId).journal);
  const accepted: MigrationSubstantiveOperationV1[] = [];
  for (const { payload, bytes, relativePath, identity, linked } of candidates) {
    let retained: Buffer;
    try { retained = readEvidenceFile(options.projectRoot, relativePath); }
    catch { continue; }
    if (!retained.equals(bytes)) continue;
    const receipts = scan.records.filter((record) => record.operation_id === payload.operation_id);
    if (receipts.length !== 1) continue;
    const receipt = receipts[0];
    if (receipt.scenario_id !== "PCL-09" || receipt.event_name !== "task.collect"
      || receipt.disposition !== "succeeded" || receipt.observation_state !== "checked_clean"
      || receipt.input_hash !== `sha256:${identity}` || receipt.output_hash !== sha256(bytes)
      || receipt.terminal !== false || receipt.observed_at !== payload.completed_at
      || receipt.causation_id !== linked.receipt.event_id || receipt.correlation_id !== payload.operation_id
      || canonical(receipt.versions) !== canonical(linked.receipt.versions)
      || receipt.sequence <= linked.receipt.sequence
      || Date.parse(receipt.recorded_at) < Date.parse(payload.completed_at)
      || Date.parse(receipt.recorded_at) > Date.parse(options.closedAt)) continue;
    accepted.push(payload);
  }
  if (accepted.length === 0) {
    throw new Error("migration run seal requires a pre-existing resolver-emitted substantive operation recorded before lifecycle close");
  }
  return Object.freeze(accepted);
}

/** Deterministic content identity for one generated host package tree. */
export function hashRuntimePackage(packageRoot: string): string {
  return sha256(canonical(snapshotRuntimeFiles(packageRoot)));
}

export function snapshotMigrationRuntimePackage(packageRoot: string, host: MigrationRuntimeHost, supportedInstallRoot?: string): MigrationRuntimePackageV1 {
  const binding = runtimePackageBinding(packageRoot, host);
  const files = snapshotRuntimeFiles(packageRoot);
  const installFiles = supportedInstallRoot === undefined ? files : files.filter((entry) => {
    try { return sha256(readRegularFileNoFollow(path.join(fs.realpathSync(supportedInstallRoot), entry.path), `${host} live install file ${entry.path}`)) === entry.sha256; }
    catch { return false; }
  });
  const requiredInstallPaths = new Set([binding.manifest_path, ...compatibilityProducerPaths(fs.realpathSync(packageRoot))]);
  if ([...requiredInstallPaths].some((required) => !installFiles.some((entry) => entry.path === required))) throw new Error(`supported ${host} install root omits a required compatibility producer file`);
  const value = validateRuntimePackage({ ...binding, install_surface_sha256: sha256(canonical(installFiles)), files, install_files: installFiles }, host);
  if (!value) throw new Error(`generated ${host} runtime package snapshot is invalid`);
  return value;
}

/** Re-establish remote provenance for a boundary recovered from durable window state. */
export function verifyPersistedMigrationBoundary(projectRoot: string, expected: MigrationBoundaryV1): void {
  const artifactPath = path.join(fs.realpathSync(projectRoot), persistedBoundaryRelativePath(expected));
  const actual = loadMigrationBoundary(artifactPath);
  if (canonical(actual) !== canonical(expected)) throw new Error(`persisted migration boundary does not match window state: ${expected.boundary_hash}`);
}

export function loadMigrationObservation(projectRoot: string, observationPath: string): MigrationObservation {
  let parsed: unknown;
  try {
    const stats = fs.lstatSync(observationPath);
    if (stats.isSymbolicLink() || !stats.isFile()) throw new Error("not a regular file");
    parsed = JSON.parse(fs.readFileSync(observationPath, "utf8"));
  } catch (error) {
    throw new Error(`migration observation is unreadable: ${error instanceof Error ? error.message : String(error)}`);
  }
  return verifyMigrationObservation(projectRoot, parsed);
}

export function migrationObservationFilename(observation: MigrationObservation): string {
  return `guild-capability-observation-${observation.project_id}-${observation.boundary_release}-${observation.boundary_source_commit.slice(0, 12)}.json`;
}

export function writeMigrationObservation(outputDirectory: string, observation: MigrationObservation): string {
  const validated = validateMigrationObservation(observation);
  if (validated === null) throw new Error("refusing to write an invalid migration observation");
  const directory = path.resolve(outputDirectory);
  fs.mkdirSync(directory, { recursive: true });
  const target = path.join(directory, migrationObservationFilename(validated));
  const serialized = `${JSON.stringify(validated, null, 2)}\n`;
  try {
    const existing = readRegularFileNoFollow(target, "migration observation output");
    if (existing.equals(Buffer.from(serialized, "utf8"))) return target;
    throw new Error(`migration observation output collision refuses replacement: ${target}`);
  } catch (error) {
    if (error instanceof Error && error.message.includes("collision refuses replacement")) throw error;
    if (!(error instanceof Error) || !/ENOENT|no such file/i.test(error.message)) throw error;
  }
  const descriptor = fs.openSync(target, "wx", 0o600);
  try {
    fs.writeFileSync(descriptor, serialized);
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  return target;
}

export function createMigrationBoundary(options: BoundaryOptions): MigrationBoundaryV1 {
  const root = fs.realpathSync(options.pluginRoot);
  const eventBytes = fs.readFileSync(options.eventPath);
  let event: unknown;
  try {
    event = JSON.parse(eventBytes.toString("utf8"));
  } catch {
    throw new Error("migration boundary event is not valid JSON");
  }
  const push = plainRecord(event);
  if (!push || push.ref !== "refs/heads/next" || typeof push.after !== "string" || !COMMIT.test(push.after)) {
    throw new Error("migration boundary requires a GitHub push event for refs/heads/next with an exact after commit");
  }
  const repository = plainRecord(push.repository);
  if (!repository || repository.full_name !== options.repository || !REPOSITORY.test(options.repository)) {
    throw new Error("migration boundary repository does not match the GitHub event");
  }
  const headCommit = plainRecord(push.head_commit);
  const headTimestamp = canonicalGitHubEventInstant(headCommit?.timestamp);
  if (!headCommit || headCommit.id !== push.after || headTimestamp === null) {
    throw new Error("migration boundary event has no exact head-commit binding");
  }
  // `head_commit.timestamp` is author-controlled git metadata and can be
  // backdated. GitHub's repository.pushed_at is server-observed Unix time in
  // the hash-bound push payload, so it is the elapsed-window clock authority.
  if (!Number.isSafeInteger(repository.pushed_at) || (repository.pushed_at as number) <= 0) {
    throw new Error("migration boundary event has no GitHub-observed repository.pushed_at instant");
  }
  const mergedAt = new Date((repository.pushed_at as number) * 1000).toISOString();
  if (Date.parse(headTimestamp) > Date.parse(mergedAt)) {
    throw new Error("migration boundary head commit timestamp is later than the GitHub-observed push instant");
  }
  const checkedOut = git(root, ["rev-parse", "--verify", "HEAD^{commit}"]);
  const next = git(root, ["rev-parse", "--verify", "refs/remotes/origin/next^{commit}"]);
  if (checkedOut !== push.after || next !== push.after) {
    throw new Error("migration boundary checkout, event after commit, and origin/next must be identical");
  }
  const manifestPath = ".claude-plugin/plugin.json" as const;
  const manifestBytes = gitBytes(root, ["show", `${push.after}:${manifestPath}`]);
  let manifest: unknown;
  try {
    manifest = JSON.parse(manifestBytes.toString("utf8"));
  } catch {
    throw new Error("migration boundary manifest is not valid JSON");
  }
  const manifestRecord = plainRecord(manifest);
  if (!manifestRecord || typeof manifestRecord.version !== "string" || !BETA.test(manifestRecord.version)) {
    throw new Error("migration boundary on next requires a canonical MAJOR.MINOR.PATCH-beta.N manifest version");
  }
  if (!Number.isSafeInteger(options.runAttempt) || options.runAttempt < 1 || !/^[1-9]\d*$/.test(options.runId)) {
    throw new Error("migration boundary requires canonical GitHub workflow identity");
  }
  const claudePackage = snapshotMigrationRuntimePackage(options.claudePackageRoot, "claude-code-cli", options.pluginRoot);
  const codexPackage = snapshotMigrationRuntimePackage(options.codexPackageRoot, "codex-cli");
  if (claudePackage.manifest_sha256 !== sha256(manifestBytes)) throw new Error("generated Claude package manifest does not match the exact boundary commit");
  for (const [packageRoot, runtimePackage] of [[options.claudePackageRoot, claudePackage], [options.codexPackageRoot, codexPackage]] as const) {
    let generatedManifest: unknown;
    try { generatedManifest = JSON.parse(readRegularFileNoFollow(path.join(fs.realpathSync(packageRoot), runtimePackage.manifest_path), `${runtimePackage.host_id} generated manifest`).toString("utf8")); }
    catch { throw new Error(`${runtimePackage.host_id} generated package manifest is not valid JSON`); }
    if (plainRecord(generatedManifest)?.version !== manifestRecord.version) throw new Error("generated host packages do not carry the same beta version");
  }
  const candidate = {
    schema_version: MIGRATION_BOUNDARY_SCHEMA,
    channel: MIGRATION_BOUNDARY_CHANNEL,
    release: manifestRecord.version,
    source_commit: push.after,
    source_tree_hash: `sha256:${sha256(gitBytes(root, ["archive", "--format=tar", push.after]))}`,
    merged_at: mergedAt,
    packages: {
      "claude-code-cli": claudePackage,
      "codex-cli": codexPackage,
    },
    workflow: {
      repository: options.repository,
      run_id: options.runId,
      run_attempt: options.runAttempt,
      event: "push" as const,
      ref: "refs/heads/next" as const,
    },
    event_sha256: sha256(eventBytes),
  };
  const validated = validateMigrationBoundary({ ...candidate, boundary_hash: boundaryHash(candidate) });
  if (validated === null) throw new Error("migration boundary failed its own validator");
  return validated;
}

export function migrationBoundaryFilename(boundary: MigrationBoundaryV1): string {
  return `guild-capability-migration-${boundary.release}-${boundary.source_commit.slice(0, 12)}.json`;
}

export function writeMigrationBoundary(outputDirectory: string, boundary: MigrationBoundaryV1): string {
  const validated = validateMigrationBoundary(boundary);
  if (validated === null) throw new Error("refusing to write an invalid migration boundary");
  const directory = path.resolve(outputDirectory);
  fs.mkdirSync(directory, { recursive: true });
  const target = path.join(directory, migrationBoundaryFilename(validated));
  const descriptor = fs.openSync(target, "wx", 0o600);
  try {
    fs.writeFileSync(descriptor, `${JSON.stringify(validated, null, 2)}\n`);
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  return target;
}

// ─────────────────────────────────────────────────────────────────────────────
// G02 — content-addressed compaction wire (A02-ratified dossier
// .guild/artifacts/contracts/v3-migration-compaction-wire.json, digest
// 54f61a6d3ab5b3664ce7118b4717a09ae67c2a897db2b59542d9b37d88cb4a1a).
// Additive only: every v1 boundary / v4 window / v1-v2 observation / v1
// transition-restart byte, hash and signature stays untouched. Compaction adds
// NO restart or reset authority and never alters counters by normalization.
// ─────────────────────────────────────────────────────────────────────────────

export const CAPABILITY_PACKAGE_MANIFEST_SCHEMA = "guild.capability_package_manifest.v1" as const;
export const MIGRATION_BOUNDARY_SCHEMA_V2 = "guild.capability_migration_boundary.v2" as const;
export const PACKAGE_MANIFEST_STORE_RELPATH = `${GUILD_DIR_NAME}/artifacts/capability/package-manifests/sha256` as const;
export const BOUNDARY_STORE_RELPATH = `${GUILD_DIR_NAME}/artifacts/capability/boundaries/sha256` as const;
export const MAX_PACKAGE_MANIFEST_BLOB_BYTES = 8_388_608;
export const MAX_BOUNDARY_WIRE_BYTES = 1_048_576;
export const MAX_FILES_PER_PACKAGE = 4096;

export interface CapabilityPackageManifestV1 extends MigrationRuntimePackageV1 {
  readonly schema_version: typeof CAPABILITY_PACKAGE_MANIFEST_SCHEMA;
}

export interface MigrationPackageRefV1 extends MigrationRuntimeBindingV1 {
  /** Digest of the content-addressed manifest blob (identity = sha256 of its canonical bytes). */
  readonly package_manifest_sha256: string;
}

export interface MigrationBoundaryV2 {
  readonly schema_version: typeof MIGRATION_BOUNDARY_SCHEMA_V2;
  readonly channel: typeof MIGRATION_BOUNDARY_CHANNEL;
  readonly release: string;
  readonly source_commit: string;
  readonly source_tree_hash: string;
  readonly merged_at: string;
  readonly package_refs: {
    readonly "claude-code-cli": MigrationPackageRefV1;
    readonly "codex-cli": MigrationPackageRefV1;
  };
  readonly workflow: MigrationBoundaryV1["workflow"];
  readonly event_sha256: string;
  readonly boundary_hash: string;
}

export interface MigrationBoundaryRefV1 {
  readonly boundary_hash: string;
  readonly path: string;
  /** sha256 of the RAW stored boundary bytes (never of a reserialization). */
  readonly sha256: string;
  readonly wire_version: typeof MIGRATION_BOUNDARY_SCHEMA | typeof MIGRATION_BOUNDARY_SCHEMA_V2;
}

export type MigrationBoundaryAnyWire =
  | { readonly wire_version: typeof MIGRATION_BOUNDARY_SCHEMA; readonly boundary: MigrationBoundaryV1 }
  | { readonly wire_version: typeof MIGRATION_BOUNDARY_SCHEMA_V2; readonly boundary: MigrationBoundaryV2 };

export function validateCapabilityPackageManifest(value: unknown): CapabilityPackageManifestV1 | null {
  const record = plainRecord(value);
  if (!record || record.schema_version !== CAPABILITY_PACKAGE_MANIFEST_SCHEMA) return null;
  if (!exactKeys(record, ["schema_version", "host_id", "manifest_path", "manifest_sha256", "producer_sha256", "tree_sha256", "install_surface_sha256", "files", "install_files"])) return null;
  const { schema_version: _schema, ...packageFields } = record;
  const runtimePackage = validateRuntimePackage(packageFields);
  if (!runtimePackage) return null;
  // The blob's identity is sha256 over its STORED canonical bytes, so the
  // stored array order must already be the canonical sorted order — a permuted
  // list would alias the same tree digest under a different blob identity.
  const rawFiles = record.files as readonly unknown[];
  const rawInstall = record.install_files as readonly unknown[];
  for (let index = 0; index < runtimePackage.files.length; index += 1) {
    if ((plainRecord(rawFiles[index]) ?? {}).path !== runtimePackage.files[index].path) return null;
  }
  for (let index = 0; index < runtimePackage.install_files.length; index += 1) {
    if ((plainRecord(rawInstall[index]) ?? {}).path !== runtimePackage.install_files[index].path) return null;
  }
  return Object.freeze({ schema_version: CAPABILITY_PACKAGE_MANIFEST_SCHEMA, ...runtimePackage });
}

/** Content-addressed identity: no self-hash field, the whole object is the preimage. */
export function capabilityPackageManifestDigest(manifest: CapabilityPackageManifestV1): string {
  return sha256(canonical(manifest));
}

function digestBlobTarget(projectRoot: string, storeRelPath: string, digest: string, label: string): { root: string; target: string } {
  if (!SHA256.test(digest)) throw new Error(`${label} digest is not lowercase-hex sha256`);
  const root = fs.realpathSync(projectRoot);
  return { root, target: path.join(root, storeRelPath, `${digest}.json`) };
}

function readDigestAddressedBlob(projectRoot: string, storeRelPath: string, digest: string, maxBytes: number, label: string): Buffer {
  const { root, target } = digestBlobTarget(projectRoot, storeRelPath, digest, label);
  try { fs.lstatSync(target); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new Error(`${label} blob missing: ${digest}`);
    throw error;
  }
  const checked = checkContained(root, target, { policy: "physical", requireRegularFileLeaf: true });
  if (isRefused(checked)) throw new Error(`${label} blob refused [${checked.code}]: ${digest}`);
  const descriptor = fs.openSync(checked.realPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  let bytes: Buffer;
  try {
    const stats = fs.fstatSync(descriptor);
    if (!stats.isFile()) throw new Error(`${label} blob is not a regular file: ${digest}`);
    if (stats.size > maxBytes) throw new Error(`${label} blob exceeds the ${maxBytes}-byte bound: ${digest}`);
    // Bounded read from the already-open descriptor: a file grown between the
    // fstat above and this read still cannot exceed the limit.
    const buffer = Buffer.alloc(maxBytes + 1);
    let total = 0;
    while (total <= maxBytes) {
      const read = fs.readSync(descriptor, buffer, total, maxBytes + 1 - total, total);
      if (read === 0) break;
      total += read;
    }
    if (total > maxBytes) throw new Error(`${label} blob exceeds the ${maxBytes}-byte bound: ${digest}`);
    bytes = buffer.subarray(0, total);
  } finally { fs.closeSync(descriptor); }
  // Raw stored bytes verify against the digest BEFORE any parse or materialization.
  if (sha256(bytes) !== digest) throw new Error(`${label} blob is tampered (raw-byte digest mismatch before parse): ${digest}`);
  return bytes;
}

function writeDigestAddressedBlob(projectRoot: string, storeRelPath: string, bytes: Buffer, label: string): { path: string; sha256: string } {
  const digest = sha256(bytes);
  const { root, target } = digestBlobTarget(projectRoot, storeRelPath, digest, label);
  const relativePath = `${storeRelPath}/${digest}.json`;
  let exists = true;
  try { fs.lstatSync(target); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    exists = false;
  }
  if (exists) {
    // Immutable store: an existing blob at this digest must be byte-identical
    // (the read re-verifies the raw digest and throws on tampering).
    readDigestAddressedBlob(projectRoot, storeRelPath, digest, Math.max(bytes.length, 1), label);
    return { path: relativePath, sha256: digest };
  }
  const written = writeContainedFile(projectRoot, target, bytes, { policy: "physical" });
  if (!written.written) throw new Error(`${label} blob write refused [${written.code}]: ${digest}`);
  return { path: relativePath, sha256: digest };
}

export function writeCapabilityPackageManifest(projectRoot: string, value: unknown): { path: string; package_manifest_sha256: string } {
  const manifest = validateCapabilityPackageManifest(value);
  if (!manifest) throw new Error("refusing to write an invalid capability package manifest");
  const bytes = Buffer.from(canonical(manifest), "utf8");
  if (bytes.length > MAX_PACKAGE_MANIFEST_BLOB_BYTES) throw new Error("capability package manifest exceeds the blob byte bound");
  const written = writeDigestAddressedBlob(projectRoot, PACKAGE_MANIFEST_STORE_RELPATH, bytes, "capability package manifest");
  return { path: written.path, package_manifest_sha256: written.sha256 };
}

export function readCapabilityPackageManifest(projectRoot: string, digest: string): CapabilityPackageManifestV1 {
  const bytes = readDigestAddressedBlob(projectRoot, PACKAGE_MANIFEST_STORE_RELPATH, digest, MAX_PACKAGE_MANIFEST_BLOB_BYTES, "capability package manifest");
  const raw = bytes.toString("utf8");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch (error) { throw new Error(`capability package manifest blob is not valid JSON: ${error instanceof Error ? error.message : String(error)}`); }
  const manifest = validateCapabilityPackageManifest(parsed);
  if (!manifest) throw new Error(`capability package manifest blob is invalid: ${digest}`);
  // digest == sha256(raw) was verified before parse, so raw == canonical(manifest)
  // implies digest == sha256(canonical(manifest)) — the content-addressed identity.
  if (raw !== canonical(manifest)) throw new Error(`capability package manifest identity mismatch (stored bytes are not the canonical rendering): ${digest}`);
  return manifest;
}

export function buildCapabilityPackageManifest(runtimePackage: MigrationRuntimePackageV1): CapabilityPackageManifestV1 {
  const manifest = validateCapabilityPackageManifest({ schema_version: CAPABILITY_PACKAGE_MANIFEST_SCHEMA, ...runtimePackage });
  if (!manifest) throw new Error("runtime package does not form a valid capability package manifest");
  return manifest;
}

function validateMigrationPackageRef(value: unknown, expectedHost: MigrationRuntimeHost): MigrationPackageRefV1 | null {
  const record = plainRecord(value);
  if (!record || !exactKeys(record, ["host_id", "manifest_path", "manifest_sha256", "producer_sha256", "tree_sha256", "install_surface_sha256", "package_manifest_sha256"])) return null;
  if (typeof record.package_manifest_sha256 !== "string" || !SHA256.test(record.package_manifest_sha256)) return null;
  const { package_manifest_sha256: packageManifestSha, ...binding } = record;
  const validatedBinding = validateRuntimeBinding(binding, expectedHost);
  if (!validatedBinding) return null;
  return Object.freeze({ ...validatedBinding, package_manifest_sha256: packageManifestSha as string });
}

function boundaryHashV2(value: Omit<MigrationBoundaryV2, "boundary_hash">): string {
  return sha256(canonical(value));
}

export function validateMigrationBoundaryV2(value: unknown): MigrationBoundaryV2 | null {
  const record = plainRecord(value);
  if (!record || !exactKeys(record, [
    "schema_version", "channel", "release", "source_commit", "source_tree_hash",
    "merged_at", "package_refs", "workflow", "event_sha256", "boundary_hash",
  ])) return null;
  if (record.schema_version !== MIGRATION_BOUNDARY_SCHEMA_V2 || record.channel !== MIGRATION_BOUNDARY_CHANNEL) return null;
  if (typeof record.release !== "string" || !BETA.test(record.release)) return null;
  if (typeof record.source_commit !== "string" || !COMMIT.test(record.source_commit)) return null;
  if (typeof record.source_tree_hash !== "string" || !/^sha256:[0-9a-f]{64}$/.test(record.source_tree_hash)) return null;
  const mergedAt = canonicalInstant(record.merged_at);
  if (mergedAt === null || mergedAt !== record.merged_at) return null;
  if (typeof record.event_sha256 !== "string" || !SHA256.test(record.event_sha256)) return null;
  if (typeof record.boundary_hash !== "string" || !SHA256.test(record.boundary_hash)) return null;
  const packageRefs = plainRecord(record.package_refs);
  if (!packageRefs || !exactKeys(packageRefs, ["claude-code-cli", "codex-cli"])) return null;
  const claudeRef = validateMigrationPackageRef(packageRefs["claude-code-cli"], "claude-code-cli");
  const codexRef = validateMigrationPackageRef(packageRefs["codex-cli"], "codex-cli");
  if (!claudeRef || !codexRef) return null;
  const workflow = plainRecord(record.workflow);
  if (!workflow || !exactKeys(workflow, ["repository", "run_id", "run_attempt", "event", "ref"])) return null;
  if (typeof workflow.repository !== "string" || !REPOSITORY.test(workflow.repository)) return null;
  if (typeof workflow.run_id !== "string" || !/^[1-9]\d*$/.test(workflow.run_id)) return null;
  if (!Number.isSafeInteger(workflow.run_attempt) || (workflow.run_attempt as number) < 1) return null;
  if (workflow.event !== "push" || workflow.ref !== "refs/heads/next") return null;
  const candidate = {
    schema_version: MIGRATION_BOUNDARY_SCHEMA_V2,
    channel: MIGRATION_BOUNDARY_CHANNEL,
    release: record.release,
    source_commit: record.source_commit,
    source_tree_hash: record.source_tree_hash,
    merged_at: record.merged_at,
    package_refs: { "claude-code-cli": claudeRef, "codex-cli": codexRef },
    workflow: {
      repository: workflow.repository as string,
      run_id: workflow.run_id as string,
      run_attempt: workflow.run_attempt as number,
      event: "push" as const,
      ref: "refs/heads/next" as const,
    },
    event_sha256: record.event_sha256,
  };
  // Same self-hash-excluded preimage rule as the v1 boundaryHash: the signature
  // binds package_manifest_sha256 and therefore transitively binds the file
  // lists without embedding them.
  if (record.boundary_hash !== boundaryHashV2(candidate)) return null;
  return Object.freeze({ ...candidate, boundary_hash: record.boundary_hash }) as MigrationBoundaryV2;
}

/** Resolve one package ref to its manifest blob with full identity validation. */
export function resolveMigrationPackageRef(projectRoot: string, ref: MigrationPackageRefV1): CapabilityPackageManifestV1 {
  const manifest = readCapabilityPackageManifest(projectRoot, ref.package_manifest_sha256);
  const bindingMatches = manifest.host_id === ref.host_id
    && manifest.manifest_path === ref.manifest_path
    && manifest.manifest_sha256 === ref.manifest_sha256
    && manifest.producer_sha256 === ref.producer_sha256
    && manifest.tree_sha256 === ref.tree_sha256
    && manifest.install_surface_sha256 === ref.install_surface_sha256;
  // A mismatch is tampered_ref — never a silent preference for either side.
  if (!bindingMatches) throw new Error(`tampered package manifest ref: inline binding fields do not equal the resolved blob ${ref.package_manifest_sha256}`);
  return manifest;
}

export interface ResolvedMigrationBoundaryView {
  readonly wire_version: MigrationBoundaryRefV1["wire_version"];
  readonly boundary_hash: string;
  readonly release: string;
  readonly source_commit: string;
  readonly source_tree_hash: string;
  readonly merged_at: string;
  readonly packages: MigrationBoundaryV1["packages"];
  readonly workflow: MigrationBoundaryV1["workflow"];
  readonly event_sha256: string;
}

/** Materialize a resolved boundary view; a v2 wire record hydrates its manifests. */
export function hydrateMigrationBoundary(projectRoot: string, wire: MigrationBoundaryAnyWire): ResolvedMigrationBoundaryView {
  if (wire.wire_version === MIGRATION_BOUNDARY_SCHEMA) {
    const { schema_version: _schema, channel: _channel, boundary_hash, ...rest } = wire.boundary;
    return Object.freeze({ wire_version: wire.wire_version, boundary_hash, ...rest });
  }
  const { schema_version: _schema, channel: _channel, boundary_hash, package_refs, ...rest } = wire.boundary;
  const packages = Object.freeze({
    "claude-code-cli": stripManifestSchema(resolveMigrationPackageRef(projectRoot, package_refs["claude-code-cli"])),
    "codex-cli": stripManifestSchema(resolveMigrationPackageRef(projectRoot, package_refs["codex-cli"])),
  });
  return Object.freeze({ wire_version: wire.wire_version, boundary_hash, ...rest, packages });
}

function stripManifestSchema(manifest: CapabilityPackageManifestV1): MigrationRuntimePackageV1 {
  const { schema_version: _schema, ...runtimePackage } = manifest;
  return Object.freeze(runtimePackage);
}

export function validateMigrationBoundaryRef(value: unknown): MigrationBoundaryRefV1 | null {
  const record = plainRecord(value);
  if (!record || !exactKeys(record, ["boundary_hash", "path", "sha256", "wire_version"])) return null;
  if (typeof record.boundary_hash !== "string" || !SHA256.test(record.boundary_hash)) return null;
  if (typeof record.sha256 !== "string" || !SHA256.test(record.sha256)) return null;
  if (record.wire_version !== MIGRATION_BOUNDARY_SCHEMA && record.wire_version !== MIGRATION_BOUNDARY_SCHEMA_V2) return null;
  if (record.path !== `${BOUNDARY_STORE_RELPATH}/${record.sha256}.json`) return null;
  return Object.freeze({ boundary_hash: record.boundary_hash, path: record.path, sha256: record.sha256, wire_version: record.wire_version });
}

function dispatchBoundaryWire(parsed: unknown, label: string): MigrationBoundaryAnyWire {
  const record = plainRecord(parsed);
  const wireVersion = record?.schema_version;
  if (wireVersion === MIGRATION_BOUNDARY_SCHEMA) {
    const boundary = validateMigrationBoundary(parsed);
    if (!boundary) throw new Error(`${label}: v1 boundary bytes are invalid or their hash binding does not verify`);
    return { wire_version: MIGRATION_BOUNDARY_SCHEMA, boundary };
  }
  if (wireVersion === MIGRATION_BOUNDARY_SCHEMA_V2) {
    const boundary = validateMigrationBoundaryV2(parsed);
    if (!boundary) throw new Error(`${label}: v2 boundary bytes are invalid or their hash binding does not verify`);
    return { wire_version: MIGRATION_BOUNDARY_SCHEMA_V2, boundary };
  }
  // Unknown wire majors never parse as a known one (fail closed).
  throw new Error(`${label}: unknown boundary wire version ${String(wireVersion)}`);
}

/** Persist exact boundary wire bytes into the content-addressed store. */
export function persistMigrationBoundaryWire(projectRoot: string, bytes: Buffer): MigrationBoundaryRefV1 {
  if (bytes.length > MAX_BOUNDARY_WIRE_BYTES) throw new Error("migration boundary wire bytes exceed the byte bound");
  let parsed: unknown;
  try { parsed = JSON.parse(bytes.toString("utf8")); }
  catch (error) { throw new Error(`migration boundary wire bytes are not valid JSON: ${error instanceof Error ? error.message : String(error)}`); }
  const wire = dispatchBoundaryWire(parsed, "migration boundary wire");
  const written = writeDigestAddressedBlob(projectRoot, BOUNDARY_STORE_RELPATH, bytes, "migration boundary wire");
  return Object.freeze({ boundary_hash: wire.boundary.boundary_hash, path: written.path, sha256: written.sha256, wire_version: wire.wire_version });
}

export function resolveMigrationBoundaryRef(projectRoot: string, value: unknown): MigrationBoundaryAnyWire {
  const ref = validateMigrationBoundaryRef(value);
  if (!ref) throw new Error("migration boundary ref is invalid");
  const bytes = readDigestAddressedBlob(projectRoot, BOUNDARY_STORE_RELPATH, ref.sha256, MAX_BOUNDARY_WIRE_BYTES, "migration boundary wire");
  let parsed: unknown;
  try { parsed = JSON.parse(bytes.toString("utf8")); }
  catch (error) { throw new Error(`migration boundary wire blob is not valid JSON: ${error instanceof Error ? error.message : String(error)}`); }
  const wire = dispatchBoundaryWire(parsed, `migration boundary ref ${ref.sha256}`);
  // The ref's declared wire version and boundary hash must match the stored
  // record exactly; hydration dispatches to the ORIGINAL validator per version.
  if (wire.wire_version !== ref.wire_version) throw new Error(`migration boundary ref ${ref.sha256} declares ${ref.wire_version} but the stored record is ${wire.wire_version}`);
  if (wire.boundary.boundary_hash !== ref.boundary_hash) throw new Error(`migration boundary ref ${ref.sha256} boundary_hash does not match the stored record`);
  return wire;
}

/**
 * Re-establish REMOTE provenance for a content-addressed boundary wire blob.
 * Local digest validity is not remote provenance: this runs the same gh
 * attestation + workflow-run verification the v1 loader uses, over the exact
 * stored bytes. Offline/401/403/429/missing-gh failures surface as provenance
 * verification errors and never relabel local data as remotely verified.
 */
export function verifyMigrationBoundaryWireProvenance(projectRoot: string, value: unknown): string {
  const ref = validateMigrationBoundaryRef(value);
  if (!ref) throw new Error("migration boundary ref is invalid");
  const bytes = readDigestAddressedBlob(projectRoot, BOUNDARY_STORE_RELPATH, ref.sha256, MAX_BOUNDARY_WIRE_BYTES, "migration boundary wire");
  let parsed: unknown;
  try { parsed = JSON.parse(bytes.toString("utf8")); }
  catch (error) { throw new Error(`migration boundary wire blob is not valid JSON: ${error instanceof Error ? error.message : String(error)}`); }
  const wire = dispatchBoundaryWire(parsed, `migration boundary ref ${ref.sha256}`);
  if (wire.wire_version !== ref.wire_version || wire.boundary.boundary_hash !== ref.boundary_hash) {
    throw new Error(`migration boundary ref ${ref.sha256} does not match the stored record`);
  }
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "guild-migration-boundary-wire-"));
  const snapshotPath = path.join(temporaryDirectory, `${ref.sha256}.json`);
  try {
    const descriptor = fs.openSync(snapshotPath, "wx", 0o600);
    try { fs.writeFileSync(descriptor, bytes); fs.fsyncSync(descriptor); }
    finally { fs.closeSync(descriptor); }
    return verifyMigrationBoundaryProvenance(snapshotPath, wire.boundary);
  } finally { fs.rmSync(temporaryDirectory, { recursive: true, force: true }); }
}
