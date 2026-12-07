/**
 * Binding test worker. Runs under Bun.
 *
 *   flip <root> <runId> <bindingRef>
 *     Closes and reopens the run's binding in a loop until killed. Prints
 *     "flipping" once the loop has started.
 */
import * as fs from "node:fs";

import { closeRunBinding, reopenRunBinding } from "../run-binding";

const [mode, root, runId, ref] = process.argv.slice(2) as [string, string, string, string];
if (mode !== "flip") process.exit(2);
let first = true;
for (;;) {
  closeRunBinding({ root, run_id: runId });
  reopenRunBinding({ root, run_id: runId }, ref);
  if (first) {
    fs.writeSync(1, "flipping\n");
    first = false;
  }
}
