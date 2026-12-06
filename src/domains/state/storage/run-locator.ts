/**
 * Where a run directory is: live under .guild/runs/<id>, or archived under
 * .guild/runs/_archive/<id>. Archiving moves a run unchanged, so every reader
 * that names a run by id finds it through this locator and gets the same files.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir } from "./storage-roots";

/** The folder archived runs move into, inside the runs folder. */
export const RUN_ARCHIVE_DIR = "_archive" as const;

const RUN_ID = /^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;

export type RunLocation = "live" | "archived";

export interface LocatedRun {
  readonly run_id: string;
  readonly dir: string;
  readonly location: RunLocation;
}

export function runsRootDir(root: string): string {
  return path.join(durableGuildDir(root), "runs");
}

export function runArchiveDir(root: string): string {
  return path.join(runsRootDir(root), RUN_ARCHIVE_DIR);
}

function isRunDir(dir: string): boolean {
  try {
    const st = fs.lstatSync(dir);
    return st.isDirectory() && !st.isSymbolicLink();
  } catch {
    return false;
  }
}

/** The run's directory, live first, then archived; null when it is in neither. */
export function locateRunDir(root: string, runId: string): LocatedRun | null {
  if (!RUN_ID.test(runId)) return null;
  const live = path.join(runsRootDir(root), runId);
  if (isRunDir(live)) return { run_id: runId, dir: live, location: "live" };
  const archived = path.join(runArchiveDir(root), runId);
  if (isRunDir(archived)) return { run_id: runId, dir: archived, location: "archived" };
  return null;
}

function listIn(dir: string, location: RunLocation): LocatedRun[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((e) => e.isDirectory() && RUN_ID.test(e.name))
    .map((e) => ({ run_id: e.name, dir: path.join(dir, e.name), location }));
}

/**
 * Every run directory, live and archived, sorted by id. A run present in both
 * places is listed once, as live: a move interrupted after its copy leaves the
 * live directory authoritative.
 */
export function listRunDirs(root: string): LocatedRun[] {
  const live = listIn(runsRootDir(root), "live");
  const seen = new Set(live.map((r) => r.run_id));
  const archived = listIn(runArchiveDir(root), "archived").filter((r) => !seen.has(r.run_id));
  return [...live, ...archived].sort((a, b) => (a.run_id < b.run_id ? -1 : a.run_id > b.run_id ? 1 : 0));
}
