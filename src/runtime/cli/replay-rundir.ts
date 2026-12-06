/**
 * replay-rundir — the CLI entry for the replay-facing run-dir completeness check
 * (state/storage). Prints the manifest; exits 0 when complete, 1 otherwise.
 *
 *   npx tsx src/runtime/cli/replay-rundir.ts <runDir>
 */
import * as path from "node:path";
import { assembleReplayManifest } from "../../domains/state";
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";

export function runReplayRundirCli(argv: string[] = process.argv.slice(2)): number {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const runDir = argv[0];
  if (!runDir) {
    process.stderr.write("Usage: npx tsx src/runtime/cli/replay-rundir.ts <runDir>\n");
    return 1;
  }
  const manifest = assembleReplayManifest(path.resolve(runDir));
  const ts = new Date(Date.now()).toISOString();
  process.stdout.write(JSON.stringify({ ts, ...manifest }, null, 2) + "\n");
  return manifest.complete ? 0 : 1;
}

// Gate on the exact argv basename: esbuild inlines this module into other
// bundles, where `require.main === module` is true for every inlined module.
if (require.main === module && /^replay-rundir\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  process.exit(runReplayRundirCli());
}
