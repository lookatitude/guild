/**
 * Station team_plan / team_result I/O on the artifact bus.
 *
 * Teams owns the team_plan and team_result contracts and their run-tree paths
 * (`teams/compose/station-signals`). Writing one also publishes it on the
 * artifact bus, and reading one checks it against the bus log and CAS, so these
 * four functions live here, beside the bus, and teams stays below dispatch.
 */

import * as fs from "fs";
import * as path from "path";

import { envVar, GUILD_DIR_NAME } from "../../state";
import {
  readContainedTeamArtifact,
  teamArtifactPath,
  TEAM_PLAN_DIR,
  TEAM_RESULT_DIR,
  validateTeamPlanV1,
  validateTeamResultV1,
  writeTeamArtifactBytes,
  type EmitOptions,
  type StationId,
  type TeamArtifactKind,
  type TeamPlanV1,
  type TeamResultV1,
} from "../../teams";
import { casVerify, publish, readBusLog, type BusPublisher } from "./artifact-bus";

/** Team-artifact emit options plus the bus publisher override. */
export interface StationEmitOptions extends EmitOptions {
  publisher?: BusPublisher;
}

function stationTopic(kind: TeamArtifactKind, station: StationId): string {
  return kind === TEAM_PLAN_DIR
    ? `context/station/${station}/team-plan`
    : `handoff/station/${station}/team-result`;
}

/**
 * The run's minted `binding_ref`, proving this write is machinery (KTD19).
 *
 * The team-result topic is `handoff/…`, which the bus gates, and the tier is now
 * authenticated rather than declared. Empty string authenticates as nothing, so
 * an unreadable binding fails the publish closed instead of passing as a lead.
 */
function runBindingRef(runDir: string): string {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(runDir, "binding.json"), "utf8")) as {
      binding_ref?: unknown;
    };
    return typeof parsed.binding_ref === "string" ? parsed.binding_ref : "";
  } catch {
    return "";
  }
}

function publishTeamArtifact(
  cwd: string,
  runId: string,
  kind: TeamArtifactKind,
  station: StationId,
  filePath: string,
  bytes: Buffer,
  opts: StationEmitOptions,
): void {
  const runDir = path.join(cwd, opts.guildDir ?? GUILD_DIR_NAME, "runs", runId);
  const relativePath = path.relative(cwd, filePath);
  const event = publish(runDir, {
    runId,
    topic: stationTopic(kind, station),
    content: bytes,
    artifactPath: relativePath,
    publisher: opts.publisher ?? { host_id: envVar("GUILD_HOST_ID") ?? "guild-runtime", role: "station-composer" },
    identity: { kind: "runtime", binding_ref: runBindingRef(runDir) },
    now: opts.now ?? (() => new Date().toISOString()),
  });
  if (!event?.sha256) {
    throw new Error(`writeTeamArtifact: canonical bus publish failed for ${kind}/${station}`);
  }
}

function teamArtifactMatchesBus(
  cwd: string,
  runId: string,
  kind: TeamArtifactKind,
  station: StationId,
  filePath: string,
  bytes: Buffer,
  opts: StationEmitOptions,
): boolean {
  const runDir = path.join(cwd, opts.guildDir ?? GUILD_DIR_NAME, "runs", runId);
  const relativePath = path.relative(cwd, filePath);
  const event = readBusLog(runDir)
    .filter((item) => item.topic === stationTopic(kind, station) && item.path === relativePath)
    .at(-1);
  return Boolean(
    event &&
    event.event !== "artifact.retracted" &&
    event.sha256 &&
    casVerify(runDir, event.sha256, bytes),
  );
}

/**
 * Persist a composed `guild.team_plan.v1` to
 * `.guild/runs/<run-id>/team-plan/<station>.json`. FAIL-CLOSED: the plan is
 * re-validated with the G6a `validateTeamPlanV1` before ANY write — an invalid
 * plan throws and nothing is written. Returns the absolute-ish path written.
 */
export function writeTeamPlan(
  cwd: string,
  runId: string,
  plan: unknown,
  opts: StationEmitOptions = {}
): string {
  const valid = validateTeamPlanV1(plan);
  if (!valid) {
    throw new Error("writeTeamPlan: refusing to write an invalid guild.team_plan.v1");
  }
  const bytes = Buffer.from(JSON.stringify(valid, null, 2) + "\n", "utf8");
  const p = writeTeamArtifactBytes(cwd, runId, TEAM_PLAN_DIR, valid.station, bytes, opts, "writeTeamPlan");
  publishTeamArtifact(cwd, runId, TEAM_PLAN_DIR, valid.station, p, bytes, opts);
  return p;
}

/**
 * Persist a `guild.team_result.v1` to
 * `.guild/runs/<run-id>/team-result/<station>.json`. FAIL-CLOSED via
 * `validateTeamResultV1` (which also enforces the G2 D3 distinct-`instance_id`
 * freshness invariant). Returns the path written.
 */
export function writeTeamResult(
  cwd: string,
  runId: string,
  result: unknown,
  opts: StationEmitOptions = {}
): string {
  const valid = validateTeamResultV1(result);
  if (!valid) {
    throw new Error("writeTeamResult: refusing to write an invalid guild.team_result.v1");
  }
  const bytes = Buffer.from(JSON.stringify(valid, null, 2) + "\n", "utf8");
  const p = writeTeamArtifactBytes(cwd, runId, TEAM_RESULT_DIR, valid.station, bytes, opts, "writeTeamResult");
  publishTeamArtifact(cwd, runId, TEAM_RESULT_DIR, valid.station, p, bytes, opts);
  return p;
}

/**
 * Read + fail-closed validate a persisted `guild.team_plan.v1`. Returns the
 * typed plan or NULL — a missing file, unreadable file, unparseable JSON, or an
 * invalid plan all return NULL (never throw for the not-found/invalid case; only
 * an unsafe `run_id`/`station` path is a hard throw).
 */
export function readTeamPlan(
  cwd: string,
  runId: string,
  station: StationId,
  opts: StationEmitOptions = {}
): TeamPlanV1 | null {
  const p = teamArtifactPath(cwd, runId, TEAM_PLAN_DIR, station, opts.guildDir);
  const bytes = readContainedTeamArtifact(cwd, p);
  if (!bytes) return null;
  const raw = bytes.toString("utf8");
  if (!teamArtifactMatchesBus(cwd, runId, TEAM_PLAN_DIR, station, p, bytes, opts)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  return validateTeamPlanV1(parsed);
}

/**
 * Read + fail-closed validate a persisted `guild.team_result.v1`. Same NULL-on-
 * missing/invalid contract as `readTeamPlan`.
 */
export function readTeamResult(
  cwd: string,
  runId: string,
  station: StationId,
  opts: StationEmitOptions = {}
): TeamResultV1 | null {
  const p = teamArtifactPath(cwd, runId, TEAM_RESULT_DIR, station, opts.guildDir);
  const bytes = readContainedTeamArtifact(cwd, p);
  if (!bytes) return null;
  const raw = bytes.toString("utf8");
  if (!teamArtifactMatchesBus(cwd, runId, TEAM_RESULT_DIR, station, p, bytes, opts)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  return validateTeamResultV1(parsed);
}
