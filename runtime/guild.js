#!/usr/bin/env node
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

// src/runtime/cli/guild.ts
var guild_exports = {};
__export(guild_exports, {
  ALIASES: () => ALIASES,
  AUTHORITIES: () => AUTHORITIES,
  COMMANDS: () => COMMANDS,
  helpText: () => helpText,
  main: () => main,
  resolveCommand: () => resolveCommand,
  runCommand: () => runCommand,
  suggestions: () => suggestions,
  usageOf: () => usageOf
});
module.exports = __toCommonJS(guild_exports);
var import_node_child_process = require("node:child_process");
var fs = __toESM(require("node:fs"));
var path3 = __toESM(require("node:path"));

// src/runtime/cli/commands.json
var commands_default = {
  $comment: "The guild command table: one row per command. script is the compiled file the command runs, relative to the plugin root. authority lists who may run it: session (a session token), assignment (a dispatched worker's live assignment), operator (a person at a terminal, outside any session), none (read-only), bootstrap (run ensure only). Declared here; enforced from the Authority channel package, which verifies each row with a test.",
  aliases: {
    run: "guild-run"
  },
  commands: {
    "agent-team-launcher": {
      script: "runtime/scripts/agent-team-launcher.js",
      authority: [
        "session"
      ]
    },
    "analyze-runs": {
      script: "runtime/scripts/analyze-runs.js",
      authority: [
        "session"
      ]
    },
    "analyze-structural": {
      script: "runtime/scripts/analyze-structural.js",
      authority: [
        "session"
      ]
    },
    "assign-layers": {
      script: "runtime/scripts/assign-layers.js",
      authority: [
        "session"
      ]
    },
    "audit-run-sinks": {
      script: "runtime/scripts/audit-run-sinks.js",
      authority: [
        "none"
      ]
    },
    "build-tour": {
      script: "runtime/scripts/build-tour.js",
      authority: [
        "session"
      ]
    },
    "capability-adopt": {
      script: "runtime/scripts/capability-adopt.js",
      authority: [
        "session"
      ]
    },
    "capability-profile": {
      script: "runtime/scripts/capability-profile.js",
      authority: [
        "session"
      ]
    },
    "check-handoff-receipts": {
      script: "runtime/scripts/check-handoff-receipts.js",
      authority: [
        "none"
      ]
    },
    "check-lane-liveness": {
      script: "runtime/scripts/check-lane-liveness.js",
      authority: [
        "none"
      ]
    },
    "classify-intake": {
      script: "runtime/scripts/classify-intake.js",
      authority: [
        "none"
      ]
    },
    "config-cmd": {
      script: "runtime/scripts/config-cmd.js",
      authority: [
        "session"
      ]
    },
    "cost-gate": {
      script: "runtime/scripts/cost-gate.js",
      authority: [
        "session"
      ]
    },
    "dashboard-launch": {
      script: "runtime/scripts/dashboard-launch.js",
      authority: [
        "operator",
        "session"
      ]
    },
    "definition-ref-for-dispatch": {
      script: "runtime/scripts/definition-ref-for-dispatch.js",
      authority: [
        "none"
      ]
    },
    "derive-domain": {
      script: "runtime/scripts/derive-domain.js",
      authority: [
        "none"
      ]
    },
    "diff-learn": {
      script: "runtime/scripts/diff-learn.js",
      authority: [
        "session"
      ]
    },
    "emit-learning-checkpoint": {
      script: "hooks/dist/emit-learning-checkpoint.js",
      authority: [
        "session"
      ],
      usage: "(no arguments; reads GUILD_RUN_ID, GUILD_PHASE and GUILD_EVIDENCE_REF from the environment)"
    },
    "emit-loop-event": {
      script: "runtime/scripts/emit-loop-event.js",
      authority: [
        "session"
      ]
    },
    "ensure-storage-layout": {
      script: "runtime/scripts/ensure-storage-layout.js",
      authority: [
        "session"
      ]
    },
    "evolve-loop": {
      script: "runtime/scripts/evolve-loop.js",
      authority: [
        "session"
      ]
    },
    "feedback-triage": {
      script: "runtime/scripts/feedback-triage.js",
      authority: [
        "session"
      ]
    },
    "guild-run": {
      script: "runtime/scripts/guild-run.js",
      authority: [
        "operator",
        "session"
      ]
    },
    "ideation-min-build-cli": {
      script: "runtime/scripts/ideation-min-build-cli.js",
      authority: [
        "session"
      ]
    },
    "ingest-similarity": {
      script: "runtime/scripts/ingest-similarity.js",
      authority: [
        "session"
      ]
    },
    "initiative-gate": {
      script: "runtime/scripts/initiative-gate.js",
      authority: [
        "session"
      ]
    },
    "instantiate-template": {
      script: "runtime/scripts/instantiate-template.js",
      authority: [
        "session"
      ]
    },
    "k-stage-staleness": {
      script: "runtime/scripts/k-stage-staleness.js",
      authority: [
        "session"
      ]
    },
    "kb-snapshot": {
      script: "runtime/scripts/kb-snapshot.js",
      authority: [
        "session"
      ]
    },
    "knowledge-links-builder": {
      script: "runtime/scripts/knowledge-links-builder.js",
      authority: [
        "session"
      ]
    },
    "knowledge-links-traverse": {
      script: "runtime/scripts/knowledge-links-traverse.js",
      authority: [
        "session"
      ]
    },
    "knowledge-orchestrator": {
      script: "runtime/scripts/knowledge-orchestrator.js",
      authority: [
        "session"
      ]
    },
    "lane-receipt-wait": {
      script: "runtime/scripts/lane-receipt-wait.js",
      authority: [
        "none"
      ]
    },
    "learn-route": {
      script: "runtime/scripts/learn-route.js",
      authority: [
        "session"
      ]
    },
    "learn-scan": {
      script: "runtime/scripts/learn-scan.js",
      authority: [
        "session"
      ]
    },
    "learn-staleness": {
      script: "runtime/scripts/learn-staleness.js",
      authority: [
        "none"
      ]
    },
    "lint-context-bundle": {
      script: "runtime/scripts/lint-context-bundle.js",
      authority: [
        "none"
      ]
    },
    "mark-lane-dead": {
      script: "runtime/scripts/mark-lane-dead.js",
      authority: [
        "session"
      ]
    },
    "migrate-guild": {
      script: "runtime/scripts/migrate-guild.js",
      authority: [
        "operator",
        "session"
      ]
    },
    "models-cmd": {
      script: "runtime/scripts/models-cmd.js",
      authority: [
        "none"
      ]
    },
    "oq11-gate-check": {
      script: "runtime/scripts/oq11-gate-check.js",
      authority: [
        "none"
      ]
    },
    "pane-dispatch-trace": {
      script: "runtime/scripts/pane-dispatch-trace.js",
      authority: [
        "session"
      ]
    },
    "pane-send": {
      script: "runtime/scripts/pane-send.js",
      authority: [
        "session"
      ]
    },
    "read-guild-config": {
      script: "runtime/scripts/read-guild-config.js",
      authority: [
        "none"
      ]
    },
    recall: {
      script: "runtime/scripts/recall.js",
      authority: [
        "session"
      ]
    },
    "registry-rollup": {
      script: "runtime/scripts/registry-rollup.js",
      authority: [
        "session"
      ]
    },
    "resolve-specialist-capability-scope": {
      script: "runtime/scripts/resolve-specialist-capability-scope.js",
      authority: [
        "none"
      ]
    },
    "resume-lanes": {
      script: "runtime/scripts/resume-lanes.js",
      authority: [
        "session"
      ]
    },
    retention: {
      script: "runtime/scripts/retention.js",
      authority: [
        "session"
      ]
    },
    "rollback-walker": {
      script: "runtime/scripts/rollback-walker.js",
      authority: [
        "session"
      ]
    },
    "roster-resolve": {
      script: "runtime/scripts/roster-resolve.js",
      authority: [
        "session"
      ]
    },
    "run-analysis": {
      script: "runtime/scripts/run-analysis.js",
      authority: [
        "session"
      ]
    },
    "run-lock": {
      script: "runtime/scripts/run-lock.js",
      authority: [
        "operator"
      ]
    },
    "run-trace": {
      script: "hooks/dist/run-trace.js",
      authority: [
        "session"
      ],
      usage: "<start|status|phase|close|skipped> [--cwd <root>] [--run-id <id>]"
    },
    "score-tier": {
      script: "runtime/scripts/score-tier.js",
      authority: [
        "none"
      ]
    },
    "stack-operations": {
      script: "runtime/scripts/stack-operations.js",
      authority: [
        "session"
      ]
    },
    "stack-qualify-host": {
      script: "runtime/scripts/stack-qualify-host.js",
      authority: [
        "session"
      ]
    },
    "stack-run-worker": {
      script: "runtime/scripts/stack-run-worker.js",
      authority: [
        "assignment"
      ]
    },
    "stamp-recall-importance": {
      script: "runtime/scripts/stamp-recall-importance.js",
      authority: [
        "session"
      ]
    },
    "station-compose": {
      script: "runtime/scripts/station-compose.js",
      authority: [
        "session"
      ]
    },
    "storage-gc": {
      script: "runtime/scripts/storage-gc.js",
      authority: [
        "session"
      ]
    },
    "task-cell-ack": {
      script: "runtime/scripts/task-cell-ack.js",
      authority: [
        "assignment"
      ]
    },
    "task-cell-audit": {
      script: "runtime/scripts/task-cell-audit.js",
      authority: [
        "none"
      ]
    },
    "task-cell-controller": {
      script: "runtime/scripts/task-cell-controller.js",
      authority: [
        "session"
      ]
    },
    "task-cell-team-result": {
      script: "runtime/scripts/task-cell-team-result.js",
      authority: [
        "session"
      ]
    },
    "team-decide": {
      script: "runtime/scripts/team-decide.js",
      authority: [
        "session"
      ]
    },
    tool: {
      script: "runtime/scripts/tool.js",
      authority: [
        "session",
        "assignment",
        "operator"
      ]
    },
    "trace-summarize": {
      script: "runtime/scripts/trace-summarize.js",
      authority: [
        "session"
      ]
    },
    "validate-graph": {
      script: "runtime/scripts/validate-graph.js",
      authority: [
        "none"
      ]
    },
    "verify-gate-pass": {
      script: "runtime/scripts/verify-gate-pass.js",
      authority: [
        "none"
      ]
    },
    "wiki-lint-checks": {
      script: "runtime/scripts/wiki-lint-checks.js",
      authority: [
        "none"
      ]
    },
    "wiki-promote": {
      script: "runtime/scripts/wiki-promote.js",
      authority: [
        "session"
      ]
    },
    "wiki-revert": {
      script: "runtime/scripts/wiki-revert.js",
      authority: [
        "session"
      ]
    },
    "work-loop": {
      script: "runtime/scripts/work-loop.js",
      authority: [
        "session"
      ]
    },
    "workspace-detect": {
      script: "runtime/scripts/workspace-detect.js",
      authority: [
        "none"
      ]
    },
    "workspace-federated-query": {
      script: "runtime/scripts/workspace-federated-query.js",
      authority: [
        "none"
      ]
    },
    "workspace-promote-upstream": {
      script: "runtime/scripts/workspace-promote-upstream.js",
      authority: [
        "session"
      ]
    },
    "workspace-write-manifest": {
      script: "runtime/scripts/workspace-write-manifest.js",
      authority: [
        "session"
      ]
    },
    "write-host-capability": {
      script: "runtime/scripts/write-host-capability.js",
      authority: [
        "session"
      ]
    },
    "write-task-run": {
      script: "runtime/scripts/write-task-run.js",
      authority: [
        "session"
      ]
    }
  }
};

// src/domains/kernel/module-manifest.ts
var OWNED_INVENTORY_CATEGORIES = Object.freeze([
  "commands",
  "skills",
  "agents",
  "hooks",
  "mcp_servers",
  "scripts"
]);

// src/domains/kernel/plugin-root.ts
var path = __toESM(require("node:path"));
var PLUGIN_ROOT_MARKER = path.join("runtime", "guild-mcp.js");

// src/domains/kernel/sealed-collections.ts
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
function sealSet(values, label = "this Set") {
  const inner = new Set(values);
  const facade = {
    [SEALED_BRAND]: "set",
    // A data property, not a getter: `inner` is unreachable from outside these closures,
    // so the size is constant for the life of the value.
    size: inner.size,
    has: (value) => inner.has(value),
    keys: () => inner.keys(),
    values: () => inner.values(),
    entries: () => inner.entries(),
    forEach: (callback, thisArg) => {
      inner.forEach((value, value2) => callback.call(thisArg, value, value2, facade));
    },
    [Symbol.iterator]: () => inner[Symbol.iterator](),
    add: refuseMutator(label, "add"),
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

// src/domains/kernel/path-containment.ts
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

// src/domains/kernel/runtime-tree-guard.ts
var RUNTIME_SUBTREE_SEGMENTS = sealSet(
  [
    "skills",
    "agents",
    "commands",
    "hooks",
    ".claude-plugin",
    "dist",
    "src",
    "templates"
  ],
  "RUNTIME_SUBTREE_SEGMENTS"
);

// src/domains/kernel/tier-bus.ts
var BUS_TIERS = frozenList(["T0", "T1", "T2"]);
var LEAD_ROLE_IDS = frozenList(["team-lead", "lead", "orchestrator"]);
var TIER_BUS_CONTRACT = deepFreeze({
  tiers: BUS_TIERS,
  upward_envelopes: { T2: "guild.handoff.v2", T1: "guild.goal_status.v1" },
  lead_roles: LEAD_ROLE_IDS,
  tier_source: "the attempt record on disk, or the run's minted binding_ref \u2014 never the payload"
});

// src/domains/kernel/reserved-identity-fields.ts
var path2 = __toESM(require("node:path"));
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
var RUN_KIND_V2_MANIFEST_RELPATH = path2.join("lineage", "logical-run.json");

// src/domains/kernel/runtime-floor.ts
var NODE_FLOOR = Object.freeze({ major: 22, minor: 13 });
var RUNTIME_FLOOR_REQUIREMENT = `Node ${NODE_FLOOR.major}.${NODE_FLOOR.minor} or later, or Bun`;

// scripts/runtime-usage.ts
var LIBRARY = "LIBRARY";
var RUNTIME_USAGE = deepFreeze({
  "write-host-capability": "--cwd <root> [--host claude|codex] [--host-id <id>] [--source <label>]",
  "ensure-storage-layout": "[--cwd <root>] [--dry-run] [--detect-only] [--print]",
  "storage-gc": "[--cwd=<dir>] [--apply] [--ttl-hours=<n>] [--json]",
  "upgrade-chain": LIBRARY,
  "classify-intake": "[<prompt words...>]   (no words: the prompt is read from stdin)",
  "trace-summarize": "--run-id <id> [--cwd <path>] [--out <path>]",
  "wiki-revert": "<harvest_op_id> --run <run-id> [--cwd <dir>]\n       --list --run <run-id> [--cwd <dir>]",
  "wiki-promote": "<slug | candidate-path> [--run <run-id>] [--op <op-id>] [--cwd <dir>]",
  "rollback-walker": "--skill <slug> [--steps <n>] [--apply] [--cwd <path>]",
  "evolve-loop": "--skill <slug> --run-id <id> [--proposed-edit <path>] [--cwd <path>]\n       --apply <delta.json> [--run-id <id>] [--auto] [--cwd <path>]",
  tool: "run <name> [--args <json>] [--cwd <dir>]\n       mcp <name> [--cwd <dir>]\n       dry-run <name> [--args <json>] [--cwd <dir>]\n       approve <name> --approver <who> [--cwd <dir>]   (a person at a terminal)\n       list [--cwd <dir>]\n       verify <name> [--cwd <dir>]",
  "work-loop": "<bind|route|redirect|research-packet> --run-id <id> [--cwd <dir>]",
  "capability-adopt": "<verb> [flags]   (`help` lists the verbs)",
  "capability-profile": "hash-tree --cwd <root> [--json] [--for-run <run-id>]\n       baseline --cwd <root> --run-id <id>\n       emit --cwd <root> --run-id <id> --project-id <id> [--facts <file.json>]\n       candidates --cwd <root> --run-id <id>",
  "capability-profile-evidence": LIBRARY,
  "config-cmd": "<set|role|show|validate|providers|update-mcp-hashes|reconcile|ui|list|sources> [args] [--cwd <root>]",
  "dashboard-launch": "[--project-root <abs>] [--port <n>] [--dry-run] [--stop]",
  "migrate-guild": "[--root=<path>] [--mode=migrate|dry-run|skip] [--workspace]\n       --accept-grades [--root=<path>]",
  "initiative-gate": "<close-check|docs-workitems> --initiative <id> [--root <cwd>] [--exec-verified=true|false]",
  "config-ui-metadata": LIBRARY,
  "runstart-preflight": LIBRARY,
  "settings-resolver": LIBRARY,
  "models-cmd": "inspect [--cwd <repo-root>] [--run-id <id>] [--json]",
  "oq11-gate-check": "--gate=<phase> [--non-interactive|--interactive] [--auto-approve=spec,plan,build|all] [--named-phase]",
  "read-guild-config": "[--cwd <root>] [--rigor <profile>] [--host <id>] [--validate] [config overrides...]",
  "resume-lanes": "<runDir> [--json] [--cwd <repo-root>] [--slug <slug>]",
  "team-decide": "<review|restructure|gate|persist|record> [flags]",
  "agent-team-launcher": "--team <path> [--session-name <name>] [--cwd <path>] [--dry-run] [--run-id <id>]",
  "analyze-runs": "[--cwd <path>] [--min-runs <N>] [--out <path>] [--format text|json]",
  "analyze-structural": "[--cwd <path>] [--print]",
  "assign-layers": "[--cwd <path>] [--in <path>] [--print]",
  "audit-run-sinks": "--run-id <id> [--cwd <path>]",
  "build-tour": "[--cwd <path>] [--in <path>] [--print]",
  "check-handoff-receipts": "[--cwd <root>] --run-id <id>\n       --dir <handoffs-dir>\n       --receipt <file>",
  "check-lane-liveness": "--run-dir <abs .guild/runs/<id>> [flags]",
  "cost-gate": "[--cwd <path>] [--json]",
  "define-schema": LIBRARY,
  "definition-ref-for-dispatch": "--cwd <root> --name <id> --definition <relative-path> [--source project|shipped] [--tier T] [--default-tier T] [--capability-scope <s>]",
  "derive-domain": "[--cwd <path>] [--run-id <id>] [--in <path>] [--print]",
  "diff-learn": "[--cwd <path>] --base <sha> [--head <sha>] [--run-id <id>] [--print]",
  "emit-loop-event": "--event <name> --run-id <id> [--layer <l>] [--lane <id>] [--round <n>] [--gate <g>] [--cap <n>] [--cwd <root>]",
  "explore-schema": LIBRARY,
  "feedback-triage": "triage --run-id <id> --findings <findings.json> [--cwd <dir>]\n       file --run-id <id> --finding <finding-id> (--approve <operator> | --deny [reason]) [--cwd <dir>] [--dry-run]",
  "guild-run": "--host claude|codex [--mode <mode>] [--cwd <dir>] [--prompt <text> | --prompt-file <path>] [--contract <wire>] [--dry-run]",
  "ideation-min-build-cli": "[--cwd <root>] [--name <n>] [--description <d>] [--language <l>] [--now <iso>]",
  "ingest-similarity": "--category <category> --title <title> --content-file <path> [--cwd <root>]",
  "instantiate-template": "<template-id|path.json> [--slug=<s>] [--out-dir=<d>] [--cwd=<d>] [--stdout]",
  "k-stage-staleness": "[--cwd <path>] [--baseline] [--json]",
  "kb-snapshot": "snapshot --wiki-dir <abs> [--dest-dir <abs>] [--id <snapshot-id>]\n       verify --manifest <path> [--wiki-dir <abs>]\n       rollback --manifest <path> [--wiki-dir <abs>]",
  "knowledge-links-builder": "--root <project-root> [--dry-run]",
  "knowledge-links-traverse": "--cwd <repo-root> --task-id <id> [--json]",
  "knowledge-orchestrator": "--phase=round1|round2|finalize --cwd <repoRoot> [--run-id <id>] [--generated-at <iso>]",
  "learn-route": "--cwd <root> [-- <learn tokens...>]",
  "learn-scan": "[--cwd <path>] [--print] [--gen-ignore]",
  "learn-staleness": "[--cwd <path>] [--baseline] [--print]",
  "lifecycle-api": LIBRARY,
  "lint-context-bundle": "--bundle <file>",
  "mark-lane-dead": "<runDir> <laneId> --attempts <n> [--last-error <s>] [--run-id <id>] [--cwd <root>]",
  "lane-receipt-wait": "--cwd <repo> --run-id <run> --specialist <role> --task-id <id> --dispatched-at <iso> [--timeout-ms <n>] [--poll-ms <n>] [--no-record]",
  "pane-send": "--target <tmux-target> --message <text> [--host <claude|codex>] [--settle-ms <ms>] [--poll-limit <n>]",
  "pane-dispatch-trace": "--cwd <root> --run-id <id> --target <pane> --backend <b> --lane <id> [--lane <id>...] [--phase <p>]",
  "recall": "--query <text> [--cwd <root>] [--category <c>] [--limit <n>] [--run-id <id>]",
  "registry-rollup": "[--guild-dir <.guild>] [--write] [--json]",
  "resolve-specialist-capability-scope": "--team <path> --cwd <root> --run-id <id> --task-id <id> --role <role> [--team-sha256 <hex>]",
  "retention": "[--guild-dir <.guild>] [--apply] [--now <iso>]",
  "roster-resolve": "--cwd <projectRoot> [--plugin-root <dir>] [--write-registry] [--check] [--force] [--quiet]\n       mint <name> --class <workflowClass> [--host-native] --cwd <projectRoot>\n       migrate-team-roster --class <workflowClass> --cwd <projectRoot> [--dry-run]\n       --check-workspace-scopes --cwd <workspaceRoot>",
  "run-analysis": "run analyze <run-id> [--cwd <root>]\n       run compare <run-id> <run-id...> [--cwd <root>]\n       initiative analyze <initiative-id> [--cwd <root>]\n       artifact inspect <run|comparison> <source-id> [--cwd <root>]",
  "run-lock": "inspect|clear <run-dir | exclusion-file>",
  "telemetry-api": LIBRARY,
  "adapters-api": LIBRARY,
  "run-lifecycle": LIBRARY,
  "score-tier": "--signals '<json>' [--cwd <root>] [--model-tier <pin>]",
  "stamp-recall-importance": "--cwd <repo> [--dry-run] [--force] [--no-config-gate]",
  "station-compose": "<station> [--signals <file.json | ->] [--cwd <root>] [--plugin-root <dir>] [--run-id <id> --emit]",
  "task-cell-audit": "--cwd <root> --run-id <id> [--open]",
  "task-cell-team-result": "--cwd <root> --run-id <id> --station <station>",
  "task-cell-controller": "start --root <abs> --run <id> --phase <station> --worker-trust-policy <cooperative_local|isolated_worker> --lanes <abs> --team-plan <abs> --proposal <abs> [--package-root <abs> --reviewed-basis <abs>]\n       status --root <abs> --run <id> --consumer-policy <cooperative_local|isolated_worker> [--consumer-context same_run|release:<context.json>] [--view-version <v>]\n       record-loss --root <abs> --run <id>\n       approve-oracles --root <abs> --run <id> --phase <station> --decided-by <operator>\n       decide --root <abs> --run <id> --instance <id> --lead-binding-id <id> --decision <accepted|rejected> [--reason <text>]",
  "task-cell-ack": "--assignment <absolute assignment.json path>",
  "task-cell-api": LIBRARY,
  "stack-operations": "--cwd <absolute guild root>   (request JSON on stdin)",
  "stack-run-worker": "--runtime <absolute private runtime dir> --attempt <attempt-id>",
  "stack-qualify-host": "--cwd <absolute scratch guild root> --authorization <absolute reviewed-candidate.json>   (request JSON on stdin)",
  "validate-graph": "[--cwd <path>] [--in <path>] [--dry] [--print] [--force]\n       --cwd <path> --stdin",
  "verify-gate-pass": "--result <result-round.json> --artifact <artifact-file> [--packet-id <id>] [--force-pass]",
  "wiki-lint-checks": "[--root <repo>] [--json]",
  "workspace-detect": "[--cwd <root>] [--mode <mode>]",
  "workspace-federated-query": "--query <text> [--scope <scope>] [--cwd <root>]",
  "workspace-promote-upstream": "--workspace-root <root> --child <path> [--run-id <id>]",
  "workspace-write-manifest": "[--cwd <root>] [--mode <mode>]",
  "write-knowledge-links": LIBRARY,
  "write-task-run": "--cwd <root> --run-id <id> --task-id <id> [task fields...]"
});

// src/runtime/cli/guild.ts
var AUTHORITIES = Object.freeze(["session", "assignment", "operator", "none", "bootstrap"]);
var TABLE = commands_default;
var COMMANDS = Object.freeze(TABLE.commands);
var ALIASES = Object.freeze(TABLE.aliases);
function usageOf(name) {
  const row = COMMANDS[name];
  return row?.usage ?? RUNTIME_USAGE[name] ?? "";
}
function helpText() {
  const lines = ["usage: guild <command> [args...]", "       guild <command> --help", "", "commands:"];
  for (const name of Object.keys(COMMANDS).sort()) {
    const [first, ...rest] = usageOf(name).split("\n");
    lines.push(`  ${name} ${first ?? ""}`.trimEnd());
    for (const more of rest) lines.push(`  ${" ".repeat(name.length)} ${more.trim()}`);
  }
  const aliases = Object.entries(ALIASES).sort(([a], [b]) => a < b ? -1 : 1);
  if (aliases.length > 0) {
    lines.push("", "aliases:");
    for (const [alias, target] of aliases) lines.push(`  ${alias} -> ${target}`);
  }
  return `${lines.join("\n")}
`;
}
function resolveCommand(name) {
  if (Object.prototype.hasOwnProperty.call(COMMANDS, name)) return name;
  const target = ALIASES[name];
  return target !== void 0 && Object.prototype.hasOwnProperty.call(COMMANDS, target) ? target : null;
}
function suggestions(name) {
  const all = [...Object.keys(COMMANDS), ...Object.keys(ALIASES)];
  return all.filter((c) => c.includes(name) || name.includes(c) || c.startsWith(name.slice(0, 3))).sort().slice(0, 5);
}
function pluginRoot() {
  let dir = __dirname;
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path3.join(dir, ".claude-plugin", "plugin.json")) || fs.existsSync(path3.join(dir, "guild.inventory.json"))) return dir;
    dir = path3.dirname(dir);
  }
  return path3.resolve(__dirname, "..");
}
function runCommand(name, args) {
  const row = COMMANDS[name];
  const file = path3.join(pluginRoot(), row.script);
  if (!fs.existsSync(file)) {
    process.stderr.write(`guild: ${name} is not installed (missing ${row.script}). Re-install Guild.
`);
    return 1;
  }
  if (typeof process.versions["bun"] === "string") {
    const r = (0, import_node_child_process.spawnSync)(process.execPath, [file, ...args], { stdio: "inherit" });
    return r.status ?? 1;
  }
  process.argv = [process.argv[0], file, ...args];
  const Module = require("node:module");
  Module._load(file, null, true);
  return null;
}
function main(argv) {
  const [first, ...rest] = argv;
  if (first === void 0 || first === "--help" || first === "-h" || first === "help") {
    process.stdout.write(helpText());
    return first === void 0 ? 2 : 0;
  }
  const name = resolveCommand(first);
  if (name === null) {
    const near = suggestions(first);
    process.stderr.write(`guild: unknown command '${first}'.${near.length > 0 ? ` Did you mean: ${near.join(", ")}?` : ""} Run 'guild --help' for the list.
`);
    return 2;
  }
  return runCommand(name, rest);
}
if (require.main === module && /^guild\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  const code = main(process.argv.slice(2));
  if (code !== null) process.exitCode = code;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ALIASES,
  AUTHORITIES,
  COMMANDS,
  helpText,
  main,
  resolveCommand,
  runCommand,
  suggestions,
  usageOf
});
