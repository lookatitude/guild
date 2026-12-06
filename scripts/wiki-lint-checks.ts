#!/usr/bin/env npx tsx
/**
 * Old path of the `/guild:wiki lint` mechanical checks, kept for one release.
 * The checks live in src/domains/knowledge; the CLI entry is
 * src/runtime/cli/wiki-lint-checks.ts.
 */
export {
  readLabelTaxonomy,
  lintWiki,
  DEFAULT_CONCERN_ENUM,
  type LabelTaxonomy,
} from "../src/domains/knowledge";
export { wikiLintChecksMain as main } from "../src/runtime/cli/wiki-lint-checks";

import { wikiLintChecksMain as main } from "../src/runtime/cli/wiki-lint-checks";

// The CLI entry carries the compiled-bundle gate. This one fires only for a
// direct TypeScript run, so a bundle never runs the CLI twice.
if (require.main === module && /\.[cm]?ts$/.test(process.argv[1] ?? "")) {
  main();
}
