/**
 * The `## Lane:` entries of a plan (`.guild/plan/<slug>.md`), by task-id. Each
 * block carries `- task-id: <id>` and `- owner: <name>`. Teams reads the owner
 * map from here; a continuation compares a lane's entry text with the one its
 * parked run was built against.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir } from "../state";

/** One `## Lane:` block of a plan: its owner and the block's exact text. */
export interface PlanLaneEntry {
  readonly owner: string;
  readonly text: string;
}

/**
 * The plan's lanes by task-id, in plan order. A continuation compares a lane's
 * entry text with the one its parked run was built against.
 */
export function readPlanLaneEntries(guildRoot: string, slug: string): Map<string, PlanLaneEntry> {
  const map = new Map<string, PlanLaneEntry>();
  let raw: string;
  try {
    raw = fs.readFileSync(path.join(durableGuildDir(guildRoot), "plan", `${slug}.md`), "utf8");
  } catch {
    return map; // no plan → empty map (reader-side validation handles this)
  }

  // BLOCK-SCOPED parse (hardened, MINOR-C): partition the plan at `## Lane:` headings
  // (tolerating leading indentation), then within EACH block take the FIRST `- task-id:`
  // and the FIRST `- owner:` regardless of their order. Block-scoping prevents
  // cross-block mis-pairing; first-of-each prevents a stray later `- owner:`/`- task-id:`
  // in the same block from grabbing the wrong partner. A block missing either field is
  // skipped (can't form a pair). Per guild:plan's contract: task-id is unique per lane,
  // owner is the exact specialist slug, one owner per lane.
  const lines = raw.split("\n");
  const blocks: string[][] = [];
  let current: string[] | null = null;
  for (const line of lines) {
    if (/^\s*##\s+Lane:/.test(line)) {
      current = [line];
      blocks.push(current);
      continue;
    }
    if (current) current.push(line);
  }

  for (const block of blocks) {
    let taskId: string | null = null;
    let owner: string | null = null;
    for (const line of block) {
      if (taskId === null) {
        const m = line.match(/^\s*-\s*task-id:\s*(\S+)/);
        if (m) { taskId = m[1]; continue; }
      }
      if (owner === null) {
        const m = line.match(/^\s*-\s*owner:\s*(\S+)/);
        if (m) { owner = m[1]; continue; }
      }
      if (taskId !== null && owner !== null) break; // both found — done with this block
    }
    // The entry's text stops at the next heading that is not a lane's subheading.
    const end = block.findIndex((line, i) => i > 0 && /^\s*#{1,2}\s/.test(line));
    const text = (end < 0 ? block : block.slice(0, end)).join("\n").trimEnd();
    if (taskId && owner && !map.has(taskId)) map.set(taskId, { owner, text });
  }
  return map;
}
