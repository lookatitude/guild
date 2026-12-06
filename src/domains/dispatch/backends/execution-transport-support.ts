/** Split from execution-transport-adapters.ts to keep each module under 2000 lines. */

import { deepFreeze } from "../../kernel";
import { EXECUTION_TRANSPORT_CONTRACT_VERSION, EXECUTION_TRANSPORT_SCHEMA_VERSION, executionOutcome, failedExecutionOutcome, isTeamLaunchRequestLike, resolveInjectionSupport, unsupportedExecutionOutcome, validateRemoteProbeFacts, type ExecutionClock, type ExecutionHandle, type ExecutionObservationSink, type ExecutionOperation, type ExecutionOutcome, type ExecutionRunFn, type ExecutionSpawnRequest, type ExecutionTransportId, type ExecutionTransportPort, type ExecutionWaitOptions, type PaneAdapterLike, type PaneSpecLike, type RemoteExecutionTargetLike, type RemoteProbeFacts, type RemoteTransportLike, type TeamBackendLike } from "./execution-transport-ports";
import { processEnv } from "../../state";

// ── Shared plumbing ──────────────────────────────────────────────────────────

export const NOOP_SINK: ExecutionObservationSink = { record: () => undefined };


/** A sink that keeps every outcome in memory — the default evidence collector. */
export function recordingObservationSink(): ExecutionObservationSink & {
  readonly records: Array<ExecutionOutcome<unknown>>;
} {
  const records: Array<ExecutionOutcome<unknown>> = [];
  return {
    records,
    record: (outcome) => void records.push(outcome),
  };
}


const SYSTEM_CLOCK: ExecutionClock = { now: () => Date.now() };


/** Per-seam re-entrancy state for observation delivery. */
export interface ObservationGate {
  delivering: boolean;
}


/**
 * Deliver a DECIDED outcome to the injected observation sink, totally.
 *
 * The sink is a collaborator, not a participant: by the time it is called the
 * outcome is already constructed, frozen, and about to be returned. A defect in
 * the observer is therefore the OBSERVER's failure, and it may not
 *
 *   - turn a decided transport fact into a thrown host error (BR-07: a
 *     transport operation always returns one member of the closed vocabulary), or
 *   - re-enter the seam it is observing without bound. A sink whose `record()`
 *     calls back into the transport or the runtime would otherwise recurse
 *     forever; the gate drops the NESTED observation instead.
 *
 * OBSERVABILITY LIMITATION, stated rather than papered over: when the sink
 * throws, or when an observation is dropped because the sink re-entered the
 * seam, that outcome is NOT durably observed. The failure is deliberately not
 * re-published through the same sink — doing so would recurse through the exact
 * defect that just failed — so this boundary cannot promise that every outcome
 * reached the observability spine. It promises only that the operation itself
 * stays total and that no successful durable-observation claim is manufactured.
 */
export function deliverObservation(
  sink: ExecutionObservationSink,
  outcome: ExecutionOutcome<unknown>,
  gate: ObservationGate
): void {
  if (gate.delivering) return;
  gate.delivering = true;
  try {
    sink.record(outcome);
  } catch {
    /* the observer failed; the observed fact is unchanged and still returned */
  } finally {
    gate.delivering = false;
  }
}


/**
 * Base class: publishes the contract identity, funnels every outcome through the
 * injected sink, and answers the whole operation set so no port can silently omit
 * one. Subclasses override only what their substrate can actually do.
 */
export abstract class BaseExecutionTransport implements ExecutionTransportPort {
  readonly schema_version = EXECUTION_TRANSPORT_SCHEMA_VERSION;
  readonly contract_version = EXECUTION_TRANSPORT_CONTRACT_VERSION;
  abstract readonly transport_id: ExecutionTransportId;
  /**
   * Definition-injection support (cap-loc-D11). Declared here and left UNSET, so
   * every shipped transport inherits "not declared" ⇒ refuses a bundle-carrying
   * spawn. A transport opts in only by overriding this to `true` AND actually
   * forwarding the bundle (see `portHonoredInjection`). Fail-closed by default is
   * the property that lets injection ship additively under contract major 1.
   */
  readonly supports_definition_injection?: boolean;
  protected readonly sink: ExecutionObservationSink;
  /** Per-instance, so one transport's re-entrant sink cannot gag another's. */
  private readonly observationGate: ObservationGate = { delivering: false };
  /** The operations this substrate genuinely performs. */
  protected abstract readonly supported: ReadonlySet<ExecutionOperation>;
  /** Why the unsupported operations are unsupported — stated, never implied. */
  protected abstract readonly unsupportedDetail: string;

  constructor(sink: ExecutionObservationSink = NOOP_SINK) {
    this.sink = sink;
  }

  supports(operation: ExecutionOperation): boolean {
    return this.supported.has(operation);
  }

  /**
   * Publish an outcome to the observation sink and return it UNCHANGED — the
   * same frozen record either way, whether the sink succeeded, threw, or was
   * skipped as re-entrant. See `deliverObservation` for the guarantee and its
   * one honest limitation.
   */
  protected observed<T>(outcome: ExecutionOutcome<T>): ExecutionOutcome<T> {
    deliverObservation(this.sink, outcome as ExecutionOutcome<unknown>, this.observationGate);
    return outcome;
  }

  /**
   * THE REAL-PATH INJECTION GUARD (cap-loc-D11).
   *
   * CODEX-REVIEW FIX (round 1, CRITICAL-1): `resolveInjectionSupport` was exported
   * but never wired in, so `port.spawn(request)` remained directly callable with a
   * bundle on an undeclaring port — and the conformance test built its OWN facade,
   * proving the helper rather than the wiring. A green isolation test over a
   * hand-built seam is the recurring way a guarantee ships unenforced here.
   *
   * Every concrete `spawn` calls this FIRST. `null` means "proceed"; a non-null
   * outcome is a refusal that must be returned unchanged — no stripping, no
   * best-effort spawn. Because it lives on the base class, a NEW transport
   * inherits the guard rather than having to remember it.
   */
  /**
   * TEMPLATE METHOD (codex round 2, CRITICAL-1). The base class OWNS `spawn`, so
   * the guard cannot be forgotten: a subclass implements `spawnGuarded` and never
   * sees an unnegotiated request. Previously each subclass had to remember to call
   * `guardInjection()` first — a new transport that omitted the call would silently
   * ship the hole, which is precisely the class of defect this contract exists to
   * make unfakeable.
   *
   * `guardInjection` is PRIVATE for the same reason: a `protected` hook is
   * dynamically dispatched, so a subclass could override it to return `null` and
   * disable its own guard.
   */
  spawn(request: ExecutionSpawnRequest): ExecutionOutcome<ExecutionHandle> {
    const refused = this.guardInjection(request);
    if (refused) return refused;
    return this.spawnGuarded(request);
  }

  /**
   * The substrate-specific spawn. Reached ONLY through `spawn` above, so the
   * request has already passed injection negotiation.
   *
   * Default: `unsupported` — a transport that cannot spawn says so through the
   * closed vocabulary rather than inheriting a silent no-op.
   */
  protected spawnGuarded(_request: ExecutionSpawnRequest): ExecutionOutcome<ExecutionHandle> {
    return this.unsupportedOp<ExecutionHandle>("spawn");
  }

  private guardInjection(
    request: ExecutionSpawnRequest
  ): ExecutionOutcome<ExecutionHandle> | null {
    const verdict = resolveInjectionSupport(request, this);
    if (verdict.kind !== "refuse") return null;
    return this.observed(
      executionOutcome<ExecutionHandle>({
        operation: "spawn",
        transport_id: this.transport_id,
        status: verdict.status,
        reason_code: verdict.reason_code,
        detail:
          verdict.reason_code === "invalid_request"
            ? "conflicting definition_ref on request and pane — refused, never resolved by precedence"
            : `transport ${this.transport_id} does not declare definition injection`,
        assertions: [
          "a pinned definition bundle is never silently omitted",
          "an undeclared port refuses rather than spawning a stripped lane",
        ],
      })
    );
  }

  protected unsupportedOp<T>(operation: ExecutionOperation): ExecutionOutcome<T> {
    return this.observed(
      unsupportedExecutionOutcome<T>(this.transport_id, operation, this.unsupportedDetail)
    );
  }

  send(_handle: ExecutionHandle, _payload: string): ExecutionOutcome<undefined> {
    return this.unsupportedOp<undefined>("send");
  }

  wait(_handle: ExecutionHandle, _options: ExecutionWaitOptions): ExecutionOutcome<undefined> {
    return this.unsupportedOp<undefined>("wait");
  }

  interrupt(_handle: ExecutionHandle, _reason: string): ExecutionOutcome<undefined> {
    return this.unsupportedOp<undefined>("interrupt");
  }

  close(_handle: ExecutionHandle): ExecutionOutcome<undefined> {
    return this.unsupportedOp<undefined>("close");
  }

  connect(_target: RemoteExecutionTargetLike): ExecutionOutcome<undefined> {
    return this.unsupportedOp<undefined>("connect");
  }

  probe(
    _target: RemoteExecutionTargetLike,
    _binaries: readonly string[]
  ): ExecutionOutcome<RemoteProbeFacts> {
    return this.unsupportedOp<RemoteProbeFacts>("probe");
  }
}


// ── PaneAdapter + wrapper seam ───────────────────────────────────────────────

export interface PaneExecutionTransportOpts {
  readonly adapter: PaneAdapterLike;
  readonly run: ExecutionRunFn;
  readonly sink?: ExecutionObservationSink;
  /** Shell used to execute the rendered pane command. */
  readonly shell?: string;
  /**
   * Environment the adapter's env map is layered ON TOP OF. Defaults to the
   * launcher's own environment: passing only the adapter map would hand the pane a
   * process with no PATH, so the host binary the command names could never resolve.
   */
  readonly baseEnv?: Readonly<Record<string, string | undefined>>;
}


/**
 * The PaneAdapter seam — and, through the SAME class, the wrapper seam: a
 * `WrappedCliPaneAdapter` is a `PaneAdapterLike` exactly as a `ClaudePaneAdapter`
 * is, so cursor / github-copilot / opencode / rovo-dev route through this one
 * transport with zero per-host code.
 *
 * A PaneAdapter is a preflight probe plus a command/env builder. It owns no live
 * process, so `send`/`wait`/`interrupt`/`close` are honestly UNSUPPORTED rather
 * than faked — which is precisely what the closed unsupported outcome is for.
 */
export class PaneExecutionTransport extends BaseExecutionTransport {
  readonly transport_id = "pane" as const;
  protected readonly supported: ReadonlySet<ExecutionOperation> = new Set<ExecutionOperation>([
    "spawn",
  ]);
  protected readonly unsupportedDetail =
    "a PaneAdapter renders a pane invocation and owns no live process handle";
  private readonly adapter: PaneAdapterLike;
  private readonly run: ExecutionRunFn;
  private readonly shell: string;
  private readonly baseEnv: Readonly<Record<string, string | undefined>>;

  constructor(opts: PaneExecutionTransportOpts) {
    super(opts.sink);
    this.adapter = opts.adapter;
    this.run = opts.run;
    this.shell = opts.shell ?? "sh";
    this.baseEnv = opts.baseEnv ?? processEnv();
  }

  protected override spawnGuarded(request: ExecutionSpawnRequest): ExecutionOutcome<ExecutionHandle> {
    const pane = request.pane;
    if (!pane) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: "pane spawn requires a pane spec",
        })
      );
    }

    // CH-6 fail-fast: probe the host BEFORE anything is launched. A failed
    // preflight is a typed transport failure, not a thrown host error.
    let preflight: { ok: boolean; message: string };
    try {
      preflight = this.adapter.preflight();
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<ExecutionHandle>(
          this.transport_id,
          "spawn",
          err,
          "transport_unavailable",
          { host_kind: this.adapter.hostKind }
        )
      );
    }
    if (!preflight.ok) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: preflight.message,
          facts: { host_kind: this.adapter.hostKind, preflight_ok: false },
          assertions: ["preflight failed", "no pane was launched"],
        })
      );
    }

    let command: string;
    let env: Record<string, string>;
    try {
      command = this.adapter.command(pane);
      env = this.adapter.env(pane);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<ExecutionHandle>(this.transport_id, "spawn", err, "spawn_failed", {
          host_kind: this.adapter.hostKind,
        })
      );
    }

    let result;
    try {
      result = this.run(this.shell, ["-c", command], { env: { ...this.baseEnv, ...env } });
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<ExecutionHandle>(this.transport_id, "spawn", err, "spawn_failed", {
          host_kind: this.adapter.hostKind,
        })
      );
    }
    if (result.status === null) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: `${this.shell} did not run`,
          facts: { host_kind: this.adapter.hostKind },
        })
      );
    }
    if (result.status !== 0) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "spawn_failed",
          detail: result.stderr,
          facts: { host_kind: this.adapter.hostKind, exit_status: result.status },
        })
      );
    }

    const handle: ExecutionHandle = {
      transport_id: this.transport_id,
      handle_id: request.handle_id,
      host_id: request.host_id ?? null,
      host_kind: this.adapter.hostKind,
      invocation: { command, env },
    };
    return this.observed(
      executionOutcome<ExecutionHandle>({
        operation: "spawn",
        transport_id: this.transport_id,
        status: "succeeded",
        value: handle,
        facts: {
          host_kind: this.adapter.hostKind,
          adapter_version: this.adapter.adapterVersion,
          preflight_ok: true,
        },
      })
    );
  }
}


// ── In-process + serial seam ─────────────────────────────────────────────────

export interface InProcessExecutionTransportOpts {
  readonly backend: TeamBackendLike;
  readonly sink?: ExecutionObservationSink;
  /** `in-process` (default) or `serial` — the same adapter, a different floor. */
  readonly transport_id?: Extract<ExecutionTransportId, "in-process" | "serial">;
}


/**
 * The in-process seam. `spawn` composes the Agent-tool dispatch plan through the
 * shipped backend; the host owns the resulting agents, so this transport has no
 * process handle of its own and reports the other operations UNSUPPORTED.
 *
 * `SerialBackend` (the Rung-4 parallelism=1 floor) is the same shape and rides the
 * same class — the serial floor is a different backend, not a different branch.
 */
export class InProcessExecutionTransport extends BaseExecutionTransport {
  readonly transport_id: ExecutionTransportId;
  protected readonly supported: ReadonlySet<ExecutionOperation> = new Set<ExecutionOperation>([
    "spawn",
  ]);
  protected readonly unsupportedDetail =
    "in-process dispatch hands lanes to the host's agent runtime; the transport holds no process handle";
  private readonly backend: TeamBackendLike;

  constructor(opts: InProcessExecutionTransportOpts) {
    super(opts.sink);
    this.backend = opts.backend;
    this.transport_id = opts.transport_id ?? "in-process";
  }

  protected override spawnGuarded(request: ExecutionSpawnRequest): ExecutionOutcome<ExecutionHandle> {
    if (!isTeamLaunchRequestLike(request.payload)) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: "in-process spawn requires a team launch request payload",
        })
      );
    }

    let available: boolean;
    try {
      available = this.backend.isAvailable();
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<ExecutionHandle>(
          this.transport_id,
          "spawn",
          err,
          "transport_unavailable"
        )
      );
    }
    if (!available) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: `backend ${this.backend.kind} reports itself unavailable`,
          facts: { backend_kind: this.backend.kind },
        })
      );
    }

    let result;
    try {
      result = this.backend.launch(request.payload);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<ExecutionHandle>(this.transport_id, "spawn", err, "spawn_failed", {
          backend_kind: this.backend.kind,
        })
      );
    }

    const planSize = Array.isArray(result.dispatchPlan) ? result.dispatchPlan.length : 0;
    const facts = {
      backend_kind: this.backend.kind,
      dispatch_plan_size: planSize,
      planned_command_count: result.plannedCommands.length,
      parallelism: result.parallelism ?? null,
    };
    if (!result.ok) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "spawn_failed",
          detail: result.notes.join(" | "),
          facts,
        })
      );
    }

    const handle: ExecutionHandle = {
      transport_id: this.transport_id,
      handle_id: request.handle_id,
      host_id: request.host_id ?? null,
      host_kind: request.host_kind ?? null,
      invocation: null,
    };
    return this.observed(
      executionOutcome<ExecutionHandle>({
        operation: "spawn",
        transport_id: this.transport_id,
        status: "succeeded",
        value: handle,
        facts,
      })
    );
  }
}


// ── tmux seam ────────────────────────────────────────────────────────────────

export interface TmuxExecutionTransportOpts {
  readonly run: ExecutionRunFn;
  readonly clock?: ExecutionClock;
  readonly sink?: ExecutionObservationSink;
  readonly pollLimit?: number;
  /** Pause between pane captures in `send` (default: a real blocking sleep). */
  readonly sleep?: (ms: number) => void;
  /** Interval between pane captures in `send`, in ms. */
  readonly settleMs?: number;
  /** Capture budget for each of the idle gate and the delivery check in `send`. */
  readonly sendPollLimit?: number;
}


const DEFAULT_TMUX_POLL_LIMIT = 8;

const DEFAULT_TMUX_SETTLE_MS = 500;

const DEFAULT_TMUX_SEND_POLL_LIMIT = 40;

/** Equal consecutive idle captures needed before keys are sent. */
const TMUX_IDLE_CAPTURES = 3;


/**
 * #179 — the agent CLIs whose panes `send` may type into, per host. A pane
 * is idle only when its foreground command is listed, an input-ready marker
 * is visible, and no busy marker is. Any other command is refused.
 */
export interface TmuxAgentPaneProfile {
  readonly host_kind: string;
  readonly commands: readonly string[];
  readonly ready: readonly RegExp[];
  readonly busy: readonly RegExp[];
}


export const TMUX_AGENT_PANE_PROFILES: readonly TmuxAgentPaneProfile[] = deepFreeze([
  {
    host_kind: "claude",
    commands: ["claude"],
    ready: [/\? for shortcuts/, /^[\s│]*[>❯](\s|$)/m],
    busy: [/esc to interrupt/i],
  },
  {
    host_kind: "codex",
    commands: ["codex"],
    ready: [/^[\s│▌]*[›❯>](\s|$)/m],
    busy: [/esc to interrupt/i],
  },
]);


const anyMatch = (patterns: readonly RegExp[], screen: string): boolean =>
  patterns.some((pattern) => pattern.test(screen));


function blockingSleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}


/**
 * The tmux seam — the only substrate here that owns a real, addressable session,
 * so it is the one that implements the full lifecycle: spawn a detached session,
 * send input, wait for it to end, interrupt it, and close it with CONFIRMATION.
 *
 * `wait` is where three of the five outcome classes become observable:
 *   the session ends normally                     → succeeded
 *   the session ends after the caller interrupted → cancelled
 *   the deadline or the poll budget runs out      → timed_out
 * tmux itself being absent is `transport_unavailable`, never a silent success.
 */
export class TmuxExecutionTransport extends BaseExecutionTransport {
  readonly transport_id = "tmux" as const;
  protected readonly supported: ReadonlySet<ExecutionOperation> = new Set<ExecutionOperation>([
    "spawn",
    "send",
    "wait",
    "interrupt",
    "close",
  ]);
  protected readonly unsupportedDetail =
    "tmux is a local multiplexer; remote connect/probe belong to the remote transport";
  private readonly run: ExecutionRunFn;
  private readonly clock: ExecutionClock;
  private readonly pollLimit: number;
  private readonly sleep: (ms: number) => void;
  private readonly settleMs: number;
  private readonly sendPollLimit: number;
  /** Sessions the caller has interrupted — a later `wait` reports `cancelled`. */
  private readonly interrupted = new Set<string>();

  constructor(opts: TmuxExecutionTransportOpts) {
    super(opts.sink);
    this.run = opts.run;
    this.clock = opts.clock ?? SYSTEM_CLOCK;
    this.pollLimit = opts.pollLimit ?? DEFAULT_TMUX_POLL_LIMIT;
    this.sleep = opts.sleep ?? blockingSleep;
    this.settleMs = opts.settleMs ?? DEFAULT_TMUX_SETTLE_MS;
    this.sendPollLimit = Math.max(2, opts.sendPollLimit ?? DEFAULT_TMUX_SEND_POLL_LIMIT);
  }

  /** One pane screen, or the typed `send` failure that stopped the read. */
  private capturePane(handle: ExecutionHandle): { screen: string } | { failure: ExecutionOutcome<undefined> } {
    let result;
    try {
      result = this.run("tmux", ["capture-pane", "-p", "-t", handle.handle_id]);
    } catch (err) {
      return { failure: failedExecutionOutcome<undefined>(this.transport_id, "send", err, "send_failed") };
    }
    if (result.status === null) {
      return {
        failure: executionOutcome<undefined>({
          operation: "send",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: "tmux is not installed or did not run",
          facts: { delivered: false },
        }),
      };
    }
    if (result.status !== 0) {
      return {
        failure: executionOutcome<undefined>({
          operation: "send",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "send_failed",
          detail: result.stderr,
          facts: { exit_status: result.status, delivered: false },
        }),
      };
    }
    return { screen: result.stdout };
  }

  /** null → tmux itself is unavailable; true/false → session alive / gone. */
  private sessionAlive(handleId: string): boolean | null {
    const result = this.run("tmux", ["has-session", "-t", handleId]);
    if (result.status === null) return null;
    return result.status === 0;
  }

  protected override spawnGuarded(request: ExecutionSpawnRequest): ExecutionOutcome<ExecutionHandle> {
    const command = request.command ?? "";
    if (command.length === 0) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: "tmux spawn requires a command",
        })
      );
    }
    const args = [
      "new-session",
      "-d",
      "-s",
      request.handle_id,
      ...(request.cwd ? ["-c", request.cwd] : []),
      command,
    ];
    let result;
    try {
      result = this.run("tmux", args);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<ExecutionHandle>(this.transport_id, "spawn", err, "spawn_failed")
      );
    }
    if (result.status === null) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: "tmux is not installed or did not run",
        })
      );
    }
    if (result.status !== 0) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "spawn_failed",
          detail: result.stderr,
          facts: { exit_status: result.status },
        })
      );
    }
    const handle: ExecutionHandle = {
      transport_id: this.transport_id,
      handle_id: request.handle_id,
      host_id: request.host_id ?? null,
      host_kind: request.host_kind ?? null,
      invocation: { command, env: {} },
    };
    return this.observed(
      executionOutcome<ExecutionHandle>({
        operation: "spawn",
        transport_id: this.transport_id,
        status: "succeeded",
        value: handle,
        facts: { session: request.handle_id },
      })
    );
  }

  /** The pane's foreground command, or the typed `send` failure that stopped the read. */
  private paneCommand(handle: ExecutionHandle): { command: string } | { failure: ExecutionOutcome<undefined> } {
    let result;
    try {
      result = this.run("tmux", ["display-message", "-p", "-t", handle.handle_id, "#{pane_current_command}"]);
    } catch (err) {
      return { failure: failedExecutionOutcome<undefined>(this.transport_id, "send", err, "send_failed") };
    }
    if (result.status === null) {
      return {
        failure: executionOutcome<undefined>({
          operation: "send",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: "tmux is not installed or did not run",
          facts: { delivered: false },
        }),
      };
    }
    if (result.status !== 0) {
      return {
        failure: executionOutcome<undefined>({
          operation: "send",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "send_failed",
          detail: result.stderr,
          facts: { exit_status: result.status, delivered: false },
        }),
      };
    }
    return { command: result.stdout.trim() };
  }

  /** The agent profile for this pane, or a `not_agent_pane` refusal. Never guesses. */
  private agentProfile(
    handle: ExecutionHandle
  ): { profile: TmuxAgentPaneProfile } | { failure: ExecutionOutcome<undefined> } {
    const read = this.paneCommand(handle);
    if ("failure" in read) return read;
    const profile = TMUX_AGENT_PANE_PROFILES.find(
      (p) => p.commands.includes(read.command) && (handle.host_kind === null || handle.host_kind === p.host_kind)
    );
    if (profile) return { profile };
    return {
      failure: executionOutcome<undefined>({
        operation: "send",
        transport_id: this.transport_id,
        status: "failed",
        reason_code: "invalid_request",
        detail: `pane runs ${JSON.stringify(read.command)}, not a known agent CLI${
          handle.host_kind ? ` for host ${handle.host_kind}` : ""
        }; no keys sent`,
        facts: { session: handle.handle_id, delivered: false, reason: "not_agent_pane", pane_command: read.command },
      }),
    };
  }

  /**
   * #179 — keys typed into a pane that is mid-turn are lost, so `send` is
   * gated and confirmed. The pane must run a known agent CLI
   * (`TMUX_AGENT_PANE_PROFILES`), else `not_agent_pane` and no keys. Idle
   * means the input-ready marker is visible, no busy marker is, and the
   * screen holds for three captures; a pane that never gets there is held
   * (`deadline_exceeded`). Delivered means the pane then leaves the
   * input-ready state (a busy marker appears or the ready marker clears);
   * a text echo alone is not delivery. Long briefs go in a file; send a nudge.
   */
  override send(handle: ExecutionHandle, payload: string): ExecutionOutcome<undefined> {
    const agent = this.agentProfile(handle);
    if ("failure" in agent) return this.observed(agent.failure);
    const { profile } = agent;
    const isIdle = (screen: string) => anyMatch(profile.ready, screen) && !anyMatch(profile.busy, screen);

    let idleScreen: string | null = null;
    let previous: string | null = null;
    let stable = 0;
    let polls = 0;
    while (polls < this.sendPollLimit) {
      if (polls > 0) this.sleep(this.settleMs);
      const read = this.capturePane(handle);
      polls += 1;
      if ("failure" in read) return this.observed(read.failure);
      stable = isIdle(read.screen) ? (read.screen === previous ? stable + 1 : 1) : 0;
      previous = read.screen;
      if (stable >= TMUX_IDLE_CAPTURES) {
        idleScreen = read.screen;
        break;
      }
    }
    if (idleScreen === null) {
      return this.observed(
        executionOutcome<undefined>({
          operation: "send",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "deadline_exceeded",
          detail: `pane never showed a stable input-ready state in ${polls} captures; message held, not sent`,
          facts: { session: handle.handle_id, delivered: false, idle: false, polls },
        })
      );
    }
    // The foreground command may have changed while the screen settled.
    const recheck = this.agentProfile(handle);
    if ("failure" in recheck) return this.observed(recheck.failure);

    let result;
    try {
      result = this.run("tmux", ["send-keys", "-t", handle.handle_id, payload, "Enter"]);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<undefined>(this.transport_id, "send", err, "send_failed")
      );
    }
    if (result.status === null) {
      return this.observed(
        executionOutcome<undefined>({
          operation: "send",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: "tmux is not installed or did not run",
          facts: { delivered: false },
        })
      );
    }
    if (result.status !== 0) {
      return this.observed(
        executionOutcome<undefined>({
          operation: "send",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "send_failed",
          detail: result.stderr,
          facts: { exit_status: result.status, delivered: false },
        })
      );
    }

    for (let checks = 1; checks <= this.sendPollLimit; checks += 1) {
      this.sleep(this.settleMs);
      const after = this.capturePane(handle);
      if ("failure" in after) return this.observed(after.failure);
      if (!isIdle(after.screen)) {
        return this.observed(
          executionOutcome<undefined>({
            operation: "send",
            transport_id: this.transport_id,
            status: "succeeded",
            facts: {
              session: handle.handle_id,
              host_kind: profile.host_kind,
              payload_bytes: payload.length,
              delivered: true,
              idle_polls: polls,
              confirm_polls: checks,
            },
          })
        );
      }
    }
    return this.observed(
      executionOutcome<undefined>({
        operation: "send",
        transport_id: this.transport_id,
        status: "failed",
        reason_code: "send_failed",
        detail: "keys sent but the pane stayed input-ready; the agent did not pick the message up",
        facts: { session: handle.handle_id, delivered: false },
      })
    );
  }

  override wait(
    handle: ExecutionHandle,
    options: ExecutionWaitOptions
  ): ExecutionOutcome<undefined> {
    const limit = Math.max(1, options.poll_limit ?? this.pollLimit);
    const wasInterrupted = this.interrupted.has(handle.handle_id);
    const start = this.clock.now();
    let polls = 0;

    while (polls < limit) {
      let alive: boolean | null;
      try {
        alive = this.sessionAlive(handle.handle_id);
      } catch (err) {
        return this.observed(
          failedExecutionOutcome<undefined>(this.transport_id, "wait", err, "wait_failed", {
            polls,
          })
        );
      }
      polls += 1;
      if (alive === null) {
        return this.observed(
          executionOutcome<undefined>({
            operation: "wait",
            transport_id: this.transport_id,
            status: "failed",
            reason_code: "transport_unavailable",
            detail: "tmux is not installed or did not run",
            facts: { polls },
          })
        );
      }
      if (!alive) {
        // The lane is gone. WHY it is gone is a transport fact, not a verdict:
        // an interrupted lane reports `cancelled`, an uninterrupted one `succeeded`.
        return this.observed(
          wasInterrupted
            ? executionOutcome<undefined>({
                operation: "wait",
                transport_id: this.transport_id,
                status: "cancelled",
                reason_code: "cancelled_by_caller",
                detail: "the session ended after an operator interrupt",
                facts: { polls, session: handle.handle_id },
              })
            : executionOutcome<undefined>({
                operation: "wait",
                transport_id: this.transport_id,
                status: "succeeded",
                facts: { polls, session: handle.handle_id },
              })
        );
      }
      if (this.clock.now() - start >= options.timeout_ms) break;
    }

    return this.observed(
      executionOutcome<undefined>({
        operation: "wait",
        transport_id: this.transport_id,
        status: "timed_out",
        reason_code: "deadline_exceeded",
        detail:
          polls >= limit
            ? `poll budget of ${limit} exhausted before the session ended`
            : `deadline of ${options.timeout_ms}ms passed with the session still live`,
        facts: { polls, timeout_ms: options.timeout_ms, session: handle.handle_id },
      })
    );
  }

  override interrupt(handle: ExecutionHandle, reason: string): ExecutionOutcome<undefined> {
    let result;
    try {
      result = this.run("tmux", ["send-keys", "-t", handle.handle_id, "C-c"]);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<undefined>(this.transport_id, "interrupt", err, "interrupt_failed")
      );
    }
    if (result.status === null) {
      return this.observed(
        executionOutcome<undefined>({
          operation: "interrupt",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: "tmux is not installed or did not run",
        })
      );
    }
    if (result.status !== 0) {
      // The interrupt did NOT land — do not record a cancellation the lane
      // never received, or a later `wait` would report a cancel that never was.
      return this.observed(
        executionOutcome<undefined>({
          operation: "interrupt",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "interrupt_failed",
          detail: result.stderr,
          facts: { exit_status: result.status, session: handle.handle_id },
        })
      );
    }
    this.interrupted.add(handle.handle_id);
    return this.observed(
      executionOutcome<undefined>({
        operation: "interrupt",
        transport_id: this.transport_id,
        status: "succeeded",
        facts: { session: handle.handle_id, interrupt_reason: reason },
      })
    );
  }

  override close(handle: ExecutionHandle): ExecutionOutcome<undefined> {
    let killed;
    try {
      killed = this.run("tmux", ["kill-session", "-t", handle.handle_id]);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<undefined>(this.transport_id, "close", err, "close_failed")
      );
    }
    if (killed.status === null) {
      return this.observed(
        executionOutcome<undefined>({
          operation: "close",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: "tmux is not installed or did not run",
        })
      );
    }

    // A kill is not a close until the session is CONFIRMED gone; an unconfirmed
    // teardown leaves an orphan and must never be reported as closed.
    let alive: boolean | null;
    try {
      alive = this.sessionAlive(handle.handle_id);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<undefined>(this.transport_id, "close", err, "close_failed")
      );
    }
    if (alive === null) {
      return this.observed(
        executionOutcome<undefined>({
          operation: "close",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: "tmux became unavailable during close confirmation",
          facts: { confirmed: false },
        })
      );
    }
    if (alive) {
      return this.observed(
        executionOutcome<undefined>({
          operation: "close",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "close_failed",
          detail: `session ${handle.handle_id} is still live after kill-session`,
          facts: { confirmed: false, session: handle.handle_id },
        })
      );
    }
    this.interrupted.delete(handle.handle_id);
    return this.observed(
      executionOutcome<undefined>({
        operation: "close",
        transport_id: this.transport_id,
        status: "succeeded",
        facts: { confirmed: true, session: handle.handle_id },
      })
    );
  }
}


// ── Remote seam ──────────────────────────────────────────────────────────────

export interface RemoteExecutionTransportOpts {
  readonly transport: RemoteTransportLike;
  readonly target: RemoteExecutionTargetLike;
  readonly sink?: ExecutionObservationSink;
}


/**
 * The remote seam. Wraps any `RemoteTransport` (the shipped `MockTransport` and
 * `SshRemoteTransport` both satisfy it structurally) and turns its three failure
 * modes into distinct closed outcomes:
 *
 *   endpoint unreachable        → failed / remote_unreachable
 *   required binary absent      → unsupported / capability_absent  (no fallback)
 *   spawn threw a host error    → failed / spawn_failed, normalized and redacted
 */
export class RemoteExecutionTransport extends BaseExecutionTransport {
  readonly transport_id = "remote" as const;
  protected readonly supported: ReadonlySet<ExecutionOperation> = new Set<ExecutionOperation>([
    "spawn",
    "close",
    "connect",
    "probe",
  ]);
  protected readonly unsupportedDetail =
    "the remote transport spawns detached lanes; it holds no interactive channel to them";
  private readonly transport: RemoteTransportLike;
  private readonly target: RemoteExecutionTargetLike;

  constructor(opts: RemoteExecutionTransportOpts) {
    super(opts.sink);
    this.transport = opts.transport;
    this.target = opts.target;
  }

  override connect(target: RemoteExecutionTargetLike): ExecutionOutcome<undefined> {
    let result;
    try {
      result = this.transport.connect(target);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<undefined>(this.transport_id, "connect", err, "remote_unreachable", {
          host_id: target.hostId,
        })
      );
    }
    if (!result.ok) {
      return this.observed(
        executionOutcome<undefined>({
          operation: "connect",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "remote_unreachable",
          detail: result.message,
          facts: { host_id: target.hostId, endpoint: target.endpoint },
        })
      );
    }
    return this.observed(
      executionOutcome<undefined>({
        operation: "connect",
        transport_id: this.transport_id,
        status: "succeeded",
        detail: result.message,
        facts: { host_id: target.hostId, endpoint: target.endpoint, kind: this.transport.kind },
      })
    );
  }

  override probe(
    target: RemoteExecutionTargetLike,
    binaries: readonly string[]
  ): ExecutionOutcome<RemoteProbeFacts> {
    let raw: unknown;
    try {
      raw = this.transport.probe(target, [...binaries]);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<RemoteProbeFacts>(
          this.transport_id,
          "probe",
          err,
          "remote_unreachable",
          { host_id: target.hostId }
        )
      );
    }

    // The probe RETURNED — but what it returned is untrusted host data. Validate
    // the COMPLETE record before anything reads or joins it, so a partial,
    // non-array, sparse, non-string, throwing-getter or Proxy response becomes a
    // typed failure instead of a property-access exception crossing the boundary.
    //
    // `invalid_request`, not `capability_absent`: a broken response contract is
    // not evidence that the remote host lacks a binary, and reporting it as an
    // absent capability would let a caller act on data that was never valid.
    const validated = validateRemoteProbeFacts(raw);
    const result = validated.value;
    // Both halves are checked: a validator that reported `ok` without producing
    // facts is itself a contract breach, and it must not fall through to a read.
    if (!validated.ok || result === null) {
      return this.observed(
        executionOutcome<RemoteProbeFacts>({
          operation: "probe",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: validated.detail ?? "the remote probe response was rejected",
          facts: {
            host_id: target.hostId,
            endpoint: target.endpoint,
            probe_response_valid: false,
          },
          assertions: [
            "the remote probe response did not satisfy the probe contract",
            "no capability claim was derived from it",
            "no fallback is implied",
          ],
        })
      );
    }

    const facts = {
      host_id: target.hostId,
      endpoint: target.endpoint,
      present: result.present.join(","),
      missing: result.missing.join(","),
    };
    if (result.missing.length > 0) {
      // An absent remote binary is an ABSENT CAPABILITY, not a broken transport —
      // and it licenses no fallback host.
      return this.observed(
        executionOutcome<RemoteProbeFacts>({
          operation: "probe",
          transport_id: this.transport_id,
          status: "unsupported",
          reason_code: "capability_absent",
          detail: `remote host ${target.hostId} is missing: ${result.missing.join(", ")}`,
          value: result,
          facts,
          assertions: [
            "the missing capability is named",
            "no fallback is implied",
            "no lane was spawned",
          ],
        })
      );
    }
    return this.observed(
      executionOutcome<RemoteProbeFacts>({
        operation: "probe",
        transport_id: this.transport_id,
        status: "succeeded",
        value: result,
        facts,
      })
    );
  }

  protected override spawnGuarded(request: ExecutionSpawnRequest): ExecutionOutcome<ExecutionHandle> {
    const command = request.command ?? "";
    if (command.length === 0) {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: "remote spawn requires a command",
        })
      );
    }
    const spec: PaneSpecLike = request.pane ?? {
      name: request.handle_id,
      scope: "",
      runId: "",
      slug: "",
      prompt: command,
      hostKind: request.host_kind ?? this.target.hostKind,
      specialist: request.handle_id,
    };
    let handleLike;
    try {
      handleLike = this.transport.spawn(this.target, spec, command);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<ExecutionHandle>(this.transport_id, "spawn", err, "spawn_failed", {
          host_id: this.target.hostId,
          endpoint: this.target.endpoint,
        })
      );
    }
    const handle: ExecutionHandle = {
      transport_id: this.transport_id,
      handle_id: handleLike.remoteId,
      host_id: this.target.hostId,
      host_kind: spec.hostKind,
      invocation: { command, env: {} },
    };
    return this.observed(
      executionOutcome<ExecutionHandle>({
        operation: "spawn",
        transport_id: this.transport_id,
        status: "succeeded",
        value: handle,
        facts: {
          host_id: this.target.hostId,
          endpoint: this.target.endpoint,
          remote_id: handleLike.remoteId,
        },
      })
    );
  }

  override close(handle: ExecutionHandle): ExecutionOutcome<undefined> {
    try {
      this.transport.teardown();
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<undefined>(this.transport_id, "close", err, "close_failed", {
          host_id: this.target.hostId,
        })
      );
    }
    return this.observed(
      executionOutcome<undefined>({
        operation: "close",
        transport_id: this.transport_id,
        status: "succeeded",
        facts: { host_id: this.target.hostId, remote_id: handle.handle_id },
      })
    );
  }
}


// ── Run-scoped team dispatch seam ────────────────────────────────────────────

/** One composed substrate command, as the caller would display it. */
export interface TeamSessionCommandLike {
  readonly display: string;
  /** Structured argv from the session planner; required for exact ref proof. */
  readonly argv?: readonly string[];
}


export function shellQuoteForDefinitionEvidence(value: string): string {
  if (value === "") return "''";
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, "'\\''")}'`;
}


export function carriesPreSpawnDefinitionProof(
  command: string,
  exported: string,
  consumed: string,
  prefixMatchesLane: (prefix: string) => boolean,
): boolean {
  const guard =
    `${exported} ${consumed} { ` +
    `echo '[GUILD_DEFINITION_REF] exact-carriage check failed' >&2; exit 66; }; `;
  const guardIndex = command.indexOf(guard);
  if (guardIndex < 0 || command.indexOf(guard, guardIndex + guard.length) >= 0) return false;
  const launchIndex = guardIndex + guard.length;
  if (!command.startsWith("command claude ", launchIndex)) return false;
  const prefix = command.slice(0, guardIndex);
  return isGeneratedPreGuardExportPrefix(prefix) && prefixMatchesLane(prefix);
}


const GENERATED_PRE_GUARD_EXPORTS = Object.freeze([
  "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS",
  "GUILD_DISPATCH_PRODUCER",
  "GUILD_RUN_ID",
  "GUILD_TASK_ID",
  "GUILD_SPECIALIST",
  "GUILD_TASK_ASSIGNMENT",
  "GUILD_TASK_CELL_INSTANCE_ID",
  "GUILD_STATUSLINE",
  "GUILD_CAPABILITY_SCOPE",
  "GUILD_MODEL",
  "GUILD_PLUGIN_ROOT",
] as const);


function consumeGeneratedShellWord(input: string, start: number): number {
  if (input[start] === "'") {
    let cursor = start + 1;
    while (cursor < input.length) {
      if (input[cursor] !== "'") {
        cursor++;
        continue;
      }
      if (input.slice(cursor, cursor + 4) === "'\\''") {
        cursor += 4;
        continue;
      }
      return cursor + 1;
    }
    return -1;
  }
  let cursor = start;
  while (cursor < input.length && /[A-Za-z0-9_@%+=:,./-]/.test(input[cursor])) cursor++;
  return cursor === start ? -1 : cursor;
}


function isGeneratedPreGuardExportPrefix(prefix: string): boolean {
  let cursor = 0;
  let previousRank = -1;
  const seen = new Set<string>();
  while (cursor < prefix.length) {
    if (!prefix.startsWith("export ", cursor)) return false;
    cursor += "export ".length;
    const equals = prefix.indexOf("=", cursor);
    if (equals < 0) return false;
    const key = prefix.slice(cursor, equals);
    if (!/^[A-Z][A-Z0-9_]*$/.test(key) || seen.has(key)) return false;
    const rank = GENERATED_PRE_GUARD_EXPORTS.indexOf(key as typeof GENERATED_PRE_GUARD_EXPORTS[number]);
    if (rank < 0 || rank <= previousRank) return false;
    const wordEnd = consumeGeneratedShellWord(prefix, equals + 1);
    if (wordEnd < 0 || !prefix.startsWith("; ", wordEnd)) return false;
    seen.add(key);
    previousRank = rank;
    cursor = wordEnd + 2;
  }
  return (
    seen.has("CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS") &&
    seen.has("GUILD_DISPATCH_PRODUCER") &&
    seen.has("GUILD_RUN_ID")
  );
}


/** The sole executable payload slot in the generated specialist split command. */
export function tmuxSpecialistPayload(argv: readonly string[]): string | null {
  return (
    argv.length === 7 &&
    argv[0] === "tmux" &&
    argv[1] === "split-window" &&
    argv[2] === "-t" &&
    argv[4] === "-c"
  )
    ? argv[6]
    : null;
}


export interface DefinitionLaneIdentityLike {
  readonly name: string;
  readonly taskId?: string;
  readonly task_cell_assignment_path?: string;
  readonly task_cell_instance_id?: string;
}
