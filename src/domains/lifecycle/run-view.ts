/**
 * The run view: what a run directory's files say, and the one effective state
 * every reader derives from them. Nothing here writes; a closed run is never
 * rewritten to change its state, the state is derived.
 *
 *   active      open, with activity inside the idle window
 *   stale       open and idle: the sweep parks it
 *   parked      closed as resumable, inside the abandon window
 *   abandoned   parked past the abandon window, with no continuation and no
 *               disposition; reported with the outcome failed
 *   continued   parked, and a run that continues it exists
 *   reconciled  parked, with a disposition file
 *   finished    closed as closed or failed
 *   archived    moved under runs/_archive/
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { readRunKind } from "../kernel";
import type { LifetimePolicy } from "../config";
import type { LocatedRun, RunLocation } from "../state";
import { measureRunActivityMs } from "./run-activity";
import { RUN_META_FILE, readRunMeta } from "./run-meta";

export const RUN_EFFECTIVE_STATES = Object.freeze([
  "active",
  "stale",
  "parked",
  "abandoned",
  "continued",
  "reconciled",
  "finished",
  "archived",
] as const);
export type RunEffectiveState = (typeof RUN_EFFECTIVE_STATES)[number];

/** The reconcile commit point. Written by the reconcile; read here. */
export const RUN_DISPOSITION_FILE = "disposition.json" as const;

export interface FileFact {
  readonly present: boolean;
  readonly mtime_ms: number | null;
}

export interface RunFacts {
  readonly run_id: string;
  readonly location: RunLocation;
  readonly dir: string;
  readonly start_manifest: FileFact & { readonly status: string | null };
  readonly run_meta: FileFact & { readonly protocol: number | null; readonly continues: string | null };
  readonly close_record: FileFact & { readonly status: string | null; readonly closed_at: string | null };
  readonly disposition: FileFact & { readonly status: string | null };
  readonly binding_state: string | null;
  readonly run_kind: string | null;
  readonly last_activity_ms: number;
}

export interface ContinuationRef {
  readonly run_id: string;
  readonly state: RunEffectiveState;
}

export interface RunView {
  readonly state: RunEffectiveState;
  /** The run's outcome as a reader reports it: closed, failed or resumable; null while open. */
  readonly outcome: "closed" | "failed" | "resumable" | null;
  readonly marked: boolean;
  /** Disagreements between the run's files. A marked run's are repaired by the close; an unmarked run's are only reported. */
  readonly problems: readonly string[];
  readonly continuations: readonly ContinuationRef[];
}

function fact(p: string): FileFact {
  try {
    return { present: true, mtime_ms: fs.statSync(p).mtimeMs };
  } catch {
    return { present: false, mtime_ms: null };
  }
}

function readJson(p: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(fs.readFileSync(p, "utf8")) as unknown;
    return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function manifestStatus(p: string): string | null {
  try {
    const m = /^status:\s*["']?([A-Za-z_-]+)["']?\s*$/m.exec(fs.readFileSync(p, "utf8"));
    return m?.[1] ?? null;
  } catch {
    return null;
  }
}

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** Everything the view needs from one run directory, read once. */
export function readRunFacts(run: LocatedRun): RunFacts {
  const dir = run.dir;
  const manifestPath = path.join(dir, "run.yaml");
  const meta = readRunMeta(dir);
  const close = readJson(path.join(dir, "provenance.json"));
  const disposition = readJson(path.join(dir, RUN_DISPOSITION_FILE));
  const binding = readJson(path.join(dir, "binding.json"));
  const kind = readRunKind(dir);
  return {
    run_id: run.run_id,
    location: run.location,
    dir,
    start_manifest: { ...fact(manifestPath), status: manifestStatus(manifestPath) },
    run_meta: { ...fact(path.join(dir, RUN_META_FILE)), protocol: meta?.protocol ?? null, continues: meta?.continues ?? null },
    close_record: { ...fact(path.join(dir, "provenance.json")), status: str(close?.["status"]), closed_at: str(close?.["closed_at"]) },
    disposition: { ...fact(path.join(dir, RUN_DISPOSITION_FILE)), status: str(disposition?.["status"]) },
    binding_state: str(binding?.["state"]),
    run_kind: kind === "v1" || kind === "v2" ? kind : kind === null ? null : "unreadable",
    last_activity_ms: measureRunActivityMs(dir),
  };
}

const DAY = 86_400_000;

/** When the run stopped: its close record's time, else the record file's mtime. */
export function closedAtMs(facts: RunFacts): number | null {
  if (!facts.close_record.present) return null;
  const t = facts.close_record.closed_at === null ? NaN : Date.parse(facts.close_record.closed_at);
  return Number.isNaN(t) ? facts.close_record.mtime_ms : t;
}

function problemsOf(facts: RunFacts): string[] {
  const problems: string[] = [];
  if (!facts.start_manifest.present) problems.push("no start manifest (run.yaml)");
  if (facts.close_record.present && !["closed", "failed", "resumable"].includes(facts.close_record.status ?? "")) {
    problems.push(`close record has no known status (${facts.close_record.status ?? "unreadable"})`);
  }
  if (!facts.close_record.present && facts.binding_state === "closed") problems.push("binding is closed but there is no close record");
  if (!facts.close_record.present && ["closed", "failed", "resumable"].includes(facts.start_manifest.status ?? "")) {
    problems.push(`start manifest says ${facts.start_manifest.status} but there is no close record`);
  }
  if (facts.disposition.present && facts.close_record.status !== "resumable") problems.push("disposition on a run that was not parked");
  return problems;
}

/**
 * The one effective-state function. `continuations` are the runs whose meta
 * files name this run, with their own states (see the run index).
 */
export function effectiveRunState(facts: RunFacts, continuations: readonly ContinuationRef[], policy: LifetimePolicy, nowMs: number): RunView {
  const marked = facts.run_meta.present && facts.run_meta.protocol !== null;
  const problems = problemsOf(facts);
  const base = { marked, problems, continuations };
  const status = facts.close_record.status;
  const outcome = status === "closed" || status === "failed" || status === "resumable" ? status : null;
  if (facts.location === "archived") return { ...base, state: "archived", outcome };
  if (!facts.close_record.present) {
    const idle = nowMs - facts.last_activity_ms > policy.idle_minutes * 60_000;
    return { ...base, state: idle ? "stale" : "active", outcome: null };
  }
  if (status === "closed" || status === "failed") return { ...base, state: "finished", outcome: status };
  if (status !== "resumable") return { ...base, state: "finished", outcome: null };
  if (facts.disposition.present) {
    const d = facts.disposition.status;
    return { ...base, state: "reconciled", outcome: d === "closed" || d === "failed" ? d : "resumable" };
  }
  if (continuations.length > 0) return { ...base, state: "continued", outcome: "resumable" };
  const parkedAt = closedAtMs(facts) ?? nowMs;
  if (nowMs - parkedAt > policy.abandon_days * DAY) return { ...base, state: "abandoned", outcome: "failed" };
  return { ...base, state: "parked", outcome: "resumable" };
}

/** States after which nothing more happens to the run itself. */
export function isFinishedState(state: RunEffectiveState): boolean {
  return state === "finished" || state === "reconciled" || state === "archived";
}
