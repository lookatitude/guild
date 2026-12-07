/**
 * src/runtime/installer/shared-config.ts — the two direct-write strategies.
 *
 * Case 2 (owned file): Guild writes its own file into a folder the host reads.
 * No shared file is touched.
 *
 * Case 3 (in-place): one shared JSON file the user also edits. The canonical
 * path must stay inside the host's config root and pass through no symlink;
 * the file must parse; a Guild key with content Guild did not write is refused.
 * Writers are serialized by a lock file holding the installer's pid; a lock
 * left by a dead installer is reported, never broken. Immediately before the
 * replace, the current file is hard-linked to a backup name; the new file is
 * then renamed into place.
 *
 * What case 3 guarantees (IN_PLACE_LIMIT in hosts.ts): an editor writing the
 * file IN PLACE during the replace writes into the backup link's inode, so its
 * bytes survive; the writer sees the backup differ from what it read and
 * re-applies its edit on top of the editor's version. An editor that replaces
 * the file BY RENAME between the link and Guild's rename loses its version.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { checkContained, isRefused } from "../../domains/kernel";

export function sha256(text: string): string {
  return "sha256:" + crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

export function valueHash(value: unknown): string {
  return sha256(JSON.stringify(value));
}

export class SharedConfigError extends Error {}

/**
 * Refuse a target outside its root, reached through any symlink below the root,
 * spelled with `..`, or whose leaf exists as something other than a regular file.
 * The decision is the kernel containment primitive's, under the physical policy.
 */
export function assertContained(root: string, target: string): void {
  const r = checkContained(root, target, { policy: "physical", requireRegularFileLeaf: true });
  if (isRefused(r)) throw new SharedConfigError(`refusing ${path.resolve(target)}: ${r.code}: ${r.detail}`);
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

export function lockPath(file: string): string {
  return `${file}.guild-lock`;
}

/** Take the writer lock or throw. A dead owner's lock is reported, not broken. */
export function acquireLock(file: string, waitMs = 5_000): () => void {
  const lock = lockPath(file);
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      const fd = fs.openSync(lock, "wx", 0o600);
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
      fs.closeSync(fd);
      return () => fs.rmSync(lock, { force: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
    let owner = NaN;
    try {
      owner = (JSON.parse(fs.readFileSync(lock, "utf8")) as { pid?: number }).pid ?? NaN;
    } catch {
      // unreadable lock: treat as held
    }
    if (Number.isInteger(owner) && !pidAlive(owner)) {
      throw new SharedConfigError(
        `${lock} was left by installer pid ${owner}, which is no longer running. ` +
          "Check the file, then delete the lock and re-run.",
      );
    }
    if (Date.now() > deadline) throw new SharedConfigError(`${lock} is held by running installer pid ${owner}`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
}

function readIfExists(file: string): string | null {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

function getAt(obj: unknown, keyPath: string[]): unknown {
  let cur = obj;
  for (const k of keyPath) {
    if (cur === null || typeof cur !== "object" || Array.isArray(cur)) return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

function setAt(obj: Record<string, unknown>, keyPath: string[], value: unknown): void {
  let cur = obj;
  for (const k of keyPath.slice(0, -1)) {
    const next = cur[k];
    if (next === undefined) cur[k] = {};
    else if (next === null || typeof next !== "object" || Array.isArray(next)) {
      throw new SharedConfigError(`key ${k} is not an object`);
    }
    cur = cur[k] as Record<string, unknown>;
  }
  cur[keyPath[keyPath.length - 1]] = value;
}

function deleteAt(obj: Record<string, unknown>, keyPath: string[]): void {
  const parent = getAt(obj, keyPath.slice(0, -1));
  if (parent && typeof parent === "object" && !Array.isArray(parent)) {
    delete (parent as Record<string, unknown>)[keyPath[keyPath.length - 1]];
  }
}

export interface KeyEdit {
  keyPath: string[];
  /** undefined removes the key. */
  value: unknown;
  /**
   * Hash of what Guild last wrote at this key (from the receipt), or null when
   * Guild never wrote it. A present key whose hash differs is not Guild's and
   * is refused on set, left in place on remove.
   */
  ownedHash: string | null;
}

export interface KeyEditResult {
  keyPath: string[];
  before: unknown;
  after: unknown;
  /** false when a removal found a user-edited value and left it. */
  applied: boolean;
}

export interface InPlaceResult {
  file: string;
  edits: KeyEditResult[];
  /** Set when an editor wrote during the replace; its bytes were kept and merged. */
  racedBackup: string | null;
  /** Set when the file after the write is not what Guild wrote. */
  driftWarning: string | null;
}

export interface InPlaceHooks {
  /** Runs after the backup link is made and before the rename. Tests race an editor here. */
  beforeRename?: (file: string, attempt: number) => void;
}

function applyEdits(text: string | null, file: string, edits: KeyEdit[]): { next: string; results: KeyEditResult[] } {
  let doc: Record<string, unknown> = {};
  if (text !== null && text.trim() !== "") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      throw new SharedConfigError(`${file} does not parse as JSON: ${(e as Error).message}`);
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new SharedConfigError(`${file} is not a JSON object`);
    }
    doc = parsed as Record<string, unknown>;
  }
  const results: KeyEditResult[] = [];
  for (const edit of edits) {
    const before = getAt(doc, edit.keyPath);
    const ours = before === undefined || (edit.ownedHash !== null && valueHash(before) === edit.ownedHash);
    if (edit.value === undefined) {
      if (before !== undefined && ours) deleteAt(doc, edit.keyPath);
      results.push({ keyPath: edit.keyPath, before, after: ours ? undefined : before, applied: ours });
      continue;
    }
    if (!ours) {
      throw new SharedConfigError(
        `${file} already has ${edit.keyPath.join(".")} with content Guild did not write; refusing to overwrite it`,
      );
    }
    setAt(doc, edit.keyPath, edit.value);
    results.push({ keyPath: edit.keyPath, before, after: edit.value, applied: true });
  }
  return { next: JSON.stringify(doc, null, 2) + "\n", results };
}

/** Case 3: edit keys of one shared JSON file in place, under the rules above. */
export function inPlaceJsonEdit(opts: {
  configRoot: string;
  file: string;
  edits: KeyEdit[];
  hooks?: InPlaceHooks;
  maxAttempts?: number;
}): InPlaceResult {
  const file = path.resolve(opts.file);
  assertContained(opts.configRoot, file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  assertContained(opts.configRoot, file);
  const release = acquireLock(file);
  try {
    // `source` is the text the edit applies to; `onDisk` is what the file holds now.
    let onDisk = readIfExists(file);
    let source = onDisk;
    let racedBackup: string | null = null;
    let firstResults: KeyEditResult[] | null = null;
    const attempts = opts.maxAttempts ?? 3;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      const { next, results } = applyEdits(source, file, opts.edits);
      // The receipt records the change against the user's file, not against our own retry.
      firstResults ??= results;
      const tmp = `${file}.guild-new-${process.pid}`;
      fs.writeFileSync(tmp, next, { mode: onDisk === null ? 0o644 : fs.statSync(file).mode & 0o777 });
      // The file may have changed between our read and now: start over on it.
      const current = readIfExists(file);
      if (current !== onDisk) {
        fs.rmSync(tmp, { force: true });
        onDisk = source = current;
        continue;
      }
      let backup: string | null = null;
      if (onDisk !== null) {
        backup = `${file}.guild-backup-${Date.now()}-${attempt}`;
        fs.linkSync(file, backup);
      }
      opts.hooks?.beforeRename?.(file, attempt);
      fs.renameSync(tmp, file);
      if (backup === null) {
        return { file, edits: firstResults, racedBackup, driftWarning: driftCheck(file, next) };
      }
      fs.chmodSync(backup, 0o600);
      const kept = fs.readFileSync(backup, "utf8");
      if (kept === onDisk) {
        fs.rmSync(backup, { force: true });
        return { file, edits: firstResults, racedBackup, driftWarning: driftCheck(file, next) };
      }
      // An editor wrote in place during the replace. Its bytes are in the
      // backup, which is kept; apply our edit again on top of its version.
      racedBackup = backup;
      source = kept;
      onDisk = next;
    }
    throw new SharedConfigError(`${file} kept changing during the write; the editor's version is at ${racedBackup}`);
  } finally {
    release();
  }
}

function driftCheck(file: string, wrote: string): string | null {
  const now = readIfExists(file);
  return now === wrote ? null : `${file} changed after Guild wrote it; re-check its content`;
}

/** Case 2: write a file Guild owns. Refuses to replace a file Guild did not write. */
export function writeOwnedFile(opts: { root: string; file: string; content: string; ownedHash: string | null }): {
  before: string | null;
  after: string;
} {
  const file = path.resolve(opts.file);
  assertContained(opts.root, file);
  const existing = readIfExists(file);
  if (existing !== null && sha256(existing) !== opts.ownedHash) {
    throw new SharedConfigError(`${file} exists and was not written by Guild; refusing to replace it`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.guild-new-${process.pid}`;
  fs.writeFileSync(tmp, opts.content);
  fs.renameSync(tmp, file);
  return { before: existing === null ? null : sha256(existing), after: sha256(opts.content) };
}
