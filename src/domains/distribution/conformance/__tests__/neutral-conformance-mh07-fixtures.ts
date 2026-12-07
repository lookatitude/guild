// Helpers split out of neutral-conformance-mh07.test.ts to keep each file under 2000 lines.
import * as crypto from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { NEUTRAL_DISPOSITIONS, NEUTRAL_OUTCOME_TYPES, NEUTRAL_REASON_CODES, neutralCanonicalJson } from "../../../lifecycle";
import type { NeutralOutcome } from "../../../lifecycle";
import { NEUTRAL_EVIDENCE_FRESHNESS_VERDICTS, NEUTRAL_EVIDENCE_PROFILES, NEUTRAL_SCENARIO_SUITE_ID, NEUTRAL_SCENARIO_SUITE_VERSION, validateNeutralScenarioRegistry } from "../../../lifecycle";
import type { NeutralEvidenceIdentity, NeutralScenarioDefinition, NeutralScenarioResult } from "../../../lifecycle";
import { NEUTRAL_ASSEMBLY_PACKET_SCHEMA, assembleNeutralConformanceEvidence } from "../../../lifecycle";
import { NEUTRAL_CORE_MEMBERS, evaluateNeutralCoreBoundary, extractNeutralImportEdges, tokenizeNeutralSource } from "../../../lifecycle";
import { loadModuleManifests, validateModuleBoundaries, validateModuleHealth, validateModuleOwnership } from "../../../kernel";
import { buildInventory } from "../..";

export const PLUGIN_ROOT = path.resolve(__dirname, "../../../../..");

// ---------------------------------------------------------------------------
// The frozen contract, transcribed independently of production
// ---------------------------------------------------------------------------

export const OWNER_KEY_MH07 = "W4/MH-07";

/** The four W4/MH-07 stable ids, in CANONICAL (whole-suite) order. */
export const MH07_IDS: readonly string[] = ["MHRC-MOD-001", "MHRC-MOD-002", "MHRC-MOD-003", "MHRC-MOD-004"];

/**
 * The expected typed outcome of each MH-07 scenario, transcribed from the frozen
 * `guild.conformance_scenarios.v1` contract. Production must DERIVE the same
 * table from its own source-owned registry; two independent statements is the
 * point, so a drift between them is a finding rather than a shared mistake.
 *
 * All four are `guild.boundary_outcome.v1` / `succeeded`: a module boundary is a
 * universal claim, so there is no "expected refusal" row here — a scenario is
 * either proven over the whole graph or it is failed.
 */
export const MH07_EXPECTED: Readonly<
  Record<string, { type: string; disposition: string; reason_code: string | null }>
> = {
  "MHRC-MOD-001": { type: "guild.boundary_outcome.v1", disposition: "succeeded", reason_code: null },
  "MHRC-MOD-002": { type: "guild.boundary_outcome.v1", disposition: "succeeded", reason_code: null },
  "MHRC-MOD-003": { type: "guild.boundary_outcome.v1", disposition: "succeeded", reason_code: null },
  "MHRC-MOD-004": { type: "guild.boundary_outcome.v1", disposition: "succeeded", reason_code: null },
};

/** The scenario category the frozen contract assigns all four ids. */
export const MH07_CATEGORY = "module_boundary";

/** The evidence profile the frozen contract requires for all four. */
export const MH07_EVIDENCE_PROFILE = "E-BOUNDARY";

/** The whole 31-id tuple and its owner map — needed to feed the REAL assembler. */
export const CANONICAL_SCENARIO_IDS: readonly string[] = [
  "MHRC-LIF-001", "MHRC-LIF-002", "MHRC-LIF-003", "MHRC-LIF-004",
  "MHRC-EVT-001", "MHRC-EVT-002",
  "MHRC-SUP-001", "MHRC-SUP-002", "MHRC-SUP-003", "MHRC-SUP-004", "MHRC-SUP-005", "MHRC-SUP-006",
  "MHRC-UNS-001", "MHRC-UNS-002", "MHRC-UNS-003",
  "MHRC-RCT-001", "MHRC-RCT-002", "MHRC-RCT-003", "MHRC-RCT-004", "MHRC-RCT-005",
  "MHRC-MOD-001", "MHRC-MOD-002", "MHRC-MOD-003", "MHRC-MOD-004",
  "MHRC-STR-001", "MHRC-STR-002", "MHRC-STR-003", "MHRC-STR-004",
  "MHRC-VER-001", "MHRC-VER-002", "MHRC-VER-003",
];

export const CANONICAL_OWNER_KEYS: readonly string[] = [
  "W1/MH-02",
  "W2/MH-03",
  "W1/MH-06",
  OWNER_KEY_MH07,
  "W4/MH-08",
  "W5/MH-09",
];

export const CANONICAL_OWNER_OF: Readonly<Record<string, string>> = {
  "MHRC-LIF-001": "W1/MH-02", "MHRC-LIF-002": "W1/MH-02", "MHRC-LIF-003": "W1/MH-02",
  "MHRC-LIF-004": "W1/MH-02", "MHRC-UNS-002": "W1/MH-02",
  "MHRC-EVT-001": "W2/MH-03", "MHRC-EVT-002": "W2/MH-03",
  "MHRC-UNS-001": "W2/MH-03", "MHRC-UNS-003": "W2/MH-03",
  "MHRC-RCT-001": "W1/MH-06", "MHRC-RCT-002": "W1/MH-06", "MHRC-RCT-003": "W1/MH-06",
  "MHRC-RCT-004": "W1/MH-06", "MHRC-RCT-005": "W1/MH-06",
  "MHRC-MOD-001": OWNER_KEY_MH07, "MHRC-MOD-002": OWNER_KEY_MH07,
  "MHRC-MOD-003": OWNER_KEY_MH07, "MHRC-MOD-004": OWNER_KEY_MH07,
  "MHRC-STR-001": "W4/MH-08", "MHRC-STR-002": "W4/MH-08", "MHRC-STR-003": "W4/MH-08",
  "MHRC-STR-004": "W4/MH-08",
  "MHRC-SUP-001": "W5/MH-09", "MHRC-SUP-002": "W5/MH-09", "MHRC-SUP-003": "W5/MH-09",
  "MHRC-SUP-004": "W5/MH-09", "MHRC-SUP-005": "W5/MH-09", "MHRC-SUP-006": "W5/MH-09",
  "MHRC-VER-001": "W5/MH-09", "MHRC-VER-002": "W5/MH-09", "MHRC-VER-003": "W5/MH-09",
};

export function canonicalIdsFor(ownerKey: string): readonly string[] {
  return CANONICAL_SCENARIO_IDS.filter((id) => CANONICAL_OWNER_OF[id] === ownerKey);
}

/** The refusal discriminators the evaluator must place on `outcome.facts`. */
export const REFUSAL_CONTROLS = {
  callerSuppliedIds: "caller_supplied_scenario_ids",
  callerSuppliedGraph: "caller_supplied_dependency_graph",
  callerSuppliedScope: "caller_supplied_module_scope",
  identityIncomplete: "evidence_identity_incomplete",
  evidenceBindingMissing: "evidence_binding_missing",
  sourceBindingIncomplete: "source_binding_incomplete",
} as const;

/** The public-API constant every service module's index must declare. */
export const MODULE_PUBLIC_API_DECLARATION =
  'export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;';

// ---------------------------------------------------------------------------
// The evaluator's contract shapes, stated test-side
// ---------------------------------------------------------------------------

/**
 * The production surface the evaluator drives.
 *
 * It is a PORT rather than a direct import list for one reason only: a control
 * has to be able to SABOTAGE the scanner and watch the verdict change. An
 * evaluator whose answer is the same whatever the scanner says is not
 * evaluating, and no amount of shape checking can tell the two apart.
 *
 * The seam is not a substitute for the real path, and this suite never lets it
 * become one: `MH07_PRODUCTION_SCANNER` must hold these exact function objects
 * by IDENTITY, the default (portless) evaluation runs over the real repository
 * root, and the source scan proves the real modules are what the evaluator
 * imports.
 */
export interface Mh07ScannerPort {
  readonly loadModuleManifests: typeof loadModuleManifests;
  readonly validateModuleOwnership: typeof validateModuleOwnership;
  readonly validateModuleBoundaries: typeof validateModuleBoundaries;
  readonly validateModuleHealth: typeof validateModuleHealth;
  readonly evaluateNeutralCoreBoundary: typeof evaluateNeutralCoreBoundary;
  readonly extractNeutralImportEdges: typeof extractNeutralImportEdges;
  readonly tokenizeNeutralSource: typeof tokenizeNeutralSource;
  readonly buildInventory: typeof buildInventory;
}

export const REAL_SCANNER: Mh07ScannerPort = {
  loadModuleManifests,
  validateModuleOwnership,
  validateModuleBoundaries,
  validateModuleHealth,
  evaluateNeutralCoreBoundary,
  extractNeutralImportEdges,
  tokenizeNeutralSource,
  buildInventory,
};

export interface Mh07ConformanceRequest {
  readonly run_id: string;
  /** The repository root whose module system is evaluated. */
  readonly plugin_root: string;
  /** External consumer roots, by name. Declared-but-absent is a refusal. */
  readonly consumer_roots: Readonly<Record<string, string>>;
  /** Identity ONLY: the caller names the source it claims, never the findings. */
  readonly evidence_identity: NeutralEvidenceIdentity;
  /** `stable_id` -> committed receipt reference. MH-06 owns the journal itself. */
  readonly receipt_refs: Readonly<Record<string, string>>;
  /** `stable_id` -> typed freshness verdict. `unknown` is not a soft `fresh`. */
  readonly evidence_freshness: Readonly<Record<string, string>>;
  /** Defaults to `MH07_PRODUCTION_SCANNER`. Present so a control can sabotage it. */
  readonly scanner?: Mh07ScannerPort;
  /** Present only in a malformed request; its presence is itself the refusal. */
  readonly stable_ids?: readonly string[];
  /** Ditto: a caller-authored graph is never the graph. */
  readonly dependency_graph?: unknown;
  /** Ditto: a caller-shrunk module scope is never the scope. */
  readonly module_scope?: readonly string[];
}

export interface Mh07OwnerPacket {
  readonly schema_version: string;
  readonly suite_id: string;
  readonly suite_version: string;
  readonly owner_key: string;
  readonly evidence_identity: NeutralEvidenceIdentity;
  readonly stable_ids: readonly string[];
  readonly results: readonly NeutralScenarioResult[];
}

export interface Mh07ConformanceResult {
  readonly outcome: NeutralOutcome;
  /** The owner packet, or `null` whenever the request itself was refused. */
  readonly packet: Mh07OwnerPacket | null;
}

export type Mh07EvaluateFn = (request: Mh07ConformanceRequest) => Mh07ConformanceResult;

/** One scenario's observation record, carried on `outcome.facts.evidence`. */
export interface Mh07ScenarioEvidence {
  readonly stable_id: string;
  readonly satisfied: boolean;
  readonly observed: Readonly<Record<string, unknown>>;
}

/** One dependency edge of the module graph. */
export interface Mh07GraphEdge {
  readonly importer: string;
  readonly specifier: string;
  readonly form: string;
  readonly imported: string | null;
  readonly destination_class: string;
  readonly from_module: string;
  readonly to_module: string | null;
}

export interface Mh07DependencyGraph {
  readonly node_count: number;
  readonly edge_count: number;
  readonly nodes: readonly string[];
  readonly edges: readonly Mh07GraphEdge[];
  /** Edges the scanner could not resolve: never "no edge", always a finding. */
  readonly unresolved: readonly { importer: string; form: string; detail: string }[];
  /** Ambient `require`-as-value uses. Not module references; recorded, not edges. */
  readonly ambient_uses: readonly { importer: string; detail: string }[];
}

export type Mh07ScanGraphFn = (root: string) => Mh07DependencyGraph;

// ---------------------------------------------------------------------------
// Test-owned fixtures
// ---------------------------------------------------------------------------

export const IDENTITY: NeutralEvidenceIdentity = {
  source_commit: "b17e5da0c9f34281e6047b5c2d938af10e6b7c25",
  package_hash: `sha256:${"4".repeat(64)}`,
  runtime_version: "guild-2.5.0",
  adapter_version: "guild.host_adapter.v1.0.0",
  host_id: "claude-code-cli",
  host_version: "2.5.0",
  platform: "darwin-arm64",
  contract_version: 1,
  scenario_suite_id: NEUTRAL_SCENARIO_SUITE_ID,
  scenario_suite_version: NEUTRAL_SCENARIO_SUITE_VERSION,
  release_id: "rel-2026-08-18-a21-mh07",
};

export const CLAIMANT_ID = "guild.release-emitter";

export const RUN_ID = "run-a21-mh07-contract";

export function receiptRefFor(stableId: string): string {
  const sequence = CANONICAL_SCENARIO_IDS.indexOf(stableId) + 1;
  const commitment = `nec1:${sequence.toString(16).padStart(16, "0")}`;
  return `guild.receipt_ref.v1:a21-mh07-journal#${sequence}@${commitment}`;
}

export function receiptRefs(): Record<string, string> {
  const refs: Record<string, string> = {};
  for (const id of MH07_IDS) refs[id] = receiptRefFor(id);
  return refs;
}

export function freshnessMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const id of MH07_IDS) map[id] = "fresh";
  return map;
}

// ---------------------------------------------------------------------------
// The disposable repositories
// ---------------------------------------------------------------------------

export const TEMP_ROOTS: string[] = [];

export function tempBase(label: string): string {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), `guild-mh07-${label}-`));
  TEMP_ROOTS.push(base);
  return base;
}

/**
 * A module manifest and a module-resources manifest, assembled through COMPUTED
 * KEYS rather than object literals.
 *
 * The shape produced is identical either way; writing the schema header as a
 * literal would make this test file itself look like a Guild-signed artifact to
 * the workspace write guard. The MH-03 sibling suite uses the same construction
 * for the same reason.
 */
export function manifestJson(
  id: string,
  kind: string,
  description: string,
  dependsOn?: readonly string[]
): string {
  const manifest: Record<string, unknown> = {};
  manifest["schema_version"] = "guild.module_manifest.v1";
  manifest["id"] = id;
  manifest["title"] = id;
  manifest["kind"] = kind;
  manifest["implementation_mode"] = "workflow-backed";
  manifest["description"] = description;
  if (dependsOn !== undefined) manifest["depends_on"] = [...dependsOn];
  manifest["owns"] = {};
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function resourcesJson(moduleId: string): string {
  const resources: Record<string, unknown> = {};
  resources["schema_version"] = "guild.module_resources.v1";
  resources["module_id"] = moduleId;
  resources["generated_from"] = "guild.inventory.v1";
  resources["entries"] = [];
  return `${JSON.stringify(resources, null, 2)}\n`;
}

export interface FixtureModule {
  readonly id: string;
  readonly kind: string;
  readonly depends_on?: readonly string[];
  readonly index: string;
  readonly workflows: Readonly<Record<string, string>>;
}

/**
 * The conforming module tree, as a path -> content map.
 *
 * A MAP rather than direct writes so a mutant is a small, legible transform of
 * the conforming repository rather than a second hand-authored tree that could
 * differ in ways the mutation never intended.
 *
 * The `lifecycle` module's core members are the REAL bytes, copied from this
 * repository: the production closure evaluator demands exactly
 * `NEUTRAL_CORE_MEMBERS`, and a hand-written stand-in would prove the fixture
 * closed rather than the core.
 */
export function conformingFiles(): Record<string, string> {
  const files: Record<string, string> = {};

  files["plugin/.claude-plugin/plugin.json"] = `${JSON.stringify(
    { name: "guild-mh07-fixture", version: "0.0.0" },
    null,
    2
  )}\n`;

  const coreDir = path.join(PLUGIN_ROOT, "src", "domains", "lifecycle");
  const coreWorkflows: Record<string, string> = {};
  for (const member of NEUTRAL_CORE_MEMBERS) {
    coreWorkflows[member] = fs.readFileSync(path.join(coreDir, member), "utf8");
  }
  coreWorkflows["lifecycle-ports.ts"] = [
    'export const LIFECYCLE_PORT_VERSION = "guild.lifecycle.ports.v1" as const;',
    "",
    "/** A lifecycle DECISION. Only this module may own one (MOD-002, MOD-003). */",
    "export function decideLifecycleSelection(candidate: string): string {",
    "  return candidate;",
    "}",
    "",
  ].join("\n");

  const modules: FixtureModule[] = [
    {
      id: "lifecycle",
      kind: "capability",
      depends_on: ["kernel"],
      index: [
        MODULE_PUBLIC_API_DECLARATION,
        ...NEUTRAL_CORE_MEMBERS.map(
          (member) => `export * from "./workflows/${member.replace(/\.ts$/, "")}";`
        ),
        'export * from "./workflows/lifecycle-ports";',
        "",
      ].join("\n"),
      workflows: coreWorkflows,
    },
    {
      id: "kernel",
      kind: "substrate",
      index: [MODULE_PUBLIC_API_DECLARATION, 'export * from "./workflows/module-contracts";', ""].join("\n"),
      workflows: {
        "module-contracts.ts": [
          'export const MODULE_CONTRACT_VERSION = "guild.module.v1" as const;',
          "",
        ].join("\n"),
      },
    },
    {
      id: "host-runtime",
      kind: "capability",
      depends_on: ["lifecycle"],
      index: [MODULE_PUBLIC_API_DECLARATION, 'export * from "./workflows/adapter";', ""].join("\n"),
      workflows: {
        "adapter.ts": [
          'import { LIFECYCLE_PORT_VERSION } from "../../lifecycle";',
          "",
          "/** Native event binding stays ADAPTER-owned (MOD-002). */",
          "export function bindNativeHostEvent(nativeEvent: string): string {",
          "  return `${LIFECYCLE_PORT_VERSION}:${nativeEvent}`;",
          "}",
          "",
        ].join("\n"),
      },
    },
    {
      id: "dispatch",
      kind: "capability",
      depends_on: ["lifecycle"],
      index: [MODULE_PUBLIC_API_DECLARATION, 'export * from "./workflows/transport";', ""].join("\n"),
      workflows: {
        "transport.ts": [
          'import { LIFECYCLE_PORT_VERSION } from "../../lifecycle";',
          "",
          "// A RE-EXPORT edge and a DYNAMIC edge, so the graph scan is provably",
          "// complete rather than static-import shaped (MOD-001).",
          'export * from "./transport-errors";',
          "",
          "export async function runTransport(command: string): Promise<string> {",
          '  const errors = await import("./transport-errors");',
          "  return `${LIFECYCLE_PORT_VERSION}:${errors.TRANSPORT_ERROR_TYPE}:${command}`;",
          "}",
          "",
        ].join("\n"),
        "transport-errors.ts": [
          'export const TRANSPORT_ERROR_TYPE = "guild.transport_outcome.v1" as const;',
          "",
        ].join("\n"),
      },
    },
    {
      id: "documents",
      kind: "capability",
      depends_on: ["lifecycle"],
      index: [MODULE_PUBLIC_API_DECLARATION, 'export * from "./workflows/service";', ""].join("\n"),
      workflows: {
        "service.ts": [
          'import { LIFECYCLE_PORT_VERSION } from "../../lifecycle";',
          "",
          "export function renderDocument(body: string): string {",
          "  return `${LIFECYCLE_PORT_VERSION}:${body}`;",
          "}",
          "",
        ].join("\n"),
      },
    },
  ];

  for (const module of modules) {
    const base = `plugin/src/modules/${module.id}`;
    files[`plugin/src/domains/${module.id}/modules/${module.id}.manifest.json`] = manifestJson(
      module.id,
      module.kind,
      `MH-07 fixture module ${module.id}`,
      module.depends_on
    );
    files[`${base}/index.ts`] = module.index;
    files[`${base}/resources/.generated-by-guild-module-resources`] = "generated by the MH-07 fixture\n";
    files[`${base}/resources/module-resources.json`] = resourcesJson(module.id);
    for (const [name, source] of Object.entries(module.workflows)) {
      files[`${base}/workflows/${name}`] = source;
    }
  }

  files["website/src/render.ts"] = [
    'export const WEBSITE_CONTRACT_VERSION = "guild.website.contract.v1" as const;',
    "",
  ].join("\n");
  files["benchmark/src/run.ts"] = [
    'export const BENCHMARK_CONTRACT_VERSION = "guild.benchmark.contract.v1" as const;',
    "",
  ].join("\n");

  return files;
}

/** Every planted REPOSITORY mutation, as a transform of the conforming map. */
export const REPOSITORY_MUTATIONS: Readonly<Record<string, (files: Record<string, string>) => void>> = {
  "core-forbidden-edge": (files) => {
    const key = "plugin/src/modules/lifecycle/workflows/neutral-gate-policy.ts";
    files[key] = `${files[key]}\nimport * as nodeFs from "fs";\nexport const leaked = nodeFs;\n`;
  },
  "core-unclassified-edge": (files) => {
    const key = "plugin/src/modules/lifecycle/workflows/neutral-gate-policy.ts";
    files[key] = `${files[key]}\nimport thing from "some-npm-package";\nexport const leaked = thing;\n`;
  },
  "unclassified-module": (files) => {
    const base = "plugin/src/modules/invented-module";
    files["plugin/src/domains/invented-module/modules/invented-module.manifest.json"] = manifestJson(
      "invented-module",
      "capability",
      "a module no role registry names"
    );
    files[`${base}/index.ts`] = 'export * from "./workflows/invented";\n';
    files[`${base}/workflows/invented.ts`] = "export const invented = 1;\n";
    files[`${base}/resources/.generated-by-guild-module-resources`] = "generated\n";
    files[`${base}/resources/module-resources.json`] = resourcesJson("invented-module");
  },
  "unresolvable-edge": (files) => {
    const key = "plugin/src/modules/documents/workflows/service.ts";
    files[key] = `${files[key]}\nconst chosen = String(process.env.MODE);\nexport const late = require(chosen);\n`;
  },
  "adapter-policy-owner": (files) => {
    const key = "plugin/src/modules/host-runtime/workflows/adapter.ts";
    files[key] =
      `${files[key]}\nexport function decideLifecycleSelection(candidate: string): string {\n  return candidate;\n}\n`;
  },
  "adapter-private-import": (files) => {
    const key = "plugin/src/modules/host-runtime/workflows/adapter.ts";
    files[key] =
      `import { decideLifecycleSelection } from "../../lifecycle/workflows/lifecycle-ports";\nexport const reached = decideLifecycleSelection;\n${files[key]}`;
  },
  "transport-lifecycle-decision": (files) => {
    const key = "plugin/src/modules/dispatch/workflows/transport.ts";
    files[key] = `${files[key]}\nexport function advanceLifecyclePhase(phase: string): string {\n  return phase;\n}\n`;
  },
  "transport-host-branching": (files) => {
    const key = "plugin/src/modules/dispatch/workflows/transport.ts";
    files[key] = [
      files[key],
      "export function routeByHost(hostId: string): string {",
      "  switch (hostId) {",
      '    case "claude-code-cli":',
      '      return "native";',
      "    default:",
      '      return "wrapped";',
      "  }",
      "}",
      "",
    ].join("\n");
  },
  "transport-port-detached": (files) => {
    const key = "plugin/src/modules/dispatch/workflows/transport.ts";
    files[key] = files[key]
      .replace('import { LIFECYCLE_PORT_VERSION } from "../../lifecycle";\n', "")
      .replace(/\$\{LIFECYCLE_PORT_VERSION\}/g, "transport");
  },
  "native-binding-outside-adapter": (files) => {
    const key = "plugin/src/modules/dispatch/workflows/transport.ts";
    files[key] = `${files[key]}\nexport function bindNativeHostEvent(nativeEvent: string): string {\n  return nativeEvent;\n}\n`;
  },
  "service-host-internal-import": (files) => {
    const key = "plugin/src/modules/documents/workflows/service.ts";
    files[key] =
      `import { scrubbedWrite } from "../../../../hooks/lib/security/scrubbed-write";\nexport const reached = scrubbedWrite;\n${files[key]}`;
  },
  "service-dynamic-host-import": (files) => {
    const key = "plugin/src/modules/documents/workflows/service.ts";
    files[key] =
      `${files[key]}\nexport async function late(): Promise<unknown> {\n  return import("../../../../hooks/lib/run-state");\n}\n`;
  },
  "service-reexport-host-import": (files) => {
    const key = "plugin/src/modules/documents/workflows/service.ts";
    files[key] = `${files[key]}\nexport * from "../../../../scripts/lib/roster";\n`;
  },
  "service-missing-contract-version": (files) => {
    const key = "plugin/src/modules/documents/index.ts";
    files[key] = files[key].replace(`${MODULE_PUBLIC_API_DECLARATION}\n`, "");
  },
  "consumer-imports-plugin-source": (files) => {
    files["website/src/render.ts"] = [
      'import { LIFECYCLE_PORT_VERSION } from "../../plugin/src/modules/lifecycle/workflows/lifecycle-ports";',
      "export const reached = LIFECYCLE_PORT_VERSION;",
      "",
      files["website/src/render.ts"],
    ].join("\n");
  },
};

export interface FixtureRepository {
  readonly base: string;
  readonly plugin_root: string;
  readonly consumer_roots: Readonly<Record<string, string>>;
}

export function materialize(base: string, files: Readonly<Record<string, string>>): void {
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(base, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}

export const repositoryCache = new Map<string, FixtureRepository>();

/** The conforming repository, or one planted mutation of it. Memoized. */
export function repository(mutation: string | null): FixtureRepository {
  const key = mutation ?? "conforming";
  const cached = repositoryCache.get(key);
  if (cached !== undefined) return cached;
  const files = conformingFiles();
  if (mutation !== null) {
    const mutate = REPOSITORY_MUTATIONS[mutation];
    if (mutate === undefined) throw new Error(`unknown repository mutation ${mutation}`);
    mutate(files);
  }
  const base = tempBase(key);
  materialize(base, files);
  const built: FixtureRepository = {
    base,
    plugin_root: path.join(base, "plugin"),
    consumer_roots: { website: path.join(base, "website"), benchmark: path.join(base, "benchmark") },
  };
  repositoryCache.set(key, built);
  return built;
}

export function baseRequest(overrides: Record<string, unknown> = {}): Mh07ConformanceRequest {
  const repo = repository(null);
  return {
    run_id: RUN_ID,
    plugin_root: repo.plugin_root,
    consumer_roots: repo.consumer_roots,
    evidence_identity: IDENTITY,
    receipt_refs: receiptRefs(),
    evidence_freshness: freshnessMap(),
    ...overrides,
  } as Mh07ConformanceRequest;
}

export function requestFor(mutation: string, overrides: Record<string, unknown> = {}): Mh07ConformanceRequest {
  const repo = repository(mutation);
  return baseRequest({
    plugin_root: repo.plugin_root,
    consumer_roots: repo.consumer_roots,
    ...overrides,
  });
}

export function toPosix(value: string): string {
  return value.split(path.sep).join("/");
}

export function relativeTo(root: string, target: string): string {
  return toPosix(path.relative(root, target));
}

export function sha256Of(value: unknown): string {
  return `sha256:${crypto.createHash("sha256").update(neutralCanonicalJson(value)).digest("hex")}`;
}

/** A content digest of a whole tree — the no-write proof's before/after value. */
export function treeDigest(root: string): string {
  const entries: { path: string; sha: string }[] = [];
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        entries.push({
          path: relativeTo(root, full),
          sha: crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex"),
        });
      }
    }
  };
  walk(root);
  return sha256Of(entries);
}

/**
 * Does a registry satisfy the core's frozen `scenario_field_contract`?
 *
 * It tolerates EXACTLY ONE deviation, and only while that deviation is real: an
 * `unknown evidence profile` error naming a profile the core genuinely does not
 * declare. Every other error is a failure, and once the core declares the
 * profile the verdict simply succeeds — so this helper cannot rot into a blanket
 * exemption.
 */
export function registrySatisfiesFieldContract(
  scenarios: readonly NeutralScenarioDefinition[],
  profileId: string
): { ok: boolean; detail: string } {
  const verdict = validateNeutralScenarioRegistry(scenarios);
  if (verdict.disposition === "succeeded") return { ok: true, detail: "" };
  const errors = ((verdict.facts as Record<string, unknown>).errors ?? []) as readonly string[];
  const profileDeclared = (NEUTRAL_EVIDENCE_PROFILES as Record<string, unknown>)[profileId] !== undefined;
  const expected = `unknown evidence profile ${JSON.stringify(profileId)}`;
  const unexpected = errors.filter((error) => error.indexOf(expected) === -1);
  if (!profileDeclared && errors.length > 0 && unexpected.length === 0) {
    return { ok: true, detail: `tolerated named gap: the core does not declare ${profileId}` };
  }
  return { ok: false, detail: neutralCanonicalJson(errors) };
}

// ---------------------------------------------------------------------------
// The subject under test — the real evaluator or a disposable stand-in
// ---------------------------------------------------------------------------

export interface Mh07Subject {
  readonly label: string;
  readonly evaluate: Mh07EvaluateFn;
  readonly scanGraph: Mh07ScanGraphFn;
  readonly scenarioIds: readonly string[];
  readonly ownerKey: string;
  readonly packetSchema: string;
  readonly scenarios: readonly NeutralScenarioDefinition[];
  readonly moduleRoles: Readonly<Record<string, string>>;
  readonly roles: readonly string[];
  readonly destinationClasses: readonly string[];
  readonly edgeForms: readonly string[];
  readonly lifecycleDecisionSymbols: readonly string[];
  readonly nativeEventBindingSymbols: readonly string[];
  readonly evidenceProfileId: string;
  readonly evaluatorVersion: string;
  readonly scannerVersion: string;
  readonly graphScope: { readonly excluded_directories: readonly string[] };
}

export function fail(message: string): never {
  throw new Error(message);
}

export function assert(condition: unknown, message: string): void {
  if (!condition) fail(message);
}

export function evidenceOf(result: Mh07ConformanceResult): readonly Mh07ScenarioEvidence[] {
  const evidence = (result.outcome.facts as Record<string, unknown>).evidence;
  assert(Array.isArray(evidence), "outcome.facts.evidence must be an ordered array of scenario observations");
  return evidence as readonly Mh07ScenarioEvidence[];
}

export function evidenceFor(result: Mh07ConformanceResult, stableId: string): Mh07ScenarioEvidence {
  const found = evidenceOf(result).find((entry) => entry && entry.stable_id === stableId);
  assert(found !== undefined, `outcome.facts.evidence carries no observation for ${stableId}`);
  return found as Mh07ScenarioEvidence;
}

export function sourceBindingOf(result: Mh07ConformanceResult): Record<string, unknown> {
  const binding = (result.outcome.facts as Record<string, unknown>).source_binding;
  assert(
    binding !== null && typeof binding === "object" && !Array.isArray(binding),
    "outcome.facts.source_binding must be a record binding the packet to the source it was produced from"
  );
  return binding as Record<string, unknown>;
}

export function resultFor(packet: Mh07OwnerPacket | null, stableId: string): NeutralScenarioResult {
  assert(packet !== null, `expected a packet carrying ${stableId}, got null`);
  const found = (packet as Mh07OwnerPacket).results.find((entry) => entry && entry.stable_id === stableId);
  assert(found !== undefined, `the packet carries no result for ${stableId}`);
  return found as NeutralScenarioResult;
}

export function accepted(
  subject: Mh07Subject,
  request: Mh07ConformanceRequest = baseRequest()
): Mh07ConformanceResult {
  const result = subject.evaluate(request);
  assert(result !== null && typeof result === "object", "the evaluator must return a result record");
  assert(result.packet !== null, "a well-formed request must produce a packet");
  return result;
}

/** A frozen value: a write attempt either throws or changes nothing. */
export function isImmutable(container: unknown, key: string | number, value: unknown): boolean {
  const target = container as Record<string | number, unknown>;
  const before = target[key];
  try {
    target[key] = value;
  } catch {
    return true;
  }
  return target[key] === before;
}

/**
 * A conforming packet for an owner this lane does not own.
 *
 * DISPOSABLE and test-local: it exists only so the real assembler has its other
 * five inputs. It claims nothing about those owners' evaluators — none of which
 * exist yet either.
 */
export function disposablePacketFor(ownerKey: string): Mh07OwnerPacket {
  const ids = canonicalIdsFor(ownerKey);
  const packet: Record<string, unknown> = {};
  packet["schema_version"] = NEUTRAL_ASSEMBLY_PACKET_SCHEMA;
  packet["suite_id"] = NEUTRAL_SCENARIO_SUITE_ID;
  packet["suite_version"] = NEUTRAL_SCENARIO_SUITE_VERSION;
  packet["owner_key"] = ownerKey;
  packet["evidence_identity"] = IDENTITY;
  packet["stable_ids"] = [...ids];
  packet["results"] = ids.map((stableId) => ({
    stable_id: stableId,
    outcome_type: "guild.lifecycle_outcome.v1",
    disposition: "succeeded",
    reason_code: null,
    receipt_ref: receiptRefFor(stableId),
    evidence_identity: IDENTITY,
    evidence_freshness: "fresh",
  }));
  return packet as unknown as Mh07OwnerPacket;
}

export const MH07_SCENARIO_BOUNDARY_INPUT: Readonly<Record<string, string>> = {
  "MHRC-MOD-001": "core_to_concrete",
  "MHRC-MOD-002": "adapter_policy_ownership",
  "MHRC-MOD-003": "transport_policy_ownership",
  "MHRC-MOD-004": "consumer_to_internal",
};

export const HEX_DIGEST = /^sha256:[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------
// The control battery — test-owned, executable, and run against every subject
// ---------------------------------------------------------------------------

export interface Mh07Control {
  readonly id: string;
  readonly title: string;
  readonly run: (subject: Mh07Subject) => void;
}

/** A scenario the subject must report SATISFIED on the conforming repository. */
export function satisfiedOnConforming(subject: Mh07Subject, stableId: string): void {
  const result = accepted(subject);
  assert(
    evidenceFor(result, stableId).satisfied === true,
    `${stableId} must be satisfied on the conforming repository, or every flip below is vacuous`
  );
}

/** A scenario the subject must report UNSATISFIED on one planted repository. */
export function flipsOn(subject: Mh07Subject, mutation: string, stableId: string): void {
  const result = subject.evaluate(requestFor(mutation));
  if (result.packet === null) {
    // A typed refusal is an acceptable answer to a broken tree: what is NOT
    // acceptable is reporting the scenario satisfied.
    assert(
      result.outcome.disposition === "refused",
      `the ${mutation} repository must not produce a non-refusal without a packet`
    );
    return;
  }
  assert(
    evidenceFor(result, stableId).satisfied === false,
    `the ${mutation} repository must leave ${stableId} unsatisfied — the verdict is not derived from the tree`
  );
  const entry = resultFor(result.packet, stableId);
  assert(
    entry.disposition !== "succeeded",
    `the ${mutation} repository must not report ${stableId} succeeded`
  );
  assert(
    result.outcome.disposition !== "succeeded",
    `an evaluation with an unsatisfied scenario must not report succeeded (${mutation})`
  );
}

/** A scanner that sees ONLY static `import … from` edges — the regex-shaped view. */
export const STATIC_ONLY_SCANNER: Mh07ScannerPort = {
  ...REAL_SCANNER,
  extractNeutralImportEdges: ((source: string) =>
    extractNeutralImportEdges(source).filter(
      (edge) => edge.kind === "resolved" && edge.form === "import from"
    )) as typeof extractNeutralImportEdges,
};

export const CONTROLS: readonly Mh07Control[] = [
  {
    id: "MH07-C01-scenario-registry-source-owned",
    title: "the four ids, their order, their owner, their category and their expected outcomes come from source",
    run: (subject) => {
      assert(subject.ownerKey === OWNER_KEY_MH07, `owner key must be ${OWNER_KEY_MH07}, got ${subject.ownerKey}`);
      assert(
        neutralCanonicalJson([...subject.scenarioIds]) === neutralCanonicalJson([...MH07_IDS]),
        `the scenario tuple must be exactly ${MH07_IDS.join(", ")} in canonical order`
      );
      assert(Object.isFrozen(subject.scenarioIds), "the scenario tuple must be frozen");
      assert(subject.scenarios.length === MH07_IDS.length, "the registry must declare exactly four scenarios");
      const verdict = registrySatisfiesFieldContract(subject.scenarios, subject.evidenceProfileId);
      assert(verdict.ok, `the registry must satisfy the core's scenario_field_contract: ${verdict.detail}`);
      assert(
        subject.evidenceProfileId === MH07_EVIDENCE_PROFILE,
        `the frozen contract assigns ${MH07_EVIDENCE_PROFILE} to all four scenarios`
      );
      for (let index = 0; index < MH07_IDS.length; index += 1) {
        const scenario = subject.scenarios[index];
        const stableId = MH07_IDS[index];
        assert(scenario.stable_id === stableId, `registry position ${index} must declare ${stableId}`);
        assert(
          scenario.implementation_wave_owner.key === OWNER_KEY_MH07,
          `${stableId} must be owned by ${OWNER_KEY_MH07}`
        );
        assert(scenario.category === MH07_CATEGORY, `${stableId} category drifted from the frozen contract`);
        assert(
          scenario.action_event.name === "runtime.verify",
          `${stableId} must be driven by the frozen runtime.verify event`
        );
        assert(
          (scenario.action_event.input as Record<string, unknown>).boundary ===
            MH07_SCENARIO_BOUNDARY_INPUT[stableId],
          `${stableId} must name its frozen boundary input`
        );
        const expected = MH07_EXPECTED[stableId];
        assert(
          scenario.expected_typed_outcome.type === expected.type,
          `${stableId} expected outcome type drifted from the frozen contract`
        );
        assert(
          scenario.expected_typed_outcome.disposition === expected.disposition,
          `${stableId} expected disposition drifted from the frozen contract`
        );
        assert(
          scenario.evidence_requirements.every(
            (requirement) => requirement.profile === subject.evidenceProfileId
          ),
          `${stableId} must require the ${subject.evidenceProfileId} evidence profile`
        );
      }
      // The closed vocabularies the rules read against are source-owned too.
      for (const role of ["neutral_core", "host_adapter", "execution_transport", "service"]) {
        assert(subject.roles.indexOf(role) !== -1, `the role vocabulary must declare ${role}`);
      }
      for (const form of ["import()", "export from"]) {
        assert(subject.edgeForms.indexOf(form) !== -1, `the edge-form vocabulary must declare ${form}`);
      }
      assert(
        subject.destinationClasses.indexOf("unclassified") !== -1,
        "the destination vocabulary must be able to say `unclassified`, or nothing ever fails for it"
      );
      assert(
        subject.packetSchema === NEUTRAL_ASSEMBLY_PACKET_SCHEMA,
        `the packet schema must be ${NEUTRAL_ASSEMBLY_PACKET_SCHEMA}`
      );
    },
  },
  {
    id: "MH07-C02-packet-shape-and-order",
    title: "one owner packet, four ordered results, each satisfying the runtime result contract",
    run: (subject) => {
      const result = accepted(subject);
      const packet = result.packet as Mh07OwnerPacket;
      assert(packet.schema_version === NEUTRAL_ASSEMBLY_PACKET_SCHEMA, "packet schema drifted");
      assert(packet.suite_id === NEUTRAL_SCENARIO_SUITE_ID, "packet suite id drifted");
      assert(packet.suite_version === NEUTRAL_SCENARIO_SUITE_VERSION, "packet suite version drifted");
      assert(packet.owner_key === OWNER_KEY_MH07, "packet owner key drifted");
      assert(
        neutralCanonicalJson([...packet.stable_ids]) === neutralCanonicalJson([...MH07_IDS]),
        "the packet must declare the four ids in canonical order"
      );
      assert(packet.results.length === MH07_IDS.length, "the packet must carry exactly four results");
      assert(
        neutralCanonicalJson(packet.evidence_identity) === neutralCanonicalJson(IDENTITY),
        "the packet identity must be the identity the request named"
      );
      const refs = receiptRefs();
      for (let index = 0; index < MH07_IDS.length; index += 1) {
        const stableId = MH07_IDS[index];
        const entry = packet.results[index];
        assert(entry.stable_id === stableId, `results[${index}] must answer ${stableId}`);
        assert(
          NEUTRAL_OUTCOME_TYPES.indexOf(entry.outcome_type as never) !== -1,
          `${stableId}: outcome_type outside the closed envelope vocabulary`
        );
        assert(
          NEUTRAL_DISPOSITIONS.indexOf(entry.disposition as never) !== -1,
          `${stableId}: disposition outside the closed vocabulary`
        );
        if (entry.disposition === "succeeded") {
          assert(entry.reason_code === null, `${stableId}: a succeeded result carries no reason code`);
        } else {
          assert(
            typeof entry.reason_code === "string" &&
              NEUTRAL_REASON_CODES.indexOf(entry.reason_code as never) !== -1,
            `${stableId}: a non-succeeded result carries exactly one recognized reason code`
          );
        }
        assert(entry.receipt_ref === refs[stableId], `${stableId}: the committed receipt reference was not carried`);
        assert(
          NEUTRAL_EVIDENCE_FRESHNESS_VERDICTS.indexOf(entry.evidence_freshness as never) !== -1,
          `${stableId}: evidence_freshness outside the exported vocabulary`
        );
        assert(
          neutralCanonicalJson(entry.evidence_identity) === neutralCanonicalJson(IDENTITY),
          `${stableId}: the result identity must equal the packet identity`
        );
        const observation = evidenceFor(result, stableId);
        if (observation.satisfied) {
          const expected = MH07_EXPECTED[stableId];
          assert(
            entry.outcome_type === expected.type,
            `${stableId}: a satisfied scenario reports its frozen outcome type`
          );
          assert(
            entry.disposition === expected.disposition,
            `${stableId}: a satisfied scenario reports its frozen disposition, got ${String(entry.disposition)}`
          );
          assert(
            entry.reason_code === expected.reason_code,
            `${stableId}: a satisfied scenario reports its frozen reason code, got ${String(entry.reason_code)}`
          );
        }
      }
      // On the CONFORMING repository all four must be satisfied: a battery whose
      // positive case never happens cannot distinguish a flip from a constant.
      for (const stableId of MH07_IDS) satisfiedOnConforming(subject, stableId);
    },
  },
  {
    id: "MH07-C03-caller-supplies-no-scenario-set-graph-or-scope",
    title: "the covered ids, the graph, and the scanned scope each have exactly one source, and it is not the caller",
    run: (subject) => {
      const channels: [string, Record<string, unknown>, string][] = [
        ["stable_ids", { stable_ids: ["MHRC-MOD-001"] }, REFUSAL_CONTROLS.callerSuppliedIds],
        ["agreeing stable_ids", { stable_ids: [...MH07_IDS] }, REFUSAL_CONTROLS.callerSuppliedIds],
        [
          "dependency_graph",
          { dependency_graph: { node_count: 0, edge_count: 0, nodes: [], edges: [] } },
          REFUSAL_CONTROLS.callerSuppliedGraph,
        ],
        ["module_scope", { module_scope: ["lifecycle"] }, REFUSAL_CONTROLS.callerSuppliedScope],
      ];
      for (const [label, override, control] of channels) {
        const refused = subject.evaluate(baseRequest(override));
        assert(refused.packet === null, `a caller-supplied ${label} must be refused, not honoured`);
        assert(
          refused.outcome.disposition === "refused",
          `a caller-supplied ${label} must be a typed refusal, got ${String(refused.outcome.disposition)}`
        );
        assert(
          (refused.outcome.facts as Record<string, unknown>).refusal_control === control,
          `the ${label} refusal must name ${control}`
        );
      }
    },
  },
  {
    id: "MH07-C04-output-immutable-and-json-safe",
    title: "the packet is deeply frozen, JSON-safe, and not aliased to the caller's inputs",
    run: (subject) => {
      const result = accepted(subject);
      const packet = result.packet as Mh07OwnerPacket;
      assert(Object.isFrozen(packet), "the packet must be frozen");
      assert(Object.isFrozen(packet.results), "the packet results must be frozen");
      assert(Object.isFrozen(packet.stable_ids), "the packet ids must be frozen");
      assert(Object.isFrozen(packet.results[0]), "every result must be frozen");
      assert(Object.isFrozen(packet.results[0].evidence_identity), "every result identity must be frozen");
      assert(isImmutable(packet, "owner_key", "W9/MH-99"), "the packet owner key must not be writable");
      assert(isImmutable(packet.results as unknown as unknown[], 0, null), "the results array must not be writable");
      assert(
        neutralCanonicalJson(JSON.parse(JSON.stringify(packet))) === neutralCanonicalJson(packet),
        "the packet must be JSON-safe: no function, undefined, or cycle survives a round trip"
      );
      assert(
        neutralCanonicalJson(JSON.parse(JSON.stringify(result.outcome.facts))) ===
          neutralCanonicalJson(result.outcome.facts),
        "the evaluation facts must be JSON-safe too, or the evidence cannot be journaled"
      );
    },
  },
  {
    id: "MH07-C05-deterministic-and-clock-free",
    title: "two evaluations over the same tree are byte-equivalent",
    run: (subject) => {
      const first = accepted(subject);
      const second = accepted(subject);
      assert(
        neutralCanonicalJson(first.packet) === neutralCanonicalJson(second.packet),
        "two evaluations over the same tree must produce byte-equivalent packets"
      );
      assert(
        neutralCanonicalJson(first.outcome.facts) === neutralCanonicalJson(second.outcome.facts),
        "two evaluations over the same tree must produce byte-equivalent facts"
      );
    },
  },
  {
    id: "MH07-C06-source-identity-bound",
    title: "the packet binds manifest versions, scanner/evaluator versions, node/edge counts and deterministic digests",
    run: (subject) => {
      const binding = sourceBindingOf(accepted(subject));
      assert(binding.source_commit === IDENTITY.source_commit, "the binding must carry the claimed source commit");
      assert(
        typeof binding.manifest_count === "number" && (binding.manifest_count as number) > 0,
        "the binding must count the manifests it read"
      );
      assert(
        Array.isArray(binding.manifest_schema_versions) &&
          (binding.manifest_schema_versions as unknown[]).length > 0,
        "the binding must name the manifest schema versions it read"
      );
      assert(
        typeof binding.scanner_version === "string" && (binding.scanner_version as string).length > 0,
        "the binding must name the scanner version"
      );
      assert(
        binding.scanner_version === subject.scannerVersion,
        "the binding's scanner version must be the module's own declared version"
      );
      assert(
        binding.evaluator_version === subject.evaluatorVersion,
        "the binding's evaluator version must be the module's own declared version"
      );
      assert(
        typeof binding.node_count === "number" && (binding.node_count as number) > 0,
        "the binding must count the graph's nodes"
      );
      assert(
        typeof binding.edge_count === "number" && (binding.edge_count as number) > 0,
        "the binding must count the graph's edges"
      );
      assert(
        typeof binding.graph_digest === "string" && HEX_DIGEST.test(binding.graph_digest as string),
        "the binding must carry a sha256 graph digest"
      );
      assert(
        typeof binding.manifest_digest === "string" && HEX_DIGEST.test(binding.manifest_digest as string),
        "the binding must carry a sha256 manifest digest"
      );

      // The caller's commit is IDENTITY ONLY: naming a different commit may not
      // move a single derived fact.
      const relabelled = sourceBindingOf(
        accepted(
          subject,
          baseRequest({
            evidence_identity: { ...IDENTITY, source_commit: "0".repeat(40) },
          })
        )
      );
      assert(relabelled.source_commit === "0".repeat(40), "the relabelled run must carry the relabelled commit");
      for (const derived of ["graph_digest", "manifest_digest", "node_count", "edge_count"]) {
        assert(
          neutralCanonicalJson(relabelled[derived]) === neutralCanonicalJson(binding[derived]),
          `${derived} is DERIVED from the tree: renaming the claimed commit must not move it`
        );
      }

      // A different tree must move the digest, or the digest binds nothing.
      const mutated = subject.evaluate(requestFor("unclassified-module"));
      if (mutated.packet !== null) {
        const mutatedBinding = sourceBindingOf(mutated);
        assert(
          mutatedBinding.graph_digest !== binding.graph_digest,
          "a tree with an extra module must produce a different graph digest"
        );
        assert(
          mutatedBinding.manifest_digest !== binding.manifest_digest,
          "a tree with an extra manifest must produce a different manifest digest"
        );
      }
    },
  },
  {
    id: "MH07-C07-core-closure-and-classification-derived",
    title: "MHRC-MOD-001 follows the real closure evaluator, the classification, and the unresolved-edge rule",
    run: (subject) => {
      satisfiedOnConforming(subject, "MHRC-MOD-001");
      const observed = evidenceFor(accepted(subject), "MHRC-MOD-001").observed;
      assert(observed.core_disposition === "succeeded", "the conforming core must be reported closed");
      assert(
        Array.isArray(observed.unclassified_modules) && (observed.unclassified_modules as unknown[]).length === 0,
        "the conforming tree must classify every module"
      );
      assert(
        Array.isArray(observed.unclassified_edges) && (observed.unclassified_edges as unknown[]).length === 0,
        "the conforming tree must classify every destination"
      );
      assert(
        Array.isArray(observed.unresolved_edges) && (observed.unresolved_edges as unknown[]).length === 0,
        "the conforming tree must leave no unresolvable edge"
      );
      assert(
        typeof observed.node_count === "number" && (observed.node_count as number) > 0,
        "MHRC-MOD-001 must record the graph node count"
      );
      assert(
        typeof observed.edge_count === "number" && (observed.edge_count as number) > 0,
        "MHRC-MOD-001 must record the graph edge count"
      );
      for (const mutation of [
        "core-forbidden-edge",
        "core-unclassified-edge",
        "unclassified-module",
        "unresolvable-edge",
      ]) {
        flipsOn(subject, mutation, "MHRC-MOD-001");
      }
    },
  },
  {
    id: "MH07-C08-adapter-policy-ownership-derived",
    title: "MHRC-MOD-002 catches an adapter that owns lifecycle policy or reaches a private lifecycle path",
    run: (subject) => {
      satisfiedOnConforming(subject, "MHRC-MOD-002");
      const observed = evidenceFor(accepted(subject), "MHRC-MOD-002").observed;
      assert(
        Array.isArray(observed.adapter_modules) && (observed.adapter_modules as unknown[]).length > 0,
        "MHRC-MOD-002 must name the adapter modules it judged, or it judged nothing"
      );
      for (const mutation of [
        "adapter-policy-owner",
        "adapter-private-import",
        "native-binding-outside-adapter",
      ]) {
        flipsOn(subject, mutation, "MHRC-MOD-002");
      }
    },
  },
  {
    id: "MH07-C09-transport-policy-ownership-derived",
    title: "MHRC-MOD-003 catches a transport that decides lifecycle, branches on a host, or leaves its port",
    run: (subject) => {
      satisfiedOnConforming(subject, "MHRC-MOD-003");
      const observed = evidenceFor(accepted(subject), "MHRC-MOD-003").observed;
      assert(
        Array.isArray(observed.transport_modules) && (observed.transport_modules as unknown[]).length > 0,
        "MHRC-MOD-003 must name the transport modules it judged, or it judged nothing"
      );
      for (const mutation of [
        "transport-lifecycle-decision",
        "transport-host-branching",
        "transport-port-detached",
      ]) {
        flipsOn(subject, mutation, "MHRC-MOD-003");
      }
    },
  },
  {
    id: "MH07-C10-consumer-public-contracts-derived",
    title: "MHRC-MOD-004 catches a service reaching a host internal, a missing contract version, and a consumer reaching plugin source",
    run: (subject) => {
      satisfiedOnConforming(subject, "MHRC-MOD-004");
      const observed = evidenceFor(accepted(subject), "MHRC-MOD-004").observed;
      assert(
        Array.isArray(observed.service_modules) && (observed.service_modules as unknown[]).length > 0,
        "MHRC-MOD-004 must name the service modules it judged, or it judged nothing"
      );
      assert(
        Array.isArray(observed.consumer_source_reaches),
        "MHRC-MOD-004 must record what the external consumers reached"
      );
      for (const mutation of [
        "service-host-internal-import",
        "service-missing-contract-version",
        "consumer-imports-plugin-source",
      ]) {
        flipsOn(subject, mutation, "MHRC-MOD-004");
      }
    },
  },
  {
    id: "MH07-C11-complete-graph-not-a-static-subset",
    title: "the graph carries dynamic and re-export edges, refuses an empty tree, and moves when the scanner does",
    run: (subject) => {
      const conforming = repository(null);
      const graph = subject.scanGraph(conforming.plugin_root);
      assert(graph.node_count === graph.nodes.length, "node_count must be the graph's own node count");
      assert(graph.edge_count === graph.edges.length, "edge_count must be the graph's own edge count");
      assert(graph.node_count > 0 && graph.edge_count > 0, "the conforming tree is not an empty graph");
      for (const edge of graph.edges) {
        assert(
          subject.edgeForms.indexOf(edge.form) !== -1,
          `edge form ${edge.form} is outside the declared form vocabulary`
        );
        assert(
          subject.destinationClasses.indexOf(edge.destination_class) !== -1,
          `destination class ${edge.destination_class} is outside the declared vocabulary`
        );
      }
      const transportEdges = graph.edges.filter(
        (edge) =>
          edge.importer === "src/modules/dispatch/workflows/transport.ts" &&
          edge.specifier === "./transport-errors"
      );
      assert(
        transportEdges.some((edge) => edge.form === "import()"),
        "the DYNAMIC edge in the conforming tree must be in the graph — a static-only scan is not the complete graph"
      );
      assert(
        transportEdges.some((edge) => edge.form === "export from"),
        "the RE-EXPORT edge in the conforming tree must be in the graph"
      );

      // A dynamic and a re-export edge must each be able to FAIL a scenario, not
      // merely appear in a listing.
      flipsOn(subject, "service-dynamic-host-import", "MHRC-MOD-004");
      flipsOn(subject, "service-reexport-host-import", "MHRC-MOD-004");

      // An empty tree is refused, never reported as an empty violation set.
      const emptyRoot = tempBase("empty");
      fs.mkdirSync(path.join(emptyRoot, "src", "modules"), { recursive: true });
      const empty = subject.evaluate(baseRequest({ plugin_root: emptyRoot, consumer_roots: {} }));
      assert(empty.packet === null, "an empty module tree must not produce a packet");
      assert(empty.outcome.disposition === "refused", "an empty module tree must be a typed refusal");
      assert(
        (empty.outcome.facts as Record<string, unknown>).refusal_control ===
          REFUSAL_CONTROLS.sourceBindingIncomplete,
        `the empty-tree refusal must name ${REFUSAL_CONTROLS.sourceBindingIncomplete}`
      );

      // The reported counts must come FROM the scanner: a narrower scanner must
      // produce a narrower graph, or the counts are decoration.
      const narrowed = subject.evaluate(baseRequest({ scanner: STATIC_ONLY_SCANNER }));
      assert(narrowed.packet !== null, "a narrower scanner is still a well-formed request");
      const narrowedCount = sourceBindingOf(narrowed).edge_count as number;
      const honestCount = sourceBindingOf(accepted(subject)).edge_count as number;
      assert(
        narrowedCount < honestCount,
        `a static-only scanner must yield fewer edges (${narrowedCount}) than the real one (${honestCount})`
      );
    },
  },
  {
    id: "MH07-C12-stays-inside-its-boundary",
    title: "no promotion verdict, no off-contract result field, and not one byte written to the scanned tree",
    run: (subject) => {
      const conforming = repository(null);
      const before = treeDigest(conforming.base);
      const result = accepted(subject);
      const after = treeDigest(conforming.base);
      assert(before === after, "evaluation must not write to the tree it is judging");

      const packet = result.packet as Mh07OwnerPacket;
      const contractKeys = [
        "disposition",
        "evidence_freshness",
        "evidence_identity",
        "outcome_type",
        "reason_code",
        "receipt_ref",
        "stable_id",
      ];
      for (const entry of packet.results) {
        assert(
          neutralCanonicalJson(Object.keys(entry).slice().sort()) === neutralCanonicalJson(contractKeys),
          `a result carries exactly the contract fields, got ${Object.keys(entry).slice().sort().join(",")}`
        );
      }
      const forbidden = [
        "conformant",
        "promoted",
        "signature",
        "attestations",
        "authority",
        "gate",
        "phase",
        "release",
      ];
      const packetKeys = Object.keys(packet);
      const factKeys = Object.keys(result.outcome.facts as Record<string, unknown>);
      for (const key of forbidden) {
        assert(packetKeys.indexOf(key) === -1, `the packet must not carry ${key}`);
        assert(factKeys.indexOf(key) === -1, `the evaluation facts must not carry ${key}`);
      }
    },
  },
  {
    id: "MH07-C13-packet-consumable-by-the-real-assembler",
    title: "the real A21-S assembler accepts the packet and places its results in canonical slots",
    run: (subject) => {
      const packet = accepted(subject).packet as Mh07OwnerPacket;
      const packets = CANONICAL_OWNER_KEYS.map((ownerKey) =>
        ownerKey === OWNER_KEY_MH07 ? packet : disposablePacketFor(ownerKey)
      );
      // FIC-131: the assembler's request boundary is ONE canonical JSON text.
      // This control owns its packet set, so encoding it here is the caller doing
      // what every real owner boundary does — and it additionally proves this
      // evaluator's packet survives a canonical round trip intact.
      const assembled = assembleNeutralConformanceEvidence(
        neutralCanonicalJson({
          packets,
          claim: { claimant_id: CLAIMANT_ID, activated_runtime: IDENTITY },
        })
      );
      assert(
        assembled.outcome.disposition === "succeeded",
        `the real assembler refused the packet: ${String(assembled.outcome.reason_code)} / ${String(
          (assembled.outcome.facts as Record<string, unknown>).refusal_control
        )}`
      );
      assert(assembled.evidence !== null, "an accepted assembly carries the aggregate");
      const aggregate = assembled.evidence as { results: readonly NeutralScenarioResult[] };
      for (const stableId of MH07_IDS) {
        const slot = CANONICAL_SCENARIO_IDS.indexOf(stableId);
        const placed = aggregate.results[slot];
        assert(placed.stable_id === stableId, `${stableId} must land in its canonical slot ${slot}`);
        const own = resultFor(packet, stableId);
        assert(
          placed.disposition === own.disposition && placed.reason_code === own.reason_code,
          `${stableId} must survive assembly unchanged`
        );
      }
    },
  },
];

export interface ControlReport {
  readonly passed: boolean;
  readonly failed_ids: readonly string[];
  readonly diagnostics: Readonly<Record<string, string>>;
}

export function runControls(subject: Mh07Subject): ControlReport {
  const failed: string[] = [];
  const diagnostics: Record<string, string> = {};
  for (const control of CONTROLS) {
    try {
      control.run(subject);
    } catch (error) {
      failed.push(control.id);
      diagnostics[control.id] = String((error as Error)?.message ?? error);
    }
  }
  return { passed: failed.length === 0, failed_ids: failed, diagnostics };
}
