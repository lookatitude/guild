// A component step in its own process, killed (SIGKILL) while the step is in
// flight: the step is begun (its started record persisted) and the process dies
// before any receipt or completion.
//
//   component-proc <root> <run-id> <phase-inputs.json> <participant>
//
// Prints "dying" before the kill.

import * as fs from "node:fs";

import "../../../src/domains/distribution/index";
import { beginComponentStep, enterComponent } from "../../../src/domains/lifecycle/index";
import { contextFor } from "./component-harness";

const [root, runId, phaseFile, participant] = process.argv.slice(2) as [string, string, string, string];
const ctx = contextFor(root, runId, JSON.parse(fs.readFileSync(phaseFile, "utf8")));
const st = enterComponent(ctx);
if (st.next.kind !== "begin-step") throw new Error(`next is ${JSON.stringify(st.next)}`);
beginComponentStep(ctx, { node_id: st.next.node_id, iteration: st.next.iteration, participant });
fs.writeSync(1, `dying ${st.next.node_id} ${st.admission.position.activation}\n`);
process.kill(process.pid, "SIGKILL");
