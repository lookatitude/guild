/**
 * workspace-detect — the CLI entry for workspace detection (state/workspace).
 * Run directly or through scripts/workspace/detect.ts; config supplies the mode reader.
 */
import * as fs from "node:fs";
import { detect, type WorkspaceMode, type WorkspaceModeReader } from "../../domains/state";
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

export function runWorkspaceDetectCli(readMode: WorkspaceModeReader, argv: string[] = process.argv.slice(2)): void {
  const { cwd: cwdArg, mode } = parseArgs(argv);
  const cwd = cwdArg ?? process.env["GUILD_CWD"] ?? process.cwd();

  if (!fs.existsSync(cwd) || !fs.statSync(cwd).isDirectory()) {
    process.stderr.write(`[workspace/detect] ERROR: --cwd "${cwd}" is not a directory\n`);
    process.exit(1);
  }

  try {
    const result = detect(cwd, mode, readMode);
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } catch (e) {
    process.stderr.write(`[workspace/detect] ERROR: ${(e as Error).message}\n`);
    process.exit(2);
  }
}

if (require.main === module && /^workspace-detect\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runWorkspaceDetectCli(resolveWorkspaceMode);
}
