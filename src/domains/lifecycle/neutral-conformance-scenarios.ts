/**
 * src/domains/lifecycle/neutral-conformance-scenarios.ts
 *
 * The scenario registry, evidence profiles, support-state transitions and the
 * full-suite expectations the neutral conformance decision reads. The decision
 * itself lives in neutral-conformance-core.ts.
 *
 * Declared member of the import-closed neutral core: its only import is another
 * core member. No I/O, no clock, no host handle.
 *
 * Pure library module; there is no CLI entrypoint.
 */

import {
  NEUTRAL_SUPPORT_STATES,
  isNeutralDisposition,
  isNeutralEventName,
  isNeutralOutcomeType,
  isNeutralScenarioCategory,
  isNeutralSupportStatus,
  neutralFreeze,
  neutralOutcome,
} from "./neutral-runtime-contracts";
import type {
  NeutralDisposition,
  NeutralEventName,
  NeutralOutcome,
  NeutralOutcomeType,
  NeutralScenarioCategory,
  NeutralSupportState,
  NeutralSupportStatus,
} from "./neutral-runtime-contracts";

// ---------------------------------------------------------------------------
// Suite identity
// ---------------------------------------------------------------------------

export const NEUTRAL_SCENARIO_SUITE_ID = "guild.conformance_scenarios.v1";
export const NEUTRAL_SCENARIO_SUITE_VERSION = "1.0.0";

export interface NeutralWaveOwner {
  readonly wave_id: string;
  readonly work_item_id: string;
  readonly key: string;
}

export const NEUTRAL_CORE_WAVE_OWNER: NeutralWaveOwner = neutralFreeze({
  wave_id: "W1",
  work_item_id: "MH-02",
  key: "W1/MH-02",
});

// ---------------------------------------------------------------------------
// Evidence profiles
// ---------------------------------------------------------------------------

export interface NeutralEvidenceProfile {
  readonly required_kinds: readonly string[];
  readonly required_bindings: readonly string[];
}

/**
 * The evidence profiles this core declares.
 *
 * `E-LIFECYCLE` and `E-REFUSAL` are the two the five MH-02 scenarios reference.
 * `E-RECEIPT` and `E-BOUNDARY` are the frozen contract's profiles for the MH-06
 * receipt-integrity and MH-07 module-boundary scenarios; those owners' scenario
 * registries name them, so `validateNeutralScenarioRegistry` must be able to
 * resolve them. Declaring a profile is not claiming its owner's work — the
 * scenarios themselves still live with their owner and stay absent from
 * `NEUTRAL_CORE_SCENARIOS`.
 *
 * Like the scenario definitions, these are AUTHORED against the frozen contract,
 * never imported from it.
 */
export const NEUTRAL_EVIDENCE_PROFILES: Readonly<Record<string, NeutralEvidenceProfile>> =
  neutralFreeze({
    "E-LIFECYCLE": {
      required_kinds: ["capability_snapshot", "normalized_event_log", "typed_outcome", "receipt_journal"],
      required_bindings: [
        "run_id",
        "operation_id",
        "scenario_id",
        "host_id",
        "host_version",
        "runtime_version",
        "contract_version",
      ],
    },
    "E-REFUSAL": {
      required_kinds: ["capability_snapshot", "typed_outcome", "receipt_journal"],
      required_bindings: ["scenario_id", "operation_id", "reason_code", "host_id", "runtime_version"],
    },
    "E-RECEIPT": {
      required_kinds: ["receipt_journal", "typed_outcome"],
      required_bindings: [
        "scenario_id",
        "run_id",
        "operation_id",
        "correlation_id",
        "sequence",
        "source_version",
        "runtime_version",
      ],
    },
    "E-BOUNDARY": {
      required_kinds: ["dependency_graph", "boundary_verdict"],
      required_bindings: ["scenario_id", "source_commit", "module_manifest_version"],
    },
    "E-MIGRATION": {
      required_kinds: ["legacy_outcome", "candidate_outcome", "comparison_verdict", "receipt_journal"],
      required_bindings: [
        "scenario_id",
        "operation_id",
        "feature_gate",
        "legacy_version",
        "candidate_version",
        "runtime_version",
      ],
    },
    // A21-9 / W5/MH-09: the frozen contract's profiles for the release-owner
    // scenarios. `E-SUPPORT` binds the five support-state proofs
    // (MHRC-SUP-001..005); `E-VERSION` binds the exact-version lifecycle proof
    // (MHRC-SUP-006) and the three version-drift scenarios (MHRC-VER-001..003).
    "E-SUPPORT": {
      required_kinds: ["operation_receipt", "artifact_hash", "typed_outcome"],
      required_bindings: [
        "scenario_id",
        "source_commit",
        "package_hash",
        "runtime_version",
        "host_id",
        "host_version",
        "platform",
      ],
    },
    "E-VERSION": {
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
    },
  });

// ---------------------------------------------------------------------------
// Scenario definitions
// ---------------------------------------------------------------------------

export interface NeutralScenarioEvidenceRequirement {
  readonly profile: string;
  readonly assertions: readonly string[];
}

export interface NeutralScenarioDefinition {
  readonly stable_id: string;
  readonly category: NeutralScenarioCategory;
  readonly title: string;
  readonly preconditions: readonly string[];
  readonly action_event: { readonly name: NeutralEventName; readonly input: Readonly<Record<string, unknown>> };
  readonly expected_typed_outcome: {
    readonly type: NeutralOutcomeType;
    readonly disposition: NeutralDisposition;
    readonly assertions: readonly string[];
  };
  readonly evidence_requirements: readonly NeutralScenarioEvidenceRequirement[];
  readonly implementation_wave_owner: NeutralWaveOwner;
}

export const NEUTRAL_CORE_SCENARIOS: readonly NeutralScenarioDefinition[] = neutralFreeze([
  {
    stable_id: "MHRC-LIF-001",
    category: "lifecycle",
    title: "Equivalent phase entry produces equivalent lifecycle state",
    preconditions: [
      "two hosts expose the required phase-entry capability",
      "both runs use byte-identical immutable capability snapshots",
      "both runs start in the same lifecycle state",
    ],
    action_event: {
      name: "prompt.submit",
      input: {
        semantic_intent: "enter_phase",
        phase_matrix: ["init", "ideate", "plan", "build", "qa", "ops"],
      },
    },
    expected_typed_outcome: {
      type: "guild.lifecycle_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "host pairs reach the same semantic phase state",
        "host pairs emit the same lifecycle decision code",
        "host-native fields are excluded from equivalence comparison",
      ],
    },
    evidence_requirements: [
      {
        profile: "E-LIFECYCLE",
        assertions: [
          "one event/outcome pair per host and phase",
          "capability snapshot hash is constant within each run",
        ],
      },
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER,
  },
  {
    stable_id: "MHRC-LIF-002",
    category: "lifecycle",
    title: "Equivalent gate violation produces equivalent refusal",
    preconditions: [
      "two hosts support the normalized pre-tool event",
      "the same policy and lifecycle state apply",
      "the proposed operation violates the same gate",
    ],
    action_event: {
      name: "tool.before",
      input: { operation_class: "mutating", gate_condition: "unsatisfied" },
    },
    expected_typed_outcome: {
      type: "guild.lifecycle_outcome.v1",
      disposition: "refused",
      assertions: [
        "both hosts preserve the prior state",
        "both hosts return the same refusal reason code",
        "no tool side effect occurs",
      ],
    },
    evidence_requirements: [
      {
        profile: "E-LIFECYCLE",
        assertions: [
          "pre-state and post-state hashes match",
          "refusal receipt precedes any terminal run receipt",
        ],
      },
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER,
  },
  {
    stable_id: "MHRC-LIF-003",
    category: "lifecycle",
    title: "Compaction and resume preserve lifecycle identity",
    preconditions: [
      "an open run has durable state and receipts",
      "the host supports compact or resume observation",
      "no capability snapshot mutation is permitted",
    ],
    action_event: { name: "context.compact", input: { then: "run.resume" } },
    expected_typed_outcome: {
      type: "guild.lifecycle_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "run_id and capability snapshot hash are unchanged",
        "resume continues from the last durable lifecycle state",
        "already-applied transitions are not repeated",
      ],
    },
    evidence_requirements: [
      {
        profile: "E-LIFECYCLE",
        assertions: [
          "pre-compact checkpoint links to post-resume event",
          "receipt sequences remain monotonic",
        ],
      },
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER,
  },
  {
    stable_id: "MHRC-LIF-004",
    category: "lifecycle",
    title: "Run close requires equivalent terminal evidence",
    preconditions: [
      "two runs have equivalent normalized histories",
      "all required gates have typed outcomes",
      "receipt reconciliation is complete",
    ],
    action_event: { name: "run.stop", input: { requested_terminal_state: "completed" } },
    expected_typed_outcome: {
      type: "guild.lifecycle_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "both hosts reach the same terminal state",
        "completion is refused if any required observation is missing or failed",
        "terminal receipt is last in logical order",
      ],
    },
    evidence_requirements: [
      {
        profile: "E-LIFECYCLE",
        assertions: [
          "gate-outcome set is complete",
          "reconciliation checkpoint covers the terminal sequence",
        ],
      },
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER,
  },
  {
    stable_id: "MHRC-UNS-002",
    category: "unsupported_refusal",
    title: "Policy refusal is distinct from unsupported capability",
    preconditions: [
      "the capability exists",
      "policy denies the requested operation",
      "the caller has not supplied required approval",
    ],
    action_event: { name: "tool.before", input: { policy_decision: "deny" } },
    expected_typed_outcome: {
      type: "guild.policy_outcome.v1",
      disposition: "refused",
      assertions: [
        "reason code identifies policy denial",
        "capability remains supported",
        "no operation side effect occurs",
      ],
    },
    evidence_requirements: [
      {
        profile: "E-REFUSAL",
        assertions: [
          "policy version and decision inputs are bound",
          "receipt distinguishes refused from unsupported",
        ],
      },
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER,
  },
]);

// ---------------------------------------------------------------------------
// Registry validation
// ---------------------------------------------------------------------------

/**
 * Enforce the frozen `scenario_field_contract` over a scenario set.
 *
 * Reported as `guild.boundary_outcome.v1` — the closed outcome vocabulary has no
 * dedicated registry-verdict type, and a boundary outcome is the family member
 * that already means "a verdict over declared definitions and their edges"
 * (its evidence kind is literally `boundary_verdict`). Inventing an eleventh
 * outcome type would break the closed vocabulary, which is worse.
 */
export function validateNeutralScenarioRegistry(
  scenarios: readonly NeutralScenarioDefinition[] = NEUTRAL_CORE_SCENARIOS
): NeutralOutcome {
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const scenario of scenarios) {
    const id = scenario.stable_id;
    if (typeof id !== "string" || id.length === 0) {
      errors.push("scenario is missing a stable_id");
      continue;
    }
    if (seen.has(id)) errors.push(`duplicate stable_id ${id}`);
    seen.add(id);

    if (!isNeutralScenarioCategory(scenario.category)) {
      errors.push(`scenario ${id}: unknown category ${JSON.stringify(scenario.category)}`);
    }
    if (typeof scenario.title !== "string" || scenario.title.length === 0) {
      errors.push(`scenario ${id}: title must be a non-empty string`);
    }
    if (!Array.isArray(scenario.preconditions) || scenario.preconditions.length === 0) {
      errors.push(`scenario ${id}: preconditions must be a non-empty array`);
    }
    if (!scenario.action_event || !isNeutralEventName(scenario.action_event.name)) {
      errors.push(
        `scenario ${id}: action_event.name ${JSON.stringify(scenario.action_event?.name)} is not a closed event name`
      );
    }

    const expected = scenario.expected_typed_outcome;
    if (!expected) {
      errors.push(`scenario ${id}: expected_typed_outcome is required`);
    } else {
      if (!isNeutralOutcomeType(expected.type)) {
        errors.push(`scenario ${id}: unknown outcome type ${JSON.stringify(expected.type)}`);
      }
      if (!isNeutralDisposition(expected.disposition)) {
        errors.push(`scenario ${id}: unknown disposition ${JSON.stringify(expected.disposition)}`);
      }
      if (!Array.isArray(expected.assertions) || expected.assertions.length === 0) {
        errors.push(`scenario ${id}: expected_typed_outcome.assertions must be non-empty`);
      }
    }

    if (!Array.isArray(scenario.evidence_requirements) || scenario.evidence_requirements.length === 0) {
      errors.push(`scenario ${id}: evidence_requirements must be a non-empty array`);
    } else {
      for (const requirement of scenario.evidence_requirements) {
        if (NEUTRAL_EVIDENCE_PROFILES[requirement.profile] === undefined) {
          errors.push(
            `scenario ${id}: unknown evidence profile ${JSON.stringify(requirement.profile)}`
          );
        }
        if (!Array.isArray(requirement.assertions) || requirement.assertions.length === 0) {
          errors.push(`scenario ${id}: evidence profile ${requirement.profile} needs assertions`);
        }
      }
    }

    const owner = scenario.implementation_wave_owner;
    if (!owner || !owner.wave_id || !owner.work_item_id) {
      errors.push(`scenario ${id}: implementation_wave_owner must name exactly one owner`);
    } else if (owner.key !== `${owner.wave_id}/${owner.work_item_id}`) {
      errors.push(`scenario ${id}: implementation_wave_owner.key disagrees with its parts`);
    }
  }

  const facts = {
    suite_id: NEUTRAL_SCENARIO_SUITE_ID,
    suite_version: NEUTRAL_SCENARIO_SUITE_VERSION,
    scenario_count: scenarios.length,
    unique_stable_ids: seen.size,
    errors,
  };

  return errors.length === 0
    ? neutralOutcome({
        type: "guild.boundary_outcome.v1",
        disposition: "succeeded",
        assertions: ["every scenario satisfies the frozen scenario_field_contract"],
        facts,
      })
    : neutralOutcome({
        type: "guild.boundary_outcome.v1",
        disposition: "failed",
        reason_code: "scenario_registry_invalid",
        assertions: ["an invalid scenario registry cannot back a conformance claim"],
        facts,
      });
}

// ---------------------------------------------------------------------------
// Support claim — six orthogonal dimensions
// ---------------------------------------------------------------------------

export type NeutralSupportRecord = Readonly<Record<NeutralSupportState, NeutralSupportStatus>>;

export const NEUTRAL_UNEVALUATED_SUPPORT: NeutralSupportRecord = neutralFreeze({
  recognized: "not_evaluated",
  rendered: "not_evaluated",
  installed: "not_evaluated",
  activated: "not_evaluated",
  updated: "not_evaluated",
  conformant: "not_evaluated",
}) as NeutralSupportRecord;

export interface NeutralSupportTransitionRule {
  readonly operation: string;
  /** `state:status` requirements that must already hold. */
  readonly requires: readonly string[];
  readonly may_satisfy: NeutralSupportState;
  /** Dimensions forced back to `not_evaluated` when this operation lands. */
  readonly resets: readonly NeutralSupportState[];
}

/** The five transition rules of the frozen support-state contract. */
export const NEUTRAL_SUPPORT_TRANSITIONS: readonly NeutralSupportTransitionRule[] = neutralFreeze([
  { operation: "render", requires: ["recognized:satisfied"], may_satisfy: "rendered", resets: [] },
  { operation: "install", requires: ["rendered:satisfied"], may_satisfy: "installed", resets: [] },
  { operation: "activate", requires: ["installed:satisfied"], may_satisfy: "activated", resets: [] },
  {
    operation: "update",
    requires: ["installed:satisfied"],
    may_satisfy: "updated",
    // An update invalidates any prior activation and conformance proof: the bytes
    // that were verified are no longer the bytes that are installed.
    resets: ["activated", "conformant"],
  },
  { operation: "verify", requires: ["activated:satisfied"], may_satisfy: "conformant", resets: [] },
]);

export interface NeutralSupportTransitionResult {
  readonly record: NeutralSupportRecord;
  readonly outcome: NeutralOutcome;
}

/**
 * Advance ONE support dimension. A precondition that is not yet `satisfied`
 * refuses the transition and leaves the record untouched, which is how
 * "recognition does not imply rendering" stays true structurally rather than by
 * convention.
 */
export function applyNeutralSupportTransition(
  record: NeutralSupportRecord,
  operation: string,
  result: { readonly satisfied: boolean }
): NeutralSupportTransitionResult {
  const rule = NEUTRAL_SUPPORT_TRANSITIONS.find((candidate) => candidate.operation === operation);
  if (rule === undefined) {
    throw new Error(`applyNeutralSupportTransition: unknown support operation ${JSON.stringify(operation)}`);
  }

  const unmet = rule.requires.filter((requirement) => {
    const [state, status] = requirement.split(":");
    return record[state as NeutralSupportState] !== status;
  });

  if (unmet.length > 0) {
    return {
      record,
      outcome: neutralOutcome({
        type: "guild.support_transition_outcome.v1",
        disposition: "refused",
        reason_code: "support_precondition_unproven",
        assertions: ["an unproven precondition cannot promote the next dimension"],
        facts: { operation, unmet_requirements: unmet, may_satisfy: rule.may_satisfy },
      }),
    };
  }

  const next: Record<string, NeutralSupportStatus> = { ...record };
  next[rule.may_satisfy] = result.satisfied ? "satisfied" : "failed";
  if (result.satisfied) {
    for (const reset of rule.resets) next[reset] = "not_evaluated";
  }
  const frozen = neutralFreeze(next) as NeutralSupportRecord;

  return {
    record: frozen,
    outcome: result.satisfied
      ? neutralOutcome({
          type: "guild.support_transition_outcome.v1",
          disposition: "succeeded",
          assertions: [
            `${rule.may_satisfy} is proven for this operation only`,
            "no later dimension is implied",
          ],
          facts: { operation, satisfied: rule.may_satisfy, reset: [...rule.resets] },
        })
      : neutralOutcome({
          type: "guild.support_transition_outcome.v1",
          disposition: "failed",
          reason_code: "support_operation_failed",
          assertions: ["a failed operation records failure and promotes nothing"],
          facts: { operation, failed: rule.may_satisfy },
        }),
  };
}

export interface NeutralSupportClaim {
  readonly states: NeutralSupportRecord;
  /** Always false: this shape exists so a claim CANNOT be collapsed. */
  readonly collapsed: false;
  readonly proven: readonly NeutralSupportState[];
  readonly unproven: readonly NeutralSupportState[];
}

/**
 * Derive the public support claim. There is intentionally NO boolean
 * `supported` field: the claim rule forbids collapsing missing, unsupported,
 * failed, stale, and satisfied evidence into one undifferentiated value, so the
 * only thing a caller can read is the six-dimension record plus which
 * dimensions are proven.
 */
export function deriveNeutralSupportClaim(record: NeutralSupportRecord): NeutralSupportClaim {
  for (const state of NEUTRAL_SUPPORT_STATES) {
    if (!isNeutralSupportStatus(record[state])) {
      throw new Error(
        `deriveNeutralSupportClaim: ${state} has invalid status ${JSON.stringify(record[state])}`
      );
    }
  }
  const proven = NEUTRAL_SUPPORT_STATES.filter((state) => record[state] === "satisfied");
  const unproven = NEUTRAL_SUPPORT_STATES.filter((state) => record[state] !== "satisfied");
  return neutralFreeze({
    states: { ...record },
    collapsed: false as const,
    proven: [...proven],
    unproven: [...unproven],
  }) as NeutralSupportClaim;
}

// ---------------------------------------------------------------------------
// Conformance decision
// ---------------------------------------------------------------------------

/**
 * The REQUIRED scenario TUPLE for this suite version — ordered, immutable, and
 * declared by the core rather than chosen by the caller.
 *
 * MH-02-R1-B04 established that a caller-picked required SET could be the empty
 * set. MH-02-R2-B03 established two further holes that a set alone cannot close:
 * the decision function still accepted a caller-supplied `scenarios` array (so a
 * caller could re-derive the required set from a one-scenario suite of its own),
 * and the comparison was set-based (so the caller could reorder both the tuple
 * and the results together and still promote). This constant is now the ONLY
 * source of the required set, and it is compared element-by-element in ORDER,
 * because an ordered tuple is what makes `results[i]` attributable to
 * `required[i]` at all.
 */
export const NEUTRAL_REQUIRED_CORE_SCENARIO_IDS: readonly string[] = neutralFreeze(
  NEUTRAL_CORE_SCENARIOS.map((scenario) => scenario.stable_id)
);

/**
 * A21-X MH-02 decision extension: the FULL frozen-suite tuple and each
 * scenario's expected outcome TYPE, transcribed AUTHORED-NOT-IMPORTED against
 * the frozen `guild.conformance_scenarios.v1` contract — exactly as
 * `NEUTRAL_CORE_SCENARIOS` transcribes its five. The assembly module derives
 * the same tuple from its owner table and fail-closes at load if the two
 * statements drift, so the decision, the assembler, and the frozen contract
 * cannot disagree silently.
 *
 * TWO PARALLEL ARRAYS, never a record keyed by stable id: every lookup against
 * them is driven by a caller-supplied string, and a keyed record would make
 * `__proto__` and `constructor` resolve to live prototype slots.
 *
 * The decision recognizes exactly two required tuples: the historical 5-core
 * tuple (the shape every off-repository-signed attestation fixture binds; a
 * signed bundle cannot be re-signed from inside this repository) and this full
 * 31-scenario tuple. Anything else refuses, exactly as before.
 *
 * Expected outcome TYPES are re-judged here for all 31 scenarios. Expected
 * DISPOSITIONS are re-judged for all 31 as well: strictly for the five
 * scenarios this core itself implements (`NEUTRAL_CORE_SCENARIOS`), and for
 * the other 26 by the contract's own conformance meaning — "passed or
 * explicitly refused every required scenario": the observed disposition must
 * EQUAL the contract-declared expectation, or be an EXPLICIT `refused` with a
 * closed-vocabulary reason code (fail-closed refusal is conformant behaviour;
 * the refusal is journal-recorded and attestor-signed). A `failed`,
 * `unsupported`, or `degraded` result where the contract expects something
 * else — and a `succeeded` result where the contract expects a refusal — is
 * never promotable, whatever the producer reported.
 */
export const NEUTRAL_FULL_SUITE_SCENARIO_IDS: readonly string[] = neutralFreeze([
  "MHRC-LIF-001",
  "MHRC-LIF-002",
  "MHRC-LIF-003",
  "MHRC-LIF-004",
  "MHRC-EVT-001",
  "MHRC-EVT-002",
  "MHRC-SUP-001",
  "MHRC-SUP-002",
  "MHRC-SUP-003",
  "MHRC-SUP-004",
  "MHRC-SUP-005",
  "MHRC-SUP-006",
  "MHRC-UNS-001",
  "MHRC-UNS-002",
  "MHRC-UNS-003",
  "MHRC-RCT-001",
  "MHRC-RCT-002",
  "MHRC-RCT-003",
  "MHRC-RCT-004",
  "MHRC-RCT-005",
  "MHRC-MOD-001",
  "MHRC-MOD-002",
  "MHRC-MOD-003",
  "MHRC-MOD-004",
  "MHRC-STR-001",
  "MHRC-STR-002",
  "MHRC-STR-003",
  "MHRC-STR-004",
  "MHRC-VER-001",
  "MHRC-VER-002",
  "MHRC-VER-003",
]);

/** `NEUTRAL_FULL_SUITE_SCENARIO_IDS[i]`'s expected outcome type, positionally. */
export const NEUTRAL_FULL_SUITE_EXPECTED_OUTCOME_TYPES: readonly string[] = neutralFreeze([
  "guild.lifecycle_outcome.v1",
  "guild.lifecycle_outcome.v1",
  "guild.lifecycle_outcome.v1",
  "guild.lifecycle_outcome.v1",
  "guild.normalized_event_outcome.v1",
  "guild.normalized_event_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.capability_outcome.v1",
  "guild.policy_outcome.v1",
  "guild.capability_outcome.v1",
  "guild.receipt_outcome.v1",
  "guild.receipt_outcome.v1",
  "guild.receipt_outcome.v1",
  "guild.reconciliation_outcome.v1",
  "guild.reconciliation_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.version_compatibility_outcome.v1",
  "guild.version_compatibility_outcome.v1",
  "guild.version_compatibility_outcome.v1",
]);

/** `NEUTRAL_FULL_SUITE_SCENARIO_IDS[i]`'s expected disposition, positionally. */
export const NEUTRAL_FULL_SUITE_EXPECTED_DISPOSITIONS: readonly string[] = neutralFreeze([
  "succeeded",
  "refused",
  "succeeded",
  "succeeded",
  "succeeded",
  "unsupported",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "unsupported",
  "refused",
  "failed",
  "succeeded",
  "failed",
  "failed",
  "degraded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "refused",
  "refused",
  "unsupported",
  "failed",
]);

/** The full-suite expected outcome type for a caller-supplied stable id. */
export function neutralFullSuiteExpectedOutcomeType(stableId: unknown): string | null {
  if (typeof stableId !== "string") return null;
  const at = NEUTRAL_FULL_SUITE_SCENARIO_IDS.indexOf(stableId);
  return at === -1 ? null : NEUTRAL_FULL_SUITE_EXPECTED_OUTCOME_TYPES[at];
}

/** The full-suite expected disposition for a caller-supplied stable id. */
export function neutralFullSuiteExpectedDisposition(stableId: unknown): string | null {
  if (typeof stableId !== "string") return null;
  const at = NEUTRAL_FULL_SUITE_SCENARIO_IDS.indexOf(stableId);
  return at === -1 ? null : NEUTRAL_FULL_SUITE_EXPECTED_DISPOSITIONS[at];
}
