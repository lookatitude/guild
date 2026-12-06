/**
 * src/runtime/installer/render.ts — render the host packages once per
 * channel group, and read what a rendered package registers.
 *
 * The renderer is bundled into the compiled installer, so rendering needs no
 * tsx, npx or npm on the user's machine.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { buildHostPackages } from "../../../scripts/build-host-packages";
import { hostSpec } from "./hosts";
import { findOnPath, runFile, type Env } from "./platform";

export interface RenderedGroup {
  channel: "stable" | "beta";
  ref: string;
  source: string;
  commit: string | null;
  dist: string;
  /** true when the dist is a temporary folder (dry-run) to delete afterwards. */
  temporary: boolean;
}

export function renderPackages(source: string, dist: string, generatedAt: string): void {
  const result = buildHostPackages({
    root: source,
    distRoot: dist,
    generatedAt,
    gates: true,
    syncClaudeInstall: false,
    checkClaudeInstall: false,
  });
  if (!result.gateOk) throw new Error(`package render gates failed: ${result.reasons.join("; ")}`);
}

export function sourceCommit(source: string, env: Env): string | null {
  const git = findOnPath("git", env);
  if (!git) return null;
  const r = runFile(git, ["-C", source, "rev-parse", "HEAD"], { env, timeoutMs: 30_000 });
  const sha = r.stdout.trim();
  return r.status === 0 && /^[0-9a-f]{40,64}$/.test(sha) ? sha : null;
}

export function packageVersion(dir: string): string | null {
  for (const rel of [".claude-plugin/plugin.json", ".codex-plugin/plugin.json", "plugin.json", "plugins/guild/.codex-plugin/plugin.json", "gemini-extension.json", "qwen-extension.json", ".factory-plugin/plugin.json"]) {
    try {
      const v = (JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8")) as { version?: unknown }).version;
      if (typeof v === "string" && v) return v;
    } catch {
      // try the next manifest
    }
  }
  return null;
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function keysOf(v: unknown): string[] {
  return v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v as object) : [];
}

/** The package folder a host installs from, under a rendered dist root. */
export function packageDir(dist: string, host: string): string {
  return path.join(dist, hostSpec(host).distDir);
}

/**
 * The hook events and MCP servers a host's rendered package registers, as
 * "hook:<Event>" and "mcp:<name>". Plugin-carried registrations count: an
 * update that adds one widens what the user consented to.
 */
export function packageRegistrations(dist: string, host: string, scope: "user" | "project"): string[] {
  const out = new Set<string>();
  const add = (prefix: string, names: string[]) => names.forEach((n) => out.add(`${prefix}:${n}`));
  const hooksOf = (file: string) => {
    const j = readJson(file);
    add("hook", keysOf(j?.["hooks"] ?? null));
  };
  switch (host) {
    case "claude-code-cli":
    case "claude-code-desktop": {
      const pkg = path.join(dist, "claude-code");
      hooksOf(path.join(pkg, "hooks", "hooks.json"));
      add("mcp", keysOf(readJson(path.join(pkg, ".mcp.json"))?.["mcpServers"]));
      break;
    }
    case "codex-cli": {
      const pkg = path.join(dist, "codex-marketplace", "plugins", "guild");
      const manifest = readJson(path.join(pkg, ".codex-plugin", "plugin.json"));
      const hooksRel = typeof manifest?.["hooks"] === "string" ? (manifest["hooks"] as string) : null;
      if (hooksRel) hooksOf(path.join(pkg, hooksRel));
      add("mcp", keysOf(manifest?.["mcpServers"]));
      break;
    }
    case "github-copilot": {
      const pkg = path.join(dist, "github-copilot");
      const manifest = readJson(path.join(pkg, "plugin.json"));
      const hooksRel = typeof manifest?.["hooks"] === "string" ? (manifest["hooks"] as string) : null;
      if (hooksRel) hooksOf(path.join(pkg, hooksRel));
      add("mcp", keysOf(manifest?.["mcpServers"]));
      add("mcp", keysOf(readJson(path.join(pkg, ".mcp.json"))?.["mcpServers"]));
      break;
    }
    case "gemini-cli":
    case "qwen-code": {
      const pkg = path.join(dist, hostSpec(host).distDir);
      hooksOf(path.join(pkg, "hooks", "hooks.json"));
      add("mcp", keysOf(readJson(path.join(pkg, host === "gemini-cli" ? "gemini-extension.json" : "qwen-extension.json"))?.["mcpServers"]));
      break;
    }
    case "factory-droid": {
      const pkg = path.join(dist, "factory-droid");
      hooksOf(path.join(pkg, "hooks", "hooks.json"));
      add("mcp", keysOf(readJson(path.join(pkg, "mcp.json"))?.["mcpServers"]));
      break;
    }
    case "goose":
      hooksOf(path.join(dist, "goose", "hooks", "hooks.json"));
      for (const reg of hostSpec(host).registrations) if (reg.scope === scope) out.add(reg.id);
      break;
    default:
      for (const reg of hostSpec(host).registrations) if (reg.scope === scope) out.add(reg.id);
  }
  return [...out].sort();
}
