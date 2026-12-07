/**
 * src/adapters/qwen/qwen-code.ts
 *
 * The `qwen-code` CLI adapter (bin `qwen`), added in 3.4.0. A thin instance of the shared
 * wrapped-CLI base; every concern value is read from HOST_REGISTRY_ROWS["qwen-code"].
 */
import { createWrappedCliAdapter } from "../core/wrapped-cli-base";
import type { HostAdapter, HostAdapterResult, PreflightRequest } from "../../domains/config/index";
import type { HostRegistryEntry } from "../../domains/config/index";

export function createQwenCodeAdapter(entry?: HostRegistryEntry): HostAdapter {
  const base = createWrappedCliAdapter({ hostId: "qwen-code", label: "Qwen Code", entry });
  return {
    ...base,
    // Thin pass-through; see cursor.ts (the coverage gate scans the per-adapter file).
    preflight(request?: PreflightRequest): HostAdapterResult {
      return base.preflight(request);
    },
  };
}
