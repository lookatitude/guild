/**
 * scripts/lib/host-adapters/opencode.ts
 *
 * verified-multi-host-support L2 — the `opencode` new-CLI adapter (bin `opencode`).
 * A THIN instance of the shared wrapped-CLI base (ADR §4.2); every concern value is read
 * from HOST_REGISTRY_ROWS["opencode"]. No host facts are re-declared here.
 */
import { createWrappedCliAdapter } from "./wrapped-cli-base";
import type { HostAdapter, HostAdapterResult, PreflightRequest } from "../../../src/domains/config/index";
import type { HostRegistryEntry } from "../../../src/domains/config/index";

export function createOpencodeAdapter(entry?: HostRegistryEntry): HostAdapter {
  const base = createWrappedCliAdapter({ hostId: "opencode", label: "opencode", entry });
  return {
    ...base,
    // Thin pass-through — NOT a re-implementation. See cursor.ts for why this
    // exists: the coverage gate scans the per-adapter FILE, but the logic
    // still lives in ONE place (wrapped-cli-base.ts, ADR §4.2).
    preflight(request?: PreflightRequest): HostAdapterResult {
      return base.preflight(request);
    },
  };
}
