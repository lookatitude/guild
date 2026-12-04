/**
 * Which files under a run a lane worker may write.
 *
 * A lane owns its handoff receipt, its learnings record, its own lane folder and
 * its TaskCell folder, all keyed by the dispatch's task id or lane id. Every lane
 * in the run may also write the named shared files and the specialist deliverable
 * folders below; the starter recipes write those today. Anything else in the run
 * belongs to the lead or to Guild's own writers.
 *
 * CONTRACT: pure. Paths are relative to the run directory, with forward slashes.
 */

/** Files every lane in a run may write. */
export const LANE_SHARED_RUN_FILES: readonly string[] = Object.freeze(["assumptions.md"]);

/** Deliverable folders the specialist starter recipes write, one slug-named file per deliverable. */
export const LANE_SHARED_RUN_FOLDERS: readonly string[] = Object.freeze([
  "adr",
  "content",
  "design",
  "qa",
  "research",
  "sales",
  "seo",
  "social",
  "tests",
  "tradeoffs",
]);

/** The dispatch's own identity for the lane: GUILD_TASK_ID and GUILD_LANE_ID. */
export interface LaneIdentity {
  readonly task_id: string | null;
  readonly lane_id: string | null;
}

export type LaneRunPathOwner = "shared" | "own" | "other";

/** Whether `inRun` is shared by every lane, this lane's own, or another writer's. */
export function laneRunPathOwner(inRun: string, lane: LaneIdentity): LaneRunPathOwner {
  const parts = inRun.split("/");
  if (parts.some((p) => p === "" || p === "." || p === "..")) return "other";
  if (parts.length === 1 && LANE_SHARED_RUN_FILES.includes(parts[0])) return "shared";
  if (parts.length >= 2 && LANE_SHARED_RUN_FOLDERS.includes(parts[0])) return "shared";
  const ids = [lane.task_id, lane.lane_id].filter((v): v is string => typeof v === "string" && v.length > 0);
  if (ids.length === 0 || parts.length < 2) return "other";
  const [area, name] = parts;
  if (area === "lanes" && parts.length >= 3 && ids.includes(name)) return "own";
  const task = lane.task_id;
  if (typeof task !== "string" || task.length === 0) return "other";
  if (area === "task-cells" && parts.length >= 3 && name === task) return "own";
  if (parts.length === 2 && area === "handoffs" && name.endsWith(`-${task}.md`)) return "own";
  if (parts.length === 2 && area === "learnings" && name.endsWith(`-${task}.json`)) return "own";
  return "other";
}
