import { describe, expect, it } from "bun:test";
import { RESOURCE_CLASSES, type ArtifactPolicy } from "./storage-policy";
import { STORAGE_ARTIFACT_REGISTRY, assertRegistered, validateRegistry } from "./storage-artifact-registry";

describe("every storage area names a resource class", () => {
  it("the shipped registry is valid and every row carries a known class", () => {
    expect(validateRegistry()).toEqual([]);
    for (const row of STORAGE_ARTIFACT_REGISTRY) expect(RESOURCE_CLASSES).toContain(row.resourceClass);
  });

  it("a new storage area without a resource class is rejected", () => {
    const base = STORAGE_ARTIFACT_REGISTRY.find((r) => r.id === "wiki-page")!;
    const { resourceClass: _dropped, ...rest } = base;
    const unclassified = { ...rest, id: "new-area" } as unknown as ArtifactPolicy;
    const problems = validateRegistry([...STORAGE_ARTIFACT_REGISTRY, unclassified]);
    expect(problems.some((p) => p.includes("new-area") && p.includes("resource class"))).toBe(true);
  });

  it("a storage area with an unknown resource class is rejected", () => {
    const base = STORAGE_ARTIFACT_REGISTRY.find((r) => r.id === "wiki-page")!;
    const bogus = { ...base, id: "bogus-area", resourceClass: "scratchpad" } as unknown as ArtifactPolicy;
    expect(validateRegistry([...STORAGE_ARTIFACT_REGISTRY, bogus]).some((p) => p.includes("bogus-area"))).toBe(true);
  });

  it("resolves the class of the areas the table governs", () => {
    expect(assertRegistered("wiki-page").resourceClass).toBe("wiki");
    expect(assertRegistered("run-record").resourceClass).toBe("run_record");
    expect(assertRegistered("definition-tool").resourceClass).toBe("definitions");
    expect(assertRegistered("knowledge-candidate").resourceClass).toBe("knowledge");
    expect(() => assertRegistered("no-such-area")).toThrow();
  });
});
