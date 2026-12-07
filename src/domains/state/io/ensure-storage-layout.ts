/**
 * ensure-storage-layout — the CLI entry for the layout bootstrap (state/storage).
 * Compiled to runtime/scripts/ensure-storage-layout.js and spawned by
 * hooks/bootstrap.sh. Silent on the happy path; 0 tokens of stdout.
 *
 * Lives in state/io (the one state folder allowed process entry code) and imports
 * the storage file directly, so this ≤50ms SessionStart bundle
 * carries the marker read and nothing else of the state domain.
 */
import { ensureStorageLayout } from "../storage/ensure-storage-layout";

/**
 * Is THIS module the process entry?
 *
 * NOT `require.main === module`. This module is imported by other CLIs
 * (`config migrate`, `status`), and esbuild inlines an imported module's top
 * level into the IMPORTER's bundle — where `require.main === module` is true.
 * That made `migrate-guild.js --root=<other>` silently run a full upgrade on
 * `process.cwd()` and `process.exit(0)` before its own main ever ran. Observed,
 * not theorised: it rewrote a working tree it was never pointed at.
 *
 * `process.argv[1]` is the script node (or tsx) was actually asked to run, so it
 * stays false inside any bundle this module is merely a part of.
 */
function isProcessEntry(): boolean {
  const entry = process.argv[1];
  if (typeof entry !== "string" || entry === "") return false;
  return /(^|[\\/])ensure-storage-layout(\.[cm]?[jt]s)?$/.test(entry);
}

if (isProcessEntry()) {
  const cwdArg = process.argv.find((a) => a.startsWith("--cwd="));
  const cwd = cwdArg ? cwdArg.slice("--cwd=".length) : process.cwd();
  try {
    const status = ensureStorageLayout(cwd, {
      dryRun: process.argv.includes("--dry-run"),
      detectOnly: process.argv.includes("--detect-only"),
    });
    if (process.argv.includes("--print")) {
      process.stdout.write(JSON.stringify(status) + "\n");
    } else if (status.upgrade && status.upgrade.state !== "committed") {
      // A blocked or failed upgrade is the ONE thing activation may not swallow:
      // the root is now reading v1 content and the operator has to know why.
      process.stderr.write(`${status.upgrade.report}\n`);
    }
    process.exit(0);
  } catch (e) {
    process.stderr.write(`${(e as Error).message}\n`);
    process.exit(1);
  }
}
