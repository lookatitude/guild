// A controller's open and settled records for its cells, and the close admission that reads them.
//
// A controller records, under the run's lock, that a cell is open before it
// starts the cell's first attempt, and that it is settled as its last write.
// The open record exists before any attempt can become terminal, so there is
// never a moment at which the workers are terminal and nothing says the
// controller still has work to do. A close is refused while a cell is open and
// not settled, unless the process that opened it is dead, judged by the same
// identity check the lock uses; then the close proceeds and records the cell
// as unsettled.
//
//   runs/<run>/cells/<cell>.json   guild.cell_record.v1

import * as fs from "node:fs";
import * as path from "node:path";

import { currentHost, holderLiveness, type Liveness } from "./process-liveness";
import { withRunWrite, type RunWriteAuthority } from "./run-write";

export const CELL_RECORD_SCHEMA = "guild.cell_record.v1" as const;
export const CELL_RECORDS_DIR = "cells" as const;

export interface CellRecord {
  readonly schema_version: typeof CELL_RECORD_SCHEMA;
  readonly run_id: string;
  readonly cell_id: string;
  readonly state: "open" | "settled";
  readonly controller: { readonly pid: number; readonly host: string; readonly acquired_at: number };
  readonly opened_at: string;
  readonly settled_at: string | null;
}

/** Refused because a cell is open and its controller is not known to be dead. */
export class CellsOpenError extends Error {
  readonly diagnostic = "cells_open" as const;
  constructor(readonly run_id: string, readonly cells: readonly string[]) {
    super(`cells_open: run ${run_id} has open cells whose controller is alive (${cells.join(", ")}); no close performed`);
    this.name = "CellsOpenError";
  }
}

const SAFE_CELL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;

function cellFile(runDir: string, cellId: string): string {
  if (!SAFE_CELL.test(cellId)) throw new Error(`cell-records: invalid cell id ${JSON.stringify(cellId)}`);
  return path.join(runDir, CELL_RECORDS_DIR, `${cellId}.json`);
}

function writeAtomic(file: string, record: CellRecord): void {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(record, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file);
}

function readCell(file: string): CellRecord | null {
  try {
    const r = JSON.parse(fs.readFileSync(file, "utf8")) as CellRecord;
    return r.schema_version === CELL_RECORD_SCHEMA && (r.state === "open" || r.state === "settled") ? r : null;
  } catch {
    return null;
  }
}

/**
 * Record the cell open, under the run's lock, before its first attempt. A cell
 * already open stays as it is; a settled cell is not reopened.
 */
export function recordCellOpen(auth: RunWriteAuthority, cellId: string, now: () => string = () => new Date().toISOString()): void {
  withRunWrite(auth, (runDir) => {
    const file = cellFile(runDir, cellId);
    const existing = readCell(file);
    if (existing !== null) {
      if (existing.state === "settled") throw new Error(`cell-records: cell ${cellId} is already settled`);
      return;
    }
    writeAtomic(file, {
      schema_version: CELL_RECORD_SCHEMA,
      run_id: auth.run_id,
      cell_id: cellId,
      state: "open",
      controller: { pid: process.pid, host: currentHost(), acquired_at: Date.now() },
      opened_at: now(),
      settled_at: null,
    });
  });
}

/** Record the cell settled, under the run's lock. The controller's last write. */
export function recordCellSettled(auth: RunWriteAuthority, cellId: string, now: () => string = () => new Date().toISOString()): void {
  withRunWrite(auth, (runDir) => {
    const file = cellFile(runDir, cellId);
    const existing = readCell(file);
    if (existing === null) throw new Error(`cell-records: cell ${cellId} was never recorded open`);
    if (existing.state === "settled") return;
    writeAtomic(file, { ...existing, state: "settled", settled_at: now() });
  });
}

/** Every cell record of the run. */
export function readCellRecords(runDir: string): CellRecord[] {
  const dir = path.join(runDir, CELL_RECORDS_DIR);
  let names: string[];
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith(".json")).sort();
  } catch {
    return [];
  }
  return names.map((n) => readCell(path.join(dir, n))).filter((r): r is CellRecord => r !== null);
}

/**
 * Close admission; call while holding the run's lock. Throws CellsOpenError
 * when an open cell's controller is alive or cannot be judged. Returns the ids
 * of open cells whose controller is dead, which the close records as unsettled.
 */
export function admitCloseForCells(runDir: string, runId: string, liveness: (c: CellRecord["controller"]) => Liveness = (c) => holderLiveness(c)): string[] {
  const blocking: string[] = [];
  const unsettled: string[] = [];
  for (const cell of readCellRecords(runDir)) {
    if (cell.state === "settled") continue;
    if (liveness(cell.controller) === "dead") unsettled.push(cell.cell_id);
    else blocking.push(cell.cell_id);
  }
  if (blocking.length > 0) throw new CellsOpenError(runId, blocking);
  return unsettled;
}
