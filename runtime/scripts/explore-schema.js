if (require.main === module) { const a = process.argv.slice(2), e = a.indexOf("--"); if ((e < 0 ? a : a.slice(0, e)).some((x) => x === "--help" || x === "-h")) { require("fs").writeSync(1, "usage: none. runtime/scripts/explore-schema.js is a library bundle other runtime scripts require; it is not a CLI.\n"); process.exit(0); } }
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/domains/lifecycle/documents/explore-schema.ts
var explore_schema_exports = {};
__export(explore_schema_exports, {
  EXPLORE_SCHEMA_VERSION: () => EXPLORE_SCHEMA_VERSION,
  EXPLORE_V1_EXAMPLE: () => EXPLORE_V1_EXAMPLE,
  isExploreV1: () => isExploreV1,
  runSelfCheck: () => runSelfCheck,
  validateExploreV1: () => validateExploreV1
});
module.exports = __toCommonJS(explore_schema_exports);

// src/domains/kernel/module-registry/module-manifest.ts
var OWNED_INVENTORY_CATEGORIES = Object.freeze([
  "commands",
  "skills",
  "agents",
  "hooks",
  "mcp_servers",
  "scripts"
]);

// src/domains/kernel/collections/sealed-collections.ts
function regExpWritesLastIndex(re) {
  return re.global || re.sticky;
}
function freezeRegExpSafely(re) {
  if (regExpWritesLastIndex(re)) return false;
  Object.freeze(re);
  return true;
}
var SEALED_BRAND = /* @__PURE__ */ Symbol.for("guild.sealed_collection.v1");
function refuseMutator(label, method) {
  return () => {
    throw new TypeError(
      `${label} is a sealed collection: ${method}() would silently change a closed vocabulary`
    );
  };
}
function sealMap(entries, label = "this Map") {
  const inner = new Map(entries);
  const facade = {
    [SEALED_BRAND]: "map",
    size: inner.size,
    has: (key) => inner.has(key),
    get: (key) => inner.get(key),
    keys: () => inner.keys(),
    values: () => inner.values(),
    entries: () => inner.entries(),
    forEach: (callback, thisArg) => {
      inner.forEach((value, key) => callback.call(thisArg, value, key, facade));
    },
    [Symbol.iterator]: () => inner[Symbol.iterator](),
    set: refuseMutator(label, "set"),
    delete: refuseMutator(label, "delete"),
    clear: refuseMutator(label, "clear")
  };
  return Object.freeze(facade);
}
function isSealedCollection(value) {
  if (value === null || typeof value !== "object") return false;
  if (value instanceof Set || value instanceof Map) return false;
  const brand = value[SEALED_BRAND];
  return (brand === "set" || brand === "map") && Object.isFrozen(value);
}
function sealedCollectionValues(value) {
  if (!isSealedCollection(value)) return void 0;
  return [...value];
}
function deepFreeze(value, options = {}) {
  const policy = options.regexps ?? "safe";
  const seen = /* @__PURE__ */ new WeakSet();
  const walk = (node) => {
    if (node === null || typeof node !== "object") return;
    const obj = node;
    if (seen.has(obj)) return;
    seen.add(obj);
    if (obj instanceof RegExp) {
      if (policy === "freeze") Object.freeze(obj);
      else if (policy === "safe") freezeRegExpSafely(obj);
      return;
    }
    if (obj instanceof Date) {
      return;
    }
    if (obj instanceof Set || obj instanceof Map) {
      throw new TypeError(
        "deepFreeze: refusing to 'freeze' a Set/Map \u2014 freeze does not close membership and the intrinsics reach past neutered own methods. Declare it with sealSet()/sealMap()."
      );
    }
    const sealedValues = sealedCollectionValues(obj);
    if (sealedValues !== void 0) {
      for (const entry of sealedValues) walk(entry);
      return;
    }
    Object.freeze(obj);
    for (const key of Reflect.ownKeys(obj)) {
      const descriptor = Object.getOwnPropertyDescriptor(obj, key);
      if (!descriptor || !("value" in descriptor)) continue;
      walk(descriptor.value);
    }
  };
  walk(value);
  return value;
}
function frozenList(items, options = {}) {
  return deepFreeze(items.slice(), options);
}

// src/domains/kernel/module-registry/deep-import-allowlist.ts
var LEARN_SOURCE_BASIS = ["knowledge/publish/source-basis"];
var KTD29_DEEP_IMPORTS = sealMap(
  [
    // Tool-use hot paths read a write classifier and lane attribution; the full indexes would be evaluated per call.
    ["hooks/pre-tool-use.ts", ["config/capability/context-manager-contract", "telemetry/capture/lane-attribution"]],
    ["hooks/post-tool-use.ts", ["telemetry/capture/lane-attribution"]],
    ["src/runtime/hooks/lean-lead-guard.ts", ["telemetry/capture/lane-attribution"]],
    ["src/runtime/hooks/lifecycle-gate.ts", ["telemetry/capture/lane-attribution"]],
    // The capability-profile CLI reads two config defaults; the config index adds ~100 KB.
    ["scripts/capability-profile.ts", ["config/settings/config-defaults", "config/capability/candidate-surface", "config/capability/profile-emit", "config/capability/project-capability-profile", "state/storage/ensure-storage-layout"]],
    // K01 (CW-13): avoids pulling recall/harvest into learn runtime bundles.
    ["scripts/learn/k-stage-staleness.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
    ["scripts/learn/lib/ignore.ts", LEARN_SOURCE_BASIS],
    ["scripts/learn/lib/paths.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
    ["scripts/learn/lib/resolve-calls-ts.ts", LEARN_SOURCE_BASIS],
    ["scripts/learn/lib/tsconfig-chain.ts", LEARN_SOURCE_BASIS],
    ["scripts/learn/scan.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
    // K02 (CW-16): same bundle reason; staleness also reaches the freshness boundary.
    ["scripts/learn/staleness.ts", ["knowledge/publish/source-basis", "knowledge/publish/freshness-boundary", "knowledge/publish/publication-boundary"]],
    ["scripts/learn/lib/dependency-manifest.ts", LEARN_SOURCE_BASIS],
    ["scripts/learn/lib/dependency-invalidation.test.ts", ["knowledge/publish/source-basis", "knowledge/publish/freshness-boundary"]],
    ["scripts/learn/lib/source-basis.test.ts", ["knowledge/publish/source-basis", "knowledge/context/working-set"]],
    // K03 (CW-20): same bundle reason; learn writers publish through the generation store.
    // K04 (CW-25): same bundle reason; learn generations carry the decision refs.
    ["scripts/learn/lib/publish.ts", ["state/storage/ensure-storage-layout", "knowledge/publish/publication", "knowledge/publish/source-basis", "knowledge/write/decision-propagation", "kernel/collections/sealed-collections"]],
    ["scripts/learn/lib/publication-writers.test.ts", ["knowledge/publish/publication", "knowledge/write/decision-propagation"]],
    // Hooks and launch-path CLIs that reached scripts/lib directly before the
    // distribution move: the distribution barrel carries the release-conformance
    // evaluators, which must stay out of these bundles.
    ["hooks/update-check.ts", ["distribution/package/update-check"]],
    ["src/runtime/hooks/compatibility-skill-guard.ts", ["distribution/capability/compatibility-loader"]],
    ["src/runtime/cli/guild-run.ts", ["distribution/package/self-update", "distribution/package/update-check", "adapters/core/host-adapter-factory", "adapters/core/host-run-envelope"]],
    // The adapters barrel keeps the concrete per-host adapters out of every registry
    // consumer's bundle; only these launch-path CLIs reach the factory and contracts.
    ["src/runtime/cli/mixed-host-contracts.ts", ["adapters/core/mixed-host-contracts"]],
    ["src/runtime/cli/agent-team-launcher.ts", ["distribution/capability/definition-ref-for-dispatch"]],
    ["src/runtime/cli/agent-team-launcher-support.ts", ["distribution/capability/compatibility-loader", "distribution/capability/inline-specialist-identity", "distribution/capability/migration-evidence"]],
    ["src/runtime/cli/definition-ref-for-dispatch.ts", ["distribution/capability/definition-ref-for-dispatch"]],
    ["src/runtime/cli/task-cell-controller-cli.ts", ["distribution/capability/definition-ref-for-dispatch"]],
    // The lazy evidence chunk exists to keep the migration-evidence chain out of the
    // capability-profile bundle; the distribution barrel would pull it back in whole.
    ["src/runtime/cli/capability-profile-evidence.ts", ["distribution/capability/migration-evidence"]],
    // A04: only the packaged Stack entrypoints carry the v2 reader and its ~250KB contract
    // JSON; the lifecycle barrel is whole-required by other bundles, so it must not export them.
    // T04: the complete project read serves from the same packaged entry; telemetry's barrel stays
    // free of it for the same reason.
    // Author-plane v1→v2 migration tooling stays off the lifecycle barrel for the same reason.
    ["src/runtime/cli/stack-migration.ts", ["lifecycle/stack/stack-migration"]],
    ["src/runtime/cli/stack-migration.test.ts", ["lifecycle/stack/stack-migration"]],
    ["src/runtime/cli/stack-operations.ts", ["lifecycle/stack/stack-contract-reader", "lifecycle/stack/stack-contract-validator", "lifecycle/stack/stack-contract-reader-validator", "telemetry/dashboard/project-read-v2", "telemetry/dashboard/metric-series-v2"]],
    ["src/runtime/cli/stack-operations.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    // The stack validators carry ajv, which the lifecycle barrel must not pull into every bundle.
    ["src/runtime/cli/stack-qualify-host.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e00/run-continuation.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e00/e00-stack-profile-boundary-ta.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e00/run-lineage.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e00/support/close-check-proc.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/stack/managed-node-process.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e2e/stack-p05.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/stack/stack-p05.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e2e/stack-a08-foundation.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/stack/stack-managed.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/stack/managed-claude-qualification.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    // T01: the AT19/AT20 test drives the R01 records (lifecycle-internal) into the
    // trace capture, which stays off the telemetry index until activation.
    ["src/domains/lifecycle/runs/controller/trace-capture.test.ts", ["telemetry/capture/trace-capture-v3"]]
  ].map(([k, v]) => [k, frozenList(v)]),
  "KTD29_DEEP_IMPORTS"
);

// src/domains/kernel/bootstrap/plugin-root.ts
var path = __toESM(require("node:path"));
var PLUGIN_ROOT_MARKER = path.join("runtime", "guild-mcp.js");

// src/domains/kernel/containment/path-containment.ts
var CONTAINMENT_REFUSAL_CODES = Object.freeze([
  "root-unresolvable",
  "no-existing-ancestor",
  "dangling-symlink",
  "physical-symlink",
  "outside-root",
  "leaf-not-regular-file",
  "mkdir-failed",
  "parent-traversal",
  "destination-moved"
]);

// src/domains/kernel/ports/tier-bus.ts
var BUS_TIERS = frozenList(["T0", "T1", "T2"]);
var LEAD_ROLE_IDS = frozenList(["team-lead", "lead", "orchestrator"]);
var TIER_BUS_CONTRACT = deepFreeze({
  tiers: BUS_TIERS,
  upward_envelopes: { T2: "guild.handoff.v2", T1: "guild.goal_status.v1" },
  lead_roles: LEAD_ROLE_IDS,
  tier_source: "the attempt record on disk, or the run's minted binding_ref \u2014 never the payload"
});

// src/domains/kernel/ids/reserved-identity-fields.ts
var RESERVED_IDENTITY_FIELDS = Object.freeze([
  // logical-run
  "source_id",
  "run_id",
  "initiative_id",
  "parent_run",
  "created_at",
  "phase",
  "initial_command",
  "initial_prompt_ref",
  "controller",
  "workflow_hash",
  "settings_hash",
  "execution_refs",
  "goal_refs",
  "state",
  // execution-segment
  "lineage",
  "original_host_id",
  "host_session_id",
  "issued_controller_epoch",
  "adapter_capability_hash",
  "pins",
  "admission",
  "interval",
  "observation_manifest",
  "seal_evidence",
  // task-assignment v3
  "assignment_hash",
  "result_scope_hash",
  "grant_id",
  "goal_contributions",
  "input_refs",
  // stack task-attempt
  "assignment_ref",
  "ordinal",
  "result_refs",
  "acceptance_subject_hash",
  "accepted_by_controller_epoch",
  "receipt_loss_reconciled",
  "uncertain_effects",
  // run-binding v2
  "controller_source_id",
  "controller_host_id",
  "controller_epoch",
  "writer_grant_id",
  "writer_scope_hash",
  "logical_run_manifest_hash",
  // execution-lineage receipt
  "run_schema",
  "requested_host",
  "observed_host",
  "requested_model",
  "observed_identity",
  "authority",
  "attempt_grant_ref",
  "handoffs",
  "evidence",
  // lineage keys
  "execution_id",
  "goal_id",
  "logical_task_id",
  "attempt_id",
  "agent_instance_id",
  "request_id"
]);

// src/domains/kernel/bootstrap/runtime-floor.ts
var NODE_FLOOR = Object.freeze({ major: 22, minor: 13 });
var RUNTIME_FLOOR_REQUIREMENT = `Node ${NODE_FLOOR.major}.${NODE_FLOOR.minor} or later, or Bun`;

// src/domains/kernel/ports/task-cell.ts
var TASK_CELL_STATES = Object.freeze([
  "declared",
  "instantiated",
  "ready",
  "assigned",
  "assignment_acknowledged",
  "running",
  "handoff_submitted",
  "handoff_validated",
  "handoff_accepted",
  "terminating",
  "terminated",
  "failed",
  "cancelled",
  "timed_out",
  "rejected"
]);
var TERMINAL_STATES = Object.freeze([
  "terminated",
  "failed",
  "cancelled",
  "timed_out",
  "rejected"
]);
var TERMINAL_SET = new Set(TERMINAL_STATES);
var LEGAL_TRANSITIONS = Object.freeze({
  declared: Object.freeze(["instantiated", "failed", "cancelled"]),
  instantiated: Object.freeze(["ready", "failed", "cancelled", "timed_out"]),
  ready: Object.freeze(["assigned", "failed", "cancelled", "timed_out"]),
  assigned: Object.freeze(["assignment_acknowledged", "failed", "cancelled", "timed_out"]),
  // The ack gate: `running` has exactly ONE inbound edge.
  assignment_acknowledged: Object.freeze(["running", "failed", "cancelled", "timed_out"]),
  running: Object.freeze(["handoff_submitted", "failed", "cancelled", "timed_out"]),
  handoff_submitted: Object.freeze(["handoff_validated", "rejected", "failed", "cancelled", "timed_out"]),
  handoff_validated: Object.freeze(["handoff_accepted", "rejected", "failed", "cancelled", "timed_out"]),
  // Only a durable acceptance record authorizes termination (D5). After
  // acceptance the ONLY legal path is `terminating -> terminated`; there is no
  // edge to `failed` — a post-acceptance teardown problem parks in
  // `terminating` for the reaper, it never terminal-fails the accepted work.
  handoff_accepted: Object.freeze(["terminating"]),
  // A failed teardown leaves the instance HERE, orphaned, for the reaper to
  // retry until it reaches `terminated`. `terminating` therefore has no
  // `failed` edge (the reaper never abandons an accepted instance to failed).
  terminating: Object.freeze(["terminated"]),
  terminated: Object.freeze([]),
  failed: Object.freeze([]),
  cancelled: Object.freeze([]),
  timed_out: Object.freeze([]),
  rejected: Object.freeze([])
});
var ACCEPTANCE_AUTHORITIES = Object.freeze([
  "deterministic_floor",
  "team_lead",
  "reviewer_cell"
]);

// src/domains/lifecycle/documents/explore-schema.ts
var EXPLORE_SCHEMA_VERSION = "guild.explore.v1";
var EXPLORE_ALLOWED_KEYS = [
  "schema_version",
  "assumptions",
  "evidence_needs",
  "comparables",
  "risks",
  "recommended_next_step"
];
function show(v) {
  if (typeof v === "bigint") return `${v.toString()}n`;
  try {
    const s = JSON.stringify(v);
    return s === void 0 ? String(v) : s;
  } catch {
    return String(v);
  }
}
function rejectUnknownKeys(errors, obj, allowed, label) {
  for (const k of Object.keys(obj)) {
    if (!allowed.includes(k)) {
      errors.push(`${label} has unknown key "${k}" (strict: only ${allowed.join(", ")} allowed)`);
    }
  }
}
function requireNonEmptyStringArray(errors, obj, field) {
  const v = obj[field];
  if (!Array.isArray(v)) {
    errors.push(`"${field}" must be an array of non-empty strings`);
    return;
  }
  if (v.length === 0) {
    errors.push(`"${field}" must not be empty (fail-closed required field)`);
    return;
  }
  v.forEach((el, i) => {
    if (typeof el !== "string" || el.trim() === "") {
      errors.push(`"${field}[${i}]" must be a non-empty string`);
    }
  });
}
function validateExploreV1(value) {
  const errors = [];
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { valid: false, errors: ["explore artifact must be a non-null object"] };
  }
  const o = value;
  rejectUnknownKeys(errors, o, EXPLORE_ALLOWED_KEYS, "explore artifact");
  if (typeof o["schema_version"] !== "string" || o["schema_version"] !== EXPLORE_SCHEMA_VERSION) {
    errors.push(`schema_version must be "${EXPLORE_SCHEMA_VERSION}"; got ${show(o["schema_version"])}`);
  }
  requireNonEmptyStringArray(errors, o, "assumptions");
  requireNonEmptyStringArray(errors, o, "evidence_needs");
  requireNonEmptyStringArray(errors, o, "comparables");
  requireNonEmptyStringArray(errors, o, "risks");
  if (typeof o["recommended_next_step"] !== "string" || o["recommended_next_step"].trim() === "") {
    errors.push(`"recommended_next_step" must be a non-empty string`);
  }
  return { valid: errors.length === 0, errors };
}
function isExploreV1(value) {
  return validateExploreV1(value).valid;
}
var EXPLORE_V1_EXAMPLE = deepFreeze({
  schema_version: EXPLORE_SCHEMA_VERSION,
  assumptions: ["users will accept a CLI-first workflow", "teams already use git"],
  evidence_needs: ["how many target users live in the terminal vs an IDE"],
  comparables: ["GitHub Copilot CLI", "Aider"],
  risks: ["host fragmentation increases support surface"],
  recommended_next_step: "run a 5-user concierge test on the no-slash product intake"
});
function runSelfCheck() {
  const good = validateExploreV1(EXPLORE_V1_EXAMPLE);
  const { assumptions: _drop, ...missing } = EXPLORE_V1_EXAMPLE;
  const bad = validateExploreV1(missing);
  let exoticThrew = false;
  let exoticRejected = false;
  try {
    exoticRejected = !validateExploreV1({ ...EXPLORE_V1_EXAMPLE, schema_version: 123 }).valid;
  } catch {
    exoticThrew = true;
  }
  const pass = good.valid && !bad.valid && exoticRejected && !exoticThrew;
  return {
    pass,
    details: `valid-sample=${good.valid} missing-field-rejected=${!bad.valid} bigint-rejected-no-throw=${exoticRejected && !exoticThrew}`
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  EXPLORE_SCHEMA_VERSION,
  EXPLORE_V1_EXAMPLE,
  isExploreV1,
  runSelfCheck,
  validateExploreV1
});
