/**
 * tests/rails/install-receipt-and-discovery.test.ts
 *
 * INSTALL RECEIPT + HOST-NATIVE DISCOVERY RAIL
 * (initiative cross-host-release-distribution, work item xhrd-wi-05 / G5).
 *
 * The first version of this lane verified a version probe in isolation and
 * shipped a receipt that recorded the checkout's Claude version for a Codex
 * install. This rail drives the installer core's own functions against
 * directories laid out the way the renderer and Codex lay them out, and the
 * `--update` discovery path through install.sh as a user runs it.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "bun:test";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { codexCachePluginDir } from "../../src/runtime/installer/install";
import { codexGuildSourceType } from "../../src/runtime/installer/native-discovery";
import { packageVersion } from "../../src/runtime/installer/render";

const PLUGIN_ROOT = path.resolve(__dirname, "../..");
const INSTALL_SH = path.join(PLUGIN_ROOT, "install.sh");
const CORE = path.join(PLUGIN_ROOT, "installer", "dist", "guild-installer.js");

/** Write a manifest the way the real ones are written: multi-line, indented. */
function writeManifest(dir: string, version: string): void {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), `{\n  "name": "guild",\n  "version": "${version}"\n}\n`);
}

describe("packageVersion resolves each host's OWN manifest", () => {
  let tmp: string;
  beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guild-receipt-"));
  });
  afterAll(() => {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("resolves a Codex-only package (no .claude-plugin present)", () => {
    const pkg = path.join(tmp, "codex-only");
    writeManifest(path.join(pkg, ".codex-plugin"), "9.9.9-CODEX");
    expect(packageVersion(pkg)).toBe("9.9.9-CODEX");
  });

  it("resolves a Claude package", () => {
    const pkg = path.join(tmp, "claude-only");
    writeManifest(path.join(pkg, ".claude-plugin"), "1.1.1-CLAUDE");
    expect(packageVersion(pkg)).toBe("1.1.1-CLAUDE");
  });

  it("returns null for a directory with neither, without throwing", () => {
    const pkg = path.join(tmp, "neither");
    fs.mkdirSync(pkg, { recursive: true });
    expect(packageVersion(pkg)).toBeNull();
  });

  it("resolves the Codex marketplace layout, where the manifest sits under plugins/guild", () => {
    const mkt = path.join(tmp, "codex-marketplace");
    writeManifest(path.join(mkt, "plugins", "guild", ".codex-plugin"), "2.3.2");
    expect(packageVersion(mkt)).toBe("2.3.2");
    expect(packageVersion(path.join(mkt, "plugins", "guild"))).toBe("2.3.2");
  });
});

describe("codexCachePluginDir picks the just-installed version", () => {
  let cache: string;
  const dir = (v: string) => path.join(cache, "plugins", "cache", "guild", "guild", v);

  beforeAll(() => {
    cache = fs.mkdtempSync(path.join(os.tmpdir(), "guild-cxsel-"));
    for (const v of ["2.10.0", "2.3.2", "2.2.0"]) writeManifest(path.join(dir(v), ".codex-plugin"), v);
    const base = Date.UTC(2026, 0, 1) / 1000;
    fs.utimesSync(dir("2.10.0"), base, base);
    fs.utimesSync(dir("2.3.2"), base + 100, base + 100);
    fs.utimesSync(dir("2.2.0"), base + 200, base + 200); // just-installed
  });
  afterAll(() => {
    if (cache) fs.rmSync(cache, { recursive: true, force: true });
  });

  it("newest mtime wins, not filesystem or version order", () => {
    expect(path.basename(codexCachePluginDir(cache) ?? "")).toBe("2.2.0");
  });

  it("tracks a change in which version is newest", () => {
    const t = Date.UTC(2026, 5, 1) / 1000;
    fs.utimesSync(dir("2.3.2"), t, t);
    expect(path.basename(codexCachePluginDir(cache) ?? "")).toBe("2.3.2");
  });

  it("an empty or absent cache yields null so the caller falls back", () => {
    const none = fs.mkdtempSync(path.join(os.tmpdir(), "guild-nocache-"));
    expect(codexCachePluginDir(none)).toBeNull();
    fs.mkdirSync(path.join(none, "plugins", "cache", "guild"), { recursive: true });
    expect(codexCachePluginDir(none)).toBeNull();
    fs.rmSync(none, { recursive: true, force: true });
  });

  it("the shipped core is compiled and is what install.sh runs", () => {
    expect(fs.existsSync(CORE)).toBe(true);
    expect(fs.readFileSync(INSTALL_SH, "utf8")).toContain("installer/dist/guild-installer.js");
  });
});

describe("host-native discovery on --update with no receipts", () => {
  let home: string;
  let codexHome: string;
  let receipts: string;

  beforeEach(() => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "guild-disc-"));
    home = path.join(base, "home");
    codexHome = path.join(base, "codex");
    receipts = path.join(base, "receipts");
    fs.mkdirSync(home, { recursive: true });
  });

  function runUpdate(): string {
    try {
      execFileSync("bash", [INSTALL_SH, "--update"], {
        encoding: "utf8",
        env: { ...process.env, HOME: home, CODEX_HOME: codexHome, GUILD_RECEIPTS_DIR: receipts },
        stdio: ["ignore", "pipe", "pipe"],
      });
      return "";
    } catch (e) {
      const err = e as { stderr?: string; stdout?: string };
      return String(err.stderr ?? "") + String(err.stdout ?? "");
    }
  }

  it("does NOT report an install for an EMPTY codex cache dir", () => {
    // A bare directory is not an install. The first attempt reported it as one.
    fs.mkdirSync(path.join(codexHome, "plugins", "cache", "guild"), { recursive: true });
    const out = runUpdate();
    expect(out).toMatch(/No host-native Guild Stack install detected/);
    expect(out).not.toMatch(/Detected a HOST-NATIVE Codex install/);
  });

  it("detects a real Codex payload and, for a LOCAL marketplace, does not advise `marketplace upgrade`", () => {
    writeManifest(path.join(codexHome, "plugins", "cache", "guild", "guild", "2.2.0", ".codex-plugin"), "2.2.0");
    fs.writeFileSync(
      path.join(codexHome, "config.toml"),
      '[marketplaces.guild]\nsource_type = "local"\nsource = "/somewhere/dist/codex-marketplace"\n'
    );
    const out = runUpdate();
    expect(out).toMatch(/Detected a HOST-NATIVE Codex install \(version 2\.2\.0\)/);
    // The command that would FAIL for a local source must not be the advice.
    expect(out).not.toMatch(/codex plugin marketplace upgrade/);
    expect(out).toMatch(/NORMAL install \(not --update\)/);
  });

  it("advises `marketplace upgrade` when the source IS git", () => {
    writeManifest(path.join(codexHome, "plugins", "cache", "guild", "guild", "2.3.2", ".codex-plugin"), "2.3.2");
    fs.writeFileSync(
      path.join(codexHome, "config.toml"),
      '[marketplaces.guild]\nsource_type = "git"\nsource = "https://github.com/lookatitude/guild.git"\n'
    );
    expect(runUpdate()).toMatch(/codex plugin marketplace upgrade/);
  });

  it("reads Claude's AUTHORITATIVE registry, not directory names", () => {
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(reg, { recursive: true });
    fs.writeFileSync(
      path.join(reg, "installed_plugins.json"),
      JSON.stringify({ version: 2, plugins: { "guild@guild": [{ scope: "user", version: "2.3.2" }] } })
    );
    expect(runUpdate()).toMatch(/Detected a HOST-NATIVE Claude Code install/);
  });

  it("does NOT false-positive on an EMPTY plugin array", () => {
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(reg, { recursive: true });
    fs.writeFileSync(
      path.join(reg, "installed_plugins.json"),
      JSON.stringify({ version: 2, plugins: { "guild@guild": [] } })
    );
    expect(runUpdate()).not.toMatch(/Detected a HOST-NATIVE Claude Code install/);
  });

  it("does NOT false-positive on the string appearing in unrelated metadata", () => {
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(reg, { recursive: true });
    fs.writeFileSync(
      path.join(reg, "installed_plugins.json"),
      JSON.stringify({ version: 2, plugins: {}, notes: 'saw "guild@guild" once' })
    );
    expect(runUpdate()).not.toMatch(/Detected a HOST-NATIVE Claude Code install/);
  });

  it("does NOT treat MALFORMED json containing the string as an install", () => {
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(reg, { recursive: true });
    fs.writeFileSync(path.join(reg, "installed_plugins.json"), '{ "plugins": { "guild@guild": [ {} ');
    expect(runUpdate()).not.toMatch(/Detected a HOST-NATIVE Claude Code install/);
  });

  it("does NOT count an entry with no version/installPath — [{}] is not an install", () => {
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(reg, { recursive: true });
    fs.writeFileSync(
      path.join(reg, "installed_plugins.json"),
      JSON.stringify({ version: 2, plugins: { "guild@guild": [{}] } })
    );
    expect(runUpdate()).not.toMatch(/Detected a HOST-NATIVE Claude Code install/);
  });

  it("does NOT count a project-scoped entry for a DIFFERENT project", () => {
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(reg, { recursive: true });
    fs.writeFileSync(
      path.join(reg, "installed_plugins.json"),
      JSON.stringify({
        version: 2,
        plugins: { "guild@guild": [{ scope: "project", projectPath: "/somewhere/else", version: "2.3.2" }] },
      })
    );
    expect(runUpdate()).not.toMatch(/Detected a HOST-NATIVE Claude Code install/);
  });

  it("DOES count a registry-V1 OBJECT entry (no scope field, no array) — round-1 false negative", () => {
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(reg, { recursive: true });
    fs.writeFileSync(
      path.join(reg, "installed_plugins.json"),
      JSON.stringify({ version: 1, plugins: { "guild@guild": { installPath: "/x/guild", isLocal: false } } })
    );
    expect(runUpdate()).toMatch(/Detected a HOST-NATIVE Claude Code install/);
  });

  it("DOES count a project-scoped entry whose path differs only by a trailing slash", () => {
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(reg, { recursive: true });
    fs.writeFileSync(
      path.join(reg, "installed_plugins.json"),
      JSON.stringify({
        version: 2,
        plugins: { "guild@guild": [{ scope: "project", projectPath: process.cwd() + "/", version: "2.3.2" }] },
      })
    );
    expect(runUpdate()).toMatch(/Detected a HOST-NATIVE Claude Code install/);
  });

  it("DOES count a user-scoped entry with a version", () => {
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(reg, { recursive: true });
    fs.writeFileSync(
      path.join(reg, "installed_plugins.json"),
      JSON.stringify({ version: 2, plugins: { "guild@guild": [{ scope: "user", version: "2.3.2" }] } })
    );
    expect(runUpdate()).toMatch(/Detected a HOST-NATIVE Claude Code install/);
  });

  it("rejects TOML headers with trailing junk and near-miss names; accepts quoted/spaced", () => {
    // All four spellings Codex accepts, first hit wins, as the installer reads them.
    const probe = (toml: string) => codexGuildSourceType(toml) ?? "";
    expect(probe('[marketplaces.guild]\nsource_type = "local"\n')).toBe("local");
    expect(probe('[marketplaces."guild"]\nsource_type = "local"\n')).toBe("local");
    expect(probe("[marketplaces.'guild']\nsource_type = \"local\"\n")).toBe("local");
    expect(probe('[ marketplaces . guild ]\nsource_type = "git"\n')).toBe("git");
    expect(probe('[marketplaces.guild].junk\nsource_type = "local"\n')).toBe("");
    expect(probe("[marketplaces.guild] # my note\nsource_type = 'git'\n")).toBe("git");
    expect(probe('["marketplaces"."guild"]\nsource_type = "local"\n')).toBe("local");
    expect(probe('marketplaces.guild.source_type = "git"\nmarketplaces.guild.source = "x"\n')).toBe("git");
    expect(probe('[marketplaces]\nguild = { source_type = "local", source = "/x" }\nother = { source_type = "git" }\n')).toBe("local");
    expect(probe('marketplaces.guild = { source_type = "local", source = "/x" }\n')).toBe("local");
    expect(probe('[marketplaces.guilded]\nsource_type = "git"\n')).toBe("");
  });

  it("does NOT false-positive on a marketplace-only directory", () => {
    // The first attempt grepped top-level directory names and matched this.
    const reg = path.join(home, ".claude", "plugins");
    fs.mkdirSync(path.join(reg, "marketplaces", "guild-marketplace-only"), { recursive: true });
    fs.writeFileSync(path.join(reg, "installed_plugins.json"), JSON.stringify({ version: 2, plugins: {} }));
    const out = runUpdate();
    expect(out).not.toMatch(/Detected a HOST-NATIVE Claude Code install/);
    expect(out).toMatch(/No host-native Guild Stack install detected/);
  });
});
