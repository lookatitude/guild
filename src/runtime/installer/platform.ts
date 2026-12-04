/**
 * src/runtime/installer/platform.ts — process and path helpers for the
 * installer on macOS, Linux, WSL and native Windows.
 *
 * TRAP (Windows): Node refuses to spawn a .cmd or .bat file without a shell, and
 * most host CLIs install as .cmd shims. Those are run through cmd.exe with each
 * argument quoted here; a `%` inside an argument is still expanded by cmd.
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { runtimeFloorViolation, type RuntimeVersions } from "../../domains/kernel";

export type Env = Record<string, string | undefined>;

/** null when this process may run the installer; otherwise the reason it may not. */
export function runtimeProblem(versions: RuntimeVersions = process.versions): string | null {
  return runtimeFloorViolation(versions);
}

export function isWindows(): boolean {
  return process.platform === "win32";
}

export function homeDir(env: Env): string {
  return env["HOME"] || env["USERPROFILE"] || os.homedir();
}

function pathEntries(env: Env): string[] {
  const raw = env["PATH"] ?? env["Path"] ?? "";
  return raw.split(path.delimiter).filter(Boolean);
}

/** Resolve a command name on PATH (PATHEXT on Windows). Never runs it. */
export function findOnPath(name: string, env: Env): string | null {
  const exts = isWindows()
    ? ["", ...(env["PATHEXT"] ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean)]
    : [""];
  for (const dir of pathEntries(env)) {
    for (const ext of exts) {
      const candidate = path.join(dir, name + ext);
      try {
        const st = fs.statSync(candidate);
        if (!st.isFile()) continue;
        if (isWindows()) {
          if (ext === "" && !/\.(exe|cmd|bat|com)$/i.test(name)) continue;
          return candidate;
        }
        fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      } catch {
        // not here
      }
    }
  }
  return null;
}

/** Quote one argument for cmd.exe. */
export function cmdQuote(arg: string): string {
  if (arg.length > 0 && !/[\s"&|<>^()%!,;=]/.test(arg)) return arg;
  return `"${arg.replace(/"/g, '""')}"`;
}

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: string;
}

export function runFile(
  file: string,
  args: string[],
  opts: { env: Env; cwd?: string; timeoutMs?: number; input?: string },
): RunResult {
  const common = {
    cwd: opts.cwd,
    env: opts.env as NodeJS.ProcessEnv,
    encoding: "utf8" as const,
    timeout: opts.timeoutMs ?? 600_000,
    input: opts.input ?? "",
    maxBuffer: 64 * 1024 * 1024,
  };
  const res =
    isWindows() && /\.(cmd|bat)$/i.test(file)
      ? spawnSync(opts.env["ComSpec"] || "cmd.exe", ["/d", "/s", "/c", `"${[file, ...args].map(cmdQuote).join(" ")}"`], {
          ...common,
          windowsVerbatimArguments: true,
        })
      : spawnSync(file, args, common);
  return {
    status: res.status,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    ...(res.error ? { error: res.error.message } : {}),
  };
}

/** A shell-readable rendering of a command line, for the plan and the log. */
export function displayCommand(bin: string, args: string[]): string {
  return [bin, ...args].map((a) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(a) ? a : JSON.stringify(a))).join(" ");
}
