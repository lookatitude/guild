// The close sequence after its commit point, its repair, and reconcile.
//
// A close changes several files and can die between any two. The close record
// (provenance.json) is the commit point: once it exists the run is closed with
// the status it states, and for a marked run it is never replaced or removed.
// Every later effect is derived from it and can be redone:
//
//   1  write the close record, once, by rename          (the commit point)
//   2  set the status in the start manifest               same value
//   3  append the terminal trace line with the record's id  skipped when present
//   4  for status closed, write the memory summary        skipped when present
//   5  close the binding, last                            already closed: no-op
//
// The close, and the sweep through repairRunClose, perform whichever of steps
// 2 to 5 are missing, under the run's lock and with no nonce. Repair writes
// only inside the run directory plus the one memory summary named by the run
// id. A run without a run meta file was closed by earlier code under other
// rules and is never rewritten: repairRunClose reports it when its files
// disagree.
//
// Reconcile settles a parked run (close record with status resumable) without
// touching its close record or binding: one disposition file created complete
// and exclusively under the run's lock is its commit point, then the memory
// summary when the status is closed. The sweep writes a summary that a dead
// reconcile left missing.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { RUN_CLOSE_RECORD_FILE, durableGuildDir, guardRunWrite, readScalarField, replaceTopLevelLine, withCloseWrites, withStableLock } from "../../../state";
import { closeRunBinding, loadRunBinding } from "../controller/run-binding";
import { writeMemorySummaryOnce } from "../lifetime/memory-lifetime";
import { isMarkedRun } from "./run-meta";
import { RUN_DISPOSITION_FILE } from "./run-view";

/** The terminal statuses a close writes. */
export type CloseStatus = "closed" | "failed" | "resumable";
const CLOSE_STATUSES: ReadonlySet<string> = new Set(["closed", "failed", "resumable"]);

/** The steps of the close after its admission checks, in order. */
export type CloseStep = 1 | 2 | 3 | 4 | 5;

/** Test seam: called after each step; a kill-point test stops the process here. */
export interface CloseFaults {
  readonly afterStep?: (step: CloseStep) => void;
}

/** The file operations the steps use; the lifecycle env's fs satisfies it. */
export interface CloseFs {
  readFile(absPath: string): string | null;
  writeFile(absPath: string, contents: string): void;
  exists(absPath: string): boolean;
  /** Append to a file; absent on an in-memory fs, which rewrites instead. */
  appendFile?(absPath: string, contents: string): void;
  /** Rename within one directory; absent on an in-memory fs, which writes in place. */
  renameFile?(from: string, to: string): void;
  /** Write a run's memory summary unless it exists or has been retired; absent on an in-memory fs. */
  writeMemorySummary?(root: string, runId: string, body: string): boolean;
}

/** The close record fields the later steps are derived from. */
export interface CloseRecordFacts {
  readonly run_id: string;
  readonly status: CloseStatus;
  readonly closed_at: string;
  readonly event_id: string;
  readonly event_at: string;
  readonly command: string | null;
  readonly initiative: string | null;
}

const RUN_DIR = (root: string, runId: string): string => path.join(durableGuildDir(root), "runs", runId);
const RECORD = (root: string, runId: string): string => path.join(RUN_DIR(root, runId), RUN_CLOSE_RECORD_FILE);
const START_MANIFEST = (root: string, runId: string): string => path.join(RUN_DIR(root, runId), "run.yaml");
const TRACE_LOG = (root: string, runId: string): string => path.join(RUN_DIR(root, runId), "logs", "v1.4-events.jsonl");


/** Read the close record's facts, or null when it is absent or unreadable. */
export function readCloseRecord(cfs: Pick<CloseFs, "readFile">, root: string, runId: string): CloseRecordFacts | null {
  const raw = cfs.readFile(RECORD(root, runId));
  if (raw === null) return null;
  try {
    const rec = JSON.parse(raw) as Record<string, unknown>;
    const ev = rec["terminal_trace_event"] as Record<string, unknown> | undefined;
    const status = rec["status"];
    if (typeof status !== "string" || !CLOSE_STATUSES.has(status)) return null;
    if (ev === undefined || ev === null || typeof ev["event_id"] !== "string") return null;
    return {
      run_id: runId,
      status: status as CloseStatus,
      closed_at: typeof rec["closed_at"] === "string" ? rec["closed_at"] : "",
      event_id: ev["event_id"],
      event_at: typeof ev["at"] === "string" ? ev["at"] : (typeof rec["closed_at"] === "string" ? rec["closed_at"] : ""),
      command: typeof rec["command"] === "string" ? rec["command"] : null,
      initiative: typeof rec["initiative"] === "string" ? rec["initiative"] : null,
    };
  } catch {
    return null;
  }
}

/**
 * Replace a file by a temporary file renamed into place. The temporary file
 * sits one directory up (for a run file, beside the run directory, outside
 * any run), so a death before the rename leaves nothing inside the run.
 */
function replaceFile(cfs: CloseFs, target: string, contents: string): void {
  if (cfs.renameFile === undefined) {
    cfs.writeFile(target, contents);
    return;
  }
  const tmp = path.join(path.dirname(path.dirname(target)), `.${path.basename(target)}-${process.pid}-${Date.now()}.tmp`);
  cfs.writeFile(tmp, contents);
  cfs.renameFile(tmp, target);
}

/**
 * Step 1: write the close record by rename. A record already present is left
 * as it is (the commit point is never replaced) unless `replace` is set, which
 * only the close of an unmarked run does. Returns whether it wrote.
 */
export function writeCloseRecordOnce(cfs: CloseFs, root: string, runId: string, contents: string, replace = false): boolean {
  const target = RECORD(root, runId);
  if (!replace && cfs.exists(target)) return false;
  replaceFile(cfs, target, contents);
  return true;
}

/** Whether the log holds a complete, valid terminal trace line with this id. */
export function hasTerminalTraceLine(log: string | null, eventId: string): boolean {
  if (log === null) return false;
  for (const line of log.split("\n")) {
    if (!line.includes(eventId)) continue;
    try {
      const ev = JSON.parse(line) as Record<string, unknown>;
      if (ev["schema_version"] === "guild.trace_event.v1" && ev["event_name"] === "run_closed" && ev["event_id"] === eventId) return true;
    } catch {
      // a fragment left by an interrupted append: not the line
    }
  }
  return false;
}

/** Render the minimal memory summary of a closed run. */
function renderSummary(facts: { run_id: string; closed_at: string; source: "close" | "reconcile"; command: string | null; initiative: string | null; operator?: string; reason?: string }): string {
  const q = (v: string | null | undefined): string => (v === null || v === undefined ? "null" : JSON.stringify(v));
  const lines = [
    "---",
    "schema_version: guild.run_summary.v1",
    `run_id: ${q(facts.run_id)}`,
    "status: closed",
    `source: ${facts.source}`,
    `closed_at: ${q(facts.closed_at)}`,
    `command: ${q(facts.command)}`,
    `initiative: ${q(facts.initiative)}`,
  ];
  if (facts.operator !== undefined) lines.push(`operator: ${q(facts.operator)}`);
  if (facts.reason !== undefined) lines.push(`reason: ${q(facts.reason)}`);
  lines.push("---", "", `# Run ${facts.run_id}`, "", facts.source === "close" ? "Closed by its close sequence." : "Reconciled as closed by an operator.", "");
  return lines.join("\n");
}

/** Write the run's memory summary unless it exists or was retired. Returns whether it wrote. */
function writeSummaryOnce(cfs: CloseFs, root: string, runId: string, body: string): boolean {
  return cfs.writeMemorySummary?.(root, runId, body) ?? false;
}

/**
 * Steps 2 to 5 for a run whose close record is `rec`, each skipped when its
 * effect is already in place. The caller holds the run's lock and runs inside
 * withCloseWrites. Returns the steps that wrote.
 */
export function completeClose(
  cfs: CloseFs,
  bindingFs: Parameters<typeof closeRunBinding>[0]["fs"],
  root: string,
  rec: CloseRecordFacts,
  faults: CloseFaults = {},
): CloseStep[] {
  const done: CloseStep[] = [];
  const runId = rec.run_id;

  // 2. The start manifest's status.
  const manifestPath = START_MANIFEST(root, runId);
  const manifest = cfs.readFile(manifestPath);
  if (manifest !== null) {
    const next = replaceTopLevelLine(manifest, "status", `status: ${rec.status}`).text;
    if (next !== manifest) {
      replaceFile(cfs, manifestPath, next);
      done.push(2);
    }
  }
  faults.afterStep?.(2);

  // 3. The terminal trace line, once, with the id from the close record. A
  // fragment left by an interrupted append is ended first, so it stays a
  // separate invalid line.
  const logPath = TRACE_LOG(root, runId);
  const log = cfs.readFile(logPath);
  if (!hasTerminalTraceLine(log, rec.event_id)) {
    const line = JSON.stringify({ schema_version: "guild.trace_event.v1", event_id: rec.event_id, event_name: "run_closed", run_id: runId, at: rec.event_at }) + "\n";
    const prefix = log !== null && log.length > 0 && !log.endsWith("\n") ? "\n" : "";
    if (cfs.appendFile !== undefined) cfs.appendFile(logPath, prefix + line);
    else cfs.writeFile(logPath, (log ?? "") + prefix + line);
    done.push(3);
  }
  faults.afterStep?.(3);

  // 4. The memory summary of a closed run.
  if (rec.status === "closed" && writeSummaryOnce(cfs, root, runId, renderSummary({ run_id: runId, closed_at: rec.closed_at, source: "close", command: rec.command, initiative: rec.initiative }))) {
    done.push(4);
  }
  faults.afterStep?.(4);

  // 5. The binding, last.
  const binding = loadRunBinding({ root, run_id: runId, fs: bindingFs });
  if (binding !== null && binding.state !== "closed") {
    closeRunBinding({ root, run_id: runId, fs: bindingFs });
    done.push(5);
  }
  faults.afterStep?.(5);
  return done;
}

// ── Real-fs seam (repair, reconcile) ────────────────────────────────────────

/** The real file system, every write into a run going through the run-write guard. */
export function realCloseFs(): CloseFs {
  return {
    readFile(p) {
      try {
        return fs.readFileSync(p, "utf8");
      } catch {
        return null;
      }
    },
    writeFile(p, contents) {
      guardRunWrite(p, () => {
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, contents, "utf8");
      });
    },
    exists: (p) => fs.existsSync(p),
    appendFile(p, contents) {
      guardRunWrite(p, () => {
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.appendFileSync(p, contents, "utf8");
      });
    },
    renameFile(from, to) {
      guardRunWrite(to, () => {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.renameSync(from, to);
      });
    },
    writeMemorySummary: (root, runId, body) => writeMemorySummaryOnce(root, runId, body).written,
  };
}

// ── Repair (the close and the sweep) ────────────────────────────────────────

export type RepairOutcome =
  | { readonly outcome: "not_started" }
  | { readonly outcome: "open" }
  | { readonly outcome: "complete"; readonly status: CloseStatus }
  | { readonly outcome: "repaired"; readonly status: CloseStatus; readonly steps: ReadonlyArray<CloseStep | "reconcile_summary"> }
  | { readonly outcome: "unmarked_consistent" }
  | { readonly outcome: "unmarked_inconsistent"; readonly detail: string };

/**
 * The sweep's repair of one run, with no nonce. For a marked run with a close
 * record: perform the missing steps 2 to 5. For a reconciled run whose
 * disposition is closed and whose memory summary is missing: write it. An
 * unmarked run is only checked and reported, never written.
 */
export function repairRunClose(root: string, runId: string, faults: CloseFaults = {}, lockTimeoutMs?: number): RepairOutcome {
  const dir = RUN_DIR(root, runId);
  const cfs = realCloseFs();
  if (!fs.existsSync(START_MANIFEST(root, runId))) return { outcome: "not_started" };
  if (!isMarkedRun(dir)) return checkUnmarked(cfs, root, runId);
  // An open run has nothing to repair; its lock is not taken (or created).
  if (!fs.existsSync(RECORD(root, runId))) return { outcome: "open" };
  return withStableLock(dir, () =>
    withCloseWrites(dir, (): RepairOutcome => {
      const rec = readCloseRecord(cfs, root, runId);
      if (rec === null) return { outcome: "open" };
      const steps: Array<CloseStep | "reconcile_summary"> = completeClose(cfs, undefined, root, rec, faults);
      if (writeReconcileSummaryIfMissing(cfs, root, runId)) steps.push("reconcile_summary");
      return steps.length > 0 ? { outcome: "repaired", status: rec.status, steps } : { outcome: "complete", status: rec.status };
    }),
    lockTimeoutMs === undefined ? {} : { timeoutMs: lockTimeoutMs },
  );
}

/** Report whether an unmarked run's close record, start manifest and binding agree. */
function checkUnmarked(cfs: CloseFs, root: string, runId: string): RepairOutcome {
  const raw = cfs.readFile(RECORD(root, runId));
  const manifest = cfs.readFile(START_MANIFEST(root, runId)) ?? "";
  const manifestStatus = readScalarField(manifest, "status") ?? null;
  const binding = loadRunBinding({ root, run_id: runId });
  if (raw === null) {
    if (manifestStatus !== null && manifestStatus !== "open") return { outcome: "unmarked_inconsistent", detail: `start manifest says ${manifestStatus} but there is no close record` };
    return { outcome: "unmarked_consistent" };
  }
  const rec = readCloseRecord(cfs, root, runId);
  if (rec === null) return { outcome: "unmarked_inconsistent", detail: "close record is unreadable or has no terminal trace event" };
  if (manifestStatus !== rec.status) return { outcome: "unmarked_inconsistent", detail: `close record says ${rec.status}, start manifest says ${String(manifestStatus)}` };
  if (binding !== null && binding.state !== "closed") return { outcome: "unmarked_inconsistent", detail: "close record exists but the binding is open" };
  if (!hasTerminalTraceLine(cfs.readFile(TRACE_LOG(root, runId)), rec.event_id)) return { outcome: "unmarked_inconsistent", detail: "no terminal trace line with the close record's id" };
  return { outcome: "unmarked_consistent" };
}

// ── Reconcile ───────────────────────────────────────────────────────────────

/** The disposition a reconcile records. */
export interface RunDisposition {
  readonly schema_version: "guild.run_disposition.v1";
  readonly run_id: string;
  readonly status: "closed" | "failed";
  readonly reason: string;
  readonly operator: string;
  readonly at: string;
}

export type ReconcileRefusal = "not_started" | "not_parked" | "already_reconciled" | "invalid_status" | "no_reason";

/** Reconcile refused; nothing written. */
export class ReconcileRefusedError extends Error {
  readonly diagnostic = "reconcile_refused" as const;
  constructor(readonly reason: ReconcileRefusal, readonly run_id: string, detail: string) {
    super(`reconcile_refused (${reason}): ${run_id}: ${detail}`);
    this.name = "ReconcileRefusedError";
  }
}

export interface ReconcileOpts {
  readonly status: string;
  readonly reason: string;
  readonly operator?: string;
  readonly now?: () => string;
  /** Test seam: called after the disposition file exists, before the summary. */
  readonly afterDisposition?: () => void;
}

function readDisposition(cfs: CloseFs, root: string, runId: string): RunDisposition | null {
  const raw = cfs.readFile(path.join(RUN_DIR(root, runId), RUN_DISPOSITION_FILE));
  if (raw === null) return null;
  try {
    const d = JSON.parse(raw) as RunDisposition;
    return d.schema_version === "guild.run_disposition.v1" && (d.status === "closed" || d.status === "failed") ? d : null;
  } catch {
    return null;
  }
}

function writeReconcileSummaryIfMissing(cfs: CloseFs, root: string, runId: string): boolean {
  const d = readDisposition(cfs, root, runId);
  if (d === null || d.status !== "closed") return false;
  const rec = readCloseRecord(cfs, root, runId);
  return writeSummaryOnce(cfs, root, runId, renderSummary({
    run_id: runId,
    closed_at: d.at,
    source: "reconcile",
    command: rec?.command ?? null,
    initiative: rec?.initiative ?? null,
    operator: d.operator,
    reason: d.reason,
  }));
}

/**
 * Reconcile a parked run: create its disposition file complete and exclusively
 * under the run's lock, then, for status closed, its memory summary. Needs no
 * nonce and never touches the close record or the binding. A run that is not
 * parked, or already has a disposition, is refused with nothing written.
 */
export function reconcileParkedRun(root: string, runId: string, opts: ReconcileOpts): RunDisposition {
  const dir = RUN_DIR(root, runId);
  const cfs = realCloseFs();
  if (opts.status !== "closed" && opts.status !== "failed") throw new ReconcileRefusedError("invalid_status", runId, `status must be closed or failed, not ${JSON.stringify(opts.status)}`);
  if (opts.reason.trim().length === 0) throw new ReconcileRefusedError("no_reason", runId, "a reason is required");
  if (!fs.existsSync(START_MANIFEST(root, runId))) throw new ReconcileRefusedError("not_started", runId, "no start manifest");
  return withStableLock(dir, () =>
    withCloseWrites(dir, () => {
      const rec = readCloseRecord(cfs, root, runId);
      if (rec === null || rec.status !== "resumable") throw new ReconcileRefusedError("not_parked", runId, rec === null ? "the run has no close record" : `the run is ${rec.status}, not parked`);
      const target = path.join(dir, RUN_DISPOSITION_FILE);
      if (fs.existsSync(target)) throw new ReconcileRefusedError("already_reconciled", runId, "the run already has a disposition");
      const disposition: RunDisposition = {
        schema_version: "guild.run_disposition.v1",
        run_id: runId,
        status: opts.status as "closed" | "failed",
        reason: opts.reason,
        operator: opts.operator ?? os.userInfo().username,
        at: (opts.now ?? (() => new Date().toISOString()))(),
      };
      // Complete before visible: the bytes go to a temporary file outside the
      // run directory, then a hard link creates the disposition, which fails if
      // one exists.
      const tmp = path.join(path.dirname(dir), `.disposition-${runId}-${process.pid}-${Date.now()}.tmp`);
      fs.writeFileSync(tmp, JSON.stringify(disposition, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
      try {
        guardRunWrite(target, () => fs.linkSync(tmp, target));
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "EEXIST") throw new ReconcileRefusedError("already_reconciled", runId, "the run already has a disposition");
        throw err;
      } finally {
        fs.rmSync(tmp, { force: true });
      }
      opts.afterDisposition?.();
      writeReconcileSummaryIfMissing(cfs, root, runId);
      return disposition;
    }),
  );
}
