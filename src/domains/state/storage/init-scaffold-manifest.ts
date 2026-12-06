/**
 * src/domains/state/storage/init-scaffold-manifest.ts
 *
 * Versioned init scaffold manifest — the SINGLE scaffold contract consumed by
 * `/guild:init`, host-open init, and `repairGuildInstall` (spec init-config-goal
 * §O line 110, §E step 5, risk "Scaffold drift" → V5/V6/V7).
 *
 * This is the canonical module-source implementation. The plugin-root path named
 * by the spec — `plugin/scripts/lib/init-scaffold-manifest.ts` — is a thin
 * re-export shim, mirroring the settings-resolver pattern.
 *
 * Module: config — zero internal runtime deps (only node builtins / pure data),
 * so the manifest stays importable by init, repair, and detection without
 * pulling host/runtime layers upward (same discipline as config-defaults.ts).
 *
 * Contract authored on lane L1 (run-8202a843). L2 consumes these arrays from
 * `initializeGuild` / `repairGuildInstall`; detection (`detectGuildState`) uses
 * `requiredEntriesFor(mode)` for the "complete enough" gate (V1).
 */

import { deepFreeze } from "../../kernel";
import { GUILD_DIR_NAME } from "..";

/** Schema version stamped on this manifest contract. */
export const INIT_SCAFFOLD_SCHEMA_VERSION = "guild.init_scaffold.v1" as const;

/**
 * Scaffold installation modes. `repair` is NOT a separate scaffold — repair
 * reconciles an existing install against the mode it detects (single_project or
 * workspace_root) plus the mode-independent `repairRequired` floor.
 */
export type ScaffoldMode = "single_project" | "workspace_root";

/**
 * How a scaffold entry's content originates.
 * - `template`   — rendered from a fixed plugin-owned template (carries an embedded schema_version).
 * - `generated`  — produced by a Guild workflow (init/learn/reconcile); content is data-derived.
 * - `empty-dir`  — a directory whose mere existence is the requirement; no seed content.
 */
export type ScaffoldSource = "template" | "generated" | "empty-dir";

/**
 * No-clobber policy for an entry (spec §O lines 112-118):
 * - `never`          — once present, init AND repair must never overwrite it (user-authored after seeding).
 * - `reconcile-only` — only config reconcile/sync/repair or a scoped config write API may change it
 *                      (e.g. `.guild/settings.json`); init/repair never wholesale-rewrite it.
 */
export type ScaffoldClobber = "never" | "reconcile-only";

/**
 * One required directory or file in the init scaffold.
 *
 * `path` is ALWAYS repo-root-relative and POSIX-separated (`.guild/...`); callers
 * resolve it against the target `cwd`. Absolute paths are never stored here.
 */
export interface ScaffoldEntry {
  /** repo-root-relative POSIX path, e.g. ".guild/settings.json" or ".guild/wiki/". */
  readonly path: string;
  /** "file" or "dir". Directory paths conventionally end in "/". */
  readonly kind: "file" | "dir";
  /** Content origin — drives how init seeds it and how repair classifies an existing copy. */
  readonly source: ScaffoldSource;
  /** No-clobber policy. */
  readonly clobber: ScaffoldClobber;
  /**
   * Whether a MISSING copy of this entry marks an install `installed_needs_repair`
   * (detection gate) and is restored by repair. Entries with `repair_required:false`
   * are seeded at init but their later absence does not force the repair state
   * (e.g. brownfield-only or per-run artifacts).
   */
  readonly repair_required: boolean;
  /**
   * Schema version embedded in the seeded content, when the entry carries one.
   * Repair uses an embedded `schema_version` (or `expected_hash`) to decide
   * `already_present` vs `skipped_user_modified` (spec §O lines 116-117). When
   * BOTH are absent, any existing file is treated as user-authored (never
   * overwritten); a missing copy may still be created.
   */
  readonly version?: string;
  /** Optional content hash for exact-match reconcile detection. Omitted = use embedded schema_version. */
  readonly expected_hash?: string;
  /** Human note for the repair report / docs. Not used for matching. */
  readonly description?: string;
  /**
   * R23 / KTD15: the entry is created at FIRST DURABLE WRITE, never at init.
   * Every `empty-dir` entry and every DERIVED registry index is lazy — an empty
   * `.guild/artifacts/audits/` and a zero-row `agents/registry.yaml` are both
   * debris that make a fresh root look like a populated one.
   *
   * A lazy entry still documents WHERE the artifact lives; it just stops init
   * from materialising it. `eagerEntriesFor(mode)` is what init writes.
   */
  readonly lazy?: boolean;
}

// ---------------------------------------------------------------------------
// Shared Guild root floor
// ---------------------------------------------------------------------------

/**
 * The must-exist floor for ANY Guild root, whether it is a workspace root,
 * workspace child, or standalone project. The shape is intentionally consistent:
 * a workspace and a project both know where shared agents, skills, workflows,
 * loops, knowledge, memory, initiatives, teams, artifacts, and run records live.
 *
 * Layout 3: derived indexes, registries and host records live in the cache
 * root, not here; `tools/` and `programs/` are the two folders layout 3 adds.
 */
/**
 * DEEP-FROZEN, and the freeze here is what protects the three EXPORTED arrays.
 * `singleProject`, `workspaceRoot` and `repairRequired` are all built by spreading or
 * filtering this array, so they share ELEMENT OBJECT IDENTITY with it: before this,
 * `singleProject[0].path = "x"` also changed `repairRequired[0].path`, because they are
 * the same object. Freezing the three exported arrays only closes the arrays; the shared
 * element graph has to be frozen at its source.
 */
const STANDARD_ROOT_FLOOR: readonly ScaffoldEntry[] = deepFreeze([
  {
    path: `${GUILD_DIR_NAME}/guild.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: true,
    version: "guild.root.v1",
    description: "Guild root identity and kind (workspace or project).",
  },
  {
    path: `${GUILD_DIR_NAME}/init/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Holds per-run init records (.guild/init/<slug>.md). The dir is the requirement; the slug file is per-run.",
  },
  {
    path: `${GUILD_DIR_NAME}/wiki/index.md`,
    kind: "file",
    source: "template",
    clobber: "never",
    repair_required: false,
    version: "guild.wiki_index.v1",
    lazy: true,
    description: "Wiki entrypoint; user-authored knowledge accretes here.",
  },
  {
    path: `${GUILD_DIR_NAME}/knowledge/sources/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description:
      "Ingested source blobs — GuildStorage.definition(\"sources\", <id>) (KTD47/R59). Replaces the retired raw tree.",
  },
  {
    path: `${GUILD_DIR_NAME}/config/project.json`,
    kind: "file",
    source: "generated",
    clobber: "reconcile-only",
    repair_required: true,
    version: "guild.policy_config.v1",
    description:
      "Project POLICY config — the closed key set only (KTD22). Host family, host id, and concrete " +
      "model names are refused here at write AND at read; they are session state on the run record.",
  },
  {
    path: `${GUILD_DIR_NAME}/settings.json`,
    kind: "file",
    source: "generated",
    clobber: "reconcile-only",
    repair_required: true,
    version: "guild.settings.v2",
    description: "Project settings. ONLY config reconcile/sync/repair + scoped write APIs may change it (never init/repair wholesale).",
  },
  {
    path: `${GUILD_DIR_NAME}/knowledge/candidates/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Human-gated knowledge promotion candidates.",
  },
  {
    path: `${GUILD_DIR_NAME}/memory/summaries/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Durable summarized memory promoted from runs.",
  },
  {
    path: `${GUILD_DIR_NAME}/memory/lessons/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Reusable lessons promoted from reflections and run analysis.",
  },
  {
    path: `${GUILD_DIR_NAME}/initiatives/active/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Active initiative records.",
  },
  {
    path: `${GUILD_DIR_NAME}/initiatives/archived/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Archived initiative records.",
  },
  {
    path: `${GUILD_DIR_NAME}/initiatives/registry.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: false,
    version: "guild.initiatives_registry.v1",
    lazy: true,
    description: "Initiative registry for this Guild root.",
  },
  {
    path: `${GUILD_DIR_NAME}/runs/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Run records and replay evidence.",
  },
  {
    path: `${GUILD_DIR_NAME}/teams/registry.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: false,
    version: "guild.teams_registry.v1",
    lazy: true,
    description: "Reusable team composition registry.",
  },
  {
    path: `${GUILD_DIR_NAME}/artifacts/reports/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Shared reports not yet promoted to wiki/memory.",
  },
  {
    path: `${GUILD_DIR_NAME}/artifacts/audits/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Shared audit outputs.",
  },
  {
    path: `${GUILD_DIR_NAME}/artifacts/handoffs/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Shared handoff artifacts.",
  },
  {
    path: `${GUILD_DIR_NAME}/artifacts/generated/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Generated artifacts reviewed for sharing.",
  },
  {
    path: `${GUILD_DIR_NAME}/workspace/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Workspace relationship files; inert for standalone projects.",
  },
  {
    path: `${GUILD_DIR_NAME}/tools/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Project tool definitions (tool.yaml + script), run by guild tool run after approval.",
  },
  {
    path: `${GUILD_DIR_NAME}/programs/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Multi-wave program manifests (programs/<slug>/manifest.json).",
  },
] as const);

// ---------------------------------------------------------------------------
// Workspace-root-only additions (spec §O line 110 — "Workspace mode additionally creates")
// ---------------------------------------------------------------------------

/** Deep-frozen for the same shared-identity reason as STANDARD_ROOT_FLOOR. */
const WORKSPACE_EXTRAS: readonly ScaffoldEntry[] = deepFreeze([
  {
    path: `${GUILD_DIR_NAME}/config/workspace.json`,
    kind: "file",
    source: "generated",
    clobber: "reconcile-only",
    repair_required: true,
    version: "guild.policy_config.v1",
    description:
      "Workspace POLICY config — the closed key set only (KTD22), inherited by children. " +
      "Host and model identity are refused here; they are bound per session on the run record.",
  },
  {
    path: `${GUILD_DIR_NAME}/workspace.json`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: true,
    version: "guild.workspace.v1",
    description: "Workspace federation manifest. Its presence + is_workspace:true is what makes this root a workspace_root.",
  },
  {
    path: `${GUILD_DIR_NAME}/workspace/workspace.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: true,
    version: "guild.workspace_root.v1",
    description: "Human-readable workspace root descriptor.",
  },
  {
    path: `${GUILD_DIR_NAME}/workspace/children.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: false,
    version: "guild.workspace_children.v1",
    lazy: true,
    description: "Workspace child project registry.",
  },
  {
    path: `${GUILD_DIR_NAME}/workspace/relationships.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: false,
    version: "guild.workspace_relationships.v1",
    lazy: true,
    description: "Cross-project relationship and release-coupling registry.",
  },
  {
    path: `${GUILD_DIR_NAME}/workspace-knowledge/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Cross-project coordination knowledge (workspace-only).",
  },
] as const);

// ---------------------------------------------------------------------------
// Exported manifest arrays (spec §O line 110 — "exports three arrays")
// ---------------------------------------------------------------------------

/** Complete scaffold for a single-project install. */
export const singleProject: readonly ScaffoldEntry[] = Object.freeze([...STANDARD_ROOT_FLOOR]);

/**
 * Complete scaffold for a workspace-root install — the standard root floor PLUS
 * the workspace-only additions. Self-contained: consumers do not concat with
 * `singleProject`.
 */
export const workspaceRoot: readonly ScaffoldEntry[] = Object.freeze([...STANDARD_ROOT_FLOOR, ...WORKSPACE_EXTRAS]);

/**
 * The mode-independent required floor — entries whose absence marks ANY install
 * `installed_needs_repair` (V1 `missing_required_manifest_entry`) and which repair
 * restores. Mode-specific required entries (e.g. `.guild/workspace.json` for a
 * workspace root) are obtained via `requiredEntriesFor(mode)`; this array is the
 * intersection that holds regardless of mode.
 *
 * Note `.guild/workspace.json` is NOT here: its presence is the very signal that
 * selects workspace_root mode, so it is required only in that mode.
 */
export const repairRequired: readonly ScaffoldEntry[] = Object.freeze(
  STANDARD_ROOT_FLOOR.filter((e) => e.repair_required),
);

// ---------------------------------------------------------------------------
// Selectors L2 / detection bind to
// ---------------------------------------------------------------------------

/** Full scaffold for a given mode. */
export function scaffoldFor(mode: ScaffoldMode): readonly ScaffoldEntry[] {
  return mode === "workspace_root" ? workspaceRoot : singleProject;
}

/**
 * R23 / KTD15 — what init ACTUALLY writes. Everything else in the manifest is
 * `lazy` and is materialised by the first durable write through `GuildStorage`.
 *
 * The floor is deliberately tiny: root identity plus scoped config (and, for a
 * workspace root, the two files that make it a workspace). A fresh `.guild/` with
 * two files is honest; a fresh `.guild/` with 30 empty directories and five
 * zero-row registries is a tree that looks used and is not.
 */
export function eagerEntriesFor(
  mode: ScaffoldMode | "workspace_child",
): readonly ScaffoldEntry[] {
  const base = mode === "workspace_root" ? workspaceRoot : singleProject;
  return base.filter((e) => e.lazy !== true);
}

/** The lazy remainder: documented homes that init must NOT create. */
export function lazyEntriesFor(
  mode: ScaffoldMode | "workspace_child",
): readonly ScaffoldEntry[] {
  const base = mode === "workspace_root" ? workspaceRoot : singleProject;
  return base.filter((e) => e.lazy === true);
}

/**
 * Mode-specific required floor used by `detectGuildState` to decide whether an
 * install is complete or `installed_needs_repair`, and by `repairGuildInstall`
 * to know what to restore. Returns only entries with `repair_required:true`.
 *
 * `workspace_child` is governed by its OWN `.guild/` and inherits the
 * single-project required floor (it never owns workspace-root extras).
 */
export function requiredEntriesFor(
  mode: ScaffoldMode | "workspace_child",
): readonly ScaffoldEntry[] {
  const base = mode === "workspace_root" ? workspaceRoot : singleProject;
  return base.filter((e) => e.repair_required);
}
