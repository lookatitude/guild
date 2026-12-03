#!/usr/bin/env -S npx tsx
/**
 * scripts/check-channel-integrity.ts
 *
 * CHANNEL-INTEGRITY GATE — release-discipline channel ordering, mechanized.
 * (initiative cross-host-release-distribution, work item xhrd-wi-06 / G6.)
 *
 * THE RULE IT ENFORCES.
 * Branches ARE distribution channels — `main` = stable, `next` = beta — so a `next` whose
 * version trails `main`'s means BETA USERS ARE RUNNING OLDER CODE THAN STABLE.
 * That inverts the whole point of a beta channel and is invisible without a
 * check: every per-PR gate stays green while the channel silently rots.
 *
 * WHY IT WAS NEEDED.
 * The former sync-back clause was prose only. v2.3.2 merged to `main` on 2026-07-25; the sync-back
 * never happened. `next` sat at 2.3.1 while `main` shipped 2.3.2 and nothing
 * anywhere reported it. Prose does not enforce process — CI does.
 *
 * WHAT IT CHECKS.
 * Reads `.claude-plugin/plugin.json`'s `version` from both channel refs and
 * fails when next < main. `main` carries the bare `X.Y.Z` its `vX.Y.Z` tag
 * names; right after a release `next` shares that bare version only while its
 * tree still equals main's, until the dev-version bump PR reopens it as
 * `X.Y'.Z'-beta.N`. Releases cut before this model left `main` at the reviewed
 * `X.Y.Z-beta.N` candidate; the gate binds that legacy state to its tag and
 * proves next history contains main's exact release tree.
 *
 * PRERELEASE HANDLING — full SemVer §11 precedence, NOT a bare triple compare.
 * A naive "ignore the suffix" comparison produces a FALSE PASS on exactly the
 * case that matters: `main` at `2.3.2` with `next` at `2.3.2-rc1` would read as
 * "in sync" when SemVer says `2.3.2-rc1 < 2.3.2` — beta genuinely trailing
 * stable. So: equal triples ⇒ a version WITH a prerelease is LOWER than one
 * without; two prereleases compare identifier-by-identifier (numeric
 * identifiers numerically and below alphanumerics). `next` at `2.4.0-rc1` is
 * still correctly ahead of `main` at `2.3.2`.
 *
 * DETECTION, NOT PREVENTION — stated plainly so nobody over-trusts this mode.
 * The release workflow owns prevention: it verifies promotion and tags the
 * exact reviewed merge without rewriting either protected branch. This
 * ordinary channel mode detects debt left by an interrupted or manually
 * altered channel; it is not the publication authority by itself.
 *
 * NOT A WRITE-AUTHORITY CHECK. This gate observes channel versions; branch
 * protection and the release workflow constrain writes. This mode answers
 * exactly one question: is beta behind the published stable release or missing
 * the release-tree binding that makes the short-path exception safe?
 *
 * Usage:
 *   npx tsx scripts/check-channel-integrity.ts [--stable <ref>] [--beta <ref>] [--json]
 *   npx tsx scripts/check-channel-integrity.ts promotion --source-branch next \
 *       [--head <ref>] [--stable-ref <ref>] [--root <dir>] [--json]
 *
 * Exit: 0 ok (beta >= stable) · 2 gate failure (beta trails stable) · 1 IO/usage error.
 * Promotion mode keeps the same convention: 0 promotable · 2 gate refusal · 1 usage/IO.
 *
 * PROMOTION MODE — the direct next-to-main invariant.
 * `checkStablePromotion` requires the exact `next` source branch, a bare
 * X.Y.Z manifest strictly newer than stable, and a generated marketplace
 * manifest that agrees. Release evidence is not required; tests and build are
 * their own required workflows.
 *
 * Owned by tooling-engineer. Read-only: it runs `git show` and nothing else.
 */

import { execFileSync } from "node:child_process";

import { ensureStorageLayout } from "./lib/state/ensure-storage-layout";

export const MANIFEST_PATH = ".claude-plugin/plugin.json";
export const MARKETPLACE_PATH = ".claude-plugin/marketplace.json";

/** Schema identifiers for the optional release-evidence records (emit-release-conformance). */
export const RELEASE_PROMOTION_SCHEMA = "guild.release_promotion.v1";
export const RELEASE_CONFORMANCE_SCHEMA = "guild.release_conformance.v1";

/**
 * The frozen 31-scenario conformance contract, pinned by content hash.
 *
 * The canonical file lives in the umbrella workspace
 * (`.guild/artifacts/generated/multi-host-runtime-convergence/conformance-scenarios.v1.json`);
 * this gate binds to its BYTES, not its location, so a plugin-only checkout can
 * still verify that a conformance record names the exact frozen contract.
 */
export const FROZEN_SCENARIO_CONTRACT_SHA256 =
  "09d2b6f4c9d98245dd13da4f834fb193e1b21f76625471538e12533d70fa165e";
export const FROZEN_SCENARIO_CONTRACT_COUNT = 31;
/** Compatibility names retained for callers of the original channel gate. */
export const FROZEN_CONFORMANCE_SCENARIOS = FROZEN_SCENARIO_CONTRACT_COUNT;

/**
 * The complete frozen scenario set, in canonical contract order.
 *
 * FIC-74 requires a conformance record to NAME all 31 frozen scenario ids —
 * a count plus a hash alone can be asserted by a hand-authored record without
 * proving the canonical set. This tuple is pinned against the hash-verified
 * contract bytes by the focused suite; the gate requires exact ordered
 * equality with it.
 */
export const FROZEN_SCENARIO_CONTRACT_IDS: readonly string[] = Object.freeze([
  "MHRC-LIF-001",
  "MHRC-LIF-002",
  "MHRC-LIF-003",
  "MHRC-LIF-004",
  "MHRC-EVT-001",
  "MHRC-EVT-002",
  "MHRC-SUP-001",
  "MHRC-SUP-002",
  "MHRC-SUP-003",
  "MHRC-SUP-004",
  "MHRC-SUP-005",
  "MHRC-SUP-006",
  "MHRC-UNS-001",
  "MHRC-UNS-002",
  "MHRC-UNS-003",
  "MHRC-RCT-001",
  "MHRC-RCT-002",
  "MHRC-RCT-003",
  "MHRC-RCT-004",
  "MHRC-RCT-005",
  "MHRC-MOD-001",
  "MHRC-MOD-002",
  "MHRC-MOD-003",
  "MHRC-MOD-004",
  "MHRC-STR-001",
  "MHRC-STR-002",
  "MHRC-STR-003",
  "MHRC-STR-004",
  "MHRC-VER-001",
  "MHRC-VER-002",
  "MHRC-VER-003",
]);
/** Compatibility alias for the canonical frozen tuple. */
export const FROZEN_SCENARIO_IDS = FROZEN_SCENARIO_CONTRACT_IDS;

const BARE_CHANNEL_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const BETA_CHANNEL_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-beta\.(0|[1-9]\d*)$/;

export interface ParsedVersion {
  /** Raw MAJOR/MINOR/PATCH digit strings — compared without a precision ceiling. */
  core: [string, string, string];
  triple: [number, number, number];
  /** Dot-separated prerelease identifiers; empty ⇒ a full release. */
  prerelease: string[];
}

export interface ChannelState {
  ref: string;
  commit: string;
  version: string;
  core: [string, string, string];
  triple: [number, number, number];
  prerelease: string[];
}

export interface IntegrityResult {
  stable: ChannelState;
  beta: ChannelState;
  ok: boolean;
  reason: string;
}

/**
 * Parse "2.3.2" / "v2.3.2" / "2.4.0-rc1" into its triple + prerelease identifiers.
 *
 * The pattern is FULLY ANCHORED on purpose: an unanchored prefix match would
 * silently accept "2.3.2junk" as 2.3.2. Build metadata (`+sha`) is accepted and
 * discarded — SemVer §10 says it carries no precedence.
 */
const NUM_ID = "0|[1-9]\\d*";
const PRE_ID = `(?:${NUM_ID}|\\d*[A-Za-z-][0-9A-Za-z-]*)`;
const SEMVER_RE = new RegExp(
  `^v?(${NUM_ID})\\.(${NUM_ID})\\.(${NUM_ID})` +
    `(?:-(${PRE_ID}(?:\\.${PRE_ID})*))?` +
    `(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?$`
);

export function parseVersion(version: string): ParsedVersion {
  const m = SEMVER_RE.exec(version.trim());
  if (!m) throw new Error(`unparseable version "${version}" (want MAJOR.MINOR.PATCH[-prerelease][+build])`);
  return {
    core: [m[1], m[2], m[3]],
    triple: [Number(m[1]), Number(m[2]), Number(m[3])],
    prerelease: m[4] ? m[4].split(".") : [],
  };
}

/**
 * Compare two digit strings numerically with NO precision ceiling.
 *
 * `Number()` silently collapses values above 2^53 — `9007199254740992` and
 * `9007199254740993` compare EQUAL — which SemVer §11.4.1 forbids and which
 * would let the gate false-pass. Length-then-lexical is exact for arbitrary
 * precision and needs no BigInt.
 */
function cmpNumericString(a: string, b: string): number {
  const x = a.replace(/^0+(?=\d)/, "");
  const y = b.replace(/^0+(?=\d)/, "");
  if (x.length !== y.length) return x.length - y.length;
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Back-compat shim — the triple alone, for callers that only need MAJOR.MINOR.PATCH. */
export function parseTriple(version: string): [number, number, number] {
  return parseVersion(version).triple;
}

/** Returns <0 if a<b, 0 if equal, >0 if a>b. */
export function compareTriple(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

/**
 * SemVer §11 precedence, including the prerelease rules a bare triple compare
 * gets wrong:
 *   - equal triples: a version WITH a prerelease is LOWER than one without
 *     (2.3.2-rc1 < 2.3.2) — the false-PASS case this gate exists to catch;
 *   - two prereleases: compare identifiers left to right; numeric identifiers
 *     compare numerically and rank BELOW alphanumeric ones; a longer identifier
 *     list wins when all preceding identifiers are equal.
 *
 * Numeric comparison goes through cmpNumericString(), NOT Number(), so values
 * beyond 2^53 order correctly (§11.4.1 has no precision limit).
 */
export function compareVersions(a: ParsedVersion, b: ParsedVersion): number {
  for (let i = 0; i < 3; i++) {
    const t = cmpNumericString(a.core[i], b.core[i]);
    if (t !== 0) return t;
  }

  const aPre = a.prerelease;
  const bPre = b.prerelease;
  if (aPre.length === 0 && bPre.length === 0) return 0;
  if (aPre.length === 0) return 1; // a is a full release, b is a prerelease ⇒ a > b
  if (bPre.length === 0) return -1;

  for (let i = 0; i < Math.max(aPre.length, bPre.length); i++) {
    const x = aPre[i];
    const y = bPre[i];
    if (x === undefined) return -1; // fewer identifiers ⇒ lower precedence
    if (y === undefined) return 1;
    const xNum = /^\d+$/.test(x);
    const yNum = /^\d+$/.test(y);
    if (xNum && yNum) {
      const d = cmpNumericString(x, y);
      if (d !== 0) return d;
    } else if (xNum !== yNum) {
      return xNum ? -1 : 1; // numeric identifiers rank below alphanumeric
    } else if (x !== y) {
      return x < y ? -1 : 1; // ASCII ordering
    }
  }
  return 0;
}

/** Read the plugin version at a git ref. Injectable reader so the rail can test without a repo. */
export function versionAtRef(ref: string, read: (r: string) => string = gitShowManifest): string {
  const raw = read(ref);
  const parsed = JSON.parse(raw) as { version?: unknown };
  const v = parsed.version;
  if (typeof v !== "string" || v.length === 0) {
    throw new Error(`${ref}:${MANIFEST_PATH} has no usable "version" field`);
  }
  return v;
}

function gitShowManifest(ref: string): string {
  return execFileSync("git", ["show", `${ref}:${MANIFEST_PATH}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function gitResolveRef(ref: string): string {
  return execFileSync("git", ["rev-parse", "--verify", `${ref}^{commit}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function gitTreesEqual(stableCommit: string, betaCommit: string): boolean {
  try {
    const tree = (ref: string) =>
      execFileSync("git", ["rev-parse", "--verify", `${ref}^{tree}`], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    return tree(stableCommit) === tree(betaCommit);
  } catch {
    return false;
  }
}

function gitBetaContainsStableTree(stableCommit: string, betaCommit: string): boolean {
  try {
    const stableTree = execFileSync("git", ["rev-parse", "--verify", `${stableCommit}^{tree}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    const betaHistoryTrees = execFileSync("git", ["log", "--format=%T", betaCommit], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
      .split("\n")
      .filter(Boolean);
    return betaHistoryTrees.includes(stableTree);
  } catch {
    return false;
  }
}

export function checkChannelIntegrity(
  stableRef: string,
  betaRef: string,
  read: (r: string) => string = gitShowManifest,
  resolveRef: (r: string) => string = read === gitShowManifest ? gitResolveRef : (r) => r,
  betaContainsStableTree: (stableCommit: string, betaCommit: string) => boolean =
    read === gitShowManifest ? gitBetaContainsStableTree : (stableCommit, betaCommit) => stableCommit === betaCommit,
  treesEqual: (stableCommit: string, betaCommit: string) => boolean =
    read === gitShowManifest ? gitTreesEqual : (stableCommit, betaCommit) => stableCommit === betaCommit
): IntegrityResult {
  const sv = versionAtRef(stableRef, read);
  const bv = versionAtRef(betaRef, read);
  const sp = parseVersion(sv);
  const bp = parseVersion(bv);
  const stable: ChannelState = { ref: stableRef, commit: resolveRef(stableRef), version: sv, ...sp };
  const beta: ChannelState = { ref: betaRef, commit: resolveRef(betaRef), version: bv, ...bp };
  const cmp = compareVersions(bp, sp);
  const coreCmp = compareVersions({ ...bp, prerelease: [] }, { ...sp, prerelease: [] });

  // Legacy short-path releases left main at the reviewed beta identifier with
  // the immutable vX.Y.Z tag as the stable identity. Bind that state to the
  // tag at main AND prove next history still contains the exact stable tree,
  // so a reset to older bytes cannot hide behind a reused candidate version.
  if (BETA_CHANNEL_VERSION.test(sv)) {
    const publishedVersion = sp.core.join(".");
    const stableTag = `refs/tags/v${publishedVersion}`;
    let taggedCommit: string;
    try {
      taggedCommit = resolveRef(stableTag);
    } catch {
      return { stable, beta, ok: false, reason: `stable candidate ${sv} has no published ${stableTag} tag.` };
    }
    if (taggedCommit !== stable.commit) {
      return {
        stable,
        beta,
        ok: false,
        reason: `${stableTag} resolves to ${taggedCommit}, not stable commit ${stable.commit}.`,
      };
    }
    const bareCandidate = BARE_CHANNEL_VERSION.test(bv) && coreCmp > 0;
    if (!BETA_CHANNEL_VERSION.test(bv) && !bareCandidate) {
      return {
        stable,
        beta,
        ok: false,
        reason: `next must use MAJOR.MINOR.PATCH-beta.N or a newer bare release candidate after a short-path release; found ${bv}.`,
      };
    }
    if (!betaContainsStableTree(stable.commit, beta.commit)) {
      return {
        stable,
        beta,
        ok: false,
        reason: `beta history at ${beta.commit} does not contain the exact stable release tree from ${stable.commit}.`,
      };
    }
    if (coreCmp < 0 || (coreCmp === 0 && cmp < 0)) {
      return {
        stable,
        beta,
        ok: false,
        reason: `beta channel (${betaRef}) is at ${bv} while published stable v${publishedVersion} came from ${sv} — beta users are running OLDER code than stable.`,
      };
    }
    return {
      stable,
      beta,
      ok: true,
      reason: sv === bv
        ? `both channels carry reviewed release candidate ${sv}; published stable v${publishedVersion} is bound to main and next contains the same release tree.`
        : `beta (${bv}) is ahead of published stable v${publishedVersion} and its history contains the exact stable release tree.`,
    };
  }

  if (!BARE_CHANNEL_VERSION.test(sv)) {
    return { stable, beta, ok: false, reason: `stable channel (${stableRef}) must use exact MAJOR.MINOR.PATCH; found ${sv}.` };
  }
  if (stable.commit === beta.commit) {
    return sv === bv
      ? { stable, beta, ok: true, reason: `both channels at ${bv} on the same commit — in sync at a quiescent release point.` }
      : { stable, beta, ok: false, reason: `the same commit reports different channel versions (${sv} vs ${bv}).` };
  }
  if (cmp === 0) {
    // Post-release point: main is the merge commit of the reviewed next head,
    // so both carry bare X.Y.Z with identical trees until the dev-version bump.
    const stableTag = `refs/tags/v${sv}`;
    let taggedCommit: string | null;
    try {
      taggedCommit = resolveRef(stableTag);
    } catch {
      taggedCommit = null;
    }
    if (taggedCommit === stable.commit && treesEqual(stable.commit, beta.commit)) {
      return {
        stable,
        beta,
        ok: true,
        reason: `both channels carry released ${sv} with the same tree; next awaits its dev-version bump.`,
      };
    }
    return {
      stable,
      beta,
      ok: false,
      reason: `diverged channels may not share bare version ${bv} unless main is published ${stableTag} and next's tree equals it; bump next to a newer MAJOR.MINOR.PATCH-beta.N.`,
    };
  }
  if (cmp < 0) {
    return {
      stable,
      beta,
      ok: false,
      reason: `beta channel (${betaRef}) is at ${bv} while stable (${stableRef}) is at ${sv} — beta users are running OLDER code than stable. The protected release transaction did not converge.`,
    };
  }
  if (BARE_CHANNEL_VERSION.test(bv)) {
    return { stable, beta, ok: true, reason: `next carries bare release candidate ${bv}, ahead of stable (${sv}).` };
  }
  if (!BETA_CHANNEL_VERSION.test(bv)) {
    return { stable, beta, ok: false, reason: `diverged next must use MAJOR.MINOR.PATCH-beta.N or a bare release candidate; found ${bv}.` };
  }
  if (coreCmp <= 0) {
    return { stable, beta, ok: false, reason: `next beta core ${bp.core.join(".")} must be newer than stable ${sp.core.join(".")}.` };
  }
  return { stable, beta, ok: true, reason: `beta (${bv}) is ahead of stable (${sv}) and identifies the divergent runtime.` };
}

export function main(argv: string[] = process.argv.slice(2)): number {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  if (argv[0] === "promotion") return promotionMain(argv.slice(1));
  let stableRef = "origin/main";
  let betaRef = "origin/next";
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--stable" && argv[i + 1] !== undefined) stableRef = argv[++i];
    else if (a.startsWith("--stable=")) stableRef = a.slice("--stable=".length);
    else if (a === "--beta" && argv[i + 1] !== undefined) betaRef = argv[++i];
    else if (a.startsWith("--beta=")) betaRef = a.slice("--beta=".length);
    else if (a === "--json") json = true;
    else {
      process.stderr.write(
        `unknown argument: ${a}\n` +
          "usage: check-channel-integrity.ts [--stable <ref>] [--beta <ref>] [--json]\n"
      );
      return 1;
    }
  }

  let result: IntegrityResult;
  try {
    result = checkChannelIntegrity(stableRef, betaRef);
  } catch (err) {
    process.stderr.write(
      `check-channel-integrity: ${String(err instanceof Error ? err.message : err)}\n` +
        `(fetch both refs first: git fetch origin main next)\n`
    );
    return 1;
  }

  if (json) {
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  }

  if (!result.ok) {
    process.stderr.write(`check-channel-integrity: GATE FAILURE — ${result.reason}\n`);
    process.stderr.write(
      "\nFix — inspect and re-run the failed `Publish stable release after next merges to main` workflow,\n" +
        "  or open the dev-version bump PR into next if next still carries the released version.\n" +
        "  Do not hand-push a sync-back or move the published tag. Follow the failure and\n" +
        "  re-run procedure in .guild/wiki/standards/release-discipline.md.\n"
    );
    return 2;
  }

  process.stdout.write(`check-channel-integrity: OK — ${result.reason}\n`);
  return 0;
}

// ---------------------------------------------------------------------------
// PROMOTION MODE — the next-to-main release version gate
// ---------------------------------------------------------------------------

const BARE_TRIPLE_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const COMMIT_SHA_RE = /^[0-9a-f]{40}$/;

/** Where optional release-evidence records live for a version. */
export function promotionAllowedPaths(version: string): string[] {
  return [
    `.guild/artifacts/release/v${version}/promotion.json`,
    `.guild/artifacts/release/v${version}/conformance.json`,
  ];
}

/** The git facts the gate reads, as an interface so tests can use an in-memory repository. */
export interface PromotionGitOps {
  /** Resolve a ref to a commit sha, or null when it names no commit. */
  resolveCommit(ref: string): string | null;
  /** The exact bytes of `<ref>:<path>`, or null when absent at that ref. */
  showBytes(ref: string, filePath: string): Buffer | null;
  isAncestor(ancestor: string, descendant: string): boolean;
  changedPaths(from: string, to: string): string[];
}

export function realPromotionGitOps(cwd: string = "."): PromotionGitOps {
  const run = (args: string[]): Buffer | null => {
    try {
      return execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    } catch {
      return null;
    }
  };
  return {
    resolveCommit: (ref) => {
      const out = run(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
      const sha = out?.toString("utf8").trim() ?? "";
      return COMMIT_SHA_RE.test(sha) ? sha : null;
    },
    showBytes: (ref, filePath) => run(["show", `${ref}:${filePath}`]),
    isAncestor: (ancestor, descendant) =>
      run(["merge-base", "--is-ancestor", ancestor, descendant]) !== null,
    changedPaths: (from, to) => {
      const out = run(["diff", "--name-only", `${from}..${to}`]);
      if (out === null) throw new Error(`git diff --name-only ${from}..${to} failed`);
      return out
        .toString("utf8")
        .split("\n")
        .filter((line) => line.length > 0);
    },
  };
}

export interface PromotionResult {
  ok: boolean;
  /** `promotable`, or the specific refusal cause. Every refusal fails closed. */
  code: string;
  reason: string;
}

function refusePromotion(code: string, reason: string): PromotionResult {
  return { ok: false, code, reason };
}

function parseJsonRecord(bytes: Buffer): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(bytes.toString("utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * The direct next-to-main invariant, exactly as `branch-policy.yml` enforces it
 * on a PR into `main`. Every gate refuses with a SPECIFIC code; nothing downgrades
 * to a warning, and a missing or malformed input is always a refusal.
 */
export function checkStablePromotion(
  opts: { sourceBranch: string; headRef: string; stableRef?: string },
  git: PromotionGitOps = realPromotionGitOps()
): PromotionResult {
  // 1 — only the integration channel may be promoted to stable.
  if (opts.sourceBranch !== "next") {
    return refusePromotion(
      "source_branch_not_next",
      `source branch ${JSON.stringify(opts.sourceBranch)} is not exact "next" — stable promotion is only next -> main.`
    );
  }

  // 2 — the checked head must resolve.
  const headSha = git.resolveCommit(opts.headRef);
  if (headSha === null) {
    return refusePromotion("head_unresolvable", `head ref "${opts.headRef}" does not resolve to a commit.`);
  }

  // 3 — next must carry the exact bare release version, so main holds the
  //     stable identity after merge. It comes from the reviewed manifest
  //     bytes, never from a branch name.
  const manifestBytes = git.showBytes(headSha, MANIFEST_PATH);
  if (manifestBytes === null) {
    return refusePromotion("manifest_missing", `${MANIFEST_PATH} is absent at ${opts.headRef}.`);
  }
  const manifest = parseJsonRecord(manifestBytes);
  if (manifest === null || typeof manifest.version !== "string") {
    return refusePromotion("manifest_malformed", `${MANIFEST_PATH} at ${opts.headRef} has no usable version field.`);
  }
  if (!BARE_TRIPLE_RE.test(manifest.version)) {
    return refusePromotion(
      "manifest_version_not_release",
      `${MANIFEST_PATH} carries ${manifest.version}; stable promotion requires next cut to exact MAJOR.MINOR.PATCH ` +
        `(the release cut commit) so main holds the stable version.`
    );
  }
  const version = manifest.version;

  // 3b — stable versions only move forward. This runs in the pre-merge gate
  // against origin/main and again post-merge against the PR's captured base
  // SHA, so a stale or mis-keyed beta triple cannot regress default installs.
  const stableRef = opts.stableRef ?? "origin/main";
  const stableSha = git.resolveCommit(stableRef);
  if (stableSha === null) {
    return refusePromotion("stable_ref_unresolvable", `stable ref "${stableRef}" does not resolve to a commit.`);
  }
  const stableManifestBytes = git.showBytes(stableSha, MANIFEST_PATH);
  if (stableManifestBytes === null) {
    return refusePromotion("stable_manifest_missing", `${MANIFEST_PATH} is absent at ${stableRef}.`);
  }
  const stableManifest = parseJsonRecord(stableManifestBytes);
  if (stableManifest === null || typeof stableManifest.version !== "string") {
    return refusePromotion(
      "stable_manifest_malformed",
      `${MANIFEST_PATH} at ${stableRef} has no usable version field.`
    );
  }
  let publishedStableVersion: string;
  if (BARE_CHANNEL_VERSION.test(stableManifest.version)) {
    publishedStableVersion = stableManifest.version;
  } else if (BETA_CHANNEL_VERSION.test(stableManifest.version)) {
    publishedStableVersion = parseVersion(stableManifest.version).core.join(".");
    const stableTag = `refs/tags/v${publishedStableVersion}`;
    const taggedStableSha = git.resolveCommit(stableTag);
    if (taggedStableSha === null) {
      return refusePromotion(
        "stable_tag_missing",
        `${MANIFEST_PATH} at ${stableRef} retains ${stableManifest.version}, but published stable tag ${stableTag} is absent.`
      );
    }
    if (taggedStableSha !== stableSha) {
      return refusePromotion(
        "stable_tag_mismatch",
        `published stable tag ${stableTag} resolves to ${taggedStableSha}, not ${stableSha} at ${stableRef}.`
      );
    }
  } else {
    return refusePromotion(
      "stable_manifest_malformed",
      `${MANIFEST_PATH} at ${stableRef} must carry exact MAJOR.MINOR.PATCH or MAJOR.MINOR.PATCH-beta.N bound to its stable tag.`
    );
  }
  if (compareVersions(parseVersion(version), parseVersion(publishedStableVersion)) <= 0) {
    return refusePromotion(
      "stable_version_not_advanced",
      `derived stable version ${version} must be strictly newer than published stable ${publishedStableVersion} at ${stableRef}.`
    );
  }

  // 4 — the GENERATED marketplace manifest must agree with the canonical field.
  //     (The byte-level generation invariant is separately enforced by
  //     `check:claude-install`; this catches version drift inside the gate.)
  const marketplaceBytes = git.showBytes(headSha, MARKETPLACE_PATH);
  if (marketplaceBytes === null) {
    return refusePromotion("marketplace_missing", `${MARKETPLACE_PATH} is absent at ${opts.headRef}.`);
  }
  const marketplace = parseJsonRecord(marketplaceBytes);
  const marketplaceEntry = Array.isArray(marketplace?.plugins)
    ? (marketplace!.plugins as Array<Record<string, unknown>>).find((p) => p?.name === manifest.name)
    : undefined;
  if (marketplaceEntry === undefined) {
    return refusePromotion(
      "marketplace_malformed",
      `${MARKETPLACE_PATH} at ${opts.headRef} has no plugins[] entry named ${JSON.stringify(manifest.name)}.`
    );
  }
  if (marketplaceEntry.version !== manifest.version) {
    return refusePromotion(
      "marketplace_version_drift",
      `generated ${MARKETPLACE_PATH} carries ${JSON.stringify(marketplaceEntry.version)} while the canonical ` +
        `${MANIFEST_PATH} carries ${manifest.version}; regenerate it (npm run sync:claude-install).`
    );
  }

  return {
    ok: true,
    code: "promotable",
    reason: `next carries bare release ${version}, newer than stable ${publishedStableVersion}, with consistent manifests.`,
  };
}

function promotionMain(argv: string[]): number {
  let sourceBranch: string | undefined;
  let headRef = "HEAD";
  let stableRef = "origin/main";
  let root = ".";
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--source-branch" && argv[i + 1] !== undefined) sourceBranch = argv[++i];
    else if (a.startsWith("--source-branch=")) sourceBranch = a.slice("--source-branch=".length);
    else if (a === "--head" && argv[i + 1] !== undefined) headRef = argv[++i];
    else if (a.startsWith("--head=")) headRef = a.slice("--head=".length);
    else if (a === "--stable-ref" && argv[i + 1] !== undefined) stableRef = argv[++i];
    else if (a.startsWith("--stable-ref=")) stableRef = a.slice("--stable-ref=".length);
    else if (a === "--root" && argv[i + 1] !== undefined) root = argv[++i];
    else if (a.startsWith("--root=")) root = a.slice("--root=".length);
    else if (a === "--json") json = true;
    else {
      process.stderr.write(
        `unknown argument: ${a}\n` +
          "usage: check-channel-integrity.ts promotion --source-branch next [--head <ref>] [--stable-ref <ref>] [--root <dir>] [--json]\n"
      );
      return 1;
    }
  }
  if (sourceBranch === undefined) {
    process.stderr.write(
      "promotion mode requires --source-branch next\n" +
        "usage: check-channel-integrity.ts promotion --source-branch next [--head <ref>] [--stable-ref <ref>] [--root <dir>] [--json]\n"
    );
    return 1;
  }

  let result: PromotionResult;
  try {
    result = checkStablePromotion({ sourceBranch, headRef, stableRef }, realPromotionGitOps(root));
  } catch (err) {
    process.stderr.write(
      `check-channel-integrity promotion: ${String(err instanceof Error ? err.message : err)}\n`
    );
    return 1;
  }

  if (json) {
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  }
  if (!result.ok) {
    process.stderr.write(`check-channel-integrity promotion: GATE FAILURE — [${result.code}] ${result.reason}\n`);
    return 2;
  }
  process.stdout.write(`check-channel-integrity promotion: OK — ${result.reason}\n`);
  return 0;
}

// Kept LAST: the CLI dispatch must run only after every promotion-mode const
// above is initialized (a guard placed earlier would hit the temporal dead
// zone when the script is executed directly in promotion mode).
if (require.main === module) {
  process.exit(main());
}
