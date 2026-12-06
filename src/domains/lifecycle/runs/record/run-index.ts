/**
 * The run index, in the cache root (KTD15: derived data never lives under
 * .guild/). One summary file per run, written whole by rename, recording where
 * the run is, the presence and times of its record files, the run it
 * continues, its last activity and its effective state. Beside the summaries,
 * one empty marker file per continuation, in a folder named by the continued
 * run.
 *
 * The index is rebuildable: `syncRunIndex` compares a listing of the live and
 * archived run directories with it, recomputes every summary that is missing
 * or differs from disk, drops summaries of runs that are gone, and reconciles
 * the markers with the run meta files in both directions.
 */
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { readLifetimePolicy, type LifetimePolicy } from "../../../config";
import { createGuildStorage, listRunDirs, locateRunDir, type LocatedRun } from "../../../state";
import { readRunMeta } from "./run-meta";
import { effectiveRunState, readRunFacts, type ContinuationRef, type RunEffectiveState, type RunFacts, type RunView } from "./run-view";

export const RUN_INDEX_SCHEMA = "guild.run_index_summary.v1" as const;

export interface RunSummary extends RunFacts {
  readonly schema_version: typeof RUN_INDEX_SCHEMA;
  readonly continues: string | null;
  readonly effective_state: RunEffectiveState;
  readonly outcome: RunView["outcome"];
  readonly marked: boolean;
  readonly problems: readonly string[];
  readonly continuations: readonly ContinuationRef[];
  /** No start manifest, run meta, close record or disposition: a record-less directory from an older version. */
  readonly legacy: boolean;
}

export interface RunIndexSyncResult {
  readonly written: readonly string[];
  readonly removed: readonly string[];
  readonly markers_created: readonly string[];
  readonly markers_removed: readonly string[];
}

const RUN_ID = /^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;

export function runIndexDir(root: string): string {
  return createGuildStorage(root, { activeRoot: root, profile: "standalone" }).cache("run-index");
}

function summariesDir(root: string): string {
  return path.join(runIndexDir(root), "runs");
}

function markersDir(root: string): string {
  return path.join(runIndexDir(root), "continuations");
}

function writeWhole(file: string, body: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, body, "utf8");
  fs.renameSync(tmp, file);
}

/** The stored summary of one run, or null. */
export function readRunSummary(root: string, runId: string): RunSummary | null {
  if (!RUN_ID.test(runId)) return null;
  try {
    const v = JSON.parse(fs.readFileSync(path.join(summariesDir(root), `${runId}.json`), "utf8")) as RunSummary;
    return v?.schema_version === RUN_INDEX_SCHEMA ? v : null;
  } catch {
    return null;
  }
}

/** Every stored summary. */
export function readRunIndex(root: string): RunSummary[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(summariesDir(root));
  } catch {
    return [];
  }
  return names
    .filter((n) => n.endsWith(".json"))
    .map((n) => readRunSummary(root, n.slice(0, -".json".length)))
    .filter((s): s is RunSummary => s !== null)
    .sort((a, b) => (a.run_id < b.run_id ? -1 : 1));
}

/** Record that `childId` continues `parentId`. Created by the continuing start. */
export function createContinuationMarker(root: string, parentId: string, childId: string): void {
  if (!RUN_ID.test(parentId) || !RUN_ID.test(childId)) throw new Error("continuation marker needs two run ids");
  const dir = path.join(markersDir(root), parentId);
  fs.mkdirSync(dir, { recursive: true });
  fs.closeSync(fs.openSync(path.join(dir, childId), "a"));
}

function markerChildren(root: string, parentId: string): string[] {
  try {
    return fs.readdirSync(path.join(markersDir(root), parentId)).filter((n) => RUN_ID.test(n)).sort();
  } catch {
    return [];
  }
}

/**
 * The runs that continue `parentId`: a marker counts only when the run it names
 * exists and its meta file names `parentId`. A marker left by a start that
 * failed (its run was quarantined) does not count.
 */
export function continuationsOf(root: string, parentId: string): LocatedRun[] {
  const out: LocatedRun[] = [];
  for (const child of markerChildren(root, parentId)) {
    const located = locateRunDir(root, child);
    if (located !== null && readRunMeta(located.dir)?.continues === parentId) out.push(located);
  }
  return out;
}

/** The summary as computed from disk now. */
export function computeRunSummary(root: string, run: LocatedRun, policy: LifetimePolicy, nowMs: number, depth = 0): RunSummary {
  const facts = readRunFacts(run);
  const continuations: ContinuationRef[] =
    depth > 8
      ? []
      : continuationsOf(root, run.run_id).map((c) => ({ run_id: c.run_id, state: computeRunSummary(root, c, policy, nowMs, depth + 1).effective_state }));
  const view = effectiveRunState(facts, continuations, policy, nowMs);
  return {
    schema_version: RUN_INDEX_SCHEMA,
    ...facts,
    continues: facts.run_meta.continues,
    effective_state: view.state,
    outcome: view.outcome,
    marked: view.marked,
    problems: view.problems,
    continuations: view.continuations,
    legacy: !facts.start_manifest.present && !facts.run_meta.present && !facts.close_record.present && !facts.disposition.present,
  };
}

/** The effective state of a run by id, computed from disk; null when there is no such run. */
export function runViewById(root: string, runId: string, policy: LifetimePolicy, nowMs: number): RunSummary | null {
  const located = locateRunDir(root, runId);
  return located === null ? null : computeRunSummary(root, located, policy, nowMs);
}

/**
 * A run's effective state and outcome, now, under the root's lifetime policy:
 * what the status command, the trace server and run analysis report, so the
 * three always agree. Null when there is no such run, live or archived.
 */
export function runStateOf(root: string, runId: string, nowMs: number = Date.now()): { state: RunEffectiveState; outcome: RunView["outcome"] } | null {
  const v = runViewById(root, runId, readLifetimePolicy(root), nowMs);
  return v === null ? null : { state: v.effective_state, outcome: v.outcome };
}

const SAME_KEYS: readonly (keyof RunSummary)[] = [
  "location",
  "dir",
  "start_manifest",
  "run_meta",
  "close_record",
  "disposition",
  "binding_state",
  "run_kind",
  "last_activity_ms",
  "effective_state",
  "outcome",
  "continuations",
  "problems",
  "legacy",
];

function differs(stored: RunSummary | null, fresh: RunSummary): boolean {
  if (stored === null) return true;
  return SAME_KEYS.some((k) => JSON.stringify(stored[k]) !== JSON.stringify(fresh[k]));
}

function reconcileMarkers(root: string, runs: readonly LocatedRun[]): { created: string[]; removed: string[] } {
  const created: string[] = [];
  const removed: string[] = [];
  for (const run of runs) {
    const parent = readRunMeta(run.dir)?.continues ?? null;
    if (parent === null) continue;
    if (!markerChildren(root, parent).includes(run.run_id)) {
      createContinuationMarker(root, parent, run.run_id);
      created.push(`${parent}/${run.run_id}`);
    }
  }
  let parents: string[] = [];
  try {
    parents = fs.readdirSync(markersDir(root)).filter((n) => RUN_ID.test(n));
  } catch {
    parents = [];
  }
  for (const parent of parents) {
    for (const child of markerChildren(root, parent)) {
      const located = locateRunDir(root, child);
      if (located === null || readRunMeta(located.dir)?.continues !== parent) {
        fs.rmSync(path.join(markersDir(root), parent, child), { force: true });
        removed.push(`${parent}/${child}`);
      }
    }
  }
  return { created, removed };
}

/**
 * Runs with no stored summary. Writes nothing. An out-of-date summary is the
 * sweep's job, not an upgrade's, so it is not counted here.
 */
export function runIndexPending(root: string): string[] {
  return listRunDirs(root)
    .filter((run) => readRunSummary(root, run.run_id) === null)
    .map((run) => run.run_id);
}

/** Bring the index in line with the run directories on disk. */
export function syncRunIndex(root: string, policy: LifetimePolicy, nowMs: number): RunIndexSyncResult {
  const runs = listRunDirs(root);
  const markers = reconcileMarkers(root, runs);
  const written: string[] = [];
  const live = new Set<string>();
  for (const run of runs) {
    live.add(run.run_id);
    const fresh = computeRunSummary(root, run, policy, nowMs);
    if (differs(readRunSummary(root, run.run_id), fresh)) {
      writeWhole(path.join(summariesDir(root), `${run.run_id}.json`), `${JSON.stringify(fresh, null, 2)}\n`);
      written.push(run.run_id);
    }
  }
  const removed: string[] = [];
  let names: string[] = [];
  try {
    names = fs.readdirSync(summariesDir(root));
  } catch {
    names = [];
  }
  for (const n of names) {
    if (!n.endsWith(".json")) continue;
    const id = n.slice(0, -".json".length);
    if (!live.has(id)) {
      fs.rmSync(path.join(summariesDir(root), n), { force: true });
      removed.push(id);
    }
  }
  return { written, removed, markers_created: markers.created, markers_removed: markers.removed };
}
