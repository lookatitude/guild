/**
 * Gate records from gate input manifests, and the input lister that tells
 * whether a recorded gate still rests on what it would read now.
 *
 * A manifest-backed gate (one with a row in GATE_INPUT_ROWS) is recorded from
 * its manifest: the manifest is written into the run, and the journal record
 * names every file input the manifest found present, with its digest. The
 * worktree identity and the TaskCell tree are not files; they stay in the
 * manifest, which the record cites in its reason.
 *
 * The lister answers for one gate of one run: the run's own current inputs
 * for that gate, plus, for a gate inherited along a continuation, the files of
 * earlier runs that the inherited record read, digested where they are now.
 * Evidence the run produced after the verdict (a receipt, a dispatch audit
 * record) is then an input the record never saw, and the gate no longer holds.
 */
import * as path from "node:path";

import { sealSet } from "../kernel";
import { decidingGateRecords, digestEvidence, gatesNotHolding, type GateInputLister } from "./gate-evidence";
import { GATE_INPUT_ROWS, buildGateManifest, currentGateInputs, runPlanSlug, writeGateManifest, type GateInput, type GateInputManifest } from "./gate-inputs";
import type { CloseGateReconciler } from "./run-lifecycle";
import { appendGateRecord, currentRoutingSeq, readTransitionJournal, type GateRecord } from "./transition-journal";

const RUN_KEY = /^\.guild\/runs\/(run-[A-Za-z0-9][A-Za-z0-9._-]{0,191})\//;

/** Inputs that are not files: they live in the manifest only. */
const NON_FILE_KINDS: ReadonlySet<GateInput["kind"]> = sealSet(new Set<GateInput["kind"]>(["worktree", "taskcell-records"]));

/** The file inputs of a manifest that are present, as evidence keys and digests. */
export function manifestGateDigests(m: Pick<GateInputManifest, "inputs">): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of m.inputs) if (!NON_FILE_KINDS.has(i.kind) && i.digest !== null) out[i.ref] = i.digest;
  return out;
}

/** Whether a gate is decided on a gate input manifest. */
export function isManifestGate(gate: string): boolean {
  return Object.prototype.hasOwnProperty.call(GATE_INPUT_ROWS, gate.split("@")[0] as string);
}

/**
 * Record a manifest-backed gate's outcome: write the manifest of its current
 * inputs into the run, then append the gate record that names them. The
 * caller holds the run's write authority.
 */
export function recordManifestGate(
  root: string,
  runDir: string,
  gate: string,
  opts: { outcome?: string; checkpoint?: number } = {},
): { record: GateRecord; manifest: { path: string; digest: string } } {
  const runId = path.basename(runDir);
  if (!isManifestGate(gate)) throw new Error(`gate ${gate} is not decided on an input manifest`);
  const m = buildGateManifest(root, runId, gate, { checkpoint: opts.checkpoint ?? currentRoutingSeq(runDir) });
  const manifest = writeGateManifest(runDir, m);
  const record = appendGateRecord(runDir, {
    run_id: runId,
    gate,
    outcome: opts.outcome ?? "passed",
    digests: manifestGateDigests(m),
    reason: `Gate inputs: ${manifest.digest}`,
    ...(opts.checkpoint !== undefined ? { checkpoint: opts.checkpoint } : {}),
  });
  return { record, manifest };
}

/**
 * The inputs a manifest-backed gate would read now for this run: its own
 * current inputs, and for an inherited record, the earlier runs' files that
 * record read. Null for a gate without an input row.
 */
export const gateInputLister: GateInputLister = ({ root, run_dir, run_id, gate }) => {
  if (!isManifestGate(gate)) return null;
  const own = manifestGateDigests({ inputs: currentGateInputs(root, run_id, gate, runPlanSlug(root, run_id)) });
  const rec = decidingGateRecords(run_dir).get(gate);
  if (rec?.inherited_from === undefined) return own;
  const earlier = Object.keys(rec.digests ?? {}).filter((k) => {
    const m = RUN_KEY.exec(k);
    return m !== null && m[1] !== run_id;
  });
  return { ...digestEvidence(root, earlier), ...own };
};

/**
 * The completion check for a run: the required gates it has no record of,
 * then every recorded gate that no longer holds, judged with the input lister.
 */
export function requiredGatesBlocked(required: readonly string[]): CloseGateReconciler {
  return ({ root, run_dir }) => {
    const present = new Set(readTransitionJournal(run_dir).flatMap((r) => (r.kind === "gate" ? [r.gate] : [])));
    return [...required.filter((g) => !present.has(g)), ...gatesNotHolding(root, run_dir, { inputs: gateInputLister })];
  };
}
