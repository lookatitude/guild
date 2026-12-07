/**
 * Sharing a run, and reading a shared run as a historical record.
 *
 * Sharing never rewrites a run. The files of a run that are in the share set
 * are taken exactly as they are; the scrubber runs in check mode only, and a
 * file the current patterns would change is withheld (left untouched in the
 * run, left out of the share, and listed). Live and archived runs are found
 * through the run locator and each has its own payload consent.
 *
 * For each gate the share is checked for closure: every input the gate's
 * deciding record names is either shared or listed as not included, and a gate
 * with an input not included, or one inherited from a run that is not shared,
 * is reported elsewhere as incomplete evidence instead of passed or failed.
 *
 * A shared run answers what it concluded, never whether a pass holds now: a
 * reader in another root reports each gate's recorded outcome, labelled
 * historical, and never as current verification.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { inShareSet, readSecurityConfig, wouldScrubChange } from "../../../security";
import { durableGuildDir, locateRunDir, type RunLocation, GUILD_DIR_NAME } from "../../../state";
import { decidingGateRecords } from "../../phases/gate-evidence";
import { readRunMeta } from "./run-meta";
import { validateRunRecordDir } from "./run-record-validate";

export const RUN_SHARE_RECORD_SCHEMA = "guild.run_share_record.v1" as const;

/** Where an export puts each run's share record: beside the runs, never inside one. */
export const RUN_SHARE_RECORDS_DIR = "shared-runs" as const;

/** Repository folders under `.guild/` that a share carries when a gate read them. */
const SHARED_GUILD_DIRS: ReadonlySet<string> = new Set(["spec", "plan", "prd", "team", "initiatives", "wiki"]);

const RUN_ID = /^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;

export type SharedGateStatus = "recorded" | "incomplete_evidence";

export interface SharedGate {
  readonly gate: string;
  /** The outcome the run recorded. */
  readonly outcome: string;
  readonly status: SharedGateStatus;
  /** Inputs the gate read that the share does not carry (withheld, outside the share set, or in a run not shared). */
  readonly not_included: readonly string[];
  /** Set when the gate was inherited from a run that is not shared. */
  readonly ancestor_not_shared: string | null;
}

export interface RunShareRecord {
  readonly schema_version: typeof RUN_SHARE_RECORD_SCHEMA;
  readonly run_id: string;
  readonly location: RunLocation;
  /** The run this one continues, or null. */
  readonly continues: string | null;
  /** Run-relative (POSIX) paths shared, byte for byte. */
  readonly files: readonly string[];
  /** Run-relative paths in the share set that the current scrub patterns match: left out and untouched. */
  readonly withheld: readonly string[];
  /** Repository files under `.guild/` that a gate read and the share carries. */
  readonly repository_inputs: readonly string[];
  readonly gates: readonly SharedGate[];
}

const posix = (p: string): string => p.split(path.sep).join("/");

function walk(dir: string): string[] {
  const out: string[] = [];
  const pending = [dir];
  while (pending.length > 0) {
    const d = pending.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) pending.push(p);
      else if (e.isFile()) out.push(p);
    }
  }
  return out.sort();
}

/** The share-set files of one run, split into shared and withheld. */
function shareFilesOf(runDir: string, patterns: readonly string[]): { files: string[]; withheld: string[] } {
  const hasFlag = fs.existsSync(path.join(runDir, "share-payloads.flag"));
  const files: string[] = [];
  const withheld: string[] = [];
  for (const abs of walk(runDir)) {
    const rel = path.relative(runDir, abs);
    if (!inShareSet(rel, hasFlag)) continue;
    let content: string;
    try {
      content = fs.readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    (wouldScrubChange(content, rel, patterns) ? withheld : files).push(posix(rel));
  }
  return { files: files.sort(), withheld: withheld.sort() };
}

interface Plan {
  readonly record: RunShareRecord;
  readonly dir: string;
}

function planOne(root: string, runId: string, sharedRuns: ReadonlySet<string>, patterns: readonly string[], cache: Map<string, { files: string[]; withheld: string[] } | null>): Plan {
  const located = locateRunDir(root, runId);
  if (located === null) throw new Error(`run-share: no run ${runId}`);
  const filesOf = (id: string): { files: string[]; withheld: string[] } | null => {
    if (!cache.has(id)) {
      const dir = locateRunDir(root, id)?.dir;
      cache.set(id, dir === undefined ? null : shareFilesOf(dir, patterns));
    }
    return cache.get(id)!;
  };
  const own = filesOf(runId)!;
  const repositoryInputs = new Set<string>();
  const gates: SharedGate[] = [];
  for (const [gate, rec] of [...decidingGateRecords(located.dir)].sort(([a], [b]) => a.localeCompare(b))) {
    const notIncluded: string[] = [];
    const digests = { ...(rec.digests ?? {}) };
    // An evaluator record cites its input manifest: the manifest file is an input too.
    const manifest = digests["manifest"];
    delete digests["manifest"];
    if (manifest !== undefined) {
      const origin = rec.inherited_from?.run_id ?? runId;
      digests[`${GUILD_DIR_NAME}/runs/${origin}/gates/inputs/${gate}/${manifest.startsWith("sha256:") ? manifest.slice("sha256:".length) : manifest}.json`] = manifest;
    }
    for (const key of Object.keys(digests).sort()) {
      // An input that was absent when the gate read it, or the worktree identity, is carried by the manifest.
      if (digests[key] === "absent" || key === "worktree") continue;
      const parts = key.split("/");
      if (parts[0] === GUILD_DIR_NAME && parts[1] === "runs" && parts[2] !== undefined && RUN_ID.test(parts[2])) {
        const rel = parts.slice(3).join("/");
        const shared = sharedRuns.has(parts[2]) ? filesOf(parts[2]) : null;
        // A directory input (the TaskCell records) is carried when its files are.
        if (shared === null || !(shared.files.includes(rel) || shared.files.some((f) => f.startsWith(`${rel}/`)))) notIncluded.push(key);
      } else if (parts[0] === GUILD_DIR_NAME) {
        if (SHARED_GUILD_DIRS.has(parts[1] ?? "") && fs.existsSync(path.join(root, ...parts))) repositoryInputs.add(key);
        else notIncluded.push(key);
      }
      // A key outside .guild/ names a repository file: the repository itself carries it.
    }
    const from = rec.inherited_from?.run_id ?? null;
    const ancestorNotShared = from !== null && !sharedRuns.has(from) ? from : null;
    gates.push({
      gate,
      outcome: rec.outcome,
      status: notIncluded.length === 0 && ancestorNotShared === null ? "recorded" : "incomplete_evidence",
      not_included: notIncluded,
      ancestor_not_shared: ancestorNotShared,
    });
  }
  return {
    dir: located.dir,
    record: {
      schema_version: RUN_SHARE_RECORD_SCHEMA,
      run_id: runId,
      location: located.location,
      continues: readRunMeta(located.dir)?.continues ?? null,
      files: own.files,
      withheld: own.withheld,
      repository_inputs: [...repositoryInputs].sort(),
      gates,
    },
  };
}

/**
 * What sharing these runs together would carry, per run. Reads only: no file
 * of any run is written.
 */
export function planRunShare(root: string, runIds: readonly string[]): RunShareRecord[] {
  const patterns = readSecurityConfig(root).secrets_policy.redaction_patterns;
  const shared = new Set(runIds);
  const cache = new Map<string, { files: string[]; withheld: string[] } | null>();
  return [...shared].sort().map((id) => planOne(root, id, shared, patterns, cache).record);
}

function copyExact(src: string, dest: string): void {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  const st = fs.statSync(src);
  fs.utimesSync(dest, st.atime, st.mtime);
}

/**
 * Share runs into another root: each run's shared files copied byte for byte
 * (times kept) to the same place (live or archived), the repository inputs its
 * gates read, and one share record per run under `.guild/shared-runs/`. The
 * source is only read.
 */
export function exportRunShare(root: string, runIds: readonly string[], destRoot: string): RunShareRecord[] {
  const records = planRunShare(root, runIds);
  for (const rec of records) {
    const src = locateRunDir(root, rec.run_id)!.dir;
    const destDir = path.join(durableGuildDir(destRoot), "runs", ...(rec.location === "archived" ? ["_archive"] : []), rec.run_id);
    // Directories first, then files, then each directory's times are left as copied.
    for (const rel of rec.files) copyExact(path.join(src, ...rel.split("/")), path.join(destDir, ...rel.split("/")));
    for (const key of rec.repository_inputs) {
      const dest = path.join(destRoot, ...key.split("/"));
      if (!fs.existsSync(dest)) copyExact(path.join(root, ...key.split("/")), dest);
    }
    const recordFile = path.join(durableGuildDir(destRoot), RUN_SHARE_RECORDS_DIR, `${rec.run_id}.json`);
    fs.mkdirSync(path.dirname(recordFile), { recursive: true });
    fs.writeFileSync(recordFile, `${JSON.stringify(rec, null, 2)}\n`, "utf8");
  }
  return records;
}

export interface SharedRunView {
  readonly run_id: string;
  /** Always true: a shared run is a historical record, never current verification. */
  readonly historical: true;
  /** Whether the run's files form a valid run record (validated as a shared run). */
  readonly record_valid: boolean;
  readonly record_findings: readonly string[];
  readonly withheld: readonly string[];
  readonly gates: readonly (SharedGate & { readonly historical: true; readonly current_verification: false })[];
}

/**
 * Read a run shared into this root. Each gate is reported with the outcome the
 * run recorded, labelled historical; a gate whose evidence the share does not
 * carry is incomplete evidence. Null when the root holds no such shared run.
 */
export function readSharedRun(root: string, runId: string): SharedRunView | null {
  const located = locateRunDir(root, runId);
  if (located === null) return null;
  let record: RunShareRecord | null = null;
  try {
    const v = JSON.parse(fs.readFileSync(path.join(durableGuildDir(root), RUN_SHARE_RECORDS_DIR, `${runId}.json`), "utf8")) as RunShareRecord;
    record = v?.schema_version === RUN_SHARE_RECORD_SCHEMA && v.run_id === runId ? v : null;
  } catch {
    record = null;
  }
  // Without a share record, closure is judged from what this root holds.
  const chain: string[] = [runId];
  for (let at = readRunMeta(located.dir)?.continues ?? null; at !== null && !chain.includes(at) && locateRunDir(root, at) !== null; at = readRunMeta(locateRunDir(root, at)!.dir)?.continues ?? null) chain.push(at);
  const gates = record?.gates ?? planRunShare(root, chain).find((r) => r.run_id === runId)!.gates;
  const validation = validateRunRecordDir(located.dir, { shared: true });
  return {
    run_id: runId,
    historical: true,
    record_valid: validation.ok,
    record_findings: validation.findings.map((f) => f.code),
    withheld: record?.withheld ?? [],
    gates: gates.map((g) => ({ ...g, historical: true as const, current_verification: false as const })),
  };
}
