#!/usr/bin/env -S npx tsx
/**
 * hooks/emit-learning-checkpoint.ts
 *
 * The command-line entry for the per-phase `guild.learning_checkpoint.v1`
 * emitter. The record envelope and write live in
 * src/domains/evolve/reflect/learning-checkpoint.ts.
 *
 * Usage (phase hook):
 *   GUILD_RUN_ID=<id> GUILD_PHASE=development GUILD_EVIDENCE_REF=<path> \
 *     npx tsx hooks/emit-learning-checkpoint.ts
 * Optional: GUILD_CHECKPOINT_VERDICT=<json-path>           (pre-written verdict; SK-13 integration)
 * Optional: GUILD_CHECKPOINT_ARTIFACTS_JSON=<json-path>    (ArtifactSet for in-process classify)
 * Optional: GUILD_CHECKPOINT_LINKS=<json-path>             (KnowledgeLink[] batch)
 * Output: path of written checkpoint
 */

import * as fs from "fs";
import { defineHook } from "../src/runtime/hooks/hook-io.js";
// T10 (KTD23/R45): the layout bootstrap, fail-open wrapper for hook entries.
import { ensureStorageLayout } from "../src/runtime/hooks/ensure-layout.js";
import {
  classifyPhase,
  writeCheckpoint,
  type ArtifactSet,
  type CheckpointDecisions,
  type CheckpointPhase,
  type KnowledgeLink,
} from "../src/domains/evolve";

// ── CLI ────────────────────────────────────────────────────────────────────

function main(): void {
  const runId = process.env["GUILD_RUN_ID"];
  const phase = process.env["GUILD_PHASE"];
  const evidenceRef = process.env["GUILD_EVIDENCE_REF"] ?? "none";
  const guildRoot = process.env["GUILD_CWD"] ?? process.cwd();

  // T10 (KTD23): layout bootstrap on a write-capable entry. A hook can be the
  // first thing to touch a root after an upgrade landed, so it runs the
  // bootstrap itself; on a current root this is a stat plus one marker read.
  // Fail-open by contract — a refused root still exits 0.
  const layout = ensureStorageLayout(guildRoot, "emit-learning-checkpoint");
  // KTD23 fails CLOSED on a layout this build does not understand: a future
  // marker means every write below would land in a root that is not ours.
  if (!layout.ok) {
    process.stderr.write(`warn: [emit-learning-checkpoint] .guild layout refused (${layout.refused}) — no writes\n`);
    return;
  }

  const verdictPath = process.env["GUILD_CHECKPOINT_VERDICT"];
  // D-edge-batch: path to the JSON file written by the SK-13 skill classifier
  // containing the `KnowledgeLink[]` for this phase.
  // Absent → empty batch (safe no-op, back-compat with Wave-1 callers).
  const linksPath = process.env["GUILD_CHECKPOINT_LINKS"];

  if (!runId) {
    process.stderr.write("[emit-learning-checkpoint] ERROR: GUILD_RUN_ID not set\n");
    process.exit(1);
  }
  if (!phase) {
    process.stderr.write("[emit-learning-checkpoint] ERROR: GUILD_PHASE not set\n");
    process.exit(1);
  }

  // GUILD_CHECKPOINT_ARTIFACTS_JSON: optional path to a JSON file containing
  // a serialized ArtifactSet produced by the phase skill (step 7.5).
  // When verdictPath is absent but this env var is present, the hook
  // classifies the artifacts in-process to produce a real verdict map.
  // This is the GUILD_CHECKPOINT_VERDICT producer path (learning-signatures.ts).
  const artifactsJsonPath = process.env["GUILD_CHECKPOINT_ARTIFACTS_JSON"];

  let decisions: CheckpointDecisions | undefined;
  if (verdictPath) {
    try {
      const raw = fs.readFileSync(verdictPath, "utf8");
      decisions = JSON.parse(raw) as CheckpointDecisions;
    } catch (e) {
      process.stderr.write(
        `[emit-learning-checkpoint] WARN: could not read GUILD_CHECKPOINT_VERDICT (${verdictPath}): ${String(e)}\n`,
      );
    }
  }

  // Fallback: classify from ArtifactSet when no pre-written verdict file exists.
  // Behavior-neutral when GUILD_CHECKPOINT_ARTIFACTS_JSON is absent (decisions
  // stays undefined → writeCheckpoint defaults to ALL_NONE_DECISIONS, unchanged).
  if (decisions === undefined && artifactsJsonPath) {
    try {
      const rawArtifacts = fs.readFileSync(artifactsJsonPath, "utf8");
      const artifacts = JSON.parse(rawArtifacts) as ArtifactSet;
      // Inject runId and phase from the env if not already in the artifact set
      if (!artifacts.runId) artifacts.runId = runId;
      if (!artifacts.phase) artifacts.phase = phase ?? undefined;
      if (!artifacts.evidenceRef) artifacts.evidenceRef = evidenceRef !== "none" ? evidenceRef : undefined;
      const verdict = classifyPhase(artifacts);
      // Cast to CheckpointDecisions (the 12-key map is structurally identical)
      decisions = verdict as unknown as CheckpointDecisions;
      process.stderr.write(
        `[emit-learning-checkpoint] INFO: classified artifacts → non-none: ` +
          `${Object.entries(verdict).filter(([, v]) => v !== "none").map(([k]) => k).join(", ") || "none"}\n`,
      );
    } catch (e) {
      process.stderr.write(
        `[emit-learning-checkpoint] WARN: could not classify GUILD_CHECKPOINT_ARTIFACTS_JSON ` +
          `(${artifactsJsonPath}): ${String(e)}\n`,
      );
      // Fail-safe: leave decisions undefined → all-none default
    }
  }

  // D-edge-batch: read the links file written by the SK-13 classifier.
  // Invalid JSON / missing file → warn + continue with empty batch.
  let knowledgeLinksBatch: KnowledgeLink[] = [];
  if (linksPath) {
    try {
      const raw = fs.readFileSync(linksPath, "utf8");
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        knowledgeLinksBatch = parsed as KnowledgeLink[];
      } else {
        process.stderr.write(
          `[emit-learning-checkpoint] WARN: GUILD_CHECKPOINT_LINKS JSON is not an array ` +
            `— ignoring (${linksPath})\n`,
        );
      }
    } catch (e) {
      process.stderr.write(
        `[emit-learning-checkpoint] WARN: could not read GUILD_CHECKPOINT_LINKS ` +
          `(${linksPath}): ${String(e)}\n`,
      );
    }
  }

  try {
    const written = writeCheckpoint({
      runId,
      phase: phase as CheckpointPhase,
      evidenceRef,
      guildRoot,
      decisions,
      knowledgeLinksBatch, // populated from GUILD_CHECKPOINT_LINKS (was deferred [] in Wave 1)
    });
    process.stdout.write(written + "\n");
  } catch (e) {
    process.stderr.write(`[emit-learning-checkpoint] ERROR: ${String(e)}\n`);
    process.exit(1);
  }
}

// A command-line tool that lives beside the hooks, not a hook. Its module is also
// imported for `writeCheckpoint`, so it runs only when named as the entry.
export const hook = defineHook({
  name: "emit-learning-checkpoint",
  main,
  fatal: (err: unknown) => {
    process.stderr.write(`[emit-learning-checkpoint] FATAL: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  },
});
