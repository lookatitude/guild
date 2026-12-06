/** Split from agent-team-launcher.ts to keep each module under 2000 lines. */

import * as fs from "fs";
import * as path from "path";
import { presentOnDisk, RESOLVED_SETTINGS_DIGEST_FILE, verifyResolvedSettingsDigest } from "../../domains/state";
import { TmuxTeamBackend, RemoteTeamBackend, SshRemoteTransport, CmuxTeamBackend, type Specialist, type RemoteHostTarget } from "../../domains/dispatch/index";
import { resolveAdapter } from "../../domains/dispatch/index";
import { isTeamDispatchPort, selectExecutionSubstrate, type ExecutionCapabilityProbe, type ExecutionTransportPort, type HostExecutionRuntime, type TeamDispatchPort } from "../../domains/dispatch/index";
import { TeamDispatchExecutionTransport } from "../../domains/dispatch/index";
import { durableGuildDir } from "../../domains/state";
import { type TeamYaml, type AgentModeExplicit, type ResolvedMode, executionCapabilityProbe } from "./agent-team-launcher-support";

/** The remote (ssh) substrate, behind the versioned dispatch port. */
export function remoteTransportPort(opts: {
  resolveHostTarget: (spec: Specialist) => RemoteHostTarget;
  warn?: (message: string) => void;
}): ExecutionTransportPort {
  return new TeamDispatchExecutionTransport({
    transport_id: "remote",
    backend: new RemoteTeamBackend({
      transport: new SshRemoteTransport(),
      resolveHostTarget: opts.resolveHostTarget,
      resolveAdapter: resolveAdapter(),
      warn: opts.warn,
    }),
  });
}


/**
 * The tmux substrate, behind the versioned dispatch port. tmux is the one
 * substrate that owns an addressable session namespace, so the SAME backend is
 * injected twice: once as the launch backend, once as the session seam that
 * carries availability, collision, preflight and session identity.
 */
export function tmuxTransportPort(adapterBacked: boolean): { port: ExecutionTransportPort; backend: TmuxTeamBackend } {
  const backend = new TmuxTeamBackend(
    adapterBacked ? { resolveAdapter: resolveAdapter() } : {}
  );
  // The launcher keeps the backend only to READ what its spawn observed
  // (takeSpawnCapture); every dispatch still goes through the resolved port.
  const port = new TeamDispatchExecutionTransport({
    transport_id: "tmux",
    backend,
    session: backend,
    // Fix A (run-identity-and-dispatch): the tmux substrate now demonstrably
    // carries the exact ref — paneCommand exports GUILD_DEFINITION_REF on the
    // claude branch, and both the backend launch and the session path expose
    // the per-specialist forwarding proof on dispatch_plan, which reportLaunch
    // verifies via portHonoredInjection before claiming success. Declaring
    // without that proof was refused by contract ("opt-in only after this
    // substrate demonstrably carries the exact ref").
    supports_definition_injection: true,
  });
  return { port, backend };
}


/** First-class cmux surface substrate behind the same run-scoped port. */
export function cmuxTransportPort(workspaceId: string, adapterBacked: boolean): ExecutionTransportPort {
  return new TeamDispatchExecutionTransport({
    transport_id: "cmux",
    backend: new CmuxTeamBackend({
      workspaceId,
      ...(adapterBacked ? { resolveAdapter: resolveAdapter() } : {}),
    }),
    supports_definition_injection: true,
  });
}


interface ResolvedDispatchPort {
  port: TeamDispatchPort | null;
  detail: string;
}


/**
 * Resolve a transport through the versioned runtime.
 *
 * EVERY failure is a closed typed outcome the launcher translates into its own
 * UX: an unregistered transport, a port pinned to a foreign contract major, and
 * a port that cannot perform run-scoped dispatch all come back refused. There is
 * no fallback to direct construction — a launcher that could fall back would not
 * actually depend on the runtime.
 */
export function resolveDispatchPort(
  runtime: HostExecutionRuntime,
  transportId: string
): ResolvedDispatchPort {
  const bound = runtime.transportFor(transportId);
  if (bound.status !== "succeeded" || !bound.value) {
    return {
      port: null,
      detail:
        bound.detail ??
        `the runtime refused transport "${transportId}" (${bound.status}/${bound.reason_code ?? "no reason"})`,
    };
  }
  if (!isTeamDispatchPort(bound.value)) {
    return {
      port: null,
      detail: `transport "${transportId}" resolved but does not implement run-scoped dispatch`,
    };
  }
  return { port: bound.value, detail: "" };
}


// ── W4: the frozen run-start backend decision (independent-review blocker 1) ─

interface FrozenDispatchResolution {
  backend: "cmux" | "tmux" | "agent" | "subagent";
  reason: string;
}


/**
 * Read the run's frozen `snapshot.dispatch` block from
 * `.guild/runs/<run-id>/resolved-settings.json` (written once by
 * runStartPreflight/U6 at intake). A genuinely absent file is a legacy run and
 * keeps the ambient ladder. A present malformed file is a broken authority
 * record and fails closed; it must never authorize an ambient backend switch.
 */
export function readFrozenDispatchResolution(
  cwd: string,
  runId: string | null
): FrozenDispatchResolution | null {
  if (runId === null || runId.length === 0) return null;
  const snapshotPath = path.join(durableGuildDir(cwd), "runs", runId, "resolved-settings.json");
  // #146: a run with no sidecar predates #146. A sidecar with no snapshot is a
  // deleted authority record, not a legacy run.
  const sidecarPath = path.join(path.dirname(snapshotPath), RESOLVED_SETTINGS_DIGEST_FILE);
  const bound = presentOnDisk(sidecarPath);
  if (!presentOnDisk(snapshotPath)) {
    if (bound) {
      throw new Error(`frozen dispatch authority does not match its run-start digest: ${snapshotPath}`);
    }
    return null;
  }
  let parsed: unknown;
  try {
    const raw = fs.readFileSync(snapshotPath, "utf8");
    // Hash the same bytes we parse; an unreadable sidecar throws (fail closed).
    const sidecar = bound ? fs.readFileSync(sidecarPath, "utf8") : null;
    if (verifyResolvedSettingsDigest(raw, sidecar) === "mismatch") {
      throw new Error(`frozen dispatch authority does not match its run-start digest: ${snapshotPath}`);
    }
    parsed = JSON.parse(raw);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("frozen dispatch authority")) throw err;
    throw new Error(`frozen dispatch authority is unreadable: ${snapshotPath}`);
  }
  if (parsed === null || typeof parsed !== "object") {
    throw new Error(`frozen dispatch authority is not an object: ${snapshotPath}`);
  }
  const snapshot = parsed as Record<string, unknown>;
  if (snapshot["schema_version"] !== "guild.resolved_settings.v1") {
    throw new Error(`frozen dispatch authority has the wrong schema: ${snapshotPath}`);
  }
  const dispatch = snapshot["dispatch"];
  if (dispatch === null || typeof dispatch !== "object") {
    throw new Error(`frozen dispatch authority has no valid dispatch block: ${snapshotPath}`);
  }
  const d = dispatch as Record<string, unknown>;
  const backend = d["backend"];
  if (backend !== "cmux" && backend !== "tmux" && backend !== "agent" && backend !== "subagent") {
    throw new Error(`frozen dispatch authority has an invalid backend: ${snapshotPath}`);
  }
  return {
    backend,
    reason:
      typeof d["reason"] === "string" && d["reason"].length > 0
        ? d["reason"]
        : "run-start snapshot.dispatch",
  };
}


/** Map a frozen backend value onto the launcher's resolved-mode vocabulary. */
export function resolvedModeFromFrozen(frozen: FrozenDispatchResolution): ResolvedMode {
  const reason = `frozen at run start (snapshot.dispatch): ${frozen.reason}`;
  switch (frozen.backend) {
    case "cmux":
      return { mode: "team", transport: "cmux", reason };
    case "tmux":
      return { mode: "team", transport: "tmux", reason };
    case "agent":
      return { mode: "agent", transport: "in-process", reason };
    case "subagent":
      return { mode: "subagent", transport: null, reason };
  }
}


/** Resolved scopes that cannot safely cross the current direct-Agent boundary. */
export function scopedDirectRoles(team: TeamYaml): string[] {
  return team.specialists
    .filter((specialist) => specialist.capability_scope !== undefined)
    .map((specialist) => specialist.name)
    .sort();
}


/** Emit the shared fail-closed diagnostic for every direct-Agent selection path. */
export function writeScopedDirectRefusal(backend: "agent" | "subagent", roles: string[]): void {
  process.stderr.write(
    `[agent-team-launcher] REFUSED (capability-scope carriage): backend "${backend}" ` +
      `dispatches through Agent(), but the host capability contract cannot prove that ` +
      `GUILD_CAPABILITY_SCOPE reaches the child hook. Scoped role(s): ` +
      `[${roles.join(", ")}]. Use a code-backed cmux/tmux/remote backend, or ` +
      `ship and verify an explicit child-env-carriage capability before enabling this rung.\n`,
  );
}


/**
 * Ask the execution port which substrate this dispatch gets, then report it.
 *
 * W4 AUTHORITY ORDER (blocker 1): when the run carries a frozen
 * `snapshot.dispatch` decision, that decision IS the answer — no ambient
 * CMUX/tmux re-probe happens and a mid-run environment change cannot select a
 * different backend than the run-start freeze (RID-D-CONSTRAINT). Only a run
 * with no frozen block (legacy snapshot predating W4) falls through to the
 * ambient ladder, byte-identical to the shipped behavior.
 *
 * `dryRun=true` reports intent: the port leaves a pinned `team` alone rather than
 * degrading it, exactly as the shipped ladder did. The degradation WARNING is
 * authored by the port (it is part of the decision); the launcher only writes it
 * to stderr, which is the launcher's own job.
 */
export function resolveAgentMode(
  explicit: AgentModeExplicit | null,
  dryRun: boolean,
  frozen: FrozenDispatchResolution | null,
  probe: ExecutionCapabilityProbe = executionCapabilityProbe
): ResolvedMode {
  if (frozen !== null) {
    const resolved = resolvedModeFromFrozen(frozen);
    process.stderr.write(
      `[agent-team-launcher] dispatch backend ${resolved.transport ?? resolved.mode} — ${resolved.reason}\n`,
    );
    return resolved;
  }
  const selection = selectExecutionSubstrate(
    { requested_mode: explicit, dry_run: dryRun },
    probe
  );
  if (selection.warning) process.stderr.write(selection.warning);
  return {
    mode: selection.dispatch_mode,
    reason: selection.reason,
    transport: selection.transport_id,
  };
}
