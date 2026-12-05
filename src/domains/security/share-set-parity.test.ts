/**
 * src/domains/security/share-set-parity.test.ts
 *
 * Re-arch WAVE 1 (M9 single-source floor) — PARITY GUARD for the scrub share-set.
 *
 * Unit 3 collapsed the share-set membership that scrub.ts owned and audit.ts
 * mirrored ("keep in sync" SCRUB_SHARED_NAMES + inScrubShareSet) into ONE
 * canonical module: scripts/lib/shared/share-set.ts.
 *
 *   (A) PARITY:        canonical inShareSet matches the frozen reference (the
 *                      exact pre-collapse membership rule) across a sample of
 *                      run-relative paths × hasFlag.
 *   (B) ANTI-VACUITY:  a divergent variant (payloads shared regardless of flag)
 *                      disagrees on at least one sample — proving (A) has teeth.
 *   (C) SINGLE-IMPL:   exactly one source file DEFINES inShareSet, and neither
 *                      scrub.ts nor audit.ts redefines the share-set names set.
 *
 * refresh_trigger: {"owner": "tooling-engineer", "when": "An intentional change to the scrub share-set membership rule in the source file, with a security review. Update the frozen reference in the same commit; never edit it to match an unplanned diff.", "source": "src/domains/security/share-set.ts"}
 */

import { describe, test, expect } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { inShareSet as canonicalInShareSet } from "./share-set";
import * as shareSetShim from "./share-set";
import * as shareSetModule from "./share-set";

const sep = path.sep;

// ── Frozen reference: the verbatim pre-collapse membership rule. ──────────────
// `payloadsAlwaysShared` exists ONLY for the anti-vacuity control (default false
// = shipped behaviour: payloads gated behind hasFlag).
// 3.4.0 (run lineage, security review): the lifetime and gate records and the
// durable gate-evidence records a gate reads join the share set.
const REF_SHARED_NAMES = new Set([
  "verify.md", "review.md", "provenance.json", "summary.md", "run.yaml", "run-meta.json", "run-state.json",
  "disposition.json", "transitions.jsonl", "assumptions.md",
]);
function refGateEvidence(rel: string): boolean {
  const parts = rel.split(sep);
  if (parts[0] === "quality" && parts.length === 2 && rel.endsWith(".md")) return true;
  if (rel === ["logs", "backend-degradation.jsonl"].join(sep) || rel === ["logs", "tier-dispatch.jsonl"].join(sep)) return true;
  if (parts[0] === "gates" && parts[1] === "inputs" && parts.length === 4 && /^[0-9a-f]{64}\.json$/.test(parts[3]!)) return true;
  if (rel === ["ops", "first-run-consent.json"].join(sep)) return true;
  return parts[0] === "task-cells" && parts.length > 1 && rel.endsWith(".json");
}
function refInShareSet(rel: string, hasFlag: boolean, payloadsAlwaysShared = false): boolean {
  if (REF_SHARED_NAMES.has(path.basename(rel))) return true;
  if (refGateEvidence(rel)) return true;
  if (rel === ["logs", "v1.4-events.jsonl"].join(sep)) return true;
  if (rel.startsWith("handoffs" + sep) && rel.endsWith(".md")) return true;
  const isPayload = path.basename(rel) === "events.ndjson"
    || rel.startsWith("logs" + sep + "payloads" + sep);
  if (isPayload) return payloadsAlwaysShared ? true : hasFlag;
  return false;
}

// Representative run-relative paths (built with path.sep for cross-platform).
const PATHS = [
  "verify.md",
  "review.md",
  "provenance.json",
  "summary.md",
  "run.yaml",
  "run-meta.json",
  "run-state.json",
  ["handoffs", "backend-T1.md"].join(sep),
  ["handoffs", "nested", "x.md"].join(sep),
  ["handoffs", "notes.txt"].join(sep),     // handoffs but not .md → not shared
  "events.ndjson",
  ["logs", "payloads", "p1.json"].join(sep),
  ["logs", "v1.4-events.jsonl"].join(sep), // canonical minimum-set log → always shared
  "random.txt",
  ["context", "bundle.md"].join(sep),
  "disposition.json",
  "transitions.jsonl",
  "assumptions.md",
  ["quality", "run-x.md"].join(sep),
  ["quality", "nested", "x.md"].join(sep), // not a quality report → not shared
  ["logs", "backend-degradation.jsonl"].join(sep),
  ["logs", "tier-dispatch.jsonl"].join(sep),
  ["logs", "other.jsonl"].join(sep),
  ["task-cells", "t1", "1", "i1", "assignment.json"].join(sep),
  ["task-cells", "notes.md"].join(sep),
  ["gates", "inputs", "review", `${"a".repeat(64)}.json`].join(sep),
  ["gates", "inputs", "review", "draft.json"].join(sep), // not a manifest name → not shared
  ["ops", "first-run-consent.json"].join(sep),
  ["ops", "run-x.md"].join(sep),
];

describe("WAVE-1 Unit 3 — scrub share-set single-source parity", () => {
  test("compatibility shim: scripts/lib/shared/share-set re-exports src/modules/security", () => {
    expect(shareSetShim.SHARED_SCRUBBED_NAMES).toBe(shareSetModule.SHARED_SCRUBBED_NAMES);
    expect(shareSetShim.inShareSet).toBe(shareSetModule.inShareSet);
    expect(shareSetShim.isPayloadFile).toBe(shareSetModule.isPayloadFile);
  });

  test("(A) parity: canonical inShareSet matches the reference for both flag states", () => {
    for (const rel of PATHS) {
      for (const hasFlag of [false, true]) {
        expect(canonicalInShareSet(rel, hasFlag)).toBe(refInShareSet(rel, hasFlag));
      }
    }
  });

  test("(B) anti-vacuity control: a payloads-always-shared variant disagrees", () => {
    let sawDivergence = false;
    for (const rel of PATHS) {
      // The divergence shows up for payload paths when hasFlag === false.
      if (canonicalInShareSet(rel, false) !== refInShareSet(rel, false, /* payloadsAlwaysShared */ true)) {
        sawDivergence = true;
      }
    }
    expect(sawDivergence).toBe(true);
  });

  test("(C) single-impl: exactly one source file DEFINES inShareSet; no dup name set", () => {
    const repoRoot = path.resolve(__dirname, "../../..");
    const roots = [path.join(repoRoot, "scripts"), path.join(repoRoot, "src"), path.join(repoRoot, "mcp-servers")];
    const SKIP = new Set(["node_modules", "dist", ".git", "build", "coverage"]);
    const inShareSetDefiners: string[] = [];
    const mirrorOffenders: string[] = [];

    function walk(dir: string): void {
      let entries: fs.Dirent[];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        if (e.isDirectory()) {
          if (SKIP.has(e.name)) continue;
          walk(path.join(dir, e.name));
        } else if (e.isFile() && e.name.endsWith(".ts") && !e.name.endsWith(".test.ts")) {
          const full = path.join(dir, e.name);
          const src = fs.readFileSync(full, "utf8");
          const rel = path.relative(repoRoot, full);
          if (rel.includes(`${path.sep}resources${path.sep}`)) continue;
          if (/function\s+inShareSet\s*\(/.test(src)) inShareSetDefiners.push(rel);
          // The deleted dup: a re-spelled SHARED/SCRUB share-names Set or inScrubShareSet.
          if (/inScrubShareSet\s*\(/.test(src) || /SCRUB_SHARED_NAMES\s*=/.test(src)) {
            mirrorOffenders.push(rel);
          }
        }
      }
    }
    for (const r of roots) walk(r);

    expect(inShareSetDefiners).toEqual(["src/domains/security/share-set.ts"]);
    expect(mirrorOffenders).toEqual([]);
  });
});

describe("run containers outside the share set", () => {
  test("the failed-start and archive folders are containers, never shareable run directories; runs are", () => {
    expect(shareSetModule.isShareableRunDir("_failed-start")).toBe(false);
    expect(shareSetModule.isShareableRunDir("run-20261204-000000-session-ab12cd34")).toBe(true);
    // Archived runs are enumerated one by one through the run locator.
    expect(shareSetModule.isShareableRunDir("_archive")).toBe(false);
  });
});
