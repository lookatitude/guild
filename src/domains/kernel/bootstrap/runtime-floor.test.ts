import { describe, expect, test } from "bun:test";
import { RUNTIME_FLOOR_REQUIREMENT, runtimeFloorViolation } from "./runtime-floor";

describe("runtime floor", () => {
  test("Bun passes whatever Node version it reports", () => {
    expect(runtimeFloorViolation({ bun: "1.4.2", node: "18.0.0" })).toBeNull();
  });

  test("Node 22.13 and later pass", () => {
    for (const node of ["22.13.0", "22.20.1", "24.0.0", "v26.13.1"]) {
      expect(runtimeFloorViolation({ node })).toBeNull();
    }
  });

  test("older Node is refused with a message naming the requirement", () => {
    for (const node of ["18.20.4", "20.19.0", "22.12.0"]) {
      const message = runtimeFloorViolation({ node });
      expect(message).not.toBeNull();
      expect(message as string).toContain(RUNTIME_FLOOR_REQUIREMENT);
      expect(message as string).toContain(node);
    }
  });

  test("an unreadable version is refused, not passed", () => {
    expect(runtimeFloorViolation({})).not.toBeNull();
    expect(runtimeFloorViolation({ node: "garbage" })).not.toBeNull();
  });
});
