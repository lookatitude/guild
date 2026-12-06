/**
 * The process environment, read at call time. State storage reads its root
 * overrides through here so `process.env` stays in src/runtime and state/io (R4).
 */

/** The live environment object (not a copy). */
export function processEnv(): NodeJS.ProcessEnv {
  return process.env;
}

/** One variable from the live environment. */
export function envVar(name: string): string | undefined {
  return process.env[name];
}
