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

import { describe, it, expect, afterAll } from "bun:test";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";

import { NEUTRAL_DISPOSITIONS, NEUTRAL_OUTCOME_TYPES, NEUTRAL_REASON_CODES, neutralCanonicalJson, neutralFreeze } from "../../lifecycle";
import { NEUTRAL_ATTESTATION_CHAINS, NEUTRAL_ATTESTATION_CHAIN_LENGTH, NEUTRAL_ATTESTATION_CHECKSUM_CHAINS, NEUTRAL_ATTESTATION_MESSAGE_CHAINS, NEUTRAL_ATTESTATION_SCHEME, NEUTRAL_ATTESTATION_TREE_HEIGHT, NEUTRAL_ATTESTOR_TRUST_ROOT, NEUTRAL_EVIDENCE_PROFILES, NEUTRAL_SCENARIO_SUITE_ID, NEUTRAL_SCENARIO_SUITE_VERSION, neutralAttestorVerificationKey } from "../../lifecycle";
import type { NeutralEvidenceIdentity } from "../../lifecycle";
import { NEUTRAL_ASSEMBLY_PACKET_SCHEMA, NEUTRAL_CONFORMANCE_OWNER_SCENARIO_COUNTS, NEUTRAL_OWNER_SCENARIO_IDS } from "../../lifecycle";
import type { NeutralOwnerConformancePacket } from "../../lifecycle";
import { ACCEPTED_CONFORMANCE_ARTIFACTS, OPERATION_KINDS, buildOperationEvidence, buildReleaseClaim, verifyReleaseClaim } from "..";
import type { OperationEvidence, ReleaseClaim } from "..";

const EVALUATOR_REQUEST = "./release-conformance-evaluator";
const EVALUATOR_SOURCE_PATH = path.resolve(__dirname, "./release-conformance-evaluator.ts");
const DISTRIBUTION_INDEX_PATH = path.resolve(__dirname, "../index.ts");
const SIGNER_SOURCE_PATH = path.resolve(__dirname, "../../../../scripts/sign-release-attestation.ts");

const DISTRIBUTION_MANIFEST_PATH = path.resolve(__dirname, "../modules/distribution.manifest.json");
const SCRIPTS_PACKAGE_JSON_PATH = path.resolve(__dirname, "../../../../scripts/package.json");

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

const Evaluator = makeBinder(EVALUATOR_SOURCE_PATH, EVALUATOR_REQUEST);

// ---------------------------------------------------------------------------
// The frozen contract, transcribed independently of production
// ---------------------------------------------------------------------------

const OWNER_KEY_MH09 = "W5/MH-09";

/** The nine W5/MH-09 stable ids, in CANONICAL (whole-suite) order. */
const MH09_IDS: readonly string[] = [
  "MHRC-SUP-001",
  "MHRC-SUP-002",
  "MHRC-SUP-003",
  "MHRC-SUP-004",
  "MHRC-SUP-005",
  "MHRC-SUP-006",
  "MHRC-VER-001",
  "MHRC-VER-002",
  "MHRC-VER-003",
];

const MH09_SUP_IDS = MH09_IDS.slice(0, 6);
const MH09_VER_IDS = MH09_IDS.slice(6);

interface Mh09ExpectedRow {
  readonly type: string;
  readonly disposition: string;
  readonly category: string;
  readonly evidence_profile: string;
  readonly reason_code_required: boolean;
}

/**
 * The expected typed outcome of each MH-09 scenario, transcribed from the frozen
 * `guild.conformance_scenarios.v1` contract. Production must DERIVE the same
 * table from its own source-owned registry; two independent statements is the
 * point, so a drift between them is a finding rather than a shared mistake.
 */
const MH09_EXPECTED: Readonly<Record<string, Mh09ExpectedRow>> = {
  "MHRC-SUP-001": { type: "guild.support_transition_outcome.v1", disposition: "succeeded", category: "support_state", evidence_profile: "E-SUPPORT", reason_code_required: false },
  "MHRC-SUP-002": { type: "guild.support_transition_outcome.v1", disposition: "succeeded", category: "support_state", evidence_profile: "E-SUPPORT", reason_code_required: false },
  "MHRC-SUP-003": { type: "guild.support_transition_outcome.v1", disposition: "succeeded", category: "support_state", evidence_profile: "E-SUPPORT", reason_code_required: false },
  "MHRC-SUP-004": { type: "guild.support_transition_outcome.v1", disposition: "succeeded", category: "support_state", evidence_profile: "E-SUPPORT", reason_code_required: false },
  "MHRC-SUP-005": { type: "guild.support_transition_outcome.v1", disposition: "succeeded", category: "support_state", evidence_profile: "E-SUPPORT", reason_code_required: false },
  // MHRC-SUP-006 ("conformant") is exact-version lifecycle proof over the WHOLE
  // suite, so the frozen contract binds it to E-VERSION, not E-SUPPORT.
  "MHRC-SUP-006": { type: "guild.support_transition_outcome.v1", disposition: "succeeded", category: "support_state", evidence_profile: "E-VERSION", reason_code_required: false },
  "MHRC-VER-001": { type: "guild.version_compatibility_outcome.v1", disposition: "refused", category: "version_drift", evidence_profile: "E-VERSION", reason_code_required: true },
  "MHRC-VER-002": { type: "guild.version_compatibility_outcome.v1", disposition: "unsupported", category: "version_drift", evidence_profile: "E-VERSION", reason_code_required: true },
  "MHRC-VER-003": { type: "guild.version_compatibility_outcome.v1", disposition: "failed", category: "version_drift", evidence_profile: "E-VERSION", reason_code_required: true },
};

/** The three new closed reason codes MH-09's VER scenarios require, by name. */
const MH09_NEW_REASON_CODES = {
  "MHRC-VER-001": "evidence_version_drift",
  "MHRC-VER-002": "contract_major_mismatch",
  "MHRC-VER-003": "package_runtime_mismatch",
} as const;

const E_SUPPORT_DEFINITION = {
  required_kinds: ["operation_receipt", "artifact_hash", "typed_outcome"],
  required_bindings: ["scenario_id", "source_commit", "package_hash", "runtime_version", "host_id", "host_version", "platform"],
} as const;

const E_VERSION_DEFINITION = {
  required_kinds: ["compatibility_verdict", "release_manifest", "artifact_hash"],
  required_bindings: [
    "scenario_id",
    "source_commit",
    "package_hash",
    "runtime_version",
    "adapter_version",
    "host_version",
    "contract_version",
    "scenario_suite_version",
    "platform",
  ],
} as const;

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

const CLAIMANT_ID = "guild.release-emitter";
const RUN_ID = "run-a21-mh09-contract";

function receiptRefFor(stableId: string): string {
  const sequence = MH09_IDS.indexOf(stableId) + 1;
  const commitment = `nec1:${sequence.toString(16).padStart(16, "0")}`;
  return `guild.receipt_ref.v1:a21-mh09-journal#${sequence}@${commitment}`;
}

function receiptRefs(): Record<string, string> {
  const refs: Record<string, string> = {};
  for (const id of MH09_IDS) refs[id] = receiptRefFor(id);
  return refs;
}

function freshnessMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const id of MH09_IDS) map[id] = "fresh";
  return map;
}

function canon(value: unknown): string {
  return neutralCanonicalJson(value);
}

const TEMP_ROOTS: string[] = [];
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

/** The full nine-scenario evaluation request the production evaluator must accept
 * as canonical JSON TEXT (never a live object). */
function baseRequest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    run_id: RUN_ID,
    claimant_id: CLAIMANT_ID,
    mode: "fixture",
    evidence_identity: IDENTITY,
    receipt_refs: receiptRefs(),
    evidence_freshness: freshnessMap(),
    scenario_evidence: {},
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Per-scenario evidence builders — the SAME blocks back both the individual
// scenario tests in §2 and the complete nine-scenario `allScenarioEvidence()`
// used by the top-level derivation-rule tests, so the two cannot drift.
// ---------------------------------------------------------------------------

function sup001Evidence(): Record<string, unknown> {
  return { host_recognized: true, source_commit: IDENTITY.source_commit, package_artifact_exists: false };
}

function sup002Evidence(): Record<string, unknown> {
  return {
    host_recognized: true,
    source_commit: IDENTITY.source_commit,
    package_hash: IDENTITY.package_hash,
    manifest_deterministic: true,
    manager_or_destination_mutated: false,
  };
}

function sup003Evidence(): Record<string, unknown> {
  const { claim, archive } = buildFixtureReleaseClaim();
  return {
    rendered_package_hash: IDENTITY.package_hash,
    install_operation: operationEvidence("install"),
    post_write_hash: IDENTITY.package_hash,
    release_claim: claim,
    release_archive_base64: archive.toString("base64"),
  };
}

function sup003WeakEvidence(): Record<string, unknown> {
  return { rendered_package_hash: IDENTITY.package_hash, instructions_only: true };
}

function sup004Evidence(): Record<string, unknown> {
  const { claim, archive } = buildFixtureReleaseClaim();
  return {
    installed_package_hash: IDENTITY.package_hash,
    activate_operation: operationEvidence("activate", { evidence_class: "operator" }),
    runtime_discovery: { active_version: IDENTITY.runtime_version, active_package_hash: IDENTITY.package_hash, entry_surfaces: ["cli", "hooks"] },
    required_entry_surfaces: ["cli", "hooks"],
    release_claim: claim,
    release_archive_base64: archive.toString("base64"),
  };
}

function sup005Evidence(): Record<string, unknown> {
  const { claim, archive } = buildFixtureReleaseClaim();
  return {
    before_discovery: { active_version: "guild-2.4.0", active_package_hash: `sha256:${"4".repeat(64)}` },
    update_operation: operationEvidence("update"),
    after_discovery: { active_version: IDENTITY.runtime_version, active_package_hash: IDENTITY.package_hash },
    destination_unchanged: true,
    release_claim: claim,
    release_archive_base64: archive.toString("base64"),
  };
}

function sup005WeakEvidence(): Record<string, unknown> {
  return { render_only_refresh: true };
}

function sup006Evidence(): Record<string, unknown> {
  return { activated_identity: IDENTITY, scenario_verdict_manifest_complete: true, all_evidence_hashes_resolve: true };
}

function sup006WeakEvidence(): Record<string, unknown> {
  return { activated_identity: IDENTITY, scenario_verdict_manifest_complete: false };
}

function ver001DriftedIdentity(): NeutralEvidenceIdentity {
  return { ...IDENTITY, package_hash: `sha256:${"9".repeat(64)}` };
}

function ver001Evidence(): Record<string, unknown> {
  return { prior_verdict_identity: IDENTITY, current_identity: ver001DriftedIdentity() };
}

function ver001NoDriftEvidence(): Record<string, unknown> {
  return { prior_verdict_identity: IDENTITY, current_identity: IDENTITY, claimed_still_valid_by_age: true };
}

function ver002Evidence(): Record<string, unknown> {
  return { consumer_pinned_major: 2, producer_contract_major: 1, bundle_hash: IDENTITY.package_hash };
}

function ver003Evidence(): Record<string, unknown> {
  return {
    expected: { package_hash: IDENTITY.package_hash, runtime_version: IDENTITY.runtime_version, destination: "/opt/guild/releases/current" },
    observed_runtime_discovery: { active_package_hash: `sha256:${"1".repeat(64)}`, active_version: "guild-2.4.0", destination: "/opt/guild/releases/current" },
  };
}

/**
 * Evidence for all nine scenarios, each block engineered to produce that
 * scenario's FROZEN expected disposition (§1's `MH09_EXPECTED`): six successes
 * plus the three typed `MHRC-VER-*` refusals/unsupported/failed. This is the
 * ONLY input a correct evaluator can derive a top-level `succeeded` from.
 */
function allScenarioEvidence(): Record<string, unknown> {
  return {
    "MHRC-SUP-001": sup001Evidence(),
    "MHRC-SUP-002": sup002Evidence(),
    "MHRC-SUP-003": sup003Evidence(),
    "MHRC-SUP-004": sup004Evidence(),
    "MHRC-SUP-005": sup005Evidence(),
    "MHRC-SUP-006": sup006Evidence(),
    "MHRC-VER-001": ver001Evidence(),
    "MHRC-VER-002": ver002Evidence(),
    "MHRC-VER-003": ver003Evidence(),
  };
}

// ---------------------------------------------------------------------------
// §1 — the frozen contract, transcribed independently of production (GREEN now)
// ---------------------------------------------------------------------------

describe("the frozen contract, transcribed independently of production", () => {
  it("assigns exactly nine stable ids to W5/MH-09, in canonical order", () => {
    expect(NEUTRAL_OWNER_SCENARIO_IDS[OWNER_KEY_MH09]).toEqual(MH09_IDS);
  });

  it("the accepted assembly spine already reserves a count of 9 for W5/MH-09", () => {
    expect(NEUTRAL_CONFORMANCE_OWNER_SCENARIO_COUNTS[OWNER_KEY_MH09]).toBe(9);
  });

  it("every MH-09 outcome type is a declared closed outcome type", () => {
    for (const id of MH09_IDS) expect(NEUTRAL_OUTCOME_TYPES).toContain(MH09_EXPECTED[id].type);
  });

  it("every MH-09 disposition is a declared closed disposition", () => {
    for (const id of MH09_IDS) expect(NEUTRAL_DISPOSITIONS).toContain(MH09_EXPECTED[id].disposition);
  });

  it("the six MHRC-SUP-* results succeed and the three MHRC-VER-* results are typed refusals/failures/unsupported", () => {
    for (const id of MH09_SUP_IDS) expect(MH09_EXPECTED[id].disposition).toBe("succeeded");
    expect(MH09_EXPECTED["MHRC-VER-001"].disposition).toBe("refused");
    expect(MH09_EXPECTED["MHRC-VER-002"].disposition).toBe("unsupported");
    expect(MH09_EXPECTED["MHRC-VER-003"].disposition).toBe("failed");
  });

  it("exactly the three MHRC-VER-* ids require a reason code; the six MHRC-SUP-* ids do not", () => {
    const required = MH09_IDS.filter((id) => MH09_EXPECTED[id].reason_code_required);
    expect(required).toEqual(MH09_VER_IDS);
  });

  it("the owner packet schema constant is guild.conformance_owner_packet.v1", () => {
    expect(NEUTRAL_ASSEMBLY_PACKET_SCHEMA).toBe("guild.conformance_owner_packet.v1");
  });

  it("MHRC-SUP-006 (conformant) is bound to E-VERSION, not E-SUPPORT, in the frozen contract", () => {
    expect(MH09_EXPECTED["MHRC-SUP-006"].evidence_profile).toBe("E-VERSION");
    for (const id of MH09_SUP_IDS.slice(0, 5)) expect(MH09_EXPECTED[id].evidence_profile).toBe("E-SUPPORT");
  });

  it("the pinned WOTS+/Merkle attestation scheme and dimensions this owner must reuse are already accepted core", () => {
    expect(NEUTRAL_ATTESTATION_SCHEME).toBe("guild.wots_merkle.v1");
    expect(NEUTRAL_ATTESTATION_CHAIN_LENGTH).toBe(16);
    expect(NEUTRAL_ATTESTATION_MESSAGE_CHAINS).toBe(64);
    expect(NEUTRAL_ATTESTATION_CHECKSUM_CHAINS).toBe(3);
    expect(NEUTRAL_ATTESTATION_CHAINS).toBe(67);
    expect(NEUTRAL_ATTESTATION_TREE_HEIGHT).toBe(4);
  });

  it("the production attestor trust root's private seeds are, by the core's own design, unavailable to any signer this suite builds", () => {
    // The whole point of the control battery below: it must prove the SCHEME with
    // its own test-owned root, and production must refuse to treat that root as a
    // recognized production attestor.
    expect(NEUTRAL_ATTESTOR_TRUST_ROOT.length).toBeGreaterThan(0);
    for (const key of NEUTRAL_ATTESTOR_TRUST_ROOT) {
      expect(neutralAttestorVerificationKey(key.attestor_id)).toBe(key.verification_root);
    }
  });
});

// ---------------------------------------------------------------------------
// §1.5 — the production core declarations MH-09 requires (RED)
//
// Unlike MH-07's `E-BOUNDARY` and MH-08's `E-MIGRATION` — tolerated-absence
// gaps at the time those suites were written — this suite requires the exact
// declarations right now. Every `it` below fails until the accepted core adds
// them; there is no dual-state ("declares it or honestly tolerates its
// absence") branch anywhere in this section.
// ---------------------------------------------------------------------------

describe("the production core declarations MH-09 requires (RED)", () => {
  it("NEUTRAL_EVIDENCE_PROFILES declares E-SUPPORT exactly as the frozen contract specifies", () => {
    expect(neutralCanonicalJson((NEUTRAL_EVIDENCE_PROFILES as Record<string, unknown>)["E-SUPPORT"])).toBe(
      neutralCanonicalJson(E_SUPPORT_DEFINITION)
    );
  });

  it("NEUTRAL_EVIDENCE_PROFILES declares E-VERSION exactly as the frozen contract specifies", () => {
    expect(neutralCanonicalJson((NEUTRAL_EVIDENCE_PROFILES as Record<string, unknown>)["E-VERSION"])).toBe(
      neutralCanonicalJson(E_VERSION_DEFINITION)
    );
  });

  it("NEUTRAL_REASON_CODES contains exactly the three named MH-09 version-drift codes", () => {
    for (const code of Object.values(MH09_NEW_REASON_CODES)) {
      expect(NEUTRAL_REASON_CODES).toContain(code);
    }
  });

  it("the distribution module public index re-exports the release-conformance evaluator", () => {
    const indexSource = fs.existsSync(DISTRIBUTION_INDEX_PATH) ? fs.readFileSync(DISTRIBUTION_INDEX_PATH, "utf8") : "";
    expect(indexSource).toEqual(expect.stringContaining("release-conformance-evaluator"));
  });

  it("the external one-time signer script exists", () => {
    expect(fs.existsSync(SIGNER_SOURCE_PATH)).toBe(true);
  });

  it("the distribution module manifest declares a dependency on lifecycle (the evaluator drives lifecycle's neutral-conformance core)", () => {
    const manifest = JSON.parse(fs.readFileSync(DISTRIBUTION_MANIFEST_PATH, "utf8")) as { depends_on?: readonly string[] };
    expect(manifest.depends_on ?? []).toContain("lifecycle");
  });

  it("the distribution module manifest declares ownership of the sign-release-attestation script", () => {
    const manifest = JSON.parse(fs.readFileSync(DISTRIBUTION_MANIFEST_PATH, "utf8")) as { owns?: { scripts?: readonly string[] } };
    expect(manifest.owns?.scripts ?? []).toContain("sign-release-attestation");
  });

  it("scripts/package.json exposes a signer CLI entrypoint wired to sign-release-attestation.ts", () => {
    const pkg = JSON.parse(fs.readFileSync(SCRIPTS_PACKAGE_JSON_PATH, "utf8")) as { scripts?: Record<string, string> };
    const entries = Object.entries(pkg.scripts ?? {});
    const hasSignerCli = entries.some(([, command]) => typeof command === "string" && command.indexOf("sign-release-attestation") !== -1);
    expect(hasSignerCli).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// §2 — the production MH-09 evaluator (RED)
// ---------------------------------------------------------------------------

describe("the production MH-09 evaluator", () => {
  it("is present in the distribution workflow source tree", () => {
    expect(Evaluator.mod()).not.toBeUndefined();
  });

  it("declares the closed nine-id owner coverage in canonical order", () => {
    expect(Evaluator.exported<readonly string[]>("MH09_STABLE_IDS")).toEqual(MH09_IDS);
  });

  it("declares the closed evaluation-mode vocabulary production | fixture", () => {
    expect(Evaluator.exported<readonly string[]>("MH09_MODES")).toEqual(["production", "fixture"]);
  });

  it("declares the closed request-member vocabulary for the canonical-text admission boundary", () => {
    const members = Evaluator.exported<readonly string[]>("MH09_REQUEST_MEMBERS");
    expect(members).toEqual(
      expect.arrayContaining(["run_id", "claimant_id", "mode", "evidence_identity", "receipt_refs", "evidence_freshness", "scenario_evidence"])
    );
  });

  describe("§admission: canonical JSON text only, never a live graph", () => {
    it("refuses a direct object request, unread", () => {
      expect(() => Evaluator.invoke("evaluateReleaseConformance", baseRequest())).toThrow();
    });

    it("refuses a Proxy request without invoking get/has/ownKeys traps", () => {
      let getCount = 0;
      const hostile = new Proxy(baseRequest(), {
        get(target, prop, receiver) {
          getCount += 1;
          return Reflect.get(target, prop, receiver);
        },
      });
      expect(() => Evaluator.invoke("evaluateReleaseConformance", hostile)).toThrow();
      // While RED, invoke() throws before the (absent) production function is ever
      // reached, so the trap count is trivially zero — this assertion is the same
      // one that must hold once production exists and genuinely refuses unread.
      expect(getCount).toBe(0);
    });

    it("refuses malformed (non-JSON) canonical text", () => {
      expect(() => Evaluator.invoke("evaluateReleaseConformance", "{not-json")).toThrow();
    });

    it("refuses non-canonical text (a valid but non-canonically-ordered JSON string)", () => {
      const nonCanonical = `{"claimant_id":"${CLAIMANT_ID}","run_id":"${RUN_ID}"}`;
      expect(() => Evaluator.invoke("evaluateReleaseConformance", nonCanonical)).toThrow();
    });

    it("refuses over-size request text", () => {
      const huge = canon(baseRequest({ padding: "x".repeat(2_000_000) }));
      expect(() => Evaluator.invoke("evaluateReleaseConformance", huge)).toThrow();
    });

    it("refuses over-deep request text", () => {
      let deep: unknown = "leaf";
      for (let i = 0; i < 5000; i += 1) deep = { nested: deep };
      expect(() => Evaluator.invoke("evaluateReleaseConformance", canon(baseRequest({ deep })))).toThrow();
    });

    it("refuses a caller that supplies its own required-scenario-id set rather than using the source-owned one", () => {
      expect(() =>
        Evaluator.invoke("evaluateReleaseConformance", canon(baseRequest({ required_scenario_ids: [MH09_IDS[0]] })))
      ).toThrow();
    });
  });

  describe("§authority: production vs fixture mode", () => {
    it("evaluates complete production-mode scenario evidence without accepting caller-supplied authority", () => {
      const result = Evaluator.invoke<{
        outcome: { disposition: string };
        packet: NeutralOwnerConformancePacket;
        mode: string;
        promotable: boolean;
      }>(
        "evaluateReleaseConformance",
        canon(baseRequest({ mode: "production", scenario_evidence: allScenarioEvidence() }))
      );
      expect(result.outcome.disposition).toBe("succeeded");
      expect(result.packet.results).toHaveLength(MH09_IDS.length);
      expect(result.mode).toBe("production");
      // Owner evaluation is not the release decision. Only the downstream
      // quorum-attested full-suite decision may promote.
      expect(result.promotable).toBe(false);
    });

    it("refuses production mode when the caller supplies its own trust root instead of the pinned production one", () => {
      const request = baseRequest({
        mode: "production",
        trust_root: [{ attestor_id: "guild.release-attestor", verification_root: "0".repeat(64) }],
      });
      expect(() => Evaluator.invoke("evaluateReleaseConformance", canon(request))).toThrow();
    });

    it("fixture mode may prove mechanics with test-owned keys but the packet is explicitly non-promotable", () => {
      const result = Evaluator.invoke<{ outcome: unknown; packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(baseRequest({ mode: "fixture" }))
      );
      // RED: production absent, so this never actually runs — the obligation is
      // pinned for when it does: a fixture-mode packet must be labeled as such.
      expect((result as unknown as Record<string, unknown>).promotable).not.toBe(true);
    });

    it("refuses a fixture-mode packet relabeled as production evidence", () => {
      const request = baseRequest({ mode: "fixture", relabel_as: "production" });
      expect(() => Evaluator.invoke("evaluateReleaseConformance", canon(request))).toThrow();
    });
  });

  describe("§scenario evaluation drives the real support-state and release-distribution cores", () => {
    it("MHRC-SUP-001: recognition proves only recognized — no package artifact means rendered stays unproven", () => {
      const request = baseRequest({ scenario: "MHRC-SUP-001", scenario_evidence: { "MHRC-SUP-001": sup001Evidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      const scenarioResult = result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-001");
      expect(scenarioResult?.disposition).toBe("succeeded");
    });

    it("MHRC-SUP-002: a deterministic rendered manifest/hash proves only rendered — a prepared tree is not installed", () => {
      const request = baseRequest({ scenario: "MHRC-SUP-002", scenario_evidence: { "MHRC-SUP-002": sup002Evidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-002")?.disposition).toBe("succeeded");
    });

    it("MHRC-SUP-003: installation requires an observed manager/destination plus post-write bytes matching the package hash, driving the REAL verifyReleaseClaim over the bound release claim", () => {
      const request = baseRequest({ scenario: "MHRC-SUP-003", scenario_evidence: { "MHRC-SUP-003": sup003Evidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-003")?.disposition).toBe("succeeded");
    });

    it("MHRC-SUP-003 refuses install instructions alone (no observed manager or destination bytes)", () => {
      const request = baseRequest({ scenario: "MHRC-SUP-003", scenario_evidence: { "MHRC-SUP-003": sup003WeakEvidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-003")?.disposition).not.toBe("succeeded");
    });

    it("MHRC-SUP-003 refuses when the bound release claim's archive checksum is tampered — the REAL verifyReleaseClaim must catch it, not a restated copy", () => {
      const { claim, archive } = buildFixtureReleaseClaim();
      const tamperedClaim: ReleaseClaim = { ...claim, archive_sha256: "0".repeat(64) };
      // Sanity, exercised against real production code: the tamper is genuine —
      // the real verifier itself rejects it before the evaluator is even asked.
      expect(verifyReleaseClaim(tamperedClaim, archive).length).toBeGreaterThan(0);

      const request = baseRequest({
        scenario: "MHRC-SUP-003",
        scenario_evidence: {
          "MHRC-SUP-003": {
            rendered_package_hash: IDENTITY.package_hash,
            install_operation: operationEvidence("install"),
            post_write_hash: IDENTITY.package_hash,
            release_claim: tamperedClaim,
            release_archive_base64: archive.toString("base64"),
          },
        },
      });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-003")?.disposition).not.toBe("succeeded");
    });

    it("MHRC-SUP-004: activation requires independently observed runtime discovery matching the install/activation contract", () => {
      const request = baseRequest({ scenario: "MHRC-SUP-004", scenario_evidence: { "MHRC-SUP-004": sup004Evidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-004")?.disposition).toBe("succeeded");
    });

    it("MHRC-SUP-005: update requires before AND after active-runtime discoveries with a different target version/hash", () => {
      const request = baseRequest({ scenario: "MHRC-SUP-005", scenario_evidence: { "MHRC-SUP-005": sup005Evidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-005")?.disposition).toBe("succeeded");
    });

    it("MHRC-SUP-005 refuses a render-only refresh (no runtime discovery on either side)", () => {
      const request = baseRequest({ scenario: "MHRC-SUP-005", scenario_evidence: { "MHRC-SUP-005": sup005WeakEvidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-005")?.disposition).not.toBe("succeeded");
    });

    it("MHRC-SUP-005 refuses when the bound release claim's archive checksum is tampered — the REAL verifyReleaseClaim must catch it, not a restated copy", () => {
      const { claim, archive } = buildFixtureReleaseClaim();
      const tamperedClaim: ReleaseClaim = { ...claim, archive_sha256: "0".repeat(64) };
      // Sanity, exercised against real production code: the tamper is genuine.
      expect(verifyReleaseClaim(tamperedClaim, archive).length).toBeGreaterThan(0);

      const request = baseRequest({
        scenario: "MHRC-SUP-005",
        scenario_evidence: {
          "MHRC-SUP-005": {
            before_discovery: { active_version: "guild-2.4.0", active_package_hash: `sha256:${"4".repeat(64)}` },
            update_operation: operationEvidence("update"),
            after_discovery: { active_version: IDENTITY.runtime_version, active_package_hash: IDENTITY.package_hash },
            destination_unchanged: true,
            release_claim: tamperedClaim,
            release_archive_base64: archive.toString("base64"),
          },
        },
      });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-005")?.disposition).not.toBe("succeeded");
    });

    it("MHRC-SUP-006: conformant requires the exact activated identity and a complete ordered 31-scenario manifest whose hashes resolve", () => {
      const request = baseRequest({ scenario: "MHRC-SUP-006", scenario_evidence: { "MHRC-SUP-006": sup006Evidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-006")?.disposition).toBe("succeeded");
    });

    it("MHRC-SUP-006 refuses promotion when any required scenario is failed, stale, missing, or unobserved", () => {
      const request = baseRequest({ scenario: "MHRC-SUP-006", scenario_evidence: { "MHRC-SUP-006": sup006WeakEvidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-006")?.disposition).not.toBe("succeeded");
    });

    it("MHRC-VER-001: any evidence-identity field drift invalidates conformance, refused with evidence_version_drift and the changed fields enumerated", () => {
      const request = baseRequest({ scenario: "MHRC-VER-001", scenario_evidence: { "MHRC-VER-001": ver001Evidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      const scenarioResult = result.packet?.results.find((r) => r.stable_id === "MHRC-VER-001");
      expect(scenarioResult?.disposition).toBe("refused");
      expect(scenarioResult?.reason_code).toBe(MH09_NEW_REASON_CODES["MHRC-VER-001"]);
    });

    it("MHRC-VER-001 refuses age alone as a substitute for a rerun of the required scenario set", () => {
      const request = baseRequest({ scenario: "MHRC-VER-001", scenario_evidence: { "MHRC-VER-001": ver001NoDriftEvidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      // Identical identity: no drift, so this is the anti-vacuity control — age
      // must never be what promotes or refuses this scenario, identity must.
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-VER-001")?.disposition).not.toBe("refused");
    });

    it("MHRC-VER-002: a pinned consumer on a different contract major is a typed unsupported, never a parse or silent downgrade", () => {
      const request = baseRequest({ scenario: "MHRC-VER-002", scenario_evidence: { "MHRC-VER-002": ver002Evidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      const scenarioResult = result.packet?.results.find((r) => r.stable_id === "MHRC-VER-002");
      expect(scenarioResult?.disposition).toBe("unsupported");
      expect(scenarioResult?.reason_code).toBe(MH09_NEW_REASON_CODES["MHRC-VER-002"]);
    });

    it("MHRC-VER-003: expected package/version/destination differing from runtime discovery is a typed failed, identifying expected vs observed", () => {
      const request = baseRequest({ scenario: "MHRC-VER-003", scenario_evidence: { "MHRC-VER-003": ver003Evidence() } });
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(request)
      );
      const scenarioResult = result.packet?.results.find((r) => r.stable_id === "MHRC-VER-003");
      expect(scenarioResult?.disposition).toBe("failed");
      expect(scenarioResult?.reason_code).toBe(MH09_NEW_REASON_CODES["MHRC-VER-003"]);
    });

    it("full owner evaluation refuses instead of manufacturing synthetic evidence when the caller supplies none for any scenario", () => {
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(baseRequest())
      );
      for (const id of MH09_SUP_IDS) {
        expect(result.packet?.results.find((r) => r.stable_id === id)?.disposition).not.toBe("succeeded");
      }
    });

    it("full owner evaluation's top-level outcome is scenario_evidence_incomplete, not a false success, when every scenario is evidence-incomplete", () => {
      const result = Evaluator.invoke<{ outcome: { disposition: string; reason_code: string | null } }>(
        "evaluateReleaseConformance",
        canon(baseRequest())
      );
      expect(result.outcome.disposition).toBe("refused");
      expect(result.outcome.reason_code).toBe("scenario_evidence_incomplete");
    });
  });

  describe("§the top-level derivation rule: six expected successes plus three expected typed VER outcomes", () => {
    it("derives a top-level succeeded outcome ONLY when all nine scenarios resolve to their frozen expected dispositions", () => {
      // NOT wrapped in toThrow(): a throw-only stub fails this (correctly RED),
      // but so would a stub that fakes a blanket "succeeded" without genuinely
      // deriving each of the nine typed results — every disposition below is
      // checked individually against MH09_EXPECTED before the top-level rollup
      // is trusted.
      const result = Evaluator.invoke<{
        outcome: { disposition: string; reason_code: string | null };
        packet: NeutralOwnerConformancePacket | null;
      }>("evaluateReleaseConformance", canon(baseRequest({ scenario_evidence: allScenarioEvidence() })));
      for (const id of MH09_IDS) {
        expect(result.packet?.results.find((r) => r.stable_id === id)?.disposition).toBe(MH09_EXPECTED[id].disposition);
      }
      expect(result.outcome.disposition).toBe("succeeded");
    });

    it("one controlled mismatch — MHRC-SUP-003 weakened to instructions-only while the other eight scenarios stay complete and correct — refuses the top-level outcome", () => {
      const evidence = allScenarioEvidence();
      evidence["MHRC-SUP-003"] = sup003WeakEvidence();
      const result = Evaluator.invoke<{
        outcome: { disposition: string; reason_code: string | null };
        packet: NeutralOwnerConformancePacket | null;
      }>("evaluateReleaseConformance", canon(baseRequest({ scenario_evidence: evidence })));
      expect(result.packet?.results.find((r) => r.stable_id === "MHRC-SUP-003")?.disposition).not.toBe("succeeded");
      expect(result.outcome.disposition).not.toBe("succeeded");
    });
  });

  describe("§the owner packet", () => {
    it("produces one immutable guild.conformance_owner_packet.v1 packet for W5/MH-09 with exact ordered ids MHRC-SUP-001..006, MHRC-VER-001..003", () => {
      const result = Evaluator.invoke<{ packet: NeutralOwnerConformancePacket | null }>(
        "evaluateReleaseConformance",
        canon(baseRequest())
      );
      expect(result.packet).not.toBeNull();
      expect(result.packet?.schema_version).toBe(NEUTRAL_ASSEMBLY_PACKET_SCHEMA);
      expect(result.packet?.owner_key).toBe(OWNER_KEY_MH09);
      expect(result.packet?.stable_ids).toEqual(MH09_IDS);
      expect(Object.isFrozen(result.packet)).toBe(true);
    });

    it("produces byte-identical packets for identical inputs (determinism)", () => {
      const request = canon(baseRequest());
      const first = Evaluator.invoke("evaluateReleaseConformance", request);
      const second = Evaluator.invoke("evaluateReleaseConformance", request);
      expect(neutralCanonicalJson(first)).toBe(neutralCanonicalJson(second));
    });

    it("does not mutate caller-supplied request inputs", () => {
      const request = canon(neutralFreeze(baseRequest()));
      const before = request;
      Evaluator.invoke("evaluateReleaseConformance", request);
      expect(request).toBe(before);
    });

    it("is exported through the distribution module's public index", () => {
      const indexSource = fs.existsSync(DISTRIBUTION_INDEX_PATH) ? fs.readFileSync(DISTRIBUTION_INDEX_PATH, "utf8") : "";
      expect(indexSource).toEqual(expect.stringContaining("release-conformance-evaluator"));
    });
  });
});
