/**
 * fs-scanner — the CLI entry for the filesystem wiki scanner (knowledge/sources/wiki),
 * the recall fallback when the MCP stdio transport is unavailable.
 *
 * Usage: npx tsx src/runtime/cli/fs-scanner.ts --query <text> [--cwd <dir>] [--limit <n>]
 */
import { fsScan } from "../../domains/knowledge";

// ── CLI (for manual inspection / skill shell-out) ──

export function runFsScannerCli(argv: string[] = process.argv.slice(2)): void {
  let query: string | undefined;
  let cwd = process.cwd();
  let limit: number | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--query" && argv[i + 1]) query = argv[++i];
    else if (arg.startsWith("--query=")) query = arg.slice("--query=".length);
    else if (arg === "--cwd" && argv[i + 1]) cwd = argv[++i];
    else if (arg.startsWith("--cwd=")) cwd = arg.slice("--cwd=".length);
    else if (arg === "--limit" && argv[i + 1]) limit = parseInt(argv[++i], 10);
    else if (arg.startsWith("--limit=")) limit = parseInt(arg.slice("--limit=".length), 10);
  }

  if (!query) {
    process.stderr.write("[fs-scanner] ERROR: --query is required\n");
    process.stdout.write(JSON.stringify({ source: "fs-scanner", hits: [], scannedDirs: [] }) + "\n");
    return;
  }

  const result = fsScan(query, cwd, limit !== undefined ? { limit } : {});
  if (result === null) {
    process.stdout.write(JSON.stringify({ nullResult: true, reason: "no target dirs" }) + "\n");
    return;
  }
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}

// esbuild inlines this module into other bundles, where `require.main === module`
// is true for EVERY inlined module — gate on the exact argv basename so only a direct
// `fs-scanner` invocation runs the CLI, never a bundle that merely imports this file.
if (
  require.main === module &&
  /^fs-scanner\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")
) {
  runFsScannerCli();
}
