/**
 * src/domains/security/share-set.ts
 *
 * CANONICAL, single-source share-set membership for share-dot-guild (re-arch
 * WAVE 1, M9 single-source floor). Defines which per-run files are in scope for
 * sharing / redaction. The ONE place this set lives — the former "keep in sync"
 * duplicate in scripts/dot-guild/audit.ts (SCRUB_SHARED_NAMES + inScrubShareSet)
 * is deleted; both scrub.ts and audit.ts now import from here.
 *
 * Decision E / H: handoffs/*.md + a fixed set of summary artifacts are always
 * shared-scrubbed; payload files (events.ndjson, logs/payloads/**) are shared
 * ONLY when the per-run share-payloads.flag is present (the `hasFlag` arg).
 *
 * Path matching uses path.sep so behaviour is identical to the prior inline
 * copies on every platform.
 */

import * as path from "path";
import { sealSet } from "../kernel";

/** Per-run summary artifacts that are always shared-scrubbed (matched by basename). */
export const SHARED_SCRUBBED_NAMES = sealSet([
  "verify.md",
  "review.md",
  "provenance.json",
  "summary.md",
  "run.yaml",
  "run-meta.json",
  "run-state.json",
], "SHARED_SCRUBBED_NAMES");

/** The canonical mixed lifecycle/telemetry log required by the run-record contract. */
export const CANONICAL_RUN_LOG = path.join("logs", "v1.4-events.jsonl");

export function isCanonicalRunLog(rel: string): boolean {
  return rel === CANONICAL_RUN_LOG;
}

/** A handoff receipt: handoffs/<...>.md (run-relative path). */
export function isHandoffFile(rel: string): boolean {
  return rel.startsWith("handoffs" + path.sep) && rel.endsWith(".md");
}

/** A payload file: events.ndjson (any dir) or logs/payloads/** (run-relative path). */
export function isPayloadFile(rel: string): boolean {
  return path.basename(rel) === "events.ndjson"
    || rel.startsWith("logs" + path.sep + "payloads" + path.sep);
}

/**
 * Is this run-relative file in the share-set?
 *   - summary artifacts (SHARED_SCRUBBED_NAMES) and handoffs/*.md → always true
 *   - payload files → true ONLY when hasFlag (share-payloads.flag present)
 *   - everything else → false
 */
export function inShareSet(rel: string, hasFlag: boolean): boolean {
  if (SHARED_SCRUBBED_NAMES.has(path.basename(rel)) || isHandoffFile(rel) || isCanonicalRunLog(rel)) return true;
  if (isPayloadFile(rel)) return hasFlag;
  return false;
}

/**
 * Folders under `.guild/runs/` that hold no shareable run: `_failed-start/`
 * keeps the partial directory of a session start that never finished, which
 * the lifecycle domain moved aside. Nothing in it is shared or scrubbed.
 */
const UNSHARED_RUN_CONTAINERS = sealSet(["_failed-start"], "UNSHARED_RUN_CONTAINERS");

/** Is this entry of `.guild/runs/` a run directory the share set may cover? */
export function isShareableRunDir(name: string): boolean {
  return !UNSHARED_RUN_CONTAINERS.has(name);
}
