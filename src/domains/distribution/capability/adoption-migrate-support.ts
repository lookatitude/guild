// Helpers split out of adoption-migrate.ts to keep each source file under 2000 lines.
import { GUILD_DIR_NAME } from "../../state";
import { sealSet } from "../../kernel";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import { types as nodeTypes } from "util";
import {
  ADOPTION_MANIFEST_SCHEMA,
  entryDigest,
  manifestCommitment,
  validateAdoptionManifestV1,
  type AdoptionEntry,
  type AdoptionManifestV1,
  type AdoptionReason,
  type LegacyHome,
} from "../../config/index";
import {
  checkContained,
  isRefused,
} from "../../kernel/index";
import {
  PROJECT_DEFINITION_REF_SCHEMA,
  validateProjectDefinitionRefV1,
  type DefinitionLayer,
  type ProjectDefinitionRefV1,
} from "../../config/index";
import {
  hashSpecialistProfile,
  hashSpecialistType,
  specialistProfileFromAgentFrontmatter,
  specialistTypeFromTemplateFrontmatter,
} from "../../dispatch/index";
import { applyResolverModeAdvanceOnApproval } from "../../config/index";
import { parseFrontmatter } from "../../state/index";
import { AUGMENTING_AGENT_IDS } from "../../teams";
import {
  COMPATIBILITY_CATALOG_SCHEMA,
  buildCompatibilityCatalog,
  readCatalogEntry,
  type CompatibilityCatalogEntry,
} from "../../config/index";
import { readCompatibilityAsset, readRuntimeVersion } from "./compatibility-loader";
import { assertWritableBinding } from "../../lifecycle/index";
import { readWorkflowCursor } from "../../lifecycle";
import { createGuildStorage } from "../../state";
import { gateProfileCreation } from "../../teams";
import { appendReceipt, makeReceiptInput, type ReceiptAppendOutcome } from "../../telemetry";

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

export const ADOPTION_REPORT_SCHEMA = "guild.adoption_report.v1" as const;

/** Where the manifest lives inside a project. One path, so rollback can find it. */
export const ADOPTION_MANIFEST_RELPATH = `${GUILD_DIR_NAME}/adoption-manifest.json`;

/**
 * Durable external commitment for the adoption manifest.
 *
 * Runtime receipt journals under `${GUILD_DIR_NAME}/runs/**` are intentionally excluded
 * from the repository share set. The manifest is tracked project truth, so a
 * fresh checkout must carry the independently scanned commitment it needs for
 * dispatch. Keep that authority with the tracked capability artifacts.
 */
export const ADOPTION_COMMITMENT_ROOT_RELPATH =
  `${GUILD_DIR_NAME}/artifacts/capability/adoption-manifest-receipts`;

/** Receipt journals are single-run authorities, so each manifest tip owns one. */
export function adoptionCommitmentJournalRelpath(runId: string): string {
  return path.posix.join(ADOPTION_COMMITMENT_ROOT_RELPATH, runId, "journal.jsonl");
}

export function adoptionCommitmentCheckpointRelpath(runId: string): string {
  return path.posix.join(ADOPTION_COMMITMENT_ROOT_RELPATH, runId, "checkpoint.json");
}

/**
 * Per-item operator choice. CLOSED and frozen — a disposition decides whether
 * bytes are copied and which `AdoptionReason` lands in the manifest, so it can
 * never be free text.
 */
export const ADOPTION_DISPOSITIONS = Object.freeze([
  "adopt_as_is",
  "refine",
  "substitute",
  "compatibility_only",
] as const);

export type AdoptionDisposition = (typeof ADOPTION_DISPOSITIONS)[number];

export const DISPOSITION_SET: ReadonlySet<string> = sealSet<string>(ADOPTION_DISPOSITIONS);

/** Why a report item cannot be adopted cleanly. CLOSED — an operator acts on these. */
export const ADOPTION_CONFLICTS = Object.freeze([
  /** A project definition of this id already exists with DIFFERENT bytes. */
  "local_definition_differs",
  /** A project definition of this id already exists with IDENTICAL bytes. */
  "local_definition_identical",
  /** The legacy id is referenced, but no shipped asset of that id exists. */
  "legacy_asset_missing",
  /** The shipped asset could not be read (permissions, symlink, missing SKILL.md). */
  "legacy_asset_unreadable",
  /** The manifest already carries an entry for this identity. */
  "already_adopted",
] as const);

export type AdoptionConflict = (typeof ADOPTION_CONFLICTS)[number];

/** Where a legacy reference was found. Evidence, never rewritten. */
export const REFERENCE_SITES = Object.freeze([
  "team_file",
  "plan_file",
  "handoff_receipt",
  "project_agent_frontmatter",
  "project_skill_frontmatter",
] as const);

export type ReferenceSite = (typeof REFERENCE_SITES)[number];

// ---------------------------------------------------------------------------
// Hardening primitives
// ---------------------------------------------------------------------------

export const MAX_ID_LEN = 128;

export const MAX_SCALAR_LEN = 1024;

// eslint-disable-next-line no-control-regex
export const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export const CANONICAL_ID = /^[a-z0-9][a-z0-9._-]*$/;

export const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export const RFC3339 =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * Describe an untrusted value for an error message WITHOUT throwing.
 * CODEX #13: `JSON.stringify` throws on a BigInt and on a cyclic object, so the
 * error path was the one path that could crash a module claiming it never throws.
 */
export function describe(v: unknown): string {
  try {
    if (typeof v === "bigint") return `${v}n`;
    if (typeof v === "string") return v.length > 120 ? `"${v.slice(0, 117)}..."` : `"${v}"`;
    if (typeof v === "symbol") return "Symbol()";
    if (typeof v === "function") return "[function]";
    if (v === null) return "null";
    if (typeof v === "object") return Array.isArray(v) ? "[array]" : "[object]";
    return String(v);
  } catch {
    return "[unprintable]";
  }
}

export function isCanonicalId(v: unknown): v is string {
  return (
    typeof v === "string" &&
    v.length > 0 &&
    v.length <= MAX_ID_LEN &&
    !CONTROL_CHARS.test(v) &&
    CANONICAL_ID.test(v)
  );
}

/**
 * A CANONICAL project-relative path. Non-canonical spellings are REJECTED, never
 * repaired: two spellings of one file would let a single legacy id appear to map
 * onto two different successors, and inventing a canonical spelling silently
 * decides what the operator meant.
 */
export function isCanonicalRelPath(v: unknown): v is string {
  if (typeof v !== "string" || v.length === 0 || v.length > MAX_SCALAR_LEN) return false;
  if (CONTROL_CHARS.test(v)) return false;
  if (v.includes("\\")) return false; // one separator convention only
  if (/^[A-Za-z]:/.test(v)) return false; // Windows drive absolute
  if (v.startsWith("/")) return false; // must be relative
  if (v.endsWith("/")) return false; // a directory is not a definition
  for (const seg of v.split("/")) {
    if (seg.length === 0) return false; // "//" or a leading/trailing empty segment
    if (seg === "." || seg === "..") return false; // alias spellings
  }
  return true;
}

export function isToken(v: unknown, max = MAX_ID_LEN): v is string {
  return (
    typeof v === "string" &&
    v.length > 0 &&
    v.length <= max &&
    !CONTROL_CHARS.test(v) &&
    TOKEN.test(v)
  );
}

export function readOptions(
  value: unknown,
  allowedKeys: readonly string[],
): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  if (nodeTypes.isProxy(value)) return null;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return null;
  if (Object.getOwnPropertySymbols(value).length > 0) return null;
  const out: Record<string, unknown> = Object.create(null);
  for (const key of Object.getOwnPropertyNames(value)) {
    if (!allowedKeys.includes(key)) return null;
    const desc = Object.getOwnPropertyDescriptor(value, key);
    if (!desc || !("value" in desc)) return null;
    out[key] = desc.value;
  }
  return out;
}

export function readArray(value: unknown): unknown[] | null {
  if (!Array.isArray(value) || nodeTypes.isProxy(value)) return null;
  const lenDesc = Object.getOwnPropertyDescriptor(value, "length");
  if (
    !lenDesc ||
    !("value" in lenDesc) ||
    typeof lenDesc.value !== "number" ||
    !Number.isSafeInteger(lenDesc.value) ||
    lenDesc.value < 0
  ) {
    return null;
  }
  const out: unknown[] = [];
  for (let i = 0; i < lenDesc.value; i++) {
    const d = Object.getOwnPropertyDescriptor(value, i);
    if (!d || !("value" in d)) return null;
    out.push(d.value);
  }
  return out;
}

/** `sha256:<64 hex>` — the S2/S3 byte-hash spelling. */
export function sha256Prefixed(bytes: Buffer): string {
  return `sha256:${crypto.createHash("sha256").update(bytes).digest("hex")}`;
}

/** Read a regular file's bytes, refusing symlinks. `null` on any problem. */
/**
 * Prove `abs` resolves INSIDE `root`, following every symlink on the way.
 *
 * CODEX round 2: the round-1 symlink fix was LITERAL-ONLY. It lstat-ed the LEAF
 * (`${GUILD_DIR_NAME}/agents/qa.md`) and refused a symlinked file — but if `${GUILD_DIR_NAME}/agents`
 * itself is a symlink to a directory outside the project, the leaf does not exist,
 * `mkdirSync(…, {recursive:true})` succeeds because the directory already does,
 * and `writeFileSync` lands the adopted template outside the project. The same
 * escape, one level up.
 *
 * MIGRATED ONTO THE SHARED PRIMITIVE (feature/path-containment, task #28) during the
 * six-branch integration. This file's own climb is gone, and losing it CLOSES A REAL
 * HOLE rather than merely deduplicating: it probed with `existsSync`, which FOLLOWS
 * symlinks, so a DANGLING symlink read as "absent", the climb stepped straight past
 * it and proved containment of its in-root PARENT instead. The shared climb probes
 * with `lstat`, sees the link itself, and refuses with `dangling-symlink`. The learn
 * lane had already found and fixed exactly this in its own copy — which is the
 * argument for one primitive, made concrete.
 *
 * Returns null when the path is contained, or a reason string when it is not. The
 * reason now carries the primitive's CLOSED refusal code alongside the prose, so a
 * caller can tell "outside the root" from "the root itself does not resolve".
 */
export function escapesProjectRoot(abs: string, root: string): string | null {
  const containment = checkContained(root, abs);
  if (isRefused(containment)) {
    return `${abs} is not contained by the project root [${containment.code}] — ${containment.detail}`;
  }
  return null;
}

export function readRegularFile(abs: string): Buffer | null {
  try {
    const st = fs.lstatSync(abs);
    // A symlink could point outside the tree, so its bytes do not describe the
    // asset we believe we are adopting.
    if (st.isSymbolicLink() || !st.isFile()) return null;
    return fs.readFileSync(abs);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Inventory — what the project actually references
// ---------------------------------------------------------------------------

export interface LegacyReference {
  /** Project-relative path of the referencing artifact. Evidence; never rewritten. */
  readonly at: string;
  readonly site: ReferenceSite;
}

export interface AdoptionReportItem {
  readonly kind: "agent" | "skill";
  /** The legacy id as the old world spelled it. */
  readonly id: string;
  /** Plugin-relative path of the shipped asset, or null when it no longer exists. */
  readonly source_path: string | null;
  /** `sha256:<hex>` of the shipped bytes, or null when unreadable. */
  readonly source_hash: string | null;
  /** Every place the legacy id is referenced, sorted. The blast radius. */
  readonly referenced_at: readonly LegacyReference[];
  /** Conflicts an operator must resolve before adopting. Empty ⇒ clean. */
  readonly conflicts: readonly AdoptionConflict[];
  /** Project-relative path of an EXISTING local definition of this id, if any. */
  readonly existing_local_path: string | null;
  /** `sha256:<hex>` of that local definition. */
  readonly existing_local_hash: string | null;
  /** What the report RECOMMENDS. Advisory — the operator chooses. */
  readonly suggested_disposition: AdoptionDisposition;
}

export interface AdoptionReport {
  readonly schema_version: typeof ADOPTION_REPORT_SCHEMA;
  readonly project_id: string;
  /** Sorted by (kind, id). */
  readonly items: readonly AdoptionReportItem[];
  /** Catalog census, carried so a caller can refuse to act on a partial scan. */
  readonly catalog_census_matches: boolean;
  /**
   * Ids referenced by the project that the catalog does not contain. NAMED rather
   * than dropped: a reference to a shipped asset that no longer exists is exactly
   * the breakage a migration must surface, not silently omit.
   */
  readonly unresolvable_references: readonly string[];
  readonly problems: readonly string[];
  /** Always true. The first pass writes nothing; asserted so a test can pin it. */
  readonly read_only: true;
}

// ---------------------------------------------------------------------------
// Manifest read/write
// ---------------------------------------------------------------------------

/** Read + validate the project's manifest. `null` when absent OR invalid. */
export function readAdoptionManifest(projectRoot: string): AdoptionManifestV1 | null {
  const abs = path.join(path.resolve(projectRoot), ADOPTION_MANIFEST_RELPATH);
  const bytes = readRegularFile(abs);
  if (bytes === null) return null;
  try {
    // Validated, not merely parsed: an invalid manifest must never be extended,
    // because appending to a broken chain manufactures a chain that verifies from
    // the new tip and hides the break underneath it.
    return validateAdoptionManifestV1(JSON.parse(bytes.toString("utf8")));
  } catch {
    return null;
  }
}

/** Commit a validated manifest tip into the tracked, independently scanned journal. */
export function commitAdoptionManifest(
  projectRoot: string,
  manifest: AdoptionManifestV1,
  eventName: "migration.cutover" | "migration.rollback",
  runtimeRoot: string = path.resolve(__dirname, "../../../.."),
): ReceiptAppendOutcome | null {
  const commitment = manifestCommitment(manifest);
  const last = manifest.entries[manifest.entries.length - 1];
  if (!commitment.ok || commitment.digest === null || last === undefined) return null;
  const runtimeVersion = readRuntimeVersion(runtimeRoot);
  if (runtimeVersion === null) return null;
  const operation = `adoption-manifest:${manifest.entries.length}`;
  return appendReceipt(
    {
      journal: path.join(path.resolve(projectRoot), adoptionCommitmentJournalRelpath(last.run_id)),
      checkpoint: path.join(path.resolve(projectRoot), adoptionCommitmentCheckpointRelpath(last.run_id)),
    },
    makeReceiptInput({
      run_id: last.run_id,
      operation_id: operation,
      correlation_id: operation,
      event_id: `${eventName}:${manifest.entries.length}:${commitment.digest.slice(0, 12)}`,
      causation_id: null,
      scenario_id: "PCL-03",
      event_name: eventName,
      outcome_type: "guild.migration_outcome.v1",
      disposition: "succeeded",
      observation_state: "checked_clean",
      input_hash: manifest.entries.length > 1 ? (manifest.entries[manifest.entries.length - 2].prev_digest ?? "empty") : "empty",
      output_hash: commitment.digest,
      terminal: true,
      recorded_at: last.adopted_at,
      observed_at: last.adopted_at,
      versions: {
        host_id: "local",
        host_version: "unknown",
        runtime_version: runtimeVersion,
        source_version: manifest.schema_version,
        contract_version: "guild.observability.v1",
      },
      affected_event_range: null,
    }),
  );
}

export type AdoptionApplyOutcome =
  | {
      readonly status: "applied";
      readonly manifest_path: string;
      /** Project-relative paths written, sorted. Empty for an all-compatibility plan. */
      readonly written: readonly string[];
      /** Ids left on the compatibility surface. Each is future G5 dependence. */
      readonly compatibility_only: readonly string[];
      /**
       * Report items the plan said NOTHING about, sorted.
       *
       * CODEX #6: a plan need not cover the whole report — incremental adoption is
       * exactly what per-item dispositions are for — but silence was previously
       * indistinguishable from completion, so a one-decision plan against a
       * ten-item report reported unqualified success. These are the ids still on
       * the legacy path because nobody decided, as distinct from
       * `compatibility_only`, where somebody decided to leave them there.
       */
      readonly undecided: readonly string[];
      readonly entries_appended: number;
      /** The manifest's external commitment AFTER the append. */
      readonly manifest_digest: string;
      /**
       * cap-loc-D04: the resolver-mode auto-advance outcome for a REAL apply.
       * Absent on `dryRun` (a dry run writes nothing, config included). The
       * advance runs only after the adoption committed durably, so `reason`
       * reports (never refuses) — an already-applied migration is not failed
       * retroactively by its config side-effect.
       */
      readonly resolver_advance?: { readonly advanced: boolean; readonly reason: string };
    }
  | { readonly status: "refused"; readonly reason: string };

export const APPLY_KEYS = Object.freeze([
  "pluginRoot",
  "projectRoot",
  "projectId",
  "report",
  "decisions",
  "runId",
  "bindingRef",
  "adoptedAt",
  "authorizedBy",
  "dryRun",
] as const);

export const DECISION_KEYS = Object.freeze([
  "kind",
  "id",
  "disposition",
  "substitute_path",
  "substitute_id",
  "detail",
] as const);

/** S3 requires a note for these reasons; the writer enforces it before it writes. */
export const DETAIL_REQUIRED_REASONS: ReadonlySet<AdoptionReason> = sealSet<AdoptionReason>([
  "collapsed",
  "removed",
  "rolled_back",
]);

/** The frontmatter key marking a file as an adopted copy. */
export const ADOPTION_PROVENANCE_KEY = "adopted_from";

/**
 * Stamp the adopted copy with its provenance, returning the new bytes.
 *
 * WHY THE COPY IS NOT BYTE-IDENTICAL TO ITS SOURCE
 *
 * "Preserve the source version and hash" is satisfied — both are preserved, in
 * TWO places: the manifest entry's `from.content_hash`, and these frontmatter
 * keys inside the file itself. What is deliberately NOT preserved is byte
 * equality, for a structural reason:
 *
 * S3's identity is `(kind, id, content_hash)` — it has no notion of HOME. An
 * `adopt_as_is` copy that kept the same id AND the same bytes would therefore be
 * the SAME identity as its source, and the manifest's own liveness rule marks a
 * source dead the moment it is adopted away. The entry would make its own
 * destination dead on arrival: no rollback could name it, and traversal would
 * read the migration as a closed loop rather than a hop. The stamp is what makes
 * "the shipped qa" and "this project's qa" two identities, which is exactly what
 * the migration means.
 *
 * It also mirrors what Guild already does: `mintFromTemplate` stamps
 * `generated_by:` into a minted instance for the same reason — a copied
 * definition should say where it came from.
 *
 * Inserted immediately after the opening fence, matching the file's own line
 * ending, so a CRLF source does not silently lose the stamp.
 */
export function stampProvenance(
  raw: string,
  args: {
    sourceRelPath: string;
    sourceHash: string;
    sourceVersion: string;
    disposition: AdoptionDisposition;
    adoptedAt: string;
    authorizedBy: string;
  },
): string | null {
  const eol = raw.startsWith("---\r\n") ? "\r\n" : raw.startsWith("---\n") ? "\n" : null;
  // A file without a frontmatter fence is REFUSED, never wrapped in one: inventing
  // frontmatter changes what the host parses, which is a semantic edit, not a copy.
  if (eol === null) return null;
  const lines = [
    `${ADOPTION_PROVENANCE_KEY}: ${args.sourceRelPath}`,
    `adopted_source_hash: ${args.sourceHash}`,
    `adopted_source_version: ${args.sourceVersion}`,
    `adopted_disposition: ${args.disposition}`,
    `adopted_at: ${args.adoptedAt}`,
    `adopted_authorized_by: ${args.authorizedBy}`,
  ];
  return `---${eol}${lines.join(eol)}${eol}` + raw.slice(3 + eol.length);
}

/** The source's own declared version, or "1" when it does not carry one. */
export function sourceVersionOf(raw: string): string {
  const fm = parseFrontmatter(raw);
  const v = fm === null ? null : fm["version"];
  if (typeof v === "string" && isToken(v, 64)) return v;
  if (typeof v === "number" && Number.isSafeInteger(v)) return String(v);
  return "1";
}

/**
 * Apply an operator-chosen plan: copy the referenced assets, then append the
 * `guild.adoption_manifest.v1` entries that map old ids to new project-local refs.
 *
 * REFUSES rather than partially applies. Every decision is validated, every ref is
 * constructed, and the whole entry list is validated against the manifest chain
 * BEFORE a single file is written. A half-applied migration whose manifest
 * disagrees with the tree is worse than one that never started: rollback would
 * have nothing coherent to reverse.
 *
 * Copies preserve the SOURCE bytes exactly — the manifest's `from.content_hash`
 * and the new ref's `content_hash` are both taken from real bytes, so a later
 * `verifyRefAgainstBytes` can prove which version was adopted.
 *
 * `dryRun` runs every check and builds every entry without writing, so a dry run
 * never overstates what the real run can do.
 */
export function applyAdoptionPlan(opts: unknown): AdoptionApplyOutcome {
  const o = readOptions(opts, APPLY_KEYS);
  if (o === null) return { status: "refused", reason: "options object rejected (proxy/accessor/symbol/unknown key)" };

  const projectIdRaw = o["projectId"];
  if (!isToken(projectIdRaw)) return { status: "refused", reason: "projectId is not a token" };
  const projectId = projectIdRaw;

  const pluginRoot = o["pluginRoot"];
  const projectRoot = o["projectRoot"];
  if (typeof pluginRoot !== "string" || pluginRoot.length === 0) {
    return { status: "refused", reason: "pluginRoot is required" };
  }
  if (typeof projectRoot !== "string" || projectRoot.length === 0) {
    return { status: "refused", reason: "projectRoot is required" };
  }
  const pRoot = path.resolve(pluginRoot);
  const projRoot = path.resolve(projectRoot);

  const runId = o["runId"];
  if (!isToken(runId)) return { status: "refused", reason: "runId is not a token" };
  const authorizedBy = o["authorizedBy"];
  if (!isToken(authorizedBy)) {
    // Not optional and not defaulted. S3 requires the authorizing decision record,
    // and an unattributed migration cannot be argued with months later.
    return { status: "refused", reason: "authorizedBy must name the authorizing decision record" };
  }
  const adoptedAt = o["adoptedAt"];
  if (typeof adoptedAt !== "string" || !RFC3339.test(adoptedAt)) {
    // Caller-supplied: the contract has no clock, so a deterministic replay
    // produces byte-identical manifests.
    return { status: "refused", reason: "adoptedAt must be an RFC3339 UTC timestamp supplied by the caller" };
  }

  const dryRunRaw = o["dryRun"];
  if (dryRunRaw !== undefined && typeof dryRunRaw !== "boolean") {
    return { status: "refused", reason: "dryRun must be a boolean" };
  }
  const dryRun = dryRunRaw === true;

  const report = o["report"] as AdoptionReport | undefined;
  const reportOpts = readOptions(report, [
    "schema_version",
    "project_id",
    "items",
    "catalog_census_matches",
    "unresolvable_references",
    "problems",
    "read_only",
  ]);
  if (reportOpts === null || reportOpts["schema_version"] !== ADOPTION_REPORT_SCHEMA) {
    return { status: "refused", reason: "report is not a guild.adoption_report.v1" };
  }
  if (reportOpts["project_id"] !== projectId) {
    // The successor paths in the manifest are PROJECT-RELATIVE, and only the
    // project_id says which root they resolve against. Applying a report built for
    // another project would write a manifest whose refs point nowhere.
    return { status: "refused", reason: "report.project_id does not match projectId" };
  }
  // CODEX #6: acting on a scan that reported problems, named unresolvable
  // references, or failed its census means adopting against an incomplete picture
  // of the project — and the report is the operator's evidence for the whole plan.
  // Refuse rather than apply decisions built on it.
  const reportProblems = readArray(reportOpts["problems"]);
  if (reportProblems === null) {
    return { status: "refused", reason: "report.problems is not a dense plain array" };
  }
  if (reportProblems.length > 0) {
    return {
      status: "refused",
      reason: `report carries ${reportProblems.length} problem(s); resolve them and re-run the report before adopting`,
    };
  }
  const reportUnresolvable = readArray(reportOpts["unresolvable_references"]);
  if (reportUnresolvable === null) {
    return { status: "refused", reason: "report.unresolvable_references is not a dense plain array" };
  }
  if (reportUnresolvable.length > 0) {
    return {
      status: "refused",
      reason: `report names ${reportUnresolvable.length} unresolvable reference(s); a project citing assets that do not exist must be fixed before adopting`,
    };
  }
  if (reportOpts["catalog_census_matches"] !== true) {
    return {
      status: "refused",
      reason: "report was built from a catalog whose census does not match the shipped surface",
    };
  }

  const reportItems = readArray(reportOpts["items"]);
  if (reportItems === null) return { status: "refused", reason: "report.items is not a dense plain array" };
  const itemById = new Map<string, AdoptionReportItem>();
  for (const raw of reportItems) {
    const item = raw as AdoptionReportItem;
    if (!isCanonicalId(item?.id)) return { status: "refused", reason: "report contains an item with a non-canonical id" };
    itemById.set(`${item.kind} ${item.id}`, item);
  }

  const decisionsRaw = readArray(o["decisions"]);
  if (decisionsRaw === null) return { status: "refused", reason: "decisions is not a dense plain array" };
  if (decisionsRaw.length === 0) return { status: "refused", reason: "decisions is empty — nothing to apply" };

  // ── Validate every decision BEFORE touching the filesystem ──
  interface PlannedWrite {
    readonly absTarget: string;
    readonly relTarget: string;
    readonly bytes: Buffer;
    /** True when the target already held these exact bytes — a re-run, not a create. */
    readonly preExisting: boolean;
  }
  const writes: PlannedWrite[] = [];
  const compatibilityOnly: string[] = [];
  const pendingEntries: Array<Omit<AdoptionEntry, "sequence" | "prev_digest">> = [];
  const seenDecisions = new Set<string>();
  // The run's bound class gates every NEW `${GUILD_DIR_NAME}/agents/<id>.md` (R67). Read
  // off the run record's workflow cursor, never taken from the caller: a debug
  // run cannot adopt its way into a roster it may not mint. No cursor means the
  // class is unknown, and an unknown class refuses creation.
  const runClass =
    readWorkflowCursor(createGuildStorage(projRoot, { activeRoot: projRoot, profile: "standalone" }).project?.runRecord(runId) ?? "")
      ?.class ?? null;

  for (const raw of decisionsRaw) {
    const d = readOptions(raw, DECISION_KEYS);
    if (d === null) return { status: "refused", reason: "a decision was rejected (proxy/accessor/symbol/unknown key)" };

    const kind = d["kind"];
    if (kind !== "agent" && kind !== "skill") {
      return { status: "refused", reason: `decision kind must be "agent" or "skill"` };
    }
    const id = d["id"];
    if (!isCanonicalId(id)) return { status: "refused", reason: `decision id is not canonical: ${String(id)}` };

    const key = `${kind} ${id}`;
    // A duplicate decision is REFUSED, not last-wins: two dispositions for one id
    // is an operator error, and silently picking one decides what they meant.
    if (seenDecisions.has(key)) return { status: "refused", reason: `duplicate decision for ${kind} "${id}"` };
    seenDecisions.add(key);

    const disposition = d["disposition"];
    if (typeof disposition !== "string" || !DISPOSITION_SET.has(disposition)) {
      return { status: "refused", reason: `not an adoption disposition: ${describe(disposition)}` };
    }

    const item = itemById.get(key);
    if (item === undefined) {
      // Only ACTUALLY REFERENCED assets may be adopted. A decision for something
      // the report never saw would copy an asset nothing uses.
      return { status: "refused", reason: `no report item for ${kind} "${id}" — only referenced assets may be adopted` };
    }

    const detailRaw = d["detail"];
    if (detailRaw !== undefined && (typeof detailRaw !== "string" || detailRaw.length === 0 || detailRaw.length > 2048 || CONTROL_CHARS.test(detailRaw))) {
      return { status: "refused", reason: `decision detail for "${id}" must be a bounded, control-character-free string` };
    }
    const detail = (detailRaw as string | undefined) ?? null;

    if (disposition === "compatibility_only") {
      compatibilityOnly.push(id);
      continue; // no copy, no manifest entry — the legacy id stays legacy
    }

    if (item.source_hash === null || item.source_path === null) {
      return { status: "refused", reason: `${kind} "${id}" has no readable shipped source; only compatibility_only is available` };
    }

    let reason: AdoptionReason;
    let successorRelPath: string;
    let successorId: string = id;
    let successorBytes: Buffer;

    if (disposition === "substitute") {
      const subPath = d["substitute_path"];
      // CANONICAL, not merely "relative". `${GUILD_DIR_NAME}/./agents/x.md` and
      // `${GUILD_DIR_NAME}/agents/x.md` name one file; accepting both would let one legacy id
      // map onto what looks like two different successors. The ref validator would
      // reject the non-canonical spelling later anyway — rejecting it HERE is what
      // makes the refusal say which field was wrong.
      if (!isCanonicalRelPath(subPath)) {
        return {
          status: "refused",
          reason: `substitute for "${id}" requires a CANONICAL project-relative substitute_path (no ".", "..", "//", backslashes, or leading slash)`,
        };
      }
      const subIdRaw = d["substitute_id"];
      if (subIdRaw !== undefined) {
        if (!isCanonicalId(subIdRaw)) return { status: "refused", reason: `substitute_id for "${id}" is not canonical` };
        successorId = subIdRaw;
      }
      const abs = path.join(projRoot, subPath);
      const bytes = readRegularFile(abs);
      if (bytes === null) {
        return { status: "refused", reason: `substitute target for "${id}" is not a readable regular file: ${subPath}` };
      }
      successorRelPath = subPath;
      successorBytes = bytes;
      // `renamed` when the id moves, `rehomed` when only the location does. Two
      // reasons because a reader resolving history needs to know which changed.
      reason = successorId === id ? "rehomed" : "renamed";
    } else {
      // adopt_as_is / refine — copy the shipped bytes into the project.
      const srcBytes = readRegularFile(path.join(pRoot, item.source_path));
      if (srcBytes === null) {
        return { status: "refused", reason: `shipped source for "${id}" became unreadable` };
      }
      const observed = sha256Prefixed(srcBytes);
      if (observed !== item.source_hash) {
        // The report's hash is the operator's evidence. If the bytes changed
        // between the report and the apply, the operator approved something that
        // no longer exists.
        return {
          status: "refused",
          reason: `shipped source for "${id}" changed since the report (${item.source_hash} → ${observed})`,
        };
      }
      successorRelPath =
        kind === "agent" ? `${GUILD_DIR_NAME}/agents/${id}.md` : `${GUILD_DIR_NAME}/skills/${id}/SKILL.md`;
      // Stamped, not copied verbatim — see `stampProvenance` for why byte equality
      // would make the entry's own destination dead on arrival under S3's
      // (kind, id, content_hash) identity. The source version and hash are
      // preserved in the stamp AND in the manifest's `from.content_hash`.
      const rawSrc = srcBytes.toString("utf8");
      const stamped = stampProvenance(rawSrc, {
        sourceRelPath: item.source_path,
        sourceHash: observed,
        sourceVersion: sourceVersionOf(rawSrc),
        disposition: disposition as AdoptionDisposition,
        adoptedAt,
        authorizedBy,
      });
      if (stamped === null) {
        return {
          status: "refused",
          reason: `shipped source for "${id}" does not open with a '---' frontmatter fence; refusing to synthesize one`,
        };
      }
      successorBytes = Buffer.from(stamped, "utf8");
      reason = "migrated";

      const absTarget = path.join(projRoot, successorRelPath);
      const existing = readRegularFile(absTarget);
      // Compared against the STAMPED bytes: re-running the same adoption is
      // idempotent, while any hand edit (or an adoption of different source bytes)
      // is a divergence. NEVER clobber divergent local work — that is a merge, and
      // a migration tool must not perform one silently.
      if (existing !== null && !existing.equals(successorBytes)) {
        return {
          status: "refused",
          reason: `${successorRelPath} already exists with different bytes; resolve it or choose compatibility_only for "${id}"`,
        };
      }
      if (kind === "agent" && existing === null) {
        const gate = gateProfileCreation({ workflow_class: runClass, role: id, writer: "capability.adopt" });
        if (!gate.ok) return { status: "refused", reason: gate.reason };
      }
      writes.push({
        absTarget,
        relTarget: successorRelPath,
        bytes: successorBytes,
        preExisting: existing !== null,
      });
    }

    if (DETAIL_REQUIRED_REASONS.has(reason) && detail === null) {
      return { status: "refused", reason: `reason "${reason}" for "${id}" requires a detail note` };
    }

    const ref = buildProjectDefinitionRef({
      projectId,
      // The successor is written into the ADOPTING project's own `${GUILD_DIR_NAME}/` tree, so
      // its owning layer is `project-guild`. `layerAgreesWithPath` confirms it
      // against `successorRelPath` (`${GUILD_DIR_NAME}/...`) rather than taking the word for it.
      layer: "project-guild",
      kind,
      id: successorId,
      relativePath: successorRelPath,
      bytes: successorBytes,
      pluginRoot: pRoot,
      legacyId: id,
    });
    if (ref === null) {
      return { status: "refused", reason: `could not build a valid project_definition_ref for ${kind} "${id}"` };
    }

    const home: LegacyHome = "plugin-shipped";
    pendingEntries.push({
      kind,
      from: {
        // INTEGRATION (five-branch stack): S3's first amendment made the legacy
        // locator's root REQUIRED (task #27, first half).
        //
        // `projectId` is NOT a guess here — it is FORCED by S3's own rollback proof.
        // `validateAdoptionManifestV1` requires a reversal to land "back in the ROOT
        // it left": `entry.to.project_id !== target.from.project_id` is a rejection.
        // The rollback path rebuilds its restored ref with THIS command's `projectId`,
        // so writing anything else on the `from` side would make every adoption this
        // command records permanently un-rollbackable.
        //
        // The plugin-shipped source and the project successor therefore share a root
        // and are told apart by `home` vs `to.layer` — which is precisely the "a move
        // WITHIN a root" case S3's SECOND amendment exists to express, and precisely
        // cap-loc-D09's own migration shape.
        project_id: projectId,
        id,
        // S3 requires an ABSOLUTE historical path — it cites what old records
        // literally wrote, and those are absolute.
        historical_path: path.join(pRoot, item.source_path),
        content_hash: item.source_hash,
        home,
      },
      to: ref,
      reason,
      detail,
      reverses_sequence: null,
      adopted_at: adoptedAt,
      run_id: runId,
      authorized_by: authorizedBy,
    });
  }

  /** Report items no decision mentioned — visible incompleteness (CODEX #6). */
  // Reads the ITEM's own id rather than re-parsing the composite map key: the key
  // is an implementation detail, and splitting it back apart is the kind of string
  // surgery that silently yields `undefined` the moment the separator changes.
  const undecidedIds = (): string[] =>
    [...itemById.entries()]
      .filter(([k]) => !seenDecisions.has(k))
      .map(([, item]) => item.id)
      .sort();

  // ── Chain the entries onto the existing manifest ──
  const existing = readAdoptionManifest(projRoot);
  const manifestAbs = path.join(projRoot, ADOPTION_MANIFEST_RELPATH);
  if (existing === null && fs.existsSync(manifestAbs)) {
    // Present but invalid. Appending would build a chain that verifies from the new
    // tip while the break sits underneath it, unreachable.
    return { status: "refused", reason: `${ADOPTION_MANIFEST_RELPATH} exists but is not a valid guild.adoption_manifest.v1` };
  }
  if (existing !== null && existing.project_id !== projectId) {
    return { status: "refused", reason: `existing manifest belongs to project "${existing.project_id}"` };
  }

  const chained = chainEntries(existing?.entries ?? [], pendingEntries);
  const nextManifest: AdoptionManifestV1 = {
    schema_version: ADOPTION_MANIFEST_SCHEMA,
    project_id: projectId,
    entries: chained,
  };
  const validated = validateAdoptionManifestV1(nextManifest);
  if (validated === null) {
    return { status: "refused", reason: "the resulting manifest failed guild.adoption_manifest.v1 validation" };
  }
  const commitment = manifestDigestOf(validated);
  if (commitment === null) {
    return { status: "refused", reason: "could not compute the manifest commitment" };
  }

  if (dryRun) {
    return {
      status: "applied",
      manifest_path: ADOPTION_MANIFEST_RELPATH,
      written: Object.freeze(writes.map((w) => w.relTarget).sort()),
      compatibility_only: Object.freeze(compatibilityOnly.sort()),
      undecided: Object.freeze(undecidedIds()),
      entries_appended: pendingEntries.length,
      manifest_digest: commitment,
    };
  }

  // Every shipped byte read that powers a real migration goes through the sole
  // compatibility loader, which appends the MH-06 usage receipt before mutation.
  const compatibilityCatalog = buildCompatibilityCatalog({
    pluginRoot: pRoot,
    deprecation: "deprecated",
    deprecatedBy: "cap-loc-D03",
  });
  if (!compatibilityCatalog.census_matches) {
    return { status: "refused", reason: "compatibility catalog census is incomplete" };
  }
  const migratedEntries = pendingEntries.filter((candidate) => candidate.reason === "migrated");
  const bindingRef = o["bindingRef"];
  if (migratedEntries.length > 0) {
    if (!isToken(bindingRef)) {
      return { status: "refused", reason: "compatibility reads require the caller-presented adoption run binding reference" };
    }
    try {
      assertWritableBinding({ root: projRoot, run_id: runId, binding_ref: bindingRef });
    } catch {
      return { status: "refused", reason: "compatibility reads require the caller-presented adoption run's open lifecycle binding" };
    }
  }
  for (const entry of migratedEntries) {
    const catalogEntry = compatibilityCatalog.entries.find((candidate) =>
      candidate.id === entry.from.id &&
      candidate.kind === (entry.kind === "agent" ? "shipped_template" : "shipped_domain_skill")
    );
    if (!catalogEntry) return { status: "refused", reason: `no catalog entry for ${entry.kind} ${entry.from.id}` };
    const loaded = readCompatibilityAsset({
      pluginRoot: pRoot,
      projectRoot: projRoot,
      entry: catalogEntry,
      mode: "shadow",
      intent: "mint",
      synthetic: false,
      specialistId: entry.kind === "agent" ? entry.to?.id ?? null : null,
      runId,
      bindingRef: bindingRef as string,
      operationId: `adoption-${entry.kind}-${entry.from.id}`,
    });
    if (loaded.status !== "loaded") return { status: "refused", reason: `compatibility read was not durably instrumented: ${loaded.detail}` };
  }

  // ── Write. Every POLICY check has passed; what remains can still fail on I/O. ──
  //
  // CODEX #3: this loop was unguarded, so a failing `mkdirSync` (e.g. a regular
  // file already occupying `${GUILD_DIR_NAME}/skills/<id>`) threw EEXIST straight out of the
  // function AFTER the first file had been written and BEFORE the manifest existed
  // — a half-applied migration with no record of itself, directly contradicting
  // "refuses rather than partially applies". Every write is now undone on failure
  // and the whole call reports `refused`.
  const done: PlannedWrite[] = [];
  const priorManifestBytes = fs.existsSync(manifestAbs) ? fs.readFileSync(manifestAbs) : null;
  try {
    for (const w of writes) {
      // CODEX #1 (CRITICAL): `readRegularFile` returns null for a SYMLINK, so the
      // earlier existence check read a symlinked target as "absent" while
      // `writeFileSync` follows it — `${GUILD_DIR_NAME}/agents/qa.md` pointing anywhere on
      // disk was silently overwritten with the adopted template, outside the
      // project entirely. Re-checked here, immediately before the write, and any
      // non-regular-file occupant is a refusal rather than a target.
      const st = fs.existsSync(w.absTarget) ? fs.lstatSync(w.absTarget) : null;
      if (st !== null && !st.isFile()) {
        throw new Error(
          `${w.relTarget} exists and is not a regular file (${st.isSymbolicLink() ? "symlink" : "special file"}); refusing to write through it`,
        );
      }
      // CODEX round 2: the leaf check above is not enough on its own — a symlinked
      // PARENT (`${GUILD_DIR_NAME}/agents` → somewhere else) leaves the leaf non-existent, so
      // nothing above fires and the write escapes the project anyway. Containment
      // is proven through every intermediate link.
      const escape = escapesProjectRoot(w.absTarget, projRoot);
      if (escape !== null) throw new Error(`refusing to write ${w.relTarget}: ${escape}`);
      fs.mkdirSync(path.dirname(w.absTarget), { recursive: true });
      fs.writeFileSync(w.absTarget, w.bytes, { flag: "w" });
      done.push(w);
    }
    fs.mkdirSync(path.dirname(manifestAbs), { recursive: true });
    fs.writeFileSync(manifestAbs, `${JSON.stringify(validated, null, 2)}\n`, "utf8");
    const receipt = pendingEntries.length === 0 ? undefined : commitAdoptionManifest(projRoot, validated, "migration.cutover");
    if (pendingEntries.length > 0 && (receipt === null || receipt?.durable !== true || receipt.disposition !== "succeeded")) {
      throw new Error(`manifest commitment was not durable${receipt?.failure ? `: ${receipt.failure.message}` : ""}`);
    }
  } catch (err) {
    // Undo, newest first. Only files this call CREATED are removed — `preExisting`
    // was captured during planning, so a re-run over an already-adopted tree does
    // not delete the copy the previous run legitimately made.
    for (const w of [...done].reverse()) {
      if (w.preExisting) continue;
      try {
        fs.rmSync(w.absTarget);
      } catch {
        /* best effort: the reported refusal already tells the operator to check the tree */
      }
    }
    try {
      if (priorManifestBytes === null) fs.rmSync(manifestAbs, { force: true });
      else fs.writeFileSync(manifestAbs, priorManifestBytes);
    } catch {
      /* the refusal names the failed transaction; the operator must inspect an un-restorable tree */
    }
    return {
      status: "refused",
      reason: `write failed and was rolled back: ${(err as Error).message}`,
    };
  }

  // cap-loc-D04 / FIC45-A4-B1: the approved plan is now DURABLY applied — this is
  // the production approval transition, so the resolver-mode auto-advance fires
  // here and nowhere else, routed through the contract's single advance path
  // (`advanceResolverModeOnApproval` behind `applyResolverModeAdvanceOnApproval`).
  // Gated on entries actually appended: a plan that adopted nothing approved no
  // proposal, and must not move the project up the ladder. Reported, never thrown:
  // the adoption above is already committed.
  let resolverAdvance: { advanced: boolean; reason: string };
  if (pendingEntries.length === 0) {
    resolverAdvance = { advanced: false, reason: "no_entries_applied" };
  } else {
    try {
      const adv = applyResolverModeAdvanceOnApproval({ cwd: projRoot, now: adoptedAt });
      resolverAdvance = { advanced: adv.advanced, reason: adv.reason };
    } catch (err) {
      resolverAdvance = { advanced: false, reason: `advance_failed: ${(err as Error).message}` };
    }
  }

  return {
    status: "applied",
    manifest_path: ADOPTION_MANIFEST_RELPATH,
    written: Object.freeze(writes.map((w) => w.relTarget).sort()),
    compatibility_only: Object.freeze(compatibilityOnly.sort()),
    undecided: Object.freeze(undecidedIds()),
    entries_appended: pendingEntries.length,
    manifest_digest: commitment,
    resolver_advance: resolverAdvance,
  };
}

/** Assign sequences and `prev_digest` so the appended entries extend the chain. */
export function chainEntries(
  existing: readonly AdoptionEntry[],
  pending: readonly Omit<AdoptionEntry, "sequence" | "prev_digest">[],
): AdoptionEntry[] {
  const out: AdoptionEntry[] = existing.map((e) => ({ ...e }));
  let seq = out.length;
  let prev = out.length === 0 ? null : entryDigest(out[out.length - 1]);
  for (const p of pending) {
    seq += 1;
    const entry: AdoptionEntry = { ...p, sequence: seq, prev_digest: prev };
    out.push(entry);
    prev = entryDigest(entry);
  }
  return out;
}

/**
 * The external commitment, or null when the manifest cannot produce one.
 *
 * DELEGATES to the contract's own `manifestCommitment` rather than re-deriving the
 * digest here. An independent re-implementation would agree today and drift the
 * first time the contract changes its domain separator or its committed fields —
 * and a commitment that disagrees with the verifier is worse than none, because
 * `verifyAgainstTip` would reject a manifest this writer just produced.
 */
export function manifestDigestOf(manifest: AdoptionManifestV1): string | null {
  const c = manifestCommitment(manifest);
  return c.ok ? c.digest : null;
}

/**
 * Build the successor `guild.project_definition_ref.v1`.
 *
 * For `kind: "agent"` S2 requires BOTH identity hashes, so the type is projected
 * from the shipped template's frontmatter and the profile from the adopted file's.
 * A ref that cannot bind its identity returns null and refuses the whole apply —
 * a half-bound agent ref cannot complete the receipt chain.
 */
export function buildProjectDefinitionRef(args: {
  projectId: string;
  /**
   * INTEGRATION (five-branch stack): S2 amended `ProjectDefinitionRefV1` to carry a
   * REQUIRED `layer` (task #27, second half). It is DECLARED data — the contract
   * deliberately refuses to derive it from `relative_path` — so the caller must say
   * which tier the successor bytes live in, and the validator cross-checks the
   * declaration against the path via `layerAgreesWithPath`.
   */
  layer: DefinitionLayer;
  kind: "agent" | "skill";
  id: string;
  relativePath: string;
  bytes: Buffer;
  pluginRoot: string;
  legacyId: string;
}): ProjectDefinitionRefV1 | null {
  let profileHash: string | null = null;
  let typeHash: string | null = null;

  if (args.kind === "agent") {
    const templateAbs = path.join(args.pluginRoot, "templates", "specialists", `${args.legacyId}.md`);
    const templateBytes = readRegularFile(templateAbs);
    if (templateBytes === null) return null;
    const templateFm = parseFrontmatter(templateBytes.toString("utf8"));
    if (templateFm === null) return null;
    const type = specialistTypeFromTemplateFrontmatter(templateFm);
    if (type === null) return null;
    typeHash = hashSpecialistType(type);

    const agentFm = parseFrontmatter(args.bytes.toString("utf8"));
    if (agentFm === null) return null;
    const profile = specialistProfileFromAgentFrontmatter(agentFm, {
      type_id: type.type_id,
      type_version: type.version,
      type_hash: typeHash,
    });
    if (profile === null) return null;
    profileHash = hashSpecialistProfile(profile);
  }

  return validateProjectDefinitionRefV1({
    schema_version: PROJECT_DEFINITION_REF_SCHEMA,
    project_id: args.projectId,
    layer: args.layer,
    kind: args.kind,
    id: args.id,
    relative_path: args.relativePath,
    content_hash: sha256Prefixed(args.bytes),
    source_commit: null,
    specialist_profile_hash: profileHash,
    specialist_type_hash: typeHash,
    skills: [],
  });
}
