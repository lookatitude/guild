/**
 * gate-evidence.ts — whether a gate decision still holds, and where a
 * continuation finds the receipts and reports it relies on.
 *
 * A gate record's `digests` maps each file the gate read to its digest when the
 * gate was decided: the key is a path relative to the root (POSIX separators),
 * the value `sha256:<hex>` of the file's bytes, or `absent` for a file the gate
 * found missing. A record holds when its outcome is `passed` and every file it
 * read still has that digest. A run-relative key (`.guild/runs/<run>/...`) is
 * resolved through the run locator, so it keeps working after the run is
 * archived.
 *
 * The receipt resolver looks in the run's own handoffs folder, then for each
 * lane the run records as inherited, in the lane's originating run, read-only.
 * An inherited receipt is accepted only while its digest and its lane's plan
 * entry still match what the inheritance recorded. Gate reports are resolved
 * the same way: the run's own file, else the file in the run its inherited gate
 * record names.
 */
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { locateRunDir } from "../state";
import { readPlanLaneEntries } from "./plan-lanes";
import { loadRunState, type LaneInheritance } from "./run-state";
import { readTransitionJournal, type GateRecord } from "./transition-journal";

/** The digest recorded for a file the gate found missing. */
export const EVIDENCE_ABSENT = "absent" as const;

const RUN_ID = /^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;

export function digestBytes(bytes: Buffer | string): string {
  return `sha256:${crypto.createHash("sha256").update(bytes).digest("hex")}`;
}

function bare(d: string): string {
  return d.startsWith("sha256:") ? d.slice("sha256:".length) : d;
}

/** True when two recorded digests name the same bytes. */
export function sameDigest(a: string, b: string): boolean {
  return bare(a) === bare(b);
}

/** The run directory's root: `<root>/.guild/runs/<id>` or `<root>/.guild/runs/_archive/<id>`. */
export function rootOfRunDir(runDir: string): string {
  const runs = path.dirname(runDir);
  const base = path.basename(runs) === "_archive" ? path.dirname(runs) : runs;
  return path.dirname(path.dirname(base));
}

/** The file an evidence key names now. */
export function resolveEvidencePath(root: string, key: string): string {
  if (path.isAbsolute(key)) return key;
  const parts = key.split("/");
  if (parts[0] === ".guild" && parts[1] === "runs" && parts[2] !== undefined && RUN_ID.test(parts[2])) {
    const located = locateRunDir(root, parts[2]);
    if (located !== null) return path.join(located.dir, ...parts.slice(3));
  }
  return path.join(root, ...parts);
}

/** The digest of the file an evidence key names, or `absent`. */
export function evidenceDigest(root: string, key: string): string {
  try {
    return digestBytes(fs.readFileSync(resolveEvidencePath(root, key)));
  } catch {
    return EVIDENCE_ABSENT;
  }
}

/** The digests of these evidence keys now, for a gate record. */
export function digestEvidence(root: string, keys: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of [...new Set(keys)].sort()) out[k] = evidenceDigest(root, k);
  return out;
}

/** The keys of a record whose files no longer have the digest the gate read. */
export function changedEvidence(root: string, digests: Readonly<Record<string, string>> | undefined): string[] {
  return Object.entries(digests ?? {})
    .filter(([k, v]) => !sameDigest(evidenceDigest(root, k), v))
    .map(([k]) => k)
    .sort();
}

/** A gate record holds when it passed and every file it read is unchanged. */
export function gateRecordHolds(root: string, record: GateRecord): boolean {
  return record.outcome === "passed" && changedEvidence(root, record.digests).length === 0;
}

/**
 * The inputs a gate would read now, as evidence keys and digests, or null when
 * the caller cannot say. The lifecycle's gateInputLister (gate-records.ts)
 * reads the gate input rows: for an inherited gate it covers the continuing
 * run's own evidence as well as the chain's, so evidence the inherited verdict
 * never saw makes the two differ.
 */
export type GateInputLister = (ctx: { root: string; run_dir: string; run_id: string; gate: string }) => Record<string, string> | null;

function sameInputs(a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>): boolean {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && sameDigest(a[k]!, b[k]!));
}

/** Each gate instance's deciding record: its last record in the journal. */
export function decidingGateRecords(runDir: string): Map<string, GateRecord> {
  const deciding = new Map<string, GateRecord>();
  for (const r of readTransitionJournal(runDir)) if (r.kind === "gate") deciding.set(r.gate, r);
  return deciding;
}

/**
 * The gate instances of this run whose deciding record no longer holds: not
 * passed, a file it read changed, or (with a lister) its inputs now differ
 * from the ones it recorded.
 */
export function gatesNotHolding(root: string, runDir: string, opts: { inputs?: GateInputLister } = {}): string[] {
  const out: string[] = [];
  const runId = path.basename(runDir);
  for (const [gate, r] of [...decidingGateRecords(runDir)].sort(([a], [b]) => a.localeCompare(b))) {
    if (!gateRecordHolds(root, r)) {
      out.push(gate);
      continue;
    }
    const now = opts.inputs?.({ root, run_dir: runDir, run_id: runId, gate }) ?? null;
    if (now !== null && !sameInputs(now, r.digests ?? {})) out.push(gate);
  }
  return out;
}

// ── Receipts ────────────────────────────────────────────────────────────────

export interface ResolvedReceipt {
  /** The receipt's file name. */
  readonly name: string;
  readonly file: string;
  /** The run whose handoffs folder holds it. */
  readonly run_id: string;
  readonly inherited: boolean;
  readonly lane_id: string | null;
}

export interface ReceiptResolution {
  readonly receipts: readonly ResolvedReceipt[];
  /** Inherited lanes whose receipt can no longer be relied on. */
  readonly refused: readonly { readonly lane_id: string; readonly reason: string }[];
}

/** The digest of a plan lane's entry, or null when the plan has no such lane. */
export function planLaneDigest(root: string, slug: string | null | undefined, laneId: string): string | null {
  if (!slug) return null;
  const entry = readPlanLaneEntries(root, slug).get(laneId);
  return entry === undefined ? null : digestBytes(entry.text);
}

/** Why an inherited lane's receipt can no longer be relied on, or null when it can. */
export function inheritedReceiptProblem(root: string, inh: LaneInheritance, laneId: string, planSlug: string | null | undefined): string | null {
  const origin = locateRunDir(root, inh.run_id);
  if (origin === null) return `originating run ${inh.run_id} is gone`;
  const file = path.join(origin.dir, "handoffs", inh.receipt);
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(file);
  } catch {
    return `receipt ${inh.receipt} is missing from ${inh.run_id}`;
  }
  if (!sameDigest(digestBytes(bytes), inh.receipt_digest)) return `receipt ${inh.receipt} changed since it was inherited`;
  const plan = planLaneDigest(root, planSlug, laneId);
  if ((plan ?? null) !== (inh.plan_lane_digest ?? null)) return `the plan entry for lane ${laneId} changed`;
  return null;
}

function ownReceipts(runDir: string): string[] {
  try {
    return fs.readdirSync(path.join(runDir, "handoffs"), { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".md"))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

/**
 * The run's lane receipts: its own handoffs, then each lane it records as
 * inherited whose receipt still holds, read in place in the originating run.
 */
export function resolveRunReceipts(runDir: string, root: string = rootOfRunDir(runDir)): ReceiptResolution {
  const runId = path.basename(runDir);
  const own = ownReceipts(runDir);
  const receipts: ResolvedReceipt[] = own.map((name) => ({ name, file: path.join(runDir, "handoffs", name), run_id: runId, inherited: false, lane_id: null }));
  const refused: { lane_id: string; reason: string }[] = [];
  const state = loadRunState(runDir);
  for (const [laneId, lane] of Object.entries(state?.lanes ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    const inh = lane.inherited_from;
    if (inh === undefined || own.includes(inh.receipt)) continue;
    const problem = inheritedReceiptProblem(root, inh, laneId, state?.plan_slug);
    if (problem !== null) {
      refused.push({ lane_id: laneId, reason: problem });
      continue;
    }
    const origin = locateRunDir(root, inh.run_id)!;
    receipts.push({ name: inh.receipt, file: path.join(origin.dir, "handoffs", inh.receipt), run_id: inh.run_id, inherited: true, lane_id: laneId });
  }
  return { receipts, refused };
}

// ── Gate reports ────────────────────────────────────────────────────────────

export interface ResolvedReport {
  readonly file: string;
  /** The run the report belongs to; its title names this run. */
  readonly run_id: string;
  readonly inherited: boolean;
}

/**
 * A gate report of this run: its own file at `rel`, else, when the run
 * inherited `gate`, the file at `rel` in the run that decided it.
 */
export function resolveGateReport(runDir: string, rel: string, gate: string, root: string = rootOfRunDir(runDir)): ResolvedReport | null {
  const own = path.join(runDir, rel);
  if (fs.existsSync(own)) return { file: own, run_id: path.basename(runDir), inherited: false };
  const from = decidingGateRecords(runDir).get(gate)?.inherited_from;
  if (from === undefined) return null;
  const origin = locateRunDir(root, from.run_id);
  if (origin === null) return null;
  const file = path.join(origin.dir, rel);
  return fs.existsSync(file) ? { file, run_id: from.run_id, inherited: true } : null;
}
