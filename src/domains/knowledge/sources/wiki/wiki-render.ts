/**
 * Render a wiki page (frontmatter through the shared YAML dumper, then the body).
 * Kept apart from the journaled write so a reader of rendered pages (the store's
 * propose path) does not load the harvest writer.
 */

import { loadYamlApi } from "../../../kernel";

export function renderWikiPage(frontmatter: Record<string, unknown>, body: string): string {
  const keys = Object.keys(frontmatter);
  const block =
    keys.length === 0
      ? ""
      : `---\n${loadYamlApi().dump(frontmatter, { indent: 2, lineWidth: -1, sortKeys: false, noRefs: true })}---\n\n`;
  const text = body.replace(/^(?:[ \t]*\r?\n)+/, "").replace(/\s+$/, "");
  return `${block}${text}\n`;
}
