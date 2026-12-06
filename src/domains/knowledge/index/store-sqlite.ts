/**
 * The SQLite driver for the knowledge snapshot: the one built into the runtime
 * (`node:sqlite`, present in Node 22.13+ and in Bun). It is used as an immutable
 * file format and for full-text search, never for locking.
 *
 * With no driver the store refuses to start with the runtime-floor message.
 * There is no fallback to parsing the files directly.
 */

import type { DatabaseSync } from "node:sqlite";

import { RUNTIME_FLOOR_REQUIREMENT } from "../../kernel";

export type SqliteModule = typeof import("node:sqlite");
export type SqliteLoader = () => SqliteModule;

export class KnowledgeRuntimeFloorError extends Error {
  constructor(detail: string) {
    super(`The knowledge store needs the SQLite built into the runtime: Guild requires ${RUNTIME_FLOOR_REQUIREMENT}. ${detail}`);
    this.name = "KnowledgeRuntimeFloorError";
  }
}

export const defaultSqliteLoader: SqliteLoader = () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("node:sqlite") as SqliteModule;
};

/** The driver, or the runtime-floor refusal. */
export function loadSqlite(loader: SqliteLoader = defaultSqliteLoader): SqliteModule {
  let mod: SqliteModule;
  try {
    mod = loader();
  } catch (err) {
    throw new KnowledgeRuntimeFloorError(`node:sqlite could not be loaded (${(err as Error).message}).`);
  }
  if (!mod || typeof mod.DatabaseSync !== "function") throw new KnowledgeRuntimeFloorError("node:sqlite has no DatabaseSync.");
  return mod;
}

/**
 * Open a published snapshot read-only. A snapshot is never written after it is
 * renamed into place, so no journal is created beside it.
 */
export function openSnapshotReadOnly(file: string, loader?: SqliteLoader): DatabaseSync {
  const { DatabaseSync: Db } = loadSqlite(loader);
  return new Db(file, { readOnly: true });
}

/** Open a builder's temporary file for writing. */
export function openForBuild(file: string, loader?: SqliteLoader): DatabaseSync {
  const { DatabaseSync: Db } = loadSqlite(loader);
  return new Db(file);
}
