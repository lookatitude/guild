/**
 * run-events — diagnostics CLI for the shared run-event reader (telemetry/trace).
 *
 *   npx tsx src/runtime/cli/run-events.ts <runDir>
 */
import * as path from "node:path";
import { ensureStorageLayout } from "../../domains/state";
import { loadRunEvents } from "../../domains/telemetry";

export function runRunEventsCli(argv: string[] = process.argv.slice(2)): number {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const runDir = argv[0];
  if (!runDir) {
    process.stderr.write("Usage: npx tsx src/runtime/cli/run-events.ts <runDir>\n");
    return 1;
  }
  const result = loadRunEvents(path.resolve(runDir));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  return result.source === "none" ? 1 : 0;
}

// Gate on the entry basename: esbuild inlines this module into other bundles,
// where `require.main === module` is true for every inlined module (#274).
if (require.main === module && /^run-events\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  process.exit(runRunEventsCli());
}
