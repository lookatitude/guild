// A close or a reconcile in its own process, killed at a chosen point, for the
// close-sequence kill-point tests.
//
//   close-proc close <root> <run-id> <binding-ref> <status> <kill-at>
//   close-proc reconcile <root> <run-id>
//
// close runs the close sequence and kills itself (SIGKILL) after step
// <kill-at> (1..5). <kill-at> "partial" kills after step 2 having written half
// of the terminal trace line with no line break, as an append cut short would.
// reconcile kills itself after the disposition file exists, before the memory
// summary. Prints "dying <point>" before the kill.

import * as fs from "node:fs";
import * as path from "node:path";

// Bundled for Node, the distribution index must initialize before lifecycle.
import "../../../src/domains/distribution/index";
import { createRealEnv, createRunLifecycle, reconcileParkedRun } from "../../../src/domains/lifecycle/index";

const [mode, root, runId, bindingRef, status, killAt] = process.argv.slice(2) as [string, string, string, string, string, string];
const out = (s: string): void => void fs.writeSync(1, s + "\n");
const die = (point: string): never => {
  out(`dying ${point}`);
  process.kill(process.pid, "SIGKILL");
  throw new Error("unreachable");
};

if (mode === "close") {
  process.chdir(root);
  const env = createRealEnv(root, (requested) => ({ requested, resolved: "unknown" as never }));
  createRunLifecycle(env).closeRun(runId, {
    status: status as "closed" | "failed" | "resumable",
    binding_ref: bindingRef,
    faults: {
      afterStep: (step) => {
        if (killAt === "partial" && step === 2) {
          const record = JSON.parse(fs.readFileSync(path.join(root, ".guild", "runs", runId, "provenance.json"), "utf8"));
          const line = JSON.stringify({ schema_version: "guild.trace_event.v1", event_id: record.terminal_trace_event.event_id, event_name: "run_closed", run_id: runId, at: record.closed_at });
          fs.appendFileSync(path.join(root, ".guild", "runs", runId, "logs", "v1.4-events.jsonl"), line.slice(0, Math.floor(line.length / 2)));
          die("partial");
        }
        if (String(step) === killAt) die(`after-step-${step}`);
      },
    },
  });
  out("done");
} else if (mode === "reconcile") {
  reconcileParkedRun(root, runId, { status: "closed", reason: "work finished elsewhere", operator: "proc-operator", afterDisposition: () => die("after-disposition") });
  out("done");
} else {
  throw new Error(`close-proc: unknown mode ${mode}`);
}
