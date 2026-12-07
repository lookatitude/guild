/**
 * scripts/config-cmd-keys.ts — the closed key schema behind `config set`: the
 * dotted-path validator, value validation and coercion, and the deep set the
 * write applies. scripts/config-cmd.ts is the CLI that calls them.
 */


// Canonical single-source prototype-pollution guard (re-arch WAVE 1).
import { PROTO_POISON_KEYS } from "../src/domains/security";
// The config CLI validators (the ones read-guild-config applies), not config-validation.
// These are purely additive exports — the resolve path is unchanged.
import { validateRoles, validateHostProfiles } from "../src/domains/config/index";
// S5: the capability vocabularies + budget bounds, from the canonical shared
// entrypoint (R-DIST canonicality). Reused verbatim by VALID_VALUES / NUMERIC_RANGE
// below so the write path and the schema can never carry two different vocabularies.
import {
  CAPABILITY_AUTO_CREATE_POLICIES,
  CAPABILITY_RESOLVER_MODES,
  CAPABILITY_SUGGESTION_BUDGET_MAX,
  CAPABILITY_SUGGESTION_BUDGET_MIN,
} from "../src/domains/config/index";
// Closed registry host-id set (single SoT — host-registry-schema.ts HOST_IDS) for
// validating roles.* / host_profiles.* values written via `config set`.
import { HOST_IDS } from "../src/domains/config/index";
import { normalizeHostId } from "../src/domains/config/index";

// ---------------------------------------------------------------------------
// Prototype-pollution guard — PROTO_POISON_KEYS is the canonical single-source
// set (re-arch WAVE 1), imported from src/domains/security above.
// ---------------------------------------------------------------------------
// Scalar TIER1 keys — cannot have sub-paths
// ---------------------------------------------------------------------------

/**
 * TIER1 keys that are pure scalars (no sub-object children).
 * Any path like "rigor.foo" must be rejected.
 */
export const SCALAR_TIER1_KEYS = new Set([
  "rigor",
  "auto_approve",
  "review",
  "host",
  "host_mode", // rf-wi-01 (G1): nullable P1-L10 host-autonomy override
  "initiative_default",
  "index",
  "record_status_runs",
  "codex_skip_enforcement",
  "agent_mode",
  "statusline",                  // R-009: bool — status-line pane enable
  "adversarial_review_provider", // R-008: open string — any provider-id
  "loops",
  "loop_cap",
  "codex_cap",
]);

/**
 * All writable top-level keys (scalar + object).
 */
export const TIER1_KEYS = new Set([
  ...SCALAR_TIER1_KEYS,
  "workspace",
  "models",
  "security",
  "secrets_policy",
  "mcp",
  "defaults",
  // T5 dynamic-host-model-routing: guild.model_policy.v2 (object; null = unset)
  "model_policy",
  // LW1-6 schema extension (SC-W1-7/W1-8): the per-run role pins + per-host render
  // overrides. They live in DEFAULTS, are written by `config role` AND materialized by
  // `reconcile sync`/`config init`, and resolved by the resolver — so the closed key-set
  // (config set + validate --effective top-level sweep) MUST accept them, else
  // `validate --effective` would reject the very keys `config role`/`config init` write
  // (Codex G-lane MUST-FIX). Their CONTENT is validated by validateRoles/validateHostProfiles.
  "roles",
  "host_profiles",
  // S5 (cap-loc-D04): the capability-localization policy block. Same reasoning as
  // roles/host_profiles above — it lives in DEFAULTS and is materialized by
  // `reconcile sync`/`config init`, so the closed key set MUST accept it or
  // `validate --effective` would reject keys config init itself writes. CONTENT is
  // validated by validateCapability (config-cli.ts).
  "capability",
  // Run and memory lifetimes: in DEFAULTS and written by `config init`; a missing
  // or invalid value reads its default (src/domains/config/policy/lifetime-policy.ts).
  "lifetime",
  // Hybrid-recall embedder and egress consent (src/domains/config/policy/embeddings-policy.ts).
  "embeddings",
  // Team store and its egress consent (src/domains/config/policy/remote-store-policy.ts).
  "remote_store",
  // Knowledge store query sizes (src/domains/config/policy/knowledge-policy.ts).
  "knowledge",
  // Hook launcher runtime, read by hooks/guild-hook.sh (src/domains/config/policy/runtime-policy.ts).
  "runtime",
]);

// ---------------------------------------------------------------------------
// Role aliases (SC-W1-7 / AC14) — the host-native role-pin surface
// ---------------------------------------------------------------------------

/**
 * The three role-pin aliases. `config role <alias> <host_id|null>` writes `roles.<alias>`
 * to the scoped settings file. CLOSED set — mirrors read-guild-config.ts VALID_ROLES_KEYS;
 * the VALUE (a known registry host_id or null) is validated by the imported `validateRoles`,
 * so the single SoT for the host-id vocabulary stays in read-guild-config.ts (no drift).
 *
 * NOTE: the role-pin `host` (a registry host_id under `roles.host`) is DISTINCT from the
 * top-level `host` dispatch-selector (`claude|codex|auto`, set via `config set host …`).
 * The 5 registry ids (claude/codex/.agents/pi/antigravity) live only under the
 * `roles.*` and `host_profiles.*` blocks.
 */
export const ROLE_ALIASES = new Set(["host", "advisory", "adversarial"]);

/** Known canonical registry host ids — value set for roles/host_profiles. */
export const KNOWN_HOST_IDS = new Set<string>(HOST_IDS);

/** rf-wi-01 (G1): valid host_mode values (permission-policy-schema.ts HOST_MODES). */
export const HOST_MODES_SET = new Set<string>(["read_only", "ask", "accept_edits", "auto", "bypass_all"]);

/** `host_profiles.<host_id>.enabled` — the one host_profiles leaf that must coerce to a boolean. */
export const HP_ENABLED_RE = /^host_profiles\.[^.]+\.enabled$/;

// ---------------------------------------------------------------------------
// Full closed-key schema for dotted-path validation
// ---------------------------------------------------------------------------

/** Valid sub-keys for workspace.* */
export const WORKSPACE_KEYS = new Set(["mode"]);

/** Valid sub-keys for models.* (top-level) */
export const MODELS_KEYS = new Set([
  "enabled",
  "tiers",
  "scoreWeights",
  "thresholds",
  "advisorRounds",
  "escalationMarkers",
  "recallBeforeRead",
  "recallScoreThreshold",
  "structuredOutputRequired",
  "cacheTTL",
  "importanceGate",
  "compositeRecall",
  "importanceAtIngest",
  "ingestSimilarityGate",
  "shortOutputThreshold",
  // L5 (V12): models.knowledge.* is a CONFIG_SCHEMA + CONFIG_UI_METADATA key block the
  // resolver already round-trips (settings-reader VALID_MODELS_KEYS) — it MUST be writable
  // via `config set` / `config ui set` too, else the knowledge-tier knobs are uneditable.
  "knowledge",
]);

/** Valid sub-keys for models.tiers.* */
export const MODELS_TIERS_KEYS = new Set(["cheap", "mid", "powerful"]);

/** Valid sub-keys for models.thresholds.* (finding #2 — only mid|powerful) */
export const MODELS_THRESHOLDS_KEYS = new Set(["mid", "powerful"]);

/** Valid sub-keys for models.cacheTTL.* */
export const MODELS_CACHETL_KEYS = new Set(["coordinator", "leaf"]);

/** Valid sub-keys for models.knowledge.* (mirrors KnowledgeConfigBlock in settings-reader). */
export const MODELS_KNOWLEDGE_KEYS = new Set([
  "maxDepth",
  "maxBranching",
  "minTopicImportance",
  "relMinConf",
  "maxFiles",
  "maxTokens",
  "batchSize",
]);

/** Valid sub-keys for security.* */
export const SECURITY_KEYS = new Set(["bypass_permissions_policy"]);

/** Valid sub-keys for secrets_policy.* */
export const SECRETS_POLICY_KEYS = new Set([
  "env_allowlist",
  "redaction_patterns",
  "fail_mode_durable",
  "fail_mode_telemetry",
]);

/** Valid sub-keys for mcp.* (D-MCP + R-019) */
export const MCP_KEYS = new Set([
  "tool_description_hashes",
  "stdio_available",   // R-019: bool — MCP stdio transport available
  "http_available",    // R-019: bool — MCP HTTP transport available
  "bridge_package",    // R-019: string|null — MCP bridge package name
]);

/**
 * Valid sub-keys for capability.* (S5 — cap-loc-D04). Mirrors VALID_CAPABILITY_KEYS
 * in config-cli.ts; that module owns VALUE validation, this one owns PATH validation.
 */
export const CAPABILITY_KEYS = new Set([
  "resolver_mode",
  "suggestion_budget",
  "starter_roles",
  "auto_create_policy",
]);

/** Valid sub-keys for defaults.* */
export const DEFAULTS_ALLOWED_KEYS = new Set([
  "auto_learn",
  "adversarial",
  "team",
  "review_workflow",
  "skill_policy",
  "gates",
  "wiki",
  "quality",
  "reporting",
  "index",
  "cross_host",
  "retry",                     // R-016
  "resume",                    // R-016
  "heartbeat_timeout_ms",      // R-017
  "capability_manifest_ttl_s", // R-018
  "allowed_tools",             // R-020
  "update",                    // plugin-update-lifecycle AC-6
  "lean_lead",                 // rf-wi-01 (G1)
  "lifecycle_gate",            // rf-wi-01 (G1)
  "dispatch",                  // #93
]);

/** Valid sub-keys for defaults.dispatch.* (#93) */
export const DEFAULTS_DISPATCH_KEYS = new Set(["block_unmarked_lanes"]);

/** Valid sub-keys for defaults.lean_lead.* (rf-wi-01 / G1) */
export const DEFAULTS_LEAN_LEAD_KEYS = new Set(["enabled", "hands_on_edit_threshold"]);

/** Valid sub-keys for defaults.lifecycle_gate.* (rf-wi-01 / G1) */
export const DEFAULTS_LIFECYCLE_GATE_KEYS = new Set(["enabled", "adhoc_activity_threshold"]);

/** Valid sub-keys for defaults.team.* */
export const DEFAULTS_TEAM_KEYS = new Set(["size", "always_include"]);

/** Valid sub-keys for defaults.gates.* */
export const DEFAULTS_GATES_KEYS = new Set(["auto_approve"]);

/** Valid sub-keys for defaults.wiki.* */
export const DEFAULTS_WIKI_KEYS = new Set(["share_mode", "autopromote"]);

/** Valid sub-keys for defaults.quality.* */
export const DEFAULTS_QUALITY_KEYS = new Set(["budget"]);

/** Valid sub-keys for defaults.quality.budget.* */
export const DEFAULTS_QUALITY_BUDGET_KEYS = new Set(["per_class_minutes", "total_minutes"]);

/** Valid sub-keys for defaults.index.* */
export const DEFAULTS_INDEX_KEYS = new Set([
  "enabled",
  "kg_node_threshold",
  "kg_size_threshold_mb",
  "links_edge_threshold",
  "runs_threshold",
  "wiki_file_threshold",
]);

/** Valid sub-keys for defaults.cross_host.* (R-015 adds fallback_to_claude) */
export const DEFAULTS_CROSS_HOST_KEYS = new Set(["enabled", "hosts", "fallback_to_claude"]);

/** Valid sub-keys for defaults.retry.* (R-016) */
export const DEFAULTS_RETRY_KEYS = new Set(["max_attempts", "backoff"]);

/** Valid sub-keys for defaults.resume.* (R-016) */
export const DEFAULTS_RESUME_KEYS = new Set(["enabled"]);

// ---------------------------------------------------------------------------
// Full dotted-path validator (findings #2 + round-2 #2)
// ---------------------------------------------------------------------------

/**
 * Validate a complete dotted key path against the full schema.
 *
 * Rules:
 *  - Prototype-poison keys rejected at every segment.
 *  - Scalar TIER1 keys (rigor, review, agent_mode, …) must have no sub-path.
 *  - Every segment of object-typed keys is validated against its closed key-set.
 *  - models.thresholds.* only accepts mid|powerful.
 *
 * Returns an error string if the path is invalid, or null if valid.
 */
export function validateKeyPath(keyPath: string): string | null {
  const parts = keyPath.split(".");

  // Reject poison keys at any segment
  for (const part of parts) {
    if (PROTO_POISON_KEYS.has(part)) {
      return `key "${keyPath}" contains a dangerous prototype key segment — rejected`;
    }
  }

  const top = parts[0];

  if (!TIER1_KEYS.has(top)) {
    return (
      `unknown key "${keyPath}" — not in the closed key set. ` +
      `Known top-level keys: ${[...TIER1_KEYS].join(", ")}`
    );
  }

  // Scalar TIER1 keys — no sub-paths allowed (round-2 finding #2a)
  if (SCALAR_TIER1_KEYS.has(top)) {
    if (parts.length > 1) {
      return (
        `"${top}" is a scalar key — sub-key paths are not allowed ` +
        `(got "${keyPath}")`
      );
    }
    return null;
  }

  // Single-segment path for object keys: allowed (value must be JSON blob)
  if (parts.length === 1) return null;

  const seg1 = parts[1];

  // workspace.*
  if (top === "workspace") {
    if (!WORKSPACE_KEYS.has(seg1)) {
      return `unknown workspace key "${seg1}" (closed key set — only: ${[...WORKSPACE_KEYS].join(", ")})`;
    }
    if (parts.length > 2) {
      return `key path "${keyPath}" is too deep — workspace.mode is a scalar`;
    }
    return null;
  }

  // models.*
  if (top === "models") {
    if (!MODELS_KEYS.has(seg1)) {
      return `unknown models key "${seg1}" (closed key set — valid: ${[...MODELS_KEYS].join(", ")})`;
    }
    if (parts.length > 2) {
      const seg2 = parts[2];
      if (seg1 === "tiers") {
        if (!MODELS_TIERS_KEYS.has(seg2)) {
          return `unknown models.tiers key "${seg2}" (valid: cheap|mid|powerful)`;
        }
      } else if (seg1 === "thresholds") {
        // round-2 finding #2b: reject unknown threshold leaf keys up front
        if (!MODELS_THRESHOLDS_KEYS.has(seg2)) {
          return `unknown models.thresholds key "${seg2}" — only mid and powerful are valid`;
        }
      } else if (seg1 === "cacheTTL") {
        if (!MODELS_CACHETL_KEYS.has(seg2)) {
          return `unknown models.cacheTTL key "${seg2}" (valid: coordinator|leaf)`;
        }
      } else if (seg1 === "knowledge") {
        if (!MODELS_KNOWLEDGE_KEYS.has(seg2)) {
          return `unknown models.knowledge key "${seg2}" (valid: ${[...MODELS_KNOWLEDGE_KEYS].join("|")})`;
        }
        // knowledge leaves are scalars — reject any deeper path (e.g.
        // models.knowledge.maxDepth.foo) so an unknown nested key can't be persisted.
        if (parts.length > 3) {
          return `models.knowledge.${seg2} is a scalar — "${keyPath}" has an invalid deeper path`;
        }
      }
      // scoreWeights, shortOutputThreshold accept arbitrary sub-keys
    }
    return null;
  }

  // security.*
  if (top === "security") {
    if (!SECURITY_KEYS.has(seg1)) {
      return `unknown security key "${seg1}" (closed key set — only: ${[...SECURITY_KEYS].join(", ")})`;
    }
    return null;
  }

  // secrets_policy.*
  if (top === "secrets_policy") {
    if (!SECRETS_POLICY_KEYS.has(seg1)) {
      return `unknown secrets_policy key "${seg1}" (closed key set — valid: ${[...SECRETS_POLICY_KEYS].join(", ")})`;
    }
    return null;
  }

  // mcp.*
  if (top === "mcp") {
    if (!MCP_KEYS.has(seg1)) {
      return `unknown mcp key "${seg1}" (closed key set — only: ${[...MCP_KEYS].join(", ")})`;
    }
    return null;
  }

  // capability.* — closed sub-key set (S5). Each sub-key is a scalar or a flat array;
  // no deeper path exists, so a too-deep path is a distinct, nameable error rather
  // than a silent accept. VALUES are validated by validateCapability at
  // `validate --effective` time (single SoT in config-cli.ts, no vocabulary drift).
  if (top === "capability") {
    if (!CAPABILITY_KEYS.has(seg1)) {
      return `unknown capability key "${seg1}" (closed key set — only: ${[...CAPABILITY_KEYS].join(", ")})`;
    }
    if (parts.length > 2) {
      return `key path "${keyPath}" is too deep — capability.${seg1} is a scalar or flat array`;
    }
    return null;
  }

  // roles.* — closed sub-key set {host, advisory, adversarial}; each a scalar host-id/null.
  if (top === "roles") {
    if (!ROLE_ALIASES.has(seg1)) {
      return `unknown roles key "${seg1}" (closed key set — only host, advisory, adversarial)`;
    }
    if (parts.length > 2) {
      return `key path "${keyPath}" is too deep — roles.${seg1} is a scalar (host_id or null)`;
    }
    return null;
  }

  // host_profiles.* — keyed by KNOWN registry host_id; deeper content (models/enabled)
  // is validated by validateHostProfiles at validate --effective time.
  if (top === "host_profiles") {
    if (!normalizeHostId(seg1)) {
      return `unknown host_profiles host_id "${seg1}" (closed key set — valid: ${[...KNOWN_HOST_IDS].join("|")})`;
    }
    return null;
  }

  // defaults.*
  if (top === "defaults") {
    if (!DEFAULTS_ALLOWED_KEYS.has(seg1)) {
      return (
        `unknown defaults key "${seg1}" (closed key set). ` +
        `Known defaults.* keys: ${[...DEFAULTS_ALLOWED_KEYS].join(", ")}`
      );
    }
    if (parts.length <= 2) return null;
    const seg2 = parts[2];

    if (seg1 === "team") {
      if (!DEFAULTS_TEAM_KEYS.has(seg2)) {
        return `unknown defaults.team key "${seg2}" (valid: ${[...DEFAULTS_TEAM_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "gates") {
      if (!DEFAULTS_GATES_KEYS.has(seg2)) {
        return `unknown defaults.gates key "${seg2}" (valid: ${[...DEFAULTS_GATES_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "wiki") {
      if (!DEFAULTS_WIKI_KEYS.has(seg2)) {
        return `unknown defaults.wiki key "${seg2}" (valid: ${[...DEFAULTS_WIKI_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "quality") {
      if (!DEFAULTS_QUALITY_KEYS.has(seg2)) {
        return `unknown defaults.quality key "${seg2}" (valid: ${[...DEFAULTS_QUALITY_KEYS].join(", ")})`;
      }
      if (parts.length > 3) {
        const seg3 = parts[3];
        if (!DEFAULTS_QUALITY_BUDGET_KEYS.has(seg3)) {
          return `unknown defaults.quality.budget key "${seg3}" (valid: ${[...DEFAULTS_QUALITY_BUDGET_KEYS].join(", ")})`;
        }
      }
      return null;
    }
    if (seg1 === "index") {
      if (!DEFAULTS_INDEX_KEYS.has(seg2)) {
        return `unknown defaults.index key "${seg2}" (valid: ${[...DEFAULTS_INDEX_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "cross_host") {
      if (!DEFAULTS_CROSS_HOST_KEYS.has(seg2)) {
        return `unknown defaults.cross_host key "${seg2}" (valid: ${[...DEFAULTS_CROSS_HOST_KEYS].join(", ")})`;
      }
      return null;
    }
    // R-016: retry.* and resume.* sub-paths
    if (seg1 === "retry") {
      if (!DEFAULTS_RETRY_KEYS.has(seg2)) {
        return `unknown defaults.retry key "${seg2}" (valid: ${[...DEFAULTS_RETRY_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "resume") {
      if (!DEFAULTS_RESUME_KEYS.has(seg2)) {
        return `unknown defaults.resume key "${seg2}" (valid: ${[...DEFAULTS_RESUME_KEYS].join(", ")})`;
      }
      return null;
    }
    // rf-wi-01 (G1): lean_lead.* and lifecycle_gate.* sub-paths
    if (seg1 === "lean_lead") {
      if (!DEFAULTS_LEAN_LEAD_KEYS.has(seg2)) {
        return `unknown defaults.lean_lead key "${seg2}" (valid: ${[...DEFAULTS_LEAN_LEAD_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "lifecycle_gate") {
      if (!DEFAULTS_LIFECYCLE_GATE_KEYS.has(seg2)) {
        return `unknown defaults.lifecycle_gate key "${seg2}" (valid: ${[...DEFAULTS_LIFECYCLE_GATE_KEYS].join(", ")})`;
      }
      return null;
    }
    // #93: defaults.dispatch.* sub-path
    if (seg1 === "dispatch") {
      if (!DEFAULTS_DISPATCH_KEYS.has(seg2)) {
        return `unknown defaults.dispatch key "${seg2}" (valid: ${[...DEFAULTS_DISPATCH_KEYS].join(", ")})`;
      }
      return null;
    }
    // plugin-update-lifecycle AC-6: defaults.update.{mode,cadence_hours}
    if (seg1 === "update") {
      if (parts.length > 2 && seg2 !== "mode" && seg2 !== "cadence_hours") {
        return `unknown defaults.update key "${seg2}" (valid: mode, cadence_hours)`;
      }
      return null;
    }
    // R-017/R-018/R-020: scalar keys — no sub-paths allowed
    if (seg1 === "heartbeat_timeout_ms" || seg1 === "capability_manifest_ttl_s" || seg1 === "allowed_tools") {
      if (parts.length > 2) {
        return `"defaults.${seg1}" is a scalar/list key — sub-key paths are not allowed`;
      }
      return null;
    }
    // adversarial, review_workflow, skill_policy, reporting, auto_learn are scalars
    return null;
  }

  return null;
}

// ---------------------------------------------------------------------------
// Valid values and exact type/value validation
// ---------------------------------------------------------------------------

/** Paths that must be booleans — only "true" or "false" accepted. */
export const BOOLEAN_PATHS = new Set([
  "record_status_runs",
  "defaults.auto_learn",
  "defaults.wiki.autopromote",
  "defaults.cross_host.enabled",
  "statusline",                              // R-009
  "defaults.cross_host.fallback_to_claude", // R-015
  "defaults.index.enabled",
  "defaults.resume.enabled",                // R-016
  "mcp.stdio_available",                    // R-019
  "mcp.http_available",                     // R-019
  "models.enabled",
  "models.recallBeforeRead",
  "models.structuredOutputRequired",
  "models.compositeRecall",       // boolean control in CONFIG_UI_METADATA — was uncoerced (persisted a string the resolver rejects)
  "models.importanceAtIngest",
  "defaults.lean_lead.enabled",        // rf-wi-01 (G1)
  "defaults.lifecycle_gate.enabled",   // rf-wi-01 (G1)
  // #93: without this, `config set defaults.dispatch.block_unmarked_lanes true`
  // persists the STRING "true", which the resolver then drops as a non-boolean —
  // the operator would see a written setting that never reaches the guard.
  "defaults.dispatch.block_unmarked_lanes",
]);

/** Paths that must be integers (whole number strings). */
export const INTEGER_PATHS = new Set([
  "loop_cap",
  "codex_cap",
  "defaults.team.size",
  "defaults.quality.budget.per_class_minutes",
  "defaults.quality.budget.total_minutes",
  "defaults.index.kg_node_threshold",
  "defaults.index.links_edge_threshold",
  "defaults.index.runs_threshold",
  "defaults.index.wiki_file_threshold",
  "defaults.retry.max_attempts",     // R-016
  "defaults.heartbeat_timeout_ms",   // R-017
  "models.advisorRounds",
  "models.importanceGate",
  "models.thresholds.mid",
  "models.thresholds.powerful",
  // L5 (V12): knowledge-tier integer knobs — coerce so the resolver (which requires a
  // number) keeps them instead of dropping a string value.
  "models.knowledge.maxDepth",
  "models.knowledge.maxBranching",
  "models.knowledge.maxFiles",
  "models.knowledge.maxTokens",
  "models.knowledge.batchSize",
  "defaults.lean_lead.hands_on_edit_threshold",           // rf-wi-01 (G1)
  "defaults.lifecycle_gate.adhoc_activity_threshold",     // rf-wi-01 (G1)
  // S5: without this, `config set capability.suggestion_budget 2` persists the STRING
  // "2", which the resolver then drops as a non-number (adversarial-review finding).
  "capability.suggestion_budget",
]);

/**
 * Key paths whose value MUST be a JSON array (S5).
 *
 * Scoped deliberately to the key this lane introduces. The generic fall-through that
 * persists a bare scalar for any array-typed key is a PRE-EXISTING weakness affecting
 * other array keys too (`auto_approve`, `defaults.allowed_tools`, …); widening the
 * rule to those is a separate change with its own blast radius, and is reported
 * rather than smuggled in here.
 */
export const JSON_ARRAY_PATHS = new Set(["capability.starter_roles"]);

/** Paths that must be numbers (possibly non-integer). */
export const NUMBER_PATHS = new Set([
  "defaults.update.cadence_hours",
  "defaults.index.kg_size_threshold_mb",
  "defaults.capability_manifest_ttl_s",    // R-018: positive number (seconds)
  "models.recallScoreThreshold",
  "models.ingestSimilarityGate",
  // L5 (V12): knowledge-tier [0,1] ratio knobs.
  "models.knowledge.minTopicImportance",
  "models.knowledge.relMinConf",
]);

/**
 * Numeric RANGE constraints — write-time validation MUST mirror the resolver's accepted
 * range, else the config API persists a value that fresh resolveSettings silently drops to
 * default (validate-before-persist would be a lie). Mirrors KnowledgeConfigBlock parsing in
 * settings-reader.ts: depth/branching/files/tokens/batch are `>= 1`; the two ratios are [0,1].
 */
/**
 * EXHAUSTIVE mirror of every numeric range/clamp the resolver enforces
 * (lib/core/config-cli.ts — the real resolveSettings merge path). Write-time validation
 * must reject out-of-range so the config API can't accept-then-silently-drop/clamp a value
 * (validate-before-persist). `exclusiveMin` marks a strict `> min` bound ("positive number").
 * Audited against config-cli.ts: only these keys are bounded; the other INTEGER/NUMBER
 * paths (team.size, quality.budget.*, index.*_threshold, retry, heartbeat, recallScore…)
 * are UNbounded in the resolver and are correctly left unbounded here.
 */
export const NUMERIC_RANGE: Record<string, { min: number; max?: number; exclusiveMin?: boolean }> = {
  // startup caps — resolver CLAMPS (config-cli.ts:1539-1540); reject so persisted == effective.
  "loop_cap": { min: 1, max: 256 },
  "codex_cap": { min: 1, max: 10 },
  // models scalars — resolver drops-to-default if out of range (config-cli.ts:1432,1453).
  "models.advisorRounds": { min: 1 },
  "models.importanceGate": { min: 1, max: 5 },
  "models.ingestSimilarityGate": { min: 0, max: 1 },        // config-cli.ts:1456
  // knowledge tier (config-cli.ts:1484-1496).
  "models.knowledge.maxDepth": { min: 1 },
  "models.knowledge.maxBranching": { min: 1 },
  "models.knowledge.maxFiles": { min: 1 },
  "models.knowledge.maxTokens": { min: 1 },
  "models.knowledge.batchSize": { min: 1 },
  "models.knowledge.minTopicImportance": { min: 0, max: 1 },
  "models.knowledge.relMinConf": { min: 0, max: 1 },
  "models.recallScoreThreshold": { min: 0, max: 1 },        // validate: float 0–1 (config-cli.ts:992)
  // "positive number" keys (fractional ok) — resolver REJECTS <= 0 (config-cli.ts:1249,1276).
  "defaults.index.kg_size_threshold_mb": { min: 0, exclusiveMin: true },
  "defaults.capability_manifest_ttl_s": { min: 0, exclusiveMin: true },
  "defaults.update.cadence_hours": { min: 0, exclusiveMin: true },
  // "positive integer" keys (smallest is 1) — validate REJECTS < 1 (config-cli.ts:1221,1243,1269).
  "defaults.retry.max_attempts": { min: 1 },
  "defaults.heartbeat_timeout_ms": { min: 1 },
  "defaults.index.kg_node_threshold": { min: 1 },
  "defaults.index.links_edge_threshold": { min: 1 },
  "defaults.index.runs_threshold": { min: 1 },
  "defaults.index.wiki_file_threshold": { min: 1 },
  // rf-wi-01 (G1): positive-integer thresholds — the guards ignore <1 (degrade to default).
  "defaults.lean_lead.hands_on_edit_threshold": { min: 1 },
  "defaults.lifecycle_gate.adhoc_activity_threshold": { min: 1 },
  // S5 (cap-loc-D04/F10): the budget is fixed at 4 and 0 is legal ("profile but never
  // propose"). Range-checked at WRITE time so persisted == effective — the resolver
  // clamps, and a `config set 9` that silently became 4 would be a lie to the operator.
  "capability.suggestion_budget": {
    min: CAPABILITY_SUGGESTION_BUDGET_MIN,
    max: CAPABILITY_SUGGESTION_BUDGET_MAX,
  },
};

/** Range-check `n` for `keyPath`; returns an error string or null. */
export function rangeError(keyPath: string, n: number, raw: string): string | null {
  const r = NUMERIC_RANGE[keyPath];
  if (!r) return null;
  const belowMin = r.exclusiveMin ? n <= r.min : n < r.min;
  if (belowMin || (r.max !== undefined && n > r.max)) {
    const lo = r.exclusiveMin ? `> ${r.min}` : `>= ${r.min}`;
    const bound = r.max !== undefined ? `in ${r.exclusiveMin ? "(" : "["}${r.min}, ${r.max}]` : lo;
    return `value for "${keyPath}" must be ${bound} (got "${raw}") — the resolver rejects/drops out-of-range values`;
  }
  return null;
}

/** Valid values for each closed-enum key. */
export const VALID_VALUES: Record<string, Set<string>> = {
  rigor: new Set(["quick", "standard", "deep"]),
  review: new Set(["local", "cross", "off"]),
  host: new Set(["claude", "codex", "auto"]),
  agent_mode: new Set(["team", "agent", "subagent", "auto"]),
  index: new Set(["auto", "off"]),
  codex_skip_enforcement: new Set(["warn", "block"]),
  "workspace.mode": new Set(["auto", "on", "off"]),
  "defaults.adversarial": new Set(["on", "off"]),
  "defaults.update.mode": new Set(["auto", "notify", "off"]),
  "defaults.review_workflow": new Set(["standard", "cross", "minimal"]),
  "defaults.skill_policy": new Set(["standard", "conservative"]),
  "defaults.reporting": new Set(["standard", "quiet", "verbose"]),
  "defaults.wiki.share_mode": new Set(["team", "private"]),
  "security.bypass_permissions_policy": new Set(["deny", "audit", "allow"]),
  "secrets_policy.fail_mode_durable": new Set(["closed", "open"]),
  "secrets_policy.fail_mode_telemetry": new Set(["open", "closed"]),
  "models.cacheTTL.coordinator": new Set(["1h", "5m", "off"]),
  "models.cacheTTL.leaf": new Set(["1h", "5m", "off"]),
  "defaults.retry.backoff": new Set(["immediate", "linear", "exponential"]), // R-016
  // S5 (cap-loc-D04). Registered here, not only in the schema: without a VALID_VALUES
  // entry `config set capability.resolver_mode typo` PERSISTS the invalid enum, and
  // the write path is exactly where a typo must be refused (adversarial-review finding).
  // Sourced from the same frozen vocabularies the schema uses — no second list to drift.
  "capability.resolver_mode": new Set<string>(CAPABILITY_RESOLVER_MODES),
  "capability.auto_create_policy": new Set<string>(CAPABILITY_AUTO_CREATE_POLICIES),
};

/**
 * Validate the value for a given key path BEFORE coercion.
 * Returns an error string if invalid, or null if valid.
 */
export function validateValue(keyPath: string, rawValue: string): string | null {
  // roles.<alias> — value must be null/none or a known registry host_id (same vocab as
  // `config role`; a typo like "claudee" is rejected, not silently written).
  if (keyPath.startsWith("roles.") && ROLE_ALIASES.has(keyPath.slice("roles.".length))) {
    if (rawValue === "null" || rawValue === "none") return null;
    if (!normalizeHostId(rawValue)) {
      return `invalid value "${rawValue}" for key "${keyPath}" — valid: ${[...KNOWN_HOST_IDS].join("|")} or null`;
    }
    return null;
  }

  // roles whole-block set (`config set roles '{…}'`) — strict content validation.
  if (keyPath === "roles") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawValue);
    } catch {
      return `value for "roles" looks like JSON but failed to parse: ${rawValue}`;
    }
    if (!isPlainObject(parsed)) return `value for "roles" must be an object { host?, advisory?, adversarial? }`;
    const rejects = validateRoles(parsed);
    return rejects.length > 0 ? rejects[0] : null;
  }

  // host_profiles whole-block / entry / sub-path — strict content validation via the
  // single-SoT validateHostProfiles. Without this, `config set host_profiles.claude
  // '{"models":{"cheap":123}}'` (or `…claude.foo true`) would write an invalid shape that
  // the resolver silently DROPS (filterHostProfiles), so `validate --effective` would
  // never see it (Codex G-lane MAJOR). Reconstruct the would-be block and validate it.
  if (keyPath === "host_profiles" || keyPath.startsWith("host_profiles.")) {
    if (HP_ENABLED_RE.test(keyPath) && rawValue !== "true" && rawValue !== "false") {
      return `value for "${keyPath}" must be true or false (got "${rawValue}")`;
    }
    const coerced = coerceValue(keyPath, rawValue);
    let block: Record<string, unknown>;
    if (keyPath === "host_profiles") {
      if (!isPlainObject(coerced)) return `value for "host_profiles" must be an object keyed by host_id`;
      block = coerced;
    } else {
      const parts = keyPath.split("."); // host_profiles.<id>[.rest…]
      const id = parts[1];
      const rest = parts.slice(2);
      const entry = rest.length === 0 ? coerced : deepSet({}, rest.join("."), coerced);
      block = { [id]: entry };
    }
    const rejects = validateHostProfiles(block);
    return rejects.length > 0 ? rejects[0] : null;
  }

  // rf-wi-01 (G1): host_mode — nullable P1-L10 host-autonomy override. null/none clears
  // the override (host default "ask" applies); otherwise must be a HOST_MODES member.
  if (keyPath === "host_mode") {
    if (rawValue === "null" || rawValue === "none") return null;
    if (!HOST_MODES_SET.has(rawValue)) {
      return `invalid value "${rawValue}" for key "host_mode" — valid: ${[...HOST_MODES_SET].join("|")} or null`;
    }
    return null;
  }

  // Closed-enum check
  if (keyPath in VALID_VALUES) {
    const valid = VALID_VALUES[keyPath];
    if (!valid.has(rawValue)) {
      return `invalid value "${rawValue}" for key "${keyPath}" — valid: ${[...valid].join("|")}`;
    }
    return null;
  }

  // Boolean keys: ONLY "true" or "false"
  if (BOOLEAN_PATHS.has(keyPath)) {
    if (rawValue !== "true" && rawValue !== "false") {
      return (
        `value for "${keyPath}" must be true or false ` +
        `(got "${rawValue}") — only the exact literals "true" and "false" are accepted`
      );
    }
    return null;
  }

  // Integer keys
  if (INTEGER_PATHS.has(keyPath)) {
    const n = Number(rawValue);
    if (!Number.isFinite(n) || !Number.isInteger(n)) {
      return `value for "${keyPath}" must be an integer (got "${rawValue}")`;
    }
    return rangeError(keyPath, n, rawValue);
  }

  // Numeric (possibly non-integer) keys
  if (NUMBER_PATHS.has(keyPath)) {
    const n = Number(rawValue);
    if (!Number.isFinite(n)) {
      return `value for "${keyPath}" must be a number (got "${rawValue}")`;
    }
    return rangeError(keyPath, n, rawValue);
  }

  // Null keyword for nullable keys
  if (rawValue === "null" && (keyPath === "initiative_default" || keyPath === "loops")) {
    return null;
  }

  // JSON array / object: try-parse; reject if invalid JSON
  if (rawValue.startsWith("[") || rawValue.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(rawValue);
      // S5: a declared string[] key must not accept a JSON object/scalar either.
      if (JSON_ARRAY_PATHS.has(keyPath) && !Array.isArray(parsed)) {
        return `value for "${keyPath}" must be a JSON array (got ${rawValue})`;
      }
    } catch {
      return `value for "${keyPath}" looks like JSON but failed to parse: ${rawValue}`;
    }
    return null;
  }

  // S5 (adversarial-review finding): a bare scalar for an ARRAY-typed key used to
  // persist as a string, so `config set capability.starter_roles backend` wrote
  // `"backend"` — which `config validate` then rejects. This file's own invariant is
  // that the CLI/UI set path "can't persist a value `config validate` rejects", so the
  // write is refused here with the syntax the operator actually needs.
  if (JSON_ARRAY_PATHS.has(keyPath)) {
    return `value for "${keyPath}" must be a JSON array (got "${rawValue}") — e.g. '["backend","qa"]'`;
  }

  return null;
}

// ---------------------------------------------------------------------------
// Value coercion (after validation — types are now guaranteed correct)
// ---------------------------------------------------------------------------

export function coerceValue(keyPath: string, rawValue: string): unknown {
  // roles.<alias> clear: null|none ⇒ null.
  if ((rawValue === "null" || rawValue === "none") && keyPath.startsWith("roles.")) {
    return null;
  }
  if (keyPath.startsWith("roles.") && ROLE_ALIASES.has(keyPath.slice("roles.".length))) {
    return normalizeHostId(rawValue) ?? rawValue;
  }
  // host_profiles.<id>.enabled ⇒ boolean (validateValue guarantees the true|false literal).
  if (HP_ENABLED_RE.test(keyPath)) {
    return rawValue === "true";
  }
  if (rawValue === "null" && (keyPath === "initiative_default" || keyPath === "loops")) {
    return null;
  }
  // rf-wi-01 (G1): host_mode — null/none clears the override.
  if (keyPath === "host_mode" && (rawValue === "null" || rawValue === "none")) {
    return null;
  }
  if (BOOLEAN_PATHS.has(keyPath)) {
    return rawValue === "true";
  }
  if (INTEGER_PATHS.has(keyPath)) {
    return parseInt(rawValue, 10);
  }
  if (NUMBER_PATHS.has(keyPath)) {
    return Number(rawValue);
  }
  if (rawValue.startsWith("[") || rawValue.startsWith("{")) {
    try {
      return JSON.parse(rawValue);
    } catch {
      return rawValue;
    }
  }
  return rawValue;
}

export function normalizeHostProfileKeyPath(keyPath: string): string {
  if (keyPath === "host_profiles" || !keyPath.startsWith("host_profiles.")) return keyPath;
  const parts = keyPath.split(".");
  const canonical = normalizeHostId(parts[1]);
  if (canonical) parts[1] = canonical;
  return parts.join(".");
}

// ---------------------------------------------------------------------------
// Deep set: apply a dotted path value into a plain object
// ---------------------------------------------------------------------------

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function deepSet(
  obj: Record<string, unknown>,
  keyPath: string,
  value: unknown
): Record<string, unknown> {
  const parts = keyPath.split(".");
  for (const p of parts) {
    if (PROTO_POISON_KEYS.has(p)) throw new Error(`dangerous key "${p}" rejected`);
  }
  let cursor: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!isPlainObject(cursor[part])) {
      cursor[part] = {};
    }
    cursor = cursor[part] as Record<string, unknown>;
  }
  cursor[parts[parts.length - 1]] = value;
  return obj;
}

