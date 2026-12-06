/**
 * The `runtime.bun` key: whether the hook launcher (hooks/guild-hook.sh) runs
 * the compiled hooks under Bun. `auto` uses Bun when it is on PATH and Node
 * otherwise, `always` needs Bun, `never` always runs Node. The launcher reads
 * the key itself; GUILD_HOOK_RUNTIME=node|bun overrides it.
 */
import { DEFAULTS } from "../settings/config-defaults";

type RuntimeBunMode = "auto" | "always" | "never";

export interface RuntimePolicy {
  readonly bun: RuntimeBunMode;
}

export const DEFAULT_RUNTIME_POLICY: RuntimePolicy = Object.freeze({ ...DEFAULTS.runtime }) as RuntimePolicy;
