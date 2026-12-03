/**
 * The runtime floor: Guild runs under Bun, or under Node 22.13 or later.
 * 22.13 is the first Node line where the built-in SQLite (`node:sqlite`) loads
 * without a flag; every older Node line is past end of life.
 */

export const NODE_FLOOR = Object.freeze({ major: 22, minor: 13 } as const);

export const RUNTIME_FLOOR_REQUIREMENT = `Node ${NODE_FLOOR.major}.${NODE_FLOOR.minor} or later, or Bun`;

/** The subset of `process.versions` the floor reads. */
export interface RuntimeVersions {
  node?: string | undefined;
  bun?: string | undefined;
}

/**
 * Returns null when the runtime meets the floor, otherwise a message naming the
 * requirement. An unreadable Node version is a violation, never a pass.
 */
export function runtimeFloorViolation(versions: RuntimeVersions = process.versions): string | null {
  if (typeof versions.bun === "string" && versions.bun.length > 0) return null;
  const found = typeof versions.node === "string" ? versions.node : "";
  const match = /^v?(\d+)\.(\d+)\./.exec(found);
  const refusal = `Guild requires ${RUNTIME_FLOOR_REQUIREMENT}; this session is running Node ${found || "(unknown version)"}. Upgrade Node or install Bun, then start a new session.`;
  if (match === null) return refusal;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (major > NODE_FLOOR.major) return null;
  if (major === NODE_FLOOR.major && minor >= NODE_FLOOR.minor) return null;
  return refusal;
}
