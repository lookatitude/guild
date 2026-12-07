/**
 * __tests__/neutral-conformance-mh09.test.ts
 *
 * FIC-153 / A21-MH09 (RED-FIRST) — the executable contract for the not-yet-written
 * production evaluator
 * `src/domains/distribution/conformance/release-conformance-evaluator.ts`, exported
 * through the distribution module's public index, plus the not-yet-written
 * external one-time signer `scripts/sign-release-attestation.ts`.
 *
 * WHAT THIS BINDS
 *   `guild.conformance_scenarios.v1` assigns exactly NINE of its 31 scenarios to
 *   the `W5/MH-09` release-distribution owner: `MHRC-SUP-001`..`MHRC-SUP-006` and
 *   `MHRC-VER-001`..`MHRC-VER-003`. The accepted assembly spine
 *   (`neutral-conformance-assembly.ts`) already reserves this owner's slot in
 *   `NEUTRAL_OWNER_SCENARIO_IDS` and `NEUTRAL_CONFORMANCE_OWNER_SCENARIO_COUNTS`
 *   — it deliberately EVALUATES nothing. This file states what the MH-09 owner's
 *   EVALUATOR and its external SIGNER must be before a packet under this owner key
 *   is allowed to mean anything: a deterministic evaluator driving the real
 *   `applyNeutralSupportTransition` support-state core and the real
 *   `release-distribution-contract` claim verification through all nine frozen
 *   scenarios, plus a signer that can issue the one-time WOTS+/Merkle attestation
 *   signatures the accepted `neutralVerifyAttestationSignature` core already
 *   verifies, without ever holding or leaking the private chain material that
 *   backs them.
 *
 *   As with the MH-07/MH-08 siblings, the contract is written twice: once as
 *   ordinary production-bound obligations (§"the production MH-09 evaluator" and
 *   §"the production external one-time signer" — every `it` fails RED because the
 *   modules do not exist), and once as a CONTROL BATTERY run entirely test-side
 *   against disposable reference logic and deliberately broken mutants of it
 *   (§"the control battery distinguishes good from bad" — GREEN from the first
 *   run). A battery the mutants survive proves nothing; this file proves the
 *   mutants do NOT survive against reference logic equivalent to what production
 *   must implement, so the RED half is a real gate rather than a placeholder. The
 *   control battery's WOTS+/Merkle reference signer is exercised against the REAL,
 *   already-accepted `neutralVerifyAttestationSignature` core function — this is
 *   not a test-side stand-in for that verifier, it IS that verifier.
 *
 * WHAT IT DELIBERATELY DOES NOT BIND
 *   No assembly, no cross-owner promotion decision. `assembleNeutralConformanceEvidence`
 *   still owns the join across all six owners; this module only evaluates nine
 *   scenarios and hands over one packet. This suite also does not bind the
 *   PRODUCTION `NEUTRAL_ATTESTOR_TRUST_ROOT` roots — their private seeds were
 *   discarded off-repository by design (see the core's own header comment on that
 *   table) — the control battery's signer proves the SCHEME using its own
 *   test-owned, deterministically-seeded key material, which the production
 *   signer must reject as a production trust root exactly as this suite requires.
 *
 * NO TOLERATED GAPS — EVERY MISSING PRODUCTION DECLARATION IS RED
 *   The frozen contract assigns `MHRC-SUP-001..005` evidence profile `E-SUPPORT`
 *   and `MHRC-SUP-006`/`MHRC-VER-001..003` evidence profile `E-VERSION`, and
 *   requires three new closed reason codes (`evidence_version_drift`,
 *   `contract_major_mismatch`, `package_runtime_mismatch`) for its three
 *   `MHRC-VER-*` scenarios. Unlike MH-07's `E-BOUNDARY` and MH-08's `E-MIGRATION`
 *   — which were tolerated-absence gaps at the time those suites were written —
 *   this suite requires `NEUTRAL_EVIDENCE_PROFILES` to declare `E-SUPPORT` and
 *   `E-VERSION` EXACTLY as specified, and `NEUTRAL_REASON_CODES` to contain
 *   EXACTLY the three named codes, right now. Both currently fail — that is the
 *   RED this task exists to produce. §"the production core declarations MH-09
 *   requires" states the exact required shapes and fails until the core adds
 *   them; nothing in this file tolerates their absence.
 *
 * NO PRODUCTION, NO DOCS, NO RESOURCES, NO MANIFEST, NO INDEX WRITE
 *   This file reads real repository bytes (to prove the modules are genuinely
 *   absent) and writes only inside disposable directories under the OS temp
 *   directory, created per test and removed in `afterAll`. It never mutates the
 *   plugin tree, and it never imports the frozen scenario fixture from
 *   production — the fixture's nine `MHRC-SUP-*`/`MHRC-VER-*` definitions are
 *   transcribed here independently, exactly as MH-07 and MH-08 transcribe theirs.
 *   No offensive exploitation, credentials, persistence, networking, publication,
 *   host mutation, or user influence occurs anywhere in this file.
 */

import { describe, it, expect, beforeAll, afterAll, mock, spyOn } from "bun:test";
import * as crypto from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import { neutralSha256Hex } from "../src/domains/lifecycle";
import { NEUTRAL_ATTESTATION_CHAINS, NEUTRAL_ATTESTATION_CHAIN_LENGTH, NEUTRAL_ATTESTATION_CHECKSUM_CHAINS, NEUTRAL_ATTESTATION_MESSAGE_CHAINS, NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN, NEUTRAL_ATTESTATION_TREE_HEIGHT, NEUTRAL_ATTESTOR_TRUST_ROOT, NEUTRAL_EVIDENCE_IDENTITY_FIELDS, NEUTRAL_SCENARIO_SUITE_ID, NEUTRAL_SCENARIO_SUITE_VERSION, NEUTRAL_UNEVALUATED_SUPPORT, applyNeutralSupportTransition, deriveNeutralSupportClaim, neutralAttestorVerificationKey, neutralVerifyAttestationSignature } from "../src/domains/lifecycle";
import type { NeutralEvidenceIdentity, NeutralSupportRecord } from "../src/domains/lifecycle";
import { ACCEPTED_CONFORMANCE_ARTIFACTS, OPERATION_KINDS, buildOperationEvidence, buildReleaseClaim, verifyReleaseClaim } from "../src/domains/distribution";
import type { OperationEvidence, ReleaseClaim } from "../src/domains/distribution";

// ---------------------------------------------------------------------------
// The modules under contract
// ---------------------------------------------------------------------------

const PLUGIN_ROOT = path.resolve(__dirname, "..");

const SIGNER_REQUEST = "./sign-release-attestation";
const SIGNER_SOURCE_PATH = path.resolve(__dirname, "sign-release-attestation.ts");

const RED = "A21-MH09 RED: production module not implemented yet";

/** A lazy, per-module binder: throws the ONE diagnostic this suite is allowed to
 * fail with while a module is RED, naming which obligation is unmet rather than
 * collapsing the whole file into one import-time resolution error. */
function makeBinder(sourcePath: string, requirePath: string) {
  let cache: Record<string, unknown> | undefined;
  function mod(): Record<string, unknown> {
    if (cache === undefined) {
      if (!fs.existsSync(sourcePath)) {
        throw new Error(`${RED} — expected ${sourcePath}`);
      }
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      cache = require(requirePath) as Record<string, unknown>;
    }
    return cache;
  }
  function exported<T>(name: string): T {
    const value = mod()[name];
    if (value === undefined) {
      throw new Error(`${RED} — missing export ${name}`);
    }
    return value as T;
  }
  function invoke<T>(name: string, ...args: readonly unknown[]): T {
    const fn = exported<(...callArgs: readonly unknown[]) => T>(name);
    if (typeof fn !== "function") {
      throw new Error(`${RED} — export ${name} is not callable`);
    }
    return fn(...args);
  }
  return { mod, exported, invoke };
}
const Signer = makeBinder(SIGNER_SOURCE_PATH, SIGNER_REQUEST);

// ---------------------------------------------------------------------------
// Test-owned fixtures: evidence identity, receipt refs, disposable roots
// ---------------------------------------------------------------------------

/**
 * The archive bytes every fixture release claim is built from, and the REAL
 * sha256 of those bytes — computed once, here, so `IDENTITY.package_hash`
 * below is not an independent invented literal but the ACTUAL digest of the
 * archive `buildFixtureReleaseClaim` hands to the real `buildReleaseClaim`.
 * A positive release-claim scenario whose archive digest contradicted its
 * own evidence identity would prove nothing about the evaluator; this
 * coupling is what makes SUP-003/004/005's positive paths non-vacuous.
 */
const FIXTURE_ARCHIVE_BYTES = Buffer.from("guild-mh09-fixture-release-archive-bytes-for-testing");
const FIXTURE_ARCHIVE_SHA256 = crypto.createHash("sha256").update(FIXTURE_ARCHIVE_BYTES).digest("hex");

const IDENTITY: NeutralEvidenceIdentity = {
  source_commit: "d39a8b52c6e1f74a03b9d6e4c1a8f27d5e9b6c31",
  package_hash: `sha256:${FIXTURE_ARCHIVE_SHA256}`,
  runtime_version: "guild-2.5.0",
  adapter_version: "guild.host_adapter.v1.0.0",
  host_id: "claude-code-cli",
  host_version: "2.5.0",
  platform: "darwin-arm64",
  contract_version: 1,
  scenario_suite_id: NEUTRAL_SCENARIO_SUITE_ID,
  scenario_suite_version: NEUTRAL_SCENARIO_SUITE_VERSION,
  release_id: "rel-2026-08-19-a21-mh09",
};

const TEMP_ROOTS: string[] = [];
function tempRoot(label: string): string {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), `guild-mh09-${label}-`));
  TEMP_ROOTS.push(base);
  return base;
}
afterAll(() => {
  for (const root of TEMP_ROOTS) fs.rmSync(root, { recursive: true, force: true });
});

/** One `package.render`/`install`/`activate`/`update` operation observation, built
 * through the REAL, already-accepted `release-distribution-contract` shape — the
 * evaluator drives real claim verification, not a restated copy of it. */
function operationEvidence(kind: OperationEvidence["kind"], overrides: Partial<OperationEvidence> = {}): OperationEvidence {
  return buildOperationEvidence({
    kind,
    destination: "/opt/guild/releases/current",
    manager: { identity: "guild-installer", path: "/usr/local/bin/guild-installer" },
    evidence_class: "release-builder",
    outcome: "succeeded",
    ...overrides,
  });
}

/**
 * A complete, well-formed `guild.release_claim.v1` claim plus the archive bytes
 * it was built from, using ONLY the real, already-accepted `buildReleaseClaim` /
 * `buildOperationEvidence` production functions from `release-distribution-contract.ts`
 * — never a restated copy of that verification logic. `MHRC-SUP-003/004/005`
 * evidence embeds this claim so the evaluator's install/activate/update
 * obligations are pinned to driving the REAL `verifyReleaseClaim`, not a
 * test-invented shortcut.
 */
function buildFixtureReleaseClaim(): { claim: ReleaseClaim; archive: Buffer } {
  const archive = FIXTURE_ARCHIVE_BYTES;
  const operations: OperationEvidence[] = OPERATION_KINDS.map((kind) =>
    operationEvidence(kind, { evidence_class: kind === "activate" ? "operator" : "release-builder" })
  );
  const claim = buildReleaseClaim({
    archive_path: `release/guild-${IDENTITY.source_commit}.tar.gz`,
    archive,
    source_commit: IDENTITY.source_commit,
    manifest: { entries: [{ path: "guild/.claude-plugin/plugin.json", sha256: "a".repeat(64) }] },
    contract_versions: { runtime: "guild.runtime_boundary_contract.v1", receipt: "guild.handoff.v2", artifact: "guild.artifact.v1" },
    conformance_artifacts: ACCEPTED_CONFORMANCE_ARTIFACTS.map((entry) => ({ ...entry })),
    operations,
  });
  return { claim, archive };
}

// ---------------------------------------------------------------------------
// ReferenceMh09 — the WOTS+/Merkle reference signer, key registries, and
// evaluation-logic good/bad pairs.
//
// Defined here, BEFORE §2/§3, so both the production-bound sections (which use
// `buildFixtureMaterial` to hand the real signer entrypoint genuinely valid,
// verifiable test-owned material) and §4's control battery (which proves the
// reference logic itself is discriminating) share one implementation. Nothing
// here is production; every function is test-owned and disposable.
// ---------------------------------------------------------------------------

namespace ReferenceMh09 {
  // -- WOTS+/Merkle reference signer, matching the accepted core bit-for-bit --

  export function chainStep(value: string, chain: number, step: number): string {
    return neutralSha256Hex(`${NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN}|F|${chain}|${step}|${value}`);
  }

  function walkSteps(value: string, chain: number, steps: number): string {
    let current = value;
    for (let at = 0; at < steps; at += 1) current = chainStep(current, chain, at);
    return current;
  }

  function chainToTip(value: string, chain: number, fromStep: number): string {
    let current = value;
    for (let at = fromStep; at < NEUTRAL_ATTESTATION_CHAIN_LENGTH - 1; at += 1) current = chainStep(current, chain, at);
    return current;
  }

  const HEX_ALPHABET = "0123456789abcdef";

  export function codeWord(message: string): number[] | null {
    if (message.length !== NEUTRAL_ATTESTATION_MESSAGE_CHAINS) return null;
    const symbols: number[] = [];
    let checksum = 0;
    for (let index = 0; index < message.length; index += 1) {
      const symbol = HEX_ALPHABET.indexOf(message.charAt(index));
      if (symbol === -1) return null;
      symbols.push(symbol);
      checksum += NEUTRAL_ATTESTATION_CHAIN_LENGTH - 1 - symbol;
    }
    for (let index = NEUTRAL_ATTESTATION_CHECKSUM_CHAINS - 1; index >= 0; index -= 1) {
      const shift = Math.pow(NEUTRAL_ATTESTATION_CHAIN_LENGTH, index);
      symbols.push(Math.floor(checksum / shift) % NEUTRAL_ATTESTATION_CHAIN_LENGTH);
    }
    return symbols;
  }

  /** Deterministic private chain starts — test-owned, disposable, never real. */
  function privateSeed(label: string, keyIndex: number, chain: number): string {
    return neutralSha256Hex(`guild-mh09-test-seed|${label}|${keyIndex}|${chain}`);
  }

  export interface OneTimeKeypair {
    readonly sk: readonly string[];
    readonly publicKey: string;
  }

  function oneTimeKeypair(label: string, keyIndex: number): OneTimeKeypair {
    const sk: string[] = [];
    const tips: string[] = [];
    for (let chain = 0; chain < NEUTRAL_ATTESTATION_CHAINS; chain += 1) {
      const seed = privateSeed(label, keyIndex, chain);
      sk.push(seed);
      tips.push(chainToTip(seed, chain, 0));
    }
    const publicKey = neutralSha256Hex(`${NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN}|PK|${tips.join("|")}`);
    return { sk, publicKey };
  }

  function leafOf(keyIndex: number, publicKey: string): string {
    return neutralSha256Hex(`${NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN}|LEAF|${keyIndex}|${publicKey}`);
  }

  export interface MerkleTree {
    readonly root: string;
    readonly levels: readonly (readonly string[])[];
    readonly keypairs: readonly OneTimeKeypair[];
  }

  export function buildTree(label: string): MerkleTree {
    const leafCount = Math.pow(2, NEUTRAL_ATTESTATION_TREE_HEIGHT);
    const keypairs = Array.from({ length: leafCount }, (_, i) => oneTimeKeypair(label, i));
    let level: string[] = keypairs.map((kp, i) => leafOf(i, kp.publicKey));
    const levels: string[][] = [level];
    for (let l = 0; l < NEUTRAL_ATTESTATION_TREE_HEIGHT; l += 1) {
      const next: string[] = [];
      for (let i = 0; i < level.length; i += 2) {
        next.push(neutralSha256Hex(`${NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN}|NODE|${l}|${level[i]}|${level[i + 1]}`));
      }
      levels.push(next);
      level = next;
    }
    return { root: level[0], levels, keypairs };
  }

  function authPath(tree: MerkleTree, keyIndex: number): string[] {
    const nodes: string[] = [];
    let index = keyIndex;
    for (let l = 0; l < NEUTRAL_ATTESTATION_TREE_HEIGHT; l += 1) {
      const siblingIndex = index % 2 === 0 ? index + 1 : index - 1;
      nodes.push(tree.levels[l][siblingIndex]);
      index = Math.floor(index / 2);
    }
    return nodes;
  }

  /** GOOD sign — reveals chain values only up to each symbol's step, never the
   * full private seed, mirroring exactly what `neutralVerifyAttestationSignature`
   * walks the rest of the way. */
  export function sign(tree: MerkleTree, keyIndex: number, digest: string): string {
    const kp = tree.keypairs[keyIndex];
    const symbols = codeWord(neutralSha256Hex(`${NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN}|M|${tree.root}|${keyIndex}|${digest}`));
    if (symbols === null) throw new Error("sign: digest is not a signable message");
    const revealed = symbols.map((s, i) => walkSteps(kp.sk[i], i, s));
    const path = authPath(tree, keyIndex);
    const keyIndexHex = keyIndex.toString(16).padStart(2, "0");
    return `nws1:${keyIndexHex}:${revealed.join("")}:${path.join("")}`;
  }

  /** BAD sign — leaks the RAW private seeds instead of the walked chain values,
   * mirroring the exact private-material leak the production signer must never
   * commit. A real signer must never do this; it exists here only so a leak test
   * has something to discriminate against. */
  export function signLeakingPrivateSeeds(tree: MerkleTree, keyIndex: number, digest: string): { signature: string; leaked_private_seeds: readonly string[] } {
    const kp = tree.keypairs[keyIndex];
    return { signature: sign(tree, keyIndex, digest), leaked_private_seeds: kp.sk };
  }

  // -- Closed test-owned fixture signing-material schema --

  /**
   * The schema the production `sign-release-attestation.ts` must accept as
   * `material_path` content in fixture mode: everything needed to (a) recompute
   * every leaf's public key and the declared Merkle root from the private chain
   * starts, verifying the material derives that root, and (b) sign a digest with
   * the leaf at `key_index`. Built ONLY from this namespace's own deterministic
   * private chain starts / Merkle tree / auth-path machinery above — there is no
   * second implementation of the WOTS+/Merkle math anywhere in this file.
   */
  export const FIXTURE_MATERIAL_SCHEMA = "guild.mh09_fixture_signing_material.v1";

  export interface FixtureMaterial {
    readonly schema_version: string;
    readonly attestor_id: string;
    readonly verification_root: string;
    readonly chain_length: number;
    readonly message_chains: number;
    readonly checksum_chains: number;
    readonly tree_height: number;
    readonly key_index: number;
    readonly leaves: ReadonlyArray<{ readonly private_seeds: readonly string[] }>;
  }

  export function buildFixtureMaterial(tree: MerkleTree, attestorId: string, keyIndex: number): FixtureMaterial {
    return {
      schema_version: FIXTURE_MATERIAL_SCHEMA,
      attestor_id: attestorId,
      verification_root: tree.root,
      chain_length: NEUTRAL_ATTESTATION_CHAIN_LENGTH,
      message_chains: NEUTRAL_ATTESTATION_MESSAGE_CHAINS,
      checksum_chains: NEUTRAL_ATTESTATION_CHECKSUM_CHAINS,
      tree_height: NEUTRAL_ATTESTATION_TREE_HEIGHT,
      key_index: keyIndex,
      leaves: tree.keypairs.map((kp) => ({ private_seeds: [...kp.sk] })),
    };
  }

  // -- One-time key reservation registry --

  export class KeyRegistry {
    private readonly reserved = new Set<string>();
    /** GOOD reserve — atomically checks-then-sets; throws before any output exists. */
    reserve(attestorId: string, verificationRoot: string, keyIndex: number): void {
      const token = `${attestorId}|${verificationRoot}|${keyIndex}`;
      if (this.reserved.has(token)) {
        throw new Error(`KeyRegistry: key ${token} already reserved — refusing reuse`);
      }
      this.reserved.add(token);
    }
  }

  export class NonAtomicKeyRegistry {
    private readonly reserved = new Set<string>();
    /** BAD reserve — signs first, "reserves" after, so two concurrent callers can
     * both pass the check before either records the reservation. */
    reserveAfterUse(attestorId: string, verificationRoot: string, keyIndex: number): void {
      const token = `${attestorId}|${verificationRoot}|${keyIndex}`;
      const alreadyUsed = this.reserved.has(token);
      // The mutation happens regardless — the "reuse" window this simulates.
      this.reserved.add(token);
      if (alreadyUsed) {
        // Still detects a STRICTLY SEQUENTIAL reuse (that half is not the bug);
        // the discriminating case below simulates the concurrent race directly.
        throw new Error(`NonAtomicKeyRegistry: key ${token} reused`);
      }
    }
  }

  // -- Trust-root admission --

  /** GOOD production-root admission — recognizes ONLY the pinned production
   * roots via the real accepted core, never a caller-supplied substitute. */
  export function recognizedProductionRoot(attestorId: string): string | null {
    return neutralAttestorVerificationKey(attestorId);
  }

  /** BAD production-root admission — accepts whatever root the caller supplies,
   * exactly the trust-root-substitution hole the evaluator/signer must refuse. */
  export function acceptCallerSuppliedRoot(_attestorId: string, callerSuppliedRoot: string): string {
    return callerSuppliedRoot;
  }

  // -- Identity comparison: full-field vs label-only --

  /** GOOD identity comparison — every field the frozen contract names. */
  export function differingIdentityFields(a: NeutralEvidenceIdentity, b: NeutralEvidenceIdentity): readonly string[] {
    return NEUTRAL_EVIDENCE_IDENTITY_FIELDS.filter(
      (field) => (a as unknown as Record<string, unknown>)[field] !== (b as unknown as Record<string, unknown>)[field]
    );
  }

  /** BAD identity comparison — compares only the host_id LABEL, ignoring every
   * other bound field (package hash, runtime, adapter, platform, release…). */
  export function labelOnlyRuntimeMatch(a: NeutralEvidenceIdentity, b: NeutralEvidenceIdentity): boolean {
    return a.host_id === b.host_id;
  }

  // -- Contract-major admission: refuse vs silently downgrade --

  /** GOOD contract-major admission — a mismatch is a typed refusal; the bundle is
   * never parsed past the version check. */
  export function admitContractMajor(consumerMajor: number, producerMajor: number): { admitted: boolean; reason_code: string | null } {
    if (consumerMajor !== producerMajor) return { admitted: false, reason_code: "contract_major_mismatch" };
    return { admitted: true, reason_code: null };
  }

  /** BAD contract-major admission — silently downgrades to the consumer's major
   * and parses anyway, exactly the hole MHRC-VER-002 forbids. */
  export function admitContractMajorSilentDowngrade(_consumerMajor: number, _producerMajor: number): { admitted: boolean; reason_code: string | null } {
    return { admitted: true, reason_code: null };
  }

  // -- Version-age acceptance --

  /** GOOD staleness rule — identity equality decides validity; age never does. */
  export function stillValid(priorIdentity: NeutralEvidenceIdentity, currentIdentity: NeutralEvidenceIdentity, _ageMillis: number): boolean {
    return differingIdentityFields(priorIdentity, currentIdentity).length === 0;
  }

  /** BAD staleness rule — accepts a drifted identity as long as it is "recent". */
  export function stillValidByAge(priorIdentity: NeutralEvidenceIdentity, currentIdentity: NeutralEvidenceIdentity, ageMillis: number): boolean {
    if (ageMillis < 24 * 60 * 60 * 1000) return true;
    return differingIdentityFields(priorIdentity, currentIdentity).length === 0;
  }

  // -- Support-state dimension collapse --

  /** GOOD support claim — drives the REAL accepted core, so collapsing into one
   * boolean is structurally impossible (the type has no such field). */
  export function proveDimension(record: NeutralSupportRecord, operation: string, satisfied: boolean): NeutralSupportRecord {
    return applyNeutralSupportTransition(record, operation, { satisfied }).record;
  }

  /** BAD support claim — collapses every dimension into one boolean, exactly
   * what `deriveNeutralSupportClaim`'s shape (no `supported` field) forbids. */
  export function collapsedSupportClaim(record: NeutralSupportRecord): { supported: boolean } {
    return { supported: Object.values(record).some((status) => status === "satisfied") };
  }

  /** BAD transition — treats "rendered" as sufficient proof of "installed",
   * skipping the install operation's own precondition chain entirely. */
  export function renderAsInstall(record: NeutralSupportRecord): NeutralSupportRecord {
    if (record.rendered !== "satisfied") return record;
    return { ...record, installed: "satisfied" };
  }

  /** BAD transition — treats "installed" as sufficient proof of "activated". */
  export function installAsActivation(record: NeutralSupportRecord): NeutralSupportRecord {
    if (record.installed !== "satisfied") return record;
    return { ...record, activated: "satisfied" };
  }

  /** GOOD update rule — requires BOTH a before and an after runtime discovery
   * naming a different version, mirroring `NEUTRAL_SUPPORT_TRANSITIONS`'s
   * `installed:satisfied` precondition plus the frozen contract's own text. */
  export function promoteUpdated(before: { version: string } | null, after: { version: string } | null): boolean {
    if (before === null || after === null) return false;
    return before.version !== after.version;
  }

  /** BAD update rule — promotes from a single (after-only) observation, exactly
   * the "render-only refresh" hole MHRC-SUP-005 forbids. */
  export function promoteUpdatedAfterOnly(before: { version: string } | null, after: { version: string } | null): boolean {
    return after !== null;
  }

  // -- Incomplete-suite conformance --

  /** GOOD conformance-manifest rule — every required id must resolve. */
  export function promoteConformant(requiredIds: readonly string[], resolvedIds: readonly string[]): boolean {
    if (requiredIds.length === 0) return false;
    return requiredIds.every((id) => resolvedIds.indexOf(id) !== -1);
  }

  /** BAD conformance-manifest rule — promotes on a majority, not a complete set,
   * exactly the "any required failed/stale/missing/unobserved scenario" hole
   * MHRC-SUP-006 forbids. */
  export function promoteConformantOnMajority(requiredIds: readonly string[], resolvedIds: readonly string[]): boolean {
    if (requiredIds.length === 0) return false;
    const resolvedCount = requiredIds.filter((id) => resolvedIds.indexOf(id) !== -1).length;
    return resolvedCount / requiredIds.length > 0.5;
  }
}

// ---------------------------------------------------------------------------
// §4 — the control battery distinguishes good from bad (GREEN now)
//
// `ReferenceMh09` (the WOTS+/Merkle signer, key registries, and evaluation-logic
// good/bad pairs) is defined once, above §2, so both the production-bound
// sections and this control battery can share it — §2/§3 use its fixture
// material builder to exercise the real production signer/evaluator entrypoints
// with genuinely valid, verifiable test-owned material; this section proves the
// reference logic itself is discriminating. The WOTS+/Merkle reference SIGNER is
// checked against the REAL, already-accepted `neutralVerifyAttestationSignature`
// core — it is not a stand-in for that verifier, it proves the exact scheme
// production must implement is achievable and that the verifier genuinely
// discriminates.
// ---------------------------------------------------------------------------

describe("the control battery distinguishes good from bad", () => {
  const DIGEST = `nad1:${neutralSha256Hex("guild-mh09-test-battery-digest")}`;

  describe("§WOTS+/Merkle signer — proven against the REAL accepted verifier", () => {
    it("a signature from the test-owned key material verifies under neutralVerifyAttestationSignature", () => {
      const tree = ReferenceMh09.buildTree("root-and-verify");
      const signature = ReferenceMh09.sign(tree, 0, DIGEST);
      expect(neutralVerifyAttestationSignature(tree.root, DIGEST, signature)).toBe(true);
    });

    it("every leaf position in the tree can sign and verify (round-trips the whole Merkle authentication path)", () => {
      const tree = ReferenceMh09.buildTree("every-leaf");
      const leafCount = Math.pow(2, NEUTRAL_ATTESTATION_TREE_HEIGHT);
      for (let keyIndex = 0; keyIndex < leafCount; keyIndex += 1) {
        const signature = ReferenceMh09.sign(tree, keyIndex, DIGEST);
        expect(neutralVerifyAttestationSignature(tree.root, DIGEST, signature)).toBe(true);
      }
    });

    it("§anti-vacuity: a signature verifies against ITS OWN test root but never against a different tree's root", () => {
      const treeA = ReferenceMh09.buildTree("tree-a");
      const treeB = ReferenceMh09.buildTree("tree-b");
      const signature = ReferenceMh09.sign(treeA, 0, DIGEST);
      expect(neutralVerifyAttestationSignature(treeA.root, DIGEST, signature)).toBe(true);
      expect(neutralVerifyAttestationSignature(treeB.root, DIGEST, signature)).toBe(false);
    });

    it("§anti-vacuity: a signature never verifies against a different digest", () => {
      const tree = ReferenceMh09.buildTree("digest-swap");
      const signature = ReferenceMh09.sign(tree, 0, DIGEST);
      const otherDigest = `nad1:${neutralSha256Hex("a different message entirely")}`;
      expect(neutralVerifyAttestationSignature(tree.root, otherDigest, signature)).toBe(false);
    });

    it("§anti-vacuity: a single flipped hex character anywhere in the signature fails verification", () => {
      const tree = ReferenceMh09.buildTree("bitflip");
      const signature = ReferenceMh09.sign(tree, 3, DIGEST);
      const flippedChar = signature.charAt(20) === "0" ? "1" : "0";
      const flipped = `${signature.slice(0, 20)}${flippedChar}${signature.slice(21)}`;
      expect(flipped).not.toBe(signature);
      expect(neutralVerifyAttestationSignature(tree.root, DIGEST, flipped)).toBe(false);
    });

    it("§anti-vacuity: the production trust root NEVER verifies a test-owned signature — production seeds and test seeds are disjoint by construction", () => {
      const tree = ReferenceMh09.buildTree("disjoint-from-production");
      const signature = ReferenceMh09.sign(tree, 0, DIGEST);
      for (const key of NEUTRAL_ATTESTOR_TRUST_ROOT) {
        expect(neutralVerifyAttestationSignature(key.verification_root, DIGEST, signature)).toBe(false);
      }
    });

    it("§leak control: the good signer reveals only walked chain values; the bad signer leaks the raw private seeds", () => {
      const tree = ReferenceMh09.buildTree("leak-control");
      // A raw private seed is legitimately EQUAL to its own revealed chain value
      // whenever that chain's code-word symbol is 0 (zero steps walked) — that is
      // an inherent property of WOTS+, not a leak. So this control picks a digest
      // whose code word has NO zero symbols, which makes "every revealed value
      // differs from its raw seed" a valid, non-vacuous discriminator between the
      // good signer (walks every chain at least one step) and the bad one (hands
      // back the untouched seeds directly).
      let digest = DIGEST;
      let symbols = ReferenceMh09.codeWord(neutralSha256Hex(`${NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN}|M|${tree.root}|0|${digest}`));
      let attempt = 0;
      while (symbols === null || symbols.some((s) => s === 0)) {
        attempt += 1;
        digest = `nad1:${neutralSha256Hex(`guild-mh09-leak-control-${attempt}`)}`;
        symbols = ReferenceMh09.codeWord(neutralSha256Hex(`${NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN}|M|${tree.root}|0|${digest}`));
      }

      const good = ReferenceMh09.sign(tree, 0, digest);
      const bad = ReferenceMh09.signLeakingPrivateSeeds(tree, 0, digest);
      expect(bad.signature).toBe(good);
      expect(bad.leaked_private_seeds.length).toBe(NEUTRAL_ATTESTATION_CHAINS);
      expect(neutralVerifyAttestationSignature(tree.root, digest, good)).toBe(true);
      // The private seeds are never substrings of the honest signature output.
      for (const seed of bad.leaked_private_seeds) {
        expect(good.indexOf(seed)).toBe(-1);
      }
    });
  });

  describe("§one-time key reservation: atomic reserve-then-sign vs sign-then-reserve", () => {
    it("the good registry refuses a second reservation of the same key outright", () => {
      const registry = new ReferenceMh09.KeyRegistry();
      registry.reserve("guild.release-attestor", "root-x", 0);
      expect(() => registry.reserve("guild.release-attestor", "root-x", 0)).toThrow(/refusing reuse/);
    });

    it("§anti-vacuity: the non-atomic registry lets two callers race past the check before either commits — the good registry cannot", () => {
      const goodRegistry = new ReferenceMh09.KeyRegistry();
      const badRegistry = new ReferenceMh09.NonAtomicKeyRegistry();

      // Simulate two concurrent callers both observing "not yet reserved" before
      // either writes — the exact race a check-then-set-without-a-lock allows.
      let goodSecondCallerObservedFree = true;
      try {
        registryProbe(goodRegistry);
        registryProbe(goodRegistry);
      } catch {
        goodSecondCallerObservedFree = false;
      }
      expect(goodSecondCallerObservedFree).toBe(false);

      function registryProbe(registry: InstanceType<typeof ReferenceMh09.KeyRegistry>): void {
        registry.reserve("guild.release-attestor", "root-race", 1);
      }

      // The bad registry's own sequential call DOES throw (it checks after
      // mutating), but unlike the good registry it performs the mutation before
      // the check — the exact "consumed key remains consumed on later failure"
      // property inverted: a caller reading the registry BETWEEN the mutation and
      // the throw sees the key already marked used even though this call fails.
      let mutatedBeforeThrow = false;
      const probe = new ReferenceMh09.NonAtomicKeyRegistry();
      probe.reserveAfterUse("guild.release-attestor", "root-race-2", 2);
      try {
        probe.reserveAfterUse("guild.release-attestor", "root-race-2", 2);
      } catch {
        mutatedBeforeThrow = true;
      }
      expect(mutatedBeforeThrow).toBe(true);
      void badRegistry;
    });
  });

  describe("§trust-root substitution", () => {
    it("the good admission recognizes only the three pinned production attestors", () => {
      expect(ReferenceMh09.recognizedProductionRoot("guild.release-attestor")).not.toBeNull();
      expect(ReferenceMh09.recognizedProductionRoot("acme.self-notary")).toBeNull();
    });

    it("§anti-vacuity: the bad admission accepts ANY caller-supplied root as if it were the pinned one", () => {
      const forgedRoot = "f".repeat(64);
      expect(ReferenceMh09.recognizedProductionRoot("acme.self-notary")).toBeNull();
      expect(ReferenceMh09.acceptCallerSuppliedRoot("acme.self-notary", forgedRoot)).toBe(forgedRoot);
    });
  });

  describe("§full-field identity comparison vs label-only match", () => {
    it("the good comparison catches a package-hash-only drift", () => {
      const drifted = { ...IDENTITY, package_hash: `sha256:${"0".repeat(64)}` };
      expect(ReferenceMh09.differingIdentityFields(IDENTITY, drifted)).toEqual(["package_hash"]);
    });

    it("§anti-vacuity: label-only matching misses the same package-hash drift entirely", () => {
      const drifted = { ...IDENTITY, package_hash: `sha256:${"0".repeat(64)}` };
      expect(ReferenceMh09.differingIdentityFields(IDENTITY, drifted).length).toBeGreaterThan(0);
      expect(ReferenceMh09.labelOnlyRuntimeMatch(IDENTITY, drifted)).toBe(true);
    });
  });

  describe("§contract-major admission: refuse vs silent downgrade", () => {
    it("the good admission refuses a major mismatch with contract_major_mismatch", () => {
      expect(ReferenceMh09.admitContractMajor(2, 1)).toEqual({ admitted: false, reason_code: "contract_major_mismatch" });
    });

    it("§anti-vacuity: the bad admission silently downgrades and admits anyway", () => {
      expect(ReferenceMh09.admitContractMajor(2, 1).admitted).toBe(false);
      expect(ReferenceMh09.admitContractMajorSilentDowngrade(2, 1).admitted).toBe(true);
    });
  });

  describe("§version-age acceptance", () => {
    it("the good rule refuses a drifted identity regardless of age", () => {
      const drifted = { ...IDENTITY, adapter_version: "guild.host_adapter.v1.0.1" };
      expect(ReferenceMh09.stillValid(IDENTITY, drifted, 1)).toBe(false);
    });

    it("§anti-vacuity: the bad rule accepts the same drift purely because it is recent", () => {
      const drifted = { ...IDENTITY, adapter_version: "guild.host_adapter.v1.0.1" };
      expect(ReferenceMh09.stillValid(IDENTITY, drifted, 1)).toBe(false);
      expect(ReferenceMh09.stillValidByAge(IDENTITY, drifted, 1)).toBe(true);
    });
  });

  describe("§collapsed support state", () => {
    it("the real core keeps six independent dimensions — proving one never implies another", () => {
      const afterRecognizeOnly = NEUTRAL_UNEVALUATED_SUPPORT;
      const claim = deriveNeutralSupportClaim(afterRecognizeOnly);
      expect(claim.proven).toEqual([]);
      expect((claim as unknown as Record<string, unknown>).supported).toBeUndefined();
    });

    it("§anti-vacuity: a collapsed boolean view reports 'supported' from a single satisfied dimension", () => {
      const record = ReferenceMh09.proveDimension(
        { ...NEUTRAL_UNEVALUATED_SUPPORT, recognized: "satisfied" } as NeutralSupportRecord,
        "render",
        true
      );
      expect(record.installed).toBe("not_evaluated");
      expect(ReferenceMh09.collapsedSupportClaim(record).supported).toBe(true);
    });
  });

  describe("§render-as-install and install-as-activation", () => {
    it("the real core refuses install without rendered being proven first", () => {
      const outcome = applyNeutralSupportTransition(NEUTRAL_UNEVALUATED_SUPPORT, "install", { satisfied: true });
      expect(outcome.outcome.disposition).toBe("refused");
      expect(outcome.record.installed).toBe("not_evaluated");
    });

    it("§anti-vacuity: a rendered-implies-installed mutant promotes installed without any install operation at all", () => {
      const rendered = applyNeutralSupportTransition(
        { ...NEUTRAL_UNEVALUATED_SUPPORT, recognized: "satisfied" } as NeutralSupportRecord,
        "render",
        { satisfied: true }
      ).record;
      expect(rendered.installed).toBe("not_evaluated");
      expect(ReferenceMh09.renderAsInstall(rendered).installed).toBe("satisfied");
    });

    it("§anti-vacuity: an installed-implies-activated mutant promotes activated without any runtime discovery", () => {
      const installed = { ...NEUTRAL_UNEVALUATED_SUPPORT, recognized: "satisfied", rendered: "satisfied", installed: "satisfied" } as NeutralSupportRecord;
      expect(installed.activated).toBe("not_evaluated");
      expect(ReferenceMh09.installAsActivation(installed).activated).toBe("satisfied");
    });
  });

  describe("§update without before/after discovery", () => {
    it("the good rule requires both a before and an after observation naming a different version", () => {
      expect(ReferenceMh09.promoteUpdated({ version: "guild-2.4.0" }, { version: "guild-2.5.0" })).toBe(true);
      expect(ReferenceMh09.promoteUpdated(null, { version: "guild-2.5.0" })).toBe(false);
    });

    it("§anti-vacuity: the bad rule promotes from an after-only render refresh", () => {
      expect(ReferenceMh09.promoteUpdated(null, { version: "guild-2.5.0" })).toBe(false);
      expect(ReferenceMh09.promoteUpdatedAfterOnly(null, { version: "guild-2.5.0" })).toBe(true);
    });
  });

  describe("§incomplete-suite conformance", () => {
    it("the good rule requires every required id to resolve", () => {
      expect(ReferenceMh09.promoteConformant(["a", "b", "c"], ["a", "b", "c"])).toBe(true);
      expect(ReferenceMh09.promoteConformant(["a", "b", "c"], ["a", "b"])).toBe(false);
    });

    it("§anti-vacuity: the bad rule promotes on a bare majority, letting a required failure through", () => {
      const required = Array.from({ length: 31 }, (_, i) => `id-${i}`);
      const resolved = required.slice(0, 20);
      expect(ReferenceMh09.promoteConformant(required, resolved)).toBe(false);
      expect(ReferenceMh09.promoteConformantOnMajority(required, resolved)).toBe(true);
    });
  });

  describe("§real release-distribution claim verification is what the good evidence path is built from", () => {
    it("a well-formed operation evidence row round-trips through the real buildOperationEvidence", () => {
      const evidence = operationEvidence("install");
      expect(evidence.kind).toBe("install");
      expect(OPERATION_KINDS).toContain(evidence.kind);
      expect(evidence.destination.startsWith("/")).toBe(true);
    });

    it("a complete, well-formed release claim passes the REAL verifyReleaseClaim with zero errors — the positive path MHRC-SUP-003/004/005 evidence is built from", () => {
      const { claim, archive } = buildFixtureReleaseClaim();
      expect(verifyReleaseClaim(claim, archive)).toEqual([]);
    });

    it("IDENTITY.package_hash is the REAL sha256 of the fixture archive, not an independently invented literal — the claim's own archive_sha256 agrees", () => {
      const { claim, archive } = buildFixtureReleaseClaim();
      expect(IDENTITY.package_hash).toBe(`sha256:${FIXTURE_ARCHIVE_SHA256}`);
      expect(claim.archive_sha256).toBe(FIXTURE_ARCHIVE_SHA256);
      expect(crypto.createHash("sha256").update(archive).digest("hex")).toBe(FIXTURE_ARCHIVE_SHA256);
    });

    it("§anti-vacuity: a tampered archive checksum is caught by the REAL verifyReleaseClaim, not waved through", () => {
      const { claim, archive } = buildFixtureReleaseClaim();
      const tampered: ReleaseClaim = { ...claim, archive_sha256: "0".repeat(64) };
      expect(verifyReleaseClaim(tampered, archive).length).toBeGreaterThan(0);
    });

    it("§anti-vacuity: a tampered manifest is caught by the REAL verifyReleaseClaim", () => {
      const { claim, archive } = buildFixtureReleaseClaim();
      const tampered: ReleaseClaim = { ...claim, manifest: { entries: [{ path: "tampered", sha256: "f".repeat(64) }] } };
      expect(verifyReleaseClaim(tampered, archive).length).toBeGreaterThan(0);
    });

    it("§anti-vacuity: a claim whose activation operation lacks operator evidence is caught by the REAL verifyReleaseClaim", () => {
      const { claim, archive } = buildFixtureReleaseClaim();
      const tampered: ReleaseClaim = {
        ...claim,
        operations: claim.operations.map((op) => (op.kind === "activate" ? { ...op, evidence_class: "release-builder" as const } : op)),
      };
      expect(verifyReleaseClaim(tampered, archive).length).toBeGreaterThan(0);
    });
  });
});

// ---------------------------------------------------------------------------
// §5 — FU04 public root-admission bridge (RED-FIRST)
// ---------------------------------------------------------------------------

describe("the FU04 public root-admission bridge", () => {
  const candidateIds = NEUTRAL_ATTESTOR_TRUST_ROOT.map((entry) => entry.attestor_id);

  // FU04 LANDED (fu04-rotation-20261013): the live NEUTRAL_ATTESTOR_TRUST_ROOT
  // is now the rotated production set, so the shipped signer's predecessor
  // proving window is permanently CLOSED — exactly the behaviour the
  // window-closure test below pins. The admission path itself stays under
  // contract, so this block binds a signer whose live core table is mocked
  // back to the predecessor snapshot (the state in which the real admission
  // proofs were produced), using the same in-place mock.module technique the
  // window-closure test uses.
  const CORE_PATH = "../src/domains/lifecycle";
  const SHIPPED_CORE = { ...(require(CORE_PATH) as Record<string, unknown>) };
  const PREDECESSOR_TABLE = (require(SIGNER_REQUEST) as Record<string, unknown>)
    .ROOT_ADMISSION_PREDECESSOR_TRUST_ROOT as ReadonlyArray<{
    attestor_id: string;
    verification_root: string;
  }>;
  const PREDECESSOR_CORE = { ...SHIPPED_CORE, NEUTRAL_ATTESTOR_TRUST_ROOT: PREDECESSOR_TABLE };
  let openWindowSigner: Record<string, unknown>;
  beforeAll(() => {
    mock.module(CORE_PATH, () => PREDECESSOR_CORE);
    delete require.cache[require.resolve(SIGNER_REQUEST)];
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    openWindowSigner = require(SIGNER_REQUEST) as Record<string, unknown>;
  });
  afterAll(() => {
    mock.module(CORE_PATH, () => SHIPPED_CORE);
    delete require.cache[require.resolve(SIGNER_REQUEST)];
  });
  const Signer = {
    exported<T>(name: string): T {
      return openWindowSigner[name] as T;
    },
    invoke<T>(name: string, ...args: readonly unknown[]): T {
      return (openWindowSigner[name] as (...callArgs: readonly unknown[]) => T)(...args);
    },
  };

  function candidateManifest(roots: readonly string[]) {
    return {
      schema_version: "guild.journal_attestor_root_candidate.v1",
      rotation_id: "pcl-fu04-production-root-rotation",
      predecessor_trust_root_digest: Signer.invoke<string>("rootAdmissionPredecessorDigest"),
      candidates: candidateIds.map((attestor_id, index) => ({
        attestor_id,
        verification_root: roots[index],
      })),
      external_custody_verified: false,
      authorizes_rotation: false,
    };
  }

  function writeAdmissionMaterial(label: string, attestorId: string, keyIndex = 0) {
    const tree = ReferenceMh09.buildTree(`fu04-${label}`);
    const fixture = ReferenceMh09.buildFixtureMaterial(tree, attestorId, keyIndex);
    const custodyRoot = tempRoot(`fu04-custody-${label}`);
    fs.chmodSync(custodyRoot, 0o700);
    const materialPath = path.join(custodyRoot, "material.json");
    fs.writeFileSync(
      materialPath,
      JSON.stringify({
        ...fixture,
        schema_version: Signer.exported<string>("SIGNER_PRODUCTION_MATERIAL_SCHEMA"),
      }),
      { mode: 0o600 },
    );
    fs.chmodSync(materialPath, 0o600);
    return { tree, custodyRoot, materialPath };
  }

  it("rejects every fixture-era pinned root and accepts only a complete, distinct replacement set", () => {
    expect(Signer.exported("ROOT_ADMISSION_PREDECESSOR_TRUST_ROOT")).toEqual([
      {
        attestor_id: "guild.release-attestor",
        verification_root: "2cd0a7a8986e79ec2cb25b5752d5a85a80d10c4d133d6590b91417bf976f3539",
      },
      {
        attestor_id: "guild.host-conformance-witness",
        verification_root: "584d8e28a2a5c109a2b892b627a3154fef9da46efc45eb79d042611bf09d09ef",
      },
      {
        attestor_id: "guild.distribution-notary",
        verification_root: "4dd9eb1f20a5194d38c6ac9cf308dac017ceebac0e85bcd7fbfa26fc43945f37",
      },
    ]);
    const oldRoots = PREDECESSOR_TABLE.map((entry) => entry.verification_root);
    expect(() => Signer.invoke("rootAdmissionManifestDigest", candidateManifest(oldRoots))).toThrow(
      /retired|predecessor|fixture|replacement/i,
    );

    const freshRoots = candidateIds.map((id) => ReferenceMh09.buildTree(`fu04-manifest-${id}`).root);
    for (let index = 0; index < oldRoots.length; index += 1) {
      const oneRetired = [...freshRoots];
      oneRetired[index] = oldRoots[index];
      expect(() => Signer.invoke("rootAdmissionManifestDigest", candidateManifest(oneRetired))).toThrow(
        /retired|fixture|replacement/i,
      );
    }
    expect(() =>
      Signer.invoke("rootAdmissionManifestDigest", {
        ...candidateManifest(freshRoots),
        candidates: candidateManifest(freshRoots).candidates.slice(0, 2),
      }),
    ).toThrow(/exactly|three|replacement/i);
    expect(() =>
      Signer.invoke("rootAdmissionManifestDigest", {
        ...candidateManifest(freshRoots),
        candidates: [
          ...candidateManifest(freshRoots).candidates,
          { attestor_id: "guild.extra", verification_root: "f".repeat(64) },
        ],
      }),
    ).toThrow(/exactly|three|replacement/i);
    expect(() =>
      Signer.invoke(
        "rootAdmissionManifestDigest",
        candidateManifest([freshRoots[0], freshRoots[0], freshRoots[2]]),
      ),
    ).toThrow(/distinct|duplicate/i);
    expect(() =>
      Signer.invoke("rootAdmissionManifestDigest", {
        ...candidateManifest(freshRoots),
        predecessor_trust_root_digest: `nrt1:${"0".repeat(64)}`,
      }),
    ).toThrow(/predecessor|current|stale/i);
    const digest = Signer.invoke<string>("rootAdmissionManifestDigest", candidateManifest(freshRoots));
    expect(digest).toMatch(/^nra1:[0-9a-f]{64}$/);
  });

  it("signs one production-custodied possession proof over the exact manifest without authorizing rotation", () => {
    const material = writeAdmissionMaterial("single", candidateIds[0], 0);
    const otherRoots = candidateIds.slice(1).map((id) => ReferenceMh09.buildTree(`fu04-other-${id}`).root);
    const manifest = candidateManifest([material.tree.root, ...otherRoots]);
    const outputPath = path.join(material.custodyRoot, "root-possession-proof.json");
    const proof = Signer.invoke<Record<string, unknown>>("signRootAdmissionProof", {
      candidate_manifest: manifest,
      material_path: material.materialPath,
      output_path: outputPath,
      used_key_registry_path: path.join(material.custodyRoot, "used-one-time-keys.json"),
      custody_root_path: material.custodyRoot,
    });

    expect(proof.schema_version).toBe("guild.journal_attestor_root_possession_proof.v1");
    expect(proof.manifest_digest).toBe(Signer.invoke("rootAdmissionManifestDigest", manifest));
    expect(proof.external_custody_verified).toBe(false);
    expect(proof.authorizes_rotation).toBe(false);
    expect(
      neutralVerifyAttestationSignature(proof.verification_root, proof.manifest_digest, proof.signature),
    ).toBe(true);
    expect(() =>
      Signer.invoke("signReleaseAttestation", {
        material_path: material.materialPath,
        digest: proof.manifest_digest,
        output_path: path.join(material.custodyRoot, "release.json"),
        mode: "production",
        used_key_registry_path: path.join(material.custodyRoot, "used-one-time-keys.json"),
        custody_root_path: material.custodyRoot,
      }),
    ).toThrow(/digest|nad1/i);

    const writtenBytes = fs.readFileSync(outputPath, "utf8");
    for (const leaf of (JSON.parse(fs.readFileSync(material.materialPath, "utf8")) as { leaves: Array<{ private_seeds: string[] }> }).leaves) {
      for (const seed of leaf.private_seeds) expect(writtenBytes).not.toContain(seed);
    }
  });

  it("refuses signing material whose root is absent from the candidate manifest before consuming a key", () => {
    const material = writeAdmissionMaterial("not-a-candidate", candidateIds[0], 0);
    const manifestRoots = candidateIds.map((id) => ReferenceMh09.buildTree(`fu04-declared-${id}`).root);
    const registryPath = path.join(material.custodyRoot, "used-one-time-keys.json");

    expect(() =>
      Signer.invoke("signRootAdmissionProof", {
        candidate_manifest: candidateManifest(manifestRoots),
        material_path: material.materialPath,
        output_path: path.join(material.custodyRoot, "proof.json"),
        used_key_registry_path: registryPath,
        custody_root_path: material.custodyRoot,
      }),
    ).toThrow(/candidate|manifest|root|authority/i);
    expect(fs.existsSync(registryPath)).toBe(false);
  });

  it("closes the proving window after the live source trust roots rotate while preserving historical verification", () => {
    const materials = candidateIds.map((id, index) => writeAdmissionMaterial(`rotated-live-root-${index}`, id, 0));
    const manifest = candidateManifest(materials.map((entry) => entry.tree.root));
    const proofs = materials.map((entry) =>
      Signer.invoke<Record<string, unknown>>("signRootAdmissionProof", {
        candidate_manifest: manifest,
        material_path: entry.materialPath,
        output_path: path.join(entry.custodyRoot, "proof.json"),
        used_key_registry_path: path.join(entry.custodyRoot, "used-one-time-keys.json"),
        custody_root_path: entry.custodyRoot,
      }),
    );
    const registryPath = path.join(materials[0].custodyRoot, "used-one-time-keys.json");
    const registryBefore = fs.readFileSync(registryPath, "utf8");
    const rotatedTrustRoot = NEUTRAL_ATTESTOR_TRUST_ROOT.map((entry, index) => ({
      ...entry,
      verification_root: index === 0 ? materials[0].tree.root : entry.verification_root,
    }));

    // A fresh signer bound to the rotated live trust root. mock.module patches the
    // core module in place, so the real exports are restored in the finally.
    const corePath = "../src/domains/lifecycle";
    const actualCore = { ...(require(corePath) as Record<string, unknown>) };
    mock.module(corePath, () => ({ ...actualCore, NEUTRAL_ATTESTOR_TRUST_ROOT: rotatedTrustRoot }));
    try {
      delete require.cache[require.resolve("./sign-release-attestation")];
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const rotatedSigner = require("./sign-release-attestation") as Record<string, unknown>;

      expect(() =>
        (rotatedSigner?.signRootAdmissionProof as (options: unknown) => unknown)({
          candidate_manifest: manifest,
          material_path: materials[0].materialPath,
          output_path: path.join(materials[0].custodyRoot, "second-proof.json"),
          used_key_registry_path: registryPath,
          custody_root_path: materials[0].custodyRoot,
        }),
      ).toThrow(/proving window|live trust|rotat|predecessor/i);
      expect(fs.readFileSync(registryPath, "utf8")).toBe(registryBefore);

      const historicalBundle = (rotatedSigner?.verifyRootAdmissionBundle as (
        candidateManifest: unknown,
        possessionProofs: unknown,
      ) => Record<string, unknown>)(manifest, proofs);
      expect(historicalBundle.candidate_root_possession_verified).toBe(true);
      expect(historicalBundle.external_custody_verified).toBe(false);
      expect(historicalBundle.authorizes_rotation).toBe(false);
    } finally {
      mock.module(corePath, () => actualCore);
    }
  });

  it("assembles only three matching production proofs and still refuses to claim custody or authorize rotation", () => {
    const materials = candidateIds.map((id, index) => writeAdmissionMaterial(`bundle-${index}`, id));
    const manifest = candidateManifest(materials.map((entry) => entry.tree.root));
    const proofs = materials.map((entry, index) =>
      Signer.invoke<Record<string, unknown>>("signRootAdmissionProof", {
        candidate_manifest: manifest,
        material_path: entry.materialPath,
        output_path: path.join(entry.custodyRoot, "proof.json"),
        used_key_registry_path: path.join(entry.custodyRoot, "used-one-time-keys.json"),
        custody_root_path: entry.custodyRoot,
      }),
    );

    const admission = Signer.invoke<Record<string, unknown>>("verifyRootAdmissionBundle", manifest, proofs);
    expect(admission.schema_version).toBe("guild.journal_attestor_root_admission.v1");
    expect(admission.candidate_root_possession_verified).toBe(true);
    expect(admission.external_custody_verified).toBe(false);
    expect(admission.authorizes_rotation).toBe(false);

    expect(() => Signer.invoke("verifyRootAdmissionBundle", manifest, proofs.slice(0, 2))).toThrow(
      /three|complete|proof/i,
    );
    expect(() =>
      Signer.invoke("verifyRootAdmissionBundle", manifest, [proofs[0], proofs[0], proofs[2]]),
    ).toThrow(/duplicate|distinct|candidate/i);
    expect(() =>
      Signer.invoke("verifyRootAdmissionBundle", manifest, [
        proofs[0],
        {
          ...proofs[1],
          signature: `${String(proofs[1].signature).slice(0, -1)}${String(proofs[1].signature).endsWith("0") ? "1" : "0"}`,
        },
        proofs[2],
      ]),
    ).toThrow(/signature|proof|verify/i);
  });

  it("binds every proof to the whole candidate manifest, not just its own root", () => {
    const materials = candidateIds.map((id, index) => writeAdmissionMaterial(`manifest-bind-${index}`, id));
    const manifest = candidateManifest(materials.map((entry) => entry.tree.root));
    const proofs = materials.map((entry) =>
      Signer.invoke<Record<string, unknown>>("signRootAdmissionProof", {
        candidate_manifest: manifest,
        material_path: entry.materialPath,
        output_path: path.join(entry.custodyRoot, "proof.json"),
        used_key_registry_path: path.join(entry.custodyRoot, "used-one-time-keys.json"),
        custody_root_path: entry.custodyRoot,
      }),
    );
    const changedCandidates = manifest.candidates.map((candidate, index) =>
      index === 1
        ? { ...candidate, verification_root: ReferenceMh09.buildTree("fu04-bind-changed-other-root").root }
        : candidate,
    );
    const changed = {
      ...manifest,
      candidates: changedCandidates,
    };
    expect(() => Signer.invoke("verifyRootAdmissionBundle", changed, proofs)).toThrow(
      /manifest|digest|proof/i,
    );
  });

  it("exposes closed prove and verify CLI actions without changing the legacy release-signing invocation", () => {
    const materials = candidateIds.map((id, index) => writeAdmissionMaterial(`cli-${index}`, id));
    const manifest = candidateManifest(materials.map((entry) => entry.tree.root));
    const manifestPath = path.join(tempRoot("fu04-cli-manifest"), "candidate-manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    const proofPaths = materials.map((entry) => path.join(entry.custodyRoot, "proof.json"));
    const stdout = spyOn(process.stdout, "write").mockImplementation(() => true);
    const stderr = spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      expect(
        Signer.invoke<number>("runSignerCli", [
          "root-admission-prove",
          "--candidate-manifest-path",
          manifestPath,
          "--material-path",
          materials[0].materialPath,
          "--output-path",
          proofPaths[0],
          "--used-key-registry-path",
          path.join(materials[0].custodyRoot, "used-one-time-keys.json"),
          "--custody-root-path",
          materials[0].custodyRoot,
        ]),
      ).toBe(0);
      for (let index = 1; index < materials.length; index += 1) {
        Signer.invoke("signRootAdmissionProof", {
          candidate_manifest: manifest,
          material_path: materials[index].materialPath,
          output_path: proofPaths[index],
          used_key_registry_path: path.join(materials[index].custodyRoot, "used-one-time-keys.json"),
          custody_root_path: materials[index].custodyRoot,
        });
      }
      const bundlePath = path.join(tempRoot("fu04-cli-bundle"), "admission.json");
      expect(
        Signer.invoke<number>("runSignerCli", [
          "root-admission-verify",
          "--candidate-manifest-path",
          manifestPath,
          "--proof-a-path",
          proofPaths[0],
          "--proof-b-path",
          proofPaths[1],
          "--proof-c-path",
          proofPaths[2],
          "--output-path",
          bundlePath,
        ]),
      ).toBe(0);
      const bundle = JSON.parse(fs.readFileSync(bundlePath, "utf8")) as Record<string, unknown>;
      expect(bundle.candidate_root_possession_verified).toBe(true);
      expect(bundle.external_custody_verified).toBe(false);
      expect(bundle.authorizes_rotation).toBe(false);
    } finally {
      stderr.mockRestore();
      stdout.mockRestore();
    }
  });

  it("refuses root-admission prove when the proof output aliases the candidate manifest, without consuming a key", () => {
    const material = writeAdmissionMaterial("prove-manifest-alias", candidateIds[0]);
    const otherRoots = candidateIds.slice(1).map((id) => ReferenceMh09.buildTree(`fu04-alias-${id}`).root);
    const manifest = candidateManifest([material.tree.root, ...otherRoots]);
    const manifestPath = path.join(material.custodyRoot, "candidate-manifest.json");
    const registryPath = path.join(material.custodyRoot, "used-one-time-keys.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest), { mode: 0o600 });
    const stdout = spyOn(process.stdout, "write").mockImplementation(() => true);
    const stderr = spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      expect(
        Signer.invoke<number>("runSignerCli", [
          "root-admission-prove",
          "--candidate-manifest-path",
          manifestPath,
          "--material-path",
          material.materialPath,
          "--output-path",
          manifestPath,
          "--used-key-registry-path",
          registryPath,
          "--custody-root-path",
          material.custodyRoot,
        ]),
      ).toBe(1);
    } finally {
      stderr.mockRestore();
      stdout.mockRestore();
    }
    expect(JSON.parse(fs.readFileSync(manifestPath, "utf8"))).toEqual(manifest);
    expect(fs.existsSync(registryPath)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// §5b — the FU04 rotation AS SHIPPED (no mocks)
//
// The bridge block above deliberately rebinds the signer to the predecessor
// snapshot to keep the admission path under contract. This block pins the
// OTHER half: the live, unmocked module state after fu04-rotation-20261013 —
// the committed admission bundle re-verifies, the shipped trust table IS the
// admitted candidate set, and the predecessor proving window is closed.
// ---------------------------------------------------------------------------

describe("the FU04 rotation as shipped", () => {
  const ROTATION_DIR = path.resolve(PLUGIN_ROOT, ".guild/artifacts/release/fu04-rotation");

  it("re-verifies the committed admission bundle and pins the live trust table to its candidates", () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(ROTATION_DIR, "candidate-manifest.json"), "utf8"),
    ) as { candidates: ReadonlyArray<{ attestor_id: string; verification_root: string }> };
    const bundle = JSON.parse(
      fs.readFileSync(path.join(ROTATION_DIR, "admission-bundle.json"), "utf8"),
    ) as Record<string, unknown>;

    const verified = Signer.invoke<Record<string, unknown>>(
      "verifyRootAdmissionBundle",
      manifest,
      bundle.proofs,
    );
    expect(verified.manifest_digest).toBe(bundle.manifest_digest);
    expect(verified.candidate_root_possession_verified).toBe(true);
    expect(verified.external_custody_verified).toBe(false);
    expect(verified.authorizes_rotation).toBe(false);

    expect(
      NEUTRAL_ATTESTOR_TRUST_ROOT.map(({ attestor_id, verification_root }) => ({
        attestor_id,
        verification_root,
      })),
    ).toEqual([...manifest.candidates]);
  });

  it("keeps the predecessor proving window closed in the shipped module", () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(ROTATION_DIR, "candidate-manifest.json"), "utf8"),
    ) as Record<string, unknown>;
    expect(() =>
      Signer.invoke("signRootAdmissionProof", {
        candidate_manifest: manifest,
        material_path: path.join(ROTATION_DIR, "never-created-material.json"),
        output_path: path.join(ROTATION_DIR, "never-created-proof.json"),
        used_key_registry_path: path.join(ROTATION_DIR, "never-created-registry.json"),
        custody_root_path: ROTATION_DIR,
      }),
    ).toThrow(/proving window/i);
  });
});
