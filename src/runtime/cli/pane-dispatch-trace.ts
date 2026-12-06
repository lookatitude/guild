/**
 * pane-dispatch-trace — records pane dispatch receipts into the ORCHESTRATING
 * run's trace (#76). The library half is dispatch's emitPaneDispatchEvents.
 */

import * as path from "node:path";
import { EVENTS_RELPATH, emitPaneDispatchEvents, parseCliArgs } from "../../domains/dispatch";
import { GUILD_DIR_NAME } from "../../domains/state";
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";

const USAGE =
  "Usage: node runtime/scripts/pane-dispatch-trace.js \\\n" +
  "         --run-id <orchestrating-run-id> [--cwd <repo-root>] \\\n" +
  "         [--target <session-or-workspace>] [--backend cmux|tmux|remote|agent] \\\n" +
  "         [--phase <phase>] --lane <specialist>[:<task-id>[:<pane-id>]] ...\n";

function main(): void {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const parsed = parseCliArgs(process.argv.slice(2));
  if ("error" in parsed) {
    process.stderr.write(`[pane-dispatch-trace] ERROR: ${parsed.error}\n${USAGE}`);
    process.exit(1);
  }
  const emitted = emitPaneDispatchEvents({
    cwd: path.resolve(parsed.cwd),
    runId: parsed.runId,
    target: parsed.target,
    surface: parsed.surface,
    phase: parsed.phase,
    lanes: parsed.lanes,
  });
  process.stdout.write(
    `[pane-dispatch-trace] recorded ${emitted}/${parsed.lanes.length} ` +
      `${parsed.surface} dispatch receipt(s) → ${GUILD_DIR_NAME}/runs/${parsed.runId}/${EVENTS_RELPATH}\n`,
  );
  // A partial write is a real degradation of the run record, not a launch
  // failure: surface it with a non-zero exit so a caller can notice, but the
  // library path (the launcher) still never fails on it.
  process.exit(emitted === parsed.lanes.length ? 0 : 1);
}

main();
