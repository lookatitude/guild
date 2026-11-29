/**
 * Per-root HMAC key for recall query fingerprints (K05).
 *
 * A bare sha256 of a short query is reversible by enumeration, so recall
 * telemetry keys its digest with a 32-byte secret kept on the platform state
 * root (GuildStorage.runtime), never under durable `.guild/` (KTD15). Losing or
 * rotating the key only breaks cross-session correlation: when the key cannot be
 * read or written, a process-local random key is used and recall carries on.
 */
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { createGuildStorage, type GuildStorage } from "../state";

const KEY_BYTES = 32;
const KEY_HEX = /^[0-9a-f]{64}$/;
const recallKeyCache = new Map<string, Buffer>();
let ephemeral: Buffer | null = null;

/** A random key that lives only in this process (no correlation across sessions). */
export function ephemeralQueryKey(): Buffer {
  ephemeral ??= crypto.randomBytes(KEY_BYTES);
  return ephemeral;
}

function readKey(file: string): Buffer | null {
  let fd: number;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  } catch {
    return null;
  }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.size > 128) return null;
    const text = fs.readFileSync(fd, "utf8").trim();
    return KEY_HEX.test(text) ? Buffer.from(text, "hex") : null;
  } catch {
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

/** Publish a fresh key with an exclusive link; the first writer wins. A corrupt key is replaced. */
function createKey(file: string): Buffer | null {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const key = crypto.randomBytes(KEY_BYTES);
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, key.toString("hex") + "\n", { flag: "wx", mode: 0o600 });
  try {
    try {
      fs.linkSync(tmp, file);
      return key;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
    const existing = readKey(file);
    if (existing) return existing;
    fs.renameSync(tmp, file);
    return key;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/** The recall query key for one Guild root. Never throws. */
export function recallQueryKey(where: string | GuildStorage): Buffer {
  try {
    const storage = typeof where === "string" ? createGuildStorage(where) : where;
    const file = storage.runtime("telemetry", "recall-query-hmac.key");
    const hit = recallKeyCache.get(file);
    if (hit) return hit;
    const key = readKey(file) ?? createKey(file);
    if (key) {
      recallKeyCache.set(file, key);
      return key;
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
