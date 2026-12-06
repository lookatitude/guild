import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import { buildKnowledgeFixture, type KnowledgeFixture } from "../../../../tests/fixtures/layout-3-knowledge";
import { createGuildStorage } from "../../state";
import { addSegment, compactModel, decodeSegment, encodeSegment, loadModelVectors, modelDir, modelDirName, readManifest, reclaimSegments, writeSegment } from "./embedding-store";

const h = (n: number) => n.toString(16).padStart(64, "0");
const v = (...xs: number[]) => Float32Array.from(xs);

let fx: KnowledgeFixture;
beforeEach(() => {
  fx = buildKnowledgeFixture();
});
afterEach(() => fx.cleanup());

describe("embedding segments", () => {
  it("a segment is a plain binary file: header, chunk hashes, Float32 vectors; a truncated one is refused", () => {
    const seg = { model: "local/m", dimension: 3, chunks: [h(1), h(2)], vectors: [v(1, 0, 0), v(0, 0.5, 0.25)] };
    const buf = encodeSegment(seg);
    expect(buf.subarray(0, 4).toString("latin1")).toBe("GVEC");
    const back = decodeSegment(buf);
    expect(back.chunks).toEqual(seg.chunks);
    expect([...back.vectors[1]!]).toEqual([0, 0.5, 0.25]);
    expect(() => decodeSegment(buf.subarray(0, buf.length - 4))).toThrow(/truncated/);
  });

  it("each model has its own folder; an orphan file a dead job left is removed after a day, listed segments never", () => {
    const st = createGuildStorage(fx.project);
    expect(modelDirName("local/a")).not.toBe(modelDirName("local_a"));
    const e = writeSegment(st, { model: "local/m", dimension: 2, chunks: [h(1)], vectors: [v(1, 0)] });
    addSegment(st, "local/m", e, 2);
    const orphan = writeSegment(st, { model: "local/m", dimension: 2, chunks: [h(2)], vectors: [v(0, 1)] });
    expect(reclaimSegments(st, "local/m", { now: Date.now() + 2 * 86_400_000 })).toEqual([orphan.file]);
    expect(fs.existsSync(path.join(modelDir(st, "local/m"), e.file))).toBe(true);
    expect(loadModelVectors(st, "local/m").vectors.size).toBe(1);
    expect(() => addSegment(st, "local/m", writeSegment(st, { model: "local/m", dimension: 3, chunks: [h(3)], vectors: [v(1, 0, 0)] }), 3)).toThrow(/dimension/);
  });

  it("compaction keeps the vectors of retained chunks, drops the rest, and retires what it merged", () => {
    const st = createGuildStorage(fx.project);
    for (let i = 1; i <= 3; i++) addSegment(st, "local/m", writeSegment(st, { model: "local/m", dimension: 2, chunks: [h(i)], vectors: [v(i, 1)] }), 2);
    const res = compactModel(st, "local/m", new Set([h(1), h(3)]));
    expect(res.merged).toHaveLength(3);
    expect(res.kept_vectors).toBe(2);
    expect(res.dropped_vectors).toBe(1);
    const m = readManifest(st, "local/m");
    expect(m.segments.map((s) => s.file)).toEqual([res.segment!]);
    expect(m.retired.map((r) => r.file).sort()).toEqual([...res.merged].sort());
    expect([...loadModelVectors(st, "local/m").vectors.keys()].sort()).toEqual([h(1), h(3)]);
  });
});
