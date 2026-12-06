/**
 * recall — the CLI entry for protected recall (knowledge/retrieval).
 * Compiled to runtime/scripts/recall.js; skills/context-assemble drives it.
 */
import * as path from "node:path";
import {
  type ConsumerKind,
  phaseStartRecall,
  recall,
  recordKnowledgeUse,
  resolveCompositeConfig,
  resolveRecallBeforeRead,
  resolveRecallScoreThreshold,
  retrievalLedgerReport,
} from "../../domains/knowledge";
import { durableGuildDir } from "../../domains/state";

// ── CLI entrypoint ────────────────────────────────────────────────────────────
//
// Used by skills/context-assemble to drive protected recall.
// Stdout: { chunks: ProtectedChunk[], directive: string | null, source }
// Exit 0 always; errors exit 1 with stderr.
//
// Flags (canonical): --query --cwd --run-id [--category --limit --run-dir]
//                   [--phase <p> --cell <id>] → + working set, BM25 via recall.backend, lane_bundle

export function runRecallCli(argv: string[] = process.argv.slice(2)): void {
  let query = "";
  let cwd = process.env["GUILD_CWD"] ?? process.cwd();
  let category: string | undefined;
  let limit = 10;
  let runId = "";
  let runDir = "";
  let phase = "";
  let cellId = "";
  let recordUse = false;
  let ledger = false;
  let useQueryId = "";
  let useResult = -1;
  let consumerKind = "";
  let consumerId = "";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if ((arg === "--query" || arg === "-q") && argv[i + 1]) { query = argv[++i]!; }
    else if (arg === "--cwd" && argv[i + 1]) { cwd = argv[++i]!; }
    else if (arg === "--category" && argv[i + 1]) { category = argv[++i]!; }
    else if (arg === "--limit" && argv[i + 1]) { limit = Math.max(1, parseInt(argv[++i]!, 10) || 10); }
    else if (arg === "--run-id" && argv[i + 1]) { runId = argv[++i]!; }
    else if (arg === "--run-dir" && argv[i + 1]) { runDir = argv[++i]!; }
    else if (arg.startsWith("--query=")) { query = arg.slice("--query=".length); }
    else if (arg.startsWith("--cwd=")) { cwd = arg.slice("--cwd=".length); }
    else if (arg.startsWith("--category=")) { category = arg.slice("--category=".length); }
    else if (arg.startsWith("--limit=")) { limit = Math.max(1, parseInt(arg.slice("--limit=".length), 10) || 10); }
    else if (arg.startsWith("--run-id=")) { runId = arg.slice("--run-id=".length); }
    else if (arg.startsWith("--run-dir=")) { runDir = arg.slice("--run-dir=".length); }
    else if (arg === "--phase" && argv[i + 1]) { phase = argv[++i]!; }
    else if (arg === "--cell" && argv[i + 1]) { cellId = argv[++i]!; }
    else if (arg.startsWith("--phase=")) { phase = arg.slice("--phase=".length); }
    else if (arg.startsWith("--cell=")) { cellId = arg.slice("--cell=".length); }
    else if (arg === "--record-use") { recordUse = true; }
    else if (arg === "--ledger") { ledger = true; }
    else if (arg === "--query-id" && argv[i + 1]) { useQueryId = argv[++i]!; }
    else if (arg === "--result" && argv[i + 1]) { useResult = /^\d{1,6}$/.test(argv[i + 1]!) ? parseInt(argv[++i]!, 10) : (i++, -1); }
    else if (arg === "--consumer-kind" && argv[i + 1]) { consumerKind = argv[++i]!; }
    else if (arg === "--consumer-id" && argv[i + 1]) { consumerId = argv[++i]!; }
  }

  // K05: record one explicit downstream use of a returned result. Exit 1 on refusal.
  if (recordUse) {
    const useRunDir = runDir || (runId ? path.join(durableGuildDir(cwd), "runs", runId) : "");
    const res = useRunDir
      ? recordKnowledgeUse({
          runDir: path.resolve(useRunDir),
          query_id: useQueryId,
          ordinal: useResult,
          consumer: { kind: consumerKind as ConsumerKind, id: consumerId },
        })
      : { ok: false as const, code: "invalid" as const, detail: "--run-id or --run-dir is required" };
    process.stdout.write(JSON.stringify(res) + "\n");
    if (!res.ok) process.exit(1);
    return;
  }

  // K05 reader: the run's retrieval ledger as M26 metrics. Exit 1 when no run is named.
  if (ledger) {
    const ledgerRunDir = runDir || (runId ? path.join(durableGuildDir(cwd), "runs", runId) : "");
    if (!ledgerRunDir) {
      process.stderr.write("[recall] ERROR: --ledger needs --run-id or --run-dir\n");
      process.exit(1);
    }
    process.stdout.write(JSON.stringify(retrievalLedgerReport(path.resolve(ledgerRunDir))) + "\n");
    return;
  }

  if (!query) {
    process.stderr.write("[recall] ERROR: --query <text> is required\n");
    process.exit(1);
  }

  // DE-4: enforce the `models.recallBeforeRead` gate (canonical: gated, default
  // true). When an operator sets it false, skip recall entirely and emit the
  // full-read path — an empty recall result — so the consumer reads the source
  // file fully (the prior full-read assembly), instead of a silently-ignored key.
  if (!resolveRecallBeforeRead(cwd)) {
    const disabled = { chunks: [], directive: null, source: "disabled", recallBeforeRead: false };
    process.stdout.write(JSON.stringify(disabled) + "\n");
    return;
  }

  // Resolve composite recall config from settings (shared with memory-adapter so the
  // config-driven default takes effect on BOTH the CLI and the host-adapter recall path).
  const composite = resolveCompositeConfig(cwd);

  // G10: resolve the read-skip threshold from settings so recall-decision telemetry
  // records the threshold actually in effect for this repo.
  const recallScoreThreshold = resolveRecallScoreThreshold(cwd);

  const result = recall(query, {
    cwd,
    category,
    limit,
    recallScoreThreshold,
    retrieval: { entry_point: "recall_cli", use_capture: "supported" },
    ...(runId ? { runId } : {}),
    ...(runDir ? { runDir } : {}),
    ...(composite ? { composite } : {}),
  });

  // KTD50 phase start: the working-set card + BM25 (through recall.backend) +
  // the lane bundle a parent may see. Additive fields; the chunks are unchanged.
  if (phase) {
    const start = phaseStartRecall(query, {
      cwd,
      phase,
      cell_id: cellId || runId || phase,
      ...(runId ? { runId } : {}),
      ...(runDir ? { runDir } : {}),
    });
    process.stdout.write(JSON.stringify({ ...result, ...start }) + "\n");
    return;
  }

  process.stdout.write(JSON.stringify(result) + "\n");
}

// esbuild inlines this module into other bundles, where `require.main === module`
// is true for EVERY inlined module — gate on the exact argv basename so only a direct
// `recall` invocation runs the CLI, never a bundle that merely imports this file.
if (
  require.main === module &&
  /^recall\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")
) {
  runRecallCli();
}
