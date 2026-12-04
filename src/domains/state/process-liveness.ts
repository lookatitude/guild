/**
 * Process liveness for lock holders: alive, dead or unknown.
 *
 * A holder is recorded with its process id, host, process start time and the
 * time it took the lock. A process id that no longer exists is dead. A process
 * id that exists is the holder only if that process started before the lock was
 * taken; a process that started later reused the id, so the holder is dead.
 * The start time comes from a per-platform provider: the process table on
 * Linux (/proc) and macOS (ps), the system process query on Windows
 * (PowerShell Get-Process). When the provider cannot answer, or the holder is
 * recorded on another host, the answer is unknown, and unknown never takes a
 * lock.
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";

export type Liveness = "alive" | "dead" | "unknown";

/** The fields of a holder record liveness is judged from. */
export interface HolderProcess {
  readonly pid: number;
  readonly host: string;
  /** Epoch ms at which the holder took the lock (wall clock). */
  readonly acquired_at: number;
}

/** What a provider knows about a process: its start time (epoch ms), that it is a zombie, or nothing (null). */
export type ProcessProbe = { readonly started_at: number } | { readonly zombie: true } | null;

/** A per-platform answer to "when did process `pid` start". */
export interface ProcessStartProvider {
  readonly platform: "linux" | "darwin" | "win32" | "other";
  probe(pid: number): ProcessProbe;
}

/**
 * Clock slack between the provider's start time and the holder's recorded
 * acquisition time: ps and /proc report whole seconds, and wall clocks drift.
 */
export const START_TIME_TOLERANCE_MS = 2_000;

/** This machine's host name, as recorded in a holder. */
export function currentHost(): string {
  return os.hostname();
}

/**
 * This process's start time in epoch ms, computed once when the module loads.
 * Informational in a holder record: liveness compares the provider's start
 * time with the acquisition time, not with this value.
 */
const PROCESS_STARTED_AT = Math.round(Date.now() - process.uptime() * 1000);

export function currentProcessStartedAt(): number {
  return PROCESS_STARTED_AT;
}

// ── Providers ────────────────────────────────────────────────────────────────

let linuxBootTimeMs: number | null | undefined;

function linuxBootTime(): number | null {
  if (linuxBootTimeMs !== undefined) return linuxBootTimeMs;
  try {
    const m = /^btime\s+(\d+)\s*$/m.exec(fs.readFileSync("/proc/stat", "utf8"));
    linuxBootTimeMs = m ? Number(m[1]) * 1000 : null;
  } catch {
    linuxBootTimeMs = null;
  }
  return linuxBootTimeMs;
}

/** Linux: field 22 of /proc/<pid>/stat (clock ticks since boot) plus the boot time. */
export const linuxStartProvider: ProcessStartProvider = {
  platform: "linux",
  probe(pid: number): ProcessProbe {
    let stat: string;
    try {
      stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    } catch {
      return null;
    }
    // The command name (field 2) may contain spaces and parentheses; fields
    // after the last ")" start at field 3.
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    if (fields[0] === "Z" || fields[0] === "X") return { zombie: true };
    const ticks = Number(fields[19]);
    const boot = linuxBootTime();
    if (!Number.isFinite(ticks) || boot === null) return null;
    // USER_HZ is 100 on every Linux ABI Node and Bun ship for.
    return { started_at: boot + Math.round((ticks / 100) * 1000) };
  },
};

/** macOS and other Unix: `ps -o stat=,lstart=` under the C locale. */
export const psStartProvider: ProcessStartProvider = {
  platform: "darwin",
  probe(pid: number): ProcessProbe {
    const r = spawnSync("ps", ["-o", "stat=,lstart=", "-p", String(pid)], {
      encoding: "utf8",
      timeout: 2_000,
      env: { ...process.env, LC_ALL: "C", LANG: "C" },
    });
    if (r.status !== 0 || typeof r.stdout !== "string") return null;
    const text = r.stdout.trim().replace(/\s+/g, " ");
    if (text === "") return null;
    const space = text.indexOf(" ");
    if (space < 0) return null;
    if (text.startsWith("Z")) return { zombie: true };
    const ms = Date.parse(text.slice(space + 1));
    return Number.isFinite(ms) ? { started_at: ms } : null;
  },
};

/** Windows: the system process query through PowerShell. */
export const windowsStartProvider: ProcessStartProvider = {
  platform: "win32",
  probe(pid: number): ProcessProbe {
    const r = spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')`,
      ],
      { encoding: "utf8", timeout: 5_000, windowsHide: true },
    );
    if (r.status !== 0 || typeof r.stdout !== "string") return null;
    const ms = Date.parse(r.stdout.trim());
    return Number.isFinite(ms) ? { started_at: ms } : null;
  },
};

/** A provider that never knows; used where no process table is available. */
export const unknownStartProvider: ProcessStartProvider = {
  platform: "other",
  probe: () => null,
};

/** The provider for a platform, read at call time so tests can vary it. */
export function startProviderFor(platform: string = process.platform): ProcessStartProvider {
  if (platform === "linux") return linuxStartProvider;
  if (platform === "win32") return windowsStartProvider;
  if (platform === "darwin" || platform === "freebsd" || platform === "openbsd" || platform === "sunos" || platform === "aix") {
    return psStartProvider;
  }
  return unknownStartProvider;
}

// ── Liveness ─────────────────────────────────────────────────────────────────

export interface LivenessOptions {
  provider?: ProcessStartProvider;
  /** This machine's host name; defaults to os.hostname(). */
  host?: string;
}

/** Whether a process id exists: true, false, or null when the probe itself failed. */
export function processExists(pid: number): boolean | null {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ESRCH") return false;
    if (code === "EPERM") return true;
    return null;
  }
}

/** Judge a recorded holder. Unknown is returned whenever the evidence is not conclusive. */
export function holderLiveness(holder: HolderProcess, opts: LivenessOptions = {}): Liveness {
  if (!Number.isInteger(holder.pid) || holder.pid <= 0) return "unknown";
  if (typeof holder.host !== "string" || holder.host !== (opts.host ?? currentHost())) return "unknown";
  const exists = processExists(holder.pid);
  if (exists === false) return "dead";
  if (exists === null) return "unknown";
  const probe = (opts.provider ?? startProviderFor()).probe(holder.pid);
  if (probe === null || !Number.isFinite(holder.acquired_at)) return "unknown";
  if ("zombie" in probe) return "dead";
  // A process that started after the lock was taken cannot be the holder.
  return probe.started_at > holder.acquired_at + START_TIME_TOLERANCE_MS ? "dead" : "alive";
}
