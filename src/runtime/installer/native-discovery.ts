/**
 * src/runtime/installer/native-discovery.ts — when --update finds no receipt,
 * name the host's own update command for a Guild install the host created.
 *
 * Codex: an installed payload is a manifest under plugins/cache/guild, not a
 * bare cache folder. Its update command depends on how the marketplace was
 * registered: Codex refuses to upgrade a local source, so a local install is
 * told to run a normal install instead.
 *
 * Claude: installed_plugins.json is the authority. An entry counts only when
 * it is an object with a version or installPath, and is user-scoped, unscoped
 * (registry v1), or project-scoped for the current directory.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { codexCachePluginDir } from "./install";
import { packageVersion } from "./render";
import { homeDir, type Env } from "./platform";
import { PLUGIN_SPEC } from "./hosts";

const KEY = (name: string) => `(?:"${name}"|'${name}'|${name})`;
const WS = "[ \\t]*";
const VALUE = `["']([^"']*)["']`;

/**
 * The marketplace source_type Codex recorded for `guild`, from config.toml.
 * Four TOML spellings Codex accepts for the same fact, first hit wins: a
 * [marketplaces.guild] table, a dotted assignment, an inline table under
 * [marketplaces], and a dotted key holding an inline table.
 */
export function codexGuildSourceType(toml: string): string | null {
  const lines = toml.split(/\r?\n/);
  const tableHeader = new RegExp(`^${WS}\\[${WS}${KEY("marketplaces")}${WS}\\.${WS}${KEY("guild")}${WS}\\]${WS}(?:#.*)?$`);
  const marketplacesHeader = new RegExp(`^${WS}\\[${WS}${KEY("marketplaces")}${WS}\\]${WS}(?:#.*)?$`);
  const anyHeader = new RegExp(`^${WS}\\[`);
  const sourceType = new RegExp(`^${WS}source_type${WS}=${WS}${VALUE}`);
  const dotted = new RegExp(`^${WS}${KEY("marketplaces")}${WS}\\.${WS}${KEY("guild")}${WS}\\.${WS}source_type${WS}=${WS}${VALUE}`);
  const inlineUnder = new RegExp(`^${WS}${KEY("guild")}${WS}=${WS}\\{.*source_type${WS}=${WS}${VALUE}`);
  const dottedInline = new RegExp(`^${WS}${KEY("marketplaces")}${WS}\\.${WS}${KEY("guild")}${WS}=${WS}\\{.*source_type${WS}=${WS}${VALUE}`);

  const inTable = (header: RegExp, line: RegExp): string | null => {
    let inside = false;
    for (const l of lines) {
      if (header.test(l)) {
        inside = true;
        continue;
      }
      if (inside && anyHeader.test(l)) inside = false;
      if (!inside) continue;
      const m = line.exec(l);
      if (m) return m[1];
    }
    return null;
  };
  const anywhere = (line: RegExp): string | null => {
    for (const l of lines) {
      const m = line.exec(l);
      if (m) return m[1];
    }
    return null;
  };
  return inTable(tableHeader, sourceType) ?? anywhere(dotted) ?? inTable(marketplacesHeader, inlineUnder) ?? anywhere(dottedInline);
}

export function claudeRegistryHasGuild(registryText: string, cwd: string): boolean {
  try {
    const r = JSON.parse(registryText) as { plugins?: Record<string, unknown> };
    const p = (r && r.plugins) || {};
    const norm = (x: unknown) => (typeof x === "string" ? x.replace(/[\\/]+$/, "") : x);
    const valid = (e: unknown): boolean => {
      if (!e || typeof e !== "object") return false;
      const o = e as Record<string, unknown>;
      if (typeof o["version"] !== "string" && typeof o["installPath"] !== "string") return false;
      return o["scope"] === undefined || o["scope"] === "user" || (o["scope"] === "project" && norm(o["projectPath"]) === norm(cwd));
    };
    return Object.keys(p).some((k) => /^guild@/.test(k) && (Array.isArray(p[k]) ? (p[k] as unknown[]).some(valid) : valid(p[k])));
  } catch {
    return false;
  }
}

/** Lines to print, and whether any host-native install was found. */
export function nativeInstallAdvice(env: Env, cwd: string): { found: boolean; lines: string[] } {
  const lines: string[] = [];
  let found = false;
  const codexHome = env["CODEX_HOME"] || path.join(homeDir(env), ".codex");
  const cached = codexCachePluginDir(codexHome);
  if (cached) {
    found = true;
    lines.push("", `  Detected a HOST-NATIVE Codex install (version ${packageVersion(cached) ?? "unknown"}).`);
    lines.push("  install.sh did not create it, so there is no receipt to update from.");
    let source: string | null = null;
    try {
      source = codexGuildSourceType(fs.readFileSync(path.join(codexHome, "config.toml"), "utf8"));
    } catch {
      source = null;
    }
    if (source === "git") {
      lines.push(`      codex plugin marketplace upgrade && codex plugin add ${PLUGIN_SPEC}`);
    } else if (source === "local") {
      lines.push("  Its marketplace is a LOCAL rendered directory, which Codex cannot refresh.");
      lines.push("  Re-render and re-register it by running a NORMAL install (not --update):");
      lines.push("      curl -fsSL https://guildstack.dev/install.sh | bash -s -- --host codex-cli");
    } else {
      lines.push(`  Could not read its marketplace source from ${path.join(codexHome, "config.toml")}.`);
      lines.push(`  If it is a git marketplace:  codex plugin marketplace upgrade && codex plugin add ${PLUGIN_SPEC}`);
      lines.push("  If it is a local directory:  re-run a normal install (not --update).");
    }
  }
  const reg = path.join(homeDir(env), ".claude", "plugins", "installed_plugins.json");
  let regText: string | null = null;
  try {
    regText = fs.readFileSync(reg, "utf8");
  } catch {
    regText = null;
  }
  if (regText !== null && claudeRegistryHasGuild(regText, cwd)) {
    found = true;
    lines.push("", `  Detected a HOST-NATIVE Claude Code install (${reg}). Use Claude:`);
    lines.push(`      claude plugin marketplace update guild && claude plugin update ${PLUGIN_SPEC}`);
  }
  if (!found) {
    lines.push("  No host-native Guild Stack install detected either.");
    lines.push("  Receipts are written by installs from this version onward; run a normal install once first.");
  }
  return { found, lines };
}
