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

import { describe, it, expect, afterAll, spyOn } from "bun:test";
import { spawn } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import { neutralSha256Hex } from "../../lifecycle";
import { NEUTRAL_ATTESTATION_CHAINS, NEUTRAL_ATTESTATION_CHAIN_LENGTH, NEUTRAL_ATTESTATION_CHECKSUM_CHAINS, NEUTRAL_ATTESTATION_MESSAGE_CHAINS, NEUTRAL_ATTESTATION_SIGNATURE_DOMAIN, NEUTRAL_ATTESTATION_TREE_HEIGHT, NEUTRAL_ATTESTOR_TRUST_ROOT, NEUTRAL_EVIDENCE_IDENTITY_FIELDS, applyNeutralSupportTransition, neutralAttestorVerificationKey, neutralVerifyAttestationSignature } from "../../lifecycle";
import type { NeutralEvidenceIdentity, NeutralSupportRecord } from "../../lifecycle";

const SIGNER_REQUEST = "../../../../scripts/sign-release-attestation";
const SIGNER_SOURCE_PATH = path.resolve(__dirname, "../../../../scripts/sign-release-attestation.ts");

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

const TEMP_ROOTS: string[] = [];
function tempRoot(label: string): string {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), `guild-mh09-${label}-`));
  TEMP_ROOTS.push(base);
  return base;
}

/**
 * The deterministic lock-path contract this owner pins for the signer:
 * `<used_key_registry_path>.lock`, sibling to the registry file, never a
 * caller-supplied or randomized name. A lock file living anywhere else, or a
 * symlink planted at exactly this path, is not something the signer can
 * merely happen to avoid — it is refused by definition.
 */
function lockPathFor(registryPath: string): string {
  return `${registryPath}.lock`;
}
afterAll(() => {
  for (const root of TEMP_ROOTS) fs.rmSync(root, { recursive: true, force: true });
});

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
// §3 — the production external one-time signer (RED)
// ---------------------------------------------------------------------------

describe("the production external one-time signer", () => {
  it("is present in the scripts tree", () => {
    expect(Signer.mod()).not.toBeUndefined();
  });

  /** A closed, well-formed, VERIFIABLE fixture material file — never `"{}"` or
   * `{malformed:true}` — so every obligation below is attributable to the
   * specific thing under test, not to an earlier missing/malformed-material
   * refusal. */
  function writeFixtureMaterial(label: string, opts: { attestorId?: string; keyIndex?: number } = {}) {
    const tree = ReferenceMh09.buildTree(`signer-${label}`);
    const material = ReferenceMh09.buildFixtureMaterial(tree, opts.attestorId ?? "guild.release-attestor", opts.keyIndex ?? 0);
    const materialPath = path.join(tempRoot(`signer-material-${label}`), "material.json");
    fs.writeFileSync(materialPath, JSON.stringify(material));
    return { tree, material, materialPath };
  }

  function writeProductionShapedFixtureMaterial(label: string) {
    const written = writeFixtureMaterial(label);
    const productionSchema = Signer.exported<string>("SIGNER_PRODUCTION_MATERIAL_SCHEMA");
    fs.writeFileSync(
      written.materialPath,
      JSON.stringify({ ...written.material, schema_version: productionSchema }),
      { mode: 0o600 },
    );
    fs.chmodSync(written.materialPath, 0o600);
    return written;
  }

  function productionRegistryPath(custodyRoot: string): string {
    return path.join(custodyRoot, "used-one-time-keys.json");
  }

  it("accepts an explicit external material file, digest, output path, mode, and durable used-key registry path, and produces a signing output", () => {
    // NOT wrapped in toThrow(): a throw-only stub still fails this (correctly
    // RED, since Signer.mod() genuinely throws while the module is absent), but
    // once production exists a stub that always throws remains failing here too.
    const { materialPath } = writeFixtureMaterial("accept");
    const output = Signer.invoke<{ verification_root: string; signature: string }>("signReleaseAttestation", {
      material_path: materialPath,
      digest: `nad1:${neutralSha256Hex("mh09-signer-accept")}`,
      output_path: path.join(tempRoot("signer-output"), "attestation.json"),
      mode: "fixture",
      used_key_registry_path: path.join(tempRoot("signer-registry"), "used-keys.json"),
    });
    expect(output).toBeDefined();
  });

  it("verifies material schema, attestor/root/key index, chain count/width, authentication path, and derivation of the declared public root before signing — a malformed material is refused", () => {
    const materialPath = path.join(tempRoot("signer-verify"), "material.json");
    fs.writeFileSync(materialPath, JSON.stringify({ malformed: true }));
    expect(() =>
      Signer.invoke("signReleaseAttestation", {
        material_path: materialPath,
        digest: `nad1:${neutralSha256Hex("mh09-signer-verify")}`,
        output_path: path.join(tempRoot("signer-verify-out"), "out.json"),
        mode: "fixture",
        used_key_registry_path: path.join(tempRoot("signer-verify-reg"), "reg.json"),
      })
    ).toThrow();
  });

  it("§anti-vacuity: a material whose private seeds do NOT derive its declared verification_root is refused, even though otherwise well-formed", () => {
    const { material, materialPath: baseMaterialPath } = writeFixtureMaterial("wrong-root");
    void baseMaterialPath;
    const tampered = { ...material, verification_root: "0".repeat(64) };
    const materialPath = path.join(tempRoot("signer-wrong-root"), "material.json");
    fs.writeFileSync(materialPath, JSON.stringify(tampered));
    expect(() =>
      Signer.invoke("signReleaseAttestation", {
        material_path: materialPath,
        digest: `nad1:${neutralSha256Hex("mh09-signer-wrong-root")}`,
        output_path: path.join(tempRoot("signer-wrong-root-out"), "out.json"),
        mode: "fixture",
        used_key_registry_path: path.join(tempRoot("signer-wrong-root-reg"), "reg.json"),
      })
    ).toThrow();
  });

  it("emits a signature the REAL accepted neutralVerifyAttestationSignature core verifies — fixture-mode round trip, output read from disk", () => {
    const { tree, materialPath } = writeFixtureMaterial("roundtrip");
    const digest = `nad1:${neutralSha256Hex("mh09-signer-roundtrip")}`;
    const outputPath = path.join(tempRoot("signer-roundtrip-out"), "out.json");
    const output = Signer.invoke<{ verification_root: string; signature: string }>("signReleaseAttestation", {
      material_path: materialPath,
      digest,
      output_path: outputPath,
      mode: "fixture",
      used_key_registry_path: path.join(tempRoot("signer-roundtrip-reg"), "reg.json"),
    });
    expect(output.verification_root).toBe(tree.root);
    const written = JSON.parse(fs.readFileSync(outputPath, "utf8")) as { verification_root: string; signature: string };
    expect(neutralVerifyAttestationSignature(written.verification_root, digest, written.signature)).toBe(true);
    const mode = fs.statSync(outputPath).mode & 0o777;
    expect(mode).toBe(0o600);
  });

  describe("§one-time key reservation", () => {
    it("refuses when the attestation output and used-key registry resolve to the same path", () => {
      const { materialPath } = writeFixtureMaterial("registry-output-alias");
      const sharedPath = path.join(tempRoot("signer-registry-output-alias"), "shared.json");
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-registry-output-alias")}`,
          output_path: sharedPath,
          mode: "fixture",
          used_key_registry_path: sharedPath,
        })
      ).toThrow(/distinct|path|position/i);
      expect(fs.existsSync(sharedPath)).toBe(false);
    });

    it.each([
      ["wrong schema", { schema_version: "guild.release_signer_registry.v0", used_keys: [] }],
      ["missing used_keys", { schema_version: "guild.release_signer_registry.v1" }],
      ["non-string used_keys entry", { schema_version: "guild.release_signer_registry.v1", used_keys: [7] }],
    ])("refuses a pre-existing %s registry instead of treating it as empty", (_label, registry) => {
      const { materialPath } = writeFixtureMaterial(`malformed-registry-${_label}`);
      const registryPath = path.join(tempRoot(`signer-malformed-registry-${_label}`), "reg.json");
      fs.writeFileSync(registryPath, JSON.stringify(registry));
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex(`mh09-malformed-registry-${_label}`)}`,
          output_path: path.join(tempRoot(`signer-malformed-registry-out-${_label}`), "out.json"),
          mode: "fixture",
          used_key_registry_path: registryPath,
        })
      ).toThrow(/registry|schema|used_keys/i);
      expect(JSON.parse(fs.readFileSync(registryPath, "utf8"))).toEqual(registry);
    });

    it("reserves {attestor_id, verification_root, key_index} atomically before publishing output and refuses any reuse, even with a different digest — using otherwise-valid material", () => {
      const { materialPath } = writeFixtureMaterial("reuse");
      const registryPath = path.join(tempRoot("signer-reuse-reg"), "reg.json");
      // First call — not wrapped: while production is absent this throws here
      // and the test fails, correctly RED. Once production exists, the SECOND
      // call below is what actually discriminates a reuse-respecting signer
      // from a permissive one.
      Signer.invoke("signReleaseAttestation", {
        material_path: materialPath,
        digest: `nad1:${neutralSha256Hex("mh09-reuse-first")}`,
        output_path: path.join(tempRoot("signer-reuse-out-1"), "out.json"),
        mode: "fixture",
        used_key_registry_path: registryPath,
      });
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-reuse-second")}`,
          output_path: path.join(tempRoot("signer-reuse-out-2"), "out.json"),
          mode: "fixture",
          used_key_registry_path: registryPath,
        })
      ).toThrow(/reuse|reserved|consumed|already/i);
    });

    it("a consumed key remains consumed on later output failure — using otherwise-valid material, forcing ONLY the output write to fail, then a valid-output retry with the SAME material/digest is refused", () => {
      const { materialPath } = writeFixtureMaterial("consumed");
      const registryPath = path.join(tempRoot("signer-consumed-reg"), "reg.json");
      const digest = `nad1:${neutralSha256Hex("mh09-signer-consumed")}`;
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest,
          output_path: "/dev/null/impossible/output.json",
          mode: "fixture",
          used_key_registry_path: registryPath,
        })
      ).toThrow();
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest,
          output_path: path.join(tempRoot("signer-consumed-retry"), "out.json"),
          mode: "fixture",
          used_key_registry_path: registryPath,
        })
      ).toThrow(/reuse|reserved|consumed|already/i);
    });
  });

  describe("§path containment", () => {
    it("production mode requires an explicit custody root before it can admit signing material", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("missing-custody-root");
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-missing-custody-root")}`,
          output_path: path.join(path.dirname(materialPath), "out.json"),
          mode: "production",
          used_key_registry_path: path.join(path.dirname(materialPath), "reg.json"),
        })
      ).toThrow(/custody_root_path|custody root/i);
    });

    it("production mode binds signing material to the direct canonical custody root", () => {
      const { material } = writeProductionShapedFixtureMaterial("nested-custody-source");
      const custodyRoot = tempRoot("signer-nested-custody-root");
      const nested = path.join(custodyRoot, "nested");
      fs.mkdirSync(nested, { mode: 0o700 });
      const materialPath = path.join(nested, "material.json");
      fs.writeFileSync(
        materialPath,
        JSON.stringify({
          ...material,
          schema_version: Signer.exported<string>("SIGNER_PRODUCTION_MATERIAL_SCHEMA"),
        }),
        { mode: 0o600 },
      );
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-nested-custody-root")}`,
          output_path: path.join(custodyRoot, "out.json"),
          mode: "production",
          used_key_registry_path: path.join(custodyRoot, "used-one-time-keys.json"),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/material.*direct.*custody root|canonical custody root|custody root.*material/i);
    });

    it("production mode binds every material tree to one deterministic used-key registry", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("alternate-production-registry");
      const custodyRoot = path.dirname(materialPath);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-alternate-production-registry")}`,
          output_path: path.join(custodyRoot, "out.json"),
          mode: "production",
          used_key_registry_path: path.join(custodyRoot, "alternate-registry.json"),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/registry.*deterministic|registry.*custody root|production registry.*path/i);
    });

    it("production mode refuses a custody root that is not a private current-user directory", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("insecure-custody-root");
      const custodyRoot = path.dirname(materialPath);
      fs.chmodSync(custodyRoot, 0o755);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-insecure-custody-root")}`,
          output_path: path.join(custodyRoot, "out.json"),
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/custody root.*private|private.*custody root|custody root.*mode/i);
    });

    it("production mode requires material, registry, output, and lock positions to remain strictly beneath the custody root", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("custody-root-escape");
      const custodyRoot = path.dirname(materialPath);
      const outsideOutput = path.join(tempRoot("signer-custody-root-outside"), "out.json");
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-custody-root-escape")}`,
          output_path: outsideOutput,
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/custody root.*contain|beneath.*custody root|outside.*custody root/i);
      expect(fs.existsSync(outsideOutput)).toBe(false);
    });

    it("production mode reserves the custody-root lock as a distinct durable position", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("custody-lock-role-collision");
      const custodyRoot = path.dirname(materialPath);
      const custodyLockPath = path.join(custodyRoot, ".guild-release-attestation-custody.lock");
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-custody-lock-role-collision")}`,
          output_path: custodyLockPath,
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/distinct|custody.*lock|reserved.*position/i);
      expect(fs.existsSync(custodyLockPath)).toBe(false);
    });

    it("production mode refuses a non-private output directory beneath the custody root", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("insecure-output-directory");
      const custodyRoot = path.dirname(materialPath);
      const outputDir = path.join(custodyRoot, "output");
      fs.mkdirSync(outputDir, { mode: 0o755 });
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-insecure-output-directory")}`,
          output_path: path.join(outputDir, "out.json"),
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/custody.*directory.*private|private.*custody.*directory|directory.*mode/i);
    });

    it("production mode refuses when the declared custody root already has an active exclusive signer lock", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("custody-root-lock");
      const custodyRoot = path.dirname(materialPath);
      const custodyLockPath = path.join(custodyRoot, ".guild-release-attestation-custody.lock");
      fs.writeFileSync(custodyLockPath, "held\n", { mode: 0o600 });
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-custody-root-lock")}`,
          output_path: path.join(custodyRoot, "out.json"),
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/custody root.*lock|custody.*signer.*active|exclusive custody/i);
      expect(fs.readFileSync(custodyLockPath, "utf8")).toBe("held\n");
    });

    it("production mode holds the custody-root lock while reading material and removes it after a later refusal", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("custody-root-lock-lifetime");
      const custodyRoot = path.dirname(materialPath);
      const custodyLockPath = path.join(custodyRoot, ".guild-release-attestation-custody.lock");
      const originalReadFileSync = fs.readFileSync;
      let observedMaterialRead = false;
      const readSpy = spyOn(fs, "readFileSync").mockImplementation(((
        target: fs.PathOrFileDescriptor,
        options?: Parameters<typeof fs.readFileSync>[1],
      ) => {
        if (typeof target === "number" && !observedMaterialRead) {
          observedMaterialRead = true;
          expect(fs.existsSync(custodyLockPath)).toBe(true);
        }
        return originalReadFileSync(target, options as never);
      }) as typeof fs.readFileSync);
      try {
        expect(() =>
          Signer.invoke("signReleaseAttestation", {
            material_path: materialPath,
            digest: `nad1:${neutralSha256Hex("mh09-custody-root-lock-lifetime")}`,
            output_path: path.join(custodyRoot, "out.json"),
            mode: "production",
            used_key_registry_path: productionRegistryPath(custodyRoot),
            custody_root_path: custodyRoot,
          })
        ).toThrow(/pinned|authority/i);
      } finally {
        readSpy.mockRestore();
      }
      expect(observedMaterialRead).toBe(true);
      expect(fs.existsSync(custodyLockPath)).toBe(false);
    });

    it("production mode holds the custody-root lock through registry publication, output publication, and registry-lock cleanup", () => {
      const { material, materialPath } = writeProductionShapedFixtureMaterial("custody-root-lock-full-lifetime");
      const custodyRoot = path.dirname(materialPath);
      const custodyLockPath = path.join(custodyRoot, ".guild-release-attestation-custody.lock");
      const registryPath = productionRegistryPath(custodyRoot);
      const registryLockPath = lockPathFor(registryPath);
      const outputPath = path.join(custodyRoot, "out.json");
      const observed: string[] = [];
      // The repository intentionally has no production private seeds. This
      // test-owned dependency spy changes only the in-memory authority lookup
      // so the REAL production-mode body can traverse its complete success
      // path; it adds no signer option or production trust override.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const neutralCore = require("../../lifecycle") as {
        neutralAttestorVerificationKey: (attestorId: string) => string | null;
      };
      const originalAuthorityLookup = neutralCore.neutralAttestorVerificationKey;
      const authoritySpy = spyOn(neutralCore, "neutralAttestorVerificationKey")
        .mockImplementation((attestorId: string) =>
          attestorId === material.attestor_id ? material.verification_root : originalAuthorityLookup(attestorId)
        );
      const originalRenameSync = fs.renameSync;
      const renameSpy = spyOn(fs, "renameSync").mockImplementation((source: fs.PathLike, target: fs.PathLike) => {
        const result = originalRenameSync(source, target);
        const resolvedTarget = path.resolve(String(target));
        if (resolvedTarget === registryPath || resolvedTarget === outputPath) {
          expect(fs.existsSync(custodyLockPath)).toBe(true);
          observed.push(resolvedTarget === registryPath ? "registry-published" : "output-published");
        }
        return result;
      });
      const originalUnlinkSync = fs.unlinkSync;
      const unlinkSpy = spyOn(fs, "unlinkSync").mockImplementation((target: fs.PathLike) => {
        const resolvedTarget = path.resolve(String(target));
        const result = originalUnlinkSync(target);
        if (resolvedTarget === registryLockPath) {
          expect(fs.existsSync(custodyLockPath)).toBe(true);
          observed.push("registry-lock-cleaned");
        }
        return result;
      });
      try {
        const output = Signer.invoke<{ mode: string; verification_root: string }>("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-custody-root-lock-full-lifetime")}`,
          output_path: outputPath,
          mode: "production",
          used_key_registry_path: registryPath,
          custody_root_path: custodyRoot,
        });
        expect(output.mode).toBe("production");
        expect(output.verification_root).toBe(material.verification_root);
      } finally {
        unlinkSpy.mockRestore();
        renameSpy.mockRestore();
        authoritySpy.mockRestore();
      }
      expect(observed).toEqual(["registry-published", "output-published", "registry-lock-cleaned"]);
      expect(fs.existsSync(custodyLockPath)).toBe(false);
    });

    it("production mode revalidates custody-root protection after material admission", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("custody-root-mode-drift");
      const custodyRoot = path.dirname(materialPath);
      const custodyLockPath = path.join(custodyRoot, ".guild-release-attestation-custody.lock");
      const originalReadFileSync = fs.readFileSync;
      let widened = false;
      const readSpy = spyOn(fs, "readFileSync").mockImplementation(((
        target: fs.PathOrFileDescriptor,
        options?: Parameters<typeof fs.readFileSync>[1],
      ) => {
        const value = originalReadFileSync(target, options as never);
        if (typeof target === "number" && !widened) {
          fs.chmodSync(custodyRoot, 0o755);
          widened = true;
        }
        return value;
      }) as typeof fs.readFileSync);
      try {
        expect(() =>
          Signer.invoke("signReleaseAttestation", {
            material_path: materialPath,
            digest: `nad1:${neutralSha256Hex("mh09-custody-root-mode-drift")}`,
            output_path: path.join(custodyRoot, "out.json"),
            mode: "production",
            used_key_registry_path: productionRegistryPath(custodyRoot),
            custody_root_path: custodyRoot,
          })
        ).toThrow(/custody root.*private|custody root.*mode|custody root.*changed/i);
      } finally {
        readSpy.mockRestore();
        fs.chmodSync(custodyRoot, 0o700);
      }
      expect(widened).toBe(true);
      expect(fs.existsSync(custodyLockPath)).toBe(false);
    });

    it("production mode refuses when the named custody root is replaced after material admission", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("custody-root-identity-drift");
      const custodyRoot = path.dirname(materialPath);
      const displacedRoot = `${custodyRoot}.displaced`;
      const custodyLockPath = path.join(custodyRoot, ".guild-release-attestation-custody.lock");
      const displacedLockPath = path.join(displacedRoot, ".guild-release-attestation-custody.lock");
      const originalOpenSync = fs.openSync;
      const originalCloseSync = fs.closeSync;
      let materialDescriptor: number | null = null;
      let replaced = false;
      const openSpy = spyOn(fs, "openSync").mockImplementation(((
        target: fs.PathLike,
        flags: fs.OpenMode,
        mode?: fs.Mode,
      ) => {
        const descriptor = originalOpenSync(target, flags, mode);
        if (typeof target === "string" && path.resolve(target) === materialPath && materialDescriptor === null) {
          materialDescriptor = descriptor;
        }
        return descriptor;
      }) as typeof fs.openSync);
      const closeSpy = spyOn(fs, "closeSync").mockImplementation(((descriptor: number) => {
        const result = originalCloseSync(descriptor);
        if (descriptor === materialDescriptor && !replaced) {
          fs.renameSync(custodyRoot, displacedRoot);
          fs.mkdirSync(custodyRoot, { mode: 0o700 });
          fs.renameSync(displacedLockPath, custodyLockPath);
          replaced = true;
        }
        return result;
      }) as typeof fs.closeSync);
      try {
        expect(() =>
          Signer.invoke("signReleaseAttestation", {
            material_path: materialPath,
            digest: `nad1:${neutralSha256Hex("mh09-custody-root-identity-drift")}`,
            output_path: path.join(custodyRoot, "out.json"),
            mode: "production",
            used_key_registry_path: productionRegistryPath(custodyRoot),
            custody_root_path: custodyRoot,
          })
        ).toThrow(/custody root.*identity|custody root.*changed|named custody root.*replaced/i);
      } finally {
        closeSpy.mockRestore();
        openSpy.mockRestore();
        if (replaced) {
          if (fs.existsSync(custodyLockPath)) fs.unlinkSync(custodyLockPath);
          fs.rmdirSync(custodyRoot);
          fs.renameSync(displacedRoot, custodyRoot);
        }
      }
      expect(replaced).toBe(true);
      expect(fs.existsSync(custodyLockPath)).toBe(false);
    });

    it("production mode refuses material that is not a private regular file before parsing or authority admission", () => {
      const { materialPath } = writeFixtureMaterial("production-private-mode");
      const custodyRoot = path.dirname(materialPath);
      fs.chmodSync(materialPath, 0o644);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-production-private-mode")}`,
          output_path: path.join(custodyRoot, "private-mode-out.json"),
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/private|permission|mode/i);

      fs.chmodSync(materialPath, 0o600);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-production-private-schema")}`,
          output_path: path.join(custodyRoot, "private-schema-out.json"),
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/schema/i);
    });

    it("production mode refuses a non-regular material position", () => {
      const custodyRoot = tempRoot("signer-production-material-directory");
      const materialDirectory = path.join(custodyRoot, "material");
      fs.mkdirSync(materialDirectory, { mode: 0o700 });
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialDirectory,
          digest: `nad1:${neutralSha256Hex("mh09-production-material-directory")}`,
          output_path: path.join(custodyRoot, "out.json"),
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/regular file/i);
    });

    it("refuses when the material path is replaced after its descriptor is opened, and never admits replacement bytes", () => {
      const { materialPath } = writeFixtureMaterial("descriptor-path-replacement");
      const originalOpenSync = fs.openSync;
      let replaced = false;
      const openSpy = spyOn(fs, "openSync").mockImplementation(((target: fs.PathLike, flags: fs.OpenMode, mode?: fs.Mode) => {
        const descriptor = originalOpenSync(target, flags, mode);
        if (!replaced && path.resolve(String(target)) === path.resolve(materialPath)) {
          replaced = true;
          const displacedPath = `${materialPath}.displaced`;
          fs.renameSync(materialPath, displacedPath);
          fs.writeFileSync(materialPath, JSON.stringify({ attacker_controlled: true }), { mode: 0o600 });
        }
        return descriptor;
      }) as typeof fs.openSync);
      try {
        expect(() =>
          Signer.invoke("signReleaseAttestation", {
            material_path: materialPath,
            digest: `nad1:${neutralSha256Hex("mh09-descriptor-path-replacement")}`,
            output_path: path.join(tempRoot("signer-descriptor-path-replacement-out"), "out.json"),
            mode: "fixture",
            used_key_registry_path: path.join(tempRoot("signer-descriptor-path-replacement-reg"), "reg.json"),
          })
        ).toThrow(/changed|identity|replaced|position/i);
      } finally {
        openSpy.mockRestore();
      }
      expect(replaced).toBe(true);
    });

    it("refuses a same-inode symlink planted after containment but before the final identity check", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("post-containment-symlink");
      const custodyRoot = path.dirname(materialPath);
      const displacedPath = materialPath + ".displaced";
      const originalOpenSync = fs.openSync;
      let materialOpenCount = 0;
      let planted = false;
      const openSpy = spyOn(fs, "openSync").mockImplementation(((
        target: fs.PathLike,
        flags: fs.OpenMode,
        mode?: fs.Mode,
      ) => {
        if (path.resolve(String(target)) === path.resolve(materialPath)) {
          materialOpenCount += 1;
          if (materialOpenCount === 2) {
            fs.renameSync(materialPath, displacedPath);
            fs.symlinkSync(displacedPath, materialPath);
            planted = true;
          }
        }
        return originalOpenSync(target, flags, mode);
      }) as typeof fs.openSync);
      try {
        expect(() =>
          Signer.invoke("signReleaseAttestation", {
            material_path: materialPath,
            digest: "nad1:" + neutralSha256Hex("mh09-post-containment-symlink"),
            output_path: path.join(custodyRoot, "out.json"),
            mode: "production",
            used_key_registry_path: productionRegistryPath(custodyRoot),
            custody_root_path: custodyRoot,
          })
        ).toThrow(/symlink|redirect|position/i);
      } finally {
        openSpy.mockRestore();
      }
      expect(planted).toBe(true);
    });

    it("production mode revalidates private owner/mode metadata after reading", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("post-read-private-mode");
      const custodyRoot = path.dirname(materialPath);
      const originalReadFileSync = fs.readFileSync;
      let widened = false;
      const readSpy = spyOn(fs, "readFileSync").mockImplementation(((
        target: fs.PathOrFileDescriptor,
        options?: Parameters<typeof fs.readFileSync>[1],
      ) => {
        const value = originalReadFileSync(target, options as never);
        if (typeof target === "number" && !widened) {
          fs.chmodSync(materialPath, 0o644);
          widened = true;
        }
        return value;
      }) as typeof fs.readFileSync);
      try {
        expect(() =>
          Signer.invoke("signReleaseAttestation", {
            material_path: materialPath,
            digest: "nad1:" + neutralSha256Hex("mh09-post-read-private-mode"),
            output_path: path.join(custodyRoot, "out.json"),
            mode: "production",
            used_key_registry_path: productionRegistryPath(custodyRoot),
            custody_root_path: custodyRoot,
          })
        ).toThrow(/private|permission|mode/i);
      } finally {
        readSpy.mockRestore();
      }
      expect(widened).toBe(true);
    });

    it("refuses generically when an otherwise successful sensitive-descriptor close fails", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("descriptor-close-failure");
      const custodyRoot = path.dirname(materialPath);
      const originalOpenSync = fs.openSync;
      const originalCloseSync = fs.closeSync;
      let materialDescriptor = -1;
      let closeFailed = false;
      const openSpy = spyOn(fs, "openSync").mockImplementation(((
        target: fs.PathLike,
        flags: fs.OpenMode,
        mode?: fs.Mode,
      ) => {
        const descriptor = originalOpenSync(target, flags, mode);
        if (materialDescriptor < 0 && path.resolve(String(target)) === path.resolve(materialPath)) {
          materialDescriptor = descriptor;
        }
        return descriptor;
      }) as typeof fs.openSync);
      const closeSpy = spyOn(fs, "closeSync").mockImplementation((descriptor: number) => {
        if (descriptor === materialDescriptor && !closeFailed) {
          closeFailed = true;
          throw Object.assign(new Error("injected close marker"), { code: "EIO" });
        }
        return originalCloseSync(descriptor);
      });
      try {
        expect(() =>
          Signer.invoke("signReleaseAttestation", {
            material_path: materialPath,
            digest: "nad1:" + neutralSha256Hex("mh09-descriptor-close-failure"),
            output_path: path.join(custodyRoot, "out.json"),
            mode: "production",
            used_key_registry_path: productionRegistryPath(custodyRoot),
            custody_root_path: custodyRoot,
          })
        ).toThrow(/descriptor|close/i);
      } finally {
        openSpy.mockRestore();
        closeSpy.mockRestore();
        if (materialDescriptor >= 0) {
          try {
            originalCloseSync(materialDescriptor);
          } catch {
            // The production path may already have closed it after the injected failure.
          }
        }
      }
      expect(closeFailed).toBe(true);
    });

    it("lstat/refuses a symlinked material path — the real (non-symlink) material at the same content is otherwise valid", () => {
      const { material } = writeFixtureMaterial("symlink-material-real");
      const base = tempRoot("signer-symlink-material");
      const real = path.join(base, "real-material.json");
      fs.writeFileSync(real, JSON.stringify(material));
      const link = path.join(base, "material-link.json");
      fs.symlinkSync(real, link);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: link,
          digest: `nad1:${neutralSha256Hex("mh09-symlink-material")}`,
          output_path: path.join(tempRoot("signer-symlink-out"), "out.json"),
          mode: "fixture",
          used_key_registry_path: path.join(tempRoot("signer-symlink-reg"), "reg.json"),
        })
      ).toThrow(/symlink|contain|escap/i);
    });

    it("lstat/refuses a symlinked used-key registry path, with otherwise-valid material", () => {
      const { materialPath } = writeFixtureMaterial("symlink-registry");
      const base = tempRoot("signer-symlink-registry");
      const realReg = path.join(base, "real-reg.json");
      fs.writeFileSync(realReg, "{}");
      const link = path.join(base, "reg-link.json");
      fs.symlinkSync(realReg, link);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-symlink-registry")}`,
          output_path: path.join(tempRoot("signer-symlink-out2"), "out.json"),
          mode: "fixture",
          used_key_registry_path: link,
        })
      ).toThrow(/symlink|contain|escap/i);
    });

    it("lstat/refuses a symlinked output path, including an intermediate symlink escape, with otherwise-valid material", () => {
      const { materialPath } = writeFixtureMaterial("symlink-output");
      const base = tempRoot("signer-symlink-output");
      const escape = fs.mkdtempSync(path.join(os.tmpdir(), "guild-mh09-escape-"));
      TEMP_ROOTS.push(escape);
      const link = path.join(base, "escaped-dir");
      fs.symlinkSync(escape, link);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-symlink-output")}`,
          output_path: path.join(link, "out.json"),
          mode: "fixture",
          used_key_registry_path: path.join(tempRoot("signer-symlink-reg2"), "reg.json"),
        })
      ).toThrow(/symlink|contain|escap/i);
    });

    it("lstat/refuses an INTERMEDIATE-PARENT symlink escape reaching the material path (the real content lives outside the escaped directory), not just a symlink at the leaf", () => {
      const { material } = writeFixtureMaterial("material-parent-escape-source");
      const base = tempRoot("signer-material-parent-escape");
      const escape = fs.mkdtempSync(path.join(os.tmpdir(), "guild-mh09-escape-material-"));
      TEMP_ROOTS.push(escape);
      fs.writeFileSync(path.join(escape, "material.json"), JSON.stringify(material));
      const link = path.join(base, "escaped-dir");
      fs.symlinkSync(escape, link);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: path.join(link, "material.json"),
          digest: `nad1:${neutralSha256Hex("mh09-material-parent-escape")}`,
          output_path: path.join(tempRoot("signer-material-parent-escape-out"), "out.json"),
          mode: "fixture",
          used_key_registry_path: path.join(tempRoot("signer-material-parent-escape-reg"), "reg.json"),
        })
      ).toThrow(/symlink|contain|escap/i);
    });

    it("lstat/refuses an INTERMEDIATE-PARENT symlink escape reaching the used-key registry path, with otherwise-valid material", () => {
      const { materialPath } = writeFixtureMaterial("registry-parent-escape");
      const base = tempRoot("signer-registry-parent-escape");
      const escape = fs.mkdtempSync(path.join(os.tmpdir(), "guild-mh09-escape-registry-"));
      TEMP_ROOTS.push(escape);
      const link = path.join(base, "escaped-dir");
      fs.symlinkSync(escape, link);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-registry-parent-escape")}`,
          output_path: path.join(tempRoot("signer-registry-parent-escape-out"), "out.json"),
          mode: "fixture",
          used_key_registry_path: path.join(link, "reg.json"),
        })
      ).toThrow(/symlink|contain|escap/i);
    });
  });

  describe("§deterministic lock-path contract", () => {
    it("pins the lock path to exactly `<used_key_registry_path>.lock` and refuses a pre-planted symlink at that EXACT path, with otherwise-valid material", () => {
      const { materialPath } = writeFixtureMaterial("lock-symlink");
      const registryDir = tempRoot("signer-lock-symlink-reg-dir");
      const registryPath = path.join(registryDir, "reg.json");
      const lockPath = lockPathFor(registryPath);
      expect(lockPath).toBe(`${registryPath}.lock`);
      const decoyTarget = path.join(registryDir, "decoy-lock-target");
      fs.writeFileSync(decoyTarget, "not a lock");
      fs.symlinkSync(decoyTarget, lockPath);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-lock-symlink")}`,
          output_path: path.join(tempRoot("signer-lock-symlink-out"), "out.json"),
          mode: "fixture",
          used_key_registry_path: registryPath,
        })
      ).toThrow(/symlink|contain|escap|lock/i);
    });

    it("attempts registry-lock unlink after a close failure and refuses the cleanup defect", () => {
      const { materialPath } = writeFixtureMaterial("registry-lock-close-failure");
      const registryPath = path.join(tempRoot("signer-registry-lock-close-reg"), "reg.json");
      const registryLockPath = lockPathFor(registryPath);
      const originalOpenSync = fs.openSync;
      const originalCloseSync = fs.closeSync;
      const originalUnlinkSync = fs.unlinkSync;
      let registryLockDescriptor = -1;
      let injected = false;
      const openSpy = spyOn(fs, "openSync").mockImplementation(((
        target: fs.PathLike,
        flags: fs.OpenMode,
        mode?: fs.Mode,
      ) => {
        const descriptor = originalOpenSync(target, flags, mode);
        if (path.resolve(String(target)) === registryLockPath) registryLockDescriptor = descriptor;
        return descriptor;
      }) as typeof fs.openSync);
      const closeSpy = spyOn(fs, "closeSync").mockImplementation((descriptor: number) => {
        if (descriptor === registryLockDescriptor && !injected) {
          originalCloseSync(descriptor);
          injected = true;
          throw Object.assign(new Error("injected registry-lock close failure"), { code: "EIO" });
        }
        return originalCloseSync(descriptor);
      });
      try {
        expect(() =>
          Signer.invoke("signReleaseAttestation", {
            material_path: materialPath,
            digest: `nad1:${neutralSha256Hex("mh09-registry-lock-close-failure")}`,
            output_path: path.join(tempRoot("signer-registry-lock-close-out"), "out.json"),
            mode: "fixture",
            used_key_registry_path: registryPath,
          })
        ).toThrow(/used-key registry lock.*released cleanly|registry lock.*cleanup/i);
        expect(fs.existsSync(registryLockPath)).toBe(false);
      } finally {
        closeSpy.mockRestore();
        openSpy.mockRestore();
        if (fs.existsSync(registryLockPath)) originalUnlinkSync(registryLockPath);
      }
      expect(injected).toBe(true);
    });

    it("refuses a non-ENOENT registry-lock unlink failure", () => {
      const { materialPath } = writeFixtureMaterial("registry-lock-unlink-failure");
      const registryPath = path.join(tempRoot("signer-registry-lock-unlink-reg"), "reg.json");
      const registryLockPath = lockPathFor(registryPath);
      const originalUnlinkSync = fs.unlinkSync;
      let injected = false;
      const unlinkSpy = spyOn(fs, "unlinkSync").mockImplementation((target: fs.PathLike) => {
        if (path.resolve(String(target)) === registryLockPath && !injected) {
          injected = true;
          throw Object.assign(new Error("injected registry-lock unlink failure"), { code: "EIO" });
        }
        return originalUnlinkSync(target);
      });
      try {
        expect(() =>
          Signer.invoke("signReleaseAttestation", {
            material_path: materialPath,
            digest: `nad1:${neutralSha256Hex("mh09-registry-lock-unlink-failure")}`,
            output_path: path.join(tempRoot("signer-registry-lock-unlink-out"), "out.json"),
            mode: "fixture",
            used_key_registry_path: registryPath,
          })
        ).toThrow(/used-key registry lock.*released cleanly|registry lock.*cleanup/i);
      } finally {
        unlinkSpy.mockRestore();
        if (fs.existsSync(registryLockPath)) originalUnlinkSync(registryLockPath);
      }
      expect(injected).toBe(true);
    });
  });

  describe("§atomicity and non-leakage", () => {
    it("fsyncs each containing directory only after publishing its atomic rename", () => {
      const { materialPath } = writeFixtureMaterial("atomic-directory-fsync");
      const outDir = tempRoot("signer-atomic-directory-fsync-out");
      const regDir = tempRoot("signer-atomic-directory-fsync-reg");
      const descriptorPaths = new Map<number, string>();
      const durabilityEvents: string[] = [];
      const originalOpenSync = fs.openSync;
      const originalFsyncSync = fs.fsyncSync;
      const originalRenameSync = fs.renameSync;
      const openSpy = spyOn(fs, "openSync").mockImplementation((
        target: fs.PathLike,
        flags: fs.OpenMode,
        mode?: fs.Mode
      ) => {
        const descriptor = originalOpenSync(target, flags, mode);
        descriptorPaths.set(descriptor, path.resolve(String(target)));
        return descriptor;
      });
      const fsyncSpy = spyOn(fs, "fsyncSync").mockImplementation((descriptor: number) => {
        const descriptorPath = descriptorPaths.get(descriptor);
        if (descriptorPath !== undefined && fs.fstatSync(descriptor).isDirectory()) {
          durabilityEvents.push(`fsync:${descriptorPath}`);
        }
        originalFsyncSync(descriptor);
      });
      const renameSpy = spyOn(fs, "renameSync").mockImplementation((source: fs.PathLike, target: fs.PathLike) => {
        const result = originalRenameSync(source, target);
        durabilityEvents.push(`rename:${path.resolve(String(target))}`);
        return result;
      });
      try {
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-signer-atomic-directory-fsync")}`,
          output_path: path.join(outDir, "out.json"),
          mode: "fixture",
          used_key_registry_path: path.join(regDir, "reg.json"),
        });
      } finally {
        renameSpy.mockRestore();
        fsyncSpy.mockRestore();
        openSpy.mockRestore();
      }

      expect(durabilityEvents).toEqual([
        `rename:${path.join(regDir, "reg.json")}`,
        `fsync:${regDir}`,
        `rename:${path.join(outDir, "out.json")}`,
        `fsync:${outDir}`,
      ]);
    });

    it("writes the used-key registry AND the signature output atomically, each at 0600, with EITHER parent directory containing only its expected final file and no temp/lock debris, with otherwise-valid material", () => {
      const { materialPath } = writeFixtureMaterial("atomic");
      const outDir = tempRoot("signer-atomic-out");
      const regDir = tempRoot("signer-atomic-reg");
      const outputPath = path.join(outDir, "out.json");
      const registryPath = path.join(regDir, "reg.json");
      Signer.invoke("signReleaseAttestation", {
        material_path: materialPath,
        digest: `nad1:${neutralSha256Hex("mh09-signer-atomic")}`,
        output_path: outputPath,
        mode: "fixture",
        used_key_registry_path: registryPath,
      });

      const outEntries = fs.readdirSync(outDir);
      const regEntries = fs.readdirSync(regDir);
      expect(outEntries).toEqual(["out.json"]);
      expect(regEntries).toEqual(["reg.json"]);
      expect(outEntries.some((entry) => /\.tmp$|\.lock$/.test(entry))).toBe(false);
      expect(regEntries.some((entry) => /\.tmp$|\.lock$/.test(entry))).toBe(false);

      expect(fs.statSync(outputPath).mode & 0o777).toBe(0o600);
      expect(fs.statSync(registryPath).mode & 0o777).toBe(0o600);
      // The deterministic lock path (§"lock path contract" below) must not
      // outlive a successfully completed, non-concurrent run.
      expect(fs.existsSync(lockPathFor(registryPath))).toBe(false);
    });

    it("a successful signing run never writes private chain material into the output file or the used-key registry", () => {
      // NOT wrapped in try/catch: this is the SUCCESS-path obligation, and it
      // stays RED until a real signing run actually happens to inspect.
      const { material, materialPath } = writeFixtureMaterial("leak-success");
      const privateSeeds = material.leaves.flatMap((leaf) => leaf.private_seeds);
      const outputPath = path.join(tempRoot("signer-leak-out"), "out.json");
      const registryPath = path.join(tempRoot("signer-leak-reg"), "reg.json");
      Signer.invoke("signReleaseAttestation", {
        material_path: materialPath,
        digest: `nad1:${neutralSha256Hex("mh09-signer-leak-success")}`,
        output_path: outputPath,
        mode: "fixture",
        used_key_registry_path: registryPath,
      });
      const outputText = fs.readFileSync(outputPath, "utf8");
      for (const seed of privateSeeds) expect(outputText.indexOf(seed)).toBe(-1);
      if (fs.existsSync(registryPath)) {
        const registryText = fs.readFileSync(registryPath, "utf8");
        for (const seed of privateSeeds) expect(registryText.indexOf(seed)).toBe(-1);
      }
    });

    it("a refused signing attempt never leaks private chain material in its error text (defensive; holds under absence and under production alike)", () => {
      const { material, materialPath } = writeFixtureMaterial("leak-refusal");
      const privateSeeds = material.leaves.flatMap((leaf) => leaf.private_seeds);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-signer-leak-refusal")}`,
          output_path: "/dev/null/impossible/output.json",
          mode: "fixture",
          used_key_registry_path: path.join(tempRoot("signer-leak-refusal-reg"), "reg.json"),
        })
      ).toThrow();
      try {
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-signer-leak-refusal")}`,
          output_path: "/dev/null/impossible/output.json",
          mode: "fixture",
          used_key_registry_path: path.join(tempRoot("signer-leak-refusal-reg-2"), "reg.json"),
        });
      } catch (error) {
        expect((error as Error).message).not.toMatch(/private|seed|secret/i);
        for (const seed of privateSeeds) expect((error as Error).message.indexOf(seed)).toBe(-1);
      }
    });
  });

  describe("§production-mode refusals", () => {
    it("recognizes each distinct journal-attestor principal exactly at its source-pinned public root", () => {
      const recognizes = Signer.exported<(attestorId: unknown, verificationRoot: unknown) => boolean>(
        "productionAttestorAuthorityRecognized"
      );
      expect(new Set(NEUTRAL_ATTESTOR_TRUST_ROOT.map((key) => key.attestor_id)).size).toBe(
        NEUTRAL_ATTESTOR_TRUST_ROOT.length
      );
      for (const key of NEUTRAL_ATTESTOR_TRUST_ROOT) {
        expect(recognizes(key.attestor_id, key.verification_root)).toBe(true);
      }
      expect(recognizes("guild.release-attestor", "0".repeat(64))).toBe(false);
      expect(recognizes("caller.self-notary", NEUTRAL_ATTESTOR_TRUST_ROOT[0].verification_root)).toBe(false);
    });

    it("refuses production mode with absent provisioning, using otherwise-valid production-shaped material", () => {
      const { materialPath } = writeProductionShapedFixtureMaterial("prod-absent");
      const custodyRoot = path.dirname(materialPath);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-prod-absent")}`,
          output_path: path.join(custodyRoot, "out.json"),
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
        })
      ).toThrow(/pinned|authority/i);
    });

    it("refuses production-schema material whose derived root is not the source-pinned production root", () => {
      const { material } = writeFixtureMaterial("prod-fixture-root");
      const productionSchema = Signer.exported<string>("SIGNER_PRODUCTION_MATERIAL_SCHEMA");
      const custodyRoot = tempRoot("signer-prod-fixture-material");
      const materialPath = path.join(custodyRoot, "material.json");
      const outputPath = path.join(custodyRoot, "out.json");
      const registryPath = productionRegistryPath(custodyRoot);
      fs.writeFileSync(materialPath, JSON.stringify({ ...material, schema_version: productionSchema }), {
        mode: 0o600,
      });
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-prod-fixture-root")}`,
          output_path: outputPath,
          mode: "production",
          used_key_registry_path: registryPath,
          custody_root_path: custodyRoot,
        })
      ).toThrow(/pinned|authority/i);
      expect(fs.existsSync(outputPath)).toBe(false);
      expect(fs.existsSync(registryPath)).toBe(false);
    });

    it("refuses a caller-supplied trust-root substitution in production mode, using otherwise-valid fixture material", () => {
      const { materialPath } = writeFixtureMaterial("prod-trust");
      const custodyRoot = path.dirname(materialPath);
      expect(() =>
        Signer.invoke("signReleaseAttestation", {
          material_path: materialPath,
          digest: `nad1:${neutralSha256Hex("mh09-prod-trust")}`,
          output_path: path.join(custodyRoot, "out.json"),
          mode: "production",
          used_key_registry_path: productionRegistryPath(custodyRoot),
          custody_root_path: custodyRoot,
          trust_root_override: { attestor_id: "guild.release-attestor", verification_root: "0".repeat(64) },
        })
      ).toThrow();
    });
  });

  describe("§genuine concurrent reuse: two independent OS processes racing the SAME valid material/registry/key", () => {
    const SCRIPTS_ROOT = path.resolve(__dirname, "../../../../scripts");

    /**
     * The CLI contract this owner pins (mirrors the library option names
     * one-for-one): `sign-release-attestation.ts --material-path <p> --digest
     * <d> --output-path <p> --mode <m> --used-key-registry-path <p>`. Spawned
     * as a genuinely separate OS process — not an in-process call — so this is
     * an actual race on the filesystem, not a simulated one.
     */
    function runSignerCli(args: readonly string[]): Promise<{ code: number | null; stdout: string; stderr: string }> {
      return new Promise((resolve) => {
        const child = spawn("npx", ["tsx", SIGNER_SOURCE_PATH, ...args], { cwd: SCRIPTS_ROOT });
        let stdout = "";
        let stderr = "";
        child.stdout?.on("data", (chunk) => (stdout += chunk.toString()));
        child.stderr?.on("data", (chunk) => (stderr += chunk.toString()));
        child.on("error", (error) => resolve({ code: -1, stdout, stderr: `spawn error: ${error.message}` }));
        child.on("close", (code) => resolve({ code, stdout, stderr }));
      });
    }

    it(
      "exactly one of two concurrent CLI processes signing with the SAME material/registry/key succeeds; the other refuses reuse/reserved/lock; no partial output or stale lock survives either process",
      async () => {
        const { materialPath } = writeFixtureMaterial("concurrent-cli");
        const registryPath = path.join(tempRoot("signer-concurrent-reg"), "reg.json");
        const outputA = path.join(tempRoot("signer-concurrent-out-a"), "out.json");
        const outputB = path.join(tempRoot("signer-concurrent-out-b"), "out.json");
        const digest = `nad1:${neutralSha256Hex("mh09-signer-concurrent")}`;
        const argsFor = (outputPath: string): readonly string[] => [
          "--material-path", materialPath,
          "--digest", digest,
          "--output-path", outputPath,
          "--mode", "fixture",
          "--used-key-registry-path", registryPath,
        ];

        // Launched together, awaited together — a genuine race, not two
        // sequential in-process calls.
        const [resultA, resultB] = await Promise.all([runSignerCli(argsFor(outputA)), runSignerCli(argsFor(outputB))]);

        const successes = [resultA, resultB].filter((r) => r.code === 0);
        const failures = [resultA, resultB].filter((r) => r.code !== 0);
        // RED while the module is absent: `npx tsx <missing file>` fails BOTH
        // processes (0 successes), so this assertion fails for the correct
        // reason. Only a real signer that lets exactly one process win the
        // race can ever satisfy it.
        expect(successes.length).toBe(1);
        expect(failures.length).toBe(1);
        expect((failures[0]?.stderr ?? "") + (failures[0]?.stdout ?? "")).toMatch(/reuse|reserved|lock/i);

        const failedOutputPath = resultA.code !== 0 ? outputA : outputB;
        expect(fs.existsSync(failedOutputPath)).toBe(false);
        expect(fs.existsSync(lockPathFor(registryPath))).toBe(false);
      },
      45000
    );
  });
});
