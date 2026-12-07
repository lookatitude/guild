/**
 * wiki-lint-knowledge — the CLI entry for the knowledge-graph lint (L8).
 *
 * Usage: npx tsx src/runtime/cli/wiki-lint-knowledge.ts <graph.json> [--json]
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { type GraphNode, lintKnowledgeNodes } from "../../domains/knowledge";

// esbuild inlines this module into other bundles, where `require.main === module`
// is true for EVERY inlined module — gate on the exact argv basename so only a direct
// `wiki-lint-knowledge` invocation runs the CLI, never a bundle that merely imports this file.
if (
  require.main === module &&
  /^wiki-lint-knowledge\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")
) {
  const argv = process.argv.slice(2);
  const graphPath = argv[0];

  if (!graphPath) {
    process.stderr.write(
      "Usage: npx tsx src/runtime/cli/wiki-lint-knowledge.ts <graph.json> [--json]\n",
    );
    process.exit(1);
  }

  const useJson = argv.includes("--json");

  let graph: { nodes?: unknown[] };
  try {
    graph = JSON.parse(fs.readFileSync(path.resolve(graphPath), "utf8"));
  } catch (err) {
    process.stderr.write(`[wiki-lint-knowledge] ERROR reading graph: ${err}\n`);
    process.exit(1);
  }

  const nodes = Array.isArray(graph.nodes) ? (graph.nodes as GraphNode[]) : [];
  const findings = lintKnowledgeNodes(nodes);

  if (useJson) {
    process.stdout.write(JSON.stringify({ findings }, null, 2) + "\n");
  } else if (findings.length === 0) {
    process.stdout.write("[wiki-lint-knowledge] clean — 0 knowledge-lint findings\n");
  } else {
    process.stdout.write(`[wiki-lint-knowledge] ${findings.length} finding(s):\n`);
    for (const f of findings) {
      process.stdout.write(`  [${f.check}] ${f.nodeId} — ${f.reason}\n`);
    }
  }

  process.exit(findings.length > 0 ? 2 : 0);
}
