/**
 * workspace-federated-query — the CLI entry for the federated workspace query plan (state/workspace).
 * Run directly or through scripts/workspace/federated-query.ts.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { durableGuildDir, federatedQuery } from "../../domains/state";

// ── CLI entry point ───────────────────────────────────────────────────────────

interface ParsedArgs {
  cwd?: string;
  query?: string;
  scope?: string;
}

function parseArgs(argv: string[]): ParsedArgs {
  let cwd: string | undefined;
  let query: string | undefined;
  let scope: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cwd" && argv[i + 1]) cwd = argv[++i];
    else if (arg === "--query" && argv[i + 1]) query = argv[++i];
    else if (arg === "--scope" && argv[i + 1]) scope = argv[++i];
  }
  return { cwd, query, scope };
}

export function runFederatedQueryCli(argv: string[] = process.argv.slice(2)): void {
  const { cwd: cwdArg, query, scope } = parseArgs(argv);
  const cwd = cwdArg ?? process.env["GUILD_CWD"] ?? process.cwd();

  if (!query) {
    process.stderr.write(`[workspace/federated-query] ERROR: --query is required\n`);
    process.exit(1);
  }

  if (!fs.existsSync(path.join(durableGuildDir(cwd), "workspace.json"))) {
    process.stderr.write(
      `[workspace/federated-query] ERROR: no workspace.json at ${path.join(durableGuildDir(cwd), "workspace.json")}\n`
    );
    process.exit(1);
  }

  try {
    const plan = federatedQuery(cwd, query, scope);
    process.stdout.write(JSON.stringify(plan, null, 2) + "\n");
  } catch (e) {
    process.stderr.write(`[workspace/federated-query] ERROR: ${(e as Error).message}\n`);
    process.exit(2);
  }
}

if (require.main === module && /^workspace-federated-query\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runFederatedQueryCli();
}
