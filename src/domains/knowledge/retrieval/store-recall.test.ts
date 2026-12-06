/**
 * Knowledge core: one code path answers every recall on a layout 3 root, and a
 * candidate never reaches a context bundle or the intake block.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../../../tests/fixtures/layout-3-knowledge";
import { phaseStartRecall } from "../context/phase-start";
import { recall } from "./recall";
import { createLocalStore } from "../index/store-local";
import { intakeKnowledgeBlock, storeHitPath, storeRecall } from "./store-recall";

let fx: KnowledgeFixture;
beforeEach(() => {
  fx = buildKnowledgeFixture();
});
afterEach(() => fx.cleanup());

describe("one code path answers every recall", () => {
  it("recall(), the phase-start bundle and the intake block all answer from the store's query core", () => {
    fx.writePage(fx.project, "concepts/heron.md", "# Heron\n\nThe heron rule covers ingestion order.");
    const store = createLocalStore({ root: fx.project, activation: RELEASED, composite: null });
    const core = store.querySync({ text: "heron", limit: 10 }).hits.map(storeHitPath);
    expect(core).toContain("concepts/heron.md");

    const r = recall("heron", { cwd: fx.project, activation: RELEASED, limit: 10 });
    expect(r.source).toBe("knowledge-store");
    expect(r.chunks.map((c) => c.source_path)).toEqual(core);

    const start = phaseStartRecall("heron", { cwd: fx.project, phase: "build", cell_id: "c1", activation: RELEASED });
    expect(start.lane_bundle.hits.map((h) => h.path)).toEqual(core.map((p) => `wiki:${p}`));

    const block = intakeKnowledgeBlock("heron", { cwd: fx.project, activation: RELEASED });
    expect(block.cited).toContain("wiki:concepts/heron");
    expect(block.text).toContain("concepts/heron.md");
  });

  it("a category recall keeps only that wiki category", () => {
    const r = recall("sqlite snapshot", { cwd: fx.project, activation: RELEASED, category: "decisions" });
    expect(r.chunks.length).toBeGreaterThan(0);
    expect(r.chunks.every((c) => c.source_path.startsWith("decisions/"))).toBe(true);
  });

  it("an inactive root keeps the layout 2 recall path", () => {
    const r = recall("sqlite", { cwd: fx.project, activation: { layout: 3, released: false } });
    expect(r.source).not.toBe("knowledge-store");
  });
});

describe("candidates stay out of bundles and the intake block", () => {
  it("a proposed candidate is found with the option and absent from a default query, a context bundle and the intake block", () => {
    const store = createLocalStore({ root: fx.project, activation: RELEASED, composite: null });
    const receipt = store.proposeSync({ title: "Osprey retry rule", body: "Retry osprey uploads three times." });
    expect(store.querySync({ text: "osprey", include_candidates: true }).hits.map((h) => h.id)).toContain(receipt.id);
    expect(store.querySync({ text: "osprey" }).hits.map((h) => h.id)).not.toContain(receipt.id);
    expect(storeRecall("osprey", { cwd: fx.project, activation: RELEASED }).hits).toEqual([]);

    const start = phaseStartRecall("osprey retry", { cwd: fx.project, phase: "build", cell_id: "c1", activation: RELEASED });
    expect(JSON.stringify(start.lane_bundle)).not.toContain("candidate:");
    expect(JSON.stringify(start.lane_bundle)).not.toContain("Osprey retry rule");

    const block = intakeKnowledgeBlock("osprey retry", { cwd: fx.project, activation: RELEASED });
    expect(block.cited).toEqual([]);
    expect(block.text).not.toContain("Osprey");
  });
});
