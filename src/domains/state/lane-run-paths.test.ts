import { describe, expect, it } from "bun:test";
import { LANE_SHARED_RUN_FILES, laneRunPathOwner } from "./lane-run-paths";

const T1 = { task_id: "T1", lane_id: "lane-a" };
const NONE = { task_id: null, lane_id: null };

describe("laneRunPathOwner", () => {
  it("gives a lane its own handoff, learnings, lane folder and TaskCell folder", () => {
    expect(laneRunPathOwner("handoffs/backend-T1.md", T1)).toBe("own");
    expect(laneRunPathOwner("learnings/backend-T1.json", T1)).toBe("own");
    expect(laneRunPathOwner("lanes/lane-a/notes.md", T1)).toBe("own");
    expect(laneRunPathOwner("lanes/T1/notes.md", T1)).toBe("own");
    expect(laneRunPathOwner("lanes/lane-a/adr/0001-cache.md", T1)).toBe("own");
    expect(laneRunPathOwner("task-cells/T1/attempts/1/out.json", T1)).toBe("own");
  });

  it("shares only assumptions.md with every lane, bound or not", () => {
    for (const lane of [T1, NONE]) expect(laneRunPathOwner("assumptions.md", lane)).toBe("shared");
    expect(LANE_SHARED_RUN_FILES).toEqual(["assumptions.md"]);
    expect(Object.isFrozen(LANE_SHARED_RUN_FILES)).toBe(true);
  });

  it("refuses another lane's files and the lead's run files", () => {
    expect(laneRunPathOwner("handoffs/backend-T2.md", T1)).toBe("other");
    expect(laneRunPathOwner("handoffs/backend-XT1.md", T1)).toBe("other");
    expect(laneRunPathOwner("lanes/lane-b/notes.md", T1)).toBe("other");
    expect(laneRunPathOwner("task-cells/T2/x.json", T1)).toBe("other");
    expect(laneRunPathOwner("review.md", T1)).toBe("other");
    expect(laneRunPathOwner("adr/0001-cache.md", T1)).toBe("other");
    expect(laneRunPathOwner("lanes/lane-b/adr/0001-cache.md", T1)).toBe("other");
    expect(laneRunPathOwner("lanes/lane-a/../lane-b/x.md", T1)).toBe("other");
  });

  it("gives a lane with no bound id nothing but the shared files", () => {
    expect(laneRunPathOwner("handoffs/backend-T1.md", NONE)).toBe("other");
    expect(laneRunPathOwner("lanes/lane-a/notes.md", NONE)).toBe("other");
  });
});
