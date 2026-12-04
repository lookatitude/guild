/**
 * Layout 3 feature activation.
 *
 * Project capabilities (tools, workspace inheritance, capability reads, host
 * projection) are built and tested against layout 3 fixtures and switched on in
 * the Layout 3 release. That release flips `released` here, in the same change
 * that bumps the layout marker; nothing else changes.
 *
 * A root is active only when the build has released layout 3 AND the root's own
 * marker says 3 or later. A layout 2 root never sees the features, so an older
 * root behaves exactly as before.
 */

import { readStorageLayoutVersion } from "./storage-indexes";

export interface LayoutActivation {
  /** The layout the features need. */
  readonly layout: number;
  /** True once the Layout 3 release ships. */
  readonly released: boolean;
}

export const LAYOUT_3_ACTIVATION: LayoutActivation = Object.freeze({ layout: 3, released: false });

/**
 * Are the layout 3 capabilities on for this root? `activation` lets a test
 * exercise the released build against a fixture without editing the constant.
 */
export function layout3Active(root: string, activation: LayoutActivation = LAYOUT_3_ACTIVATION): boolean {
  if (!activation.released) return false;
  const version = readStorageLayoutVersion(root);
  return version !== null && version >= activation.layout;
}

/** The refusal text every capability surface prints when the root is not active. */
export function layout3InactiveReason(root: string, activation: LayoutActivation = LAYOUT_3_ACTIVATION): string {
  if (!activation.released) return "project capabilities ship with the Layout 3 release; this build has not activated them";
  const version = readStorageLayoutVersion(root);
  return `project capabilities need a layout ${activation.layout} root; ${root} is at layout ${version ?? "unmarked"}`;
}
