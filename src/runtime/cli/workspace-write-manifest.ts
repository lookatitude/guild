/**
 * workspace-write-manifest — the CLI entry for the workspace manifest writer (state/workspace).
 * Run directly or through scripts/workspace/write-manifest.ts; config supplies the mode reader.
 */
import * as fs from "node:fs";
import { writeManifest, type WorkspaceMode, type WorkspaceModeReader } from "../../domains/state";
import { resolveWorkspaceMode } from "../../domains/config";

// ── CLI entry point ───────────────────────────────────────────────────────────

function parseArgs(argv: string[]): { cwd?: string; mode?: WorkspaceMode } {
  let cwd: string | undefined;
  let mode: WorkspaceMode | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cwd" && argv[i + 1]) {
      cwd = argv[++i];
    } else if (arg === "--mode" && argv[i + 1]) {
      const v = argv[++i];
      if (v === "auto" || v === "on" || v === "off") mode = v;
    }
  }
  return { cwd, mode };
}

export function runWriteWorkspaceManifestCli(readMode: WorkspaceModeReader, argv: string[] = process.argv.slice(2)): void {
  const { cwd: cwdArg, mode } = parseArgs(argv);
  const cwd = cwdArg ?? process.env["GUILD_CWD"] ?? process.cwd();

  if (!fs.existsSync(cwd) || !fs.statSync(cwd).isDirectory()) {
    process.stderr.write(`[workspace/write-manifest] ERROR: --cwd "${cwd}" is not a directory\n`);
    process.exit(1);
  }

  try {
    const written = writeManifest(cwd, mode, readMode);
    process.stdout.write(written + "\n");
  } catch (e) {
    process.stderr.write(`[workspace/write-manifest] ERROR: ${(e as Error).message}\n`);
    process.exit(2);
  }
}

if (require.main === module && /^workspace-write-manifest\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runWriteWorkspaceManifestCli(resolveWorkspaceMode);
}
