import * as fs from "node:fs";
import * as path from "node:path";
import { ingestSimilarity } from "../../domains/knowledge";
import { clearIngestPause, recordIngestPause } from "../../domains/security";
import { ensureStorageLayout } from "../../domains/state";

// ── CLI entry ─────────────────────────────────────────────────────────────────
//
// Usage (from wiki-ingest SKILL.md §BM25 + learn-graph SKILL.md §5):
//
//   npx tsx src/runtime/cli/ingest-similarity.ts \
//     --cwd <repo-root> --category <target-category> \
//     --title "<candidate title>" --content-file <path-to-candidate-text>
//
// Prints `{ top_score, top_path, gate, should_pause, probe_hit, probe_patterns,
// pause_reason }` as JSON to stdout (D-PROBE: a directive-probe hit forces
// should_pause:true — fail-closed; the skill's pause channel blocks the write).
// Exits 0 always (gate decision is surfaced in the JSON, not the exit code).
// Guard: require.main === module so the library import path is unaffected.
export function runIngestSimilarityCli(): void {
  const argv = process.argv.slice(2);
  let cwd = process.env["GUILD_CWD"] ?? process.cwd();
  ensureStorageLayout(cwd, { detectOnly: true });
  let category = "";
  let title = "";
  let contentFile = "";
  let clearPause = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if ((arg === "--cwd") && argv[i + 1]) { cwd = argv[++i]!; }
    else if ((arg === "--category") && argv[i + 1]) { category = argv[++i]!; }
    else if ((arg === "--title") && argv[i + 1]) { title = argv[++i]!; }
    else if ((arg === "--content-file") && argv[i + 1]) { contentFile = argv[++i]!; }
    else if (arg.startsWith("--cwd=")) { cwd = arg.slice("--cwd=".length); }
    else if (arg.startsWith("--category=")) { category = arg.slice("--category=".length); }
    else if (arg.startsWith("--title=")) { title = arg.slice("--title=".length); }
    else if (arg.startsWith("--content-file=")) { contentFile = arg.slice("--content-file=".length); }
    else if (arg === "--clear-pause") { clearPause = true; }
  }

  // Operator resume: the user chose supersede / skip / proceed. PreToolUse routes
  // this command to `ask`, so the clear is the operator's, not the model's.
  if (clearPause) {
    const cleared = clearIngestPause(cwd, contentFile ? path.resolve(cwd, contentFile) : undefined);
    process.stdout.write(JSON.stringify({ cleared }) + "\n");
    process.exit(0);
  }

  if (!category) {
    process.stderr.write("[ingest-similarity] ERROR: --category <category> is required\n");
    process.exit(1);
  }

  let content = "";
  if (contentFile) {
    try {
      content = fs.readFileSync(contentFile, "utf8");
    } catch (e) {
      process.stderr.write(
        `[ingest-similarity] ERROR: cannot read --content-file "${contentFile}": ${String(e)}\n`,
      );
      process.exit(1);
    }
  }

  const result = ingestSimilarity(cwd, { title, content }, category);
  // The pause is state, not a verdict the skill may ignore: PreToolUse refuses a
  // write to this candidate, or under the wiki, until the operator clears it.
  if (result.should_pause && result.pause_reason !== null) {
    recordIngestPause(cwd, {
      // No content file: the entry still blocks every write under the wiki.
      candidate_path: path.resolve(cwd, contentFile || `<inline:${title}>`),
      category,
      pause_reason: result.pause_reason,
      probe_patterns: result.probe_patterns,
    });
  }
  process.stdout.write(JSON.stringify(result) + "\n");
}

if (require.main === module && /^ingest-similarity\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runIngestSimilarityCli();
}
