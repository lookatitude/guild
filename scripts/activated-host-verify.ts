/**
 * Verification half of activated-host conformance: checks a captured receipt
 * against its transcript, package binding, consumer trees and plugin source
 * identity, and projects/verifies the public evidence derived from it.
 * Capture, the worker and the CLI live in activated-host-conformance.ts.
 */

import * as fs from "node:fs";

import * as path from "node:path";
import { createHash } from "node:crypto";

import {
  NEUTRAL_CONTRACT_VERSION,
  NEUTRAL_DISPOSITIONS,
  NEUTRAL_EVIDENCE_FRESHNESS_VERDICTS,
  NEUTRAL_EVIDENCE_IDENTITY_FIELDS,
  NEUTRAL_OUTCOME_TYPES,
  NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS,
  NEUTRAL_SCENARIO_SUITE_ID,
  NEUTRAL_SCENARIO_SUITE_VERSION,
} from "../src/domains/lifecycle";
import { evaluateTransportedReleaseConformance } from "../src/domains/distribution";

import {
  snapshotMigrationRuntimePackage,
  verifyInstalledMigrationRuntimePackage,
  type MigrationRuntimeHost,
  type MigrationRuntimePackageV1,
} from "../src/domains/distribution";
import { readScalarField } from "../src/domains/state/index";
import { redactShareableFile } from "../src/domains/security";

export const ACTIVATED_HOST_CONFORMANCE_SCHEMA = "guild.activated_host_conformance.v1" as const;
export const ACTIVATED_HOST_WORKER_SCHEMA = "guild.activated_host_conformance_worker.v1" as const;
export const ACTIVATED_HOST_PUBLIC_EVIDENCE_SCHEMA = "guild.activated_host_public_evidence.v1" as const;
export const ACTIVATED_HOST_PUBLIC_MANIFEST_SCHEMA = "guild.activated_host_public_manifest.v1" as const;

export const SHA256 = /^[0-9a-f]{64}$/;
export const COMMIT = /^[0-9a-f]{40}$/;
export const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export const SESSION_ID = /^[0-9a-f-]{16,64}$/;
export const HOSTS: readonly MigrationRuntimeHost[] = Object.freeze(["claude-code-cli", "codex-cli"]);
export const CODEX_PROBE_SKILL_NAME = "guild:guild-quality";
export const CODEX_PROBE_SKILL_PATH = ".agents/skills/guild/quality/SKILL.md";
export const CONSUMER_NAMES = Object.freeze(["website", "benchmark"] as const);
export const CONSUMER_REPOSITORIES = Object.freeze({
  website: "github.com/lookatitude/guild-website",
  benchmark: "github.com/lookatitude/guild-benchmark",
});

export type PlainRecord = Record<string, unknown>;

export function isCanonicalUtcInstant(value: unknown): value is string {
  if (typeof value !== "string" || !UTC_INSTANT.test(value)) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}

export interface ActivatedHostVerification {
  readonly ok: boolean;
  readonly code: string;
  readonly detail: string;
}

export interface VerifyActivatedHostOptions {
  readonly receipt: unknown;
  readonly transcript: string;
  readonly workerResult: string;
  readonly packageRoot: string;
  readonly expectedPackage: MigrationRuntimePackageV1;
  readonly expectedSourceCommit: string;
  readonly expectedRelease: string;
}

export interface ConsumerTreeIdentity {
  readonly schema_version: "guild.consumer_tree_identity.v1";
  readonly name: "website" | "benchmark";
  readonly repository: string;
  readonly source_commit: string;
  readonly source_tree: string;
  readonly content_tree_sha256: string;
  readonly file_count: number;
}

export interface HostExecutableIdentity {
  readonly path: string;
  readonly sha256: string;
  readonly device: number;
  readonly inode: number;
  readonly size: number;
  readonly companions: readonly HostExecutableCompanionIdentity[];
}

export interface HostExecutableCompanionIdentity {
  readonly name: string;
  readonly sha256: string;
  readonly size: number;
}

export interface ActivatedHostPublicPublication {
  readonly directory: string;
  readonly evidencePath: string;
  readonly manifestPath: string;
  readonly publicEvidenceSha256: string;
}

export const PUBLIC_EVIDENCE_KEYS = Object.freeze([
  "public_evidence_sha256", "schema_version", "host_id", "source_commit", "release",
  "host_version", "platform", "runtime_version", "adapter_version", "contract_version",
  "scenario_suite_id", "scenario_suite_version", "captured_at", "source_capture_commitment",
  "runtime_package", "host_executable", "host_activation", "consumer_trees", "conformance",
  "raw_artifacts_included", "external_attestation_verified", "authorizes_promotion",
]);
export const PUBLIC_MANIFEST_KEYS = Object.freeze([
  "manifest_sha256", "schema_version", "evidence_file", "evidence_sha256", "file_count",
  "raw_artifacts_included", "external_attestation_verified", "authorizes_promotion",
]);
export const PUBLIC_FORBIDDEN_KEYS = new Set([
  "activated_package_path", "challenge", "device", "inode", "installed", "installed_at",
  "installedPath", "list_entry", "marketplace", "path", "request_id", "session_id",
  "socket", "socket_path", "thread_id", "transcript", "worker_result",
]);
export const PUBLIC_PACKAGE_KEYS = Object.freeze([
  "host_id", "manifest_path", "manifest_sha256", "producer_sha256", "tree_sha256", "install_surface_sha256",
]);
export const PUBLIC_HOST_EXECUTABLE_KEYS = Object.freeze(["sha256", "size", "companions"]);
export const PUBLIC_HOST_COMPANION_KEYS = Object.freeze(["name", "sha256", "size"]);
export const PUBLIC_CLAUDE_ACTIVATION_KEYS = Object.freeze(["mechanism", "channel", "ref", "version", "receipt_sha256"]);
export const PUBLIC_CODEX_ACTIVATION_KEYS = Object.freeze(["mechanism", "skill_name", "skill_path", "skill_sha256"]);
export const PUBLIC_CONSUMER_TREE_KEYS = Object.freeze([
  "schema_version", "name", "repository", "source_commit", "source_tree", "content_tree_sha256", "file_count",
]);
export const PUBLIC_CONFORMANCE_KEYS = Object.freeze(["suite_id", "suite_version", "required_scenario_ids", "results"]);
export const PUBLIC_RESULT_KEYS = Object.freeze(["stable_id", "disposition", "outcome_type", "reason_code", "evidence_freshness"]);
export const GROUPED_COMMIT = /^[0-9a-f]{8}(?:-[0-9a-f]{8}){4}$/;

export function isRecord(value: unknown): value is PlainRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function exactKeys(value: PlainRecord, keys: readonly string[]): boolean {
  return Object.keys(value).sort().join("|") === [...keys].sort().join("|");
}

export function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

export function nonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

export function validPublicPackage(value: unknown, hostId: MigrationRuntimeHost): boolean {
  return isRecord(value) && exactKeys(value, PUBLIC_PACKAGE_KEYS) && value.host_id === hostId &&
    nonEmptyString(value.manifest_path) && !path.isAbsolute(value.manifest_path) && !value.manifest_path.split(/[\\/]/).includes("..") &&
    [value.manifest_sha256, value.producer_sha256, value.tree_sha256, value.install_surface_sha256]
      .every((hash) => typeof hash === "string" && SHA256.test(hash));
}

export function validPublicHostExecutable(value: unknown): boolean {
  return isRecord(value) && exactKeys(value, PUBLIC_HOST_EXECUTABLE_KEYS) &&
    typeof value.sha256 === "string" && SHA256.test(value.sha256) && nonNegativeInteger(value.size) &&
    Array.isArray(value.companions) && value.companions.every((entry) => isRecord(entry) && exactKeys(entry, PUBLIC_HOST_COMPANION_KEYS) &&
      nonEmptyString(entry.name) && typeof entry.sha256 === "string" && SHA256.test(entry.sha256) && nonNegativeInteger(entry.size));
}

export function validPublicActivation(value: unknown, hostId: MigrationRuntimeHost): boolean {
  if (!isRecord(value)) return false;
  if (hostId === "claude-code-cli") {
    return exactKeys(value, PUBLIC_CLAUDE_ACTIVATION_KEYS) && value.mechanism === "host-native-session-start" &&
      [value.channel, value.ref, value.version].every(nonEmptyString) && typeof value.receipt_sha256 === "string" && SHA256.test(value.receipt_sha256);
  }
  return exactKeys(value, PUBLIC_CODEX_ACTIVATION_KEYS) && nonEmptyString(value.mechanism) &&
    value.skill_name === CODEX_PROBE_SKILL_NAME && value.skill_path === CODEX_PROBE_SKILL_PATH &&
    typeof value.skill_sha256 === "string" && SHA256.test(value.skill_sha256);
}

export function validPublicConsumerTrees(value: unknown): boolean {
  if (!isRecord(value) || !exactKeys(value, CONSUMER_NAMES)) return false;
  return CONSUMER_NAMES.every((name) => {
    const tree = value[name];
    return isRecord(tree) && exactKeys(tree, PUBLIC_CONSUMER_TREE_KEYS) &&
      tree.schema_version === "guild.consumer_tree_identity.v1" && tree.name === name &&
      tree.repository === CONSUMER_REPOSITORIES[name] && typeof tree.source_commit === "string" && GROUPED_COMMIT.test(tree.source_commit) &&
      typeof tree.source_tree === "string" && GROUPED_COMMIT.test(tree.source_tree) &&
      typeof tree.content_tree_sha256 === "string" && SHA256.test(tree.content_tree_sha256) && nonNegativeInteger(tree.file_count);
  });
}

export function validPublicConformance(value: unknown): boolean {
  if (!isRecord(value) || !exactKeys(value, PUBLIC_CONFORMANCE_KEYS) ||
      value.suite_id !== NEUTRAL_SCENARIO_SUITE_ID || value.suite_version !== NEUTRAL_SCENARIO_SUITE_VERSION ||
      !Array.isArray(value.required_scenario_ids) || canonical(value.required_scenario_ids) !== canonical(NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS) ||
      !Array.isArray(value.results) || value.results.length !== NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS.length) return false;
  return value.results.every((entry, index) => isRecord(entry) && exactKeys(entry, PUBLIC_RESULT_KEYS) &&
    entry.stable_id === NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS[index] &&
    NEUTRAL_DISPOSITIONS.includes(entry.disposition as never) && NEUTRAL_OUTCOME_TYPES.includes(entry.outcome_type as never) &&
    (entry.disposition === "succeeded" ? entry.reason_code === null : nonEmptyString(entry.reason_code)) &&
    NEUTRAL_EVIDENCE_FRESHNESS_VERDICTS.includes(entry.evidence_freshness as never));
}

export function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (!isRecord(value)) return value;
  const sorted: PlainRecord = {};
  for (const key of Object.keys(value).sort()) sorted[key] = sortValue(value[key]);
  return sorted;
}

export function canonical(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

export function sha256Hex(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Hash id over every receipt field except the id itself. */
export function activatedHostCaptureId(withoutId: unknown): string {
  return `ahc1:${sha256Hex(canonical(withoutId))}`;
}

export function refusal(code: string, detail: string): ActivatedHostVerification {
  return Object.freeze({ ok: false, code, detail });
}

export function bindingOf(pkg: MigrationRuntimePackageV1): PlainRecord {
  return {
    host_id: pkg.host_id,
    manifest_path: pkg.manifest_path,
    manifest_sha256: pkg.manifest_sha256,
    producer_sha256: pkg.producer_sha256,
    tree_sha256: pkg.tree_sha256,
    install_surface_sha256: pkg.install_surface_sha256,
  };
}

export function fullPackageIdentity(pkg: MigrationRuntimePackageV1): PlainRecord {
  return {
    host_id: pkg.host_id,
    manifest_path: pkg.manifest_path,
    manifest_sha256: pkg.manifest_sha256,
    producer_sha256: pkg.producer_sha256,
    tree_sha256: pkg.tree_sha256,
    files: pkg.files,
  };
}

/** Verify the full generated tree and its separately attested supported-install subset. */
export function verifyAttestedGeneratedRuntimePackage(
  packageRoot: string,
  expectedPackage: MigrationRuntimePackageV1,
): MigrationRuntimePackageV1 {
  const actualPackage = snapshotMigrationRuntimePackage(packageRoot, expectedPackage.host_id);
  if (canonical(fullPackageIdentity(actualPackage)) !== canonical(fullPackageIdentity(expectedPackage))) {
    throw new Error(`generated runtime package does not match the attested ${expectedPackage.host_id} full tree`);
  }
  verifyInstalledMigrationRuntimePackage(packageRoot, expectedPackage);
  return expectedPackage;
}

export const INSTALL_RECEIPT_KEYS = Object.freeze([
  "schema_version", "host", "channel", "ref", "commit", "version", "installed_at",
  "minted_by", "managed_by", "channel_confidence",
]);

export function expectedActivationChannel(release: string): { channel: string; ref: string; confidence: string } {
  return /^\d+\.\d+\.\d+-beta\.(?:0|[1-9]\d*)$/.test(release)
    ? { channel: "beta", ref: "next", confidence: "launcher-declared" }
    : { channel: "stable", ref: "main", confidence: "assumed-default" };
}

export function codexSkillActivation(expectedPackage: MigrationRuntimePackageV1, packageRoot: string): PlainRecord {
  const skill = expectedPackage.files.find((entry) => entry.path === CODEX_PROBE_SKILL_PATH);
  if (skill === undefined) throw new Error(`attested Codex package has no ${CODEX_PROBE_SKILL_PATH}`);
  const bytes = readRegularNoFollow(path.join(packageRoot, CODEX_PROBE_SKILL_PATH), "Codex probe skill");
  if (sha256Hex(bytes) !== skill.sha256) throw new Error("Codex probe skill bytes do not match the attested package");
  const description = readScalarField(bytes.toString("utf8"), "description");
  if (typeof description !== "string" || description.length === 0) throw new Error("Codex probe skill has no single-line frontmatter description");
  const words = description.trim().split(/\s+/).slice(0, 12);
  if (words.length !== 12) throw new Error("Codex probe skill description has fewer than 12 words");
  return Object.freeze({
    schema_version: "guild.codex_model_visible_skill_activation.v1",
    mechanism: "model-visible-plugin-skill",
    skill_name: CODEX_PROBE_SKILL_NAME,
    skill_path: CODEX_PROBE_SKILL_PATH,
    skill_sha256: skill.sha256,
    declaration: `GUILD_CODEX_SKILL_VISIBLE:${words.join(" ")}`,
  });
}

export function validateHostActivation(
  activation: unknown,
  hostId: MigrationRuntimeHost,
  release: string,
  capturedAt: string,
  expectedPackage?: MigrationRuntimePackageV1,
  packageRoot?: string,
): ActivatedHostVerification {
  if (hostId === "codex-cli") {
    if (expectedPackage === undefined || packageRoot === undefined || !isRecord(activation) || canonical(activation) !== canonical(codexSkillActivation(expectedPackage, packageRoot))) {
      return refusal("host_activation_unproven", "Codex activation does not bind the model-visible Guild skill probe in the attested package");
    }
    return Object.freeze({ ok: true, code: "verified", detail: "Codex model-visible Guild skill probe is package-bound" });
  }
  return validateInstallReceiptActivation(activation, hostId, release, capturedAt);
}

export function validateInstallReceiptActivation(
  activation: unknown,
  hostId: MigrationRuntimeHost,
  release: string,
  capturedAt: string,
): ActivatedHostVerification {
  if (!isRecord(activation) || !exactKeys(activation, ["path", "sha256", "receipt"])) {
    return refusal("host_activation_unproven", "host activation evidence has an invalid closed shape");
  }
  if (activation.path !== "guild-install-receipt.json" || typeof activation.sha256 !== "string" || !SHA256.test(activation.sha256)) {
    return refusal("host_activation_unproven", "host activation path or digest is invalid");
  }
  const receipt = activation.receipt;
  const expected = expectedActivationChannel(release);
  if (
    !isRecord(receipt) ||
    !exactKeys(receipt, INSTALL_RECEIPT_KEYS) ||
    receipt.schema_version !== "guild.install_receipt.v1" ||
    receipt.host !== hostId ||
    receipt.channel !== expected.channel ||
    receipt.ref !== expected.ref ||
    receipt.commit !== null ||
    receipt.version !== release ||
    receipt.minted_by !== "update-check-session-start" ||
    receipt.managed_by !== "host-native" ||
    receipt.channel_confidence !== expected.confidence ||
    typeof receipt.installed_at !== "string" ||
    !isCanonicalUtcInstant(receipt.installed_at) ||
    new Date(receipt.installed_at).toISOString() !== receipt.installed_at ||
    Date.parse(receipt.installed_at) < Date.parse(capturedAt) ||
    Date.parse(receipt.installed_at) > Date.now() + 300_000 ||
    sha256Hex(`${JSON.stringify(receipt, null, 2)}\n`) !== activation.sha256
  ) {
    return refusal("host_activation_unproven", "SessionStart receipt does not truthfully bind this host, release, channel, and capture instant");
  }
  return Object.freeze({ ok: true, code: "verified", detail: "host-native SessionStart receipt is valid" });
}

export function hasPathEntryNoFollow(target: string): boolean {
  try {
    fs.lstatSync(target);
    return true;
  } catch (error) {
    if (isRecord(error) && error.code === "ENOENT") return false;
    throw error;
  }
}

export function validHostExecutableIdentity(value: unknown): value is HostExecutableIdentity {
  return isRecord(value) &&
    exactKeys(value, ["path", "sha256", "device", "inode", "size", "companions"]) &&
    typeof value.path === "string" && path.isAbsolute(value.path) &&
    typeof value.sha256 === "string" && SHA256.test(value.sha256) &&
    typeof value.device === "number" && Number.isSafeInteger(value.device) && value.device >= 0 &&
    typeof value.inode === "number" && Number.isSafeInteger(value.inode) && value.inode >= 0 &&
    typeof value.size === "number" && Number.isSafeInteger(value.size) && value.size > 0 &&
    Array.isArray(value.companions) && value.companions.every((entry) => isRecord(entry) && exactKeys(entry, ["name", "sha256", "size"]) &&
      entry.name === "codex-code-mode-host" && typeof entry.sha256 === "string" && SHA256.test(entry.sha256) &&
      typeof entry.size === "number" && Number.isSafeInteger(entry.size) && entry.size > 0);
}

export function parseJsonl(text: string): PlainRecord[] | null {
  const rows: PlainRecord[] = [];
  for (const line of text.split("\n")) {
    if (line.length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      return null;
    }
    if (!isRecord(parsed)) return null;
    rows.push(parsed);
  }
  return rows.length === 0 ? null : rows;
}

export function contentRows(value: unknown): PlainRecord[] {
  if (!isRecord(value) || !Array.isArray(value.content)) return [];
  return value.content.filter(isRecord);
}

export function markerFor(challenge: string): string {
  return `GUILD_ACTIVATED_CONFORMANCE_OK:${challenge}`;
}

export function releaseId(release: string, capturedDay = "2026-08-21"): string {
  // A bare release ("3.0.0") has no prerelease tail; its suffix derives from
  // the version itself so the id satisfies the core's rel-…-[0-9a-z]{1,16} pin.
  const parts = release.split("-");
  const raw = parts.length > 1 ? parts.slice(1).join("") : parts[0];
  const suffix = raw.replace(/[^0-9a-z]/gi, "").toLowerCase().slice(0, 16);
  return `rel-${capturedDay}-${suffix}`;
}

export function validConsumerTreeIdentity(value: unknown, expectedName: "website" | "benchmark"): value is ConsumerTreeIdentity {
  return isRecord(value) && exactKeys(value, ["schema_version", "name", "repository", "source_commit", "source_tree", "content_tree_sha256", "file_count"]) &&
    value.schema_version === "guild.consumer_tree_identity.v1" && value.name === expectedName &&
    value.repository === CONSUMER_REPOSITORIES[expectedName] && typeof value.source_commit === "string" && COMMIT.test(value.source_commit) &&
    typeof value.source_tree === "string" && COMMIT.test(value.source_tree) && typeof value.content_tree_sha256 === "string" && SHA256.test(value.content_tree_sha256) &&
    typeof value.file_count === "number" && Number.isSafeInteger(value.file_count) && value.file_count > 0 && value.file_count <= 100_000;
}

export function validConsumerTreeSet(value: unknown): value is Readonly<Record<string, ConsumerTreeIdentity>> {
  return isRecord(value) && exactKeys(value, CONSUMER_NAMES) && CONSUMER_NAMES.every((name) => validConsumerTreeIdentity(value[name], name));
}

/** The identity the staged module-boundary SOURCE twin is bound to. */
export interface PluginSourceIdentity {
  readonly schema_version: "guild.plugin_source_identity.v1";
  readonly repository: string;
  readonly source_commit: string;
  readonly source_tree: string;
  readonly content_tree_sha256: string;
  readonly file_count: number;
}

export const PLUGIN_SOURCE_REPOSITORY = "github.com/lookatitude/guild";

export function validPluginSourceIdentity(value: unknown): value is PluginSourceIdentity {
  return isRecord(value) &&
    exactKeys(value, ["schema_version", "repository", "source_commit", "source_tree", "content_tree_sha256", "file_count"]) &&
    value.schema_version === "guild.plugin_source_identity.v1" && value.repository === PLUGIN_SOURCE_REPOSITORY &&
    typeof value.source_commit === "string" && COMMIT.test(value.source_commit) &&
    typeof value.source_tree === "string" && COMMIT.test(value.source_tree) &&
    typeof value.content_tree_sha256 === "string" && SHA256.test(value.content_tree_sha256) &&
    typeof value.file_count === "number" && Number.isSafeInteger(value.file_count) && value.file_count > 0 && value.file_count <= 100_000;
}

export function writeExclusive(target: string, bytes: string | Buffer, mode: number): void {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const descriptor = fs.openSync(target, "wx", mode);
  try {
    fs.writeFileSync(descriptor, bytes);
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
}

export function fsyncDirectory(directory: string): void {
  const descriptor = fs.openSync(directory, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try { fs.fsyncSync(descriptor); }
  finally { fs.closeSync(descriptor); }
}

export function groupedHex(value: string): string {
  return value.match(/.{1,8}/g)?.join("-") ?? value;
}

export function publicPackageBinding(value: unknown): PlainRecord {
  if (!isRecord(value)) throw new Error("public projection requires a closed runtime package binding");
  return Object.freeze({
    host_id: value.host_id,
    manifest_path: value.manifest_path,
    manifest_sha256: value.manifest_sha256,
    producer_sha256: value.producer_sha256,
    tree_sha256: value.tree_sha256,
    install_surface_sha256: value.install_surface_sha256,
  });
}

export function publicHostExecutable(value: unknown): PlainRecord {
  if (!isRecord(value) || !Array.isArray(value.companions)) throw new Error("public projection requires a verified host executable binding");
  return Object.freeze({
    sha256: value.sha256,
    size: value.size,
    companions: value.companions.map((entry) => {
      if (!isRecord(entry)) throw new Error("public projection host companion is malformed");
      return Object.freeze({ name: entry.name, sha256: entry.sha256, size: entry.size });
    }),
  });
}

export function publicConsumerTrees(value: unknown): PlainRecord {
  if (!isRecord(value)) throw new Error("public projection requires consumer tree bindings");
  const out: PlainRecord = {};
  for (const name of CONSUMER_NAMES) {
    const tree = value[name];
    if (!isRecord(tree)) throw new Error(`public projection requires the ${name} consumer tree`);
    out[name] = Object.freeze({
      schema_version: tree.schema_version,
      name: tree.name,
      repository: tree.repository,
      source_commit: typeof tree.source_commit === "string" ? groupedHex(tree.source_commit) : tree.source_commit,
      source_tree: typeof tree.source_tree === "string" ? groupedHex(tree.source_tree) : tree.source_tree,
      content_tree_sha256: tree.content_tree_sha256,
      file_count: tree.file_count,
    });
  }
  return Object.freeze(out);
}

export function publicActivation(value: unknown, hostId: MigrationRuntimeHost): PlainRecord {
  if (!isRecord(value)) throw new Error("public projection requires verified activation evidence");
  if (hostId === "claude-code-cli") {
    const receipt = value.receipt;
    if (!isRecord(receipt)) throw new Error("public Claude activation receipt is malformed");
    return Object.freeze({
      mechanism: "host-native-session-start",
      channel: receipt.channel,
      ref: receipt.ref,
      version: receipt.version,
      receipt_sha256: value.sha256,
    });
  }
  return Object.freeze({
    mechanism: value.mechanism,
    skill_name: value.skill_name,
    skill_path: value.skill_path,
    skill_sha256: value.skill_sha256,
  });
}

export function publicConformance(value: unknown): PlainRecord {
  if (!isRecord(value) || !Array.isArray(value.required_scenario_ids) || !Array.isArray(value.results)) {
    throw new Error("public projection requires verified conformance results");
  }
  return Object.freeze({
    suite_id: value.suite_id,
    suite_version: value.suite_version,
    required_scenario_ids: [...value.required_scenario_ids],
    results: value.results.map((result) => {
      if (!isRecord(result)) throw new Error("public projection conformance result is malformed");
      return Object.freeze({
        stable_id: result.stable_id,
        disposition: result.disposition,
        outcome_type: result.outcome_type,
        reason_code: result.reason_code,
        evidence_freshness: result.evidence_freshness,
      });
    }),
  });
}

/**
 * Verify raw activated-host evidence, then build a new public identity from an
 * allow-list of non-operator fields. Raw transcript/worker bytes are never copied.
 */
export function projectActivatedHostPublicEvidence(options: VerifyActivatedHostOptions): PlainRecord {
  const verification = verifyActivatedHostConformanceReceipt(options);
  if (!verification.ok) throw new Error(`raw activated-host evidence is not verified: [${verification.code}] ${verification.detail}`);
  const receipt = options.receipt as PlainRecord;
  const hostId = receipt.host_id as MigrationRuntimeHost;
  const withoutHash = {
    schema_version: ACTIVATED_HOST_PUBLIC_EVIDENCE_SCHEMA,
    host_id: hostId,
    source_commit: groupedHex(String(receipt.source_commit)),
    release: receipt.release,
    host_version: receipt.host_version,
    platform: receipt.platform,
    runtime_version: receipt.runtime_version,
    adapter_version: receipt.adapter_version,
    contract_version: receipt.contract_version,
    scenario_suite_id: receipt.scenario_suite_id,
    scenario_suite_version: receipt.scenario_suite_version,
    captured_at: receipt.captured_at,
    source_capture_commitment: groupedHex(String(receipt.capture_id)),
    runtime_package: publicPackageBinding(receipt.runtime_package),
    host_executable: publicHostExecutable(receipt.host_executable),
    host_activation: publicActivation(receipt.host_activation, hostId),
    consumer_trees: publicConsumerTrees(receipt.consumer_trees),
    conformance: publicConformance(receipt.evidence),
    raw_artifacts_included: false,
    external_attestation_verified: false,
    authorizes_promotion: false,
  };
  return Object.freeze({ public_evidence_sha256: sha256Hex(canonical(withoutHash)), ...withoutHash });
}

export function hasForbiddenPublicKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasForbiddenPublicKey);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, entry]) => PUBLIC_FORBIDDEN_KEYS.has(key) || hasForbiddenPublicKey(entry));
}

/** Independently verify the two-file public projection without access to raw evidence. */
export function verifyActivatedHostPublicEvidence(
  evidenceBytes: string,
  manifestBytes: string,
): ActivatedHostVerification {
  let evidence: unknown;
  let manifest: unknown;
  try {
    evidence = JSON.parse(evidenceBytes);
    manifest = JSON.parse(manifestBytes);
  } catch {
    return refusal("public_json_invalid", "public evidence or manifest is not JSON");
  }
  if (!isRecord(evidence) || !exactKeys(evidence, PUBLIC_EVIDENCE_KEYS)) return refusal("public_evidence_malformed", "public evidence has an invalid or open member shape");
  if (!isRecord(manifest) || !exactKeys(manifest, PUBLIC_MANIFEST_KEYS)) return refusal("public_manifest_malformed", "public manifest has an invalid or open member shape");
  if (evidence.schema_version !== ACTIVATED_HOST_PUBLIC_EVIDENCE_SCHEMA || manifest.schema_version !== ACTIVATED_HOST_PUBLIC_MANIFEST_SCHEMA) return refusal("public_schema_mismatch", "public evidence schema is not recognized");
  if (!HOSTS.includes(evidence.host_id as MigrationRuntimeHost)) return refusal("public_host_invalid", "public evidence host is unsupported");
  const hostId = evidence.host_id as MigrationRuntimeHost;
  if (typeof evidence.source_commit !== "string" || !GROUPED_COMMIT.test(evidence.source_commit) ||
      ![evidence.release, evidence.host_version, evidence.platform, evidence.runtime_version, evidence.adapter_version, evidence.source_capture_commitment].every(nonEmptyString) ||
      evidence.contract_version !== NEUTRAL_CONTRACT_VERSION || evidence.scenario_suite_id !== NEUTRAL_SCENARIO_SUITE_ID ||
      evidence.scenario_suite_version !== NEUTRAL_SCENARIO_SUITE_VERSION || !isCanonicalUtcInstant(evidence.captured_at) ||
      !validPublicPackage(evidence.runtime_package, hostId) || !validPublicHostExecutable(evidence.host_executable) ||
      !validPublicActivation(evidence.host_activation, hostId) || !validPublicConsumerTrees(evidence.consumer_trees)) {
    return refusal("public_evidence_malformed", "public evidence contains an invalid closed binding");
  }
  if (hasForbiddenPublicKey(evidence) || hasForbiddenPublicKey(manifest)) return refusal("public_private_field", "public evidence contains an operator-private field");
  if (evidence.raw_artifacts_included !== false || evidence.external_attestation_verified !== false || evidence.authorizes_promotion !== false ||
      manifest.raw_artifacts_included !== false || manifest.external_attestation_verified !== false || manifest.authorizes_promotion !== false) {
    return refusal("public_authority_overclaim", "public evidence cannot include raw artifacts, self-attest, or authorize promotion");
  }
  const scan = redactShareableFile(evidenceBytes, "provenance.json");
  const manifestScan = redactShareableFile(manifestBytes, "provenance.json");
  if (scan.out !== evidenceBytes || scan.opPaths !== 0 || scan.secrets.length !== 0 || manifestScan.out !== manifestBytes || manifestScan.opPaths !== 0 || manifestScan.secrets.length !== 0) {
    return refusal("public_not_scrub_clean", "public evidence is not byte-clean under the canonical scrub policy");
  }
  const { public_evidence_sha256: evidenceId, ...withoutEvidenceId } = evidence;
  if (typeof evidenceId !== "string" || !SHA256.test(evidenceId) || evidenceId !== sha256Hex(canonical(withoutEvidenceId))) return refusal("public_evidence_hash_mismatch", "public evidence identity does not match its sanitized fields");
  const { manifest_sha256: manifestId, ...withoutManifestId } = manifest;
  if (typeof manifestId !== "string" || !SHA256.test(manifestId) || manifestId !== sha256Hex(canonical(withoutManifestId))) return refusal("public_manifest_hash_mismatch", "public manifest identity does not match its fields");
  if (manifest.evidence_file !== "activated-host-public-evidence.json" || manifest.file_count !== 1 ||
      typeof manifest.evidence_sha256 !== "string" || !SHA256.test(manifest.evidence_sha256) || manifest.evidence_sha256 !== sha256Hex(evidenceBytes)) {
    return refusal("public_manifest_binding_mismatch", "public manifest does not bind the sole evidence file bytes");
  }
  if (!validPublicConformance(evidence.conformance)) {
    return refusal("public_scenario_coverage_incomplete", "public evidence does not retain the canonical 31-scenario result set");
  }
  return Object.freeze({ ok: true, code: "verified", detail: "public activated-host evidence is closed, scrub-clean, and hash-bound" });
}

export function publishActivatedHostPublicEvidence(
  outDir: string,
  options: VerifyActivatedHostOptions,
): ActivatedHostPublicPublication {
  if (!hasPathEntryNoFollow(outDir)) throw new Error("public evidence output root must already exist as a durable physical directory");
  const outStats = fs.lstatSync(outDir);
  if (!outStats.isDirectory() || outStats.isSymbolicLink()) throw new Error("public evidence output root must be a physical directory");
  const publicEvidence = projectActivatedHostPublicEvidence(options);
  const publicEvidenceSha256 = String(publicEvidence.public_evidence_sha256);
  const evidenceBytes = `${JSON.stringify(publicEvidence, null, 2)}\n`;
  const scan = redactShareableFile(evidenceBytes, "provenance.json");
  if (scan.out !== evidenceBytes || scan.opPaths !== 0 || scan.secrets.length !== 0) {
    throw new Error("public activated-host projection is not scrub-clean");
  }
  const manifestWithoutHash = {
    schema_version: ACTIVATED_HOST_PUBLIC_MANIFEST_SCHEMA,
    evidence_file: "activated-host-public-evidence.json",
    evidence_sha256: sha256Hex(evidenceBytes),
    file_count: 1,
    raw_artifacts_included: false,
    external_attestation_verified: false,
    authorizes_promotion: false,
  };
  const manifest = { manifest_sha256: sha256Hex(canonical(manifestWithoutHash)), ...manifestWithoutHash };
  const manifestBytes = `${JSON.stringify(manifest, null, 2)}\n`;
  const manifestScan = redactShareableFile(manifestBytes, "provenance.json");
  if (manifestScan.out !== manifestBytes || manifestScan.opPaths !== 0 || manifestScan.secrets.length !== 0) {
    throw new Error("public activated-host manifest is not scrub-clean");
  }
  const publicVerification = verifyActivatedHostPublicEvidence(evidenceBytes, manifestBytes);
  if (!publicVerification.ok) throw new Error(`public activated-host verification refused: [${publicVerification.code}] ${publicVerification.detail}`);
  const physicalOut = fs.realpathSync(outDir);
  const finalDir = path.join(physicalOut, `public-${publicEvidenceSha256}`);
  if (hasPathEntryNoFollow(finalDir)) throw new Error(`public evidence already exists: ${publicEvidenceSha256}`);
  const stagingDir = fs.mkdtempSync(path.join(physicalOut, ".activated-host-public-stage-"));
  fs.chmodSync(stagingDir, 0o700);
  let renamed = false;
  try {
    const evidencePath = path.join(stagingDir, "activated-host-public-evidence.json");
    const manifestPath = path.join(stagingDir, "manifest.json");
    writeExclusive(evidencePath, evidenceBytes, 0o644);
    writeExclusive(manifestPath, manifestBytes, 0o644);
    fsyncDirectory(stagingDir);
    fs.renameSync(stagingDir, finalDir);
    renamed = true;
    fsyncDirectory(physicalOut);
  } catch (error) {
    fs.rmSync(renamed ? finalDir : stagingDir, { recursive: true, force: true });
    try { fsyncDirectory(physicalOut); } catch { /* retain original failure */ }
    throw error;
  }
  return Object.freeze({
    directory: finalDir,
    evidencePath: path.join(finalDir, "activated-host-public-evidence.json"),
    manifestPath: path.join(finalDir, "manifest.json"),
    publicEvidenceSha256,
  });
}

export function readRegularNoFollow(target: string, label: string): Buffer {
  let descriptor: number | null = null;
  try {
    descriptor = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    if (!fs.fstatSync(descriptor).isFile()) throw new Error("not a regular file");
    return fs.readFileSync(descriptor);
  } catch (error) {
    throw new Error(`${label} is unreadable: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    if (descriptor !== null) fs.closeSync(descriptor);
  }
}

export function verifyClaudeTranscript(
  rows: readonly PlainRecord[],
  receipt: PlainRecord,
  expectedRelease: string,
): ActivatedHostVerification {
  const sessionId = receipt.session_id;
  const successLine = `${markerFor(receipt.challenge as string)}:RESULT_SHA256:${String(receipt.worker_result_sha256)}`;
  let initCount = 0;
  let toolUseId: string | null = null;
  let toolResultCount = 0;
  let finalMessageCount = 0;
  let resultCount = 0;

  for (const row of rows) {
    if (row.type === "system" && row.subtype === "init") {
      initCount += 1;
      if (row.session_id !== sessionId || !Array.isArray(row.plugins)) return refusal("host_activation_unproven", "Claude initialization identity is mismatched");
      const guild = row.plugins.filter((plugin) => isRecord(plugin) && plugin.name === "guild");
      if (guild.length !== 1 || guild[0].version !== expectedRelease || typeof guild[0].path !== "string" || path.resolve(guild[0].path) !== path.resolve(String(receipt.activated_package_path))) return refusal("host_activation_unproven", "Claude initialization does not name the exact activated Guild package/version");
    }
    if (row.type === "assistant" && isRecord(row.message)) {
      for (const content of contentRows(row.message)) {
        if (content.type === "tool_use") {
          if (initCount !== 1 || toolUseId !== null || content.name !== "Bash" || typeof content.id !== "string" || !isRecord(content.input) || typeof content.input.command !== "string" || sha256Hex(content.input.command) !== receipt.worker_command_sha256) return refusal("host_command_unproven", "Claude executed an additional, out-of-order, or mismatched tool command");
          toolUseId = content.id;
        }
        if (content.type === "text") {
          if (content.text === successLine && toolResultCount === 1) finalMessageCount += 1;
          else if (toolResultCount !== 0 || finalMessageCount !== 0) return refusal("host_command_unproven", "Claude emitted an unexpected or out-of-order assistant message");
        }
      }
    }
    if (row.type === "user" && isRecord(row.message)) {
      for (const content of contentRows(row.message)) {
        if (content.type !== "tool_result") continue;
        if (toolUseId === null || content.tool_use_id !== toolUseId || content.is_error !== false || content.content !== successLine || toolResultCount !== 0) return refusal("host_command_unproven", "Claude tool result is not the unique exact-command result/digest");
        toolResultCount += 1;
      }
    }
    if (row.type === "result") {
      if (row.subtype !== "success" || row.session_id !== sessionId || row.result !== successLine || finalMessageCount !== 1) return refusal("host_command_unproven", "Claude terminal result is mismatched or out of order");
      resultCount += 1;
    }
  }

  if (initCount !== 1) return refusal("host_activation_unproven", "Claude transcript must contain exactly one matching initialization event");
  if (toolUseId === null || toolResultCount !== 1 || finalMessageCount !== 1 || resultCount !== 1) return refusal("host_command_unproven", "Claude transcript does not prove one ordered command/result/digest sequence");
  return Object.freeze({ ok: true, code: "verified", detail: "Claude plugin activation and worker command are transcript-bound" });
}

export function unwrapCodexCommand(command: string): string {
  const prefix = "/bin/zsh -lc '";
  if (command.startsWith(prefix) && command.endsWith("'")) return command.slice(prefix.length, -1);
  return command;
}

export function verifyCodexTranscript(rows: readonly PlainRecord[], receipt: PlainRecord): ActivatedHostVerification {
  const sessionId = receipt.session_id;
  const successLine = `${markerFor(receipt.challenge as string)}:RESULT_SHA256:${String(receipt.worker_result_sha256)}`;
  let activationCount = 0;
  let threadCount = 0;
  let turnStarted = 0;
  let commandId: string | null = null;
  let commandCompleted = 0;
  let skillProbeCount = 0;
  let finalCount = 0;
  let turnCount = 0;
  for (const row of rows) {
    if (row.type === "guild.codex_plugin_activation") {
      activationCount += 1;
      const pluginId = "guild@guild-activated-capture";
      if (
        !exactKeys(row, ["type", "schema_version", "marketplace", "installed", "list_entry", "activated_package_path", "runtime_package"]) ||
        row.schema_version !== "guild.codex_plugin_activation.v1" ||
        row.activated_package_path !== receipt.activated_package_path ||
        !isRecord(row.marketplace) || !exactKeys(row.marketplace, ["marketplaceName"]) || row.marketplace.marketplaceName !== "guild-activated-capture" ||
        !isRecord(row.installed) || !exactKeys(row.installed, ["pluginId", "version", "installedPath"]) || row.installed.pluginId !== pluginId || row.installed.version !== receipt.release || row.installed.installedPath !== receipt.activated_package_path ||
        !isRecord(row.list_entry) || !exactKeys(row.list_entry, ["pluginId", "version", "installed", "enabled"]) || row.list_entry.pluginId !== pluginId || row.list_entry.installed !== true || row.list_entry.enabled !== true || row.list_entry.version !== receipt.release ||
        !isRecord(row.runtime_package) || canonical(row.runtime_package) !== canonical(receipt.runtime_package)
      ) return refusal("host_activation_unproven", "Codex activation record does not prove the exact Guild marketplace/plugin identity and enabled installed package");
    }
    if (row.type === "thread.started") {
      threadCount += 1;
      if (activationCount !== 1 || row.thread_id !== sessionId) return refusal("host_command_unproven", "Codex transcript contains an out-of-order or mismatched thread");
    }
    if (row.type === "turn.started") {
      if (threadCount !== 1 || turnStarted !== 0) return refusal("host_command_unproven", "Codex turn is missing, duplicated, or out of order");
      turnStarted += 1;
    }
    if ((row.type === "item.started" || row.type === "item.completed") && isRecord(row.item) && row.item.type === "command_execution") {
      const item = row.item;
      if (threadCount !== 1 || skillProbeCount !== 1 || typeof item.id !== "string" || typeof item.command !== "string" || sha256Hex(unwrapCodexCommand(item.command)) !== receipt.worker_command_sha256) return refusal("host_command_unproven", "Codex executed an additional, out-of-order, or mismatched command");
      if (commandId !== null && commandId !== item.id) return refusal("host_command_unproven", "Codex transcript contains more than one command execution");
      commandId = item.id;
    }
    if (row.type === "item.completed" && isRecord(row.item)) {
      const item = row.item;
      if (
        item.type === "command_execution" &&
        item.status === "completed" &&
        item.exit_code === 0 &&
        typeof item.aggregated_output === "string" &&
        item.aggregated_output.trim() === successLine
      ) {
        commandCompleted += 1;
      }
      if (item.type === "agent_message") {
        const declaration = isRecord(receipt.host_activation) ? receipt.host_activation.declaration : null;
        // Codex may end the probe line with one newline; nothing else is tolerated.
        if (typeof declaration === "string" && (item.text === declaration || item.text === `${declaration}\n`) && skillProbeCount === 0) {
          if (threadCount !== 1 || turnStarted !== 1 || commandId !== null || commandCompleted !== 0) {
            return refusal("host_activation_unproven", "Codex model-visible Guild skill declaration is outside the started thread/turn");
          }
          skillProbeCount += 1;
        } else {
          if (item.text !== successLine || commandCompleted !== 1 || skillProbeCount !== 1) return refusal("host_command_unproven", "Codex activation declaration or final message is mismatched or out of order");
          finalCount += 1;
        }
      }
    }
    if (row.type === "turn.completed") {
      if (finalCount !== 1) return refusal("host_command_unproven", "Codex completed before its exact final digest message");
      turnCount += 1;
    }
  }
  if (activationCount !== 1 || skillProbeCount !== 1) return refusal("host_activation_unproven", "Codex transcript must carry one enabled-plugin record and one exact model-visible Guild skill declaration");
  if (threadCount !== 1 || turnStarted !== 1 || commandId === null || commandCompleted !== 1 || finalCount !== 1 || turnCount !== 1) return refusal("host_command_unproven", "Codex transcript does not prove one ordered skill-probe/command/result/digest sequence");
  return Object.freeze({ ok: true, code: "verified", detail: "Codex model-visible Guild skill activation and worker command are transcript-bound" });
}

export const RECEIPT_KEYS = Object.freeze([
  "capture_id",
  "schema_version",
  "host_id",
  "source_commit",
  "release",
  "runtime_package",
  "host_version",
  "host_executable",
  "platform",
  "runtime_version",
  "adapter_version",
  "contract_version",
  "scenario_suite_id",
  "scenario_suite_version",
  "challenge",
  "activated_package_path",
  "worker_command_sha256",
  "worker_result_sha256",
  "transcript_sha256",
  "session_id",
  "captured_at",
  "evidence",
  "activated_package_snapshot",
  "host_activation",
  "consumer_trees",
  "module_boundary_source",
  "external_attestation_verified",
  "authorizes_promotion",
]);

/** Verify one public, non-authorizing activated-host capture. */
export function verifyActivatedHostConformanceReceipt(
  options: VerifyActivatedHostOptions,
): ActivatedHostVerification {
  if (!isRecord(options.receipt) || !exactKeys(options.receipt, RECEIPT_KEYS)) {
    return refusal("receipt_malformed", "activated-host receipt has an invalid or open member shape");
  }
  const receipt = options.receipt;
  if (receipt.schema_version !== ACTIVATED_HOST_CONFORMANCE_SCHEMA) return refusal("receipt_malformed", "wrong schema_version");
  if (!HOSTS.includes(receipt.host_id as MigrationRuntimeHost) || receipt.host_id !== options.expectedPackage.host_id) return refusal("host_identity_mismatch", "receipt host does not match the expected package host");
  if (typeof receipt.source_commit !== "string" || !COMMIT.test(receipt.source_commit) || receipt.source_commit !== options.expectedSourceCommit) return refusal("source_commit_mismatch", "receipt does not bind the expected source commit");
  if (receipt.release !== options.expectedRelease || receipt.runtime_version !== `guild-${options.expectedRelease}`) return refusal("release_identity_mismatch", "receipt does not bind the expected release/runtime version");
  if (!validHostExecutableIdentity(receipt.host_executable)) return refusal("host_identity_mismatch", "receipt does not bind one resolved host executable identity");
  if (typeof receipt.challenge !== "string" || !SHA256.test(receipt.challenge)) return refusal("receipt_malformed", "challenge must be 32 random bytes encoded as lowercase hex");
  if (typeof receipt.activated_package_path !== "string" || !path.isAbsolute(receipt.activated_package_path)) return refusal("receipt_malformed", "activated_package_path must be absolute");
  if (typeof receipt.worker_command_sha256 !== "string" || !SHA256.test(receipt.worker_command_sha256)) return refusal("receipt_malformed", "worker command digest is malformed");
  if (typeof receipt.worker_result_sha256 !== "string" || !SHA256.test(receipt.worker_result_sha256)) return refusal("receipt_malformed", "worker result digest is malformed");
  if (typeof receipt.transcript_sha256 !== "string" || !SHA256.test(receipt.transcript_sha256)) return refusal("receipt_malformed", "transcript digest is malformed");
  if (typeof receipt.session_id !== "string" || !SESSION_ID.test(receipt.session_id)) return refusal("receipt_malformed", "host session id is malformed");
  if (!isCanonicalUtcInstant(receipt.captured_at)) return refusal("receipt_malformed", "captured_at is not a real canonical UTC instant");
  if (receipt.external_attestation_verified !== false || receipt.authorizes_promotion !== false) return refusal("authority_overclaim", "an activated-host capture is public evidence only and cannot self-attest or authorize promotion");
  if (!isRecord(receipt.activated_package_snapshot) || canonical(receipt.activated_package_snapshot) !== canonical(bindingOf(options.expectedPackage))) return refusal("runtime_package_mismatch", "worker self-snapshot does not bind the attested beta package");
  if (!validConsumerTreeSet(receipt.consumer_trees)) return refusal("consumer_identity_invalid", "receipt does not bind the official website and benchmark Git trees");
  const activationCheck = validateHostActivation(receipt.host_activation, receipt.host_id as MigrationRuntimeHost, String(receipt.release), String(receipt.captured_at), options.expectedPackage, options.packageRoot);
  if (!activationCheck.ok) return activationCheck;

  const { capture_id: captureId, ...withoutId } = receipt;
  if (captureId !== activatedHostCaptureId(withoutId)) return refusal("capture_id_mismatch", "receipt bytes do not match their capture id");
  if (sha256Hex(options.transcript) !== receipt.transcript_sha256) return refusal("transcript_hash_mismatch", "transcript bytes do not match the receipt");
  if (sha256Hex(options.workerResult) !== receipt.worker_result_sha256) return refusal("worker_result_hash_mismatch", "worker result bytes do not match the receipt");
  let worker: unknown;
  try { worker = JSON.parse(options.workerResult); }
  catch { return refusal("worker_output_invalid", "worker result is not JSON"); }
  if (!isRecord(worker) || !exactKeys(worker, ["schema_version", "ok", "code", "detail", "marker", "challenge", "host_id", "evidence", "package_snapshot", "host_activation", "consumer_trees", "module_boundary_source"]) || worker.schema_version !== ACTIVATED_HOST_WORKER_SCHEMA || worker.ok !== true || worker.code !== "evaluated" || worker.marker !== markerFor(receipt.challenge) || worker.challenge !== receipt.challenge || worker.host_id !== receipt.host_id || canonical(worker.evidence) !== canonical(receipt.evidence) || canonical(worker.package_snapshot) !== canonical(receipt.activated_package_snapshot) || canonical(worker.consumer_trees) !== canonical(receipt.consumer_trees) || !validPluginSourceIdentity(worker.module_boundary_source) || canonical(worker.module_boundary_source) !== canonical(receipt.module_boundary_source) || worker.module_boundary_source.source_commit !== options.expectedSourceCommit || (receipt.host_id === "claude-code-cli" ? canonical(worker.host_activation) !== canonical(receipt.host_activation) : worker.host_activation !== null)) return refusal("worker_output_invalid", "worker result does not exactly bind the receipt evidence, package snapshot, consumer trees, source twin identity, and host-specific activation identity");

  if (!isRecord(receipt.runtime_package) || canonical(receipt.runtime_package) !== canonical(bindingOf(options.expectedPackage))) return refusal("runtime_package_mismatch", "receipt runtime binding does not match the attested beta package");
  let actualPackage: MigrationRuntimePackageV1;
  try {
    actualPackage = verifyAttestedGeneratedRuntimePackage(options.packageRoot, options.expectedPackage);
  } catch (error) {
    return refusal("runtime_package_mismatch", `runtime package cannot be snapshotted: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (canonical(actualPackage) !== canonical(options.expectedPackage)) return refusal("runtime_package_mismatch", "runtime package bytes changed before or after host execution");
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(options.packageRoot, options.expectedPackage.manifest_path), "utf8"));
    if (!isRecord(manifest) || manifest.name !== "guild" || manifest.version !== options.expectedRelease) return refusal("release_identity_mismatch", "runtime manifest does not name the expected Guild release");
  } catch (error) {
    return refusal("runtime_package_mismatch", `runtime manifest is unreadable: ${error instanceof Error ? error.message : String(error)}`);
  }

  const rows = parseJsonl(options.transcript);
  if (rows === null) return refusal("transcript_malformed", "host transcript is not non-empty JSONL");
  const transcriptCheck = receipt.host_id === "claude-code-cli"
    ? verifyClaudeTranscript(rows, receipt, options.expectedRelease)
    : verifyCodexTranscript(rows, receipt);
  if (!transcriptCheck.ok) return transcriptCheck;

  if (!isRecord(receipt.evidence)) return refusal("scenario_coverage_incomplete", "receipt carries no conformance evidence");
  const evidence = receipt.evidence;
  if (!Array.isArray(evidence.required_scenario_ids) || !Array.isArray(evidence.results) || evidence.required_scenario_ids.length !== NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS.length || evidence.results.length !== NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS.length) return refusal("scenario_coverage_incomplete", "receipt does not carry exactly 31 required ids and 31 results");
  for (let index = 0; index < NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS.length; index += 1) {
    if (evidence.required_scenario_ids[index] !== NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS[index] || !isRecord(evidence.results[index]) || evidence.results[index].stable_id !== NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS[index]) return refusal("scenario_coverage_incomplete", "scenario tuple/results are not the canonical ordered 31");
  }

  const expectedIdentity: PlainRecord = {
    source_commit: receipt.source_commit,
    package_hash: `sha256:${options.expectedPackage.tree_sha256}`,
    runtime_version: receipt.runtime_version,
    adapter_version: receipt.adapter_version,
    host_id: receipt.host_id,
    host_version: receipt.host_version,
    platform: receipt.platform,
    contract_version: receipt.contract_version,
    scenario_suite_id: receipt.scenario_suite_id,
    scenario_suite_version: receipt.scenario_suite_version,
    release_id: releaseId(String(receipt.release), String(receipt.captured_at).slice(0, 10)),
  };
  if (
    receipt.contract_version !== NEUTRAL_CONTRACT_VERSION ||
    receipt.scenario_suite_id !== NEUTRAL_SCENARIO_SUITE_ID ||
    receipt.scenario_suite_version !== NEUTRAL_SCENARIO_SUITE_VERSION ||
    !isRecord(evidence.activated_runtime)
  ) {
    return refusal("scenario_identity_mismatch", "receipt names an unrecognized contract or scenario suite identity");
  }
  for (const field of NEUTRAL_EVIDENCE_IDENTITY_FIELDS) {
    if (evidence.activated_runtime[field] !== expectedIdentity[field]) return refusal("scenario_identity_mismatch", `activated runtime differs at ${field}`);
  }
  for (const result of evidence.results) {
    if (!isRecord(result) || !isRecord(result.evidence_identity)) return refusal("scenario_identity_mismatch", "scenario result has no evidence identity");
    for (const field of NEUTRAL_EVIDENCE_IDENTITY_FIELDS) {
      if (result.evidence_identity[field] !== expectedIdentity[field]) return refusal("scenario_identity_mismatch", `scenario result differs at ${field}`);
    }
  }

  const transported = evaluateTransportedReleaseConformance(evidence, {});
  if (transported.stage !== "decision") return refusal("scenario_coverage_incomplete", `production re-assembly refused at ${transported.stage}: ${transported.detail}`);
  return Object.freeze({ ok: true, code: "verified", detail: "exact package, activated host transcript, and canonical 31-scenario evidence verify" });
}
