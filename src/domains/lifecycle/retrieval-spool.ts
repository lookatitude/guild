// The retrieval spool (authority channel seam for the knowledge server).
//
// A knowledge call that has no run authority of its own (an MCP server process)
// writes its retrieval evidence as a spool entry in the root's runtime area,
// named by the call id. The post-tool handler, which holds the session's run
// authority, moves the entries for its run into the run's retrieval ledger
// through the run-write helper and removes them only after the ledger record
// exists. The move is idempotent: a record's id is derived from the call id and
// run, so a move interrupted after the append and before the removal appends
// nothing the second time.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { createGuildStorage } from "../state";
import { withRunWrite, type RunWriteAuthority } from "./run-write";
import { RETRIEVAL_RECORD_SCHEMA, finalizeRetrievalRecordsHeld, type RetrievalRecord } from "./worker-claims";

export const RETRIEVAL_SPOOL_SCHEMA = "guild.retrieval_spool.v1" as const;

export interface RetrievalSpoolEntry {
  readonly schema_version: typeof RETRIEVAL_SPOOL_SCHEMA;
  readonly call_id: string;
  readonly run_id: string;
  readonly task_id: string | null;
  readonly worker: string | null;
  readonly at: string;
  readonly query: unknown;
  readonly results: unknown;
}

export function retrievalSpoolDir(root: string): string {
  return createGuildStorage(root, { activeRoot: root, profile: "standalone" }).runtime("retrieval-spool");
}

const entryName = (callId: string): string => `${crypto.createHash("sha256").update(callId).digest("hex").slice(0, 32)}.json`;

/** Write one spool entry; an identical entry for the same call is accepted, a different one refused. */
export function spoolRetrieval(root: string, entry: Omit<RetrievalSpoolEntry, "schema_version">): { readonly ok: boolean; readonly path: string } {
  const dir = retrievalSpoolDir(root);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, entryName(entry.call_id));
  const bytes = JSON.stringify({ schema_version: RETRIEVAL_SPOOL_SCHEMA, ...entry }) + "\n";
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, bytes, { mode: 0o600 });
  try {
    fs.linkSync(tmp, file);
    return { ok: true, path: file };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    return { ok: fs.readFileSync(file, "utf8") === bytes, path: file };
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function readEntry(file: string): RetrievalSpoolEntry | null {
  try {
    const e = JSON.parse(fs.readFileSync(file, "utf8")) as RetrievalSpoolEntry;
    return e.schema_version === RETRIEVAL_SPOOL_SCHEMA && typeof e.call_id === "string" && typeof e.run_id === "string" ? e : null;
  } catch {
    return null;
  }
}

/**
 * Move the spooled retrieval entries that name this run (or, given a call id,
 * only that call's entry) into the run's retrieval ledger, under the run lock
 * with the binding verified. Returns how many entries were moved.
 */
export function moveSpooledRetrievals(auth: RunWriteAuthority, opts: { readonly callId?: string } = {}): number {
  const dir = retrievalSpoolDir(auth.root);
  if (!fs.existsSync(dir)) return 0;
  const names = opts.callId !== undefined ? [entryName(opts.callId)] : fs.readdirSync(dir).filter((n) => n.endsWith(".json"));
  const due = names
    .map((n) => ({ file: path.join(dir, n), entry: readEntry(path.join(dir, n)) }))
    .filter((d): d is { file: string; entry: RetrievalSpoolEntry } => d.entry !== null && d.entry.run_id === auth.run_id);
  if (due.length === 0) return 0;
  return withRunWrite(auth, (runDir) => {
    for (const { file, entry } of due) {
      const record: RetrievalRecord = {
        schema_version: RETRIEVAL_RECORD_SCHEMA,
        record_id: crypto.createHash("sha256").update(`${entry.run_id}\0${entry.call_id}`).digest("hex"),
        run_id: entry.run_id,
        task_id: entry.task_id,
        worker: entry.worker,
        at: entry.at,
        query: entry.query,
        results: entry.results,
      };
      finalizeRetrievalRecordsHeld(runDir, [record]);
      fs.rmSync(file, { force: true });
    }
    return due.length;
  });
}
