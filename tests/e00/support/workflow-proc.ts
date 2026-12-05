// A workflow step in its own process, killed (SIGKILL) right after its journal
// record is appended and before anything else, for the transition-journal
// kill-point tests.
//
//   workflow-proc bind  <root> <run-id> <class>
//   workflow-proc route <root> <run-id> <class> <decision-json>
//   workflow-proc gate  <root> <run-id> <gate> <outcome> <checkpoint>
//
// Prints "dying" before the kill.

import * as fs from "node:fs";
import * as path from "node:path";

import "../../../src/domains/distribution/index";
import { appendGateRecord, bindCursorAtRun, routeAtPersistedCursor, type WorkflowClass } from "../../../src/domains/lifecycle/index";

const [mode, root, runId, a, b, c] = process.argv.slice(2) as [string, string, string, string, string, string];
const runDir = path.join(root, ".guild", "runs", runId);
const die = (): never => {
  fs.writeSync(1, "dying\n");
  process.kill(process.pid, "SIGKILL");
  throw new Error("unreachable");
};
const faults = { afterJournalAppend: die };

if (mode === "bind") bindCursorAtRun(runDir, root, runId, a as WorkflowClass, "typed_verb", faults);
else if (mode === "route") routeAtPersistedCursor(runDir, root, a as WorkflowClass, JSON.parse(b), { faults });
else if (mode === "gate") appendGateRecord(runDir, { run_id: runId, gate: a, outcome: b, checkpoint: Number(c) }, faults);
fs.writeSync(1, "survived\n");
