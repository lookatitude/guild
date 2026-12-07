/**
 * src/domains/distribution/capability/adoption-migrate.ts
 *
 * THE ADOPTION MIGRATION — `guild.adoption_report.v1` + the `guild.adoption_manifest.v1`
 * writer/rollback pair.
 *
 * Closes audit gap D6. `roster.ts::migrateTeamRoster` was the roles-only,
 * script-internal precursor: it walked `${GUILD_DIR_NAME}/team/*.yaml`, minted a project
 * instance for any `definition_source: shipped` domain role, and REWROTE the team
 * file in place. This generalizes it along three axes and reverses it on one.
 *
 *   +  ROLES **and** SKILLS. Domain skills were never covered, so a project could
 *      "migrate" and still depend on 58 shipped skills nobody counted.
 *   +  A READ-ONLY FIRST PASS. `buildAdoptionReport` writes nothing — not one
 *      capability file — and reports exact source hashes plus conflicts. An
 *      operator sees the whole blast radius before anything moves.
 *   +  PER-ITEM DISPOSITION. adopt-as-is / refine / substitute / compatibility-only,
 *      chosen per used legacy role, rather than one blanket mint-everything.
 *   +  A VERSIONED MANIFEST + ONE-COMMAND ROLLBACK, so the migration is reversible
 *      and old ids stay resolvable.
 *
 *   −  IT DOES NOT REWRITE HISTORY. `migrateTeamRoster` rewrote team files in
 *      place; this NEVER touches `${GUILD_DIR_NAME}/team/*.yaml`, `${GUILD_DIR_NAME}/plan/*.md`, or any
 *      handoff receipt. Those are the evidence record. R11/R14 are explicit that
 *      rollback must not destroy evidence and that receipts are never rewritten in
 *      place, and a migration that edits its own audit trail cannot be audited.
 *      Old references resolve FORWARD through `resolveHistorical(manifest, …)`.
 *
 * `migrateTeamRoster` is deliberately left intact and unchanged: it is the legacy
 * path, still reachable from `roster-resolve.ts`, and replacing it in the same
 * change would couple this migration to a CLI contract that other lanes consume.
 *
 * ── THE FOUR DISPOSITIONS ───────────────────────────────────────────────────
 *   adopt_as_is         copy the shipped asset into `${GUILD_DIR_NAME}/`, preserving the source
 *                       version and hash IN THE STAMP AND THE MANIFEST (see
 *                       `stampProvenance` for why the copy is not byte-identical).
 *                       The default for a role in active use.
 *   refine              copy, then edit locally. Identical to adopt_as_is on the
 *                       way in — the difference is recorded in the copy's
 *                       `adopted_disposition` stamp, so a later reader can tell an
 *                       intentionally-diverging copy from one that should still
 *                       match its source.
 *   substitute          map the legacy id onto an EXISTING project definition. No
 *                       copy is made; the manifest records `rehomed` (or `renamed`
 *                       when the id changes).
 *   compatibility_only  do not localize. The legacy id stays resolvable through the
 *                       compatibility catalog, and every read of it counts as G5
 *                       dependence — which is the honest signal that this project
 *                       is not done migrating.
 *
 * All filesystem writes are confined to `applyAdoptionPlan` and `rollbackAdoption`.
 * Report building is READ-ONLY by construction — it never receives a write path.
 *
 * PLACEMENT: this lives in `scripts/lib/capability/` rather than
 * `src/domains/config/` because it composes three contracts owned by
 * the `dispatch` module (adoption-manifest, project-definition-ref,
 * specialist-identity) plus `state`'s frontmatter reader. A module workflow may not
 * import the `scripts/` layer (check-module-ownership enforces it), and routing
 * four cross-module contracts through two other modules' public indexes would put
 * this lane's blast radius inside modules another lane is actively changing. As a
 * `scripts/lib` module it sits in the same layer as its dependencies, exactly like
 * the `roster.ts` precursor it generalizes.
 */

import * as fs from "fs";
import * as path from "path";

import { ADOPTION_MANIFEST_SCHEMA, validateAdoptionManifestV1, type AdoptionEntry, type AdoptionManifestV1 } from "../../dispatch/index";

import { parseFrontmatter } from "../../state";
import { AUGMENTING_AGENT_IDS } from "../../teams";

import { COMPATIBILITY_CATALOG_SCHEMA, buildCompatibilityCatalog, readCatalogEntry, type CompatibilityCatalogEntry } from "../../config/index";

import { durableGuildDir } from "../../state";
import { ADOPTION_REPORT_SCHEMA, ADOPTION_MANIFEST_RELPATH, MAX_SCALAR_LEN, CONTROL_CHARS, RFC3339, describe, isToken, readOptions, readArray, sha256Prefixed, escapesProjectRoot, readRegularFile, readAdoptionManifest, commitAdoptionManifest, chainEntries, manifestDigestOf, buildProjectDefinitionRef } from "./adoption-migrate-support";
import type { AdoptionDisposition, AdoptionConflict, ReferenceSite, LegacyReference, AdoptionReportItem, AdoptionReport } from "./adoption-migrate-support";
export { ADOPTION_REPORT_SCHEMA, ADOPTION_MANIFEST_RELPATH, ADOPTION_COMMITMENT_ROOT_RELPATH, adoptionCommitmentJournalRelpath, adoptionCommitmentCheckpointRelpath, ADOPTION_DISPOSITIONS, ADOPTION_CONFLICTS, REFERENCE_SITES, readAdoptionManifest, commitAdoptionManifest, ADOPTION_PROVENANCE_KEY, applyAdoptionPlan } from "./adoption-migrate-support";
export type { AdoptionDisposition, AdoptionConflict, ReferenceSite, LegacyReference, AdoptionReportItem, AdoptionReport, AdoptionApplyOutcome } from "./adoption-migrate-support";

/** The catalog envelope key set, for the nested-object snapshot (CODEX #10). */
const CATALOG_KEYS = [
  "schema_version",
  "entries",
  "template_count",
  "domain_skill_count",
  "census_matches",
  "problems",
] as const;

function toPosixRel(abs: string, root: string): string | null {
  const rel = path.relative(root, abs);
  if (rel.length === 0 || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  const posix = rel.split(path.sep).join("/");
  if (posix.length > MAX_SCALAR_LEN || CONTROL_CHARS.test(posix)) return null;
  for (const seg of posix.split("/")) {
    if (seg.length === 0 || seg === "." || seg === "..") return null;
  }
  return posix;
}

function listFiles(dir: string, filter: (name: string) => boolean): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && filter(e.name))
      .map((e) => path.join(dir, e.name))
      .sort();
  } catch {
    return [];
  }
}

function listDirs(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(dir, e.name))
      .sort();
  } catch {
    return [];
  }
}

/** Scan one text artifact for references to catalog ids. Substring-free, token-based. */
function referencedIds(text: string, ids: ReadonlySet<string>): Set<string> {
  const found = new Set<string>();
  // Token boundaries, not substrings: `qa` must not match inside `qa-flaky-test-hunter`,
  // and `backend` must not match inside `backend-api-contract`. A substring scan here
  // would inflate the referenced set and pull unused assets into the migration.
  for (const token of text.split(/[^A-Za-z0-9._-]+/)) {
    if (token.length > 0 && ids.has(token)) found.add(token);
  }
  return found;
}

/**
 * Catalog ids a definition file DECLARES as dependencies, from its frontmatter
 * `skills:` / `external_skills:` lists only.
 *
 * The prose is deliberately not read. A specialist definition's `description`
 * carries DO-NOT-TRIGGER boundary guidance that names sibling roles, and treating
 * those as dependencies made an adopted `qa` appear to depend on architect,
 * backend, devops, marketing, mobile, researcher and security. A boundary note is
 * the opposite of a dependency — it says "this is NOT mine".
 */
function declaredSkillRefs(text: string, catalogIds: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  const fm = parseFrontmatter(text);
  if (fm === null) return out;
  for (const key of ["skills", "external_skills"]) {
    const v = (fm as Record<string, unknown>)[key];
    if (Array.isArray(v)) {
      for (const item of v) {
        if (typeof item === "string" && catalogIds.has(item.trim())) out.add(item.trim());
      }
    } else if (typeof v === "string") {
      // The comma-separated flow spelling shipped agents use for `tools:`.
      for (const part of v.split(",")) {
        const id = part.trim();
        if (catalogIds.has(id)) out.add(id);
      }
    }
  }
  return out;
}

/**
 * Role names a team file DECLARES as `definition_source: shipped`.
 *
 * Deliberately a narrow, shape-driven read of the one structure that carries the
 * claim — a `specialists:` entry pairing `name:` with `definition_source: shipped`.
 * It is not a YAML parser and does not try to be: its only job is to notice a role
 * a team file BELIEVES the plugin ships, so that a role the catalog does not
 * contain becomes visible instead of vanishing. A role this misses is simply not
 * flagged; a role it invented would be worse, so the match is anchored and
 * conservative.
 */
function shippedRoleNames(text: string): Set<string> {
  const out = new Set<string>();
  let pendingName: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const name = /^\s*-?\s*name:\s*["']?([A-Za-z0-9][A-Za-z0-9._-]*)["']?\s*$/.exec(line);
    if (name !== null) {
      pendingName = name[1];
      continue;
    }
    if (/^\s*definition_source:\s*["']?shipped["']?\s*$/.test(line) && pendingName !== null) {
      out.add(pendingName);
      pendingName = null;
    }
  }
  return out;
}

const REPORT_KEYS = ["pluginRoot", "projectRoot", "projectId", "catalog"] as const;

function emptyReport(projectId: string, problem: string): AdoptionReport {
  return Object.freeze({
    schema_version: ADOPTION_REPORT_SCHEMA,
    project_id: projectId,
    items: Object.freeze([] as AdoptionReportItem[]),
    catalog_census_matches: false,
    unresolvable_references: Object.freeze([] as string[]),
    problems: Object.freeze([problem]),
    read_only: true as const,
  });
}

/**
 * THE READ-ONLY FIRST PASS.
 *
 * Inventories live agents/skills, team files, plan files, and handoff receipts;
 * finds every reference to a shipped template or domain skill; and reports each
 * used legacy id with its EXACT source hash and any conflicts.
 *
 * Writes NOTHING. That is the property the whole design rests on: an operator can
 * run this on a production repo, read the blast radius, and walk away having
 * changed nothing. The function is not given a write path, and the only fs calls
 * it makes are `lstat`/`read`.
 *
 * Only ACTUALLY REFERENCED assets appear. A project that never mentions
 * `sales-cold-outreach` does not get it copied — copying the whole shipped surface
 * into every project would be localization in name and vendoring in fact.
 */
export function buildAdoptionReport(opts: unknown): AdoptionReport {
  const o = readOptions(opts, REPORT_KEYS);
  if (o === null) return emptyReport("", "options object rejected (proxy/accessor/symbol/unknown key)");

  const projectIdRaw = o["projectId"];
  if (!isToken(projectIdRaw)) {
    return emptyReport("", `projectId is not a token: ${describe(projectIdRaw)}`);
  }
  const projectId = projectIdRaw;

  const pluginRoot = o["pluginRoot"];
  const projectRoot = o["projectRoot"];
  if (typeof pluginRoot !== "string" || pluginRoot.length === 0 || CONTROL_CHARS.test(pluginRoot)) {
    return emptyReport(projectId, "pluginRoot must be a non-empty, control-character-free path");
  }
  if (typeof projectRoot !== "string" || projectRoot.length === 0 || CONTROL_CHARS.test(projectRoot)) {
    return emptyReport(projectId, "projectRoot must be a non-empty, control-character-free path");
  }
  const pRoot = path.resolve(pluginRoot);
  const projRoot = path.resolve(projectRoot);

  // The catalog may be supplied (so a caller can pin a deprecation state) or built.
  //
  // CODEX #10: the supplied catalog was cast and then read with plain property
  // access — `catalog.entries`, `catalog.problems`, `catalog.census_matches` — so a
  // Proxy on it executed its traps DURING validation, could throw straight out of a
  // function that claims never to throw, and could return a different value on each
  // of those three reads. The outer `readOptions` snapshot protected the options
  // bag but not the object NESTED inside it. It is snapshotted here, once, before
  // anything about it is inspected.
  let catalogSnap: Record<string, unknown> | null;
  const suppliedCatalog = o["catalog"];
  if (suppliedCatalog === undefined || suppliedCatalog === null) {
    catalogSnap = readOptions(buildCompatibilityCatalog({ pluginRoot: pRoot }), CATALOG_KEYS);
  } else {
    catalogSnap = readOptions(suppliedCatalog, CATALOG_KEYS);
  }
  if (catalogSnap === null || catalogSnap["schema_version"] !== COMPATIBILITY_CATALOG_SCHEMA) {
    return emptyReport(projectId, "catalog is not a guild.compatibility_catalog.v1");
  }

  const catalogEntries = readArray(catalogSnap["entries"]);
  if (catalogEntries === null) {
    return emptyReport(projectId, "catalog.entries is not a dense plain array");
  }

  const catalogProblems = readArray(catalogSnap["problems"]);
  if (catalogProblems === null) {
    return emptyReport(projectId, "catalog.problems is not a dense plain array");
  }
  const problems: string[] = catalogProblems.map((x) => (typeof x === "string" ? x : describe(x)));
  const censusMatches = catalogSnap["census_matches"] === true;

  const byId = new Map<string, CompatibilityCatalogEntry>();
  for (const raw of catalogEntries) {
    // FULLY validated through the catalog module's own reader, and stored as the
    // FRESH copy it returns — not the caller's object, which could be mutated
    // after validation.
    const e = readCatalogEntry(raw);
    if (e === null) {
      return emptyReport(projectId, "catalog contains a malformed entry");
    }
    byId.set(e.id, e);
  }
  const catalogIds: ReadonlySet<string> = new Set(byId.keys());

  // ── Gather references ──
  /** Roles a team file CLAIMS are shipped but the catalog does not contain (CODEX #5). */
  const danglingShipped = new Set<string>();
  const refs = new Map<string, LegacyReference[]>();
  const addRef = (id: string, at: string, site: ReferenceSite): void => {
    const list = refs.get(id);
    if (list === undefined) refs.set(id, [{ at, site }]);
    else if (!list.some((r) => r.at === at && r.site === site)) list.push({ at, site });
  };

  const scan = (absFiles: readonly string[], site: ReferenceSite): void => {
    for (const abs of absFiles) {
      const rel = toPosixRel(abs, projRoot);
      if (rel === null) {
        problems.push(`skipped non-canonical path: ${abs}`);
        continue;
      }
      const bytes = readRegularFile(abs);
      if (bytes === null) {
        problems.push(`unreadable ${site}: ${rel}`);
        continue;
      }
      const text = bytes.toString("utf8");

      // WHERE the ids are read from depends on the site, and this distinction is
      // load-bearing.
      //
      // A definition file's FRONTMATTER is structured — `skills:` is a real
      // dependency list. Its PROSE is not: a shipped template's `description`
      // names half the roster in its DO-NOT-TRIGGER boundary guidance ("DO NOT
      // TRIGGER for: system design (architect …), app code (backend …), CI/CD
      // (devops …)"). Scanning the whole file therefore reported architect,
      // backend, devops, marketing, mobile, researcher and security as
      // dependencies of `qa` — seven templates a migration would copy for no
      // reason, found by re-running the report over an adopted project.
      //
      // So: definition files are read through their frontmatter skill lists ONLY.
      // Plans and receipts stay a whole-text scan, because prose is the only
      // signal they have and a plan naming a role genuinely is a reference.
      const ids =
        site === "project_agent_frontmatter" || site === "project_skill_frontmatter"
          ? declaredSkillRefs(text, catalogIds)
          : referencedIds(text, catalogIds);
      for (const id of ids) {
        addRef(id, rel, site);
      }
      // CODEX #5: `unresolvable_references` was DEAD CODE. The scan only recognized
      // ids the catalog already contains, so `byId.get(id) === undefined` could
      // never fire and a team file naming a shipped role that no longer exists
      // produced an empty report with no problems — the single loudest breakage a
      // migration must surface, reported as "nothing to do".
      //
      // A team file states its own claim (`definition_source: shipped`), so a role
      // named there but absent from the catalog is detectable WITHOUT knowing the
      // catalog first. That is the only site with a machine-readable claim, which is
      // why the detection is scoped to it rather than guessed at from prose.
      if (site === "team_file") {
        for (const name of shippedRoleNames(text)) {
          // MACHINERY agents (advisor, developer) are shipped, stay shipped, and are
          // deliberately NOT part of the 73-asset compatibility surface — the plugin
          // registers them as agents rather than offering them as templates. They
          // are `definition_source: shipped` forever and correctly absent from the
          // catalog, so flagging them would make every real team file look broken.
          // Read from roster.ts's own set rather than re-listing the two names here.
          if (AUGMENTING_AGENT_IDS.has(name)) continue;
          if (!catalogIds.has(name)) danglingShipped.add(name);
        }
      }
    }
  };

  const guild = durableGuildDir(projRoot);
  scan(listFiles(path.join(guild, "team"), (n) => n.endsWith(".yaml")), "team_file");
  scan(listFiles(path.join(guild, "plan"), (n) => n.endsWith(".md")), "plan_file");
  scan(listFiles(path.join(guild, "agents"), (n) => n.endsWith(".md")), "project_agent_frontmatter");
  for (const skillDir of listDirs(path.join(guild, "skills"))) {
    scan([path.join(skillDir, "SKILL.md")], "project_skill_frontmatter");
  }
  // Handoff receipts: `${GUILD_DIR_NAME}/runs/<run-id>/handoffs/*.md`. HISTORICAL EVIDENCE —
  // read to learn what was used, never touched again by this module.
  for (const runDir of listDirs(path.join(guild, "runs"))) {
    scan(listFiles(path.join(runDir, "handoffs"), (n) => n.endsWith(".md")), "handoff_receipt");
  }

  // ── Existing local definitions + already-adopted identities ──
  const localAgent = (id: string): string => path.join(guild, "agents", `${id}.md`);
  const localSkill = (id: string): string => path.join(guild, "skills", id, "SKILL.md");

  const existingManifest = readAdoptionManifest(projRoot);
  const adoptedIds = new Set<string>();
  if (existingManifest !== null) {
    for (const e of existingManifest.entries) {
      // A rolled-back entry RESTORES the legacy id, so it is adoptable again. Any
      // other reason means the id already has a successor and re-adopting it would
      // fork the lineage the manifest exists to keep single.
      if (e.reason === "rolled_back") adoptedIds.delete(e.from.id);
      else adoptedIds.add(e.from.id);
    }
  }

  // ── Build one item per REFERENCED id ──
  const items: AdoptionReportItem[] = [];
  const unresolvable: string[] = [];

  for (const [id, sites] of [...refs.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const entry = byId.get(id);
    if (entry === undefined) {
      unresolvable.push(id);
      continue;
    }
    const kind: "agent" | "skill" = entry.kind === "shipped_template" ? "agent" : "skill";
    const conflicts: AdoptionConflict[] = [];

    const srcAbs = path.join(pRoot, entry.path);
    const srcBytes = readRegularFile(srcAbs);
    let sourceHash: string | null = null;
    if (srcBytes === null) conflicts.push("legacy_asset_unreadable");
    else sourceHash = sha256Prefixed(srcBytes);

    const localAbs = kind === "agent" ? localAgent(id) : localSkill(id);
    const localBytes = readRegularFile(localAbs);
    let existingLocalPath: string | null = null;
    let existingLocalHash: string | null = null;
    if (localBytes !== null) {
      existingLocalPath = toPosixRel(localAbs, projRoot);
      existingLocalHash = sha256Prefixed(localBytes);
      // An ADOPTED COPY is not a divergence. It carries `adopted_source_hash` in
      // its own frontmatter, so when that names the bytes currently shipped, this
      // file IS the shipped definition plus its provenance stamp.
      //
      // Without this, re-running the report over an already-migrated project
      // reported every adopted role as `local_definition_differs` — technically
      // true (the stamp changes the bytes) and completely misleading: it reads as
      // "someone hand-edited this", which is the one conflict that tells an
      // operator to stop and merge.
      const stampedFrom = adoptedSourceHash(localBytes.toString("utf8"));
      if (stampedFrom !== null && sourceHash !== null && stampedFrom === sourceHash) {
        conflicts.push("local_definition_identical");
      } else {
        // Byte-compared, never assumed. "A local file exists" and "the local file
        // is the shipped file" are different situations with different right
        // answers: the first is a genuine conflict, the second an already-done
        // adoption.
        conflicts.push(
          sourceHash !== null && existingLocalHash === sourceHash
            ? "local_definition_identical"
            : "local_definition_differs",
        );
      }
    }
    if (adoptedIds.has(id)) conflicts.push("already_adopted");

    // The recommendation is deliberately CONSERVATIVE. Anything with a conflict
    // suggests `compatibility_only` — the disposition that changes nothing — so the
    // report never nudges an operator toward overwriting work they did by hand.
    const suggested: AdoptionDisposition =
      conflicts.length === 0
        ? "adopt_as_is"
        : conflicts.length === 1 && conflicts[0] === "local_definition_identical"
          ? "substitute"
          : "compatibility_only";

    items.push(
      Object.freeze({
        kind,
        id,
        source_path: srcBytes === null ? null : entry.path,
        source_hash: sourceHash,
        referenced_at: Object.freeze(
          [...sites].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.site < b.site ? -1 : 1)),
        ),
        conflicts: Object.freeze(conflicts),
        existing_local_path: existingLocalPath,
        existing_local_hash: existingLocalHash,
        suggested_disposition: suggested,
      }),
    );
  }

  items.sort((a, b) =>
    a.kind !== b.kind ? (a.kind < b.kind ? -1 : 1) : a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );

  return Object.freeze({
    schema_version: ADOPTION_REPORT_SCHEMA,
    project_id: projectId,
    items: Object.freeze(items),
    catalog_census_matches: censusMatches,
    unresolvable_references: Object.freeze(
      // Ids referenced but absent from the catalog, PLUS roles a team file claims
      // are shipped that the catalog does not contain (CODEX #5).
      [...new Set([...unresolvable, ...danglingShipped])].sort(),
    ),
    problems: Object.freeze(problems),
    read_only: true as const,
  });
}

// ---------------------------------------------------------------------------
// The adoption plan
// ---------------------------------------------------------------------------

export interface AdoptionDecision {
  readonly kind: "agent" | "skill";
  readonly id: string;
  readonly disposition: AdoptionDisposition;
  /**
   * Required for `substitute`: the project-relative path of the EXISTING local
   * definition the legacy id maps onto. Ignored for every other disposition.
   */
  readonly substitute_path?: string;
  /** Required for `substitute` when the id changes; defaults to `id`. */
  readonly substitute_id?: string;
  /** Operator note. Required by S3 for reasons whose information loss demands one. */
  readonly detail?: string;
}

/**
 * The `sha256:<hex>` an adopted copy records as the source it came from, or null
 * when this file is not an adopted copy. Shape-checked, so a hand-written value
 * that is not a hash cannot masquerade as provenance.
 */
function adoptedSourceHash(raw: string): string | null {
  const fm = parseFrontmatter(raw);
  if (fm === null) return null;
  const v = (fm as Record<string, unknown>)["adopted_source_hash"];
  return typeof v === "string" && /^sha256:[0-9a-f]{64}$/.test(v) ? v : null;
}

// ---------------------------------------------------------------------------
// Rollback
// ---------------------------------------------------------------------------

export type AdoptionRollbackOutcome =
  | {
      readonly status: "rolled_back";
      /**
       * Project-relative paths ACTUALLY removed, sorted — verified against disk,
       * never assumed from intent (CODEX round 3: this used to list files whose
       * removal had thrown and been swallowed).
       */
      readonly removed: readonly string[];
      /**
       * Removals that were attempted and FAILED, as `path: reason`. Reported
       * rather than swallowed: the reversal is recorded in the manifest either
       * way, so a leftover file is a real thing the operator must clear, and a
       * success report that hides it is a lie about the tree's state.
       */
      readonly removal_failed: readonly string[];
      /**
       * Adopted copies LEFT IN PLACE because they were edited after adoption.
       * Reported, never deleted: R11 says a rollback must not destroy evidence,
       * and hand-edited work is evidence.
       */
      readonly kept_local_edits: readonly string[];
      /** Ids returned to the compatibility surface, sorted. */
      readonly restored_ids: readonly string[];
      readonly entries_appended: number;
      readonly manifest_digest: string;
    }
  | { readonly status: "refused"; readonly reason: string };

const ROLLBACK_KEYS = [
  "pluginRoot",
  "projectRoot",
  "projectId",
  "runId",
  "adoptedAt",
  "authorizedBy",
  "reason",
  "sequences",
  "dryRun",
] as const;

/**
 * ONE-COMMAND ROLLBACK. Reverses adoption entries by APPENDING `rolled_back`
 * entries — never by deleting history.
 *
 * That is the R11/R14 constraint made structural: the manifest is append-only, so
 * a rollback is a new forward fact ("this adoption was reversed on this date by
 * this decision"), not an erasure. `resolveHistorical` already understands the
 * shape — a `rolled_back` edge rewinds the lineage so a later re-adoption resolves
 * as new history rather than a cycle.
 *
 * The copied FILES are removed (that is what makes the legacy path live again),
 * but only when their bytes still match what the adoption wrote. A file the
 * operator has since edited is LEFT IN PLACE and reported: deleting hand-edited
 * work to satisfy a rollback would destroy exactly the evidence R11 protects.
 *
 * Omitting `sequences` rolls back every un-reversed entry — the one-command form.
 */
export function rollbackAdoption(opts: unknown): AdoptionRollbackOutcome {
  const o = readOptions(opts, ROLLBACK_KEYS);
  if (o === null) return { status: "refused", reason: "options object rejected (proxy/accessor/symbol/unknown key)" };

  const projectRoot = o["projectRoot"];
  if (typeof projectRoot !== "string" || projectRoot.length === 0) {
    return { status: "refused", reason: "projectRoot is required" };
  }
  const projRoot = path.resolve(projectRoot);

  // Required, because a reversal entry must rebuild the ORIGINAL identity as a
  // ref (S3 proves a rollback lands back on the target's source), and that means
  // re-reading the shipped bytes.
  const pluginRoot = o["pluginRoot"];
  if (typeof pluginRoot !== "string" || pluginRoot.length === 0) {
    return { status: "refused", reason: "pluginRoot is required — a reversal must rebuild the original identity" };
  }
  const pRoot = path.resolve(pluginRoot);

  const projectId = o["projectId"];
  if (!isToken(projectId)) return { status: "refused", reason: "projectId is not a token" };
  const runId = o["runId"];
  if (!isToken(runId)) return { status: "refused", reason: "runId is not a token" };
  const authorizedBy = o["authorizedBy"];
  if (!isToken(authorizedBy)) return { status: "refused", reason: "authorizedBy is not a token" };
  const adoptedAt = o["adoptedAt"];
  if (typeof adoptedAt !== "string" || !RFC3339.test(adoptedAt)) {
    return { status: "refused", reason: "adoptedAt must be an RFC3339 UTC timestamp" };
  }
  const reasonNote = o["reason"];
  if (typeof reasonNote !== "string" || reasonNote.length === 0 || reasonNote.length > 2048 || CONTROL_CHARS.test(reasonNote)) {
    // S3 REQUIRES a detail for `rolled_back`. It is the field that explains, months
    // later, why the project went back.
    return { status: "refused", reason: "reason is required for a rollback and must be a bounded plain string" };
  }
  const dryRunRaw = o["dryRun"];
  if (dryRunRaw !== undefined && typeof dryRunRaw !== "boolean") {
    return { status: "refused", reason: "dryRun must be a boolean" };
  }
  const dryRun = dryRunRaw === true;

  const manifest = readAdoptionManifest(projRoot);
  if (manifest === null) return { status: "refused", reason: `no valid ${ADOPTION_MANIFEST_RELPATH} to roll back` };
  if (manifest.project_id !== projectId) {
    return { status: "refused", reason: `manifest belongs to project "${manifest.project_id}"` };
  }

  const alreadyReversed = new Set<number>();
  for (const e of manifest.entries) {
    if (e.reason === "rolled_back" && e.reverses_sequence !== null) alreadyReversed.add(e.reverses_sequence);
  }

  let targets: AdoptionEntry[];
  const seqRaw = o["sequences"];
  if (seqRaw === undefined || seqRaw === null) {
    targets = manifest.entries.filter(
      (e) => e.reason !== "rolled_back" && !alreadyReversed.has(e.sequence),
    );
  } else {
    const list = readArray(seqRaw);
    if (list === null) return { status: "refused", reason: "sequences is not a dense plain array" };
    targets = [];
    for (const s of list) {
      if (typeof s !== "number" || !Number.isSafeInteger(s) || s < 1) {
        return { status: "refused", reason: `not a sequence number: ${String(s)}` };
      }
      const found = manifest.entries.find((e) => e.sequence === s);
      if (found === undefined) return { status: "refused", reason: `no entry at sequence ${s}` };
      if (found.reason === "rolled_back") return { status: "refused", reason: `sequence ${s} is itself a rollback` };
      // Refused, not skipped: reversing twice would make the manifest claim two
      // returns from one departure.
      if (alreadyReversed.has(s)) return { status: "refused", reason: `sequence ${s} is already reversed` };
      targets.push(found);
    }
  }

  if (targets.length === 0) return { status: "refused", reason: "nothing to roll back" };

  const removals: Array<{ abs: string; rel: string }> = [];
  const kept: string[] = [];
  const pending: Array<Omit<AdoptionEntry, "sequence" | "prev_digest">> = [];

  // Newest first, so a lineage unwinds in reverse order of how it was built.
  for (const target of [...targets].sort((a, b) => b.sequence - a.sequence)) {
    // S3's cross-entry proof: a `rolled_back` entry must start where the target
    // LANDED and finish on the target's SOURCE identity — same id, same bytes, in
    // both directions. A removal (`to === null`) has nothing to roll back to, and
    // the validator says so; refuse rather than emit an entry it will reject.
    if (target.to === null) {
      return {
        status: "refused",
        reason: `sequence ${target.sequence} is a removal with no successor — there is nothing to roll back to`,
      };
    }

    // CODEX #2: removal was driven by hash equality alone, which proves the file is
    // UNCHANGED, not that the migration CREATED it. A `substitute` writes nothing —
    // it maps a legacy id onto a definition the operator already authored — so
    // rolling one back deleted that hand-authored file. Only `migrated` entries
    // (adopt_as_is / refine) ever created a file, so only they may remove one.
    if (target.reason === "migrated") {
      const abs = path.join(projRoot, target.to.relative_path);
      const bytes = readRegularFile(abs);
      if (bytes !== null) {
        if (sha256Prefixed(bytes) === target.to.content_hash) {
          removals.push({ abs, rel: target.to.relative_path });
        } else {
          // Edited since adoption. LEFT IN PLACE and reported via `kept`, because
          // destroying hand-edited work is never the right way to undo a copy — and
          // R11 says a rollback must not destroy evidence.
          kept.push(target.to.relative_path);
        }
      }
    } else {
      // rehomed / renamed / collapsed: the successor pre-dated the migration. The
      // manifest entry is reversed, the FILE is untouched, and it is reported so the
      // operator can see the rollback deliberately left something behind.
      kept.push(target.to.relative_path);
    }

    // Rebuild the ORIGINAL identity as a ref. Its `content_hash` must equal the
    // target's `from.content_hash`, so the shipped bytes are re-read and checked
    // rather than trusted: a shipped asset that changed underneath us means the
    // identity we would be restoring is not the one that was adopted away.
    const shippedAbs = target.from.historical_path;
    const shippedBytes = readRegularFile(shippedAbs);
    if (shippedBytes === null) {
      return {
        status: "refused",
        reason: `cannot restore ${target.kind} "${target.from.id}": its original source is unreadable at ${shippedAbs}`,
      };
    }
    if (
      target.from.content_hash !== null &&
      sha256Prefixed(shippedBytes) !== target.from.content_hash
    ) {
      return {
        status: "refused",
        reason: `cannot restore ${target.kind} "${target.from.id}": the original source bytes changed since adoption`,
      };
    }
    const shippedRel = toPosixRel(shippedAbs, pRoot);
    if (shippedRel === null) {
      return {
        status: "refused",
        reason: `original source for "${target.from.id}" is not under the given pluginRoot`,
      };
    }
    // NOTE on `relative_path`: the restored definition lives on the COMPATIBILITY
    // SURFACE, which is plugin-relative, while the field is documented as
    // project-relative. The contract has no third state — `to: null` means
    // `removed`, which a rollback is not — so the plugin-relative path is recorded
    // and `home` on the `from` side says which world each end belongs to. Flagged
    // rather than hidden: a future `restored` reason with its own locator would
    // express this without the overload.
    const restored = buildProjectDefinitionRef({
      projectId,
      // S3's landing proof is explicit: `entry.to.layer !== target.from.home` is a
      // rejection — a reversal must land in the LAYER it left, not merely the root.
      // Reading the layer off the target instead of hardcoding `plugin-shipped`
      // keeps the two in step by construction rather than by coincidence.
      layer: target.from.home,
      kind: target.kind,
      id: target.from.id,
      relativePath: shippedRel,
      bytes: shippedBytes,
      pluginRoot: pRoot,
      legacyId: target.from.id,
    });
    if (restored === null) {
      return {
        status: "refused",
        reason: `could not rebuild the original identity for ${target.kind} "${target.from.id}"`,
      };
    }

    pending.push({
      kind: target.kind,
      from: {
        // The rollback DEPARTS from wherever the target LANDED, so both halves of
        // that placement are read off `target.to` rather than restated. S3's LIFO
        // unwind looks the era up under a root-and-layer-bearing identity, so a
        // restated constant that drifted from `target.to` would silently fail to
        // pop the era it names.
        project_id: target.to.project_id,
        id: target.to.id,
        historical_path: path.join(projRoot, target.to.relative_path),
        content_hash: target.to.content_hash,
        home: target.to.layer,
      },
      to: restored,
      reason: "rolled_back",
      detail: `${reasonNote} (reverses sequence ${target.sequence})`,
      reverses_sequence: target.sequence,
      adopted_at: adoptedAt,
      run_id: runId,
      authorized_by: authorizedBy,
    });
  }

  const chained = chainEntries(manifest.entries, pending);
  const next: AdoptionManifestV1 = {
    schema_version: ADOPTION_MANIFEST_SCHEMA,
    project_id: projectId,
    entries: chained,
  };
  const validated = validateAdoptionManifestV1(next);
  if (validated === null) {
    return { status: "refused", reason: "the rolled-back manifest failed guild.adoption_manifest.v1 validation" };
  }
  const digest = manifestDigestOf(validated);
  if (digest === null) return { status: "refused", reason: "could not compute the manifest commitment" };

  const restoredIds = [...new Set(targets.map((t) => t.from.id))].sort();

  // CODEX round 2, same class as the write path: a DELETE that escapes the project
  // is worse than a write that does. Containment is proven before anything is
  // unlinked, and an escaping path aborts the whole rollback rather than being
  // skipped — a rollback that silently declines to undo part of itself would leave
  // the manifest claiming a reversal that did not happen.
  for (const r of removals) {
    const escape = escapesProjectRoot(r.abs, projRoot);
    if (escape !== null) {
      return { status: "refused", reason: `refusing to remove ${r.rel}: ${escape}` };
    }
  }

  // ── The mutation phase ──
  //
  // CODEX round 3 found TWO defects here, both the partial-application class that
  // `applyAdoptionPlan` was already fixed for but this path was not:
  //
  //   (a) THE MANIFEST WRITE COULD THROW. With a read-only manifest the EACCES
  //       escaped a function documented as never throwing — and by then the
  //       adopted copy had ALREADY been deleted, so the project was left with the
  //       file gone and no record that the reversal happened. Silent, and the
  //       worst possible ordering.
  //   (b) `removed` LIED. With a read-only parent directory `fs.rmSync` threw, the
  //       catch swallowed it, and the outcome still reported
  //       `removed: [".guild/agents/qa.md"]` while the file was still on disk.
  //       A report that claims a deletion that did not happen is worse than the
  //       failed deletion.
  //
  // THE MANIFEST IS WRITTEN FIRST, and a failure there means nothing was touched:
  // the manifest is the append-only record of truth, so if it cannot be written
  // the rollback did not happen. Removals follow, each VERIFIED, and any that
  // fails is REPORTED in `removal_failed` rather than swallowed — the reversal is
  // genuinely recorded, and the leftover file is the operator's to clear.
  const removed: string[] = [];
  const removalFailed: Array<{ path: string; reason: string }> = [];

  if (!dryRun) {
    const manifestAbs = path.join(projRoot, ADOPTION_MANIFEST_RELPATH);
    const priorManifestBytes = fs.readFileSync(manifestAbs);
    try {
      fs.mkdirSync(path.dirname(manifestAbs), { recursive: true });
      fs.writeFileSync(manifestAbs, `${JSON.stringify(validated, null, 2)}\n`, "utf8");
      const receipt = commitAdoptionManifest(projRoot, validated, "migration.rollback");
      if (receipt === null || receipt.durable !== true || receipt.disposition !== "succeeded") {
        fs.writeFileSync(manifestAbs, priorManifestBytes);
        return {
          status: "refused",
          reason: `rollback manifest commitment was not durable${receipt?.failure ? `: ${receipt.failure.message}` : ""}; nothing was removed`,
        };
      }
    } catch (err) {
      try { fs.writeFileSync(manifestAbs, priorManifestBytes); } catch { /* reported below */ }
      return {
        status: "refused",
        reason: `could not write ${ADOPTION_MANIFEST_RELPATH} (${(err as Error).message}); nothing was removed`,
      };
    }

    for (const r of removals) {
      try {
        fs.rmSync(r.abs);
        // Verified, not assumed: `rmSync` can succeed against a path that is then
        // re-created, and on some filesystems a failure is not an exception.
        if (fs.existsSync(r.abs)) {
          removalFailed.push({ path: r.rel, reason: "still present after removal" });
          continue;
        }
        removed.push(r.rel);
        // A skill's directory is only removed when the removal emptied it.
        const dir = path.dirname(r.abs);
        if (dir !== projRoot && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
      } catch (err) {
        // A file that vanished on its own is already in the state the rollback
        // wanted, and counts as removed. Anything else is a real failure and is
        // NAMED — never swallowed into a success report.
        if (!fs.existsSync(r.abs)) removed.push(r.rel);
        else removalFailed.push({ path: r.rel, reason: (err as Error).message });
      }
    }
  } else {
    // A dry run reports what it WOULD remove, without claiming it happened.
    removed.push(...removals.map((r) => r.rel));
  }

  return {
    status: "rolled_back",
    removed: Object.freeze(removed.sort()),
    removal_failed: Object.freeze(
      removalFailed.map((f) => `${f.path}: ${f.reason}`).sort(),
    ),
    kept_local_edits: Object.freeze([...kept].sort()),
    restored_ids: Object.freeze(restoredIds),
    entries_appended: pending.length,
    manifest_digest: digest,
  };
}
