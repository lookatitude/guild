// One wave of a multi-wave program recording its status, in its own process,
// for the test where two waves record at the same time.
//
//   program-wave-proc <root> <slug> <wave-index> <rounds> <go-file>
//
// Waits until <go-file> exists, then records its wave `rounds` times (active,
// then completed on the last round).

import * as fs from "node:fs";

import "../../../src/domains/distribution/index";
import { upsertWave } from "../../../src/domains/lifecycle/index";

const [root, slug, waveArg, roundsArg, go] = process.argv.slice(2) as [string, string, string, string, string];
const wave = Number(waveArg);
const rounds = Number(roundsArg);
const deadline = Date.now() + 20_000;
while (!fs.existsSync(go) && Date.now() < deadline) Bun.sleepSync(2);
for (let i = 0; i < rounds; i++) {
  upsertWave(root, slug, { wave_index: wave, name: `wave-${wave}`, status: i === rounds - 1 ? "completed" : "active", run_id: `run-20261204-000000-wave${wave}` });
}
fs.writeSync(1, "done\n");
