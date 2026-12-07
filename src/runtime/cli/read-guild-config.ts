/**
 * read-guild-config — the CLI entry for the resolved Guild config (config/settings).
 *   --scaffold · --validate · resolve (default)
 * Compiled to runtime/scripts/read-guild-config.js.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import {
  DEFAULTS,
  loadFileConfig,
  loadLocalOverride,
  parseArgs,
  type ResolvedConfig,
  resolveSettings,
  scaffold,
} from "../../domains/config";
import { durableGuildDir, ensureStorageLayout } from "../../domains/state";
import { GUILD_DIR_NAME } from "../../domains/state";

export function runReadGuildConfigCli(): void {
  const { cwd: cwdFlag, mode, selfBuild, modelTier, flags } = parseArgs(process.argv.slice(2));
  const cwd = cwdFlag ?? process.env["GUILD_CWD"] ?? process.cwd();
  ensureStorageLayout(cwd, { detectOnly: true });

  if (mode === "scaffold") {
    process.stdout.write(scaffold());
    return;
  }

  // ── --validate mode: run closed-key validation on the project's settings.json.
  // Uses the local loadFileConfig/loadLocalOverride path (full validation rejects).
  if (mode === "validate") {
    const { config: fileConfigRaw, rejects, source } = loadFileConfig(cwd, selfBuild);

    let fileConfig = fileConfigRaw;
    if (source === "settings.json") {
      try {
        fileConfig = loadLocalOverride(cwd, fileConfigRaw, selfBuild);
      } catch (e) {
        rejects.push((e as Error).message);
        process.stderr.write(`[read-guild-config] ERROR: ${(e as Error).message}\n`);
      }
    }

    if (source === "none") {
      process.stdout.write(`no ${GUILD_DIR_NAME}/settings.json found — built-in defaults are valid.\n`);
      return;
    }
    if (rejects.length === 0) {
      process.stdout.write(`${GUILD_DIR_NAME}/${source}: VALID (closed-key checks pass)\n`);
      return;
    }
    process.stdout.write(`${GUILD_DIR_NAME}/${source}: INVALID — ${rejects.length} violation(s):\n`);
    for (const r of rejects) process.stdout.write(`  - ${r}\n`);
    process.exit(1);
    return;
  }

  // ── resolve mode: delegate to the shared settings-resolver library.
  // This is the canonical path; all workspace inheritance and precedence
  // chain logic lives in lib/settings-resolver.ts.
  const localPath = path.join(durableGuildDir(cwd), "settings.local.json");
  let localLoadedKeys: string[] = [];

  // Surface settings.local.json INFO/ERROR log (parity with the old loader's stderr output).
  // We validate keys here before delegating to the library so the error message surfaces
  // on stderr for the CLI consumer, consistent with the original behavior.
  if (fs.existsSync(localPath)) {
    try {
      const rawLocal = JSON.parse(fs.readFileSync(localPath, "utf8")) as Record<string, unknown>;
      localLoadedKeys = Object.keys(rawLocal).filter((k) => !k.startsWith("_"));
      // Validate top-level keys against the schema (same rule as old loadLocalOverride)
      const schemaBase = DEFAULTS as unknown as Record<string, unknown>;
      const basePaths = new Set<string>();
      (function collectPaths(obj: Record<string, unknown>, prefix = ""): void {
        for (const [k, v] of Object.entries(obj)) {
          const full = prefix ? `${prefix}.${k}` : k;
          basePaths.add(full);
          if (typeof v === "object" && v !== null && !Array.isArray(v)) {
            collectPaths(v as Record<string, unknown>, full);
          }
        }
      })(schemaBase);
      for (const key of localLoadedKeys) {
        if (!basePaths.has(key)) {
          const errMsg =
            `share-dot-guild: settings.local.json key '${key}' not in settings.json schema — ` +
            `refusing to silently extend. Declare it in settings.json first (with the team default) ` +
            `or remove it from settings.local.json.`;
          process.stderr.write(`[read-guild-config] ERROR: ${errMsg}\n`);
          // Don't emit INFO — surface error only (same as original behavior)
          localLoadedKeys = []; // prevent INFO from firing below
          break;
        }
      }
      if (localLoadedKeys.length > 0) {
        process.stderr.write(
          `[read-guild-config] INFO: ${GUILD_DIR_NAME}/settings.local.json loaded — ` +
            `${localLoadedKeys.length} override key(s): ` +
            `[${localLoadedKeys.join(", ")}]\n`
        );
      }
    } catch {
      // parse error already handled inside the library
    }
  }

  const { config: resolved } = resolveSettings({
    cwd,
    flags: flags as Partial<ResolvedConfig>,
    selfBuild,
  });

  // Remap _rigorExpanded → _rigor_expanded for CLI output (backwards compat)
  const rigorExpanded = resolved._rigorExpanded;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _rigorExpanded: _drop, ...resolvedWithout } = resolved;

  const output: Record<string, unknown> = {
    ...resolvedWithout,
    _rigor_expanded: rigorExpanded,
  };

  if (modelTier !== undefined) {
    output["_model_tier_override"] = {
      tier: modelTier,
      source: "--model-tier CLI flag",
      note: "Top of tier precedence ladder: --model-tier > per-lane override > models.thresholds > built-in",
    };
  }

  process.stdout.write(JSON.stringify(output, null, 2) + "\n");
}

// The argv test matters: esbuild inlines this file into other bundles, where
// `require.main === module` is true for every inlined module.
if (require.main === module && /^read-guild-config\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runReadGuildConfigCli();
}
