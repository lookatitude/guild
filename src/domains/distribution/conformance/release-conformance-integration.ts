/**
 * src/domains/distribution/conformance/release-conformance-integration.ts
 *
 * A21-X — the production release-conformance integration seam.
 *
 * WHAT THIS FILE IS
 *   The assembly spine (`neutral-conformance-assembly`) can join six owner
 *   packets into one frozen 31-scenario aggregate, and each owner boundary
 *   ships its own real evaluator — but until this module, nothing in
 *   production PRODUCED those six packets. This is the join's driver: ONE
 *   canonical JSON request in, six REAL owner evaluations run, six immutable
 *   packets collected under one evidence identity, and the real assembler
 *   called over them. The result is `{ outcome, evidence, packets }` — the
 *   aggregate the release emitter records and the promotion gate re-derives.
 *
 *   The owner boundaries and the assembler this module binds, by name (each is
 *   imported through its owning module's public index, which is the shape the
 *   module-boundary checker requires of a cross-module consumer):
 *
 *     neutral-conformance-core                 W1/MH-02 (driven here, see below)
 *     host-adapter-conformance-evaluator       W2/MH-03
 *     receipt-journal-conformance-evaluator    W1/MH-06
 *     module-boundary-conformance-evaluator    W4/MH-07
 *     host-cutover-controller                  W4/MH-08
 *     release-conformance-evaluator            W5/MH-09
 *     neutral-conformance-assembly             the spine
 *
 *   W1/MH-02 has no standalone packet evaluator: its five scenarios ARE the
 *   neutral lifecycle machine and gate policy. This module therefore drives
 *   the REAL machine — real phase entries, a real gate refusal, real
 *   compact/resume, a real evidence-gated close, a real policy-vs-capability
 *   distinction — and reports the machine's own typed outcomes. Nothing is
 *   manufactured: a probe whose observed outcome is not the outcome the core's
 *   scenario registry declares fails the whole integration closed.
 *
 * WHAT THIS FILE IS NOT
 *   It takes NO promotion decision of its own and verifies NO signature. The
 *   MH-02 decision (`evaluateNeutralConformanceDecision`) still owns promotion
 *   and the attestor trust root; `evaluateTransportedReleaseConformance` below
 *   is how the emitter and the channel gate re-run that decision over a
 *   transported full-suite evidence — re-deriving the six owner packets from
 *   source-owned constants and re-assembling through the REAL assembler, so a
 *   claimed verdict or a claimed count is never trusted. The repository holds
 *   no production attestor material, so the final decision still fails closed
 *   without external quorum authority; a promotable 31/31 remains an operator
 *   act even though the production owner-evaluation path itself is executable.
 *
 * THE REQUEST BOUNDARY IS TEXT
 *   Exactly as the assembly spine and MH-09: the request is ONE canonical JSON
 *   string, size- and depth-bounded BEFORE parse, refused unread when it is
 *   not a string (no key enumerated, no property read, no proxy trap
 *   reachable), and required to re-canonicalize to the exact bytes that
 *   arrived. The member vocabulary is closed: `claim` and `owner_inputs`,
 *   nothing else. Every caller channel toward outcomes is refused by name:
 *   a supplied packet set, a supplied required-scenario tuple, and any
 *   owner-input member that carries results, stable ids, or outcomes.
 *   `owner_inputs` carries RAW inputs only — a run id, receipt references and
 *   freshness verdicts (evidence BINDINGS, produced elsewhere, transported
 *   verbatim, never minted here), disposable journal roots, the module tree
 *   under evaluation, and the raw scenario evidence the MH-08/MH-09
 *   evaluators consume under their own contracts.
 */

import { assembleNeutralConformanceEvidence, NEUTRAL_CONFORMANCE_OWNER_KEYS, NEUTRAL_CONFORMANCE_OWNER_SCENARIO_COUNTS, NEUTRAL_CONTRACT_VERSION, NEUTRAL_EVIDENCE_IDENTITY_FIELDS, NEUTRAL_REQUIRED_SUITE_SCENARIO_COUNT, NEUTRAL_SCENARIO_SUITE_ID, NEUTRAL_SCENARIO_SUITE_VERSION, neutralCanonicalJson, neutralFreeze, neutralOutcome } from "../../lifecycle";
import type { NeutralOwnerConformancePacket, NeutralReasonCode } from "../../lifecycle";
import { CONTROL_NOT_TEXT, CONTROL_CALLER_PACKETS, CONTROL_CALLER_REQUIRED_SET, CONTROL_CALLER_OUTCOMES, CONTROL_OWNER_FAILED, CONTROL_CLAIM_INCOMPLETE, isRecord, ownField, identityIsComplete, copyIdentity, copyStringMap, evaluateOwner, RELEASE_INTEGRATION_CONTROL_BATTERY } from "./release-conformance-integration-support";
export { installHostAdapterConformanceOwner } from "./release-conformance-integration-support";
import type { ReleaseIntegrationResult, HostAdapterConformanceOwner, OwnerEvaluationInputs } from "./release-conformance-integration-support";
export { evaluateTransportedReleaseConformance, runNeutralReleaseIntegrationControls } from "./release-conformance-integration-support";
export type { ReleaseIntegrationResult, ReleaseIntegrationFunction, HostAdapterConformanceOwnerRequest, HostAdapterConformanceOwner, TransportedReleaseDecision, ReleaseIntegrationControlReport } from "./release-conformance-integration-support";

// ---------------------------------------------------------------------------
// The pinned public vocabulary
// ---------------------------------------------------------------------------

/** The two request members. A canonical text declaring anything else refuses. */
export const RELEASE_INTEGRATION_REQUEST_MEMBERS: readonly string[] = neutralFreeze([
  "claim",
  "owner_inputs",
]);

/** The six owners, exactly the assembly spine's tuple — never a fork of it. */
export const RELEASE_INTEGRATION_OWNER_KEYS: readonly string[] = NEUTRAL_CONFORMANCE_OWNER_KEYS;

/**
 * The owner boundaries and the assembler this integration binds, as bare
 * module filenames. A documentation constant AND a source-level statement the
 * focused suite pins: the behavioral binding is the index imports above; this
 * tuple is the greppable record that all seven are named by this file.
 */
export const RELEASE_INTEGRATION_OWNER_BOUNDARIES: readonly string[] = neutralFreeze([
  "neutral-conformance-core",
  "host-adapter-conformance-evaluator",
  "receipt-journal-conformance-evaluator",
  "module-boundary-conformance-evaluator",
  "host-cutover-controller",
  "release-conformance-evaluator",
  "neutral-conformance-assembly",
]);

/** Admission bounds. The request is refused BEFORE parsing when it exceeds them. */
export const RELEASE_INTEGRATION_MAX_REQUEST_CHARS = 2_000_000;
export const RELEASE_INTEGRATION_MAX_REQUEST_DEPTH = 64;
const CONTROL_ASSEMBLY_REFUSED = "integration_assembly_refused";

/**
 * Every refusal path this module can take, named. The first five are the
 * pinned contract; the last two are this module's own diagnoses (an
 * unverifiable claim, and an aggregate the real assembler refused).
 */
export const RELEASE_INTEGRATION_REFUSAL_CONTROLS: readonly string[] = neutralFreeze([
  CONTROL_NOT_TEXT,
  CONTROL_CALLER_PACKETS,
  CONTROL_CALLER_REQUIRED_SET,
  CONTROL_CALLER_OUTCOMES,
  CONTROL_OWNER_FAILED,
  CONTROL_CLAIM_INCOMPLETE,
  CONTROL_ASSEMBLY_REFUSED,
]);

/**
 * The closed owner-input member vocabulary. Every member is a RAW input:
 * nothing here can carry a scenario id set, a result, or an outcome — those
 * arrive only as evaluator-produced packets, and a member that smuggles one is
 * refused by the forbidden-key scan before this vocabulary is even consulted.
 */
export const RELEASE_INTEGRATION_OWNER_INPUT_MEMBERS: readonly string[] = neutralFreeze([
  "run_id",
  "receipt_refs",
  "evidence_freshness",
  "journal_root",
  "migration_journal_root",
  "migration_scenario_evidence",
  "migration_scope",
  "plugin_root",
  "consumer_roots",
  "release_mode",
  "release_scenario_evidence",
]);

/**
 * Keys that NAME an outcome channel. Found at the top level of `owner_inputs`
 * or at the top level of any direct sub-record, the request is refused: a
 * caller that can hand this module a result, a covered id set, or a verdict
 * has authored the truth the evaluators exist to produce. The scan is
 * deliberately two levels deep and no deeper — below that live the raw
 * evidence documents the MH-08/MH-09 evaluators admit under their OWN closed
 * contracts, which is where their policing belongs.
 */
const FORBIDDEN_OWNER_INPUT_KEYS: readonly string[] = neutralFreeze([
  "results",
  "stable_ids",
  "outcomes",
  "outcome",
  "disposition",
  "reason_code",
  "receipt_ref",
  "packets",
  "required_scenario_ids",
]);

function hasOwnMember(value: unknown, field: string): boolean {
  return isRecord(value) && Object.keys(value).indexOf(field) !== -1;
}

/**
 * Maximum bracket-nesting depth of the raw text, computed ITERATIVELY so an
 * over-deep request is refused before anything recursive touches it. Same
 * discipline as the MH-09 admission.
 */
function textBracketDepth(text: string): number {
  let depth = 0;
  let max = 0;
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const ch = text.charAt(index);
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") {
      depth += 1;
      if (depth > max) max = depth;
    } else if (ch === "}" || ch === "]") depth -= 1;
  }
  return max;
}

function refuse(
  control: string,
  reasonCode: NeutralReasonCode,
  assertions: readonly string[],
  facts: Record<string, unknown>
): ReleaseIntegrationResult {
  const merged: Record<string, unknown> = {};
  for (const key of Object.keys(facts)) merged[key] = facts[key];
  merged.refusal_control = control;
  merged.suite_id = NEUTRAL_SCENARIO_SUITE_ID;
  merged.suite_version = NEUTRAL_SCENARIO_SUITE_VERSION;
  merged.required_scenario_count = NEUTRAL_REQUIRED_SUITE_SCENARIO_COUNT;
  return neutralFreeze({
    outcome: neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "refused",
      reason_code: reasonCode,
      assertions: [...assertions],
      binding: { contract_version: NEUTRAL_CONTRACT_VERSION },
      facts: merged,
    }),
    evidence: null,
    packets: null,
  }) as ReleaseIntegrationResult;
}

// ---------------------------------------------------------------------------
// Request decode — canonical text, closed members, closed caller channels
// ---------------------------------------------------------------------------

interface IntegrationDecode {
  readonly claim: Record<string, unknown>;
  readonly ownerInputs: Record<string, unknown>;
  readonly refusal: ReleaseIntegrationResult | null;
}

function refusedDecode(refusal: ReleaseIntegrationResult): IntegrationDecode {
  return { claim: {}, ownerInputs: {}, refusal };
}

function notText(requestKind: string, detail: string): IntegrationDecode {
  return refusedDecode(
    refuse(
      CONTROL_NOT_TEXT,
      "scenario_contract_version_unrecognized",
      [
        "the integration request is one canonical JSON text carrying exactly the claim and the raw owner inputs",
        "a direct object, array, proxy, or accessor-bearing input is refused without being inspected: no key is enumerated, no property is read or written, no descriptor is requested",
        "a text that is not the canonical form of what it decodes to is refused, so the validated snapshot is the transmitted one",
      ],
      // `typeof` answers for a proxy without reaching a trap; the detail is
      // this module's own phrase — no fragment of the request is echoed back.
      { request_kind: requestKind, request_detail: detail }
    )
  );
}

function decodeIntegrationRequest(request: unknown): IntegrationDecode {
  if (typeof request !== "string") {
    return notText(typeof request, "the request must be one canonical JSON text");
  }
  if (request.length > RELEASE_INTEGRATION_MAX_REQUEST_CHARS) {
    return notText("string", "the request text exceeds the character admission bound");
  }
  if (textBracketDepth(request) > RELEASE_INTEGRATION_MAX_REQUEST_DEPTH) {
    return notText("string", "the request text exceeds the depth admission bound");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(request);
  } catch {
    return notText("string", "the request text is not well-formed JSON");
  }
  if (!isRecord(parsed)) {
    return notText("string", "the request text must decode to a JSON object");
  }
  let recanonicalized: string;
  try {
    recanonicalized = neutralCanonicalJson(parsed);
  } catch {
    return notText("string", "the request text could not be re-canonicalized for comparison");
  }
  if (recanonicalized !== request) {
    return notText("string", "the request text is not the canonical form of what it decodes to");
  }

  const members = Object.keys(parsed).slice().sort();
  // A packet set is the one channel with its own name: refusing it as a
  // generic shape error would hide WHICH door the caller knocked on.
  if (members.indexOf("packets") !== -1) {
    return refusedDecode(
      refuse(
        CONTROL_CALLER_PACKETS,
        "scenario_required_set_mismatch",
        [
          "owner packets are produced by the six real owner evaluations, never accepted from the caller",
          "a plausible caller-supplied packet set is refused too, because accepting a matching copy accepts the channel that can differ",
        ],
        {}
      )
    );
  }
  if (members.join("|") !== RELEASE_INTEGRATION_REQUEST_MEMBERS.slice().sort().join("|")) {
    return notText("string", "the request declares exactly the claim and the owner inputs, and nothing else");
  }

  const claim = ownField(parsed, "claim");
  if (!isRecord(claim)) {
    return refusedDecode(
      refuse(
        CONTROL_CLAIM_INCOMPLETE,
        "scenario_evidence_incomplete",
        ["an integration run needs a claim that names its claimant and its activated runtime"],
        { incomplete_field: "claim" }
      )
    );
  }
  if (hasOwnMember(claim, "required_scenario_ids")) {
    return refusedDecode(
      refuse(
        CONTROL_CALLER_REQUIRED_SET,
        "scenario_required_set_mismatch",
        [
          "the required scenario tuple has exactly one source, and it is the assembly spine",
          "a caller-supplied tuple is refused even when it agrees, because accepting a matching copy accepts the channel that can differ",
        ],
        {}
      )
    );
  }

  const ownerInputs = ownField(parsed, "owner_inputs");
  if (!isRecord(ownerInputs)) {
    return notText("string", "the owner inputs must decode to a JSON object of raw inputs");
  }

  // The two-level forbidden-key scan: the caller may not author outcomes,
  // covered id sets, results, or receipt bindings under any member name.
  const offendingKeys: string[] = [];
  for (const memberKey of Object.keys(ownerInputs)) {
    if (FORBIDDEN_OWNER_INPUT_KEYS.indexOf(memberKey) !== -1) offendingKeys.push(memberKey);
    const memberValue = ownerInputs[memberKey];
    const nestedRecords: unknown[] = Array.isArray(memberValue) ? memberValue : [memberValue];
    for (const nested of nestedRecords) {
      if (!isRecord(nested)) continue;
      for (const nestedKey of Object.keys(nested)) {
        if (FORBIDDEN_OWNER_INPUT_KEYS.indexOf(nestedKey) !== -1) {
          offendingKeys.push(`${memberKey}.${nestedKey}`);
        }
      }
    }
  }
  if (offendingKeys.length > 0) {
    return refusedDecode(
      refuse(
        CONTROL_CALLER_OUTCOMES,
        "scenario_result_mismatch",
        [
          "scenario ids, results, and outcomes are produced by the real owner evaluations, never accepted from the caller",
          "an owner-input member that carries them is the false-conformance shortcut this refusal exists for",
        ],
        { offending_member_count: offendingKeys.length }
      )
    );
  }
  for (const memberKey of Object.keys(ownerInputs)) {
    if (RELEASE_INTEGRATION_OWNER_INPUT_MEMBERS.indexOf(memberKey) === -1) {
      return notText("string", "the owner-input member vocabulary is closed; an undeclared member is a channel");
    }
  }

  return { claim, ownerInputs, refusal: null };
}

// ---------------------------------------------------------------------------
// The integration
// ---------------------------------------------------------------------------

/**
 * Run the full A21-X integration over ONE canonical JSON request text.
 *
 * The fixed order: text admission → caller-channel refusals → claim identity
 * → all six real owner evaluations in canonical owner order → packet
 * count/identity verification → the REAL assembler → one frozen result. Any
 * incomplete or inconsistent step refuses closed with a named control; no
 * outcome, receipt reference, or scenario id is ever manufactured here.
 */
export function runNeutralConformanceReleaseIntegration(request: unknown): ReleaseIntegrationResult {
  const decoded = decodeIntegrationRequest(request);
  if (decoded.refusal !== null) return decoded.refusal;

  const claimantId = ownField(decoded.claim, "claimant_id");
  if (typeof claimantId !== "string" || claimantId.length === 0) {
    return refuse(
      CONTROL_CLAIM_INCOMPLETE,
      "scenario_evidence_incomplete",
      ["an anonymous claim cannot be checked against anything downstream"],
      { incomplete_field: "claimant_id" }
    );
  }
  const identityValue = ownField(decoded.claim, "activated_runtime");
  if (!identityIsComplete(identityValue)) {
    return refuse(
      CONTROL_CLAIM_INCOMPLETE,
      "scenario_evidence_incomplete",
      ["the claimed activated runtime must name every field of the identity tuple"],
      { incomplete_source: "claim.activated_runtime" }
    );
  }
  const identity = copyIdentity(identityValue);

  const runIdValue = ownField(decoded.ownerInputs, "run_id");
  if (typeof runIdValue !== "string" || runIdValue.length === 0) {
    return refuse(
      CONTROL_OWNER_FAILED,
      "scenario_evidence_incomplete",
      ["every owner evaluation is attributed to one run id, which the raw inputs must name"],
      { incomplete_field: "owner_inputs.run_id" }
    );
  }
  const receiptRefs = copyStringMap(ownField(decoded.ownerInputs, "receipt_refs"));
  const freshness = copyStringMap(ownField(decoded.ownerInputs, "evidence_freshness"));

  const inputs: OwnerEvaluationInputs = {
    runId: runIdValue,
    claimantId,
    identity,
    receiptRefs,
    freshness,
    ownerInputs: decoded.ownerInputs,
  };

  // -- all six owners, canonical order, fail closed on the first refusal -----
  const packets: NeutralOwnerConformancePacket[] = [];
  for (const ownerKey of NEUTRAL_CONFORMANCE_OWNER_KEYS) {
    const evaluation = evaluateOwner(ownerKey, inputs);
    if (evaluation.packet === null) {
      return refuse(
        CONTROL_OWNER_FAILED,
        "scenario_evidence_incomplete",
        [
          "the aggregate covers the whole suite or it covers nothing",
          "an owner evaluation that refuses or raises fails the whole integration closed",
        ],
        { owner_key: ownerKey, owner_detail: evaluation.detail }
      );
    }
    packets.push(evaluation.packet);
  }

  // -- the collected packets: exact counts, one exact identity ---------------
  for (const packet of packets) {
    const ownerKey = String(ownField(packet, "owner_key"));
    const expectedCount = NEUTRAL_CONFORMANCE_OWNER_SCENARIO_COUNTS[ownerKey];
    const stableIds = ownField(packet, "stable_ids");
    const results = ownField(packet, "results");
    const idCount = Array.isArray(stableIds) ? stableIds.length : -1;
    const resultCount = Array.isArray(results) ? results.length : -1;
    if (expectedCount === undefined || idCount !== expectedCount || resultCount !== expectedCount) {
      return refuse(
        CONTROL_OWNER_FAILED,
        "scenario_required_set_mismatch",
        ["each owner covers exactly the scenarios the closed table assigns it"],
        { owner_key: ownerKey, expected_scenario_count: expectedCount ?? null, declared_id_count: idCount }
      );
    }
    const packetIdentity = ownField(packet, "evidence_identity");
    for (const field of NEUTRAL_EVIDENCE_IDENTITY_FIELDS) {
      if (ownField(packetIdentity, field) !== ownField(identity, field)) {
        return refuse(
          CONTROL_OWNER_FAILED,
          "scenario_identity_binding_mismatch",
          ["one exact evidence identity binds every packet to the claim"],
          { owner_key: ownerKey, differing_field: field }
        );
      }
    }
  }

  // -- the REAL assembler over the six packets -------------------------------
  const assemblyText = neutralCanonicalJson({
    packets,
    claim: { claimant_id: claimantId, activated_runtime: identity },
  });
  const assembled = assembleNeutralConformanceEvidence(assemblyText);
  if (assembled.evidence === null) {
    return refuse(
      CONTROL_ASSEMBLY_REFUSED,
      "scenario_evidence_incomplete",
      ["an aggregate the real assembler refuses is not evidence, whatever produced its packets"],
      {
        assembly_refusal_control:
          typeof assembled.outcome.facts?.refusal_control === "string"
            ? assembled.outcome.facts.refusal_control
            : null,
      }
    );
  }

  return neutralFreeze({
    outcome: neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "all six real owner evaluations ran from raw inputs; no outcome, id, or receipt reference was manufactured",
        "the six packets carry exactly the closed per-owner scenario counts under one exact evidence identity",
        "the 31-scenario aggregate was built by the real assembler over the source-owned required tuple",
        "this integration takes no promotion decision and verifies no signature",
      ],
      binding: { contract_version: NEUTRAL_CONTRACT_VERSION },
      facts: {
        owner_keys: [...NEUTRAL_CONFORMANCE_OWNER_KEYS],
        packet_count: packets.length,
        result_count: assembled.evidence.results.length,
        required_scenario_count: NEUTRAL_REQUIRED_SUITE_SCENARIO_COUNT,
        suite_id: NEUTRAL_SCENARIO_SUITE_ID,
        suite_version: NEUTRAL_SCENARIO_SUITE_VERSION,
        claimant_id: claimantId,
      },
    }),
    evidence: assembled.evidence,
    packets: neutralFreeze(packets) as readonly NeutralOwnerConformancePacket[],
  }) as ReleaseIntegrationResult;
}

export interface ReleaseIntegrationControl {
  readonly id: string;
  readonly title: string;
}

/** The declared control battery, in the order it runs. */
export const RELEASE_INTEGRATION_CONTROLS: readonly ReleaseIntegrationControl[] = neutralFreeze(
  RELEASE_INTEGRATION_CONTROL_BATTERY.map((control) => ({ id: control.id, title: control.title }))
);
