// Gate input manifests: what a gate's verdict rests on, fixed by the producer.
//
// Before it evaluates, the skill that decides a gate runs `guild gate inputs
// <gate>`, which writes a manifest for that gate instance into the run: the
// digest of every input the gate's row declares, an absent optional input
// recorded as absent, and the routing checkpoint current when the evidence was
// produced. The report cites the manifest by its digest. A pass is accepted
// only while every input still has the digest in the manifest, so a receipt,
// spec, plan, report, audit record or source file changed after the gate was
// decided leaves the gate invalidated until it is decided again.
//
// Taking a manifest only reads: nothing it reads is rewritten. An input the
// current share-scrub patterns would redact is marked withheld from sharing.

import * as crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir, guardRunWrite, locateRunDir, readFrontmatterString, GUILD_DIR_NAME } from "../../state";
import { redactShareableFile } from "../../security";
import { readPlanTaskIdSet } from "../documents/plan-lanes";
import { loadRunState } from "../runs/record/run-state";
import { activationReceiptRefs } from "../workflows/components/workflow-dispatch";

/** The kinds of input a gate row may declare. */
export type GateInputKind =
  | "spec"
  | "plan"
  | "receipts"
  | "review-report"
  | "verify-report"
  | "assumptions"
  | "impact"
  | "dispatch-audit"
  | "taskcell-records"
  | "team-decision"
  | "worktree";

/**
 * Each manifest-backed gate's declared inputs: the complete set of what its
 * skill reads, as the skill's own Input section lists it.
 */
export const GATE_INPUT_ROWS: Readonly<Record<string, readonly GateInputKind[]>> = Object.freeze({
  review: Object.freeze(["spec", "plan", "receipts"] as const),
  "verify-done": Object.freeze(["spec", "plan", "receipts", "review-report", "assumptions", "impact", "dispatch-audit", "taskcell-records", "worktree"] as const),
  "product.qa": Object.freeze(["spec", "plan", "receipts", "verify-report", "worktree"] as const),
  // A team approval, per phase: the plan it approved, and the phase's proposal and decision.
  d5: Object.freeze(["plan", "team-decision"] as const),
});

/** The gate instance id: a protected node or report by name, team approval per phase. */
export function gateInstanceId(gate: string, phase?: string): string {
  return phase === undefined ? gate : `${gate}@${phase}`;
}

export interface GateInput {
  readonly kind: GateInputKind;
  /** Root-relative path, or `worktree` for the tested worktree's identity. */
  readonly ref: string;
  /** `sha256:<hex>`, or null when the input is absent. */
  readonly digest: string | null;
  /** Marked when the current share-scrub patterns would redact it. */
  readonly withheld?: true;
}

export interface GateInputManifest {
  readonly schema_version: "guild.gate_inputs.v1";
  readonly run_id: string;
  readonly gate: string;
  readonly slug: string | null;
  /** The routing record current when the evidence was produced; null before a journal exists. */
  readonly checkpoint: { readonly routing_seq: number | null };
  readonly inputs: readonly GateInput[];
}

const sha = (bytes: string | Buffer): string => `sha256:${crypto.createHash("sha256").update(bytes).digest("hex")}`;
const posix = (p: string): string => p.split(path.sep).join("/");

/** The run's directory where it lives now: the live runs folder, else the archive. */
export const runDirOf = (root: string, runId: string): string => locateRunDir(root, runId)?.dir ?? liveRunDir(root, runId);

/** The run's directory in the live runs folder, the form evidence refs name it by. */
const liveRunDir = (root: string, runId: string): string => path.join(durableGuildDir(root), "runs", runId);

/**
 * The root-relative ref of a file: a file in an archived run is named by its
 * live path, so a run's refs are the same before and after it is archived.
 */
function refOf(root: string, abs: string): string {
  const runs = posix(path.relative(root, path.join(durableGuildDir(root), "runs")));
  const r = posix(path.relative(root, abs));
  return r.startsWith(`${runs}/_archive/`) ? `${runs}/${r.slice(runs.length + "/_archive/".length)}` : r;
}

/** The file a root-relative ref names now: a run's file is found in the archive once the run moved there. */
function fileOfRef(root: string, ref: string): string {
  const runs = posix(path.relative(root, path.join(durableGuildDir(root), "runs")));
  if (ref.startsWith(`${runs}/`)) {
    const [id, ...rest] = ref.slice(runs.length + 1).split("/");
    const located = id === undefined ? null : locateRunDir(root, id);
    if (located !== null) return path.join(located.dir, ...rest);
  }
  return path.join(root, ...ref.split("/"));
}

/** The receipts the run's inherited lanes resolve to in the runs they were completed in. */
function inheritedReceiptRefs(runDir: string): string[] {
  const lanes = loadRunState(runDir)?.lanes ?? {};
  return Object.values(lanes)
    .filter((l) => l.status === "done" && l.inherited_from !== undefined && typeof l.receipt_ref === "string")
    .map((l) => l.receipt_ref as string)
    .sort();
}

function readText(abs: string): string | null {
  try {
    return fs.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}

/** The plan slug: given, else the run state's. */
export function runPlanSlug(root: string, runId: string): string | null {
  return loadRunState(runDirOf(root, runId))?.plan_slug ?? null;
}

/** The lanes the run's plan expects, or none when the plan cannot be read. */
export function plannedLanes(root: string, slug: string | null): string[] {
  return slug === null ? [] : [...readPlanTaskIdSet(root, slug)].sort();
}

/** Whether the run used TaskCells: it has a task-cell tree or an artifact bus. */
export function runUsedTaskCells(runDir: string): boolean {
  for (const d of ["task-cells", "bus"]) {
    try {
      if (fs.readdirSync(path.join(runDir, d)).length > 0) return true;
    } catch {
      // absent
    }
  }
  return false;
}

function git(cwd: string, args: string[]): string | null {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

/**
 * The identity of the worktree that was tested: its real path, HEAD, and the
 * bytes of every changed or untracked file outside `.guild/`. A source,
 * test or configuration file edited after the gate changes it. Bound to the
 * worktree's path, so it is never current in another checkout.
 */
export function worktreeIdentity(root: string): string {
  const top = git(root, ["rev-parse", "--show-toplevel"])?.trim() || root;
  let real = top;
  try {
    real = fs.realpathSync(top);
  } catch {
    // keep the given path
  }
  const head = git(real, ["rev-parse", "--verify", "-q", "HEAD"])?.trim() || null;
  const status = git(real, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]) ?? "";
  const tokens = status.split("\0");
  const changed: Array<[string, string]> = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as string;
    if (t.length < 4) continue;
    const code = t.slice(0, 2);
    const rel = t.slice(3);
    if (code.includes("R") || code.includes("C")) i += 1;
    if (rel === GUILD_DIR_NAME || rel.startsWith(`${GUILD_DIR_NAME}/`) || rel.includes(`/${GUILD_DIR_NAME}/`)) continue;
    let digest = "absent";
    try {
      digest = sha(fs.readFileSync(path.join(real, rel)));
    } catch {
      // deleted
    }
    changed.push([rel, digest]);
  }
  changed.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return sha(JSON.stringify({ worktree: real, head, changed }));
}

/** The digest of every file under a directory, by relative path; null when absent or empty. */
function treeDigest(dir: string): string | null {
  const files: string[] = [];
  const walk = (d: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) files.push(p);
    }
  };
  walk(dir);
  if (files.length === 0) return null;
  files.sort();
  return sha(JSON.stringify(files.map((f) => [posix(path.relative(dir, f)), sha(fs.readFileSync(f))])));
}

/** The spec a plan names in its frontmatter, else the slug's spec. */
function specRel(root: string, slug: string): string {
  const plan = readText(path.join(durableGuildDir(root), "plan", `${slug}.md`));
  const named = plan === null ? undefined : readFrontmatterString(plan, "spec");
  const guild = posix(path.relative(root, durableGuildDir(root)));
  return typeof named === "string" && named.length > 0 ? posix(named) : `${guild}/spec/${slug}.md`;
}

/** Compute the current inputs a gate declares, for a run and plan slug. */
export function currentGateInputs(root: string, runId: string, gate: string, slug: string | null): GateInput[] {
  const kinds = GATE_INPUT_ROWS[gate.split("@")[0] as string];
  if (kinds === undefined) throw new Error(`gate ${gate} declares no inputs`);
  const runDir = runDirOf(root, runId);
  const phase = gate.split("@")[1];
  const rel = (abs: string): string => refOf(root, abs);
  const out: GateInput[] = [];
  const file = (kind: GateInputKind, abs: string): void => {
    const text = readText(abs);
    const r = rel(abs);
    const withheld = text !== null && redactShareableFile(text, r).out !== text;
    out.push({ kind, ref: r, digest: text === null ? null : sha(text), ...(withheld ? { withheld: true as const } : {}) });
  };
  for (const kind of kinds) {
    switch (kind) {
      case "spec":
        if (slug !== null) file(kind, path.join(root, specRel(root, slug)));
        break;
      case "plan":
        if (slug !== null) file(kind, path.join(durableGuildDir(root), "plan", `${slug}.md`));
        break;
      case "receipts": {
        const dir = path.join(runDir, "handoffs");
        let names: string[] = [];
        try {
          names = fs.readdirSync(dir).filter((n) => n.endsWith(".md")).sort();
        } catch {
          // no receipts yet
        }
        // A component node's receipts count for its latest activation only; an
        // earlier activation's are history and no gate reads them.
        const activations = activationReceiptRefs(root, runDir, runId);
        const listed = new Set<string>();
        for (const n of names) {
          const abs = path.join(dir, n);
          if (activations.superseded.has(rel(abs))) continue;
          listed.add(rel(abs));
          file(kind, abs);
        }
        for (const r of activations.latest) if (!listed.has(r)) file(kind, fileOfRef(root, r));
        // A continuation's inherited lanes: the receipts its gates resolve in the runs that completed them.
        for (const r of inheritedReceiptRefs(runDir)) file(kind, fileOfRef(root, r));
        break;
      }
      case "team-decision": {
        let names: string[] = [];
        try {
          // The proposals and decisions only: the companion team plan is written after the approval.
          names = fs.readdirSync(path.join(runDir, "team-plan")).filter((n) => phase !== undefined && (n.startsWith(`${phase}.proposal.`) || n.startsWith(`${phase}.decision.`))).sort();
        } catch {
          // no team plan
        }
        for (const n of names) file(kind, path.join(runDir, "team-plan", n));
        break;
      }
      case "review-report":
        file(kind, path.join(runDir, "review.md"));
        break;
      case "verify-report":
        file(kind, path.join(runDir, "verify.md"));
        break;
      case "assumptions":
        file(kind, path.join(runDir, "assumptions.md"));
        break;
      case "impact":
        file(kind, path.join(runDir, "diff-learn.json"));
        break;
      case "dispatch-audit":
        file(kind, path.join(runDir, "logs", "backend-degradation.jsonl"));
        file(kind, path.join(runDir, "logs", "tier-dispatch.jsonl"));
        break;
      case "taskcell-records":
        out.push({ kind, ref: rel(path.join(runDir, "task-cells")), digest: treeDigest(path.join(runDir, "task-cells")) });
        break;
      case "worktree":
        out.push({ kind, ref: "worktree", digest: worktreeIdentity(root) });
        break;
    }
  }
  return out;
}

/** The manifest's bytes and digest. */
export function renderGateManifest(m: GateInputManifest): { bytes: string; digest: string } {
  const bytes = JSON.stringify(m, null, 2) + "\n";
  return { bytes, digest: sha(bytes) };
}

/** Where a manifest with this digest lives in the run. */
export function gateManifestPath(runDir: string, gate: string, digest: string): string {
  const hex = digest.startsWith("sha256:") ? digest.slice("sha256:".length) : digest;
  return path.join(runDir, "gates", "inputs", gate, `${hex}.json`);
}

/** Build the manifest for a gate instance from the current evidence. */
export function buildGateManifest(root: string, runId: string, gate: string, opts: { slug?: string | null; checkpoint?: number | null } = {}): GateInputManifest {
  const slug = opts.slug !== undefined ? opts.slug : runPlanSlug(root, runId);
  return {
    schema_version: "guild.gate_inputs.v1",
    run_id: runId,
    gate,
    slug,
    checkpoint: { routing_seq: opts.checkpoint ?? null },
    inputs: currentGateInputs(root, runId, gate, slug),
  };
}

/**
 * Write a manifest into the run. The caller holds the run's write authority
 * (withRunWrite); the file is named by its digest, so writing it again with
 * the same bytes changes nothing.
 */
export function writeGateManifest(runDir: string, m: GateInputManifest): { path: string; digest: string } {
  const { bytes, digest } = renderGateManifest(m);
  const target = gateManifestPath(runDir, m.gate, digest);
  if (!fs.existsSync(target)) {
    guardRunWrite(target, () => {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const tmp = `${target}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, bytes, "utf8");
      fs.renameSync(tmp, target);
    });
  }
  return { path: target, digest };
}

/** Read a cited manifest; null when it does not exist or does not match its digest. */
export function readGateManifest(runDir: string, gate: string, digest: string): GateInputManifest | null {
  const bytes = readText(gateManifestPath(runDir, gate, digest));
  if (bytes === null || sha(bytes) !== digest) return null;
  try {
    const m = JSON.parse(bytes) as GateInputManifest;
    return m.schema_version === "guild.gate_inputs.v1" && m.gate === gate ? m : null;
  } catch {
    return null;
  }
}

/** The inputs whose current digest differs from the manifest's, by ref. */
export function changedGateInputs(root: string, m: GateInputManifest): string[] {
  const now = new Map(currentGateInputs(root, m.run_id, m.gate, m.slug).map((i) => [i.ref, i.digest]));
  const then = new Map(m.inputs.map((i) => [i.ref, i.digest]));
  const changed = new Set<string>();
  for (const [ref, d] of then) if (now.get(ref) !== d && !(d === null && !now.has(ref))) changed.add(ref);
  for (const [ref, d] of now) if (!then.has(ref) && d !== null) changed.add(ref);
  return [...changed].sort();
}
