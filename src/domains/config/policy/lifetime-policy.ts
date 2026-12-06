/**
 * The `lifetime.*` policy keys: how long a run stays active, parked and on disk,
 * and how long memory files stay live. Read from `.guild/settings.json`; a
 * missing block, a missing key or a value of the wrong type reads the default.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir } from "../../state";
import { DEFAULTS } from "../settings/config-defaults";

export interface LifetimePolicy {
  /** An open run with no activity for this long is idle, and the sweep parks it. */
  readonly idle_minutes: number;
  /** A parked run with no continuation and no disposition is abandoned after this. */
  readonly abandon_days: number;
  /** A finished run moves to runs/_archive/ this long after it finished. */
  readonly archive_days: number;
  /** Run summaries and lessons move to memory/_archive/ at this age. */
  readonly memory_archive_days: number;
  /** Archived memory files are deleted at this age; null never deletes. */
  readonly memory_delete_days: number | null;
}

/** The shipped defaults, from the one settings defaults tree. */
export const DEFAULT_LIFETIME_POLICY: LifetimePolicy = Object.freeze({ ...DEFAULTS.lifetime });

const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** The policy as given, with defaults for anything absent or invalid. */
export function lifetimePolicyFrom(block: unknown): LifetimePolicy {
  const b = block !== null && typeof block === "object" && !Array.isArray(block) ? (block as Record<string, unknown>) : {};
  const d = DEFAULT_LIFETIME_POLICY;
  return Object.freeze({
    idle_minutes: positive(b["idle_minutes"]) ? b["idle_minutes"] : d.idle_minutes,
    abandon_days: positive(b["abandon_days"]) ? b["abandon_days"] : d.abandon_days,
    archive_days: positive(b["archive_days"]) ? b["archive_days"] : d.archive_days,
    memory_archive_days: positive(b["memory_archive_days"]) ? b["memory_archive_days"] : d.memory_archive_days,
    memory_delete_days: positive(b["memory_delete_days"]) ? b["memory_delete_days"] : d.memory_delete_days,
  });
}

/** The root's lifetime policy. */
export function readLifetimePolicy(root: string): LifetimePolicy {
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(durableGuildDir(root), "settings.json"), "utf8")) as Record<string, unknown>;
    return lifetimePolicyFrom(settings["lifetime"]);
  } catch {
    return DEFAULT_LIFETIME_POLICY;
  }
}
