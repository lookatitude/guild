/**
 * src/adapters/amp/amp.ts
 *
 * The `amp` CLI adapter (bin `amp`), added in 3.4.0. A thin instance of the shared
 * wrapped-CLI base; every concern value is read from HOST_REGISTRY_ROWS["amp"].
 */
import { createWrappedCliAdapter } from "../core/wrapped-cli-base";
import type { HostAdapter, HostAdapterResult, PreflightRequest } from "../../domains/config/index";
import type { HostRegistryEntry } from "../../domains/config/index";

export function createAmpAdapter(entry?: HostRegistryEntry): HostAdapter {
  const base = createWrappedCliAdapter({ hostId: "amp", label: "Amp", entry });
  return {
    ...base,
    // Thin pass-through; see cursor.ts (the coverage gate scans the per-adapter file).
    preflight(request?: PreflightRequest): HostAdapterResult {
      return base.preflight(request);
    },
  };
}
