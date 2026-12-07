/**
 * The rung-env port (KTD28, T10).
 *
 * A wrapped host launch states its verify and compaction rungs in the env the
 * hooks read. The values come from the per-family rung matrix in src/adapters,
 * which sits above dispatch, so dispatch's launch planner reads them through
 * this port and the adapters' session-start module provides it when it loads.
 */

export interface RungEnv {
  GUILD_VERIFY_RUNG: string;
  GUILD_COMPACTION_RUNG: string;
}

export type RungEnvPort = (host: string) => RungEnv;

let provided: RungEnvPort | null = null;

/** src/adapters provides the implementation when its session-start module loads. */
export function provideRungEnvPort(port: RungEnvPort): void {
  provided = port;
}

/**
 * The rung env for one host. Throws when src/adapters is not loaded in this
 * process: a launch that cannot state its rungs must not claim them native.
 */
export function rungEnvFor(host: string): RungEnv {
  if (provided === null) {
    throw new Error("guild: the rung-env port is not provided (src/adapters is not loaded) — refusing to plan a wrapped launch");
  }
  return provided(host);
}
