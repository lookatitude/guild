/**
 * The run meta file: written once by the start, beside the start manifest. It
 * holds the protocol version and the id of the run this one continues. A run
 * that has one is a marked run: the lifetime rules (repair, parking, effective
 * state) apply to it. A run started by an earlier version has none and is only
 * ever reported, never repaired.
 *
 * Shared contract: the close sequence and the continuation start read and
 * write this file through these functions only.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { guardRunWrite } from "../../../state";

export const RUN_META_FILE = "run-meta.json" as const;
export const RUN_META_SCHEMA = "guild.run_meta.v1" as const;
/** The lifetime protocol this build writes. */
export const RUN_PROTOCOL_VERSION = 1 as const;

export interface RunMeta {
  readonly schema_version: typeof RUN_META_SCHEMA;
  readonly protocol: number;
  readonly run_id: string;
  /** The parked run this one continues, or null. */
  readonly continues: string | null;
  readonly created_at: string;
}

const RUN_ID = /^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;

/** The meta record for a new run. */
export function buildRunMeta(input: { run_id: string; continues?: string | null; created_at: string }): RunMeta {
  if (!RUN_ID.test(input.run_id)) throw new Error(`run-meta: not a run id: ${input.run_id}`);
  const continues = input.continues ?? null;
  if (continues !== null && !RUN_ID.test(continues)) throw new Error(`run-meta: not a run id: ${continues}`);
  if (continues === input.run_id) throw new Error("run-meta: a run cannot continue itself");
  return { schema_version: RUN_META_SCHEMA, protocol: RUN_PROTOCOL_VERSION, run_id: input.run_id, continues, created_at: input.created_at };
}

/** The meta file's bytes. */
export function runMetaBytes(meta: RunMeta): string {
  return `${JSON.stringify(meta, null, 2)}\n`;
}

/**
 * Create the meta file. Exclusive: a second write for the same run fails and
 * leaves the first in place.
 */
export function writeRunMeta(runDir: string, input: { run_id: string; continues?: string | null; now?: () => Date }): RunMeta {
  const meta = buildRunMeta({ ...input, created_at: (input.now ?? (() => new Date()))().toISOString() });
  const file = path.join(runDir, RUN_META_FILE);
  guardRunWrite(file, () => fs.writeFileSync(file, runMetaBytes(meta), { encoding: "utf8", flag: "wx" }));
  return meta;
}

/** The meta file, or null when it is absent or not a valid meta record. */
export function readRunMeta(runDir: string): RunMeta | null {
  let value: unknown;
  try {
    value = JSON.parse(fs.readFileSync(path.join(runDir, RUN_META_FILE), "utf8"));
  } catch {
    return null;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (v["schema_version"] !== RUN_META_SCHEMA) return null;
  if (typeof v["protocol"] !== "number" || !Number.isInteger(v["protocol"]) || v["protocol"] < 1) return null;
  if (typeof v["run_id"] !== "string" || !RUN_ID.test(v["run_id"])) return null;
  const continues = v["continues"];
  if (continues !== null && (typeof continues !== "string" || !RUN_ID.test(continues))) return null;
  if (typeof v["created_at"] !== "string") return null;
  return {
    schema_version: RUN_META_SCHEMA,
    protocol: v["protocol"],
    run_id: v["run_id"],
    continues: continues as string | null,
    created_at: v["created_at"],
  };
}

/** True when the run carries a meta file this build understands. */
export function isMarkedRun(runDir: string): boolean {
  return readRunMeta(runDir) !== null;
}
