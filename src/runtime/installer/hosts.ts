/**
 * src/runtime/installer/hosts.ts — the installer's host table.
 *
 * One row per installable identity: how it is detected, which scopes it
 * supports, how it is installed, how it is verified and uninstalled, and the
 * evidence level per capability. Detection signals and config roots come from
 * the 3.4.0 Hosts design (documentation read 2026-11-29); nothing here was
 * observed on a host unless the evidence says "verified".
 *
 * The refused surfaces are listed separately: they are recognized so that a
 * request naming one is refused before anything is rendered or written.
 */

import { deepFreeze } from "../../domains/kernel";

export type EvidenceLevel = "verified" | "documented" | "declared";

export type ConfigBase = "home" | "xdg-config" | "codex-home" | "appdata";

export interface ConfigDir {
  base: ConfigBase;
  rel: string;
}

export interface AppBundle {
  /** macOS bundle name under /Applications or ~/Applications. */
  mac?: string;
  /** Windows folder under %LOCALAPPDATA% (or %LOCALAPPDATA%\Programs). */
  win?: string;
}

export type InstallMethod =
  | "plugin-command"
  | "desktop-shared"
  | "package-dir"
  | "package-copy-plugin"
  | "agents-file"
  | "agents-file-shared-config";

/**
 * A config registration Guild makes outside the host's plugin mechanism.
 * The write strategy follows the order in the design: the host's own add
 * command, else a Guild-owned file in a folder the host reads, else an
 * in-place edit of one shared file.
 */
export interface RegistrationSpec {
  id: string;
  kind: "mcp" | "hook";
  scope: "user" | "project";
  /** Case 1: the host command that adds the entry (argv after the binary). */
  addCommand?: string[];
  /** Case 2: a folder of files the host reads; Guild writes its own file there. */
  hookFolder?: string;
  /** Case 3: the one shared file, relative to the config root, and the JSON key path. */
  sharedFile?: { rel: string; keyPath: string[] };
  /** Extra fields the host's MCP entry carries beside command and args. */
  entryFields?: Record<string, string>;
}

export interface HostSpec {
  id: string;
  label: string;
  aliases: string[];
  detect: {
    binaries: string[];
    /** Present only when the binary is shared with other products. */
    subcommandProbe?: string[];
    configDirs: ConfigDir[];
    apps: AppBundle[];
    /** Legacy project marker folders in the current directory. */
    markers: string[];
  };
  /** argv after the binary that prints a version; null when the host has none. */
  versionArgs: string[] | null;
  method: InstallMethod;
  scope: { user: boolean; project: boolean; limit?: string };
  /** argv after the binary that lists installed plugins; null when unavailable. */
  verifyArgs: string[] | null;
  /** Host commands that remove Guild, in order; null when the host has none. */
  uninstall: string[][] | null;
  uninstallEvidence: EvidenceLevel | null;
  registrations: RegistrationSpec[];
  evidence: Record<string, EvidenceLevel>;
  /** Folder name under the rendered dist root. */
  distDir: string;
}

export const PLUGIN_SPEC = "guild@guild";
export const MARKETPLACE_NAME = "guild";
/** Stands for the receipt's package folder in an uninstall argv. */
export const PACKAGE_DIR_ARG = "<package-dir>";

/** Case 3 limit, printed in the plan table whenever an in-place edit is planned. */
export const IN_PLACE_LIMIT =
  "An editor that writes the file in place during the write is preserved (its bytes land in the backup link and are re-merged). " +
  "An editor that replaces the file by rename between the backup link and Guild's rename loses its version; this is not recoverable. " +
  "Close the host before installing.";

export const INSTALLER_HOSTS: readonly HostSpec[] = deepFreeze<HostSpec[]>([
  {
    id: "claude-code-cli",
    label: "Claude Code",
    aliases: ["claude", "claude-code"],
    detect: { binaries: ["claude"], configDirs: [{ base: "home", rel: ".claude" }], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "plugin-command",
    scope: {
      user: true,
      project: true,
      limit: "with --project the plugin is enabled for the project, but the marketplace registration stays user-level",
    },
    verifyArgs: ["plugin", "list"],
    uninstall: [["plugin", "uninstall", PLUGIN_SPEC], ["plugin", "marketplace", "remove", MARKETPLACE_NAME]],
    uninstallEvidence: "documented",
    registrations: [],
    evidence: { hooks: "verified", mcp: "verified", skills: "verified" },
    distDir: "claude-code",
  },
  {
    id: "claude-code-desktop",
    label: "Claude desktop app, Code tab",
    aliases: ["claude-desktop", "claude-code-desktop"],
    detect: {
      binaries: [],
      configDirs: [],
      apps: [{ mac: "Claude.app", win: "AnthropicClaude" }],
      markers: [],
    },
    versionArgs: null,
    method: "desktop-shared",
    scope: { user: true, project: false, limit: "the Code tab reads the user-level Claude Code plugin registry" },
    verifyArgs: ["plugin", "list"],
    uninstall: [["plugin", "uninstall", PLUGIN_SPEC], ["plugin", "marketplace", "remove", MARKETPLACE_NAME]],
    uninstallEvidence: "documented",
    registrations: [],
    evidence: { hooks: "documented", mcp: "documented", skills: "documented" },
    distDir: "claude-code",
  },
  {
    id: "codex-cli",
    label: "Codex CLI",
    aliases: ["codex", "codex-plugin"],
    detect: { binaries: ["codex"], configDirs: [{ base: "codex-home", rel: "" }], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "plugin-command",
    scope: { user: true, project: false },
    verifyArgs: ["plugin", "list"],
    // Verified live on codex-cli 0.172.0: evidence/host-proofs/codex/2026-12-04-darwin-arm64-uninstall.json
    uninstall: [["plugin", "remove", PLUGIN_SPEC], ["plugin", "marketplace", "remove", MARKETPLACE_NAME]],
    uninstallEvidence: "verified",
    registrations: [],
    evidence: { "PreToolUse/deny": "verified", hooks: "documented", mcp: "documented", skills: "documented" },
    distDir: "codex-marketplace",
  },
  {
    id: "github-copilot",
    label: "GitHub Copilot CLI",
    aliases: ["copilot", "gh-copilot"],
    detect: { binaries: ["copilot"], configDirs: [{ base: "home", rel: ".copilot" }], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "package-copy-plugin",
    scope: { user: true, project: false },
    verifyArgs: ["plugin", "list"],
    uninstall: [["plugin", "uninstall", PLUGIN_SPEC], ["plugin", "marketplace", "remove", MARKETPLACE_NAME]],
    uninstallEvidence: "documented",
    registrations: [],
    evidence: { hooks: "documented", mcp: "documented", skills: "documented" },
    distDir: "github-copilot",
  },
  {
    id: "pi-cli",
    label: "Pi CLI",
    aliases: ["pi"],
    detect: { binaries: ["pi"], configDirs: [{ base: "home", rel: ".pi" }], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "plugin-command",
    scope: { user: true, project: false },
    verifyArgs: null,
    // `pi remove <source>` takes the same source `pi install` was given.
    uninstall: [["remove", PACKAGE_DIR_ARG]],
    uninstallEvidence: "verified",
    // The package's extensions/guild.js loads the hook shim; `pi install` registers the package.
    registrations: [{ id: "hook:pi-extension", kind: "hook", scope: "user", addCommand: ["install", PACKAGE_DIR_ARG] }],
    evidence: { hooks: "verified", mcp: "documented", skills: "documented" },
    distDir: "pi",
  },
  {
    id: "antigravity-cli",
    label: "Antigravity CLI",
    aliases: ["antigravity", "antigravity-2", "agy"],
    detect: {
      binaries: ["agy"],
      configDirs: [
        { base: "home", rel: ".gemini/antigravity-cli" },
        { base: "home", rel: ".gemini/antigravity" },
      ],
      apps: [{ mac: "Antigravity.app", win: "Programs/Antigravity" }],
      markers: [],
    },
    versionArgs: ["--version"],
    method: "plugin-command",
    scope: {
      user: true,
      project: false,
      limit: "agy plugin install writes ~/.gemini/config/plugins/guild/ only; a workspace plugin (.agents/plugins/) is an app and IDE copy, not a CLI command",
    },
    verifyArgs: ["plugin", "list"],
    // agy names an installed plugin by plugin.json "name", which is "guild".
    uninstall: [["plugin", "uninstall", "guild"]],
    uninstallEvidence: "verified",
    registrations: [],
    evidence: { "PreToolUse/deny": "verified", hooks: "documented", mcp: "documented", skills: "documented" },
    distDir: "antigravity",
  },
  {
    id: "agents-file",
    label: "Universal AGENTS.md package",
    aliases: ["agents", ".agents"],
    detect: { binaries: [], configDirs: [], apps: [], markers: [] },
    versionArgs: null,
    method: "package-dir",
    scope: { user: true, project: true, limit: "renders a package only; nothing is written outside the rendered folder" },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    registrations: [],
    evidence: { instructions: "documented" },
    distDir: "agents",
  },
  {
    id: "cursor",
    label: "Cursor",
    aliases: ["cursor-agent"],
    detect: {
      binaries: ["agent", "cursor-agent"],
      configDirs: [{ base: "home", rel: ".cursor" }],
      apps: [{ mac: "Cursor.app", win: "Programs/cursor" }],
      markers: [],
    },
    versionArgs: ["--version"],
    method: "package-dir",
    scope: { user: true, project: false },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    // Guild writes ~/.cursor/hooks.json whole when it is absent or Guild's; otherwise it prints the entries.
    registrations: [{ id: "hook:hooks.json", kind: "hook", scope: "user", hookFolder: ".cursor" }],
    evidence: { hooks: "documented", mcp: "documented", skills: "documented" },
    distDir: "cursor",
  },
  {
    id: "opencode",
    label: "OpenCode",
    aliases: [],
    detect: { binaries: ["opencode"], configDirs: [{ base: "xdg-config", rel: "opencode" }], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "package-dir",
    scope: { user: true, project: false },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    // Guild owns plugins/guild.js in OpenCode's config folder; it loads the hook shim from the package.
    registrations: [{ id: "hook:guild-plugin", kind: "hook", scope: "user", hookFolder: "opencode/plugins" }],
    evidence: { hooks: "verified", mcp: "documented", skills: "documented" },
    distDir: "opencode",
  },
  {
    id: "rovo-dev",
    label: "Rovo Dev",
    aliases: ["rovodev", "rovo"],
    detect: {
      binaries: ["acli"],
      subcommandProbe: ["rovodev", "--help"],
      configDirs: [{ base: "home", rel: ".rovodev" }],
      apps: [],
      markers: [],
    },
    versionArgs: ["--version"],
    method: "package-dir",
    scope: { user: true, project: false },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    // ~/.rovodev/mcp.json is the file the MCP page, the IDE page and `acli rovodev mcp`
    // name; the settings page's mcp_config.json default is the outlier.
    registrations: [
      { id: "mcp:guild-knowledge", kind: "mcp", scope: "user", sharedFile: { rel: ".rovodev/mcp.json", keyPath: ["mcpServers", "guild-knowledge"] }, entryFields: { transport: "stdio" } },
      { id: "mcp:guild-telemetry", kind: "mcp", scope: "user", sharedFile: { rel: ".rovodev/mcp.json", keyPath: ["mcpServers", "guild-telemetry"] }, entryFields: { transport: "stdio" } },
    ],
    evidence: { hooks: "declared", mcp: "documented", skills: "documented" },
    distDir: "rovo-dev",
  },
  {
    id: "kiro",
    label: "Kiro",
    aliases: [],
    detect: {
      binaries: ["kiro-cli"],
      configDirs: [{ base: "home", rel: ".kiro" }],
      apps: [{ mac: "Kiro.app", win: "Programs/Kiro" }],
      markers: [".kiro"],
    },
    versionArgs: ["--version"],
    method: "agents-file",
    scope: { user: true, project: true },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    registrations: [],
    evidence: { instructions: "documented" },
    distDir: "agents",
  },
  {
    id: "qoder",
    label: "Qoder",
    aliases: [],
    detect: {
      binaries: ["qoder"],
      configDirs: [{ base: "home", rel: ".qoder" }],
      apps: [{ mac: "Qoder.app", win: "Programs/Qoder" }],
      markers: [".qoder"],
    },
    versionArgs: ["--version"],
    method: "agents-file",
    scope: { user: true, project: true },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    registrations: [],
    evidence: { instructions: "documented" },
    distDir: "agents",
  },
  {
    id: "trae",
    label: "Trae",
    aliases: ["trae-cn"],
    detect: {
      binaries: [],
      configDirs: [
        { base: "home", rel: ".trae" },
        { base: "home", rel: ".trae-cn" },
      ],
      apps: [{ mac: "Trae.app", win: "Programs/Trae" }],
      markers: [".trae"],
    },
    versionArgs: null,
    method: "agents-file-shared-config",
    scope: {
      user: true,
      project: true,
      limit: "Trae documents MCP config per project only (.trae/mcp.json), so the MCP entries are written only with --project",
    },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    registrations: [
      { id: "mcp:guild-knowledge", kind: "mcp", scope: "project", sharedFile: { rel: ".trae/mcp.json", keyPath: ["mcpServers", "guild-knowledge"] } },
      { id: "mcp:guild-telemetry", kind: "mcp", scope: "project", sharedFile: { rel: ".trae/mcp.json", keyPath: ["mcpServers", "guild-telemetry"] } },
    ],
    evidence: { instructions: "documented", mcp: "documented" },
    distDir: "agents",
  },
  // 3.4.0 third slice. Evidence levels follow each host's proof under evidence/host-proofs/.
  {
    id: "gemini-cli",
    label: "Gemini CLI",
    aliases: ["gemini"],
    // ~/.gemini alone is not Gemini CLI's: Antigravity keeps its config under it too.
    detect: { binaries: ["gemini"], configDirs: [{ base: "home", rel: ".gemini/extensions" }], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "plugin-command",
    scope: { user: true, project: false, limit: "gemini extensions install writes ~/.gemini/extensions/guild only" },
    verifyArgs: ["extensions", "list"],
    // Gemini names an installed extension by gemini-extension.json "name", which is "guild".
    uninstall: [["extensions", "uninstall", "guild"]],
    uninstallEvidence: "verified",
    registrations: [],
    evidence: { "PreToolUse/deny": "verified", hooks: "verified", mcp: "documented", skills: "documented" },
    distDir: "gemini",
  },
  {
    id: "devin-desktop",
    label: "Devin Desktop",
    aliases: ["devin", "windsurf"],
    detect: {
      binaries: [],
      configDirs: [{ base: "home", rel: ".config/devin" }],
      apps: [{ mac: "Devin.app", win: "Programs/Devin" }],
      markers: [".devin"],
    },
    versionArgs: null,
    method: "package-dir",
    scope: {
      user: true,
      project: true,
      limit: "user scope edits the hooks key of ~/.config/devin/config.json in place; project scope writes .devin/hooks.v1.json",
    },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    registrations: [
      { id: "hook:config.json", kind: "hook", scope: "user", sharedFile: { rel: ".config/devin/config.json", keyPath: ["hooks"] } },
      { id: "hook:hooks.v1.json", kind: "hook", scope: "project", hookFolder: ".devin" },
    ],
    evidence: { hooks: "documented", mcp: "documented", skills: "documented" },
    distDir: "devin",
  },
  {
    id: "factory-droid",
    label: "Factory Droid",
    aliases: ["droid", "factory"],
    detect: { binaries: ["droid"], configDirs: [{ base: "home", rel: ".factory" }], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "plugin-command",
    scope: { user: true, project: false },
    verifyArgs: ["plugin", "list", "--scope", "user"],
    uninstall: [["plugin", "uninstall", PLUGIN_SPEC, "--scope", "user"], ["plugin", "marketplace", "remove", MARKETPLACE_NAME]],
    uninstallEvidence: "verified",
    registrations: [],
    evidence: { hooks: "documented", mcp: "documented", skills: "documented" },
    distDir: "factory-droid",
  },
  {
    id: "qwen-code",
    label: "Qwen Code",
    aliases: ["qwen"],
    detect: { binaries: ["qwen"], configDirs: [{ base: "home", rel: ".qwen" }], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "plugin-command",
    scope: { user: true, project: false, limit: "qwen extensions install writes ~/.qwen/extensions/guild only" },
    verifyArgs: ["extensions", "list"],
    uninstall: [["extensions", "uninstall", "guild"]],
    uninstallEvidence: "verified",
    registrations: [],
    evidence: { "PreToolUse/deny": "verified", hooks: "verified", mcp: "documented", skills: "documented" },
    distDir: "qwen",
  },
  {
    id: "cline",
    label: "Cline",
    aliases: ["cline-cli"],
    detect: { binaries: ["cline"], configDirs: [{ base: "home", rel: ".cline" }], apps: [], markers: [".clinerules"] },
    versionArgs: ["--version"],
    method: "package-dir",
    scope: { user: true, project: false, limit: "plugins load in the Cline CLI, SDK and Kanban, not in the VS Code or JetBrains extensions" },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    // Guild owns ~/.cline/plugins/guild.js; it loads the hook shim from the package.
    registrations: [{ id: "hook:guild-plugin", kind: "hook", scope: "user", hookFolder: ".cline/plugins" }],
    evidence: { "PreToolUse/deny": "verified", hooks: "verified", mcp: "documented", skills: "documented" },
    distDir: "cline",
  },
  {
    id: "amp",
    label: "Amp",
    aliases: ["ampcode"],
    detect: { binaries: ["amp"], configDirs: [{ base: "xdg-config", rel: "amp" }], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "package-dir",
    scope: { user: true, project: false },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    // Guild owns <config>/amp/plugins/guild.js; it loads the hook shim from the package.
    registrations: [{ id: "hook:guild-plugin", kind: "hook", scope: "user", hookFolder: "amp/plugins" }],
    evidence: { hooks: "documented", mcp: "documented", skills: "documented" },
    distDir: "amp",
  },
  {
    id: "goose",
    label: "Goose",
    aliases: ["goose-cli"],
    detect: { binaries: ["goose"], configDirs: [{ base: "xdg-config", rel: "goose" }], apps: [{ mac: "Goose.app", win: "Programs/Goose" }], markers: [] },
    versionArgs: ["--version"],
    method: "package-dir",
    scope: { user: true, project: false },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    // The package folder itself is the plugin: Guild owns ~/.agents/plugins/guild/.
    registrations: [{ id: "hook:goose-plugin", kind: "hook", scope: "user", hookFolder: ".agents/plugins" }],
    evidence: { "PreToolUse/deny": "verified", hooks: "verified", mcp: "declared", skills: "documented" },
    distDir: "goose",
  },
  {
    id: "aider",
    label: "Aider",
    aliases: ["aider-chat"],
    detect: { binaries: ["aider"], configDirs: [], apps: [], markers: [] },
    versionArgs: ["--version"],
    method: "agents-file",
    scope: { user: true, project: true, limit: "Aider has no hooks, MCP or plugins; Guild renders the AGENTS.md package and Aider reads it with --read" },
    verifyArgs: null,
    uninstall: null,
    uninstallEvidence: null,
    registrations: [],
    evidence: { instructions: "verified", hooks: "declared" },
    distDir: "agents",
  },
]);

/** Recognized and refused before anything is rendered or written. */
export const REFUSED_SURFACES: readonly string[] = Object.freeze([
  "claude-code-app",
  "claude-code-web",
  "codex-app",
  "claude-ai-connector",
]);

const REFUSED_ALIASES: Record<string, string> = {
  "claude-cloud": "claude-code-web",
  "claude-ai": "claude-ai-connector",
};

/** The installer's host ids, in table order. Read by the host membership test. */
export const INSTALLER_HOST_IDS: readonly string[] = Object.freeze(INSTALLER_HOSTS.map((h) => h.id));

export function hostSpec(id: string): HostSpec {
  const h = INSTALLER_HOSTS.find((x) => x.id === id);
  if (!h) throw new Error(`unknown installer host: ${id}`);
  return h;
}

export type NormalizedHost = { kind: "host"; id: string } | { kind: "refused"; id: string } | { kind: "unknown"; token: string };

export function normalizeHost(token: string): NormalizedHost {
  const t = token.trim().toLowerCase();
  if (REFUSED_SURFACES.includes(t)) return { kind: "refused", id: t };
  if (REFUSED_ALIASES[t]) return { kind: "refused", id: REFUSED_ALIASES[t] };
  for (const h of INSTALLER_HOSTS) {
    if (h.id === t || h.aliases.includes(t)) return { kind: "host", id: h.id };
  }
  return { kind: "unknown", token };
}

/**
 * The write strategy for a registration, in the design's order of preference.
 * An in-place edit is chosen only when the host has neither an add command nor
 * a folder Guild can own a file in.
 */
export function chooseWriteStrategy(reg: RegistrationSpec): "host-command" | "owned-file" | "in-place" {
  if (reg.addCommand && reg.addCommand.length > 0) return "host-command";
  if (reg.hookFolder) return "owned-file";
  if (reg.sharedFile) return "in-place";
  throw new Error(`registration ${reg.id} declares no write target`);
}
