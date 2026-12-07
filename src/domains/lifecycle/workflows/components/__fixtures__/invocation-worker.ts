/**
 * Invocation-state lock test worker. Runs under Bun from source, or under Node
 * after the test bundles it.
 *
 *   complete-paused <argsFile>
 *     argsFile holds { ctx, basis, input }. Calls completeRound(ctx, basis,
 *     input); stops itself (SIGSTOP) right after the lock's dead holder was
 *     seen, before it is broken. Prints "saw-dead", then the result as JSON.
 */
import * as fs from "node:fs";

import { completeRound } from "../workflow-invocation-state";

const [mode, argsFile] = process.argv.slice(2);
if (mode !== "complete-paused") {
  process.stderr.write(`unknown mode ${String(mode)}\n`);
  process.exit(2);
}
const { ctx, basis, input } = JSON.parse(fs.readFileSync(argsFile as string, "utf8"));
const r = completeRound(ctx, basis, input, {
  faults: {
    afterDeadLockHolderSeen: () => {
      fs.writeSync(1, "saw-dead\n");
      process.kill(process.pid, "SIGSTOP");
    },
  },
});
fs.writeSync(1, JSON.stringify(r.ok ? { ok: true } : { ok: false, rule: r.rule }) + "\n");
