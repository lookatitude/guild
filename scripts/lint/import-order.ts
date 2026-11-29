/**
 * The one import direction (KTD27, 3.4.0 clarification): a file may import its own
 * area and any area EARLIER in this list. Adapters and runtime sit above every domain.
 * Shared by the layout lint and the restructure tool so the order is written once.
 */
export const IMPORT_ORDER = Object.freeze([
  "kernel", "state", "security", "telemetry", "config", "knowledge",
  "lifecycle", "teams", "dispatch", "review", "evolve", "distribution",
  "adapters", "runtime",
] as const);

export type ImportArea = { name: string; rank: number };

/** The area a repo-relative POSIX path belongs to, or null outside src/. */
export function importArea(f: string): ImportArea | null {
  const m = /^src\/(?:domains\/([^/]+)|(adapters|runtime))\//.exec(f);
  if (!m) return null;
  const name = (m[1] ?? m[2]) as string;
  const rank = (IMPORT_ORDER as readonly string[]).indexOf(name);
  return rank < 0 ? null : { name, rank };
}

export function isTestSource(f: string): boolean {
  return /\.test\.tsx?$/.test(f) || /(^|\/)(__tests__|test-support)\//.test(f);
}
