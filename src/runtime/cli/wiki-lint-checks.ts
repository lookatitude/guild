/**
 * wiki-lint-checks — the CLI entry for the mechanical checks of `/guild:wiki lint`
 * (knowledge/sources/wiki). Compiled to runtime/scripts/wiki-lint-checks.js; the
 * old path scripts/wiki-lint-checks.ts forwards here for one release.
 *
 * Usage: wiki-lint-checks [--root <repo-root>] [--json]
 * Exit: 0 = clean · 2 = findings (never blocks; lint is advisory).
 */
import * as path from "node:path";
import { lintWiki } from "../../domains/knowledge";

function parseArgs(argv: string[]): { root: string; json: boolean } {
  let root = process.cwd();
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root" && argv[i + 1]) root = path.resolve(argv[++i]);
    else if (argv[i] === "--json") json = true;
  }
  return { root, json };
}

export function wikiLintChecksMain(argv: string[] = process.argv.slice(2)): void {
  const { root, json } = parseArgs(argv);
  const findings = lintWiki(root);
  if (json) {
    console.log(JSON.stringify({ root, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log("wiki-lint-checks: clean (0 mechanical findings)");
  } else {
    console.log(`wiki-lint-checks: ${findings.length} mechanical finding(s)\n`);
    for (const f of findings) console.log(`  [${f.check}] ${f.file} — ${f.detail}`);
  }
  process.exit(findings.length ? 2 : 0);
}

// esbuild inlines this module into other bundles, where `require.main === module`
// is true for EVERY inlined module — gate on the exact argv basename so only a direct
// `wiki-lint-checks` invocation runs the CLI, never a bundle that merely imports this file.
if (
  require.main === module &&
  /^wiki-lint-checks\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")
) {
  wikiLintChecksMain();
}
