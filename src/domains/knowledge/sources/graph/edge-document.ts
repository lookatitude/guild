/**
 * The edge document (`knowledge-links.json`, `guild.knowledge_links.v1`) and the
 * ONE locked mutation helper every writer of it goes through: the after-edit link
 * refresh, the learn pipeline's full write and its batch append.
 *
 * Read, change and publish happen inside one lock, and the new document replaces
 * the old by rename, so two writers never lose each other's edges and a reader
 * never sees a partial file.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { knowledgeIndexesDir, withStableLock, type GuildStorage } from "../../../state";
import { KNOWLEDGE_LINKS_EDGE_SCHEMA_VERSION } from "./knowledge-links-contract";

export interface EdgeDocLink {
  from: string;
  to: string;
  type?: string;
  run_id?: string;
  id?: string;
  tombstoned?: boolean;
  tombstoned_at?: string;
  tombstoned_reason?: string;
}

export interface EdgeDocument {
  schema_version: string;
  links: EdgeDocLink[];
}

/** Where the edge document lives for a root (the indexes directory). */
export function knowledgeLinksFile(storage: GuildStorage): string {
  return path.join(knowledgeIndexesDir(storage.activeRoot), "knowledge-links.json");
}

/** Read an edge document file; absent or unreadable reads as empty. */
export function readEdgeDocument(file: string): EdgeDocument {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
    if (Array.isArray(parsed["links"])) {
      const v = typeof parsed["schema_version"] === "string" ? parsed["schema_version"] : typeof parsed["version"] === "string" ? parsed["version"] : KNOWLEDGE_LINKS_EDGE_SCHEMA_VERSION;
      return { schema_version: v as string, links: parsed["links"] as EdgeDocLink[] };
    }
  } catch {
    /* absent or corrupt: a derived document, safe to treat as empty */
  }
  return { schema_version: KNOWLEDGE_LINKS_EDGE_SCHEMA_VERSION, links: [] };
}

function lockDirFor(file: string): string {
  return `${file}.lock.d`;
}

/**
 * Change the edge document under its lock. `mutate` gets the document as it is
 * now and returns the next one, or null for no change. The result is written to
 * a temporary file and renamed into place.
 */
export function mutateEdgeDocument(file: string, mutate: (doc: EdgeDocument) => EdgeDocument | null): EdgeDocument {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lockDir = lockDirFor(file);
  fs.mkdirSync(path.join(lockDir, "logs"), { recursive: true });
  return withStableLock(lockDir, () => {
    const current = readEdgeDocument(file);
    const next = mutate({ schema_version: current.schema_version, links: [...current.links] });
    if (next === null) return current;
    const out = { schema_version: next.schema_version || KNOWLEDGE_LINKS_EDGE_SCHEMA_VERSION, links: next.links };
    const tmp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(out, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
    fs.renameSync(tmp, file);
    return out;
  }, { timeoutMs: 30_000 });
}
