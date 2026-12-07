#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/check-lane-liveness.ts — the check-lane-liveness CLI entry.
 * The sweep lives in src/domains/dispatch/communication/lane-liveness.ts.
 */

import { resolveTimeoutMs, sweepLaneLiveness } from "../../domains/dispatch";
import { ensureStorageLayout } from "../../domains/state/index";

export {
  readRunStateLanes,
  readHeartbeatAges,
  readReceiptEvidence,
  readReceiptStems,
  isStalled,
  sweepLaneLiveness,
  resolveTimeoutMs,
  DEFAULT_HEARTBEAT_TIMEOUT_MS,
  type HeartbeatRecord,
  type LaneLiveness,
  type ReceiptEvidence,
  type LivenessReport,
} from "../../domains/dispatch";
import { GUILD_DIR_NAME } from "../../domains/state";

// ── CLI entry ────────────────────────────────────────────────────────────────

const USAGE = `usage: check-lane-liveness.ts --run-dir <abs ${GUILD_DIR_NAME}/runs/<id>>`;

export function runCheckLaneLivenessCli(argv: string[] = process.argv.slice(2)): number {
  let runDir: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--run-dir" && argv[i + 1] !== undefined) {
      runDir = argv[++i];
    } else if (arg.startsWith("--run-dir=")) {
      runDir = arg.slice("--run-dir=".length);
    } else {
      process.stderr.write(`unknown argument: ${arg}\n${USAGE}\n`);
      return 1;
    }
  }
  if (!runDir) {
    process.stderr.write(USAGE + "\n");
    return 1;
  }

  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const report = sweepLaneLiveness(runDir, resolveTimeoutMs());
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  return 0; // report tool — never gates
}

if (require.main === module) {
  process.exit(runCheckLaneLivenessCli());
}
