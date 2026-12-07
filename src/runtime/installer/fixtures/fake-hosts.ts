/**
 * Fake host CLIs for the installer suites. CI has no real host CLIs, so each
 * fake is a tiny program on PATH that logs its argv as one JSON line and
 * answers the few commands the installer reads (version, plugin list). The pi
 * and agy fakes also keep a registry under HOME, like the real CLIs.
 *
 * POSIX fakes are sh scripts; Windows fakes are .cmd files. Both run
 * fake-host.js with the test runner's own executable (Node or Bun), so PATH
 * needs no node of its own.
 *
 * GUILD_FAKE_HOST_LOG   file the fakes append {bin,args} lines to
 * GUILD_FAKE_HOST_FAIL  comma list of binaries whose install commands exit 1
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { canonicalizeRealPath } from "../../../domains/kernel";

export const FAKE_HOST_BINARIES: readonly string[] = Object.freeze(["claude", "codex", "copilot", "pi", "agy", "agent", "opencode", "acli", "kiro-cli", "qoder"]);

/** The 3.4.0 slice 3 host CLIs (Devin Desktop is found by its config folder). */
export const SLICE3_FAKE_BINARIES: readonly string[] = Object.freeze(["gemini", "qwen", "droid", "cline", "amp", "goose", "aider"]);

const FAKE_HOST_JS = `
const fs = require("fs"), path = require("path");
const [name, ...args] = process.argv.slice(2);
const log = process.env.GUILD_FAKE_HOST_LOG;
if (log) fs.appendFileSync(log, JSON.stringify({ bin: name, args }) + "\\n");
if (args[0] === "--version") { console.log(name + " 9.9.9-fake"); process.exit(0); }
if (name === "acli" && args[0] === "rovodev") process.exit(0);
const failing = (process.env.GUILD_FAKE_HOST_FAIL || "").split(",").filter(Boolean);
const isRemove = args[0] === "plugin" && args[1] === "marketplace" && args[2] === "remove";
if (failing.includes(name) && !isRemove) { console.error(name + ": simulated failure"); process.exit(1); }
const home = process.env.HOME || process.env.USERPROFILE;
// pi and agy keep a registry, as the real CLIs do, so a test can see what is left after uninstall.
const registry = (file, key) => {
  const read = () => { try { return JSON.parse(fs.readFileSync(file, "utf8"))[key]; } catch { return []; } };
  const write = (v) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ [key]: v }, null, 2)); };
  return { read, write };
};
if (name === "pi" && ["install", "remove", "list"].includes(args[0])) {
  const reg = registry(path.join(home, ".pi", "agent", "settings.json"), "packages");
  const have = reg.read();
  if (args[0] === "install") reg.write([...have.filter((p) => p !== args[1]), args[1]]);
  if (args[0] === "remove") {
    if (!have.includes(args[1])) { console.error("No matching package found for " + args[1]); process.exit(1); }
    reg.write(have.filter((p) => p !== args[1]));
  }
  if (args[0] === "list") console.log(have.length ? have.join("\\n") : "No packages installed.");
  process.exit(0);
}
if (name === "agy" && args[0] === "plugin" && ["install", "uninstall", "list"].includes(args[1])) {
  const reg = registry(path.join(home, ".gemini", "config", "import_manifest.json"), "imports");
  const have = reg.read();
  if (args[1] === "install") {
    const plugin = JSON.parse(fs.readFileSync(path.join(args[2], "plugin.json"), "utf8")).name;
    reg.write([...have.filter((p) => p.name !== plugin), { name: plugin, source: "antigravity" }]);
  }
  if (args[1] === "uninstall") reg.write(have.filter((p) => p.name !== args[2]));
  if (args[1] === "list") console.log(have.length ? JSON.stringify({ imports: have }) : "No imported plugins.");
  process.exit(0);
}
// gemini and qwen keep their extensions under HOME and list them on stderr, as the real CLIs do.
if ((name === "gemini" || name === "qwen") && args[0] === "extensions" && ["install", "uninstall", "list"].includes(args[1])) {
  const reg = registry(path.join(home, "." + name, "extensions", "fake-registry.json"), "extensions");
  const have = reg.read();
  if (args[1] === "install") {
    const manifest = JSON.parse(fs.readFileSync(path.join(args[2], name + "-extension.json"), "utf8"));
    reg.write([...have.filter((e) => e !== manifest.name), manifest.name]);
  }
  if (args[1] === "uninstall") {
    if (!have.includes(args[2])) { console.error("Extension not found: " + args[2]); process.exit(1); }
    reg.write(have.filter((e) => e !== args[2]));
  }
  if (args[1] === "list") console.error(have.length ? have.map((e) => "\\u2713 " + e + " (9.9.9)").join("\\n") : "No extensions installed.");
  process.exit(0);
}
if (args[0] === "plugin" && args[1] === "list") { console.log("guild@guild (enabled)"); process.exit(0); }
if (name === "codex" && args[0] === "plugin" && args[1] === "add") {
  const home = process.env.CODEX_HOME || path.join(process.env.HOME || process.env.USERPROFILE, ".codex");
  const dir = path.join(home, "plugins", "cache", "guild", "guild", "9.9.9", ".codex-plugin");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify({ name: "guild", version: "9.9.9" }));
}
// Like codex 0.172.0: remove deletes the plugin copy and keeps the empty marketplace cache folder.
if (name === "codex" && args[0] === "plugin" && args[1] === "remove") {
  const home = process.env.CODEX_HOME || path.join(process.env.HOME || process.env.USERPROFILE, ".codex");
  fs.rmSync(path.join(home, "plugins", "cache", "guild", "guild"), { recursive: true, force: true });
}
process.exit(0);
`;

/** The real `node` when the runner is Bun; Bun itself is also a valid fake-host runtime. */
export function hostRuntime(): string {
  return process.execPath;
}

export function writeFakeHosts(binDir: string, names: readonly string[] = FAKE_HOST_BINARIES): void {
  fs.mkdirSync(binDir, { recursive: true });
  const js = path.join(binDir, "fake-host.js");
  fs.writeFileSync(js, FAKE_HOST_JS);
  for (const name of names) {
    if (process.platform === "win32") {
      fs.writeFileSync(path.join(binDir, `${name}.cmd`), `@"${hostRuntime()}" "%~dp0fake-host.js" ${name} %*\r\n`);
    } else {
      const f = path.join(binDir, name);
      fs.writeFileSync(f, `#!/bin/sh\nexec "${hostRuntime()}" "${js}" ${name} "$@"\n`);
      fs.chmodSync(f, 0o755);
    }
  }
}

/** A tripwire: a fake `npx`/`tsx` that records any call. The installer must never make one. */
export function writeTripwires(binDir: string, log: string): void {
  for (const name of ["npx", "tsx", "npm"]) {
    if (process.platform === "win32") {
      fs.writeFileSync(path.join(binDir, `${name}.cmd`), `@echo ${name} %*>>"${log}"\r\n@exit /b 1\r\n`);
    } else {
      const f = path.join(binDir, name);
      fs.writeFileSync(f, `#!/bin/sh\necho "${name} $*" >> "${log}"\nexit 1\n`);
      fs.chmodSync(f, 0o755);
    }
  }
}

export interface HostCall {
  bin: string;
  args: string[];
}

export function readCalls(log: string): HostCall[] {
  if (!fs.existsSync(log)) return [];
  return fs
    .readFileSync(log, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => JSON.parse(l) as HostCall)
    .filter((c) => c.args[0] !== "--version");
}

export interface Sandbox {
  root: string;
  home: string;
  bin: string;
  project: string;
  log: string;
  tripwire: string;
  env: Record<string, string>;
}

/** The folder holding git.exe on the runner's PATH, alone, so no host CLI comes with it. */
function gitFolder(): string[] {
  for (const dir of (process.env["PATH"] ?? process.env["Path"] ?? "").split(path.delimiter)) {
    if (dir && fs.existsSync(path.join(dir, "git.exe"))) return [dir];
  }
  return [];
}

/** A fresh temp folder, physical so paths match what child processes report as cwd. */
function sandboxRoot(): string {
  return canonicalizeRealPath(fs.mkdtempSync(path.join(os.tmpdir(), "guild-installer-sandbox-")));
}

/** An isolated machine: HOME, config roots, app roots and PATH all inside a temp folder. */
export function makeSandbox(opts: { fakes?: string[]; extraPath?: string[] } = {}): Sandbox {
  const root = sandboxRoot();
  const home = path.join(root, "home");
  const bin = path.join(root, "bin");
  const project = path.join(root, "project");
  const apps = path.join(root, "Applications");
  for (const d of [home, bin, project, apps]) fs.mkdirSync(d, { recursive: true });
  writeFakeHosts(bin, opts.fakes ?? FAKE_HOST_BINARIES);
  const log = path.join(root, "host-calls.jsonl");
  const tripwire = path.join(root, "tripwire.log");
  writeTripwires(bin, tripwire);
  writeRuntimeShim(bin);
  // Rendering from a checkout runs `git ls-files` (the package identity gate).
  // /usr/bin carries git on POSIX; on Windows its folder is added by itself.
  const sysPath = process.platform === "win32"
    ? [process.env["SystemRoot"] ? path.join(process.env["SystemRoot"], "System32") : "C:\\Windows\\System32", ...gitFolder()]
    : ["/usr/bin", "/bin"];
  const env: Record<string, string> = {
    PATH: [bin, ...(opts.extraPath ?? []), ...sysPath].join(path.delimiter),
    HOME: home,
    USERPROFILE: home,
    APPDATA: path.join(home, "AppData", "Roaming"),
    LOCALAPPDATA: path.join(home, "AppData", "Local"),
    XDG_CONFIG_HOME: path.join(home, ".config"),
    XDG_CACHE_HOME: path.join(home, ".cache"),
    TMPDIR: os.tmpdir(),
    TEMP: os.tmpdir(),
    TMP: os.tmpdir(),
    GUILD_INSTALLER_APP_ROOTS: apps,
    GUILD_FAKE_HOST_LOG: log,
  };
  if (process.platform === "win32") {
    env["SystemRoot"] = process.env["SystemRoot"] ?? "C:\\Windows";
    env["ComSpec"] = process.env["ComSpec"] ?? "C:\\Windows\\System32\\cmd.exe";
    env["PATHEXT"] = process.env["PATHEXT"] ?? ".COM;.EXE;.BAT;.CMD";
  }
  return { root, home, bin, project, log, tripwire, env };
}

/**
 * Put the test runner's own runtime on the sandbox PATH under its own name
 * (`bun` or `node`), so the bootstraps find a runtime without the machine's
 * real bin folders, which may hold real host CLIs.
 */
export function writeRuntimeShim(binDir: string): void {
  const name = (process.versions as Record<string, string | undefined>)["bun"] ? "bun" : "node";
  if (process.platform === "win32") {
    fs.writeFileSync(path.join(binDir, `${name}.cmd`), `@"${process.execPath}" %*\r\n`);
  } else {
    fs.symlinkSync(process.execPath, path.join(binDir, name));
  }
}

/**
 * Env overrides for a dry run that must not need any host CLI: PATH holds only
 * the test runner's runtime plus the system folders, and HOME, config and app
 * roots are an empty temp folder.
 */
export function dryRunEnv(): Record<string, string> {
  const root = sandboxRoot();
  const bin = path.join(root, "bin");
  const home = path.join(root, "home");
  for (const d of [bin, home, path.join(root, "Applications")]) fs.mkdirSync(d, { recursive: true });
  writeRuntimeShim(bin);
  return {
    PATH: [bin, "/usr/bin", "/bin"].join(path.delimiter),
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: path.join(home, ".config"),
    GUILD_INSTALLER_APP_ROOTS: path.join(root, "Applications"),
  };
}

export function removeSandbox(s: Sandbox): void {
  fs.rmSync(s.root, { recursive: true, force: true });
}
