/**
 * The surface of the layout-upgrade chain, as state sees it.
 *
 * The chain itself is a runtime entry (src/runtime/cli/upgrade-chain.ts): it
 * composes config and lifecycle, which sit above state. ensure-storage-layout
 * loads it lazily from the compiled sibling or the source tree and casts the
 * result to this port, so the import edge stays inside state.
 */
import type { LayoutStatus } from "./ensure-storage-layout";

export declare function runLayoutUpgrade(opts: {
  root: string;
  fromVersion: number | null;
  toVersion: number;
  dryRun: boolean;
  fresh: boolean;
  confirmed: readonly string[];
}): NonNullable<LayoutStatus["upgrade"]>;
