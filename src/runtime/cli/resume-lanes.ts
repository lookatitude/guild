#!/usr/bin/env -S npx tsx
/**
 * Backward-compatible executable entrypoint.
 *
 * Lane resume scanning lives in src/domains/lifecycle so the reorg can move
 * internals without breaking existing script paths.
 */
import { parseResumeLanesArgs, scanResumableLanes, type ResumableLane } from "../../domains/lifecycle";

export {
  parseResumeLanesArgs,
  scanResumableLanes,
  type ResumableLane,
  type ResumeLanesArgs,
} from "../../domains/lifecycle";

// ── CLI ──────────────────────────────────────────────────────────────────────

function renderHuman(runDir: string, lanes: ResumableLane[]): string {
  if (lanes.length === 0) {
    return `[resume-lanes] no resumable dead lanes in ${runDir}\n`;
  }
  const rows: string[] = [
    `[resume-lanes] ${lanes.length} resumable dead lane(s) in ${runDir}:`,
    `  ${"LANE".padEnd(28)} ${"TIER".padEnd(9)} ${"ATTEMPTS".padEnd(9)} LAST_ERROR`,
    `  ${"─".repeat(28)} ${"─".repeat(9)} ${"─".repeat(9)} ${"─".repeat(40)}`,
  ];
  for (const c of lanes) {
    const err = (c.last_error ?? "").slice(0, 60).replace(/\n/g, " ");
    rows.push(
      `  ${c.lane_id.padEnd(28)} ${(c.tier ?? "—").padEnd(9)} ${String(c.attempts).padEnd(9)} ${err}`
    );
  }
  return rows.join("\n") + "\n";
}

export function runResumeLanesCli(): void {
  const parsed = parseResumeLanesArgs(process.argv.slice(2));
  if ("error" in parsed) {
    process.stderr.write(`[resume-lanes] ${parsed.error}\n`);
    process.exit(1);
  }

  const lanes = scanResumableLanes(parsed.runDir, parsed.cwd, parsed.slug);

  if (parsed.json) {
    // BARE JSON ARRAY (team-lead's confirmed consume shape for the resume prose).
    process.stdout.write(JSON.stringify(lanes, null, 2) + "\n");
  } else {
    process.stdout.write(renderHuman(parsed.runDir, lanes));
  }
  process.exit(0);
}

// esbuild inlines this entry into other bundles, where `require.main === module`
// holds for every inlined module: run only when invoked as resume-lanes itself.
if (require.main === module && /^resume-lanes\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runResumeLanesCli();
}
