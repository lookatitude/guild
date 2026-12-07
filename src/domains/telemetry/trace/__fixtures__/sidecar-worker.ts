/**
 * Sidecar test worker. Runs under Bun.
 *
 *   kill <runDir> <append|consume|sweep> <beforeRename|afterRename>
 *     Runs one sidecar mutation and SIGKILLs itself at the named point.
 *   append-many <runDir> <prefix> <n> [win32]
 *     Waits for <runDir>/go, then appends n entries with call ids <prefix>-<i>.
 *     With win32 it first reports process.platform as "win32".
 */
import * as fs from "node:fs";

import { appendSidecarPre, consumeSidecarPre, sweepOrphanedSidecarFull, type SidecarWriteFaults } from "../event-log-sidecar";

const [mode, runDir, a, b, c] = process.argv.slice(2) as [string, string, string, string, string | undefined];
const entry = (callId: string, ts = new Date().toISOString()) => ({
  run_id: "run-sidecar",
  tool: "Bash" as const,
  ts_pre: ts,
  command_redacted: `echo ${callId}`,
  call_id: callId,
});

if (mode === "kill") {
  const die = (): void => {
    process.kill(process.pid, "SIGKILL");
  };
  const faults: SidecarWriteFaults = b === "beforeRename" ? { beforeRename: die } : { afterRename: die };
  if (a === "append") appendSidecarPre(runDir, entry("new"), { faults });
  else if (a === "consume") consumeSidecarPre(runDir, "keep-1", faults);
  else sweepOrphanedSidecarFull(runDir, Date.now(), 60_000, faults);
  process.stdout.write("survived\n");
} else if (mode === "append-many") {
  if (c === "win32") Object.defineProperty(process, "platform", { value: "win32" });
  const wait = new Int32Array(new SharedArrayBuffer(4));
  while (!fs.existsSync(`${runDir}/go`)) Atomics.wait(wait, 0, 0, 2);
  for (let i = 0; i < Number(b); i++) appendSidecarPre(runDir, entry(`${a}-${i}`));
  process.stdout.write(`done ${process.platform}\n`);
} else {
  process.stderr.write(`unknown mode ${mode}\n`);
  process.exit(2);
}
