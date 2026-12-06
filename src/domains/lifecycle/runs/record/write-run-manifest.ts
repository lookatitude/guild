#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/write-run-manifest.ts
 *
 * RE-6 — multi-wave program run-manifest writer.
 *
 * Contract (BY POINTER): ADR: v2-runtime-and-execution-model (workspace wiki)
 *   §RE-6 (run-manifest). Schema: guild.run_manifest.v1. Consumed by
 *   /guild:resume (skills/meta) to continue a multi-wave program across
 *   sessions — this writer NEVER reads/dispatches; it only records state.
 *
 * Writes <cwd>/.guild/programs/<slug>/manifest.json. A "program" is a
 * multi-wave body of work (each wave is one /guild lifecycle run, identified by
 * its run-id). The manifest tracks the wave list + each wave's status + the
 * program-level status so a later session can pick up at the next pending wave.
 *
 * Operations (composable in one invocation; applied in this order):
 *   --init                 ensure the manifest exists (idempotent — never
 *                          clobbers existing wave progress).
 *   --wave <n> ...         upsert a wave (merge fields onto wave #n, or append).
 *                          started_at/completed_at auto-stamp on active/terminal
 *                          transitions unless explicitly provided.
 *   --status <s>           set the program-level status.
 *   --show                 print the resolved manifest JSON to stdout.
 *
 * Usage:
 *   npx tsx src/runtime/cli/write-run-manifest.ts --cwd <root> --slug <slug> --init [--title <t>]
 *   npx tsx src/runtime/cli/write-run-manifest.ts --cwd <root> --slug <slug> \
 *       --wave 1 --wave-name "foundation" --wave-status completed --run-id run-...
 *   npx tsx src/runtime/cli/write-run-manifest.ts --cwd <root> --slug <slug> --status completed
 *
 * Stdout:  written manifest path (or full JSON with --show).
 * Stderr:  diagnostics.
 * Exit:    0 success · 1 bad input · 2 internal error.
 *
 * Invariant: never writes to .guild/wiki/. Writes only under .guild/programs/.
 */

import * as fs from "fs";
import * as path from "path";
import { atomicWrite, durableGuildDir, withExclusion } from "../../../state";

// ── Schema (guild.run_manifest.v1) ───────────────────────────────────────────

export type WaveStatus = "pending" | "active" | "completed" | "failed";
export type ProgramStatus = "active" | "completed" | "paused" | "aborted";

export interface Wave {
  /** TE-04 canonical rename: `wave_index` (was `wave`). Reader: ARCH-8. */
  wave_index: number;
  name: string;
  status: WaveStatus;
  run_id: string | null;
  started_at: string | null;
  completed_at: string | null;
  /** Optional narrative handed off at wave boundary (skills/meta writes this). */
  handoff_summary?: string | null;
}

export interface RunManifest {
  schema_version: "guild.run_manifest.v1";
  slug: string;
  title: string | null;
  status: ProgramStatus;
  created_at: string;
  updated_at: string;
  /** Lowest non-completed wave number (the resume point); null if no waves. */
  current_wave: number | null;
  waves: Wave[];
}

/** Partial wave update accepted by upsertWave (only `wave_index` is required). */
export interface WavePatch {
  wave_index: number;
  name?: string;
  status?: WaveStatus;
  run_id?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  handoff_summary?: string | null;
}

// ── Paths ──────────────────────────────────────────────────────────────────────

export function manifestPathFor(cwd: string, slug: string): string {
  return path.join(durableGuildDir(cwd), "programs", slug, "manifest.json");
}

// ── Read / write ────────────────────────────────────────────────────────────────

export function readRunManifest(cwd: string, slug: string): RunManifest | null {
  try {
    const raw = fs.readFileSync(manifestPathFor(cwd, slug), "utf8");
    return JSON.parse(raw) as RunManifest;
  } catch {
    return null;
  }
}

/** Recompute the resume point: lowest wave_index not yet completed. */
function computeCurrentWave(waves: Wave[]): number | null {
  if (waves.length === 0) return null;
  const sorted = [...waves].sort((a, b) => a.wave_index - b.wave_index);
  const pending = sorted.find((w) => w.status !== "completed");
  // All complete → point at the last wave (nothing left to resume, but stable).
  return pending ? pending.wave_index : sorted[sorted.length - 1]!.wave_index;
}

export function writeRunManifest(cwd: string, manifest: RunManifest): string {
  // Keep waves sorted + current_wave consistent on every write.
  manifest.waves.sort((a, b) => a.wave_index - b.wave_index);
  manifest.current_wave = computeCurrentWave(manifest.waves);
  const out = manifestPathFor(cwd, manifest.slug);
  // EXDEV fix: atomicWrite writes its temp file in the SAME directory as
  // `out` (never os.tmpdir()), so the rename is always same-filesystem.
  atomicWrite(out, JSON.stringify(manifest, null, 2) + "\n");
  return out;
}

// ── Operations ───────────────────────────────────────────────────────────────

/** The per-program lock: held for the read, change and rename of one manifest. */
export function programManifestLockPath(cwd: string, slug: string): string {
  return path.join(path.dirname(manifestPathFor(cwd, slug)), ".manifest.lock");
}

/**
 * The one mutation helper every program-manifest writer goes through: under
 * the program's lock it reads the manifest (null when absent), applies
 * `change`, and replaces the file by rename. Two waves recording their status
 * at once are serialized, so neither update is lost.
 */
export function mutateProgramManifest(cwd: string, slug: string, change: (current: RunManifest | null) => RunManifest): RunManifest {
  fs.mkdirSync(path.dirname(manifestPathFor(cwd, slug)), { recursive: true });
  return withExclusion(programManifestLockPath(cwd, slug), () => {
    const next = change(readRunManifest(cwd, slug));
    writeRunManifest(cwd, next);
    return next;
  }, { timeoutMs: 30_000 });
}

/** A new, empty manifest. */
export function newProgramManifest(slug: string, title: string | null, now: string): RunManifest {
  return { schema_version: "guild.run_manifest.v1", slug, title, status: "active", created_at: now, updated_at: now, current_wave: null, waves: [] };
}

/**
 * Ensure a manifest exists. Idempotent: if one is already present it is returned
 * unchanged (wave progress is never clobbered). `title` only applies on create.
 */
export function initRunManifest(
  cwd: string,
  slug: string,
  opts: { title?: string; now?: string } = {}
): RunManifest {
  const existing = readRunManifest(cwd, slug);
  if (existing) return existing;
  return mutateProgramManifest(cwd, slug, (current) => current ?? newProgramManifest(slug, opts.title ?? null, opts.now ?? new Date().toISOString()));
}

/**
 * Merge a wave patch onto a manifest in memory. Auto-stamps started_at when a
 * wave first becomes active and completed_at when it first reaches a terminal
 * state, unless explicitly given.
 */
export function applyWavePatch(manifest: RunManifest, patch: WavePatch, now: string): RunManifest {
  let wave = manifest.waves.find((w) => w.wave_index === patch.wave_index);
  if (!wave) {
    wave = {
      wave_index: patch.wave_index,
      name: patch.name ?? `wave-${patch.wave_index}`,
      status: patch.status ?? "pending",
      run_id: patch.run_id ?? null,
      started_at: patch.started_at ?? null,
      completed_at: patch.completed_at ?? null,
      handoff_summary: patch.handoff_summary ?? null,
    };
    manifest.waves.push(wave);
  } else {
    if (patch.name !== undefined) wave.name = patch.name;
    if (patch.status !== undefined) wave.status = patch.status;
    if (patch.run_id !== undefined) wave.run_id = patch.run_id;
    if (patch.started_at !== undefined) wave.started_at = patch.started_at;
    if (patch.completed_at !== undefined) wave.completed_at = patch.completed_at;
    if (patch.handoff_summary !== undefined) wave.handoff_summary = patch.handoff_summary;
  }

  // Auto-stamp lifecycle timestamps (only when not explicitly supplied).
  if (wave.status === "active" && wave.started_at === null && patch.started_at === undefined) {
    wave.started_at = now;
  }
  if (
    (wave.status === "completed" || wave.status === "failed") &&
    wave.completed_at === null &&
    patch.completed_at === undefined
  ) {
    wave.completed_at = now;
  }
  manifest.updated_at = now;
  return manifest;
}

/** Upsert wave #patch.wave_index under the program's lock. */
export function upsertWave(cwd: string, slug: string, patch: WavePatch, opts: { now?: string } = {}): RunManifest {
  const now = opts.now ?? new Date().toISOString();
  return mutateProgramManifest(cwd, slug, (current) => applyWavePatch(current ?? newProgramManifest(slug, null, now), patch, now));
}

export function setProgramStatus(
  cwd: string,
  slug: string,
  status: ProgramStatus,
  opts: { now?: string } = {}
): RunManifest {
  const now = opts.now ?? new Date().toISOString();
  return mutateProgramManifest(cwd, slug, (current) => {
    const manifest = current ?? newProgramManifest(slug, null, now);
    manifest.status = status;
    manifest.updated_at = now;
    return manifest;
  });
}
