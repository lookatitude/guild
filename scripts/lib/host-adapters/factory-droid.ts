/**
 * scripts/lib/host-adapters/factory-droid.ts
 *
 * The `factory-droid` CLI adapter (bin `droid`), added in 3.4.0. A thin instance of the shared
 * wrapped-CLI base; every concern value is read from HOST_REGISTRY_ROWS["factory-droid"].
 */
import { createWrappedCliAdapter } from "./wrapped-cli-base";
import type { HostAdapter, HostAdapterResult, PreflightRequest } from "../../../src/domains/config/index";
import type { HostRegistryEntry } from "../../../src/domains/config/index";

export function createFactoryDroidAdapter(entry?: HostRegistryEntry): HostAdapter {
  const base = createWrappedCliAdapter({ hostId: "factory-droid", label: "Factory Droid", entry });
  return {
    ...base,
    // Thin pass-through; see cursor.ts (the coverage gate scans the per-adapter file).
    preflight(request?: PreflightRequest): HostAdapterResult {
      return base.preflight(request);
    },
  };
}
