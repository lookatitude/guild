/**
 * Launch-mode resolution (degrade-and-record; never escalate). Shared by the
 * permission policy, which config owns, and dispatch's wrapper launch planner.
 */

import type { GuildHostCapabilitiesV1, PermissionMode } from "../host-capabilities-schema";

export interface LaunchModeResolution {
  requested: PermissionMode;
  /**
   * The mode whose flags were applied. AUTHORITATIVE ONLY WHEN `host_default` is
   * falsy: the `PermissionMode` union has no "host-default" member, so when
   * `host_default === true` NO mode was applied and this field is NOT meaningful
   * (it echoes `requested` purely as a placeholder) — consumers MUST branch on
   * `host_default` first and treat the host's intrinsic default as authoritative.
   * `args.length === 0 && host_default` is the unambiguous machine signal.
   */
  effective: PermissionMode;
  /** The argv flags appended for the effective mode ([] when host_default). */
  args: string[];
  /** True when the host could not express the requested mode. */
  degraded: boolean;
  /**
   * True when NO recipe at-or-below the requested mode existed and the wrapper
   * fell back to the host's OWN default (no autonomy flags). When set, `effective`
   * is a non-authoritative placeholder — read THIS flag, not `effective`.
   */
  host_default?: boolean;
  /** AC20 record of the loss (present iff degraded). */
  reason?: string;
}

/** Permission modes in ascending autonomy. Index ordering drives degradation. */
export const AUTONOMY_ORDER: readonly PermissionMode[] = Object.freeze([
  "read_only",
  "ask",
  "accept_edits",
  "auto",
  "bypass_all",
]);

/**
 * Resolve launch flags for `requested` from caps.permissions.launch_modes.
 *   - present → use it (no degradation).
 *   - absent  → degrade to the HIGHEST-autonomy mode that is ≤ requested (closest
 *               safe fallback). If none exists, run with NO autonomy flags (host
 *               default) — NEVER pick a higher-autonomy mode the host happens to
 *               advertise. Always records the loss (AC20).
 */
export function resolveLaunchMode(
  caps: GuildHostCapabilitiesV1,
  requested: PermissionMode
): LaunchModeResolution {
  const lm = caps.permissions.launch_modes ?? {};
  const direct = lm[requested];
  if (direct) {
    return { requested, effective: requested, args: [...direct], degraded: false };
  }

  const reqIdx = AUTONOMY_ORDER.indexOf(requested);
  let best: PermissionMode | null = null;
  for (const mode of Object.keys(lm) as PermissionMode[]) {
    const idx = AUTONOMY_ORDER.indexOf(mode);
    if (idx >= 0 && idx <= reqIdx) {
      if (best === null || idx > AUTONOMY_ORDER.indexOf(best)) best = mode;
    }
  }

  if (best) {
    return {
      requested,
      effective: best,
      args: [...(lm[best] as string[])],
      degraded: true,
      reason:
        `host "${caps.host_kind}" has no launch recipe for "${requested}"; ` +
        `degraded to the closest lower-autonomy mode "${best}" (minimum-loss).`,
    };
  }

  return {
    requested,
    effective: requested,
    args: [],
    degraded: true,
    host_default: true,
    reason:
      `host "${caps.host_kind}" advertises no launch recipe at or below "${requested}"; ` +
      `running with the host's OWN default (no autonomy flags, effective mode is nominal) — ` +
      `will NOT escalate to a higher mode.`,
  };
}
