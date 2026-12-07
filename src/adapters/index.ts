/**
 * adapters — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/adapters/ may reach a sibling module directly.
 *
 * Folded here (KTD36): host-runtime.
 */


// ── from src/modules/host-runtime ──────────────────────────────────────────
// Host identity (registry, id namespace, detection, session context, the
// host-adapter and model-discovery contracts) is truth and lives in
// src/domains/config (KTD27). This tree keeps the per-host runtime that
// implements those contracts, and it reaches config only through its index.
export {
  adapterForTarget,
  CLAUDE_API_ADAPTER_ID,
  CLAUDE_API_ADAPTER_VERSION,
  CLAUDE_API_MODELS_URL,
  CLAUDE_EFFORT_LEVELS,
  claudeApiAdapter,
  claudeAppAdapter,
  claudeCliSubscriptionAdapter,
  claudeGatewayBedrockAdapter,
  claudeGatewayFoundryAdapter,
  claudeGatewayVertexAdapter,
  claudeWebAdapter,
  CODEX_APP_SERVER_ADAPTER_ID,
  CODEX_APP_SERVER_ADAPTER_VERSION,
  CODEX_APP_SERVER_TOOL_VERSIONS,
  CODEX_DEBUG_MODELS_ADAPTER_ID,
  CODEX_DEBUG_MODELS_ADAPTER_VERSION,
  CODEX_DEBUG_MODELS_TOOL_VERSIONS,
  CODEX_SEAM_PREFERENCE,
  codexAppServerAdapter,
  codexCliApiKeyAdapter,
  codexDebugModelsAdapter,
  type CodexDiscoveryOutcome,
  type CodexSeam,
  discoverCodexModels,
  DISCOVERY_ADAPTER_REGISTRY,
  effortsFromCapabilities,
  HONEST_UNKNOWN_ADAPTER_VERSION,
  makeHonestUnknownAdapter,
  normalizeAppServerModels,
  normalizeClaudeApiModels,
  normalizeDebugModels,
  normalizeOpenAiModels,
  OPENAI_API_ADAPTER_ID,
  OPENAI_API_ADAPTER_VERSION,
  OPENAI_API_MODELS_URL,
  openAiApiAdapter,
  openAiFamilyFor,
  parseClaudeModelsPage,
  parseDebugModelsOutput,
  parseModelListResult,
  parseOpenAiModelsResponse,
  type StaticHint,
  staticHintEntries,
} from "./model-discovery/index";

// ---------------------------------------------------------------------------
// MH-03 host-adapter boundary (`guild.host_adapter_boundary.v1`)
//
// Exported here because this index is the module's stable public entrypoint and
// the module-boundary checker requires cross-module consumers to import through
// it. The adapter INTERFACES are public so a consumer can supply or implement a
// provider without reaching into `workflows/`; the concrete per-host adapters
// stay behind the provider, which is what keeps pane, memory, and review
// surfaces out of every registry consumer's require graph.
// ---------------------------------------------------------------------------

export {
  HOST_ADAPTER_BOUNDARY_MAJOR,
  HOST_ADAPTER_BOUNDARY_SCHEMA,
  HOST_ADAPTER_NOT_OWNED_CONCERNS,
  HOST_ADAPTER_OWNED_CONCERNS,
  HOST_ADAPTER_OWNERSHIP_SCHEMA,
  HOST_ADAPTER_REASON_CODES,
  HOST_CLAIM_RECONCILIATION_SCHEMA,
  HOST_ENTRY_POINTS,
  HOST_ENTRY_POINT_SCHEMA,
  HOST_RUNTIME_BINDING_RESULT_SCHEMA,
  HOST_RUNTIME_BINDING_SCHEMA,
  bindHostRuntimeAdapter,
  hostRuntimeBoundaryOwnership,
  reconcileHostRegistryWithCoreClaimVocabulary,
  resolveHostEntryPoint,
  type HostAdapterProvider,
  type HostClaimReconciliation,
  type HostEntryPoint,
  type HostEntryPointKind,
  type HostRuntimeBinding,
  type HostRuntimeBindingDisposition,
  type HostRuntimeBindingRequest,
  type HostRuntimeBindingResult,
  type HostRuntimeBoundaryOwnership,
} from "./core/host-adapter-boundary";

export {
  HOST_CAPABILITY_IDS,
  HOST_CAPABILITY_SNAPSHOT_RESULT_SCHEMA,
  HOST_CAPABILITY_SNAPSHOT_SCHEMA,
  captureHostCapabilitySnapshot,
  createHostCapabilitySnapshotStore,
  releaseHostCapabilitySnapshots,
  type HostAuthenticationObservation,
  type HostCapabilityFact,
  type HostCapabilityId,
  type HostCapabilitySnapshot,
  type HostCapabilitySnapshotDisposition,
  type HostCapabilitySnapshotRequest,
  type HostCapabilitySnapshotResult,
  type HostCapabilitySnapshotStore,
} from "./core/host-capability-snapshot";

export {
  CLAUDE_NATIVE_EVENT_BINDINGS,
  CLAUDE_DOCUMENTED_EVENT_BINDINGS,
  expandToolBatch,
  type BatchedToolCall,
  HOST_EVENT_NORMALIZATION_RESULT_SCHEMA,
  HOST_EVENT_NORMALIZATION_SCHEMA,
  NORMALIZED_EVENT_VOCABULARY_VERSION,
  NORMALIZED_HOST_EVENT_SCHEMA,
  WRAPPER_NATIVE_EVENT_BINDINGS,
  hostEventSource,
  normalizeHostEvent,
  type HostEventNormalizationDisposition,
  type HostEventNormalizationResult,
  type HostEventSource,
  type HostEventSourceKind,
  type HostNativeEventBinding,
  type NormalizedHostEvent,
} from "./core/host-event-normalizer";

// A21-3 — the MH-03 owner evaluator. Exported here for the same reason as the
// boundary above: the conformance assembler is a cross-module consumer and the
// module-boundary checker requires it to reach this owner through the module's
// public entrypoint rather than into `workflows/`. The evaluator adds no new
// module dependency — it consumes the MH-03 boundary files beside it plus the
// already-declared `lifecycle` public contract.
export {
  evaluateMh03HostAdapterConformance,
  MH03_AUTHENTICATION_FAILURE_REASON_CODE,
  MH03_CONFORMANCE_OWNER_KEY,
  MH03_CONFORMANCE_PACKET_SCHEMA,
  MH03_CONFORMANCE_SCENARIO_IDS,
  MH03_CONFORMANCE_SCENARIOS,
  MH03_PRODUCTION_BOUNDARY,
  MH03_REFUSAL_CONTROL_CALLER_SUPPLIED_IDS,
  MH03_REFUSAL_CONTROL_EVIDENCE_BINDING_MISSING,
  MH03_REFUSAL_CONTROL_IDENTITY_INCOMPLETE,
  type Mh03AdapterProvider,
  type Mh03BoundaryPort,
  type Mh03ConformanceRequest,
  type Mh03ConformanceResult,
  type Mh03OwnerPacket,
  type Mh03ScenarioEvidence,
} from "./core/host-adapter-conformance-evaluator";

// Composition-root binding of the domain ports this tree implements (KTD4).
export { bindHostRuntimePorts } from "./core/composition";

// The closed rung matrix + per-family adapter maps (KTD4, KTD28).
export {
  ADAPTER_LOCK_SCHEMA,
  ADAPTER_MAP_SCHEMA,
  adapterLockFamilies,
  adapterLockProblems,
  adapterMapForFamily,
  checkPackageAgainstMap,
  familyForHostId,
  rungPlanForFamily,
  rungRowForFamily,
  rungKeyForSession,
  type AdapterMap,
} from "./core/rung-matrix";

// Observe mode: whether an answer's event-and-decision pairs are verified on the host (3.4.0).
export { deliveryVerdict } from "./core/host-evidence";
export type { PairLevel } from "./core/maps";

// Session-start surface projection (KTD31).
export { projectSurfaces, type SurfaceProjection } from "./core/projection";

export { ManagedNodeProcessPort, ManagedLocalControlPort, requestManagedControl, launchManagedWorker, inspectManagedWorker } from "./core/managed-node-process";

export { buildManagedClaudeLaunch, createManagedClaudeParser, MANAGED_CLAUDE_PROFILE, createManagedClaudeRuntime, loadManagedClaudeRuntime } from "./core/managed-claude";
