/**
 * src/runtime/installer/detect.ts — find every host on this machine.
 *
 * A host is found by any of its binary on PATH, its config directory, its
 * application bundle, or (for the IDE hosts) a legacy project marker in the
 * current directory. A host found without its CLI is still reported, as
 * "installed, CLI not on PATH".
 *
 * GUILD_INSTALLER_APP_ROOTS (path-list) replaces the application folders
 * searched, so a test or CI run never reads the machine's real /Applications.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { INSTALLER_HOSTS, type ConfigDir, type HostSpec } from "./hosts";
import { findOnPath, homeDir, isWindows, runFile, type Env } from "./platform";

export interface DetectionSignal {
  kind: "binary" | "config" | "app" | "marker";
  path: string;
}

export interface Detection {
  host: string;
  signals: DetectionSignal[];
  /** Absolute path of the host CLI, when on PATH. */
  binary: string | null;
  version: string | null;
}

export function configRoot(dir: ConfigDir, env: Env): string {
  const home = homeDir(env);
  switch (dir.base) {
    case "home":
      return path.join(home, dir.rel);
    case "xdg-config":
      return path.join(env["XDG_CONFIG_HOME"] || path.join(home, ".config"), dir.rel);
    case "codex-home":
      return path.join(env["CODEX_HOME"] || path.join(home, ".codex"), dir.rel);
    case "appdata":
      return path.join(env["APPDATA"] || path.join(home, "AppData", "Roaming"), dir.rel);
  }
}

function appRoots(env: Env): string[] {
  const override = env["GUILD_INSTALLER_APP_ROOTS"];
  if (override !== undefined) return override.split(path.delimiter).filter(Boolean);
  if (process.platform === "darwin") return ["/Applications", path.join(homeDir(env), "Applications")];
  if (isWindows()) {
    const local = env["LOCALAPPDATA"] || path.join(homeDir(env), "AppData", "Local");
    return [local, ...(env["ProgramFiles"] ? [env["ProgramFiles"]] : [])];
  }
  return [];
}

function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** The CLI for a host, resolved on PATH and (when shared) confirmed by its subcommand. */
export function hostBinary(spec: HostSpec, env: Env): string | null {
  for (const name of spec.detect.binaries) {
    const found = findOnPath(name, env);
    if (!found) continue;
    if (spec.detect.subcommandProbe) {
      const probe = runFile(found, spec.detect.subcommandProbe, { env, timeoutMs: 10_000 });
      if (probe.status !== 0) continue;
    }
    return found;
  }
  return null;
}

export function detectHost(spec: HostSpec, env: Env, cwd: string): Detection {
  const signals: DetectionSignal[] = [];
  const binary = hostBinary(spec, env);
  if (binary) signals.push({ kind: "binary", path: binary });
  for (const dir of spec.detect.configDirs) {
    const p = configRoot(dir, env);
    if (isDir(p)) signals.push({ kind: "config", path: p });
  }
  for (const app of spec.detect.apps) {
    for (const root of appRoots(env)) {
      const name = isWindows() ? app.win : app.mac;
      if (!name) continue;
      const p = path.join(root, ...name.split("/"));
      if (isDir(p)) signals.push({ kind: "app", path: p });
    }
  }
  for (const marker of spec.detect.markers) {
    const p = path.join(cwd, marker);
    if (isDir(p)) signals.push({ kind: "marker", path: p });
  }
  let version: string | null = null;
  if (binary && spec.versionArgs) {
    const r = runFile(binary, spec.versionArgs, { env, timeoutMs: 10_000 });
    if (r.status === 0) version = r.stdout.split(/\r?\n/).find((l) => l.trim())?.trim() ?? null;
  }
  return { host: spec.id, signals, binary, version };
}

/** Every host with at least one signal. agents-file has none and is explicit-only. */
export function detectHosts(env: Env, cwd: string): Detection[] {
  return INSTALLER_HOSTS.map((h) => detectHost(h, env, cwd)).filter((d) => d.signals.length > 0);
}

export function describeDetection(d: Detection): string {
  const how = d.signals.map((s) => `${s.kind} ${s.path}`).join("; ");
  const cli = d.binary ? (d.version ? `version ${d.version}` : "CLI on PATH") : "installed, CLI not on PATH";
  return `${d.host}: ${cli} (found by ${how})`;
}
