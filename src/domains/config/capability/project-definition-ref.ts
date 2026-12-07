/**
 * src/domains/config/capability/project-definition-ref.ts
 *
 * Capability localization — `guild.project_definition_ref.v1`: the LOCATOR /
 * TRANSPORT envelope for a project-local agent definition plus its pinned skill
 * bundle.
 *
 * ┌───────────────────────────────────────────────────────────────────────────┐
 * │ IDENTITY IS ANSWERED BY `specialist-identity.ts` AND ONLY BY IT.          │
 * │ This file LOCATES BYTES and CARRIES identity hashes AS DATA; it never     │
 * │ recomputes or redefines identity.                                         │
 * └───────────────────────────────────────────────────────────────────────────┘
 *
 * WHY THIS IS NOT A SECOND IDENTITY SCHEMA (decision cap-loc-D05)
 *
 * `guild.specialist_profile.v1` (specialist-identity.ts) answers "WHAT is this
 * role, semantically, and which type is it derived from". It carries `profile_id`,
 * `version`, `derived_from`, `project_instructions`, `local_skill_refs[]`, and its
 * hash is taken over the CANONICAL JSON OF THE OBJECT.
 *
 * THIS file answers a different question: "WHERE do the exact bytes live relative
 * to this project root, at which commit, and which skill bundle rides with them".
 * Its `content_hash` is taken over the FILE BYTES.
 *
 * Field-by-field the two schemas share NOTHING. The collision the gap audit (E1)
 * feared was a NAMING collision, not a schema collision — dissolved by naming this
 * envelope for what it is.
 *
 * THE BINDING IDIOM
 *
 * `specialist_profile_hash` / `specialist_type_hash` are carried as OPAQUE DATA,
 * exactly like `SpecialistTypeBinding` in specialist-identity.ts ("Data — never
 * recomputed"). This module deliberately imports NO hashing from that file: a
 * validator that recomputed an identity hash would make this a second identity
 * model. There is a conformance assertion (A2.5) that greps this file for
 * `hashSpecialistProfile` / `hashSpecialistType` and requires ZERO hits.
 *
 * THE RECEIPT CHAIN THIS COMPLETES
 *
 *   specialist_type.v2 --hash--> specialist_profile.v1 --hash--> THIS --hash--> bytes
 *                                        \_____ agent_instance.v1 (per attempt) __/
 *
 * `guild.agent_instance.v1` (task-cell-backend.ts) already carries both identity
 * hashes. Adding `content_hash` + `source_commit` extends the chain to the exact
 * bytes — what worktree safety (R10) and historical replay (R11) require and what
 * NEITHER schema alone provides.
 *
 * OWNERSHIP (cap-loc-D05)
 *   - ARTIFACT service RESOLVES: path → bytes → verify hash → assemble bundle → receipt.
 *   - CAPABILITY service DECIDES: which role/skill, approval, adoption manifest, resolver mode.
 *   - The neutral core sees a typed request and a typed outcome and imports NEITHER.
 *
 * A resolution failure is a TYPED TRANSPORT OUTCOME (`invalid_request` /
 * `capability_absent` from the frozen EXECUTION_REASON_CODES), never a policy
 * decision — policy denial belongs to the core (BR-04).
 *
 * CONTRACT: pure types + fail-closed validators. No I/O, no clock, NEVER throws.
 * Byte reading and hash verification live in the artifact service, not here.
 *
 * C5 DUAL-HOME: this file is mirrored at
 * src/modules/dispatch/resources/scripts/lib/core/contracts/project-definition-ref.ts.
 * Both homes change in ONE commit + `sync:module-resources`; a single-home edit
 * silently reverts.
 */

import { GUILD_DIR_NAME } from "../../state";
import { types as nodeTypes } from "util";

// ── Frozen schema string ─────────────────────────────────────────────────────

export const PROJECT_DEFINITION_REF_SCHEMA = "guild.project_definition_ref.v1" as const;

/** The closed `kind` set. An agent definition or a skill body — nothing else. */
export const DEFINITION_KINDS = Object.freeze(["agent", "skill"] as const);
export type DefinitionKind = (typeof DEFINITION_KINDS)[number];

const DEFINITION_KIND_SET: ReadonlySet<string> = new Set<string>(DEFINITION_KINDS);

/**
 * THE OWNING LAYER — which tier of the workspace holds these bytes.
 *
 * Added by the two-contract amendment (task #27, second half). S3's identity gained
 * the project ROOT and that closed cross-project conflation, but it could not see a
 * move WITHIN a root — and `<dot-claude-agents>/<role>.md → .guild/agents/<role>.md` is
 * exactly cap-loc-D09's own shape, the ordinary reason this manifest exists. With
 * only the root in identity, that move has identical identities on both sides, so it
 * was refused as a self-adoption: a legitimate history rejected.
 *
 * THIS VOCABULARY LIVES HERE, in the LOCATOR contract, and S3 re-exports it. S3
 * already imports this file, so defining it once is the only way the two ends of a
 * hop can be compared at all — `from.home` and `to.layer` are now the same four
 * values rather than two vocabularies that happen to overlap. That is the D4 lesson
 * applied before it can bite: two sites, one definition.
 *
 * IT IS DECLARED DATA, NOT DERIVED FROM `relative_path`, and deliberately so. `home`
 * has never been required to agree with `historical_path` on the S3 side, and
 * inventing a layer↔path consistency rule here would be a new rule of exactly the
 * kind this surface keeps getting wrong. KNOWN LIMITATION, stated rather than
 * discovered later: nothing stops a producer declaring `project-guild` for a path
 * under `.claude/`, and such a ref is self-inconsistent but valid.
 */
export const DEFINITION_LAYERS = Object.freeze([
  "plugin-shipped",
  "dot-claude-agents",
  "project-guild",
  "umbrella-guild",
] as const);
export type DefinitionLayer = (typeof DEFINITION_LAYERS)[number];

const DEFINITION_LAYER_SET: ReadonlySet<string> = new Set<string>(DEFINITION_LAYERS);

/**
 * Does a DECLARED layer agree with the path it claims to describe?
 *
 * THE LIMITATION I DOCUMENTED AS ACCEPTABLE WAS EXPLOITABLE. I wrote that `layer` is
 * declared data, not derived from the path, and recorded a self-inconsistent ref as
 * valid-but-odd rather than invent a consistency rule. It is not odd — it recreates
 * the WRONG-BYTES class the whole amendment existed to close:
 *
 *     1  A -> X   declared layer `project-guild`, path `<dot-claude-agents>/X.md`
 *     2  X (home project-guild, path .guild/agents/X.md) -> Y
 *     validates; resolving A returns Y on trail [1,2] instead of stopping at X.
 *
 * The two entries describe DIFFERENT files and chain anyway, because identity used
 * the declared layer while the path said something else. A declared component that
 * can contradict a derived one is not a component, it is a second opinion.
 *
 * DERIVING the layer outright was the other option and is NOT possible: `.guild/`
 * maps to `project-guild` OR `umbrella-guild` depending on which root, and the path
 * alone cannot say which. So the declaration stays and is VALIDATED against what the
 * path can actually prove — many-to-one, refusing only genuine disagreement.
 *
 * Deliberately NOT a prefix test: this is used for S2's project-RELATIVE paths and
 * for S3's ABSOLUTE `historical_path` (`/Users/…/<dot-claude-agents>/x.md`), so it asks
 * which marker SEGMENT the path contains. ONE function serves both sides, because
 * two copies of an identity rule is precisely how D4 happened.
 *
 * A path containing BOTH markers is refused: it proves nothing, and fail-closed is
 * the house rule.
 */
export function layerAgreesWithPath(layer: string, path: string): boolean {
  const segments = path.split("/");
  const hasClaude = segments.includes(".claude");
  const hasGuild = segments.includes(GUILD_DIR_NAME);
  if (hasClaude && hasGuild) return false; // both markers — proves nothing, fail closed
  if (hasClaude) return layer === "dot-claude-agents";
  if (hasGuild) return layer === "project-guild" || layer === "umbrella-guild";
  // NO MARKER ⇒ NO CONSTRAINT, and this is the difference between validating a
  // declaration and inventing one. A first draft forced the unmarked case to
  // `plugin-shipped`; that refuses paths the marker cannot speak to, which is a rule
  // I would have made up rather than a disagreement I detected. The exploit is a
  // CONTRADICTION between two statements about one file, so only a contradiction is
  // refused. An unmarked path makes no claim to contradict.
  return true;
}

// ── Shapes ───────────────────────────────────────────────────────────────────

/**
 * One pinned skill riding with a definition. Byte-bound like its parent: the
 * bundle a transport carries is exactly these bytes or the dispatch is refused.
 */
export interface PinnedSkillRef {
  /** Skill name (the `.guild/skills/<id>/` directory name). */
  id: string;
  /** ALWAYS project-root-relative. */
  relative_path: string;
  /** `sha256:<64 lowercase hex>` over the FILE BYTES. */
  content_hash: string;
}

/**
 * `guild.project_definition_ref.v1` — a locator + integrity envelope.
 *
 * Note what is ABSENT and deliberately so: no role, no tier, no tool scope, no
 * instructions. Those are identity/semantic questions and belong to
 * `specialist_profile.v1`. Adding any of them here would recreate the collision
 * this design exists to avoid.
 */
export interface ProjectDefinitionRefV1 {
  schema_version: typeof PROJECT_DEFINITION_REF_SCHEMA;

  /** Which project root `relative_path` resolves against (e.g. "plugin"). */
  project_id: string;
  /**
   * Which owning LAYER holds these bytes. Pairs with `LegacyLocator.home` so a hop's
   * two ends are comparable, and completes the location half of identity: the root
   * says WHICH PROJECT, this says WHICH TIER OF IT.
   */
  layer: DefinitionLayer;
  kind: DefinitionKind;
  /** Role slug or skill name. For `kind:"agent"` this matches SpecialistProfileV1.profile_id. */
  id: string;

  /**
   * ALWAYS project-root-relative (e.g. `.guild/agents/plugin-runtime-architect.md`).
   * An absolute path is INVALID — that is the R10 worktree-safety fix. Note that
   * `Specialist.definition?` in team-backend.ts is ALREADY documented as
   * project-root-relative; the absolute paths the audit found (C2) are in CONTEXT
   * BUNDLE PROMPT TEXT, which this envelope exists to replace.
   */
  relative_path: string;

  /** `sha256:<64 lowercase hex>` over the FILE BYTES — never over the parsed object. */
  content_hash: string;

  /** Commit the bytes were read at, or null outside a git tree. */
  source_commit: string | null;

  // ── Identity binding: DATA, never recomputed here ──

  /** `hashSpecialistProfile(profile)`. NULL for `kind:"skill"`. */
  specialist_profile_hash: string | null;
  /** `profile.derived_from.type_hash`. NULL for `kind:"skill"`. */
  specialist_type_hash: string | null;

  /** Pinned skill bundle. MAY be empty. */
  skills: PinnedSkillRef[];
}

// ── Hardening primitives ─────────────────────────────────────────────────────
// Re-declared rather than imported, to keep core/contracts/ import-free of each
// other (the same reason specialist-identity.ts re-declares them). Behaviour is
// intentionally identical; see that file for the full rationale on each.

/** Plain JSON-shaped data object: non-null, non-array, prototype Object.prototype|null, not a Proxy. */
function isPlainDataObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  if (nodeTypes.isProxy(v)) return false; // a Proxy can lie on every trap → reject outright
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/** Own DATA value read through its own-property DESCRIPTOR — never fires a getter. */
function ownDataProp(
  o: object,
  key: string
): { kind: "absent" } | { kind: "accessor" } | { kind: "data"; value: unknown } {
  const desc = Object.getOwnPropertyDescriptor(o, key);
  if (!desc) return { kind: "absent" };
  if (!("value" in desc)) return { kind: "accessor" };
  return { kind: "data", value: desc.value };
}

/** Exactly the closed key set — no extras, no symbols. */
function hasExactKeys(o: Record<string, unknown>, keys: readonly string[]): boolean {
  if (Object.getOwnPropertySymbols(o).length > 0) return false;
  const own = Object.getOwnPropertyNames(o);
  if (own.length !== keys.length) return false;
  for (const k of keys) if (!own.includes(k)) return false;
  return true;
}

// ── Path + hash rules (the load-bearing validation) ──────────────────────────

/** `sha256:` + exactly 64 lowercase hex. */
/**
 * The COLLECTION bound on a pinned skill bundle — the containment ladder one rung
 * INSIDE the envelope.
 *
 * Every scalar here is shape-checked, and S3 bounds its `entries[]`, but `skills[]`
 * had no cap, so the outer bound was defeated one level down: a single ref carrying
 * 100,000 skills validated at ~15MB / 179ms, and S3 accepts 4096 entries. Per-item
 * validation without a count bound is not containment — it is containment-shaped.
 *
 * 256 is far above any real bundle (the whole plugin ships 111 skills; one
 * specialist pins a handful) and far below a denial-of-service quantity.
 */
export const MAX_SKILLS = 256;

/**
 * THE SCALAR BOUNDS — the rung BOUNDING COUNTS DOES NOT REACH (codex round 5, #6).
 *
 * `MAX_SKILLS` and S3's `MAX_ENTRIES` bound HOW MANY, and nothing here bounded HOW
 * BIG. Reproduced against the pristine tip: `project_id`, `id`, `relative_path`,
 * `source_commit` and both pinned-skill scalars each accepted an 8 MiB value, so a
 * ref with 256 skills whose ids were hundreds of MB validated — times 4,096 S3
 * entries. Per-item validation without a size bound is not containment; it is
 * containment-shaped, exactly as an uncapped array was one rung out.
 *
 * Every string field of this envelope is registered against one of these, and
 * `project-definition-ref` conformance tests assert that registration is TOTAL —
 * a new field added to `REF_KEYS` or `PINNED_SKILL_KEYS` without a bound is a red
 * build, not a silent hole. That is the only way this rung stops being re-missed;
 * it has now been missed twice.
 *
 * THE COMPOSED CEILING, computed once so nobody has to re-derive it, and stated in
 * the units it is actually measured in. THE BOUNDS IN THIS FILE ARE UTF-8 BYTES
 * (`isBoundedScalar` uses `Buffer.byteLength`). A pinned skill is ≤ ~1.2 KiB
 * (id + path + hash); a ref is ≤ ~1.6 KiB + 256 × 1.2 KiB ≈ 314 KiB.
 *
 * S3's OWN scalars are a different measure and are NOT changed here: `isCleanScalar`
 * in `adoption-manifest.ts` bounds UTF-16 CODE UNITS, so its `detail` (2,048) can
 * reach ~6 KiB of UTF-8 and its `historical_path` (1,024) ~3 KiB. An S3 entry is
 * therefore ≤ ~10 KiB + one ref ≈ 324 KiB, and 4,096 entries ≈ 1.3 GiB.
 *
 * That is a CEILING ON ACCEPTED PAYLOAD, reachable only by a caller who has already
 * materialised 1.3 GiB of parsed JSON — the validator adds no amplification on top.
 * Tightening it further is a `MAX_SKILLS` / `MAX_ENTRIES` decision, not a per-scalar
 * one, and is deliberately not taken here: both counts are frozen contract surface.
 * Converting S3's scalars to bytes is likewise left alone — `detail` is free text
 * where non-ASCII is legitimate, and narrowing it is a contract change, not a fix.
 */
export const MAX_PROJECT_ID = 128;
/** Role slug or skill name — the same budget S3 gives a legacy id. */
export const MAX_DEFINITION_ID = 128;
/**
 * RATIONALE CORRECTED (codex round 1 on this fix, #5). This said "matches S3's
 * `MAX_PATH`, so one path cannot be legal on one side and not the other" — which is
 * not a thing equal caps can achieve here. S3's `historical_path` is ABSOLUTE and
 * this field is RELATIVE; they are DIFFERENT fields describing different strings,
 * and an absolute spelling of the same file is necessarily longer. Equal numbers
 * never made them consistent.
 *
 * The cap stands on this file's own stated policy instead: "deliberately stricter
 * than the filesystem — the envelope is a CONTRACT". This locates a definition
 * inside a project root (`.guild/agents/<slug>.md`), not an arbitrary deep tree, so
 * 1024 is far above any real value while bounding the byte budget the composed
 * ceiling below multiplies. It is a policy number, not a derived one, and a deep
 * monorepo path beyond it is knowingly unrepresentable.
 */
export const MAX_RELATIVE_PATH = 1024;
/**
 * DEAD BOUND. Not consulted by the validator, and `source_commit` is not a
 * commit-ish: it is an OBJECT NAME, 7-64 lowercase hex, per the hex-only ruling.
 * `SOURCE_COMMIT_RE` below bounds the length as a side effect of bounding the
 * SHAPE, so nothing needs a byte cap.
 *
 * READ THE RULING, NOT THIS CONSTANT. The rule and its reason live at
 * `SOURCE_COMMIT_RE` and at the `source_commit` branch of
 * `validateProjectDefinitionRefV1`; the inverted tests
 * (`adoption-manifest-open-defects.test.ts`, "a movable name cannot pin bytes")
 * are what enforce it.
 *
 * HISTORY, kept because it records why the number is 512 and not 128, and stated
 * in the PAST TENSE on purpose. While the field still accepted a symbolic ref, the
 * bound was 128, and that rejected the documented input (codex round 1, #4): a real
 * `git describe --tags --long` over a 126-character tag is 137 characters —
 * `<tag>-<n>-g<abbrev>` — so the bound refused a value the field's own doc then
 * promised to accept. A bound that rejects its documented input is a defect in the
 * bound, so it was raised to 512. The hex-only ruling later removed the input class
 * that reasoning was about; 512 survives only as the outer limit a future
 * symbolic-ref field — a DIFFERENT field, if one is ever added — would inherit.
 *
 * The two-block form this replaced put that history FIRST, in the present tense
 * ("A commit-ish: a sha, a tag, a `git describe` string"), with the supersession
 * below it. A reader grepping for the rule hit the superseded sentence and read a
 * declaration as the constraint — which is the exact failure class this contract
 * exists to close, so it does not get to live in this contract's own comments.
 */
export const MAX_SOURCE_COMMIT = 512;

/**
 * An OBJECT NAME: 7-64 lowercase hex. Lower bound is git's minimum useful
 * abbreviation; upper bound admits a full sha256 object name, so this does not
 * become the thing that breaks when git finishes moving off sha1.
 *
 * The shape IS the bound — nothing 65 characters long is an object name — which is
 * why no separate length check follows it.
 */
const SOURCE_COMMIT_RE = /^[0-9a-f]{7,64}$/;

/**
 * Rule 6's universal shape gate, spelled exactly as `adoption-manifest.ts` spells
 * it — C0, C1, and the Unicode line separators. An id, path, or commit NEVER
 * contains one; a smuggled body always does. The two contracts share a field
 * (`relative_path` is carried verbatim into S3's traversal), so a character legal
 * here and illegal there would be an alias hole between them.
 */
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

/**
 * A bounded, control-free, non-empty scalar. The bound is in UTF-8 BYTES.
 *
 * `string.length` IS UTF-16 CODE UNITS, NOT BYTES (codex round 3, #4). The first
 * version of these bounds used it while the surrounding documentation promised byte
 * limits and a byte ceiling: a 1,023-code-unit path of `é` was accepted at 2,041
 * UTF-8 bytes, so every figure derived from the caps understated the real payload by
 * up to 3x. Either the check or the claim had to change; the claim was the useful
 * one, so the check moved to `Buffer.byteLength`.
 *
 * For the ASCII values these fields actually hold — token ids, `.guild/...` paths,
 * shas and tags — the two measures are identical, so nothing legitimate narrows.
 */
function isBoundedScalar(v: unknown, max: number): v is string {
  if (typeof v !== "string" || v.length === 0) return false;
  if (CONTROL_RE.test(v)) return false;
  return Buffer.byteLength(v, "utf8") <= max;
}

/**
 * An IDENTITY token — spelled exactly as `adoption-manifest.ts` spells `TOKEN_RE`.
 *
 * BOUNDING WITHOUT SHAPE-CHECKING WAS HALF OF RULE 6 (codex round 1 on this fix,
 * #3). `id: "../outside"` and a pinned skill `id: "../../secret"` both validated:
 * these fields are documented as a role slug and a `.guild/skills/<id>/` directory
 * name, and a path-shaped value masquerades as a locator.
 *
 * The sharper consequence is a SEAM DEFECT. S3's legacy locator and its query both
 * require this shape, so a path-shaped S2 id could be a destination once and then
 * never legally become a later `from` identity — one identity, legal on one side of
 * the adoption manifest and illegal on the other. That is exactly the disagreement
 * D4 removed inside S3, reappearing across the S2/S3 boundary.
 *
 * NOT applied to `source_commit` — because that field is STRICTER, not looser.
 * It takes `SOURCE_COMMIT_RE` (7-64 lowercase hex), which this token rule would
 * only ever widen, so applying it here would be redundant at best.
 *
 * THE EARLIER VERSION OF THIS LINE SAID THE OPPOSITE and was load-bearingly wrong:
 * "a git ref legitimately contains `/` (`refs/tags/v2.5.0`), and over-tightening it
 * would be its own defect." That was true while the field accepted symbolic refs
 * and false the moment `SOURCE_COMMIT_RE` landed. The distinction it missed is the
 * whole ruling: the objection to `refs/tags/v2.5.0` is not that it is MALFORMED —
 * it is a perfectly well-formed ref — but that it is MOVABLE, and a field whose job
 * is to pin bytes cannot accept a name that denotes different bytes tomorrow. A ref
 * grammar is the right shape for a ref field and the wrong shape for a commit field.
 */
const IDENTITY_TOKEN_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** A bounded, control-free, TOKEN-shaped identity. */
function isIdentityToken(v: unknown, max: number): v is string {
  return isBoundedScalar(v, max) && IDENTITY_TOKEN_RE.test(v);
}

/** The canonical skill-body filename, in both the project and plugin layouts. */
const SKILL_BODY_FILENAME = "SKILL.md";

// THE REF-NAME DENYLIST IS GONE, and the reason it went is worth keeping.
//
// It encoded `git check-ref-format` as a denylist, after a first attempt at an
// allowlist grammar was wrong in BOTH directions (codex round 6, #2) — it rejected
// the real tags `refs/tags/release@2026` and `refs/tags/release-v1` while accepting
// the invalid `refs/tags/release..v1`, `refs//tags/v1`, `refs/tags/v1.lock`,
// `refs/tags/v1/` and `refs/tags/.hidden`. Replacing that guess with git's own rule
// was the right correction TO THE GRAMMAR.
//
// The grammar was never the question. `source_commit` pins BYTES, and no ref grammar
// however faithful can make a movable name immutable — a validator that admits
// `main` is correct about git and wrong about this field. Object names are hex, so
// the entire denylist became unreachable the moment SOURCE_COMMIT_RE landed, and a
// dead denylist reads as a rule someone still relies on.

const CONTENT_HASH_RE = /^sha256:[0-9a-f]{64}$/;

export function isValidContentHash(v: unknown): v is string {
  return typeof v === "string" && CONTENT_HASH_RE.test(v);
}

/**
 * A project-root-relative path that cannot escape the root.
 *
 * Rejects, fail-closed:
 *   - absolute POSIX paths (`/…`) — the R10 fix;
 *   - Windows drive/UNC absolutes (`C:\…`, `\\server\…`);
 *   - any `..` segment (traversal), at any position;
 *   - a leading `./`, a trailing slash, an empty or `.`-only path;
 *   - empty segments (`a//b`), which normalize differently across readers;
 *   - a backslash anywhere — one separator convention only, so the string a
 *     validator checks is the string a resolver resolves;
 *   - NUL and other control characters.
 *
 * This is deliberately stricter than the filesystem: the envelope is a CONTRACT,
 * and a path that reads differently on two platforms is a hash-binding hazard.
 */
export function isProjectRelativePath(v: unknown): v is string {
  // BOUNDED FIRST (codex round 5, #6). Every rule below was a SHAPE rule, and a
  // shape rule says nothing about size: an 8 MiB path of legal segments validated.
  // The bound matches S3's `MAX_PATH`, so one path cannot be legal on one side of
  // the adoption manifest and illegal on the other.
  if (!isBoundedScalar(v, MAX_RELATIVE_PATH)) return false;
  if (v.includes("\\")) return false; // no backslashes — POSIX separators only
  if (v.startsWith("/")) return false; // absolute
  if (/^[A-Za-z]:/.test(v)) return false; // Windows drive absolute
  if (v.endsWith("/")) return false; // directory form is not a definition
  const segments = v.split("/");
  for (const seg of segments) {
    if (seg.length === 0) return false; // empty segment (leading, trailing, or doubled slash)
    if (seg === ".") return false; // no `.` or `./` prefix — one canonical spelling
    if (seg === "..") return false; // traversal
  }
  return true;
}

// ── Validators (fail-closed: typed | null, NEVER throw) ──────────────────────

const PINNED_SKILL_KEYS = ["id", "relative_path", "content_hash"] as const;

const REF_KEYS = [
  "schema_version",
  "project_id",
  "layer",
  "kind",
  "id",
  "relative_path",
  "content_hash",
  "source_commit",
  "specialist_profile_hash",
  "specialist_type_hash",
  "skills",
] as const;

function validatePinnedSkillRefInner(obj: unknown): PinnedSkillRef | null {
  if (!isPlainDataObject(obj)) return null;
  if (!hasExactKeys(obj, PINNED_SKILL_KEYS)) return null;

  const idProp = ownDataProp(obj, "id");
  const pathProp = ownDataProp(obj, "relative_path");
  const hashProp = ownDataProp(obj, "content_hash");
  if (idProp.kind !== "data" || pathProp.kind !== "data" || hashProp.kind !== "data") return null;

  if (!isIdentityToken(idProp.value, MAX_DEFINITION_ID)) return null;
  if (!isProjectRelativePath(pathProp.value)) return null;
  if (!isValidContentHash(hashProp.value)) return null;

  // THE DECLARED ID MUST NAME THE BYTES IT CLAIMS (codex round 2, #3).
  //
  // `id` is documented above as "the `.guild/skills/<id>/` directory name", but id
  // and path were validated INDEPENDENTLY, so this passed:
  //
  //   { id: "read-only-review",
  //     relative_path: ".guild/skills/deploy-production/SKILL.md", … }
  //
  // A consumer selecting `read-only-review` was handed the deploy skill's pinned
  // bytes under a trusted name. That is the same category as S3's removal
  // limitation: an invariant the documentation states and the validator did not
  // keep, which is worse than an undocumented one because it is what readers plan
  // against.
  //
  // The rule is the OWNING DIRECTORY, not a fixed prefix, so it holds for both real
  // layouts — a project's `.guild/skills/<id>/SKILL.md` and the plugin's tiered
  // `skills/<tier>/<id>/SKILL.md` — without this envelope having to know either.
  // A path with no directory to own the id cannot satisfy it, and is refused.
  // …AND IT MUST NAME A SKILL BODY (codex round 5, #2). Binding only the directory
  // left `id: "deploy-production"` at `.guild/skills/deploy-production/README.md`
  // valid: the hash verifies the README's bytes correctly while the consumer believes
  // it received the pinned skill DEFINITION. Owning-directory alone was half the
  // binding — the same instance-not-class shape as the round-4 tombstone. Both
  // layouts this contract documents end in the canonical body filename.
  //
  // AND THE ROOT (codex round 6, #1). `<id>/SKILL.md` alone still let
  // `docs/tdd/SKILL.md`, `.guild/agents/tdd/SKILL.md` and `tmp/tdd/SKILL.md` carry
  // arbitrary bytes under the trusted `tdd` identity. The binding is only a binding
  // when all THREE components are fixed — root, owning directory, body filename —
  // and I closed them one round at a time, which is the instance-not-class habit
  // this file keeps punishing.
  const segments = pathProp.value.split("/");
  if (segments.length < 2) return null;
  if (segments[segments.length - 1] !== SKILL_BODY_FILENAME) return null;
  if (segments[segments.length - 2] !== idProp.value) return null;
  // Exactly the two layouts this contract documents: a project's
  // `.guild/skills/<id>/SKILL.md` and the plugin's tiered `skills/<tier>/<id>/SKILL.md`.
  const underProjectSkills = segments[0] === GUILD_DIR_NAME && segments[1] === "skills";
  const underPluginSkills = segments[0] === "skills";
  if (!underProjectSkills && !underPluginSkills) return null;

  return {
    id: idProp.value,
    relative_path: pathProp.value,
    content_hash: hashProp.value,
  };
}

/**
 * Fail-closed validation of one `PinnedSkillRef`. Returns a FRESH object or NULL.
 * Never throws, never repairs.
 */
export function validatePinnedSkillRef(obj: unknown): PinnedSkillRef | null {
  try {
    return validatePinnedSkillRefInner(obj);
  } catch {
    return null;
  }
}

/**
 * Single-pass skill-array sanitizer. Validates AND copies in ONE read per index,
 * so there is no time-of-check/time-of-use gap (see specialist-identity.ts
 * `sanitizeStrArr` for the full reasoning — an accessor index that returns a valid
 * value on the first read and garbage on the second would otherwise validate yet
 * store the garbage).
 *
 * Also rejects DUPLICATE skill ids: a bundle naming one skill twice is ambiguous
 * about which bytes ride, and the transport must never guess.
 */
function sanitizeSkillArr(v: unknown): PinnedSkillRef[] | null {
  if (!Array.isArray(v)) return null;
  if (nodeTypes.isProxy(v)) return null;

  // CODEX-REVIEW FIX (adversarial round 1): the array's own PROTOTYPE must be
  // exactly `Array.prototype`. Without this, an array built on a polluted or
  // custom prototype is accepted and silently normalized into a clean one —
  // accept-and-repair, which this contract forbids. A subclassed or
  // prototype-poisoned array is a fail-closed reject.
  if (Object.getPrototypeOf(v) !== Array.prototype) return null;

  // `length` read EXACTLY ONCE through its own DATA descriptor — never `v.length`
  // in the loop guard (a Proxy could shrink it mid-loop to hide a later entry).
  const lenDesc = Object.getOwnPropertyDescriptor(v, "length");
  if (
    !lenDesc ||
    !("value" in lenDesc) ||
    typeof lenDesc.value !== "number" ||
    !Number.isInteger(lenDesc.value) ||
    lenDesc.value < 0
  ) {
    return null;
  }
  // THE COLLECTION BOUND, IN TWO PARTS THAT BOUND DIFFERENT THINGS.
  //
  // The `length` line was written first, then DELETED as redundant: a genuine JSON
  // array has exactly its indices plus `length`, so the own-key count bounds the
  // length too, and the anti-vacuity sweep showed nothing reddened without it. That
  // reasoning was sound about OUTCOMES and wrong about COST — which is exactly the
  // gap the sweep cannot see, since it only proves a guard changes an answer.
  //
  // Restored, ahead of the enumeration, because `getOwnPropertyNames` materialises
  // one string per own property BEFORE any cap is consulted. Measured on the
  // pristine tip, rejecting a dense array against a cap of 256:
  //
  //   250k → 112.8ms · 500k → 273.9ms · 1M → 541.0ms · 2M → 1392.4ms · 4M → 1909.9ms
  //
  // Linear in the INPUT. A rejection cost as much as an acceptance, which is what a
  // collection bound exists to prevent (codex round 5, #5).
  //
  // AND IT IS STILL OUTCOME-REDUNDANT — said plainly, because the deleted comment's
  // mistake was not its reasoning but its scope. Every oversized shape is rejected
  // without this line too: a dense one by the key count below, a sparse or partly
  // sparse one by the hole check in the index loop. Weakening this line reddens the
  // TIMING assertion and nothing else, and that is the whole point of keeping it.
  // A guard whose only observable effect is cost is still a guard; it just needs a
  // cost test, which is why D5's coverage is timed rather than behavioural.
  if (lenDesc.value > MAX_SKILLS) return null;
  // AFTER the cap: `getOwnPropertySymbols` is an enumeration like any other, and
  // running it first cost 131.1ms to reject an oversized array carrying 100,000
  // symbol keys where the same array without them cost ~0.5ms (codex round 4, #4).
  // Bounding one enumeration and leaving the other ahead of the bound is not a bound.
  if (Object.getOwnPropertySymbols(v).length > 0) return null;
  //
  // Counting KEYS as well is what bounds the rest: `length` alone does not bound the
  // WORK, because an array with `length: 1` can still carry a million NAMED own
  // properties that the scan below walks (an earlier codex round: the bound "does
  // not bound the property-validation work it claims to contain"). Names are
  // materialised ONCE here and reused. The residual — one `getOwnPropertyNames` over
  // properties the caller already allocated — is unavoidable without an early-exit
  // own-key enumerator, and cannot arise from `JSON.parse`, this contract's actual
  // input path.
  const ownNames = Object.getOwnPropertyNames(v);
  if (ownNames.length > MAX_SKILLS + 1) return null;

  // CODEX-REVIEW FIX (adversarial round 1): reject EXTRA own string keys. A
  // genuine JSON-parsed array has exactly the index keys plus `length`. An array
  // carrying `__proto__`, `constructor`, or any non-index own property is
  // smuggling data the index scan below would never see — and normalizing it away
  // is repair, not validation. Fail closed instead.
  for (const k of ownNames) {
    if (k === "length") continue;
    // Canonical array index: a non-negative integer whose string form round-trips
    // (rejects "01", "1.0", "-1", " 1", "1e2", and every non-index name).
    const n = Number(k);
    if (!Number.isInteger(n) || n < 0 || String(n) !== k) return null;
    if (n >= lenDesc.value) return null; // index beyond `length` — out-of-band data
  }

  const out: PinnedSkillRef[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lenDesc.value; i++) {
    const desc = Object.getOwnPropertyDescriptor(v, i);
    if (!desc || !("value" in desc)) return null; // hole or accessor → reject
    const skill = validatePinnedSkillRefInner(desc.value);
    if (skill === null) return null;
    if (seen.has(skill.id)) return null; // duplicate id ⇒ ambiguous bundle
    // TWO IDS ON ONE LOCATOR — the same ambiguity from the other side (codex round 2,
    // #3) — needs NO separate guard, and the one written here was DELETED rather than
    // shipped untested. Since `validatePinnedSkillRefInner` now requires each id to
    // name its own owning directory, two entries sharing an IDENTICAL `relative_path`
    // string share that directory and therefore share an id, which the line above
    // already rejects. The anti-vacuity sweep confirmed it: weakening the locator
    // check reddened nothing.
    //
    // THE CLAIM IS SCOPED TO EXACT STRINGS, and the first version of this comment
    // over-reached (codex round 3, #2). `id:"tdd"` at `skills/meta/tdd/SKILL.md` and
    // `id:"TDD"` at `skills/meta/TDD/SKILL.md` both validate and, on a
    // case-insensitive filesystem, name the same directory — two different ids owning
    // one real location. The deleted guard would not have caught that either, since it
    // compared strings too, so the deletion stands; what was wrong was calling the
    // dedup complete. It is complete at the STRING level, which is the level this
    // contract operates at by design (Rule 5 rejects alias spellings rather than
    // normalising them, and case-folding is normalisation).
    //
    // AND THE DELEGATION MUST BE STATED AS A REQUIREMENT, NOT AS A CONSEQUENCE (codex
    // round 4, #3). A previous version of this comment claimed a case alias "surfaces
    // as a hash mismatch" in the artifact service. It does NOT: on a case-insensitive
    // filesystem both spellings read the SAME inode, so both hashes verify and there
    // is no mismatch to catch. Hash verification proves the bytes match what the ref
    // declared, and nothing about whether two locators are one file. Deduplicating
    // RESOLVED locators (inode identity, symlink containment) is therefore an
    // obligation this envelope places ON the artifact service, not a property it
    // inherits from it.
    seen.add(skill.id);
    out.push(skill);
  }
  return out;
}

function validateProjectDefinitionRefV1Inner(obj: unknown): ProjectDefinitionRefV1 | null {
  if (!isPlainDataObject(obj)) return null;
  if (!hasExactKeys(obj, REF_KEYS)) return null;

  const schemaProp = ownDataProp(obj, "schema_version");
  if (schemaProp.kind !== "data" || schemaProp.value !== PROJECT_DEFINITION_REF_SCHEMA) return null;

  const projectProp = ownDataProp(obj, "project_id");
  const layerProp = ownDataProp(obj, "layer");
  const kindProp = ownDataProp(obj, "kind");
  const idProp = ownDataProp(obj, "id");
  const pathProp = ownDataProp(obj, "relative_path");
  const hashProp = ownDataProp(obj, "content_hash");
  const commitProp = ownDataProp(obj, "source_commit");
  const profileHashProp = ownDataProp(obj, "specialist_profile_hash");
  const typeHashProp = ownDataProp(obj, "specialist_type_hash");
  const skillsProp = ownDataProp(obj, "skills");

  // Each checked individually rather than in a loop: a loop over a heterogeneous
  // array does not narrow the individual consts, and narrowing is what keeps the
  // `.value` reads type-safe below.
  if (projectProp.kind !== "data") return null; // absent or accessor → reject
  if (layerProp.kind !== "data") return null;
  if (kindProp.kind !== "data") return null;
  if (idProp.kind !== "data") return null;
  if (pathProp.kind !== "data") return null;
  if (hashProp.kind !== "data") return null;
  if (commitProp.kind !== "data") return null;
  if (profileHashProp.kind !== "data") return null;
  if (typeHashProp.kind !== "data") return null;
  if (skillsProp.kind !== "data") return null;

  if (!isIdentityToken(projectProp.value, MAX_PROJECT_ID)) return null;
  if (typeof layerProp.value !== "string" || !DEFINITION_LAYER_SET.has(layerProp.value)) {
    return null;
  }
  if (typeof kindProp.value !== "string" || !DEFINITION_KIND_SET.has(kindProp.value)) return null;
  const kind = kindProp.value as DefinitionKind;
  if (!isIdentityToken(idProp.value, MAX_DEFINITION_ID)) return null;
  if (!isProjectRelativePath(pathProp.value)) return null;
  if (!isValidContentHash(hashProp.value)) return null;

  // `source_commit`: an OBJECT NAME or explicit null. `undefined` is NOT accepted —
  // an absent commit must be stated, not implied.
  //
  // HEX-ONLY, BY OPERATOR RULING during the eight-branch integration, REVERSING a
  // widening this file had made to git's own ref rules.
  //
  // The ruling is a correctness argument, not a preference: THIS FIELD EXISTS TO PIN
  // BYTES, and git's ref grammar admits branch and tag names, which are MUTABLE. A
  // ref-shaped `source_commit: "main"` satisfies a ref-rule validator today and
  // denotes different bytes tomorrow — the same declaration-versus-thing failure
  // class this contract exists to close, reintroduced in the one field whose whole
  // job is immutability. `refs/tags/v2.5.0` is the same hazard wearing a version
  // number: a tag is movable.
  //
  // WITHDRAWN REASONING, recorded rather than deleted, because it was not silly.
  // The widening argued that over-tightening this the way `id` was tightened would
  // be its own defect, since `refs/tags/v1` and `release-2.5.0-1-g02bcf9f` are
  // ordinary git spellings. True — but ordinary is not the bar. A `git describe`
  // output only pins bytes through its trailing `g<sha>`, and the honest way to
  // record one is a SEPARATE field with a name that says what it is, not a widened
  // commit field that accepts both the thing and a pointer to it.
  //
  // MIGRATION COST: NONE, and this was checked rather than assumed — no producer in
  // the tree emits a non-null `source_commit` for this contract
  // (`buildProjectDefinitionRef` writes `null`), and the one real commit producer,
  // build-release-candidate.ts, already resolves `rev-parse --verify HEAD^{commit}`
  // and asserts 40-hex before use. This is the "unconsumed contract, pay for the
  // honest shape now" argument the root amendment used, applied again.
  //
  // 7-64 hex: an abbreviated object name through a full sha256 one.
  if (commitProp.value !== null) {
    if (typeof commitProp.value !== "string") return null;
    if (!SOURCE_COMMIT_RE.test(commitProp.value)) return null;
  }

  // Identity hashes are raw sha256 hex (the shape hashSpecialistProfile emits —
  // NOT the "sha256:"-prefixed form this file uses for byte hashes). They are
  // carried verbatim as data; this module never computes or re-derives them.
  const isIdentityHash = (x: unknown): x is string =>
    typeof x === "string" && /^[0-9a-f]{64}$/.test(x);

  // kind:"agent" ⇒ BOTH identity hashes present. kind:"skill" ⇒ BOTH null.
  // A mixed state is invalid: a half-bound agent ref cannot complete the receipt
  // chain, and a skill ref carrying a profile hash is claiming an identity it has not got.
  if (kind === "agent") {
    if (!isIdentityHash(profileHashProp.value)) return null;
    if (!isIdentityHash(typeHashProp.value)) return null;
  } else {
    if (profileHashProp.value !== null) return null;
    if (typeHashProp.value !== null) return null;
  }

  // THE DECLARED LAYER MUST AGREE WITH THE PATH IT DESCRIBES. See
  // `layerAgreesWithPath`: without this the declaration is a second opinion, and a
  // ref declaring `project-guild` for a `<dot-claude-agents>/` path chains into another
  // definition's lineage and resolves to the WRONG BYTES.
  if (!layerAgreesWithPath(layerProp.value, pathProp.value as string)) return null;

  const skills = sanitizeSkillArr(skillsProp.value);
  if (skills === null) return null;

  return {
    schema_version: PROJECT_DEFINITION_REF_SCHEMA,
    project_id: projectProp.value,
    layer: layerProp.value as DefinitionLayer,
    kind,
    id: idProp.value,
    relative_path: pathProp.value,
    content_hash: hashProp.value,
    source_commit: commitProp.value as string | null,
    specialist_profile_hash: (kind === "agent" ? profileHashProp.value : null) as string | null,
    specialist_type_hash: (kind === "agent" ? typeHashProp.value : null) as string | null,
    skills,
  };
}

/**
 * Fail-closed validation of a `guild.project_definition_ref.v1`. Returns a FRESH,
 * sanitized ref or NULL — never throws, never repairs.
 *
 * Rejects: a non-plain object / wrong `schema_version`; any unknown or missing
 * top-level key (the shape is CLOSED) or any symbol key; an accessor field; an
 * absolute or traversing `relative_path`; a malformed `content_hash`; a
 * kind/identity-hash mismatch; a non-array, sparse, or duplicate-id `skills`.
 */
export function validateProjectDefinitionRefV1(obj: unknown): ProjectDefinitionRefV1 | null {
  try {
    return validateProjectDefinitionRefV1Inner(obj);
  } catch {
    return null; // NEVER throw: any exotic input maps to null.
  }
}

/**
 * Boolean shape check. Returns whether `value` COULD be validated — it does NOT
 * narrow, deliberately.
 *
 * CODEX-REVIEW FIX (adversarial round 1): this was a TypeScript type predicate
 * (`value is ProjectDefinitionRefV1`). That was unsound. The validator produces a
 * FRESH sanitized copy, but a type predicate narrows the CALLER'S ORIGINAL object
 * — so a caller would pass the check and then keep using the unsanitized input.
 * An alias holding a reference could mutate a field after the check, which is
 * exactly the time-of-check/time-of-use gap the single-pass sanitizers exist to
 * close. Narrowing the original silently re-opened it at the API boundary.
 *
 * USE `validateProjectDefinitionRefV1` AND CARRY ITS RETURN VALUE. The sanitized
 * copy is the only safe object; this predicate is for cheap "is this plausibly a
 * ref?" branching where the value is then re-validated, never for narrowing.
 */
export function isProjectDefinitionRefV1(value: unknown): boolean {
  return validateProjectDefinitionRefV1(value) !== null;
}

// ── Verification helper (pure — the artifact service supplies the bytes) ─────

/** Why a ref failed to verify. Maps 1:1 onto frozen EXECUTION_REASON_CODES. */
export const REF_VERIFICATION_FAILURES = Object.freeze([
  /** The ref itself is malformed → transport `invalid_request`. */
  "invalid_ref",
  /** Bytes were supplied but their hash does not match → transport `invalid_request`. */
  "hash_mismatch",
  /** The definition could not be read at `relative_path` → transport `capability_absent`. */
  "bytes_absent",
] as const);
export type RefVerificationFailure = (typeof REF_VERIFICATION_FAILURES)[number];

export interface RefVerification {
  ok: boolean;
  failure: RefVerificationFailure | null;
}

/**
 * Verify a ref against ALREADY-READ bytes' hash. PURE: the caller (artifact
 * service) does the I/O and the hashing; this decides.
 *
 * Fail-closed by construction — `actualContentHash === null` means "could not
 * read", which is `bytes_absent`, NEVER "assume fine". There is no third answer.
 *
 * @param ref               the candidate ref (validated here, so callers cannot skip it)
 * @param actualContentHash `sha256:<hex>` of the bytes actually read, or null if unreadable
 */
export function verifyRefAgainstBytes(
  ref: unknown,
  actualContentHash: string | null
): RefVerification {
  const valid = validateProjectDefinitionRefV1(ref);
  if (valid === null) return { ok: false, failure: "invalid_ref" };
  if (actualContentHash === null) return { ok: false, failure: "bytes_absent" };
  if (!isValidContentHash(actualContentHash)) return { ok: false, failure: "hash_mismatch" };
  if (actualContentHash !== valid.content_hash) return { ok: false, failure: "hash_mismatch" };
  return { ok: true, failure: null };
}
