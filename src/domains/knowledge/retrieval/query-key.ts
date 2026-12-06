/**
 * Per-root HMAC key for recall query fingerprints (K05).
 *
 * A bare sha256 of a short query is reversible by enumeration, so recall
 * telemetry keys its digest with a 32-byte secret kept on the platform state
 * root (GuildStorage.runtime), never under durable `.guild/` (KTD15). Windows
 * gets a process-local key only. Losing or
 * rotating the key only breaks cross-session correlation: when the key cannot be
 * read or written, a process-local random key is used and recall carries on.
 */
import { spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { canonicalizeRealPath, isRefused, isWithin, prepareContainedWrite, writeContainedFile } from "../../kernel";
import { createGuildStorage, type GuildStorage } from "../../state";

const KEY_BYTES = 32;
const KEY_HEX = /^[0-9a-f]{64}$/;
const POSIX = process.platform !== "win32";
interface CachedKey { key: Buffer; ino: number; mtimeMs: number }
const recallKeyCache = new Map<string, CachedKey>();
let ephemeral: Buffer | null = null;

/** A random key that lives only in this process (no correlation across sessions). */
export function ephemeralQueryKey(): Buffer {
  ephemeral ??= crypto.randomBytes(KEY_BYTES);
  return ephemeral;
}

const ownUid = (): number | null => (typeof process.getuid === "function" ? process.getuid() : null);

/** Owner-only regular file: a key other users can read is treated as absent. */
function privateFile(st: fs.Stats): boolean {
  if (!st.isFile() || st.size > 128) return false;
  const uid = ownUid();
  return (st.mode & 0o077) === 0 && (uid === null || st.uid === uid);
}

/**
 * Every directory from `dir` up is owned by us or root and not writable by
 * others (sticky dirs such as /tmp excepted), so no other user can swap a
 * component for a symlink between the placement check and the write.
 */
function securePath(dir: string): boolean {
  const uid = ownUid();
  const chain: string[] = [];
  for (let d = dir; ; d = path.dirname(d)) {
    const st = fs.lstatSync(d);
    if (!st.isDirectory()) return false;
    if (uid !== null && st.uid !== uid && st.uid !== 0) return false;
    if ((st.mode & 0o022) !== 0 && (st.mode & 0o1000) === 0) return false;
    chain.push(d);
    if (path.dirname(d) === d) return noDarwinAcl(chain);
  }
}

/**
 * macOS ACLs grant access the mode bits do not show (on Linux the group bits
 * carry the ACL mask, so the mode checks already cover POSIX ACLs). Any ACL
 * entry on the key or its directories means no persisted key.
 */
function noDarwinAcl(paths: readonly string[]): boolean {
  if (process.platform !== "darwin") return true;
  const r = spawnSync("/bin/ls", ["-lde", "--", ...paths], { encoding: "utf8", timeout: 5000 });
  return r.status === 0 && !/^\s*\d+: /m.test(r.stdout);
}

function readKey(file: string): CachedKey | null {
  let fd: number;
  try {
    // O_NONBLOCK: a FIFO planted at the key path must not hang recall.
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  } catch {
    return null;
  }
  try {
    const st = fs.fstatSync(fd);
    if (!privateFile(st)) return null;
    const text = fs.readFileSync(fd, "utf8").trim();
    return KEY_HEX.test(text) ? { key: Buffer.from(text, "hex"), ino: st.ino, mtimeMs: st.mtimeMs } : null;
  } catch {
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

const KEY_NAME = "recall-query-hmac.key";

/**
 * Publish a fresh owner-only key through the kernel's contained write (O_EXCL
 * temp, rename, post-write placement proof). A corrupt, non-private or special
 * leaf is refused or replaced; rotation only breaks correlation. The key is read
 * back, so a concurrent writer's key wins and the cache converges on it.
 */
function createKey(dir: string, file: string): CachedKey | null {
  const hex = crypto.randomBytes(KEY_BYTES).toString("hex") + "\n";
  const w = writeContainedFile(dir, file, Buffer.from(hex, "utf8"), { policy: "physical" });
  return w.written ? readKey(file) : null;
}

/**
 * The real key directory. Null when it would resolve inside the active root (a
 * key next to shareable `.guild/` data defeats the point, KTD15), when a symlink
 * sits below the runtime root, or when another user could swap a component.
 */
function keyDir(storage: GuildStorage): string | null {
  const base = storage.runtime();
  const realRepo = canonicalizeRealPath(storage.activeRoot);
  // Refuse before creating anything when the runtime root already lands in the repo.
  if (isWithin(canonicalizeRealPath(base), realRepo)) return null;
  fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  const prepared = prepareContainedWrite(base, storage.runtime("telemetry", KEY_NAME), { policy: "physical" });
  if (isRefused(prepared)) return null;
  if (isWithin(prepared.realDir, realRepo) || !securePath(prepared.realDir)) return null;
  fs.chmodSync(prepared.realDir, 0o700);
  return prepared.realDir;
}

/** The recall query key for one Guild root. Never throws. */
export function recallQueryKey(where: string | GuildStorage): Buffer {
  // No owner/ACL check is implemented for Windows, so no key is persisted there.
  if (!POSIX) return ephemeralQueryKey();
  try {
    const storage = typeof where === "string" ? createGuildStorage(where) : where;
    const dir = keyDir(storage);
    if (dir === null) return ephemeralQueryKey();
    const file = path.join(dir, KEY_NAME);
    const hit = recallKeyCache.get(file);
    if (hit) {
      // A replaced or deleted key invalidates the cached secret.
      const st = fs.lstatSync(file, { throwIfNoEntry: false });
      if (st && privateFile(st) && st.ino === hit.ino && st.mtimeMs === hit.mtimeMs) return hit.key;
      recallKeyCache.delete(file);
    }
    const got = readKey(file) ?? createKey(dir, file);
    if (got && noDarwinAcl([file])) {
      recallKeyCache.set(file, got);
      return got.key;
    }
  } catch {
    // Unusable state root: fall through to the process-local key.
  }
  return ephemeralQueryKey();
}

/** HMAC-SHA256 hex of `text` under `key`. */
export function keyedQueryDigest(key: Buffer, text: string): string {
  return crypto.createHmac("sha256", key).update(text, "utf8").digest("hex");
}
