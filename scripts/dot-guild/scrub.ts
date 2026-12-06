#!/usr/bin/env npx tsx
/**
 * scripts/dot-guild/scrub.ts — share-dot-guild scrubber (Decision H).
 *
 * Per-run: exclude events.ndjson + logs/payloads/** UNLESS share-payloads.flag present.
 * Surviving files: (1) operator-path redaction → <workspace-root>; (2) secrets-grep
 * from SECRET_PATTERNS (imported from docs-hygiene/scan.ts — not re-spelled here).
 * Idempotent + deterministic.
 *
 * Usage:
 *   npx tsx plugin/scripts/dot-guild/scrub.ts [--glob=<pattern>] [--dry-run] [--workspace=<path>]
 */

import * as fs from "fs";
import * as path from "path";
// Canonical single-source share-set membership (re-arch WAVE 1). audit.ts imports
// the same module — no "keep in sync" duplicate.
import { inShareSet, isPayloadFile, isShareableRunDir } from "../../src/domains/security";
import { listRunDirs } from "../../src/domains/state";
import { readSecurityConfig, wouldScrubChange } from "../../src/domains/security";
// Canonical single-source redaction applier (verified-multi-host-support L0 §6.4,
// security F1). The operator-path + tilde-Claude-path + secret-pattern logic lives
// in ONE module; audit.ts's package/receipt leak scan imports the SAME `redact` so
// the write path and the scan can never drift.
import { redactShareableFile } from "../../src/domains/security";
// T4 dynamic-host-model-routing: the model-catalog discovery cache
// (.guild/indexes/model-catalog/ — guild.model_catalog.v1 §7) is runtime-local
// machine state (target-fingerprint-keyed snapshots + the fingerprint salt).
// It is NEVER in the git-shared set; this leg verifies the exclusion holds so
// a cache entry can never reach a shared tree unredacted. audit.ts carries the
// matching CI-gating coverage leg (both scrub-policy legs updated together).
import { spawnSync } from "child_process";
import { MODEL_CATALOG_CACHE_REL, modelCatalogCacheDir } from "../../src/domains/config";
import { ensureStorageLayout } from "../lib/state/ensure-storage-layout";

function walkDir(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  // Iterative walk: a run dir can hold hundreds of thousands of fixture files,
  // and a recursive spread-push (`results.push(...walkDir(full))`) overflows
  // the call stack on arrays that large.
  const results: string[] = [];
  const pending: string[] = [dir];
  while (pending.length > 0) {
    const current = pending.pop()!;
    for (const e of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, e.name);
      if (e.isDirectory()) pending.push(full);
      else if (e.isFile()) results.push(full);
    }
  }
  return results;
}

function findRunDirs(workspace: string, globHint?: string): string[] {
  if (globHint) {
    const normalized = globHint.replace(/\/$/, "");
    const parent = path.dirname(normalized);
    const leaf = path.basename(normalized);
    const abs = path.isAbsolute(normalized) ? parent : path.join(workspace, parent);
    if (!fs.existsSync(abs)) return [];
    return fs.readdirSync(abs, { withFileTypes: true })
      .filter(e => e.isDirectory() && (leaf === "*" || e.name === leaf))
      .map(e => path.join(abs, e.name));
  }
  const runsDir = path.join(workspace, ".guild", "runs");
  if (!fs.existsSync(runsDir)) return [];
  // Live run folders, then each archived run as a run of its own (the locator);
  // runs/_archive/ itself is a container, never one run.
  const live = fs.readdirSync(runsDir, { withFileTypes: true })
    .filter(e => e.isDirectory() && isShareableRunDir(e.name)).map(e => path.join(runsDir, e.name));
  const archived = listRunDirs(workspace).filter(r => r.location === "archived").map(r => r.dir);
  return [...live, ...archived];
}

/**
 * A closed run is never rewritten (its close record is the commit point, and
 * gate records hold digests of its files): a file the scrubber would change is
 * withheld from sharing and listed, and stays in the run untouched.
 */
function isClosedRun(runDir: string): boolean {
  return fs.existsSync(path.join(runDir, "provenance.json"));
}

function processRun(runDir: string, dryRun: boolean, redactionPatterns: readonly string[]): { files: number; changed: number; excluded: number; secrets: number; withheld: number } {
  // Consent is per run: this run's own share-payloads.flag, live or archived.
  const hasFlag = fs.existsSync(path.join(runDir, "share-payloads.flag"));
  const closed = isClosedRun(runDir);
  let files = 0, changed = 0, excluded = 0, secretCount = 0, withheld = 0;

  for (const absPath of walkDir(runDir)) {
    const rel = path.relative(runDir, absPath);
    if (!inShareSet(rel, hasFlag)) {
      if (isPayloadFile(rel) && !hasFlag) excluded++;
      continue;
    }
    let content: string;
    try { content = fs.readFileSync(absPath, "utf8"); } catch { continue; }
    if (closed) {
      // Check mode only: nothing in a closed run is rewritten.
      files++;
      if (wouldScrubChange(content, rel, redactionPatterns)) {
        withheld++;
        const r = redactShareableFile(content, rel);
        const kinds = [...(r.opPaths > 0 ? ["operator-path"] : []), ...(r.secrets.length > 0 ? ["secret"] : []), ...(r.out === content ? ["redaction-pattern"] : [])];
        process.stdout.write(`  [withheld] ${path.basename(runDir)}/${rel}: the current scrub patterns match (${kinds.join(", ")}); left untouched and out of the share set\n`);
      }
      continue;
    }
    const { out, opPaths, secrets } = redactShareableFile(content, rel);
    const didChange = out !== content;
    files++;
    if (didChange) changed++;
    secretCount += secrets.length;
    if (secrets.length > 0) {
      process.stderr.write(`[scrub] WARNING: ${path.basename(runDir)}/${rel}: ${secrets.length} secret(s) redacted — [${secrets.map(s => s.category).join(", ")}]. Rotate credentials.\n`);
    }
    if (dryRun && (didChange || secrets.length > 0)) {
      process.stdout.write(`  [dry-run] ${path.basename(runDir)}/${rel}: paths=${opPaths} secrets=${secrets.length}${didChange ? " [WOULD CHANGE]" : ""}\n`);
    }
    if (!dryRun && didChange) {
      try {
        const { atime, mtimeMs } = fs.statSync(absPath);
        fs.writeFileSync(absPath, out, "utf8");
        // A redaction is not new content: keep the mtime, so a scrubbed file is
        // not reported as written after the run's close record. Floor it: a Stats
        // Date rounds to the nearest ms and can land after the close record.
        fs.utimesSync(absPath, atime, new Date(Math.floor(mtimeMs)));
      } catch (err) {
        // Read-only preservation snapshots nest share-named files the walker
        // reaches but must not (and cannot) rewrite; they are outside the git
        // share-set (the .gitignore re-include is one level deep). Warn, don't die.
        process.stderr.write(`[scrub] WARNING: ${path.basename(runDir)}/${rel}: unwritable, left unredacted (${(err as NodeJS.ErrnoException).code}).\n`);
      }
    }
  }
  return { files, changed, excluded, secrets: secretCount, withheld };
}

/**
 * Model-catalog cache exclusion guard: warn loudly when any file under
 * .guild/indexes/model-catalog/ is git-trackable (i.e. would be shared).
 * The cache must stay runtime-local; the fix is the .gitignore deny line,
 * never redaction (cache entries are rebuildable and carry fingerprints).
 * Returns the number of trackable (leaking) cache files found.
 */
function warnTrackableModelCatalogCache(workspace: string): number {
  const cacheDir = modelCatalogCacheDir(workspace);
  const files = walkDir(cacheDir);
  if (files.length === 0) return 0;
  const rels = files.map((f) => path.relative(workspace, f));
  const checked = spawnSync("git", ["-C", workspace, "check-ignore", "--stdin", "-z"], {
    input: rels.join("\0"),
    encoding: "utf8",
  });
  if (checked.status === 128) return 0; // not a git repo — nothing can be shared
  const ignored = new Set((checked.stdout ?? "").split("\0").filter(Boolean));
  const leaking = rels.filter((r) => !ignored.has(r));
  for (const rel of leaking) {
    process.stderr.write(
      `[scrub] WARNING: ${rel}: model-catalog cache file is git-trackable — ` +
        `${MODEL_CATALOG_CACHE_REL}/ must stay runtime-local (restore the .gitignore deny).\n`
    );
  }
  return leaking.length;
}

function main(): void {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const wsArg = args.find(a => a.startsWith("--workspace="));
  const globArg = args.find(a => a.startsWith("--glob="));
  const workspace = wsArg ? wsArg.split("=")[1] : path.resolve(__dirname, "../../../..");
  const globHint = globArg ? globArg.split("=")[1] : undefined;
  const runDirs = findRunDirs(workspace, globHint);

  // T4: model-catalog cache exclusion guard (runs regardless of run dirs).
  warnTrackableModelCatalogCache(workspace);

  if (runDirs.length === 0) {
    process.stderr.write(`[scrub] No run dirs found under ${workspace}/.guild/runs/\n`);
    return;
  }

  let totalFiles = 0, totalChanged = 0, totalExcluded = 0, totalSecrets = 0, totalWithheld = 0;
  const redactionPatterns = readSecurityConfig(workspace).secrets_policy.redaction_patterns;
  for (const runDir of runDirs) {
    const r = processRun(runDir, dryRun, redactionPatterns);
    totalFiles += r.files; totalChanged += r.changed; totalExcluded += r.excluded; totalSecrets += r.secrets; totalWithheld += r.withheld;
  }
  const mode = dryRun ? "[dry-run]" : "[scrub]";
  process.stdout.write(`${mode} ${runDirs.length} run(s), ${totalFiles} file(s) in scope, ${totalExcluded} payload(s) excluded, ${totalChanged} changed, ${totalSecrets} secret(s) found, ${totalWithheld} withheld.\n`);
}

main();
