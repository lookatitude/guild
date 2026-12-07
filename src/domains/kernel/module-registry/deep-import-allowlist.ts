/**
 * src/domains/kernel/module-registry/deep-import-allowlist.ts
 *
 * The one list of imports allowed past a domain's index.ts. The layout lint
 * (index-only-domain-imports) and the MH-07 boundary scanner both read it.
 */
import { frozenList, sealMap } from "../collections/sealed-collections";

/**
 * KTD29 outranks KTD27 for these imports only. T16 (lead decision D1 after the
 * R43 cycle cut): through the domain index, guild-root pulls upgrade steps and
 * js-yaml into the SessionStart bundle. K01: learn scripts import the source
 * basis directly, because the knowledge index would pull recall/harvest into the
 * learn runtime bundles. Key: importer -> ["<domain>/<file>"].
 */
const LEARN_SOURCE_BASIS = ["knowledge/publish/source-basis"] as const;
export const KTD29_DEEP_IMPORTS: ReadonlyMap<string, readonly string[]> = sealMap<string, readonly string[]>(
  ([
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
  ["src/domains/lifecycle/runs/controller/trace-capture.test.ts", ["telemetry/capture/trace-capture-v3"]],
  ] as Array<[string, readonly string[]]>).map(([k, v]) => [k, frozenList(v)] as const),
  "KTD29_DEEP_IMPORTS",
);
