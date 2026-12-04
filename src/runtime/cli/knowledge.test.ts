import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../tests/fixtures/layout-3-knowledge";
import { knowledgeMain } from "./knowledge";

let fx: KnowledgeFixture;
beforeEach(() => {
  fx = buildKnowledgeFixture();
});
afterEach(() => fx.cleanup());

function run(argv: string[], activation = RELEASED): { code: number; out: string; err: string } {
  let out = "";
  let err = "";
  const code = knowledgeMain([...argv, "--cwd", fx.project], { activation, stdout: (s) => (out += s), stderr: (s) => (err += s), ensureLayout: () => {}, env: {} });
  return { code, out, err };
}

describe("guild knowledge", () => {
  it("propose, then query finds the candidate only with --candidates", () => {
    const p = run(["propose", "--title", "Egret naming rule", "--body", "Egret services use kebab-case names."]);
    expect(p.code).toBe(0);
    const id = (JSON.parse(p.out) as { id: string }).id;
    const withC = JSON.parse(run(["query", "egret", "--candidates"]).out) as { hits: { id: string; unapproved: boolean }[] };
    expect(withC.hits.find((h) => h.id === id)?.unapproved).toBe(true);
    const plain = JSON.parse(run(["query", "egret"]).out) as { hits: { id: string }[] };
    expect(plain.hits.some((h) => h.id === id)).toBe(false);
  });

  it("get, neighbors, status and sweep answer as JSON", () => {
    const got = run(["get", "wiki:decisions/use-sqlite"]);
    expect(got.code).toBe(0);
    expect((JSON.parse(got.out) as { title: string }).title).toBe("Use SQLite");
    expect(run(["get", "wiki:nope"]).code).toBe(1);
    expect(JSON.parse(run(["neighbors", "wiki:decisions/use-sqlite"]).out)).toHaveProperty("items");
    const status = JSON.parse(run(["status"]).out) as { current: { snapshot_key: string } | null; spool: unknown };
    expect(status.current?.snapshot_key).toMatch(/^[0-9a-f]{64}$/);
    expect(status.spool).toBeDefined();
    expect(JSON.parse(run(["sweep"]).out)).toHaveProperty("finalized");
  });

  it("--workspace finds a sibling's item from the project", () => {
    fx.writePage(fx.sibling, "concepts/plover.md", "# Plover\n\nThe plover cache lives in lib.");
    const res = JSON.parse(run(["query", "plover", "--workspace"]).out) as { hits: { id: string; root_label?: string }[] };
    expect(res.hits.some((h) => h.id === "wiki:concepts/plover" && h.root_label === "lib")).toBe(true);
  });

  it("refuses on an inactive root and on a bad usage", () => {
    const r = run(["query", "sqlite"], { layout: 3, released: false });
    expect(r.code).toBe(3);
    expect(run(["query"]).code).toBe(2);
    expect(run(["frobnicate"]).code).toBe(2);
  });
});
