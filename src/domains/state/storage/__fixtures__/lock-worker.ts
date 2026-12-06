/**
 * Lock test worker. Runs under Bun from source, or under Node after the test
 * bundles it.
 *
 *   counter <runDir> <iterations> <exitAt>
 *     Print "ready", wait for <runDir>/go, then increment <runDir>/counter.json
 *     `iterations` times under withStableLock.
 *     On iteration `exitAt` (>= 0) it exits while holding the lock, before
 *     writing, leaving a died-<pid> marker. A survivor (exitAt < 0) runs until
 *     three markers exist. Prints "inc" per completed increment and "done <n>" at the end.
 *   hold <exclusionPath> <ms> [stop]
 *     Take the exclusion, print "held", (with stop: SIGSTOP itself), wait `ms`,
 *     release, print "released <true|false>".
 *   pause-after-dead <exclusionPath> <counterFile>
 *     Acquire with timeout 0; stops itself (SIGSTOP) right after judging the
 *     holder dead, before taking the break file. Then increments counterFile.
 */
import * as fs from "node:fs";

import { acquireExclusion, releaseExclusion, withStableLock } from "../stable-lock";

const [mode, a, b, c] = process.argv.slice(2);
const sleepCell = new Int32Array(new SharedArrayBuffer(4));
const sleep = (ms: number): void => {
  Atomics.wait(sleepCell, 0, 0, ms);
};

function bump(file: string): void {
  const n = fs.existsSync(file) ? Number(JSON.parse(fs.readFileSync(file, "utf8")).n) : 0;
  sleep(1); // widen the read-modify-write window so an unserialized writer would lose updates
  fs.writeFileSync(file, JSON.stringify({ n: n + 1 }));
}

if (mode === "counter") {
  const runDir = a as string;
  const iterations = Number(b);
  const exitAt = Number(c);
  const file = `${runDir}/counter.json`;
  // Start together: print "ready", then wait for the harness to create <runDir>/go.
  fs.writeSync(1, "ready\n");
  while (!fs.existsSync(`${runDir}/go`)) sleep(2);
  let done = 0;
  // A survivor keeps going until the three dying workers have died, so a dead
  // holder is always followed by a live caller that has to clear it.
  const deaths = (): number => fs.readdirSync(runDir).filter((n) => n.startsWith("died-")).length;
  for (let i = 0; i < iterations || (exitAt < 0 && deaths() < 3); i++) {
    withStableLock(
      runDir,
      () => {
        if (i === exitAt) {
          fs.writeFileSync(`${runDir}/died-${process.pid}`, "");
          process.exit(0);
        }
        bump(file);
        fs.writeSync(1, "inc\n");
      },
      { timeoutMs: 60_000 },
    );
    done += 1;
  }
  process.stdout.write(`done ${done}\n`);
} else if (mode === "hold") {
  const h = acquireExclusion(a as string, { timeoutMs: 10_000 });
  process.stdout.write("held\n");
  if (c === "stop") process.kill(process.pid, "SIGSTOP");
  sleep(Number(b));
  process.stdout.write(`released ${releaseExclusion(h)}\n`);
} else if (mode === "pause-after-dead") {
  const h = acquireExclusion(a as string, {
    timeoutMs: 10_000,
    faults: {
      afterDeadHolderSeen: () => {
        process.stdout.write("saw-dead\n");
        process.kill(process.pid, "SIGSTOP");
      },
    },
  });
  try {
    bump(b as string);
  } finally {
    releaseExclusion(h);
  }
  process.stdout.write("done 1\n");
} else {
  process.stderr.write(`unknown mode ${String(mode)}\n`);
  process.exit(2);
}
