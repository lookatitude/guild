#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/retention.ts — the retention sweep CLI entry.
 * The sweep lives in src/domains/lifecycle/runs/lifetime/retention.ts.
 */
import * as path from "path";
import { durableGuildDir, resolveGuildRoot } from "../../domains/state";
import { sweepExpiredRuns } from "../../domains/lifecycle";
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";

export function runRetentionCli(argv: string[] = process.argv.slice(2)): void {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  // Default: walk up from process.cwd() to the repo root so a sub-directory
  // invocation never creates or targets a nested .guild/.
  // An explicit --guild-dir takes precedence (honored unchanged).
  // Decision: .guild/wiki/decisions/telemetry-anchors-to-repo-root-not-cwd.md
  let guildDir = durableGuildDir(resolveGuildRoot(process.cwd()));
  let apply = false;
  let nowMs = Date.now();
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--guild-dir" && argv[i + 1]) guildDir = path.resolve(argv[++i]);
    else if (argv[i] === "--apply") apply = true;
    else if (argv[i] === "--now" && argv[i + 1]) nowMs = Date.parse(argv[++i]!) || nowMs;
  }
  const { removed, dryRun } = sweepExpiredRuns(guildDir, nowMs, { dryRun: !apply });
  process.stdout.write(
    `[retention] ${dryRun ? "DRY-RUN" : "APPLIED"}: ${removed.length} expired one-off run(s)` +
      (removed.length ? `:\n${removed.map((r) => `  ${r.run_id} (closed ${r.closed_at})`).join("\n")}\n` : "\n"),
  );
}

// esbuild inlines this entry into other bundles, where `require.main === module`
// holds for every inlined module: run only when invoked as retention itself.
if (require.main === module && /^retention\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runRetentionCli();
}
