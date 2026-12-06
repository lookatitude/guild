/**
 * Knowledge core: the workspace composite store reads each child's snapshot in
 * place and labels results by root.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../../tests/fixtures/layout-3-knowledge";
import { queryWithWorkspaceScope, queryWorkspaceSync } from "./store-workspace";

let fx: KnowledgeFixture;
const realFetch = globalThis.fetch;
beforeEach(() => {
  fx = buildKnowledgeFixture();
  // No network: any fetch during a query fails the test.
  globalThis.fetch = (() => {
    throw new Error("network used");
  }) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  fx.cleanup();
});

describe("workspace composite store", () => {
  it("a query at the workspace root finds knowledge that exists only in a child, labelled with that child", () => {
    fx.writePage(fx.sibling, "concepts/kingfisher.md", "# Kingfisher\n\nOnly the lib package knows the kingfisher protocol.");
    const res = queryWorkspaceSync(fx.workspace, { text: "kingfisher" }, { activation: RELEASED, composite: null });
    const hit = res.hits.find((h) => h.id === "wiki:concepts/kingfisher");
    expect(hit?.root_label).toBe("lib");
    expect(hit?.root).toBe(fx.sibling);
  });

  it("two children with a page at the same relative path return two results", () => {
    const res = queryWorkspaceSync(fx.workspace, { text: "sqlite" }, { activation: RELEASED, composite: null });
    const same = res.hits.filter((h) => h.id === "wiki:decisions/use-sqlite");
    expect(same.map((h) => h.root_label).sort()).toEqual(["app", "lib"]);
  });

  it("a scope filter excludes a child", () => {
    const res = queryWorkspaceSync(fx.workspace, { text: "sqlite" }, { activation: RELEASED, composite: null, scope: "app" });
    expect(res.hits.some((h) => h.root_label === "lib")).toBe(false);
    expect(res.hits.some((h) => h.root_label === "app")).toBe(true);
  });

  it("a project query with workspace scope finds a sibling's item", () => {
    fx.writePage(fx.sibling, "concepts/kingfisher.md", "# Kingfisher\n\nOnly the lib package knows the kingfisher protocol.");
    const res = queryWithWorkspaceScope(fx.project, { text: "kingfisher" }, { activation: RELEASED, composite: null });
    expect(res.hits.some((h) => h.id === "wiki:concepts/kingfisher" && h.root_label === "lib")).toBe(true);
  });
});
