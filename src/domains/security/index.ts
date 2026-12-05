/**
 * security — the public domain surface (KTD1/KTD27). This index is the ONLY
 * import surface: no file outside src/domains/security/ may reach a sibling module directly.
 *
 * Folded here (KTD36): security.
 */


// ── from src/modules/security ──────────────────────────────────────────
export const MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1" as const;

export * from "./safe-object";
export { classifyEnvelope, sanitizeForInjection, type InjectionClean, type SanitizeResult } from "./injection-guard";
// The authorization table: actor x resource class x operation, one evaluator.
export { authorize, resolveActor } from "./authorization";
export * from "./scrubbed-write";
// #108 / D2: prose surfaces refuse credential spans instead of rewriting in place.
export * from "./prose-scrub";
export * from "./redact-log";
export * from "./share-set";
// T6b: the canonical redaction applier + its pattern SoT are published so
// consuming modules (e.g. capability's `guild models inspect` emit path) scrub
// through the SAME code as the share scrubber and the package leak audit,
// instead of re-spelling patterns or wiring a private import.
export * from "./scrub-redact";
export * from "./secret-patterns";
// T09 (R53): the D-AUDIT security-event record + writer. Harvest is the one
// UNATTENDED durable-write path in Guild, so the knowledge domain must be able to
// emit its audit twin through this module's public entrypoint rather than
// reaching into `workflows/`.
export * from "./events";
// T15 (D5): the permission-content classifier. Every automatic writer of a
// prompt-loaded file screens through this one copy — evolve, its rollback, and
// the harvest playbook span-replace.
export * from "./d5-permission-content";
// T15 rework: the wiki-ingest pause marker the PreToolUse hook enforces.
export * from "./ingest-pause";
// W02: the one privileged-action classifier the lifecycle protected-path verifier consumes.
export { classifyActionTokens } from "./privileged-actions";

// ── consumed outside the domain (T16: every importer goes through this index) ──
export {
  type AutonomyMode,
  type BypassPolicy,
  type FailModeDurable,
  type FailModeTelemetry,
  type McpAvailability,
  parseAutonomyMode,
  parseSecurityConfig,
  readSecurityConfig,
  readSettingsAutoApprove,
  readTaskRunAutonomyPolicy,
  type ResolveAutonomyModeOpts,
  resolveRunAutonomyMode,
  type SecretsPolicy,
  type SecurityConfig,
  securityDefaults,
} from "./config";
export {
  applySecretsPolicy,
  resolveTelemetryField,
  type ScrubResult,
} from "./secrets";

// ── 3.4.0 Capabilities: project tool manifest, approval pin, sandbox, guard ──
export {
  PROPOSED_TOOL_PREFIX,
  readToolManifest,
  TOOL_MANIFEST_FILE,
  TOOL_NAME_RE,
  validateToolArgs,
  type ToolArgsSchema,
  type ToolManifest,
} from "./tool-manifest";
export {
  approvalDigest,
  approvalSummary,
  buildExecutionManifest,
  readToolApproval,
  UNCONFINED_LINE,
  verifyToolApproval,
  writeToolApproval,
  type ToolApproval,
  type ToolExecutionManifest,
} from "./tool-approval";
export {
  HOST_SANDBOX_LAUNCHERS,
  planConfinement,
  SANDBOX_PROVIDERS,
  selectSandboxProvider,
  type ConfinementSpec,
  type HostSandboxLauncher,
  type SandboxProvider,
} from "./tool-sandbox";
export { toolApprovalWriteDenial } from "./tool-guard";
// 3.4.0 Local vectors: the destination-bound knowledge egress gate.
export {
  canonicalDestination,
  createKnowledgeEgressGate,
  EgressConsentError,
  sensitivityRank,
  type EgressFetch,
  type EgressHttpResponse,
  type EgressPurpose,
  type EgressText,
  type KnowledgeEgressGate,
} from "./knowledge-egress";
