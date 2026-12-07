// `guild run continue` in its own process, killed (SIGKILL) at one point of
// the continuing start, for the continuation kill-point tests.
//
//   continue-proc <root> <token> <parked-run-id> <afterStarting|afterStart|afterMarker|beforeReady>
//
// Prints "dying" before the kill.

import * as fs from "node:fs";

import "../../../src/domains/distribution/index";
import { continueParkedRun } from "../../../src/domains/lifecycle/index";
import { defaultResolveHost, startReservedContinuation } from "../../../src/runtime/hooks/run-trace";

const [root, token, parked, at] = process.argv.slice(2) as [string, string, string, string];
const die = (): never => {
  fs.writeSync(1, "dying\n");
  process.kill(process.pid, "SIGKILL");
  throw new Error("unreachable");
};
process.chdir(root);
continueParkedRun({
  root,
  token,
  parked_run_id: parked,
  start: (reserved, opts) => void startReservedContinuation(root, defaultResolveHost, reserved, opts),
  faults: { [at]: die },
});
fs.writeSync(1, "survived\n");
