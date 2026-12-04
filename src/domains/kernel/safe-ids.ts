/**
 * Run and lane id predicates. Here, in the base layer, so a hook can validate an
 * id before it loads the lifecycle domain (the after-edit path starts its check
 * child first and loads the rest while the child runs).
 */

export const RUN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
export const LANE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function isSafeRunId(id: string): boolean {
  return RUN_ID_RE.test(id) && id !== "." && id !== "..";
}

export function isSafeLaneId(id: string): boolean {
  return LANE_ID_RE.test(id) && id !== "." && id !== "..";
}
