#!/usr/bin/env -S npx tsx
/**
 * learn/staleness.ts — incremental fingerprint + staleness classifier.
 *
 * Default: classify the delta between the stored fingerprint baseline and the
 * working tree → SKIP | PARTIAL | ARCHITECTURE | FULL
 * (codebase-understanding.md §"Refresh/staleness"). Gated, never an always-on
 * auto-rebuild — this script only REPORTS the verdict; the skill (#24) /
 * reflection decides whether to act. Worktree-redirect safe: the baseline is
 * always read/written under the MAIN repo root (guildPaths).
 *
 * Modes:
 *   --baseline   write the fingerprint store from the current tree
 *   (default)    classify the change since the stored baseline
 * Usage: npx tsx staleness.ts [--cwd <path>] [--baseline] [--print]
 * Exit:  0 always (advisory). stdout = classifier state (or JSON with --print).
 */

import * as fs from "fs";
import * as path from "path";
import { guildPaths, parseCwd, hasFlag, writeJson, readJson, computeLearnSourceBasis, estimateLearnScan, learnVerifyBudget } from "./lib/paths";
import { knowledgeIndexesReadDir } from "../../src/domains/state";
import { BasisDeadlineExceeded, type ChannelState, type SourceBasis } from "../../src/domains/knowledge/publish/source-basis";
import { reconcileBoundary, type FreshnessMarker } from "../../src/domains/knowledge/publish/freshness-boundary";
import { publicationStatus, type PublicationStatus } from "../../src/domains/knowledge/publish/publication-boundary";
import { headSha } from "./lib/git";
import { walkRepo } from "./lib/walk";
import { isCodeLanguage, detectLanguage } from "./lib/languages";
import { buildStore, analyzeChanges, classify, type FingerprintStore } from "./lib/fingerprint";

const codeFiles = (files: readonly string[]): string[] => files.filter((rel) => isCodeLanguage(detectLanguage(rel)));

function readTree(repoRoot: string, files: readonly string[] = walkRepo(repoRoot).files): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rel of codeFiles(files)) {
    try {
      out[rel] = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    } catch { /* skip */ }
  }
  return out;
}

function main(): void {
  const argv = process.argv.slice(2);
  const cwd = parseCwd(argv);
  const gp = guildPaths(cwd);
  const commit = headSha(gp.sourceRoot);

  if (hasFlag(argv, "baseline")) {
    const tree = readTree(gp.sourceRoot);
    const source = computeLearnSourceBasis(gp.sourceRoot);
    // K01: the baseline names the worktree + basis it was taken from.
    const store = {
      ...buildStore(tree, commit),
      source_basis: {
        basis: source.basis,
        source_basis_hash: source.source_basis_hash,
        resolver_unresolved: source.resolver_unresolved,
      },
    };
    writeJson(gp.fingerprint, store);
    process.stderr.write(
      `[staleness] baseline written: ${Object.keys(store.files).length} files @ ${commit.slice(0, 8)} → ${path.relative(gp.repoRoot, gp.fingerprint)}\n`,
    );
    process.stdout.write("BASELINE\n");
    return;
  }

  // K02: the check is bounded (files, bytes, time). Size it with a walk + lstat
  // before any byte is read; over budget the basis is never computed, freshness
  // is `pending` and nothing is reported current.
  const budget = learnVerifyBudget();
  const deadline = Date.now() + budget.max_ms;
  const estimate = estimateLearnScan(gp.sourceRoot, { maxBytes: budget.max_bytes, deadline });
  const withinBudget =
    !estimate.overdue && estimate.files.length <= budget.max_files && estimate.bytes <= budget.max_bytes;
  let observed: SourceBasis | null = null;
  let timedOut = false;
  const observe = (): SourceBasis => {
    if (!observed) {
      try {
        observed = computeLearnSourceBasis(gp.sourceRoot, { deadline });
      } catch (err) {
        if (err instanceof BasisDeadlineExceeded) timedOut = true;
        throw err;
      }
    }
    return observed;
  };
  const sizeEstimate = { files: estimate.overdue ? Number.POSITIVE_INFINITY : estimate.files.length, bytes: estimate.bytes };
  const allCode = (): string[] => codeFiles(estimate.files);

  // Layout 2 with only a legacy `.guild/indexes` tree: it is read-only and was never
  // verified against this basis, so nothing in it is reported current. Run the full
  // learn pipeline to build the cache.
  if (knowledgeIndexesReadDir(gp.repoRoot) !== gp.indexesDir) {
    const out = {
      state: "FULL",
      reason: "legacy .guild/indexes tree on a layout 2 root: freshness unverified; run the full learn pipeline",
      freshness: "unknown",
      filesToReanalyze: allCode(),
      rerunArchitecture: true,
      publication: { error: "legacy .guild/indexes publication is not verified for this basis" },
    };
    process.stderr.write("[staleness] FULL — legacy .guild/indexes tree, freshness unverified\n");
    if (hasFlag(argv, "print")) process.stdout.write(JSON.stringify(out, null, 2) + "\n");
    else process.stdout.write("FULL\n");
    return;
  }

  // K03: verify the owner's published generation against the observed basis
  // (consumes after-edit hints; a dropped hook still shows as drift).
  let publication: PublicationStatus | { error: string } | null = null;
  try {
    publication = publicationStatus({
      indexesDir: gp.indexesDir,
      guildDir: gp.guildDir,
      observe,
      budget: withinBudget ? budget : { max_files: 0, max_bytes: 0 },
      estimateBytes: estimate.bytes,
    });
  } catch (err) {
    publication = { error: String((err as Error).message ?? err) };
  }

  const store = readJson<FingerprintStore & FreshnessMarker>(gp.readPath(gp.fingerprint));
  if (!store) {
    process.stderr.write("[staleness] no baseline — treat as FULL (run --baseline after a build)\n");
    const out = { state: "FULL", reason: "no fingerprint baseline", filesToReanalyze: allCode(), rerunArchitecture: true, publication };
    if (hasFlag(argv, "print")) process.stdout.write(JSON.stringify(out, null, 2) + "\n");
    else process.stdout.write("FULL\n");
    return;
  }

  // A baseline without a worktree identity, or from another worktree, proves
  // nothing about these bytes: freshness is unknown and the verdict is FULL.
  // K02: the stored basis is compared with the observed one; the baseline's
  // commit stamp alone is a marker and never evidence.
  let freshness: ChannelState;
  try {
    freshness = reconcileBoundary({ marker: store, hints: [], estimate: sizeEstimate, budget, observe }).state;
  } catch (err) {
    if (!timedOut) throw err;
    freshness = "pending";
  }
  const foreign = freshness === "unknown";
  const pending = freshness === "pending";
  // Over budget (pending, or a baseline without identity): no bytes are read for the fingerprint either.
  const unread = pending || !withinBudget;
  const tree = unread ? {} : readTree(gp.sourceRoot, estimate.files);
  const analysis = analyzeChanges(store, tree);
  const knownFiles = Object.keys(store.files);
  const decision = pending
    ? { state: "FULL" as const, reason: "freshness check exceeds its budget (files, bytes or time); freshness pending", filesToReanalyze: allCode(), rerunArchitecture: true }
    : foreign
      ? { state: "FULL" as const, reason: "baseline has no source identity or was taken from another worktree", filesToReanalyze: unread ? allCode() : Object.keys(tree), rerunArchitecture: true }
      : classify(analysis, knownFiles.length, knownFiles);
  const staleVsHead = foreign || pending || store.generated_from_commit !== commit;

  const out = {
    ...decision,
    freshness,
    baseline_commit: store.generated_from_commit,
    head_commit: commit,
    stale: staleVsHead,
    publication,
    analysis: unread
      ? null
      : {
          new: analysis.newFiles.length,
          deleted: analysis.deletedFiles.length,
          structural: analysis.structural.length,
          cosmetic: analysis.cosmetic.length,
          unchanged: analysis.unchanged.length,
        },
  };
  process.stderr.write(
    `[staleness] ${decision.state} — ${decision.reason} (stale-vs-HEAD=${staleVsHead})\n`,
  );
  if (hasFlag(argv, "print")) process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  else process.stdout.write(decision.state + "\n");
}

main();
