/**
 * The embedding job and the merge job. Neither runs inside a hook: the job is
 * started by `guild knowledge embed`, the merge also by the MCP server when idle.
 *
 * The job reads the chunks of the verified snapshot that have no vector for the
 * configured model, sends them through the egress gate (sensitivity filter,
 * scrubbing, destination consent) and writes the new vectors to a segment of its
 * own, renamed into place when complete, then adds it to the model's manifest
 * under the manifest lock. Editing one page re-embeds only that page's changed
 * chunks, because a vector is keyed by its chunk's content hash.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";

import { EgressConsentError, sensitivityRank } from "../../security";
import type { GuildStorage } from "../../state";
import type { Embedder } from "./embedder";
import {
  addSegment,
  compactModel,
  loadModelVectors,
  readManifest,
  reclaimSegments,
  SEGMENT_MERGE_THRESHOLD,
  writeSegment,
  type CompactionResult,
  type EmbeddingStoreFaults,
} from "./embedding-store";
import { readCurrent, snapshotFile, snapshotsDir } from "../index/store-snapshot";
import { openSnapshotReadOnly, type SqliteLoader } from "../index/store-sqlite";
import type { LocalKnowledgeStore } from "../index/store-local";

export interface EmbeddingJobResult {
  status: "embedded" | "up_to_date" | "blocked";
  model: string;
  snapshot_key: string;
  /** Chunks sent and stored by this job. */
  embedded: number;
  /** Chunks above the sensitivity ceiling, never sent. */
  skipped_sensitive: number;
  segment: string | null;
  /** Fraction of the snapshot's chunks with a vector for the model, after the job. */
  vector_coverage: number;
  reason?: string;
  compaction?: CompactionResult | null;
}

export interface EmbeddingJobOptions {
  store: LocalKnowledgeStore;
  embedder: Embedder;
  faults?: EmbeddingStoreFaults;
  /** Merge when the model has more than this many segments (default SEGMENT_MERGE_THRESHOLD). */
  mergeThreshold?: number;
  jobId?: string;
}

interface ChunkRow {
  chunk_sha256: string;
  text: string;
  title: string;
  heading_path: string;
  metadata: string;
  eligible: number;
  reason: string;
}

export async function runEmbeddingJob(opts: EmbeddingJobOptions): Promise<EmbeddingJobResult> {
  const { store, embedder } = opts;
  const storage = store.storage;
  const { snap } = store.openVerified();
  let rows: ChunkRow[];
  try {
    rows = snap.db
      .prepare(
        `SELECT c.chunk_sha256, c.text, c.heading_path, i.title, i.metadata, e.eligible, e.reason
           FROM chunks c JOIN items i ON i.id = c.item_id JOIN eligibility e ON e.item_id = i.id
          ORDER BY c.chunk_sha256`,
      )
      .all() as unknown as ChunkRow[];
  } finally {
    snap.close();
  }
  const total = rows.length;
  const have = loadModelVectors(storage, embedder.id).vectors;
  const ceiling = sensitivityRank(embedder.gate.maxSensitivity);
  let skipped = 0;
  const todo: Array<{ chunk: string; text: string; sensitivity: string }> = [];
  for (const r of rows) {
    if (have.has(r.chunk_sha256)) continue;
    if (r.eligible !== 1 && r.reason !== "candidate") continue;
    const sensitivity = String((JSON.parse(r.metadata) as { sensitivity?: string }).sensitivity ?? "internal");
    if (sensitivityRank(sensitivity) > ceiling) {
      skipped++;
      continue;
    }
    todo.push({ chunk: r.chunk_sha256, text: `${r.title}\n${r.heading_path}\n${r.text}`, sensitivity });
  }
  const coverage = (n: number): number => (total === 0 ? 0 : Math.round((n / total) * 10000) / 10000);
  const known = (): number => {
    const v = loadModelVectors(storage, embedder.id).vectors;
    return rows.filter((r) => v.has(r.chunk_sha256)).length;
  };
  const base = { model: embedder.id, snapshot_key: snap.key, skipped_sensitive: skipped };
  if (todo.length === 0) return { ...base, status: "up_to_date", embedded: 0, segment: null, vector_coverage: coverage(known()) };
  let vectors: Float32Array[];
  try {
    vectors = await embedder.embed(todo.map((t) => ({ text: t.text, sensitivity: t.sensitivity })), "embed_document");
  } catch (err) {
    if (err instanceof EgressConsentError) return { ...base, status: "blocked", embedded: 0, segment: null, vector_coverage: coverage(known()), reason: err.message };
    throw err;
  }
  const dimension = vectors[0]!.length;
  const entry = writeSegment(storage, { model: embedder.id, dimension, chunks: todo.map((t) => t.chunk), vectors }, opts.jobId ?? crypto.randomUUID());
  const manifest = addSegment(storage, embedder.id, entry, dimension, opts.faults);
  let compaction: CompactionResult | null = null;
  if (manifest.segments.length > (opts.mergeThreshold ?? SEGMENT_MERGE_THRESHOLD)) compaction = runMergeJob(storage, embedder.id);
  return { ...base, status: "embedded", embedded: todo.length, segment: entry.file, vector_coverage: coverage(known()), compaction };
}

/**
 * Chunk hashes of every snapshot still on disk. A snapshot that cannot be read
 * is skipped, except the one CURRENT names: then nothing is retained-checked and
 * the merge refuses, so no live vector is dropped.
 */
export function retainedChunkHashes(storage: GuildStorage, loader?: SqliteLoader): Set<string> {
  const out = new Set<string>();
  const current = readCurrent(storage)?.snapshot_key;
  let names: string[] = [];
  try {
    names = fs.readdirSync(snapshotsDir(storage)).filter((n) => n.endsWith(".db") && !n.startsWith(".tmp-") && !n.startsWith(".reclaim-"));
  } catch {
    /* no snapshots */
  }
  for (const name of names) {
    const key = name.slice(0, -3);
    try {
      const db = openSnapshotReadOnly(snapshotFile(storage, key), loader);
      try {
        for (const r of db.prepare("SELECT chunk_sha256 FROM chunks").all() as Array<{ chunk_sha256: string }>) out.add(r.chunk_sha256);
      } finally {
        db.close();
      }
    } catch (err) {
      if (key === current) throw new Error(`the current snapshot could not be read for the merge: ${(err as Error).message}`);
    }
  }
  return out;
}

/** Merge a model's segments into one, keeping vectors of chunks in a retained snapshot, then reclaim. */
export function runMergeJob(storage: GuildStorage, modelId: string, opts: { faults?: EmbeddingStoreFaults; loader?: SqliteLoader; now?: () => Date; reclaimAgeMs?: number } = {}): CompactionResult {
  const res = compactModel(storage, modelId, retainedChunkHashes(storage, opts.loader), { ...(opts.faults ? { faults: opts.faults } : {}), ...(opts.now ? { now: opts.now } : {}) });
  reclaimSegments(storage, modelId, { ...(opts.now ? { now: opts.now().getTime() } : {}), ...(opts.reclaimAgeMs !== undefined ? { maxAgeMs: opts.reclaimAgeMs } : {}) });
  return res;
}

/** Merge when the model has passed the segment count; otherwise only reclaim. */
export function mergeIfNeeded(storage: GuildStorage, modelId: string, threshold: number = SEGMENT_MERGE_THRESHOLD): CompactionResult | null {
  if (readManifest(storage, modelId).segments.length > threshold) return runMergeJob(storage, modelId);
  reclaimSegments(storage, modelId);
  return null;
}
