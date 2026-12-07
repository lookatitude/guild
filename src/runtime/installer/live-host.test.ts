/**
 * The installer against the REAL Pi, Antigravity, Codex, Gemini, Qwen and Factory Droid CLIs, isolated: HOME and
 * config roots are a temp folder, and PATH holds only the host's own folder
 * plus the runtime shim. Each case runs only where its CLI is installed; CI
 * runners have none, so there they are skipped and the fake-host suite covers
 * the same flow.
 */

import { afterAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { makeSandbox, removeSandbox, type Sandbox } from "./fixtures/fake-hosts";

const REPO = path.resolve(__dirname, "..", "..", "..");
const CORE = path.join(REPO, "installer", "dist", "guild-installer.js");
const T = 180_000;

/** The folder of a real CLI on the developer's PATH, or null. */
function realHostFolder(bin: string): string | null {
  if (process.platform === "win32") return null;
  for (const dir of (process.env["PATH"] ?? "").split(path.delimiter)) {
    if (dir && fs.existsSync(path.join(dir, bin))) return dir;
  }
  return null;
}

const cleanups: Array<() => void> = [];
afterAll(() => {
  for (const c of cleanups) c();
});

function liveSandbox(folder: string, more: string[] = []): { s: Sandbox; dist: string } {
  const s = makeSandbox({ fakes: [], extraPath: [folder, ...more] });
  const dist = path.join(s.root, "dist");
  cleanups.push(() => removeSandbox(s));
  const r = spawnSync(process.execPath, [CORE, "--render-only", "--out", dist], { encoding: "utf8", timeout: T });
  if (r.status !== 0) throw new Error(`render failed: ${r.stderr}`);
  return { s, dist };
}

function run(s: Sandbox, args: string[], extra: Record<string, string> = {}) {
  const r = spawnSync("/bin/bash", [path.join(REPO, "install.sh"), ...args], {
    cwd: s.project,
    env: { ...s.env, ...extra },
    encoding: "utf8",
    input: "",
    timeout: T,
  });
  return { status: r.status ?? -1, out: `${r.stdout}\n${r.stderr}` };
}

function host(s: Sandbox, bin: string, args: string[], extra: Record<string, string> = {}) {
  const r = spawnSync(bin, args, { cwd: s.project, env: { ...s.env, ...extra }, encoding: "utf8", timeout: 60_000 });
  return `${r.stdout}${r.stderr}`;
}

const PI = realHostFolder("pi");
const AGY = realHostFolder("agy");
const CODEX = realHostFolder("codex");
const GEMINI = realHostFolder("gemini");
const QWEN = realHostFolder("qwen");
const DROID = realHostFolder("droid");
// Gemini and Qwen are Node programs (`#!/usr/bin/env node`); under Bun the sandbox has no node of its own.
const NODE = realHostFolder("node");
// Pi's startup network checks are off; they do not touch the package registry.
const PI_ENV = { PI_OFFLINE: "1" };

describe("live isolated uninstall leaves no Guild entry", () => {
  it.skipIf(!PI)("Pi CLI: install registers the package, uninstall exits 0 and pi list shows nothing", () => {
    const { s, dist } = liveSandbox(PI as string);
    const pkg = path.join(dist, "pi");
    const i = run(s, ["--yes", "--host", "pi-cli", "--dist", dist], PI_ENV);
    expect(i.status).toBe(0);
    expect(host(s, "pi", ["list"], PI_ENV)).toContain(pkg);

    const u = run(s, ["--uninstall", "--yes"], PI_ENV);
    expect(u.out).not.toContain("FAIL");
    expect(u.status).toBe(0);
    expect(host(s, "pi", ["list"], PI_ENV)).toContain("No packages installed.");
    expect(JSON.parse(fs.readFileSync(path.join(s.home, ".pi", "agent", "settings.json"), "utf8")).packages).toEqual([]);
    expect(fs.readdirSync(path.join(s.home, ".guild", "receipts")).filter((n) => n.endsWith(".json"))).toEqual([]);
  }, T);

  it.skipIf(!AGY)("Antigravity CLI: install imports guild, uninstall exits 0 and agy plugin list shows nothing", () => {
    const { s, dist } = liveSandbox(AGY as string);
    const i = run(s, ["--yes", "--host", "antigravity-cli", "--dist", dist]);
    expect(i.status).toBe(0);
    // agy prints JSON or a text list depending on build; both name the plugin.
    expect(host(s, "agy", ["plugin", "list"])).toMatch(/"name": "guild"|^- guild \(/m);

    const u = run(s, ["--uninstall", "--yes"]);
    expect(u.out).not.toContain("FAIL");
    expect(u.status).toBe(0);
    expect(host(s, "agy", ["plugin", "list"])).toMatch(/No imported plugins\.|No plugins installed\./);
    expect(fs.existsSync(path.join(s.home, ".gemini", "config", "plugins", "guild"))).toBe(false);
    expect(fs.readdirSync(path.join(s.home, ".guild", "receipts")).filter((n) => n.endsWith(".json"))).toEqual([]);
  }, T);

  it.skipIf(!CODEX)("Codex CLI: plugin remove and marketplace remove leave nothing in an isolated CODEX_HOME", () => {
    const { s, dist } = liveSandbox(CODEX as string);
    const codexHome = path.join(s.home, ".codex");
    fs.mkdirSync(codexHome, { recursive: true });
    const env = { CODEX_HOME: codexHome };
    const i = run(s, ["--yes", "--host", "codex-cli", "--dist", dist], env);
    expect(i.status).toBe(0);
    expect(host(s, "codex", ["plugin", "list"], env)).toMatch(/guild@guild\s+installed, enabled/);

    const u = run(s, ["--uninstall", "--yes"], env);
    expect(u.out).not.toContain("FAIL");
    expect(u.status).toBe(0);
    expect(host(s, "codex", ["plugin", "list"], env)).toContain("No marketplace plugins found.");
    const config = fs.readFileSync(path.join(codexHome, "config.toml"), "utf8");
    expect(config).not.toContain("guild");
    // codex keeps an empty plugins/cache/guild; the installer removes it, and only it.
    expect(fs.existsSync(path.join(codexHome, "plugins", "cache", "guild"))).toBe(false);
    expect(fs.existsSync(path.join(codexHome, "plugins", "cache"))).toBe(true);
    expect(fs.readdirSync(path.join(s.home, ".guild", "receipts")).filter((n) => n.endsWith(".json"))).toEqual([]);
  }, T);

  for (const [label, folder, hostId, bin] of [["Gemini CLI", GEMINI, "gemini-cli", "gemini"], ["Qwen Code", QWEN, "qwen-code", "qwen"]] as const) {
    it.skipIf(!folder || !NODE)(`${label}: extensions install lists guild, uninstall exits 0 and the list is empty`, () => {
      const { s, dist } = liveSandbox(folder as string, [NODE as string]);
      const i = run(s, ["--yes", "--host", hostId, "--dist", dist]);
      expect(i.out).not.toContain("FAIL");
      expect(i.status).toBe(0);
      expect(host(s, bin, ["extensions", "list"])).toMatch(/guild \(/);
      expect(fs.existsSync(path.join(s.home, `.${bin}`, "extensions", "guild", "hooks", "hooks.json"))).toBe(true);

      const u = run(s, ["--uninstall", "--yes"]);
      expect(u.out).not.toContain("FAIL");
      expect(u.status).toBe(0);
      expect(host(s, bin, ["extensions", "list"])).toContain("No extensions installed.");
      expect(fs.existsSync(path.join(s.home, ".guild", "packages", "stable", bin))).toBe(false);
      expect(fs.readdirSync(path.join(s.home, ".guild", "receipts")).filter((n) => n.endsWith(".json"))).toEqual([]);
    }, T);
  }

  it.skipIf(!DROID)("Factory Droid: plugin install needs no login; uninstall leaves no plugin and no marketplace", () => {
    const { s, dist } = liveSandbox(DROID as string);
    const i = run(s, ["--yes", "--host", "factory-droid", "--dist", dist]);
    expect(i.out).not.toContain("FAIL");
    expect(i.status).toBe(0);
    expect(host(s, "droid", ["plugin", "list", "--scope", "user"])).toMatch(/guild@guild\s+Enabled/);

    const u = run(s, ["--uninstall", "--yes"]);
    expect(u.out).not.toContain("FAIL");
    expect(u.status).toBe(0);
    expect(host(s, "droid", ["plugin", "list", "--scope", "user"])).toContain("No plugins installed");
    expect(host(s, "droid", ["plugin", "marketplace", "list"])).toContain("No marketplaces registered");
    expect(fs.existsSync(path.join(s.home, ".guild", "packages", "stable", "factory-droid"))).toBe(false);
  }, T);
});
