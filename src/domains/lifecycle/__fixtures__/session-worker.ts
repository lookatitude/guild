// A process that acts on one session's state, for the multi-process session tests.
//
//   session-worker <mode> <root> <session-key> [arg]
//
// GUILD_STATE_HOME names the runtime area. Each mode prints one JSON line with
// its result, or a marker line, and exits.

import * as fs from "node:fs";
import * as path from "node:path";

import { createRealEnv, createRunLifecycle } from "../run-lifecycle";
import {
  closeSessionIfNamesRun,
  ensureSessionRun,
  readSessionRecord,
  replaceSessionToken,
  sessionPaths,
  sweepSessionFiles,
  type ReservedRunStarter,
} from "../session-run";

const [mode, root, sessionKey, arg] = process.argv.slice(2) as [string, string, string, string | undefined];
const loc = { root, host_id: "claude", session_key: sessionKey };
const CELL = new Int32Array(new SharedArrayBuffer(4));
const sleepSync = (ms: number): void => void Atomics.wait(CELL, 0, 0, ms);
const out = (v: unknown): void => void process.stdout.write(`${typeof v === "string" ? v : JSON.stringify(v)}\n`);

function starter(killOnWrite?: string): ReservedRunStarter {
  return (reserved) => {
    const env = createRealEnv(root, (requested) => ({ requested, resolved: "unknown" as never }));
    const fsSeam = env.fs;
    const wrapped = {
      ...env,
      reservedStart: { run_id: reserved.run_id, binding_ref: reserved.binding_ref },
      fs: {
        ...fsSeam,
        writeFile(p: string, c: string): void {
          if (killOnWrite !== undefined && path.basename(p) === killOnWrite) {
            out("killing-during-start");
            process.kill(process.pid, "SIGKILL");
            sleepSync(10_000);
          }
          fsSeam.writeFile(p, c);
        },
      },
    };
    createRunLifecycle(wrapped).startRun({
      command: "/guild:session",
      arguments: {},
      cwd: root,
      root,
      target_kind: "existing_guild_project",
      workspace: { is_workspace: false, root },
      project: "session",
      host_requested: "auto",
      model_tier_policy: "n/a",
      ignore_policy: "n/a",
      scan_policy: "n/a",
      initiative: null,
      run_class: "lightweight",
    });
  };
}

function die(marker: string): () => void {
  return () => {
    out(marker);
    process.kill(process.pid, "SIGKILL");
    sleepSync(10_000);
  };
}

switch (mode) {
  case "ensure":
    out(ensureSessionRun({ ...loc, start: starter(), lockTimeoutMs: arg === undefined ? 20_000 : Number(arg) }));
    break;
  case "kill-after-starting":
    ensureSessionRun({ ...loc, start: starter(), faults: { afterStarting: die("killed-after-starting") } });
    break;
  case "kill-during-start":
    ensureSessionRun({ ...loc, start: starter("run.yaml") });
    break;
  case "kill-before-ready":
    ensureSessionRun({ ...loc, start: starter(), faults: { beforeReady: die("killed-before-ready") } });
    break;
  case "suspend-while-starting": {
    // Holds the session lock with state starting for `arg` ms, then finishes.
    const r = ensureSessionRun({
      ...loc,
      start: starter(),
      lockTimeoutMs: 20_000,
      faults: {
        afterStarting: (runId) => {
          out(`starting ${runId}`);
          sleepSync(Number(arg ?? "3000"));
        },
      },
    });
    out(r);
    break;
  }
  case "rotate": {
    // Replace the token `arg` times; each replacement rewrites the session file.
    for (let i = 0; i < Number(arg ?? "50"); i++) replaceSessionToken(loc, { lockTimeoutMs: 20_000 });
    out("rotated");
    break;
  }
  case "read-loop": {
    // Read the session file without the lock until told to stop; count partial reads.
    const file = sessionPaths(loc).file;
    const until = Date.now() + Number(arg ?? "3000");
    let reads = 0;
    let partial = 0;
    while (Date.now() < until) {
      let text = "";
      try {
        text = fs.readFileSync(file, "utf8");
      } catch {
        continue;
      }
      reads += 1;
      try {
        JSON.parse(text);
      } catch {
        partial += 1;
      }
    }
    out({ reads, partial, record: readSessionRecord(loc) !== null });
    break;
  }
  case "sweep":
    out(sweepSessionFiles(root, { now: () => new Date(Date.now() + 2 * 86_400_000), lockTimeoutMs: Number(arg ?? "20000") }));
    break;
  case "close-session":
    out({ closed: closeSessionIfNamesRun(root, loc, arg as string) });
    break;
  default:
    process.stderr.write(`unknown mode ${mode}\n`);
    process.exitCode = 2;
}
