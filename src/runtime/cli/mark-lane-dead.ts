#!/usr/bin/env -S npx tsx
/**
 * Backward-compatible executable entrypoint.
 *
 * Lane exhaustion marking lives in src/domains/lifecycle so the reorg can move
 * internals without breaking existing script paths.
 */
import { markLaneDeadFromArgs, parseMarkLaneDeadArgs } from "../../domains/lifecycle";

export {
  parseMarkLaneDeadArgs,
  markLaneDeadFromArgs,
  type MarkLaneDeadArgs,
} from "../../domains/lifecycle";

// ── CLI ──────────────────────────────────────────────────────────────────────

export function runMarkLaneDeadCli(): void {
  const parsed = parseMarkLaneDeadArgs(process.argv.slice(2));
  if ("error" in parsed) {
    process.stderr.write(`[mark-lane-dead] ${parsed.error}\n`);
    process.exit(1);
  }
  const code = markLaneDeadFromArgs(parsed);
  if (code === 0) {
    process.stdout.write(
      `[mark-lane-dead] lane "${parsed.laneId}" marked dead (attempts=${parsed.attempts}) in ${parsed.runDir}\n`
    );
  }
  process.exit(code);
}

// esbuild inlines this entry into other bundles, where `require.main === module`
// holds for every inlined module: run only when invoked as mark-lane-dead itself.
if (require.main === module && /^mark-lane-dead\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runMarkLaneDeadCli();
}
