/**
 * Evidence per event-and-decision pair (3.4.0 Hosts), and observe mode.
 *
 * A pair is enforced only when it is verified, and a verified proof is bound to
 * the host version range, platform and adapter digest it was observed on. A
 * mismatch on any of those drops the pair to documented. A pair that is not
 * verified runs in observe mode: the hook still runs and records what it would
 * have decided, and delivers nothing. Observe mode never touches the rung matrix,
 * its fallbacks or its degradation records: it only withholds a delivery.
 *
 * No domain imports: the hook bundle reads this.
 */

import { createHash } from "node:crypto";

import {
  ADAPTER_LOCK,
  ADAPTER_LOCK_SCHEMA,
  ADAPTER_MAPS,
  ADAPTER_MAP_SCHEMA,
  DECODE_FIELDS,
  PAIR_LEVELS,
  REGISTER_KINDS,
  type AdapterMap,
  type PairEvidence,
  type PairLevel,
} from "./maps";

export const PAIR_DECISIONS = Object.freeze(["observe", "deny", "ask", "input_patch", "context", "banner", "block", "exit_code"] as const);
export type PairDecision = (typeof PAIR_DECISIONS)[number];

/** JSON with sorted keys and no whitespace: the bytes an adapter digest is taken over. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const o = value as Record<string, unknown>;
  return `{${Object.keys(o)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
    .join(",")}}`;
}

/** The digest a proof binds to: the family's whole adapter map, codec revision included. */
export function adapterDigest(map: AdapterMap): string {
  return `sha256:${createHash("sha256").update(canonicalJson(map), "utf8").digest("hex")}`;
}

function parseVersion(v: string): number[] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return (a[i] ?? 0) - (b[i] ?? 0);
  return 0;
}

/**
 * True when `version` satisfies `range`: an exact `x.y.z`, or space-separated
 * comparators (`>=x.y.z <a.b.c`). Anything unparseable is false.
 */
export function versionInRange(version: string, range: string): boolean {
  const v = parseVersion(version);
  if (v === null) return false;
  const parts = range.trim().split(/\s+/).filter((p) => p.length > 0);
  if (parts.length === 0) return false;
  for (const part of parts) {
    const m = /^(>=|<=|>|<|=)?(\d+\.\d+\.\d+)$/.exec(part);
    if (!m) return false;
    const bound = parseVersion(m[2]!)!;
    const c = compare(v, bound);
    const op = m[1] ?? "=";
    const ok = op === ">=" ? c >= 0 : op === "<=" ? c <= 0 : op === ">" ? c > 0 : op === "<" ? c < 0 : c === 0;
    if (!ok) return false;
  }
  return true;
}

/** What is known about the running host. Each field is checked only when known. */
export interface ObservedHost {
  host_version?: string | undefined;
  platform?: string | undefined;
  adapter_digest?: string | undefined;
}

/** A pair's level after its proof bindings are checked against the running host. */
export function effectiveLevel(e: PairEvidence | undefined, observed: ObservedHost = {}): PairLevel {
  if (e === undefined) return "declared";
  if (e.level !== "verified") return e.level;
  if (observed.host_version !== undefined && (e.host_version_range === null || !versionInRange(observed.host_version, e.host_version_range))) return "documented";
  if (observed.platform !== undefined && e.platform !== observed.platform) return "documented";
  if (observed.adapter_digest !== undefined && e.adapter_digest !== observed.adapter_digest) return "documented";
  return "verified";
}

/** The family that owns a host id in the lock, or null. */
export function lockFamilyOf(hostId: string): string | null {
  for (const [family, entry] of Object.entries(ADAPTER_LOCK.families)) if (entry.host_ids.includes(hostId)) return family;
  return null;
}

export function pairEvidence(hostId: string, pair: string): PairEvidence | undefined {
  const family = lockFamilyOf(hostId);
  if (family === null) return undefined;
  return ADAPTER_LOCK.families[family]!.evidence.find((e) => e.host_id === hostId && e.pair === pair);
}

/** The pair's level on this host; the adapter digest is always taken from the map in this build. */
export function pairLevel(hostId: string, pair: string, observed: Omit<ObservedHost, "adapter_digest"> = {}): PairLevel {
  const family = lockFamilyOf(hostId);
  const map = family === null ? undefined : ADAPTER_MAPS[family];
  return effectiveLevel(pairEvidence(hostId, pair), { ...observed, adapter_digest: map ? adapterDigest(map) : "none" });
}

export interface DeliveryVerdict {
  /** True only when every pair the answer would use is verified. */
  deliver: boolean;
  levels: Record<string, PairLevel>;
}

/** Whether an answer that uses `pairs` may be delivered to this host, or must be observed. */
export function deliveryVerdict(hostId: string, pairs: readonly string[], observed: Omit<ObservedHost, "adapter_digest"> = {}): DeliveryVerdict {
  const levels: Record<string, PairLevel> = {};
  for (const p of pairs) levels[p] = pairLevel(hostId, p, observed);
  return { deliver: Object.values(levels).every((l) => l === "verified"), levels };
}

const PAIR_RE = /^([A-Za-z]+):([a-z_]+)$/;

/**
 * Self-check of maps v2 and lock v2. Rule for the derived hooks rung: a family's
 * `hooks` rung may be verified only when one of its hosts has a verified
 * `PreToolUse:deny` pair. Empty means consistent.
 */
export function adapterEvidenceProblems(): string[] {
  const problems: string[] = [];
  if (ADAPTER_LOCK.schema_version !== ADAPTER_LOCK_SCHEMA) problems.push("adapter.lock.json schema_version");
  if (JSON.stringify(ADAPTER_LOCK.pair_levels) !== JSON.stringify([...PAIR_LEVELS])) problems.push("pair_levels drift");
  for (const [family, entry] of Object.entries(ADAPTER_LOCK.families)) {
    const map = ADAPTER_MAPS[family];
    if (!map) {
      problems.push(`${family}: no map`);
      continue;
    }
    if (map.schema_version !== ADAPTER_MAP_SCHEMA) problems.push(`${family}: map schema_version`);
    if (!(REGISTER_KINDS as readonly string[]).includes(map.register)) problems.push(`${family}: register ${String(map.register)}`);
    for (const f of DECODE_FIELDS) if (!(f in map.decode)) problems.push(`${family}: decode lacks ${f}`);
    if (map.register !== "none" && map.codec === null) problems.push(`${family}: registers hooks with no codec`);
    for (const ev of Object.keys(map.encode)) if (map.events[ev] == null) problems.push(`${family}: encodes ${ev}, which it does not map`);
    const digest = adapterDigest(map);
    for (const e of entry.evidence) {
      const where = `${family}/${e.host_id}/${e.pair}`;
      const m = PAIR_RE.exec(e.pair);
      if (!entry.host_ids.includes(e.host_id)) problems.push(`${where}: host not in family`);
      if (!m || !(PAIR_DECISIONS as readonly string[]).includes(m[2]!)) problems.push(`${where}: malformed pair`);
      else if (!(m[1]! in map.events)) problems.push(`${where}: unknown Guild event`);
      else if (map.events[m[1]!] == null) problems.push(`${where}: event not mapped for this host`);
      if (!(PAIR_LEVELS as readonly string[]).includes(e.level)) problems.push(`${where}: level ${String(e.level)}`);
      if (typeof e.proof !== "string" || e.proof.length === 0) problems.push(`${where}: no proof`);
      if (e.level === "verified") {
        if (e.host_version_range === null || e.platform === null) problems.push(`${where}: verified proof not bound to a host version and platform`);
        if (e.adapter_digest !== digest) problems.push(`${where}: proof bound to adapter digest ${String(e.adapter_digest)}, map is ${digest}`);
      }
    }
    const seen = new Set<string>();
    for (const e of entry.evidence) {
      const key = `${e.host_id} ${e.pair}`;
      if (seen.has(key)) problems.push(`${family}/${e.host_id}/${e.pair}: duplicate`);
      seen.add(key);
    }
    const hooks = (entry.rungs as Record<string, { evidence?: string }> | null)?.["hooks"];
    if (hooks?.evidence === "verified" && !entry.evidence.some((e) => e.pair === "PreToolUse:deny" && e.level === "verified")) {
      problems.push(`${family}: hooks rung verified without a verified PreToolUse:deny pair`);
    }
  }
  return problems;
}
