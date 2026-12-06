/** Split from task-cell-controller.ts to keep each module under 2000 lines. */

import { spawnSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { readBusLog, sha256 } from "../communication/artifact-bus";
import type { DispatchBindingEnvelope } from "../backends/task-assignment";
import { readTaskAssignmentV2 } from "../backends/task-assignment-v2";
import { assignmentId, type HandoffValidationV1, type TaskAssignmentV2 } from "../../kernel/index";
import { taskCellPaths, validateTaskAssignmentV2 } from "../../state";
import { findRunAcceptances, publishScannedHandoffPointer, readAttemptForInstance, type IntendedAcceptance, type RunAcceptance, type TaskCellInstanceIds } from "./task-cell-acceptance";
import { verifyPrereleaseBusJoins, type TaskCellArtifactKind } from "./task-cell-artifact-join";
import { type DoneWhenItem } from "../communication/progress-ledger";
import { type WorkerTrustPolicy } from "./principal-provider";
import { evaluateGatePass, type GatePassConditions } from "../communication/review-gate-pass";
import { invocationAdapterMismatch, validateReviewInvocationV1 } from "../communication/review-invocation";
import { validateReviewResultV1Strict } from "../communication/review-result";
import { validateSecretsPolicy } from "../../config";
import { checkContained, isRefused, packageIdentityPort, prepareContainedWrite } from "../../kernel";
import { writeClaimFile } from "../../lifecycle";
import { applySecretsPolicy, parseSecurityConfig, securityDefaults, type SecretsPolicy } from "../../security";
import { durableGuildDir, guildRootId, parseYaml } from "../../state";
import { readTaskCellLifecycleEvents } from "../../telemetry";
import { dispatchGate } from "../../teams";
import type { TeamDecisionV1, TeamProposalV2 } from "../../teams";
import { readTeamPlan } from "../communication/station-artifacts";
import { GUILD_DIR_NAME } from "../../state";

// ── Schemas and closed codes ─────────────────────────────────────────────────

export const TASK_CELL_CONTROLLER_SCHEMA = "guild.task_cell_controller.v1" as const;

export const TASK_CELL_CONTROLLER_STATUS_VIEW = "guild.task_cell_controller_status.v1" as const;

export const TASK_ORACLE_PLAN_SCHEMA = "guild.task_oracle_plan.v1" as const;

export const ORACLE_PLAN_DECISION_SCHEMA = "guild.oracle_plan_decision.v1" as const;

export const ASSIGNMENT_ACK_CLAIM_SCHEMA = "guild.assignment_ack_claim.v1" as const;

export const HANDOFF_ORIGIN_SCHEMA = "guild.handoff_origin.v1" as const;

export const TASK_CELL_DECISION_SCHEMA = "guild.task_cell_decision.v1" as const;

export const TASK_CELL_REVIEW_REQUEST_SCHEMA = "guild.task_cell_review_request.v1" as const;

export const SOURCE_BASIS_REVIEW_REQUEST_SCHEMA = "guild.source_basis_review_request.v1" as const;

export const SOURCE_BASIS_DESCRIPTOR_SCHEMA = "guild.source_basis_descriptor.v1" as const;

export const ACCEPTANCE_EVIDENCE_SCHEMA = "guild.task_cell_acceptance_evidence.v1" as const;

export const ACCEPTANCE_EVIDENCE_FINAL_SCHEMA = "guild.task_cell_acceptance_evidence_final.v1" as const;

export const TASK_CELL_CLEANUP_SCHEMA = "guild.task_cell_cleanup.v1" as const;

export const TASK_CELL_RECONCILIATION_SCHEMA = "guild.task_cell_reconciliation.v1" as const;

export const CONTROLLER_LOSS_OBSERVATION_SCHEMA = "guild.task_cell_controller_loss_observation.v1" as const;

export const CONTROLLER_LOSS_MARKER_SCHEMA = "guild.task_cell_controller_loss.v1" as const;

export const CONTROLLER_HANDLE_SCHEMA = "guild.task_cell_controller_handle.v1" as const;

export const ORACLE_EVIDENCE_SCHEMA = "guild.task_cell_oracle_evidence.v1" as const;

export const TASK_COMPLETED_NOTICE_SCHEMA = "guild.task_completed_notice.v1" as const;


/** Heartbeat cadence and the unresponsive threshold (CD5). */
export const CONTROLLER_HEARTBEAT_MS = 5_000;

export const CONTROLLER_UNRESPONSIVE_MS = 30_000;


/** The approved slot independence a reviewer_cross_host participant requires (CD12 d). */
const REQUIRED_INDEPENDENCE: Readonly<Record<string, string>> = Object.freeze({ reviewer_cross_host: "cross_family" });


/** A typed refusal: returned `{ ok:false, reason }` or thrown with `.reason`. */
export class ControllerRefusal extends Error {
  readonly ok = false as const;
  constructor(readonly reason: string, detail = "") {
    super(detail ? `${reason}: ${detail}` : reason);
    this.name = "ControllerRefusal";
  }
}


export type Refused = { ok: false; reason: string; detail?: string };

export const refuse = (reason: string, detail?: string): Refused => (detail ? { ok: false, reason, detail } : { ok: false, reason });


// ── Small I/O helpers ────────────────────────────────────────────────────────

export interface FileRef { path: string; sha256: string }


export function readJsonFile(abs: string): unknown | null {
  try {
    return JSON.parse(fs.readFileSync(abs, "utf8"));
  } catch {
    return null;
  }
}


/** Regular, non-symlink file bytes or null (absent, irregular or unreadable). */
export function regularBytes(abs: string): Buffer | null {
  try {
    const stat = fs.lstatSync(abs);
    if (!stat.isFile() || stat.isSymbolicLink()) return null;
    return fs.readFileSync(abs);
  } catch {
    return null;
  }
}


export function fileRef(cwd: string, rel: string): FileRef | null {
  const bytes = regularBytes(path.resolve(cwd, rel));
  return bytes === null ? null : { path: rel, sha256: sha256(bytes) };
}


/** Exclusive create (O_CREAT|O_EXCL). Returns false when the file already exists. */
export function writeExclusive(abs: string, contents: string, mode = 0o600): boolean {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  try {
    fs.writeFileSync(abs, contents, { encoding: "utf8", flag: "wx", mode });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
}


/**
 * writeExclusive for a path built from untrusted ids or under a directory another
 * principal can create: the mkdir and the create stay physically inside `root`
 * (no symlinked parent). A containment refusal throws; EEXIST returns false.
 */
export function writeExclusiveContained(root: string, rel: string, contents: string): boolean {
  const prepared = prepareContainedWrite(root, rel, { policy: "physical" });
  if (isRefused(prepared)) throw new ControllerRefusal("write_not_contained", `${rel}: ${prepared.code}`);
  return writeExclusive(prepared.realPath, contents);
}


/**
 * Exclusive create that tolerates an identical existing file (an idempotent
 * retry) and reports a differing one as a conflict.
 */
export function writeExclusiveIdempotent(abs: string, contents: string): "created" | "identical" | "conflict" {
  if (writeExclusive(abs, contents)) return "created";
  const existing = regularBytes(abs);
  return existing !== null && existing.toString("utf8") === contents ? "identical" : "conflict";
}


export const json = (value: unknown): string => JSON.stringify(value, null, 2) + "\n";


/** Exact bytes of a physically contained regular file (no symlinked leaf or parent), or null. */
function containedBytes(cwd: string, rel: string): Buffer | null {
  const contained = checkContained(cwd, rel, { policy: "physical", requireRegularFileLeaf: true });
  if (isRefused(contained)) return null;
  try {
    return fs.readFileSync(contained.realPath);
  } catch {
    return null;
  }
}


/**
 * The configured secrets policy, read strictly (C13 F1). An absent settings.json is no
 * configured policy (built-in defaults). A present file that is not a contained regular
 * file, does not parse, or carries a secrets_policy the closed validator rejects is null:
 * never a silent default.
 */
function configuredSecretsPolicy(cwd: string): SecretsPolicy | null {
  const abs = path.join(durableGuildDir(cwd), "settings.json");
  try {
    fs.lstatSync(abs);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? securityDefaults().secrets_policy : null;
  }
  const bytes = containedBytes(cwd, path.relative(cwd, abs));
  if (bytes === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(bytes.toString("utf8"));
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const policy = (parsed as Record<string, unknown>)["secrets_policy"];
  if (policy !== undefined) {
    if (typeof policy !== "object" || policy === null || Array.isArray(policy)) return null;
    const fields = policy as Record<string, unknown>;
    // The shared validator can throw while describing a malformed value; that is unavailable, never its message.
    try {
      if (validateSecretsPolicy(fields).length > 0) return null;
    } catch {
      return null;
    }
    for (const key of ["env_allowlist", "redaction_patterns"]) {
      const value = fields[key];
      if (value !== undefined && !(Array.isArray(value) && value.every((x) => typeof x === "string"))) return null;
    }
  }
  return parseSecurityConfig(parsed).secrets_policy;
}


let handleTmpSeq = 0;

/**
 * Publish a controller handle atomically: an exclusive 0600 temp in the same directory,
 * then rename. Any failure removes the temp and leaves the previous handle bytes intact.
 */
export function publishHandle(abs: string, record: ControllerHandleV1): void {
  const tmp = path.join(path.dirname(abs), `.${path.basename(abs)}.tmp-${process.pid}-${Date.now()}-${++handleTmpSeq}`);
  try {
    fs.writeFileSync(tmp, json(record), { encoding: "utf8", mode: 0o600, flag: "wx" });
    fs.renameSync(tmp, abs);
  } catch (error) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* best effort */ }
    throw error;
  }
}


function ownedByUid(abs: string, uid: number): boolean {
  try {
    const stat = fs.lstatSync(abs);
    return stat.isFile() && !stat.isSymbolicLink() && (uid < 0 || stat.uid === uid);
  } catch {
    return false;
  }
}


export function currentUid(): number {
  return typeof process.getuid === "function" ? process.getuid() : -1;
}


export function isSafeSegment(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,191}$/.test(value);
}


// ── Canonical paths (all under <root>/.guild/runs/<run>/) ────────────────────

export function runRel(runId: string, ...segments: string[]): string {
  return path.join(GUILD_DIR_NAME, "runs", runId, ...segments);
}

export const controllerRel = (runId: string, ...s: string[]) => runRel(runId, "controller", ...s);

export const claimRel = (runId: string) => controllerRel(runId, "controller.json");

export const heartbeatRel = (runId: string) => controllerRel(runId, "heartbeat.json");

export const handleRel = (runId: string, instanceId: string) => controllerRel(runId, "handles", `${instanceId}.json`);

const decisionRel = (runId: string, instanceId: string) => controllerRel(runId, "decisions", instanceId, "team_lead.json");

export const reviewRequestRel = (runId: string, instanceId: string) => controllerRel(runId, "review-requests", `${instanceId}.json`);

export const evidenceRel = (runId: string, instanceId: string, name: "pre.json" | "final.json") =>
  controllerRel(runId, "acceptance-evidence", instanceId, name);

export const reconciliationRel = (runId: string, instanceId: string, kind: string) =>
  controllerRel(runId, "reconciliations", instanceId, `${kind}.json`);

export const cleanupRel = (runId: string, instanceId: string, name: string) => controllerRel(runId, "cleanup", instanceId, name);

const oraclePlanRel = (runId: string, phase: string) => runRel(runId, "oracle-plan", `${phase}.json`);

const oracleDecisionRel = (runId: string, phase: string) => runRel(runId, "oracle-plan", `${phase}.decision.json`);

export const oracleEvidenceRel = (runId: string, assignment: string, oracleId: string) =>
  runRel(runId, "oracle-evidence", assignment, `${oracleId}.json`);

const outboxRel = (runId: string, instanceId: string, name: string) => runRel(runId, "outbox", instanceId, name);

const originRel = (ids: TaskCellInstanceIds) => path.join(taskCellPaths(ids).instance_dir, "handoff-origin.json");

const ackRel = (ids: TaskCellInstanceIds) => path.join(taskCellPaths(ids).instance_dir, "assignment-ack.json");


/** The assignment's lead identity: exactly one of lead_binding_id / team_lead_instance_id (LeadBinding). */
export function leadOf(a: TaskAssignmentV2): { lead_binding_id: string | null; team_lead_instance_id: string | null } {
  const r = a as unknown as { lead_binding_id?: string | null; team_lead_instance_id?: string | null };
  return { lead_binding_id: r.lead_binding_id ?? null, team_lead_instance_id: r.team_lead_instance_id ?? null };
}


export function idsOf(a: Pick<TaskAssignmentV2, "run_id" | "logical_task_id" | "attempt" | "instance_id">): TaskCellInstanceIds {
  return { run_id: a.run_id, logical_task_id: a.logical_task_id, attempt: a.attempt, instance_id: a.instance_id };
}


// ── Canonical identities (CD18 / CD22) ───────────────────────────────────────

export interface RootIdentity {
  root_id: string;
  source_id: string;
  /** sha256(realpath(root) + NUL + dev:ino of root/.guild); null when unreadable. */
  root_fingerprint: string | null;
  guild_root_path: string;
}


/** root_id/source_id exactly as StackScope derives them, plus the copy-detecting fingerprint. */
export function readRootIdentity(cwd: string): RootIdentity {
  const real = fs.realpathSync(cwd);
  const rootId = guildRootId(real);
  let fingerprint: string | null = null;
  try {
    const stat = fs.statSync(durableGuildDir(real));
    fingerprint = sha256(`${real}\0${stat.dev}:${stat.ino}`);
  } catch {
    fingerprint = null;
  }
  return { root_id: rootId, source_id: `source:${rootId}`, root_fingerprint: fingerprint, guild_root_path: real };
}


export interface PackageIdentityView {
  package_identity: { id: string; sha256: string };
  package_release_version: string;
  package_current_package: string;
  package_root: string;
  source_revision: string | null;
}


/** CD22 mapping over readVerifiedReleasePackageIdentity; throws on any verification failure. */
export function readPackageIdentity(packageRoot: string): PackageIdentityView {
  const identity = packageIdentityPort().readVerifiedReleasePackageIdentity(packageRoot);
  const digest = identity.package_digests[identity.current_package];
  if (typeof digest !== "string") throw new Error("package identity has no digest for its current package");
  return {
    package_identity: { id: identity.release_id, sha256: digest },
    package_release_version: identity.release_version,
    package_current_package: identity.current_package,
    package_root: fs.realpathSync(packageRoot),
    source_revision: identity.source_commit ?? null,
  };
}


/** host_profile_id = sha256 of {os, arch, provider, operator_uid, provider_version} (CD18). */
export function hostProfileId(provider: string, providerVersion = "1"): string {
  return sha256(JSON.stringify({ os: process.platform, arch: process.arch, provider, operator_uid: currentUid(), provider_version: providerVersion }));
}


// ── Process identity (CD5) ───────────────────────────────────────────────────

/** Start time of a pid, whitespace-normalized; null when no such process. */
export function processStartOf(pid: number): string | null {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  if (process.platform === "linux") {
    try {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
      const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      return fields[19] ?? null;
    } catch {
      return null;
    }
  }
  const r = spawnSync("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8" });
  const out = (r.stdout ?? "").trim().replace(/\s+/g, " ");
  return r.status === 0 && out.length > 0 ? out : null;
}


export function bootSession(): string | null {
  if (process.platform === "linux") {
    try {
      return fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim() || null;
    } catch {
      return null;
    }
  }
  const r = spawnSync("sysctl", ["-n", "kern.bootsessionuuid"], { encoding: "utf8" });
  const out = (r.stdout ?? "").trim();
  return r.status === 0 && out.length > 0 ? out : null;
}


export const normalizeStart = (s: unknown): string | null => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : null);


/**
 * Owner process observation for the death decision. Only ESRCH from kill(pid, 0) is
 * definite absence; every other presence error (EPERM included), or a failed or blank
 * start read, is unavailable (never dead).
 */
function observeOwnerProcess(pid: number): { state: "absent" } | { state: "present"; start: string } | { state: "unavailable" } {
  try {
    process.kill(pid, 0);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH" ? { state: "absent" } : { state: "unavailable" };
  }
  const start = normalizeStart(processStartOf(pid));
  return start ? { state: "present", start } : { state: "unavailable" };
}


// ── The claim (CD5) ──────────────────────────────────────────────────────────

export interface TaskCellControllerClaimV1 extends PackageIdentityNullable {
  schema_version: typeof TASK_CELL_CONTROLLER_SCHEMA;
  run_id: string;
  oracle_plan: FileRef;
  oracle_plan_decision: FileRef;
  lead_binding_id: string;
  root_id: string;
  source_id: string;
  root_fingerprint: string | null;
  source_revision: string | null;
  controller_instance_id: string;
  pid: number;
  process_start: string;
  boot_session: string | null;
  operator_uid: number;
  worker_trust_policy: WorkerTrustPolicy;
  provider: string;
  host_profile_id: string | null;
  started_at: string;
  /**
   * Additive (root Q2): the reviewed source-basis proof for the installed
   * package, pinned at exclusive create and never rewritten; null on source
   * runs (mechanics_only). Re-verified at preflight P6 and CD17b check 8.
   */
  reviewed_basis: ReviewedBasisPins | null;
}


interface PackageIdentityNullable {
  package_identity: { id: string; sha256: string } | null;
  package_release_version: string | null;
  package_current_package: string | null;
  package_root: string | null;
}


export function readClaim(cwd: string, runId: string): TaskCellControllerClaimV1 | null {
  const value = readJsonFile(path.resolve(cwd, claimRel(runId))) as TaskCellControllerClaimV1 | null;
  if (!value || value.schema_version !== TASK_CELL_CONTROLLER_SCHEMA || value.run_id !== runId) return null;
  return value;
}


export type ControllerLiveness = "live" | "unresponsive" | "dead" | "absent" | "unknown";


export interface OwnerClassification {
  liveness: ControllerLiveness;
  evidence_quality: "pid_start_verified" | "heartbeat_only" | "none";
  heartbeat: { state: string | null; heartbeat_at: string | null } | null;
}


/**
 * Dead only on affirmative proof: a recorded boot session that differs, the pid
 * authoritatively absent, or a different start for the pid (PID reuse). A missing or
 * malformed recorded pid/start, or an unavailable observation, is unknown. A missing
 * recorded or current boot only removes the boot-change proof.
 */
export function classifyControllerOwner(cwd: string, runId: string, nowIso: string): OwnerClassification {
  const claimAbs = path.resolve(cwd, claimRel(runId));
  if (!fs.existsSync(claimAbs)) return { liveness: "absent", evidence_quality: "none", heartbeat: null };
  const claim = readClaim(cwd, runId);
  if (!claim) return { liveness: "unknown", evidence_quality: "none", heartbeat: null };
  const hb = readJsonFile(path.resolve(cwd, heartbeatRel(runId))) as { state?: unknown; heartbeat_at?: unknown } | null;
  const heartbeat = {
    state: typeof hb?.state === "string" ? hb.state : null,
    heartbeat_at: typeof hb?.heartbeat_at === "string" ? hb.heartbeat_at : null,
  };
  const recordedStart = normalizeStart(claim.process_start);
  if (!Number.isInteger(claim.pid) || claim.pid <= 0 || !recordedStart) {
    return { liveness: "unknown", evidence_quality: "none", heartbeat };
  }
  // Boot is a proof only when both values are available; an unavailable one never blocks the pid proof.
  const boot = bootSession();
  const recordedBoot = typeof claim.boot_session === "string" ? claim.boot_session.trim() : "";
  if (boot !== null && recordedBoot && recordedBoot !== boot) return { liveness: "dead", evidence_quality: "pid_start_verified", heartbeat };
  const observed = observeOwnerProcess(claim.pid);
  if (observed.state === "unavailable") return { liveness: "unknown", evidence_quality: "heartbeat_only", heartbeat };
  if (observed.state === "absent" || observed.start !== recordedStart) {
    return { liveness: "dead", evidence_quality: "pid_start_verified", heartbeat };
  }
  const at = heartbeat.heartbeat_at ? Date.parse(heartbeat.heartbeat_at) : Number.NaN;
  const age = Date.parse(nowIso) - at;
  const fresh = Number.isFinite(at) && Number.isFinite(age) && age <= CONTROLLER_UNRESPONSIVE_MS;
  return { liveness: fresh ? "live" : "unresponsive", evidence_quality: "pid_start_verified", heartbeat };
}


export function lossRecorded(cwd: string, runId: string, claim: TaskCellControllerClaimV1 | null): boolean {
  if (!claim) return false;
  return fs.existsSync(path.resolve(cwd, controllerRel(runId, `loss-${claim.controller_instance_id}.json`)));
}


// ── Oracle plan (CD8) ────────────────────────────────────────────────────────

export interface OraclePlanLane {
  logical_task_id: string;
  authorities_required: string[];
  reviewer_participant_id: string | null;
  done_when: DoneWhenItem[];
}


export interface TaskOraclePlanV1 {
  schema_version: typeof TASK_ORACLE_PLAN_SCHEMA;
  approved_plan_ref: FileRef;
  team_decision_ref: FileRef;
  lead_binding_id: string;
  acceptance_policy_version: string;
  lanes: OraclePlanLane[];
}


export interface ApprovedOraclePlan {
  plan: TaskOraclePlanV1;
  plan_ref: FileRef;
  decision_ref: FileRef;
}


function validateOraclePlan(value: unknown): TaskOraclePlanV1 | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (v["schema_version"] !== TASK_ORACLE_PLAN_SCHEMA) return null;
  if (typeof v["lead_binding_id"] !== "string" || v["lead_binding_id"].length === 0) return null;
  if (typeof v["acceptance_policy_version"] !== "string" || !Array.isArray(v["lanes"])) return null;
  for (const lane of v["lanes"] as unknown[]) {
    const l = lane as Record<string, unknown>;
    if (!l || typeof l["logical_task_id"] !== "string" || !Array.isArray(l["authorities_required"])) return null;
    if (l["reviewer_participant_id"] !== null && typeof l["reviewer_participant_id"] !== "string") return null;
    if (!Array.isArray(l["done_when"])) return null;
  }
  return v as unknown as TaskOraclePlanV1;
}


/** Read the approved oracle plan; any missing, unapproved or hash-mismatched input refuses. */
export function readApprovedOraclePlan(cwd: string, runId: string, phase: string): ApprovedOraclePlan | Refused {
  if (!isSafeSegment(phase)) return refuse("oracle_plan_unapproved", "invalid phase");
  const planBytes = regularBytes(path.resolve(cwd, oraclePlanRel(runId, phase)));
  const decisionBytes = regularBytes(path.resolve(cwd, oracleDecisionRel(runId, phase)));
  if (planBytes === null) return refuse("oracle_plan_unapproved", "oracle plan missing");
  if (decisionBytes === null) return refuse("oracle_plan_unapproved", "oracle plan decision missing");
  let plan: TaskOraclePlanV1 | null;
  let decision: Record<string, unknown>;
  try {
    plan = validateOraclePlan(JSON.parse(planBytes.toString("utf8")));
    decision = JSON.parse(decisionBytes.toString("utf8")) as Record<string, unknown>;
  } catch {
    return refuse("oracle_plan_unapproved", "oracle plan or decision unparseable");
  }
  if (!plan) return refuse("oracle_plan_unapproved", "oracle plan malformed");
  if (
    decision["schema_version"] !== ORACLE_PLAN_DECISION_SCHEMA ||
    decision["decision"] !== "approved" ||
    decision["oracle_plan_sha256"] !== sha256(planBytes)
  ) return refuse("oracle_plan_unapproved", "decision does not approve these plan bytes");
  return {
    plan,
    plan_ref: { path: oraclePlanRel(runId, phase), sha256: sha256(planBytes) },
    decision_ref: { path: oracleDecisionRel(runId, phase), sha256: sha256(decisionBytes) },
  };
}


/** The closed authority set a lane implies (CD12): reviewer_cell iff a reviewer participant is named. */
export function requiredAuthoritiesFor(reviewerParticipantId: string | null): string[] {
  return reviewerParticipantId === null
    ? ["deterministic_floor", "team_lead"]
    : ["deterministic_floor", "team_lead", "reviewer_cell"];
}


/** Lane membership from the approved machine plan: logical_task_id → owning role. */
export type ApprovedLaneMembership = ReadonlyMap<string, string>;


/**
 * F2 / CD8 / root Q3: the oracle plan's references and lanes are bound to the
 * approved team. team_decision_ref and approved_plan_ref must hash-match their
 * regular files; the canonical dispatchGate must approve the given proposal with
 * that decision for this run and phase; approved_plan_ref must equal the
 * proposal's hash-bound spec_ref or plan_ref, and that JSON's work_items[].id /
 * owner give membership (unique ids, owner a worker role_ref in the proposal).
 * Every lane must be a member, and its authorities_required must equal the
 * closed set implied by its reviewer participant, which must be a
 * reviewer_cross_host slot of the proposal.
 */
export function verifyTeamAuthority(input: {
  cwd: string;
  runId: string;
  phase: string;
  plan: TaskOraclePlanV1;
  proposal: TeamProposalV2 | null | undefined;
}): { ok: true; membership: ApprovedLaneMembership } | Refused {
  const no = (detail: string) => refuse("oracle_plan_unapproved", detail);
  const proposal = input.proposal;
  if (!proposal || typeof proposal !== "object") return no("approved proposal input absent");
  const refFile = (ref: FileRef | undefined, label: string): Buffer | string => {
    if (!ref || typeof ref.path !== "string" || typeof ref.sha256 !== "string") return `${label} ref malformed`;
    const abs = path.resolve(input.cwd, ref.path);
    const rel = path.relative(input.cwd, abs);
    if (rel.startsWith("..") || path.isAbsolute(rel)) return `${label} ref escapes the root`;
    const bytes = regularBytes(abs);
    if (bytes === null) return `${label} ref is not a regular file`;
    if (sha256(bytes) !== ref.sha256) return `${label} ref hash mismatch`;
    return bytes;
  };
  const decisionBytes = refFile(input.plan.team_decision_ref, "team_decision");
  if (typeof decisionBytes === "string") return no(decisionBytes);
  let decision: TeamDecisionV1;
  try {
    decision = parseYaml(decisionBytes.toString("utf8")) as TeamDecisionV1;
  } catch {
    return no("team decision unparseable");
  }
  const gate = dispatchGate(proposal, decision);
  if (!gate.allowed) return no(`team decision does not approve the proposal: ${gate.reason ?? ""}`);
  if (decision.run_id !== input.runId || decision.phase !== input.phase) return no("team decision is for another run or phase");
  const planBytes = refFile(input.plan.approved_plan_ref, "approved_plan");
  if (typeof planBytes === "string") return no(planBytes);
  const sameRef = (r: { path: string; sha256: string } | undefined) =>
    !!r && path.normalize(r.path) === path.normalize(input.plan.approved_plan_ref.path) && r.sha256 === input.plan.approved_plan_ref.sha256;
  if (!sameRef(proposal.spec_ref) && !sameRef(proposal.plan_ref)) return no("approved_plan_ref is not bound by the approved proposal");
  let approved: { work_items?: unknown };
  try {
    approved = JSON.parse(planBytes.toString("utf8")) as { work_items?: unknown };
  } catch {
    return no("approved plan is not JSON");
  }
  if (!Array.isArray(approved.work_items)) return no("approved plan has no work_items");
  const workerRoles = new Set(proposal.participants.filter((p) => p.participation_kind === "worker").map((p) => p.role_ref));
  const membership = new Map<string, string>();
  for (const item of approved.work_items as Array<Record<string, unknown>>) {
    const id = item?.["id"];
    const owner = item?.["owner"];
    if (typeof id !== "string" || id.length === 0 || typeof owner !== "string" || owner.length === 0) return no("approved work_item malformed");
    if (membership.has(id)) return no(`approved work_item id is ambiguous: ${id}`);
    membership.set(id, owner);
  }
  const seenLanes = new Set<string>();
  for (const lane of input.plan.lanes) {
    if (seenLanes.has(lane.logical_task_id)) return no(`duplicate oracle-plan lane ${lane.logical_task_id}`);
    seenLanes.add(lane.logical_task_id);
    const owner = membership.get(lane.logical_task_id);
    if (owner === undefined) return no(`lane ${lane.logical_task_id} is not an approved work item`);
    if (!workerRoles.has(owner)) return no(`lane ${lane.logical_task_id} owner ${owner} is not an approved worker role`);
    const expected = requiredAuthoritiesFor(lane.reviewer_participant_id);
    const got = [...lane.authorities_required].sort();
    if (got.length !== expected.length || [...expected].sort().some((a, i) => a !== got[i])) {
      return no(`lane ${lane.logical_task_id} authorities_required is not the closed set ${expected.join(",")}`);
    }
    if (lane.reviewer_participant_id !== null) {
      const slot = proposal.participants.find((p) => p.participant_id === lane.reviewer_participant_id);
      if (!slot || slot.participation_kind !== "reviewer_cross_host") return no(`lane ${lane.logical_task_id} reviewer is not an approved reviewer_cross_host slot`);
    }
  }
  return { ok: true, membership };
}


/**
 * Operator CLI approve-oracles (CD8): bind a decision to the exact current plan
 * bytes. Exclusive create; a second approval of the same bytes is identical,
 * of different bytes a conflict.
 */
export function approveOraclePlan(input: {
  cwd: string;
  runId: string;
  phase: string;
  decidedBy: string;
  now?: () => string;
}): { ok: true; path: string; oracle_plan_sha256: string } | Refused {
  if (!isSafeSegment(input.phase)) return refuse("oracle_plan_invalid", "invalid phase");
  const planBytes = regularBytes(path.resolve(input.cwd, oraclePlanRel(input.runId, input.phase)));
  if (planBytes === null) return refuse("oracle_plan_missing");
  let plan: TaskOraclePlanV1 | null;
  try {
    plan = validateOraclePlan(JSON.parse(planBytes.toString("utf8")));
  } catch {
    plan = null;
  }
  if (!plan) return refuse("oracle_plan_invalid");
  if (typeof input.decidedBy !== "string" || input.decidedBy.trim().length === 0) return refuse("decided_by_required");
  const digest = sha256(planBytes);
  const rel = oracleDecisionRel(input.runId, input.phase);
  const decision = {
    schema_version: ORACLE_PLAN_DECISION_SCHEMA,
    oracle_plan_sha256: digest,
    decision: "approved",
    decided_by: input.decidedBy,
    operator_uid: currentUid(),
    at: (input.now ?? (() => new Date().toISOString()))(),
  };
  const outcome = writeExclusiveIdempotent(path.resolve(input.cwd, rel), json(decision));
  if (outcome === "conflict") {
    const existing = readJsonFile(path.resolve(input.cwd, rel)) as { oracle_plan_sha256?: unknown } | null;
    if (existing?.oracle_plan_sha256 === digest) return { ok: true, path: rel, oracle_plan_sha256: digest };
    return refuse("oracle_plan_decision_conflict");
  }
  return { ok: true, path: rel, oracle_plan_sha256: digest };
}


// ── Worker ack claim (CD10) ──────────────────────────────────────────────────

export interface AssignmentAckClaimV1 {
  schema_version: typeof ASSIGNMENT_ACK_CLAIM_SCHEMA;
  run_id: string;
  instance_id: string;
  assignment_sha256: string;
  claimed_at: string;
}


/**
 * Derive the guild root and canonical ids from an ABSOLUTE assignment path:
 * <root>/.guild/runs/<run>/task-cells/<task>/attempts/<n>/instances/<id>/assignment.json,
 * cross-checked against the assignment's own ids. The worker's cwd is never used.
 */
export function locateAssignment(assignmentPath: string): { root: string; assignment: TaskAssignmentV2; bytes: Buffer } | Refused {
  if (typeof assignmentPath !== "string" || !path.isAbsolute(assignmentPath)) return refuse("assignment_path_not_absolute");
  const bytes = regularBytes(assignmentPath);
  if (bytes === null) return refuse("assignment_unreadable");
  let assignment: TaskAssignmentV2 | null;
  try {
    assignment = validateTaskAssignmentV2(JSON.parse(bytes.toString("utf8")));
  } catch {
    assignment = null;
  }
  if (!assignment) return refuse("assignment_malformed");
  const canonical = taskCellPaths(idsOf(assignment)).assignment_path;
  const normalized = path.normalize(assignmentPath);
  if (!normalized.endsWith(path.sep + canonical)) return refuse("assignment_path_not_canonical");
  const root = normalized.slice(0, normalized.length - canonical.length - 1);
  if (root.length === 0 || !path.isAbsolute(root)) return refuse("assignment_path_not_canonical");
  return { root, assignment, bytes };
}


/** Whether the attempt an assignment names has ended (or cannot be read, which fails closed). */
export function assignmentEnded(root: string, assignment: TaskAssignmentV2): boolean {
  const attempt = readAttemptForInstance(root, idsOf(assignment));
  return attempt === null || attempt.terminal_state !== null;
}


/**
 * The worker-side ack (CD10): write ONLY outbox/<instance_id>/ack-claim.json.
 * Never reads the run binding, publishes to the bus, edits instance.json or
 * writes the controller's ack. The controller validates the claim against the
 * delivered assignment bytes before it acknowledges with its own binding.
 */
export function writeAckClaim(input: { assignmentPath: string; now?: () => string }): { ok: true; path: string; claim: AssignmentAckClaimV1 } | Refused {
  const located = locateAssignment(input.assignmentPath);
  if (!("assignment" in located)) return located;
  const { root, assignment, bytes } = located;
  const claim: AssignmentAckClaimV1 = {
    schema_version: ASSIGNMENT_ACK_CLAIM_SCHEMA,
    run_id: assignment.run_id,
    instance_id: assignment.instance_id,
    assignment_sha256: sha256(bytes),
    claimed_at: (input.now ?? (() => new Date().toISOString()))(),
  };
  const abs = path.join(root, outboxRel(assignment.run_id, assignment.instance_id, "ack-claim.json"));
  // Authority channel: the claim helper takes the run's lock and refuses once
  // the attempt has ended or the run has a close record.
  let written: ReturnType<typeof writeClaimFile>;
  try {
    written = writeClaimFile(root, assignment.run_id, assignment.instance_id, "ack-claim.json", json(claim), () => assignmentEnded(root, assignment));
  } catch {
    return refuse("ack_claim_not_contained");
  }
  if (written.ok === false) return refuse(written.reason === "claim_conflict" ? "ack_claim_conflict" : written.reason);
  if (written.created) return { ok: true, path: abs, claim };
  const existing = readJsonFile(abs) as AssignmentAckClaimV1 | null;
  if (
    existing?.schema_version === ASSIGNMENT_ACK_CLAIM_SCHEMA && existing.run_id === claim.run_id &&
    existing.instance_id === claim.instance_id && existing.assignment_sha256 === claim.assignment_sha256
  ) return { ok: true, path: abs, claim: existing };
  return refuse("ack_claim_conflict");
}


/** Validate a worker ack claim against the delivered assignment bytes (untrusted input). */
export function readValidAckClaim(cwd: string, assignment: TaskAssignmentV2): { claim: AssignmentAckClaimV1; ref: FileRef } | null {
  const rel = outboxRel(assignment.run_id, assignment.instance_id, "ack-claim.json");
  const bytes = regularBytes(path.resolve(cwd, rel));
  const assignmentBytes = regularBytes(path.resolve(cwd, assignment.assignment_path));
  if (bytes === null || assignmentBytes === null) return null;
  let claim: AssignmentAckClaimV1;
  try {
    claim = JSON.parse(bytes.toString("utf8")) as AssignmentAckClaimV1;
  } catch {
    return null;
  }
  if (
    claim.schema_version !== ASSIGNMENT_ACK_CLAIM_SCHEMA || claim.run_id !== assignment.run_id ||
    claim.instance_id !== assignment.instance_id || claim.assignment_sha256 !== sha256(assignmentBytes) ||
    typeof claim.claimed_at !== "string"
  ) return null;
  return { claim, ref: { path: rel, sha256: sha256(bytes) } };
}


// ── Controller-observed handoff origin (CD4) ─────────────────────────────────

export interface HandoffOriginV1 {
  schema_version: typeof HANDOFF_ORIGIN_SCHEMA;
  origin_kind: "controller_observed";
  native_task_completed: false;
  controller_instance_id: string;
  package_identity: { id: string; sha256: string } | null;
  receipt_sha256: string;
  observed_at: string;
  reported_claims: Array<{ path: string; sha256: string; claim_status: "unverified" | "refused" }>;
}


/** Notices already reported by another instance's origin in this run (replay detection). */
function replayedNoticeShas(cwd: string, runId: string, exceptInstance: string): Set<string> {
  const out = new Set<string>();
  for (const { ids } of walkInstances(cwd, runId)) {
    if (ids.instance_id === exceptInstance) continue;
    const origin = readJsonFile(path.resolve(cwd, originRel(ids))) as HandoffOriginV1 | null;
    for (const c of origin?.reported_claims ?? []) out.add(c.sha256);
  }
  return out;
}


function classifyNotice(
  cwd: string,
  assignment: TaskAssignmentV2,
  packageIdentity: { id: string; sha256: string } | null,
): HandoffOriginV1["reported_claims"] {
  const rel = outboxRel(assignment.run_id, assignment.instance_id, "task-completed-notice.json");
  const bytes = regularBytes(path.resolve(cwd, rel));
  if (bytes === null) return [];
  const digest = sha256(bytes);
  let notice: Record<string, unknown> | null = null;
  try {
    notice = JSON.parse(bytes.toString("utf8")) as Record<string, unknown>;
  } catch {
    notice = null;
  }
  const noticePackage = notice?.["package_identity"] as { id?: unknown; sha256?: unknown } | undefined;
  const matches =
    notice !== null &&
    notice["run_id"] === assignment.run_id &&
    notice["assignment_id"] === assignmentId(assignment) &&
    notice["instance_id"] === assignment.instance_id &&
    packageIdentity !== null &&
    noticePackage?.id === packageIdentity.id &&
    noticePackage?.sha256 === packageIdentity.sha256 &&
    !replayedNoticeShas(cwd, assignment.run_id, assignment.instance_id).has(digest);
  // A claim never raises provenance strength: matching notices stay unverified.
  return [{ path: rel, sha256: digest, claim_status: matches ? "unverified" : "refused" }];
}


/**
 * The controller observed a stable lane receipt (CD4/CD11 step 9): publish the
 * submitted-handoff pointer with the controller's binding, then exclusively
 * create handoff-origin.json (controller_observed, native_task_completed=false).
 * Any notice the worker left is recorded as a claim and never raises provenance.
 *
 * C-H1-1: the receipt is checked against secrets_policy in memory first. A receipt
 * that would need redaction, or a policy that cannot apply, is refused before any
 * pointer, origin or retained copy; the receipt is never rewritten and the refusal
 * carries no receipt content. Every later read must hash to the scanned bytes.
 *
 * C13: a present but unreadable or invalid settings policy refuses
 * (handoff_secret_policy_unavailable). The pointer is published only for the scanned
 * bytes, and the origin is created only after a contained canonical re-read matches them.
 */
export function submitObservedHandoff(input: {
  cwd: string;
  assignment: TaskAssignmentV2;
  binding: DispatchBindingEnvelope;
  controllerInstanceId: string;
  packageIdentity: { id: string; sha256: string } | null;
  now: () => string;
}): { ok: true; origin: HandoffOriginV1; origin_ref: FileRef } | Refused {
  const a = input.assignment;
  const laneRel = `${GUILD_DIR_NAME}/runs/${a.run_id}/handoffs/${a.worker_role}-${a.logical_task_id}.md`;
  const policy = configuredSecretsPolicy(input.cwd);
  if (policy === null) return refuse("handoff_secret_policy_unavailable");
  const scanned = containedBytes(input.cwd, laneRel);
  if (scanned === null) return refuse("handoff_receipt_unreadable");
  const text = scanned.toString("utf8");
  const scrub = applySecretsPolicy(text, policy, { noTruncate: true });
  if (!scrub.ok || scrub.value !== text) return refuse("handoff_secret_scrub_required");
  const scannedDigest = sha256(scanned);
  const at = input.now();
  const published = publishScannedHandoffPointer({
    cwd: input.cwd, assignment: input.assignment, submittedAt: at, binding: input.binding, scannedBytes: scanned,
  });
  if (!published.ok) return refuse(published.reason === "receipt_changed" ? "handoff_receipt_changed" : "handoff_pointer_refused");
  const pointer = published.submitted;
  if (pointer.receipt_id !== `handoff-sha256:${scannedDigest}` || pointer.receipt_path !== laneRel) return refuse("handoff_receipt_changed");
  // F3: re-read the canonical path under physical containment before the origin exists.
  const receiptBytes = containedBytes(input.cwd, laneRel);
  if (receiptBytes === null) return refuse("handoff_receipt_unreadable");
  if (sha256(receiptBytes) !== scannedDigest) return refuse("handoff_receipt_changed");
  const origin: HandoffOriginV1 = {
    schema_version: HANDOFF_ORIGIN_SCHEMA,
    origin_kind: "controller_observed",
    native_task_completed: false,
    controller_instance_id: input.controllerInstanceId,
    package_identity: input.packageIdentity,
    receipt_sha256: sha256(receiptBytes),
    observed_at: at,
    reported_claims: classifyNotice(input.cwd, input.assignment, input.packageIdentity),
  };
  const rel = originRel(idsOf(input.assignment));
  const outcome = writeExclusiveIdempotent(path.resolve(input.cwd, rel), json(origin));
  if (outcome === "conflict") {
    const existing = readJsonFile(path.resolve(input.cwd, rel)) as HandoffOriginV1 | null;
    if (!existing || existing.receipt_sha256 !== origin.receipt_sha256 || existing.controller_instance_id !== origin.controller_instance_id) {
      return refuse("handoff_origin_conflict");
    }
    return { ok: true, origin: existing, origin_ref: fileRef(input.cwd, rel)! };
  }
  return { ok: true, origin, origin_ref: fileRef(input.cwd, rel)! };
}


// ── Run-tree walk ────────────────────────────────────────────────────────────

export function walkInstances(cwd: string, runId: string): Array<{ ids: TaskCellInstanceIds; attemptRel: string }> {
  const cellsRoot = path.join(durableGuildDir(cwd), "runs", runId, "task-cells");
  const out: Array<{ ids: TaskCellInstanceIds; attemptRel: string }> = [];
  const list = (dir: string): string[] => {
    try {
      return fs.readdirSync(dir).sort();
    } catch {
      return [];
    }
  };
  for (const logical of list(cellsRoot)) {
    for (const attemptDir of list(path.join(cellsRoot, logical, "attempts"))) {
      const attempt = Number.parseInt(attemptDir, 10);
      if (!Number.isInteger(attempt) || attempt < 1 || String(attempt) !== attemptDir) continue;
      const attemptRel = runRel(runId, "task-cells", logical, "attempts", attemptDir, "attempt.json");
      for (const instance of list(path.join(cellsRoot, logical, "attempts", attemptDir, "instances"))) {
        out.push({ ids: { run_id: runId, logical_task_id: logical, attempt, instance_id: instance }, attemptRel });
      }
    }
  }
  return out;
}


function findAssignmentByInstance(cwd: string, runId: string, instanceId: string): TaskAssignmentV2 | null {
  for (const { ids } of walkInstances(cwd, runId)) {
    if (ids.instance_id !== instanceId) continue;
    const a = readTaskAssignmentV2(cwd, taskCellPaths(ids).assignment_path);
    if (a && a.instance_id === instanceId) return a;
  }
  return null;
}


// ── team_lead decision (CD12) ────────────────────────────────────────────────

export interface TaskCellDecisionV1 {
  schema_version: typeof TASK_CELL_DECISION_SCHEMA;
  run_id: string;
  root_id: string;
  instance_id: string;
  assignment_id: string;
  receipt_id: string;
  validation_result_id: string;
  authority: "team_lead";
  lead_binding_id: string;
  decided_by: string;
  decision: "accepted" | "rejected";
  at: string;
  reason: string | null;
}


const derivedDecidedBy = (leadBindingId: string) => `lead_binding:${leadBindingId}`;


/**
 * Operator CLI `decide` (CD12): refuses unless the given lead binding equals the
 * instance assignment's and the claim's. decided_by is DERIVED from the lead
 * binding; any caller-supplied decided_by is ignored (no free text).
 */
export function recordAuthorityDecision(input: {
  cwd: string;
  runId: string;
  instanceId: string;
  leadBindingId: string;
  decision: "accepted" | "rejected";
  reason: string | null;
  now?: () => string;
  /** Ignored: decided_by is always derived from the lead binding. */
  decidedBy?: unknown;
}): { ok: true; path: string; decision: TaskCellDecisionV1 } | Refused {
  if (input.decision !== "accepted" && input.decision !== "rejected") return refuse("decision_invalid");
  if (!isSafeSegment(input.instanceId)) return refuse("instance_unknown");
  const claim = readClaim(input.cwd, input.runId);
  if (!claim) return refuse("controller_claim_absent");
  const assignment = findAssignmentByInstance(input.cwd, input.runId, input.instanceId);
  if (!assignment) return refuse("instance_unknown");
  const lead = leadOf(assignment);
  if (lead.team_lead_instance_id !== null) return refuse("team_lead_instance_unsupported");
  if (input.leadBindingId !== lead.lead_binding_id || input.leadBindingId !== claim.lead_binding_id) {
    return refuse("lead_binding_mismatch");
  }
  const ids = idsOf(assignment);
  const validation = readJsonFile(path.resolve(input.cwd, taskCellPaths(ids).validation_path)) as HandoffValidationV1 | null;
  if (!validation || validation.schema_version !== "guild.handoff_validation.v1" || validation.assignment_id !== assignmentId(assignment)) {
    return refuse("validation_absent");
  }
  if (regularBytes(path.resolve(input.cwd, taskCellPaths(ids).receipt_path)) === null) return refuse("retained_receipt_absent");
  const record: TaskCellDecisionV1 = {
    schema_version: TASK_CELL_DECISION_SCHEMA,
    run_id: input.runId,
    root_id: claim.root_id,
    instance_id: input.instanceId,
    assignment_id: assignmentId(assignment),
    receipt_id: validation.receipt_id,
    validation_result_id: validation.validation_result_id,
    authority: "team_lead",
    lead_binding_id: input.leadBindingId,
    decided_by: derivedDecidedBy(input.leadBindingId),
    decision: input.decision,
    at: (input.now ?? (() => new Date().toISOString()))(),
    reason: input.reason ?? null,
  };
  const rel = decisionRel(input.runId, input.instanceId);
  if (!writeExclusive(path.resolve(input.cwd, rel), json(record))) return refuse("decision_already_recorded");
  return { ok: true, path: rel, decision: record };
}


/** Read and verify a team_lead decision against the current assignment, receipt, validation and claim. */
export function readTeamLeadDecision(
  cwd: string,
  assignment: TaskAssignmentV2,
  claim: Pick<TaskCellControllerClaimV1, "lead_binding_id" | "root_id">,
  validation: HandoffValidationV1,
  operatorUid: number,
): { ok: true; decision: TaskCellDecisionV1; ref: FileRef } | Refused {
  const rel = decisionRel(assignment.run_id, assignment.instance_id);
  const abs = path.resolve(cwd, rel);
  if (!fs.existsSync(abs)) return refuse("awaiting_team_lead");
  if (!ownedByUid(abs, operatorUid)) return refuse("team_lead_decision_untrusted_file");
  const bytes = regularBytes(abs)!;
  let d: TaskCellDecisionV1;
  try {
    d = JSON.parse(bytes.toString("utf8")) as TaskCellDecisionV1;
  } catch {
    return refuse("team_lead_decision_malformed");
  }
  if (
    d.schema_version !== TASK_CELL_DECISION_SCHEMA || d.authority !== "team_lead" ||
    d.lead_binding_id !== leadOf(assignment).lead_binding_id || d.lead_binding_id !== claim.lead_binding_id ||
    d.decided_by !== derivedDecidedBy(d.lead_binding_id) || d.run_id !== assignment.run_id ||
    d.root_id !== claim.root_id || d.instance_id !== assignment.instance_id ||
    d.assignment_id !== assignmentId(assignment) || d.receipt_id !== validation.receipt_id ||
    d.validation_result_id !== validation.validation_result_id ||
    (d.decision !== "accepted" && d.decision !== "rejected") || typeof d.at !== "string"
  ) return refuse("team_lead_decision_mismatch");
  return { ok: true, decision: d, ref: { path: rel, sha256: sha256(bytes) } };
}


// ── reviewer_cell from the approved broker slot (CD12 a–f) ───────────────────

export interface ReviewRequestV1 {
  schema_version: typeof TASK_CELL_REVIEW_REQUEST_SCHEMA;
  request_id: string;
  packet_id: string;
  reviewer_participant_id: string;
  participation_kind: string;
  role_ref: string;
  proposal_sha256: string;
  retained_receipt: FileRef;
  reviewed: { cell_id: string; logical_task_id: string; instance_id: string; worker_role: string; host_family: string };
  evidence_dir: string;
}


export interface ReviewerAuthority {
  decision: "accepted" | "rejected" | "awaiting" | "review_refused";
  reason: string | null;
  gate_conditions?: GatePassConditions;
  /** Pins for the acceptance evidence's review block (present once all files verified). */
  evidence?: {
    reviewer_participant_id: string;
    participation_kind: string;
    role_ref: string;
    packet_id: string;
    request: FileRef;
    candidate: FileRef;
    packet: FileRef;
    invocation: FileRef & { invocation_id: string };
    adapter_exit: FileRef;
    result: FileRef;
    reviewer_family: string;
    author_family: string;
    independence: string;
    served_model: string;
    finished_at: string;
  };
}


/** packet_id = '<run_id>-<logical_task_id>-a<attempt>-review' (CD12). */
export function reviewPacketId(ids: Pick<TaskCellInstanceIds, "run_id" | "logical_task_id" | "attempt">): string {
  return `${ids.run_id}-${ids.logical_task_id}-a${ids.attempt}-review`;
}


/** The request fields every broker review request carries (TaskCell and source-basis). */
interface BrokerRequestCore {
  request_id: string;
  packet_id: string;
  reviewer_participant_id: string;
  participation_kind: string;
  role_ref: string;
  proposal_sha256: string;
  reviewed: { host_family: string };
  evidence_dir: string;
}


/**
 * The shared CD12 (a)–(f) verifier. Request-kind–specific joins run through
 * `requestJoin` at the same point the TaskCell receipt pin always ran (after the
 * candidate packet check, before the invocation join), so every TaskCell check
 * and refusal reason is unchanged.
 */
function verifyBrokerReview(input: {
  cwd: string;
  requestAbs: string;
  proposal: TeamProposalV2;
  reviewedHostFamily: string;
  operatorUid: number;
  knownInvocationIds?: readonly string[];
  parseRequest: (value: unknown) => BrokerRequestCore | null;
  requestJoin: (request: BrokerRequestCore, candidate: Record<string, unknown>) => string | null;
}): ReviewerAuthority {
  const refused = (reason: string): ReviewerAuthority => ({ decision: "review_refused", reason });
  const requestAbs = input.requestAbs;
  if (!fs.existsSync(requestAbs)) return { decision: "awaiting", reason: "review_request_absent" };
  if (!ownedByUid(requestAbs, input.operatorUid)) return refused("review_file_untrusted:request");
  const requestBytes = fs.readFileSync(requestAbs);
  let request: BrokerRequestCore | null;
  try {
    request = input.parseRequest(JSON.parse(requestBytes.toString("utf8")));
  } catch {
    return refused("review_request_malformed");
  }
  if (!request || typeof request.evidence_dir !== "string" || typeof request.packet_id !== "string") return refused("review_request_malformed");
  // Evidence lives only in this request's own review directory, reached through real directories inside the root.
  const runId = input.proposal.run_id;
  if (!isSafeSegment(runId) || !isSafeSegment(request.packet_id) || request.evidence_dir !== runRel(runId, "review", request.packet_id)) {
    return refused("review_evidence_dir_noncanonical");
  }
  const dirContained = checkContained(input.cwd, request.evidence_dir, { policy: "physical" });
  if (isRefused(dirContained)) return refused("review_evidence_dir_uncontained");
  const dirAbs = path.resolve(input.cwd, request.evidence_dir);
  const dirStat = fs.lstatSync(dirAbs, { throwIfNoEntry: false });
  if (dirStat !== undefined && (dirStat.isSymbolicLink() || !dirStat.isDirectory())) return refused("review_evidence_dir_uncontained");
  const rel = (name: string) => path.relative(input.cwd, path.join(dirAbs, name));
  const names = ["candidate.json", "packet.txt", "adapter-exit.json", "result.json", "invocation.json"] as const;
  // (a) every file regular, non-symlink and operator-owned. Missing → awaiting.
  for (const name of names) {
    const abs = path.join(dirAbs, name);
    let exists = false;
    try {
      fs.lstatSync(abs);
      exists = true;
    } catch {
      exists = false;
    }
    if (!exists) return { decision: "awaiting", reason: name === "invocation.json" ? "review_invocation_absent" : `review_evidence_absent:${name}` };
    if (!ownedByUid(abs, input.operatorUid)) return refused(`review_file_untrusted:${name}`);
  }
  const read = Object.fromEntries(names.map((n) => [n, containedBytes(input.cwd, rel(n))]));
  if (Object.values(read).some((b) => b === null)) return refused("review_evidence_dir_uncontained");
  const bytes = read as Record<(typeof names)[number], Buffer>;
  const parse = (n: (typeof names)[number]): Record<string, unknown> | null => {
    try {
      const v = JSON.parse(bytes[n].toString("utf8"));
      return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };
  const candidate = parse("candidate.json");
  const adapterExit = parse("adapter-exit.json");
  const invocation = validateReviewInvocationV1(parse("invocation.json"));
  if (!candidate || !adapterExit) return refused("review_evidence_malformed");
  if (!invocation) return refused("review_invocation_malformed");

  // (b) approved slot: participation_kind and role_ref checked as separate fields.
  if (request.proposal_sha256 !== input.proposal.proposal_hash) return refused("proposal_mismatch");
  const slot = input.proposal.participants.find((p) => p.participant_id === request!.reviewer_participant_id);
  if (!slot) return refused("reviewer_not_in_proposal");
  if (slot.participation_kind !== "reviewer_cross_host" || request.participation_kind !== "reviewer_cross_host") {
    return refused("reviewer_slot_not_cross_host");
  }
  if (request.role_ref !== slot.role_ref) return refused("reviewer_role_mismatch");
  if (candidate["reviewer_participant_id"] !== slot.participant_id) return refused("candidate_participant_mismatch");
  if (candidate["reviewer_role"] !== slot.role_ref) return refused("candidate_role_mismatch");
  if (candidate["packet_id"] !== request.packet_id) return refused("candidate_packet_mismatch");
  const joinRefusal = input.requestJoin(request, candidate);
  if (joinRefusal !== null) return refused(joinRefusal);

  // (c) invocation join.
  if (
    invocation.packet_id !== request.packet_id || invocation.request_id !== request.request_id ||
    invocation.reviewer_participant_id !== request.reviewer_participant_id ||
    invocation.participation_kind !== request.participation_kind || invocation.role_ref !== request.role_ref
  ) return refused("invocation_request_mismatch");
  const joins: Array<[keyof typeof invocation, Buffer, string]> = [
    ["request", requestBytes, path.relative(input.cwd, requestAbs)],
    ["candidate", bytes["candidate.json"], rel("candidate.json")],
    ["packet", bytes["packet.txt"], rel("packet.txt")],
    ["result", bytes["result.json"], rel("result.json")],
    ["adapter_exit", bytes["adapter-exit.json"], rel("adapter-exit.json")],
  ];
  for (const [field, b, relPath] of joins) {
    const ref = invocation[field] as { path: string; sha256: string };
    if (ref.sha256 !== sha256(b) || path.normalize(ref.path) !== path.normalize(relPath)) return refused(`invocation_hash_mismatch:${String(field)}`);
  }
  if ((input.knownInvocationIds ?? []).includes(invocation.invocation_id)) return refused("invocation_id_reused");
  const adapterMismatch = invocationAdapterMismatch(invocation, adapterExit);
  if (adapterMismatch !== null) return refused(`invocation_adapter_mismatch:${adapterMismatch}`);
  if (invocation.exit !== 0 || adapterExit["exit"] !== 0) return refused("broker_exit_nonzero");
  if (!(Date.parse(invocation.started_at) < Date.parse(invocation.finished_at))) return refused("invocation_times_invalid");
  try {
    const resultMtime = fs.lstatSync(path.join(dirAbs, "result.json")).mtimeMs;
    const invocationMtime = fs.lstatSync(path.join(dirAbs, "invocation.json")).mtimeMs;
    if (resultMtime > invocationMtime) return refused("result_after_invocation");
  } catch {
    return refused("review_evidence_unreadable");
  }

  // (d) independence.
  if (invocation.reviewer_family === invocation.author_family) return refused("same_family_review");
  if (invocation.author_family !== input.reviewedHostFamily || request.reviewed?.host_family !== input.reviewedHostFamily) {
    return refused("author_family_not_reviewed_host");
  }
  if (invocation.independence !== REQUIRED_INDEPENDENCE[slot.participation_kind]) return refused("independence_mismatch");

  // (e) canonical result, then (f) the unchanged gate evaluator.
  const result = validateReviewResultV1Strict(parse("result.json"));
  if (!result) return refused("review_result_not_canonical");
  const gate = evaluateGatePass({
    resultRaw: bytes["result.json"].toString("utf8"),
    artifactBytes: bytes["candidate.json"],
    packetId: request.packet_id,
    forcePass: false,
  });
  const evidence: ReviewerAuthority["evidence"] = {
    reviewer_participant_id: slot.participant_id,
    participation_kind: slot.participation_kind,
    role_ref: slot.role_ref,
    packet_id: request.packet_id,
    request: { path: path.relative(input.cwd, requestAbs), sha256: sha256(requestBytes) },
    candidate: { path: rel("candidate.json"), sha256: sha256(bytes["candidate.json"]) },
    packet: { path: rel("packet.txt"), sha256: sha256(bytes["packet.txt"]) },
    invocation: { path: rel("invocation.json"), sha256: sha256(bytes["invocation.json"]), invocation_id: invocation.invocation_id },
    adapter_exit: { path: rel("adapter-exit.json"), sha256: sha256(bytes["adapter-exit.json"]) },
    result: { path: rel("result.json"), sha256: sha256(bytes["result.json"]) },
    reviewer_family: invocation.reviewer_family,
    author_family: invocation.author_family,
    independence: invocation.independence,
    served_model: invocation.served_model,
    finished_at: invocation.finished_at,
  };
  if (!gate.conditions.parses || !gate.conditions.packet_id_match || !gate.conditions.sha256_match) {
    return { decision: "review_refused", reason: "gate_binding_failed", gate_conditions: gate.conditions };
  }
  if (!gate.pass) return { decision: "rejected", reason: "review_not_satisfied", gate_conditions: gate.conditions, evidence };
  return { decision: "accepted", reason: null, gate_conditions: gate.conditions, evidence };
}


/**
 * Derive reviewer_cell from root's broker evidence for one review request
 * (CD12). awaiting when a required file (including the invocation record) is
 * absent; rejected for a canonical non-satisfied or blocking result; accepted
 * only when (a)–(f) all hold; review_refused for anything else. There is no
 * force-pass path, and a nonzero exit never grants authority.
 */
export function deriveReviewerCellAuthority(input: {
  cwd: string;
  requestPath: string;
  proposal: TeamProposalV2;
  reviewedHostFamily: string;
  operatorUid: number;
  knownInvocationIds?: readonly string[];
}): ReviewerAuthority {
  return verifyBrokerReview({
    cwd: input.cwd,
    requestAbs: path.isAbsolute(input.requestPath) ? input.requestPath : path.resolve(input.cwd, input.requestPath),
    proposal: input.proposal,
    reviewedHostFamily: input.reviewedHostFamily,
    operatorUid: input.operatorUid,
    knownInvocationIds: input.knownInvocationIds,
    parseRequest: (value) => value as ReviewRequestV1,
    requestJoin: (request, candidate) => {
      const r = request as unknown as ReviewRequestV1;
      const pinned = candidate["retained_receipt"] as { path?: unknown; sha256?: unknown } | undefined;
      if (pinned?.path !== r.retained_receipt?.path || pinned?.sha256 !== r.retained_receipt?.sha256) {
        return "candidate_receipt_not_pinned";
      }
      const receiptNow = regularBytes(path.resolve(input.cwd, r.retained_receipt.path));
      if (receiptNow === null || sha256(receiptNow) !== r.retained_receipt.sha256) return "retained_receipt_changed";
      return null;
    },
  });
}


// ── Reviewed source basis (CD22, F1) ─────────────────────────────────────────

/**
 * A source-commit review request (root-confirmed additive shape). It names the
 * reviewed commit and carries no TaskCell, instance or receipt identifiers.
 */
export interface SourceBasisReviewRequestV1 {
  schema_version: typeof SOURCE_BASIS_REVIEW_REQUEST_SCHEMA;
  request_id: string;
  packet_id: string;
  reviewer_participant_id: string;
  participation_kind: string;
  role_ref: string;
  proposal_sha256: string;
  reviewed_commit: string;
  reviewed: { host_family: string };
  evidence_dir: string;
}


/** Where the genuine basis review lives: its own Guild root, proposal, decision and request. */
export interface ReviewedBasisInput {
  /** Absolute Guild root holding the basis review (may differ from the TaskCell root). */
  root: string;
  /** Root-relative path of the basis review's approved guild.team_proposal.v2. */
  proposalPath: string;
  /** Root-relative path of the guild.team_decision.v1 approving that proposal. */
  decisionPath: string;
  /** Root-relative path of the guild.source_basis_review_request.v1. */
  requestPath: string;
}


/** The immutable proof pinned in claim.reviewed_basis and re-verified on every read. */
export interface ReviewedBasisPins {
  root: string;
  commit: string;
  proposal: FileRef;
  decision: FileRef;
  request: FileRef;
  candidate: FileRef;
  packet: FileRef;
  adapter_exit: FileRef;
  invocation: FileRef & { invocation_id: string };
  result: FileRef;
}


const COMMIT_HEX = /^[0-9a-f]{40}$/;


function parseSourceBasisRequest(value: unknown): SourceBasisReviewRequestV1 | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (v["schema_version"] !== SOURCE_BASIS_REVIEW_REQUEST_SCHEMA) return null;
  for (const k of ["request_id", "packet_id", "reviewer_participant_id", "participation_kind", "role_ref", "proposal_sha256", "evidence_dir"]) {
    if (typeof v[k] !== "string" || (v[k] as string).length === 0) return null;
  }
  if (typeof v["reviewed_commit"] !== "string" || !COMMIT_HEX.test(v["reviewed_commit"])) return null;
  const reviewed = v["reviewed"] as Record<string, unknown> | undefined;
  if (!reviewed || typeof reviewed["host_family"] !== "string" || reviewed["host_family"].length === 0) return null;
  return v as unknown as SourceBasisReviewRequestV1;
}


/** Invocation ids used by any OTHER request's evidence of the same run (source-basis or TaskCell). */
function otherRunInvocationIds(root: string, runId: string, exceptPacket: string): string[] {
  return otherInvocationIds(root, runId, exceptPacket);
}


function readRootFile(root: string, rel: string, operatorUid: number): { bytes: Buffer; ref: FileRef } | null {
  if (typeof rel !== "string" || rel.length === 0 || path.isAbsolute(rel)) return null;
  const abs = path.resolve(root, rel);
  const relNorm = path.relative(root, abs);
  if (relNorm.startsWith("..") || path.isAbsolute(relNorm)) return null;
  if (!ownedByUid(abs, operatorUid)) return null;
  // Same boundary as the evidence directory: no symlinked ancestor may leave the basis root.
  const bytes = containedBytes(root, relNorm);
  return bytes === null ? null : { bytes, ref: { path: relNorm, sha256: sha256(bytes) } };
}


export type SourceBasisVerdict =
  | { ok: true; pins: ReviewedBasisPins }
  | { ok: false; reason: "basis_unreviewed" | "source_commit_absent"; detail: string };


/**
 * Verify a reviewed source basis (CD22 + root Q1–Q3): the basis proposal is
 * approved by its decision through the canonical dispatchGate; the source-basis
 * request is bound to that proposal and passes the same CD12 (a)–(f) checks as a
 * TaskCell review; request.reviewed_commit and candidate.reviewed_commit are the
 * same 40-hex commit and equal `expectedCommit` (the verified package's
 * source_commit). Read-only; never rewrites any basis file.
 */
export function verifySourceBasisReview(input: {
  basis: ReviewedBasisInput;
  expectedCommit: string | null;
  operatorUid: number;
}): SourceBasisVerdict {
  const no = (detail: string): SourceBasisVerdict => ({ ok: false, reason: "basis_unreviewed", detail });
  if (input.expectedCommit === null) return { ok: false, reason: "source_commit_absent", detail: "package source_commit is null" };
  if (!COMMIT_HEX.test(input.expectedCommit)) return no("package source_commit is not a 40-hex commit");
  const b = input.basis;
  if (!b || typeof b.root !== "string" || !path.isAbsolute(b.root)) return no("basis root must be absolute");
  let root: string;
  try {
    root = fs.realpathSync(b.root);
  } catch {
    return no("basis root unreadable");
  }
  const proposalFile = readRootFile(root, b.proposalPath, input.operatorUid);
  const decisionFile = readRootFile(root, b.decisionPath, input.operatorUid);
  if (!proposalFile || !decisionFile) return no("basis proposal or decision unreadable");
  let proposal: TeamProposalV2;
  let decision: TeamDecisionV1;
  try {
    proposal = parseYaml(proposalFile.bytes.toString("utf8")) as TeamProposalV2;
    decision = parseYaml(decisionFile.bytes.toString("utf8")) as TeamDecisionV1;
  } catch {
    return no("basis proposal or decision unparseable");
  }
  const gate = dispatchGate(proposal, decision);
  if (!gate.allowed) return no(`basis decision does not approve the basis proposal: ${gate.reason ?? ""}`);
  const requestFile = readRootFile(root, b.requestPath, input.operatorUid);
  if (!requestFile) return no("basis request unreadable");
  let request: SourceBasisReviewRequestV1 | null;
  try {
    request = parseSourceBasisRequest(JSON.parse(requestFile.bytes.toString("utf8")));
  } catch {
    request = null;
  }
  if (!request) return no("basis request is not a guild.source_basis_review_request.v1");
  const authority = verifyBrokerReview({
    cwd: root,
    requestAbs: path.resolve(root, requestFile.ref.path),
    proposal,
    reviewedHostFamily: request.reviewed.host_family,
    operatorUid: input.operatorUid,
    knownInvocationIds: otherRunInvocationIds(root, proposal.run_id, request.packet_id),
    parseRequest: parseSourceBasisRequest,
    requestJoin: (req, candidate) => {
      const r = req as unknown as SourceBasisReviewRequestV1;
      return candidate["reviewed_commit"] === r.reviewed_commit ? null : "candidate_commit_mismatch";
    },
  });
  if (authority.decision !== "accepted" || !authority.evidence) return no(`basis review ${authority.decision}: ${authority.reason ?? ""}`);
  if (request.reviewed_commit !== input.expectedCommit) return no("reviewed_commit is not the package source_commit");
  const e = authority.evidence;
  return {
    ok: true,
    pins: {
      root, commit: request.reviewed_commit, proposal: proposalFile.ref, decision: decisionFile.ref, request: e.request,
      candidate: e.candidate, packet: e.packet, adapter_exit: e.adapter_exit, invocation: e.invocation, result: e.result,
    },
  };
}


/**
 * Re-verify pinned basis proof (preflight P6, CD17b check 8): every pinned file
 * still hashes to its pin, the full basis verification still holds from the
 * pinned paths, and its commit equals the current package source_commit.
 */
export function reverifyReviewedBasis(pins: ReviewedBasisPins | null | undefined, currentCommit: string | null, operatorUid: number): boolean {
  if (!pins || typeof pins.root !== "string") return false;
  for (const ref of [pins.proposal, pins.decision, pins.request, pins.candidate, pins.packet, pins.adapter_exit, pins.invocation, pins.result]) {
    const bytes = ref && regularBytes(path.resolve(pins.root, ref.path));
    if (!bytes || sha256(bytes) !== ref.sha256) return false;
  }
  const again = verifySourceBasisReview({
    basis: { root: pins.root, proposalPath: pins.proposal.path, decisionPath: pins.decision.path, requestPath: pins.request.path },
    expectedCommit: currentCommit,
    operatorUid,
  });
  return again.ok && again.pins.commit === pins.commit && JSON.stringify(again.pins) === JSON.stringify(pins);
}


/** Invocation ids already used by any OTHER review request's evidence in this run. */
export function otherInvocationIds(cwd: string, runId: string, exceptPacket: string): string[] {
  const reviewRoot = path.resolve(cwd, runRel(runId, "review"));
  let dirs: string[];
  try {
    dirs = fs.readdirSync(reviewRoot);
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const d of dirs) {
    if (d === exceptPacket) continue;
    const inv = readJsonFile(path.join(reviewRoot, d, "invocation.json")) as { invocation_id?: unknown } | null;
    if (typeof inv?.invocation_id === "string") out.push(inv.invocation_id);
  }
  return out;
}


// ── Acceptance evidence (CD17) and the one E00 release predicate ─────────────

/**
 * The CD23 real_consumer_context: the CURRENT reader's context, every field
 * required and independently re-verified at each read (never trusted as given).
 */
export interface ReleaseConsumerContext {
  root_id: string;
  source_id: string;
  source_revision: string;
  package_identity: { id: string; sha256: string };
  package_root: string;
  provider: string;
  host_profile_id: string;
  run_id: string;
  instance_ids: string[];
}


export interface ConsumerContextInput {
  mode: "same_run" | "release";
  /** release mode: the complete CD23 real_consumer_context the reader re-verifies now. */
  context?: ReleaseConsumerContext;
}


export interface ConsumerSpec {
  policy: WorkerTrustPolicy;
  context: ConsumerContextInput;
}


export interface ProducerContext {
  source_id: string;
  source_revision: string | null;
  package_identity: { id: string; sha256: string } | null;
  provider: string;
  host_profile_id: string | null;
}


export interface EvidencePin extends FileRef { role: string }


export interface AcceptanceEvidencePreV1 {
  schema_version: typeof ACCEPTANCE_EVIDENCE_SCHEMA;
  identity: {
    root_id: string; source_id: string; root_fingerprint: string | null; run_id: string;
    logical_task_id: string; attempt: number; instance_id: string; controller_instance_id: string;
    operator_uid: number; worker_uid: number; lead_binding_id: string;
  };
  producer_context: ProducerContext & {
    package_release_version: string | null; package_current_package: string | null; package_root: string | null;
    worker_trust_policy: WorkerTrustPolicy; acceptance_policy_version: string; lead_binding_id: string;
    /** The claim's reviewed source-basis pins (root Q2), re-verified at CD17b check 8. */
    reviewed_basis: ReviewedBasisPins | null;
  };
  bound_artifacts: {
    assignment_sha256: string;
    done_when_ref: unknown;
    retained_receipt_sha256: string;
    origin_sha256: string;
    validation_result_id: string;
    validation_sha256: string;
    ledger_sha256: string;
    oracle_evidence: Array<FileRef & { oracle_id: string; result: string }>;
    team_lead: FileRef & { lead_binding_id: string; decided_by: string; decision: string; at: string };
    review: (NonNullable<ReviewerAuthority["evidence"]> & { source: "broker"; result_schema_valid: true; exit: 0; gate_conditions: GatePassConditions }) | null;
    deterministic_floor: { validated_at: string };
    oracle_plan: FileRef;
    oracle_plan_decision: FileRef;
    ack_claim: FileRef;
  };
  /** Every bound file, verified by hash at CD17b check 3 and by the closed audit. */
  pins: EvidencePin[];
  intended_acceptance: IntendedAcceptance;
  reviewer_cell_id: null;
  written_at: string;
}


export interface AcceptanceEvidenceFinalV1 {
  schema_version: typeof ACCEPTANCE_EVIDENCE_FINAL_SCHEMA;
  pre_sha256: string;
  acceptance_sha256: string;
  finalized_at: string;
  reconciliation_manifest: Array<{ kind: "acceptance" | "validation" | "handoff"; path: string; sha256: string }>;
  reconciliation_manifest_complete: true;
}


export type QualificationReason =
  | "not_released"
  | "finalization_incomplete"
  | "evidence_untrusted_file"
  | "evidence_binding_mismatch"
  | "bound_hash_mismatch"
  | "root_identity_mismatch"
  | "qualified_other_context"
  | "package_identity_unverified"
  | "source_commit_absent"
  | "authorities_mismatch"
  | "lifecycle_event_incomplete"
  | "reconciliation_sidecar_missing"
  | "reconciliation_manifest_incomplete"
  | "prerelease_bus_join_missing"
  | "basis_unreviewed";


export interface QualificationVerdict {
  qualified_release: boolean;
  reason: QualificationReason | null;
  mechanical_acceptance: "accepted" | "rejected";
  /** Historical fact: the producing context sealed in pre.json. */
  producer_context: ProducerContext | null;
  /** Current fact: the reader's consumer context as verified at this read (null when unverifiable). */
  consumer_context: ProducerContext | null;
}


export function readPre(cwd: string, ids: TaskCellInstanceIds): { pre: AcceptanceEvidencePreV1; bytes: Buffer; abs: string } | null {
  const abs = path.resolve(cwd, evidenceRel(ids.run_id, ids.instance_id, "pre.json"));
  const bytes = regularBytes(abs);
  if (bytes === null) return null;
  try {
    const pre = JSON.parse(bytes.toString("utf8")) as AcceptanceEvidencePreV1;
    return pre.schema_version === ACCEPTANCE_EVIDENCE_SCHEMA ? { pre, bytes, abs } : null;
  } catch {
    return null;
  }
}


function producerOf(pre: AcceptanceEvidencePreV1): ProducerContext {
  const p = pre.producer_context;
  return { source_id: p.source_id, source_revision: p.source_revision, package_identity: p.package_identity, provider: p.provider, host_profile_id: p.host_profile_id };
}


const sameContext = (a: ProducerContext, b: ProducerContext): boolean =>
  a.source_id === b.source_id && a.source_revision === b.source_revision &&
  a.package_identity?.id === b.package_identity?.id && a.package_identity?.sha256 === b.package_identity?.sha256 &&
  a.provider === b.provider && a.host_profile_id === b.host_profile_id;


/**
 * F6 / CD23: verify a release consumer context NOW. Every field is required;
 * root_id/source_id must be the reader's own root, run_id the acceptance's run
 * and the instance one of instance_ids; the package is re-read through
 * readVerifiedReleasePackageIdentity and must match identity and source
 * revision; the provider's host profile is recomputed. Null on any gap.
 */
function verifyReleaseConsumerContext(
  c: ReleaseConsumerContext | undefined,
  root: RootIdentity,
  ids: TaskCellInstanceIds,
): ProducerContext | null {
  if (!c || typeof c !== "object") return null;
  const str = (v: unknown) => typeof v === "string" && v.length > 0;
  if (![c.root_id, c.source_id, c.source_revision, c.package_root, c.provider, c.host_profile_id, c.run_id].every(str)) return null;
  if (!c.package_identity || !str(c.package_identity.id) || !str(c.package_identity.sha256)) return null;
  if (!Array.isArray(c.instance_ids) || !c.instance_ids.every(str)) return null;
  if (c.root_id !== root.root_id || c.source_id !== root.source_id) return null;
  if (c.run_id !== ids.run_id || !c.instance_ids.includes(ids.instance_id)) return null;
  if (!path.isAbsolute(c.package_root)) return null;
  let current: PackageIdentityView;
  try {
    current = readPackageIdentity(c.package_root);
  } catch {
    return null;
  }
  if (current.package_identity.id !== c.package_identity.id || current.package_identity.sha256 !== c.package_identity.sha256) return null;
  if (current.source_revision === null || current.source_revision !== c.source_revision) return null;
  if (c.host_profile_id !== hostProfileId(c.provider)) return null;
  return {
    source_id: c.source_id, source_revision: c.source_revision, package_identity: { id: c.package_identity.id, sha256: c.package_identity.sha256 },
    provider: c.provider, host_profile_id: c.host_profile_id,
  };
}


function lifecycleEventsComplete(cwd: string, ids: TaskCellInstanceIds): boolean {
  const telemetryDir = path.join(durableGuildDir(cwd), "runs", ids.run_id, "task-cell-telemetry");
  if (!fs.existsSync(path.join(telemetryDir, "events.jsonl"))) return false;
  let events: ReturnType<typeof readTaskCellLifecycleEvents>;
  try {
    events = readTaskCellLifecycleEvents({ cwd, runId: ids.run_id });
  } catch {
    return false;
  }
  for (const name of ["handoff_validated", "handoff_accepted"]) {
    const event = events.find((e) => e.instance_id === ids.instance_id && e.event_name === name);
    if (!event || !fs.existsSync(path.join(telemetryDir, "event-ids", event.event_id))) return false;
  }
  return true;
}


/**
 * CD17b — the only E00 release predicate. True only if the frozen acceptance
 * released downstream AND its sealed pre/final evidence still verifies now for
 * this consumer: bound hashes, root identity, trust policy, verified installed
 * package and source revision, authorities, producer/consumer context,
 * lifecycle and reconciliation completeness, and the pre-release bus/CAS
 * joins. Source-run harnesses fail check 8 by construction (mechanics_only).
 */
export function isQualifiedDownstreamRelease(cwd: string, runAcceptance: RunAcceptance, consumer: ConsumerSpec): QualificationVerdict {
  const ids = runAcceptance.ids;
  const acceptance = runAcceptance.acceptance;
  const mechanical = acceptance.downstream_release_at !== null ? "accepted" : "rejected";
  let verifiedConsumer: ProducerContext | null = null;
  const verdict = (reason: QualificationReason | null, producer: ProducerContext | null = null): QualificationVerdict =>
    ({ qualified_release: reason === null, reason, mechanical_acceptance: mechanical, producer_context: producer, consumer_context: verifiedConsumer });
  // (1)
  if (acceptance.downstream_release_at === null) return verdict("not_released");
  // (2)
  const uid = currentUid();
  const preRead = readPre(cwd, ids);
  const finalAbs = path.resolve(cwd, evidenceRel(ids.run_id, ids.instance_id, "final.json"));
  const finalBytes = regularBytes(finalAbs);
  if (!preRead || finalBytes === null) return verdict("finalization_incomplete");
  if (!ownedByUid(preRead.abs, uid) || !ownedByUid(finalAbs, uid)) return verdict("evidence_untrusted_file");
  const { pre } = preRead;
  const producer = producerOf(pre);
  let final: AcceptanceEvidenceFinalV1;
  try {
    final = JSON.parse(finalBytes.toString("utf8")) as AcceptanceEvidenceFinalV1;
  } catch {
    return verdict("finalization_incomplete", producer);
  }
  const acceptanceBytes = regularBytes(path.resolve(cwd, taskCellPaths(ids).acceptance_path));
  if (
    final.schema_version !== ACCEPTANCE_EVIDENCE_FINAL_SCHEMA || final.pre_sha256 !== sha256(preRead.bytes) ||
    acceptanceBytes === null || final.acceptance_sha256 !== sha256(acceptanceBytes)
  ) return verdict("evidence_binding_mismatch", producer);
  if (
    pre.identity.run_id !== ids.run_id || pre.identity.instance_id !== ids.instance_id ||
    pre.identity.logical_task_id !== ids.logical_task_id || pre.identity.attempt !== ids.attempt
  ) return verdict("evidence_binding_mismatch", producer);
  // (3)
  for (const pin of pre.pins) {
    const bytes = regularBytes(path.resolve(cwd, pin.path));
    if (bytes === null || sha256(bytes) !== pin.sha256) return verdict("bound_hash_mismatch", producer);
  }
  // (4)
  let root: RootIdentity;
  try {
    root = readRootIdentity(cwd);
  } catch {
    return verdict("root_identity_mismatch", producer);
  }
  if (root.root_id !== pre.identity.root_id || root.source_id !== pre.identity.source_id || root.root_fingerprint !== pre.identity.root_fingerprint) {
    return verdict("root_identity_mismatch", producer);
  }
  // (7)
  const policy = pre.producer_context.worker_trust_policy;
  const policyOk = policy === "cooperative_local" ? consumer.policy === "cooperative_local" : consumer.policy === policy;
  if (!policyOk) return verdict("qualified_other_context", producer);
  // (8)
  if (pre.producer_context.package_root === null || pre.producer_context.package_identity === null) {
    return verdict("package_identity_unverified", producer);
  }
  let pkg: PackageIdentityView;
  try {
    pkg = readPackageIdentity(pre.producer_context.package_root);
  } catch {
    return verdict("package_identity_unverified", producer);
  }
  if (pkg.package_identity.id !== producer.package_identity!.id || pkg.package_identity.sha256 !== producer.package_identity!.sha256) {
    return verdict("package_identity_unverified", producer);
  }
  if (pkg.source_revision === null || producer.source_revision === null) return verdict("source_commit_absent", producer);
  if (pkg.source_revision !== producer.source_revision) return verdict("package_identity_unverified", producer);
  // F1: the reviewed source basis pinned at start still verifies against the current package commit.
  if (!reverifyReviewedBasis(pre.producer_context.reviewed_basis, pkg.source_revision, uid)) return verdict("basis_unreviewed", producer);
  // (9)
  const observed = acceptance.authorities_observed;
  if (
    JSON.stringify(observed) !== JSON.stringify(pre.intended_acceptance.authorities_observed) ||
    !observed.some((o) => o.authority === "deterministic_floor") ||
    !observed.every((o) => o.decision === "accepted")
  ) return verdict("authorities_mismatch", producer);
  // (10) The consumer context is a CURRENT fact the reader verifies now; the producer
  // context above is the historical fact sealed in pre.json. They must be equal.
  let consumerContext: ProducerContext | null = null;
  if (consumer.context.mode === "same_run") {
    const claim = readClaim(cwd, ids.run_id);
    if (claim && claim.run_id === ids.run_id && claim.host_profile_id === hostProfileId(claim.provider)) {
      consumerContext = {
        source_id: claim.source_id, source_revision: claim.source_revision, package_identity: claim.package_identity,
        provider: claim.provider, host_profile_id: claim.host_profile_id,
      };
    }
  } else {
    consumerContext = verifyReleaseConsumerContext(consumer.context.context, root, ids);
  }
  if (!consumerContext) return verdict("qualified_other_context", producer);
  verifiedConsumer = consumerContext;
  if (!sameContext(producer, consumerContext)) return verdict("qualified_other_context", producer);
  // (11)
  if (!lifecycleEventsComplete(cwd, ids)) return verdict("lifecycle_event_incomplete", producer);
  if (final.reconciliation_manifest_complete !== true || !Array.isArray(final.reconciliation_manifest)) {
    return verdict("reconciliation_manifest_incomplete", producer);
  }
  const events = readBusLog(path.join(durableGuildDir(cwd), "runs", ids.run_id));
  for (const entry of final.reconciliation_manifest) {
    const bytes = regularBytes(path.resolve(cwd, entry.path));
    if (bytes === null || sha256(bytes) !== entry.sha256) return verdict("reconciliation_sidecar_missing", producer);
    let side: Record<string, unknown>;
    try {
      side = JSON.parse(bytes.toString("utf8")) as Record<string, unknown>;
    } catch {
      return verdict("reconciliation_sidecar_missing", producer);
    }
    const fact = Date.parse(String(side["fact_at"]));
    const rec = Date.parse(String(side["reconciled_at"]));
    if (!(fact <= rec)) return verdict("reconciliation_sidecar_missing", producer);
    const seq = side["bus_seq"];
    if (!events.some((e) => e.seq === seq && e.path === side["path"] && e.sha256 === side["sha256"])) {
      return verdict("reconciliation_sidecar_missing", producer);
    }
  }
  const sidecarDir = path.resolve(cwd, controllerRel(ids.run_id, "reconciliations", ids.instance_id));
  let sidecars: string[] = [];
  try {
    sidecars = fs.readdirSync(sidecarDir);
  } catch {
    sidecars = [];
  }
  const listed = new Set(final.reconciliation_manifest.map((m) => path.normalize(m.path)));
  for (const name of sidecars) {
    if (!listed.has(path.normalize(reconciliationRel(ids.run_id, ids.instance_id, path.basename(name, ".json"))))) {
      return verdict("reconciliation_manifest_incomplete", producer);
    }
  }
  // (12)
  const kinds: TaskCellArtifactKind[] = ["assignment", "ack", "handoff", "validation", "acceptance", "team_plan"];
  const assignment = readTaskAssignmentV2(cwd, taskCellPaths(ids).assignment_path);
  if (!assignment) return verdict("prerelease_bus_join_missing", producer);
  if (fs.existsSync(path.resolve(cwd, assignment.context_bundle_id))) kinds.push("context");
  if (verifyPrereleaseBusJoins(cwd, ids, kinds).some((j) => j.reason !== null)) return verdict("prerelease_bus_join_missing", producer);
  const plan = readTeamPlan(cwd, ids.run_id, assignment.phase_id as never);
  const planBytes = regularBytes(path.resolve(cwd, runRel(ids.run_id, "team-plan", `${assignment.phase_id}.json`)));
  if (!plan || planBytes === null) return verdict("prerelease_bus_join_missing", producer);
  return verdict(null, producer);
}


/**
 * The qualified acceptance set for a consumer: findRunAcceptances filtered
 * through CD17b. This wrapper is the ONLY place this module reads the raw
 * acceptance enumerator; release, admission and oracle consumers use it.
 */
export function findQualifiedRunAcceptances(cwd: string, runId: string, consumer: ConsumerSpec): RunAcceptance[] {
  return findRunAcceptances(cwd, runId).filter((ra) => isQualifiedDownstreamRelease(cwd, ra, consumer).qualified_release);
}


export interface ControllerHandleV1 {
  schema_version: typeof CONTROLLER_HANDLE_SCHEMA;
  instance_id: string;
  state: "spawn_pending" | "spawned";
  pane_id?: string | null;
  pane_pid?: number | null;
  pane_process_start?: string | null;
  server_pid?: number | null;
  server_process_start?: string | null;
  runtime_state?: string | null;
  awaiting?: string | null;
}
