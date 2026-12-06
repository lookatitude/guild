/**
 * src/domains/security/policy/share-set.ts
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
import { sealSet } from "../../kernel";
import { redactShareableFile } from "../scrub/scrub-redact";

/** Per-run summary artifacts that are always shared-scrubbed (matched by basename). */
export const SHARED_SCRUBBED_NAMES = sealSet([
  "verify.md",
  "review.md",
  "provenance.json",
  "summary.md",
  "run.yaml",
  "run-meta.json",
  "run-state.json",
  // 3.4.0 lifetime and gate records: what a shared run concluded, and from what.
  "disposition.json",
  "transitions.jsonl",
  "assumptions.md",
], "SHARED_SCRUBBED_NAMES");

/**
 * Durable scrubbed records a gate reads, shared with the run so each gate's
 * inputs can be checked for closure elsewhere: the quality reports, the two
 * dispatch audit sinks, the TaskCell join records, each gate's input manifest
 * (gates/inputs/<gate>/<digest>.json), the ops first-run consent, and each
 * phase's team proposals and decisions under team-plan/, which a team
 * approval's manifest names.
 */
function isGateEvidenceRecord(rel: string): boolean {
  const parts = rel.split(path.sep);
  if (parts[0] === "quality" && parts.length === 2 && rel.endsWith(".md")) return true;
  if (rel === path.join("logs", "backend-degradation.jsonl") || rel === path.join("logs", "tier-dispatch.jsonl")) return true;
  if (parts[0] === "gates" && parts[1] === "inputs" && parts.length === 4 && /^[0-9a-f]{64}\.json$/.test(parts[3]!)) return true;
  if (rel === path.join("ops", "first-run-consent.json")) return true;
  if (parts[0] === "team-plan" && parts.length === 2 && /^[a-z0-9][a-z0-9_-]*\.(?:proposal|decision)\.[^/]+\.ya?ml$/i.test(parts[1]!)) return true;
  return parts[0] === "task-cells" && parts.length > 1 && rel.endsWith(".json");
}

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
  if (SHARED_SCRUBBED_NAMES.has(path.basename(rel)) || isHandoffFile(rel) || isCanonicalRunLog(rel) || isGateEvidenceRecord(rel)) return true;
  if (isPayloadFile(rel)) return hasFlag;
  return false;
}

/**
 * Folders under `.guild/runs/` that are not runs: `_failed-start/` keeps the
 * partial directory of a session start that never finished (never shared or
 * scrubbed), and `_archive/` holds archived runs, each enumerated as a run of
 * its own through the run locator, with its own consent flag.
 */
const UNSHARED_RUN_CONTAINERS = sealSet(["_failed-start", "_archive"], "UNSHARED_RUN_CONTAINERS");

/** Is this entry of `.guild/runs/` a run directory the share set may cover? */
export function isShareableRunDir(name: string): boolean {
  return !UNSHARED_RUN_CONTAINERS.has(name);
}

/**
 * The scrubber in check mode: would the current patterns (the built-in ones and
 * the project's `secrets_policy.redaction_patterns`) change this file? Nothing
 * is rewritten; a file that would change is withheld from sharing. An invalid
 * custom pattern fails closed (the file is withheld).
 */
export function wouldScrubChange(content: string, rel: string, redactionPatterns: readonly string[] = []): boolean {
  if (redactShareableFile(content, rel).out !== content) return true;
  for (const pat of redactionPatterns) {
    try {
      if (new RegExp(pat).test(content)) return true;
    } catch {
      return true;
    }
  }
  return false;
}
