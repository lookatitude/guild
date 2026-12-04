/**
 * src/domains/state/storage-artifact-registry.ts
 *
 * Proposal §26 Phase 0 in its machine-readable form: every production Guild
 * artifact, classified. The registry replaces the ad-hoc path joins scattered
 * across 100+ consumers — a writer looks its artifact up here and asks
 * `GuildStorage` for the path, instead of building `.guild/...` itself.
 *
 * The five §31 questions must be answerable for every row. `assertRegistered`
 * is what stops an unclassified writer from appearing (Phase 0 deliverable).
 *
 * CONTRACT: pure data + lookups. No fs, no clock.
 */

import { deepFreeze } from "../kernel";
import type { ArtifactPolicy } from "./storage-policy";
import { DURABLE_CLASSES, RESOURCE_CLASSES, type ResourceClass } from "./storage-policy";

export const STORAGE_ARTIFACT_REGISTRY_SCHEMA = "guild.storage_artifact_registry.v1" as const;

/**
 * The classification. `id` is the stable key a writer cites; `description` is what
 * `maintain gc --dry-run` prints.
 *
 * Ordering is by storage class so a reader can see the KTD15 split at a glance:
 * canonical/durable-record stay in `.guild/`; everything below them left.
 */
export const STORAGE_ARTIFACT_REGISTRY: readonly ArtifactPolicy[] = deepFreeze([
  // ── canonical: the knowledge a user would mourn ───────────────────────────
  {
    id: "root-identity",
    storageClass: "canonical",
    resourceClass: "config",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "permanent" },
    cleanupOwner: "never",
    description: ".guild/guild.yaml — root identity (workspace or project).",
  },
  {
    id: "project-config",
    storageClass: "canonical",
    resourceClass: "config",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "permanent" },
    cleanupOwner: "never",
    description:
      ".guild/config/{project,workspace}.json, .guild/settings.json, .guild/workspace.json and .guild/workspace/** — policy-only durable config; host/model identity is refused here (KTD22).",
  },
  {
    id: "wiki-page",
    storageClass: "canonical",
    resourceClass: "wiki",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "permanent" },
    cleanupOwner: "never",
    description: ".guild/wiki/** — synthesized knowledge, decisions, standards, glossary.",
  },
  {
    id: "definition-agent",
    storageClass: "canonical",
    resourceClass: "definitions",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "permanent" },
    cleanupOwner: "never",
    description: ".guild/agents/*.md — minted specialist profiles (KTD20); never overwritten by feedstock.",
  },
  {
    id: "definition-skill",
    storageClass: "canonical",
    resourceClass: "definitions",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "permanent" },
    cleanupOwner: "never",
    description: ".guild/skills/<name>/SKILL.md — project-authored skills (KTD20).",
  },
  {
    id: "definition-source",
    storageClass: "durable-record",
    resourceClass: "knowledge",
    scope: "project",
    shareable: false,
    rebuildable: false,
    retention: { kind: "permanent" },
    cleanupOwner: "never",
    description:
      "definition(\"sources\", <id>) — ingested blobs kept as durable sources (KTD47/R59). Replaces the retired raw sources tree.",
  },
  {
    id: "definition-tool",
    storageClass: "canonical",
    resourceClass: "definitions",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "permanent" },
    cleanupOwner: "never",
    description: ".guild/tools/<name>/** — project tools: execution manifest and the person-written approval.json.",
  },
  {
    id: "knowledge-candidate",
    storageClass: "durable-record",
    resourceClass: "knowledge",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "permanent" },
    cleanupOwner: "never",
    description: ".guild/knowledge/candidates/** — staged wiki candidates a lane writes and the lead promotes (KTD35).",
  },
  {
    id: "memory-record",
    storageClass: "durable-record",
    resourceClass: "knowledge",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "permanent" },
    cleanupOwner: "never",
    description: ".guild/memory/{summaries,lessons}/** — run summaries and lessons; aged into memory/_archive/.",
  },
  {
    id: "initiative-record",
    storageClass: "durable-record",
    resourceClass: "work_record",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "until-archive" },
    cleanupOwner: "initiative-archive",
    description: ".guild/initiatives/{active,archived}/** — durable work records.",
  },
  {
    id: "run-record",
    storageClass: "durable-record",
    resourceClass: "run_record",
    scope: "project",
    shareable: true,
    rebuildable: false,
    retention: { kind: "until-archive" },
    cleanupOwner: "initiative-archive",
    description:
      ".guild/runs/<run-id>/** except capability/** — the KTD16 frozen run record the benchmark reads: events (logs/v1.4-events.jsonl), state, ledger, provenance, close and disposition records.",
  },
  {
    id: "run-artifact",
    storageClass: "durable-record",
    resourceClass: "run_artifact",
    scope: "project",
    shareable: true,
    rebuildable: true,
    retention: { kind: "until-archive" },
    cleanupOwner: "initiative-archive",
    description:
      ".guild/runs/<run-id>/capability/** and .guild/context/<run-id>/** — capability evidence and context bundles assembled for a run (context-manager's declared write paths).",
  },
  {
    id: "analysis-artifact",
    storageClass: "durable-record",
    resourceClass: "work_record",
    scope: "project",
    shareable: true,
    rebuildable: true,
    retention: { kind: "until-archive" },
    cleanupOwner: "initiative-archive",
    description: ".guild/analysis/** and .guild/recommendations/** — KTD16 producer outputs.",
  },

  // ── runtime: needed while something runs, not truth afterwards ────────────
  {
    id: "layout-journal",
    storageClass: "runtime",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: false,
    retention: { kind: "ttl", ttl_hours: 24 * 30 },
    cleanupOwner: "cache-gc",
    description:
      "<state>/roots/<root-id>/journal/** — the layout-upgrade journal, deliberately OUTSIDE .guild (KTD23; T07 writes it).",
  },
  {
    id: "evolve-compact-history",
    storageClass: "runtime",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: false,
    retention: { kind: "ttl", ttl_hours: 24 * 90 },
    cleanupOwner: "cache-gc",
    description:
      "<state>/roots/<root-id>/evolve-history/<key>.json — guild.evolve_history.v1: the inverse span + before/after hash of each applied evolve delta. Replaces the retired per-version snapshot tree (KTD48/R60); NOT run-scoped, because rollback must work in a later session.",
  },
  {
    id: "run-lease",
    storageClass: "runtime",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: false,
    retention: { kind: "run-scoped" },
    cleanupOwner: "run-close",
    description: "<state>/roots/<root-id>/runs/<run-id>/** — leases and live execution state.",
  },

  // ── cache: derived, rebuildable, off the repo ─────────────────────────────
  {
    id: "index-sqlite",
    storageClass: "cache",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: true,
    retention: { kind: "ttl", ttl_hours: 24 * 30 },
    cleanupOwner: "cache-gc",
    description: "BM25/recall SQLite index — rebuildable from the wiki (was .guild/index.sqlite).",
  },
  {
    id: "codebase-map",
    storageClass: "cache",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: true,
    retention: { kind: "ttl", ttl_hours: 24 * 14 },
    cleanupOwner: "cache-gc",
    description: "CodebaseMap cheap-scan output — rebuildable by learn-map.",
  },
  {
    id: "knowledge-graph",
    storageClass: "cache",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: true,
    retention: { kind: "ttl", ttl_hours: 24 * 30 },
    cleanupOwner: "cache-gc",
    description: "KnowledgeGraph + knowledge-links recall projection — rebuildable by learn-graph.",
  },
  {
    id: "model-catalog",
    storageClass: "cache",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: true,
    retention: { kind: "ttl", ttl_hours: 24 * 7 },
    cleanupOwner: "cache-gc",
    description: "Provider/model catalog — refetched on miss; never durable truth (KTD22).",
  },

  // ── managed resources: things with an owner and a reaper ──────────────────
  {
    id: "lane-worktree",
    storageClass: "managed-resource",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: true,
    retention: { kind: "run-scoped" },
    cleanupOwner: "resource-reaper",
    description: "<worktrees>/<root-id>/<run-id>/<lane-id> — managed lane worktree; dirty trees are preserved.",
  },

  // ── temporary: scratch, deleted on close ──────────────────────────────────
  {
    id: "run-scratch",
    storageClass: "temporary",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: true,
    retention: { kind: "run-scoped" },
    cleanupOwner: "run-close",
    description:
      "temporary(<run-id>) — research/experiment working files (KTD34/R51). Never a durable tree; deleted by closeRun.",
  },
  {
    id: "session-scratch",
    storageClass: "temporary",
    resourceClass: "machine_local",
    scope: "local",
    shareable: false,
    rebuildable: true,
    retention: { kind: "ttl", ttl_hours: 24 },
    cleanupOwner: "scratch-janitor",
    description: "temporary() with no run — swept by the 24h janitor after a crash or reboot.",
  },
]);

const BY_ID = new Map(STORAGE_ARTIFACT_REGISTRY.map((p) => [p.id, p]));

export function artifactPolicy(id: string): ArtifactPolicy | null {
  return BY_ID.get(id) ?? null;
}

/**
 * Phase 0's test hook: a writer that names an unregistered artifact fails here
 * rather than silently inventing a home.
 */
/** The paths under .guild/ each durable storage area owns; a later, longer prefix is more specific. */
const AREA_PREFIXES: readonly (readonly [string, string])[] = [
  ["guild.yaml", "root-identity"],
  ["config/", "project-config"],
  ["settings.json", "project-config"],
  ["workspace.json", "project-config"],
  ["workspace/", "project-config"],
  ["wiki/", "wiki-page"],
  ["agents/", "definition-agent"],
  ["skills/", "definition-skill"],
  ["tools/", "definition-tool"],
  ["knowledge/sources/", "definition-source"],
  ["knowledge/candidates/", "knowledge-candidate"],
  ["memory/", "memory-record"],
  ["initiatives/", "initiative-record"],
  ["runs/", "run-record"],
  ["context/", "run-artifact"],
  ["analysis/", "analysis-artifact"],
  ["recommendations/", "analysis-artifact"],
];

const RUN_ARTIFACT_IN_RUN = /^runs\/[^/]+\/capability\//;

/**
 * The resource class of a path under .guild/, given relative to it with forward
 * slashes. A path no durable storage area claims (specs, plans, reports, team
 * files) is a work record.
 */
export function resourceClassForGuildPath(relToGuild: string): ResourceClass {
  if (RUN_ARTIFACT_IN_RUN.test(relToGuild)) return assertRegistered("run-artifact").resourceClass;
  let best: string | null = null;
  let bestLen = -1;
  for (const [prefix, id] of AREA_PREFIXES) {
    const hit = prefix.endsWith("/") ? relToGuild.startsWith(prefix) : relToGuild === prefix;
    if (hit && prefix.length > bestLen) {
      best = id;
      bestLen = prefix.length;
    }
  }
  return best === null ? "work_record" : assertRegistered(best).resourceClass;
}

export function assertRegistered(id: string): ArtifactPolicy {
  const policy = BY_ID.get(id);
  if (!policy) {
    throw new Error(
      `guild storage: '${id}' is not in ${STORAGE_ARTIFACT_REGISTRY_SCHEMA}. ` +
        `Classify it (class, scope, shareable, rebuildable, retention, cleanup owner) before writing it.`,
    );
  }
  return policy;
}

/** Registry self-consistency: truth is never rebuildable, and vice versa. */
export function validateRegistry(
  rows: readonly ArtifactPolicy[] = STORAGE_ARTIFACT_REGISTRY,
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.id)) problems.push(`duplicate artifact id: ${row.id}`);
    seen.add(row.id);
    if (DURABLE_CLASSES.has(row.storageClass) && row.rebuildable && row.storageClass === "canonical") {
      problems.push(`${row.id}: canonical artifacts are never rebuildable`);
    }
    if (!DURABLE_CLASSES.has(row.storageClass) && row.cleanupOwner === "never") {
      problems.push(`${row.id}: a non-durable artifact needs a cleanup owner`);
    }
    if (!(RESOURCE_CLASSES as readonly string[]).includes((row as { resourceClass?: unknown }).resourceClass as string)) {
      problems.push(`${row.id}: every storage area needs a resource class (one of ${RESOURCE_CLASSES.join(", ")})`);
    }
    if (row.retention.kind === "ttl" && !(row.retention.ttl_hours > 0)) {
      problems.push(`${row.id}: ttl retention needs a positive ttl_hours`);
    }
  }
  return problems;
}
