/**
 * Memory lifetimes. Run summaries and lessons stay live in .guild/memory/ until
 * their configured age, then move to .guild/memory/_archive/ unless an active
 * wiki page cites them. With `lifetime.memory_delete_days` set, archived files
 * past that age are deleted; nothing is deleted with default settings.
 *
 * A run's summary is written once in its life: once it has been archived or
 * deleted, no later close, repair or sweep writes it again. A deletion leaves a
 * tombstone so that holds after the file is gone.
 *
 * Shared contract: every writer of a run's memory summary goes through
 * `writeMemorySummaryOnce`.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import type { LifetimePolicy } from "../../../config";
import { durableGuildDir, readScalarField, splitFrontmatter } from "../../../state";

export const MEMORY_KINDS = Object.freeze(["summaries", "lessons"] as const);
export type MemoryKind = (typeof MEMORY_KINDS)[number];
export const MEMORY_ARCHIVE_DIR = "_archive" as const;
const TOMBSTONES = ".deleted" as const;
const DAY = 86_400_000;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;

function memoryDir(root: string): string {
  return path.join(durableGuildDir(root), "memory");
}

function liveDir(root: string, kind: MemoryKind): string {
  return path.join(memoryDir(root), kind);
}

function archivedDir(root: string, kind: MemoryKind): string {
  return path.join(memoryDir(root), MEMORY_ARCHIVE_DIR, kind);
}

function tombstoneDir(root: string, kind: MemoryKind): string {
  return path.join(memoryDir(root), MEMORY_ARCHIVE_DIR, TOMBSTONES, kind);
}

function filesIn(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && NAME.test(e.name))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

export interface MemoryFileRef {
  readonly kind: MemoryKind;
  readonly name: string;
  readonly path: string;
}

/** The live memory files: what memory queries read. Archived files are not among them. */
export function listLiveMemoryFiles(root: string): MemoryFileRef[] {
  return MEMORY_KINDS.flatMap((kind) => filesIn(liveDir(root, kind)).map((name) => ({ kind, name, path: path.join(liveDir(root, kind), name) })));
}

/** The archived memory files. */
export function listArchivedMemoryFiles(root: string): MemoryFileRef[] {
  return MEMORY_KINDS.flatMap((kind) => filesIn(archivedDir(root, kind)).map((name) => ({ kind, name, path: path.join(archivedDir(root, kind), name) })));
}

export function memorySummaryName(runId: string): string {
  return `${runId}.md`;
}

/** Whether this memory file has ever existed and since left the live folder. */
function retired(root: string, kind: MemoryKind, name: string): boolean {
  return fs.existsSync(path.join(archivedDir(root, kind), name)) || fs.existsSync(path.join(tombstoneDir(root, kind), name));
}

export type MemorySummaryWrite = { readonly written: true; readonly path: string } | { readonly written: false; readonly reason: "exists" | "archived" | "deleted" };

/**
 * Write a run's memory summary unless it already exists, has been archived or
 * has been deleted. Exclusive: two writers racing produce one file.
 */
export function writeMemorySummaryOnce(root: string, runId: string, body: string): MemorySummaryWrite {
  const name = memorySummaryName(runId);
  if (!NAME.test(name)) throw new Error(`memory summary: not a valid name: ${name}`);
  if (fs.existsSync(path.join(tombstoneDir(root, "summaries"), name))) return { written: false, reason: "deleted" };
  if (fs.existsSync(path.join(archivedDir(root, "summaries"), name))) return { written: false, reason: "archived" };
  const file = path.join(liveDir(root, "summaries"), name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(file, body, { encoding: "utf8", flag: "wx" });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return { written: false, reason: "exists" };
    throw err;
  }
  return { written: true, path: file };
}

function walkMarkdown(dir: string, out: string[]): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (e.name.startsWith("_") || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkMarkdown(p, out);
    else if (e.isFile() && e.name.endsWith(".md")) out.push(p);
  }
}

/** The text of every active wiki page: not under an `_archive` folder, not marked archived or superseded. */
function activeWikiText(root: string): string[] {
  const pages: string[] = [];
  walkMarkdown(path.join(durableGuildDir(root), "wiki"), pages);
  const texts: string[] = [];
  for (const p of pages) {
    let text: string;
    try {
      text = fs.readFileSync(p, "utf8");
    } catch {
      continue;
    }
    const status = readScalarField(splitFrontmatter(text).frontmatter ?? "", "status");
    if (status === "archived" || status === "superseded") continue;
    texts.push(text);
  }
  return texts;
}

function cited(texts: readonly string[], kind: MemoryKind, name: string): boolean {
  const stem = name.replace(/\.[^.]+$/, "");
  return texts.some((t) => t.includes(`memory/${kind}/${name}`) || t.includes(`memory/${kind}/${stem}`) || t.includes(`[[${stem}]]`));
}

export interface MemoryLifetimeResult {
  readonly archived: readonly string[];
  readonly kept_cited: readonly string[];
  readonly deleted: readonly string[];
}

/** Move aged memory files to the archive, and delete aged archived ones when configured. */
export function sweepMemoryLifetimes(root: string, policy: LifetimePolicy, nowMs: number): MemoryLifetimeResult {
  const archived: string[] = [];
  const keptCited: string[] = [];
  const deleted: string[] = [];
  const due = listLiveMemoryFiles(root).filter((f) => {
    try {
      return nowMs - fs.statSync(f.path).mtimeMs > policy.memory_archive_days * DAY;
    } catch {
      return false;
    }
  });
  const texts = due.length > 0 ? activeWikiText(root) : [];
  for (const f of due) {
    if (cited(texts, f.kind, f.name)) {
      keptCited.push(`${f.kind}/${f.name}`);
      continue;
    }
    if (retired(root, f.kind, f.name)) continue;
    const target = path.join(archivedDir(root, f.kind), f.name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(f.path, target);
    archived.push(`${f.kind}/${f.name}`);
  }
  if (policy.memory_delete_days !== null) {
    for (const f of listArchivedMemoryFiles(root)) {
      let age: number;
      try {
        age = nowMs - fs.statSync(f.path).mtimeMs;
      } catch {
        continue;
      }
      if (age <= policy.memory_delete_days * DAY) continue;
      const stone = path.join(tombstoneDir(root, f.kind), f.name);
      fs.mkdirSync(path.dirname(stone), { recursive: true });
      fs.closeSync(fs.openSync(stone, "a"));
      fs.rmSync(f.path, { force: true });
      deleted.push(`${f.kind}/${f.name}`);
    }
  }
  return { archived, kept_cited: keptCited, deleted };
}
