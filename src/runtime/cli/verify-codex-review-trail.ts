#!/usr/bin/env -S npx tsx
/**
 * verify-codex-review-trail — the CLI entry for the Codex review-trail
 * completeness validator (review/broker). Usage:
 *   npx tsx src/runtime/cli/verify-codex-review-trail.ts <codex-review-dir>
 * Exit 0 when every trail file has a recognised final_status, 1 when one does
 * not, 2 on a usage error or a missing directory.
 */
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";
import { ALLOWED_FINAL_STATUS, verifyCodexReviewTrail } from "../../domains/review";

function isMainModule(): boolean {
  const arg1 = process.argv[1];
  if (!arg1) return false;
  return /verify-codex-review-trail\.[tj]s$/.test(arg1);
}

function cliMain(argv: string[]): number {
  const dirArg = argv[2];
  if (!dirArg) {
    process.stderr.write(
      "verify-codex-review-trail: usage: npx tsx src/runtime/cli/verify-codex-review-trail.ts <codex-review-dir>\n",
    );
    return 2;
  }
  const result = verifyCodexReviewTrail(dirArg);
  if (result.totalFiles === 0 && !result.ok) {
    // Directory missing.
    for (const r of result.perFile) {
      process.stderr.write(`verify-codex-review-trail: ${r.path}: ${r.reason}\n`);
    }
    return 2;
  }
  if (result.ok) {
    process.stdout.write(
      `verify-codex-review-trail: OK (${result.validFiles}/${result.totalFiles} files have final_status in ${JSON.stringify(ALLOWED_FINAL_STATUS)})\n`,
    );
    return 0;
  }
  process.stderr.write(
    `verify-codex-review-trail: FAIL (${result.invalidFiles}/${result.totalFiles} files invalid)\n`,
  );
  for (const r of result.perFile) {
    if (r.ok) continue;
    process.stderr.write(`  ${r.path}: ${r.reason}\n`);
  }
  return 1;
}

if (isMainModule()) {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  process.exit(cliMain(process.argv));
}
