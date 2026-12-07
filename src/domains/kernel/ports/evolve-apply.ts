/**
 * The evolve-apply port (KTD18/KTD33).
 *
 * The T0 queue (lifecycle) drains an enqueued `guild.evolve_delta.v1` through
 * evolve's one apply gate, and evolve sits above lifecycle. So the drain's call
 * lives here and evolve's apply module provides it when it loads.
 */

/** One queued evolve request as the drain hands it over. */
export interface EvolveApplyRequest {
  delta: unknown;
  cwd: string;
  /** The root's GuildStorage (typed by state; opaque to the kernel). */
  storage: unknown;
  auto: boolean;
  pluginRoot: string;
  runId?: string;
  runDir?: string;
}

/** Applied, or refused by the target gate with the operator as the next need. */
export type EvolveApplyOutcome = { applied: true; result: unknown } | { applied: false; refusal: string };

export type EvolveApplyPort = (req: EvolveApplyRequest) => EvolveApplyOutcome;

let provided: EvolveApplyPort | null = null;

/** Evolve provides the implementation when its apply module loads. */
export function provideEvolveApplyPort(port: EvolveApplyPort): void {
  provided = port;
}

/**
 * The provided apply gate. Throws when evolve is not loaded in this process:
 * a queued delta is never applied by anything but the one gate.
 */
export function evolveApplyPort(): EvolveApplyPort {
  if (provided === null) {
    throw new Error("guild: the evolve-apply port is not provided (evolve is not loaded) — refusing to drain the evolve request");
  }
  return provided;
}
