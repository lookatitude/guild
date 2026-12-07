/**
 * src/domains/telemetry/capture/receipt-journal-authority.ts
 *
 * MH-06 — the receipt journal's IO seam and retained write authority: the
 * injectable fs, canonical path and identity resolution, the journal lock, and
 * the held exclusion domain the append and repair paths run under. Split out of
 * receipt-journal.ts, which owns the record shape, checkpoint, scan, append and
 * repair paths and imports this file.
 */

import * as fs from "node:fs";
import * as path from "node:path";
// Cross-module import MUST target the state module's public index, never a
// private workflow path (module-ownership gate; contract BR-06 / CI-07).
import { atomicWrite } from "../../state";

// ─────────────────────────────────────────────────────────────────────────────
// IO seam — real fs by default, injectable so faults are testable
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A retained OS handle on ONE physical journal — the mechanical form of write
 * authority.
 *
 * A pathname can be repointed, replaced or given a second name at any moment; a
 * descriptor cannot. Everything the guarded transaction reads and writes goes
 * through this handle when the default IO seam is in use, so a rename of the
 * canonical parent redirects nothing, and the pinned `device`/`inode` make the
 * redirection DETECTABLE rather than merely unlikely.
 */
export interface JournalHandle {
  /** The canonical path this handle was opened through. */
  readonly path: string;
  /** The open descriptor pinning the physical file. */
  readonly fd: number;
  readonly device: number;
  readonly inode: number;
  /**
   * Whether this descriptor may be WRITTEN through. Pinning must never require
   * write permission — a journal this caller cannot write is still a journal
   * whose identity has to be held — so a read-only pin falls back to the path
   * for the write itself and the operation fails with its OWN errno rather than
   * being misreported as a moving name.
   */
  readonly writable: boolean;
  /**
   * Re-prove the retained exclusion domain INSIDE the call frame that performs
   * the mutation syscall, and THROW `JournalAuthorityDetachedError` when it is no
   * longer held (MH-06-R6-B2).
   *
   * Round 6 proved the domain one function call before each mutation, which left
   * the whole seam invocation — every wrapper, every scheduler slice, every
   * competing process — sitting between the proof and the write. The review put a
   * competing hard link in exactly that interval and the record still landed. A
   * gate the caller performs cannot close a window the caller does not occupy, so
   * the LAST proof belongs to the innermost implementation, immediately before
   * `write(2)` / `ftruncate(2)` / the checkpoint replacement.
   *
   * OPTIONAL, so any handle literal built outside this module still satisfies the
   * type and behaves exactly as it did before.
   */
  readonly guard?: ((stage: string) => void) | null;
}

/**
 * A descriptor value that pins NOTHING: the journal did not exist when authority
 * was acquired, so there is no inode to hold — but the mutation that is about to
 * create it still has to pass the gate. A binding carrying this fd offers only
 * `guard`, and every default seam falls back to the pathname for the IO itself.
 */
const UNPINNED_FD = -1;

/** Raised by `JournalHandle.guard` when the domain detached before a mutation. */
export class JournalAuthorityDetachedError extends Error {
  readonly failure: JournalIdentityFailure;
  constructor(failure: JournalIdentityFailure) {
    super(failure.message);
    this.name = "JournalAuthorityDetachedError";
    this.failure = failure;
  }
}

/**
 * The exact lock object an acquisition created, identified BY that acquisition
 * (MH-06-R6-B1).
 *
 * Round 6 took the lock and then `lstat`ed the pathname to learn what it had
 * taken. The review replaced the directory in between, and the replacement became
 * this caller's recorded identity: every later check agreed with it, the append
 * landed, and the release deleted the replacement holder's exclusion. An identity
 * sampled after the fact is not the identity of what was acquired — so the
 * primitive that creates the object is the only thing allowed to name it, and it
 * does so with no seam, no wrapper and no caller code in between.
 */
export interface JournalLockGrant {
  /** The pathname the lock was created at. */
  readonly path: string;
  /** Device/inode of the directory this call created. */
  readonly device: number;
  readonly inode: number;
  /**
   * A retained descriptor on that same directory, so the object stays reachable
   * as an OS reference rather than only as a name. `null` where a platform does
   * not permit opening a directory; the device/inode comparison still applies.
   */
  readonly fd: number | null;
}

/**
 * The out-of-band channel on which `defaultJournalIo.acquireLock` names what it
 * created, and the ONE acquisition invocation allowed to hear it.
 *
 * A seam wrapper that calls the default primitive and then returns a bare `true`
 * — discarding the grant — must not be able to erase the identity the default
 * captured, because that is the very trick MH-06-R6-B1 turns on. So the grant
 * travels beside the return value as well as in it. Round 8 parked it in a
 * module-level map keyed by the lock path, and A MAP OUTLIVES THE CALL THAT
 * FILLED IT: a wrapper could genuinely acquire through the primitive and then
 * answer `false`, leaving the grant behind for whoever asked next. Its own caller
 * was told `journal_lock_unavailable` while a later bare-`true` acquisition
 * claimed the abandoned identity, passed every lock check with it, appended
 * durably as sequence 2, and released a lock it had never taken (MH-06-R8-C1).
 *
 * The channel is therefore a WINDOW, not a store. It opens immediately before one
 * invocation of the acquiring primitive; it accepts a publication only from that
 * invocation, and only for the lock path that invocation was asked about; and it
 * closes the instant the invocation returns, however it returns. A grant nobody
 * claimed inside its own window is discarded rather than inherited, because
 * authority that outlives the call it was granted to is not authority — it is
 * residue. Nothing here reads a clock or a counter, so the scoping is structural
 * rather than time- or order-dependent.
 */
interface LockPublicationFrame {
  readonly lockPath: string;
  /** The frame this one suspended, so a re-entrant acquisition nests cleanly. */
  readonly outer: LockPublicationFrame | null;
  grant: JournalLockGrant | null;
  open: boolean;
}

let ACTIVE_LOCK_PUBLICATION: LockPublicationFrame | null = null;

/** Open the publication window for exactly one `acquireLock` invocation. */
function openLockPublication(lockPath: string): LockPublicationFrame {
  const frame: LockPublicationFrame = { lockPath, outer: ACTIVE_LOCK_PUBLICATION, grant: null, open: true };
  ACTIVE_LOCK_PUBLICATION = frame;
  return frame;
}

/**
 * Close it and hand back whatever that one invocation published. Nothing can
 * reach the grant afterwards, so an unclaimed one has exactly one owner: the
 * caller of this function, which must claim it or discard it.
 */
function closeLockPublication(frame: LockPublicationFrame): JournalLockGrant | null {
  frame.open = false;
  ACTIVE_LOCK_PUBLICATION = frame.outer;
  const grant = frame.grant;
  frame.grant = null;
  return grant;
}

/**
 * Hand the identity of a just-created lock to the acquisition that asked for it,
 * if one is asking. A publication with no open window for that path — a cleanup
 * helper, a release seam, a direct call, an acquisition reaching over to a
 * different journal's lock — names a real object, but it authorises nobody: its
 * only owner is whoever received the return value.
 */
function publishLockGrant(grant: JournalLockGrant): JournalLockGrant {
  const frame = ACTIVE_LOCK_PUBLICATION;
  if (frame === null || !frame.open || frame.lockPath !== grant.path) return grant;
  // One invocation that ran the primitive twice published twice; the earlier
  // object is not what this call ends up holding, so its descriptor goes now.
  const earlier = frame.grant;
  if (earlier !== null && earlier.fd !== null && earlier.fd !== grant.fd) closeQuietly(earlier.fd);
  frame.grant = grant;
  return grant;
}

export interface JournalIo {
  /**
   * Append EXACTLY `text` and make it durable (fsync). Throws on failure.
   *
   * `bound` is the retained handle for this journal when the caller holds one.
   * It is OPTIONAL and trailing so every existing two-parameter fake keeps
   * type-checking and keeps being called; a seam that ignores it simply writes
   * through the pathname, exactly as before.
   */
  appendLine(journalPath: string, text: string, bound?: JournalHandle | null): void;
  /** Full journal contents, or null when the file does not exist. */
  readAll(journalPath: string, bound?: JournalHandle | null): string | null;
  /**
   * Atomically replace the checkpoint file. Throws on failure.
   *
   * `bound` is the retained authority for this transaction, carried in on the
   * same OPTIONAL trailing convention the journal methods use — so every existing
   * two-parameter fake keeps type-checking and keeps firing. The default seam
   * uses it for one thing: the pre-mutation gate, immediately before the
   * replacement (MH-06-R6-B2 / MH-06-R6-B3).
   */
  writeCheckpoint(checkpointPath: string, content: string, bound?: JournalHandle | null): void;
  /** Shrink the journal to `size` bytes. Throws on failure. */
  truncate(journalPath: string, size: number, bound?: JournalHandle | null): void;
  /**
   * ATOMICALLY take the cross-process lock. Truthy when this caller now holds it,
   * `false` when another holder has it. Throws only on a real IO fault (which
   * must fail the operation closed, not be read as "not held").
   *
   * The default primitive returns a `JournalLockGrant` — the identity of the
   * object it just created — because an identity sampled after the call returns
   * is the identity of whatever is there NOW, not of what was acquired
   * (MH-06-R6-B1).
   *
   * A bare `true` still type-checks, and it still works for the wrapper that
   * calls the default primitive and throws the returned grant away, because that
   * primitive ALSO published the identity out of band — to THIS call, for the
   * duration of THIS call (MH-06-R8-C1). What a bare `true` cannot do is stand
   * alone. An acquisition that neither returns a grant nor publishes one of its
   * own named no object, and the name it was given cannot be asked afterwards —
   * the answer would be whatever is there now, which is exactly the substitution
   * MH-06-R6-B1 turns on. Such an acquisition fails closed before any mutation,
   * and the object at that name is left alone rather than deleted
   * (MH-06-R7-NB1).
   *
   * Optional so existing `JournalIo` fakes keep type-checking; the default
   * implementation is used whenever a seam does not supply one.
   */
  acquireLock?(lockPath: string): boolean | JournalLockGrant;
  /** Release a lock this caller holds. Must not throw when it is already gone. */
  releaseLock?(lockPath: string): void;
}

/** Write every byte of `text`, looping over a short write. */
function writeAllSync(fd: number, text: string): void {
  const buf = Buffer.from(text, "utf8");
  let written = 0;
  while (written < buf.length) {
    written += fs.writeSync(fd, buf, written, buf.length - written);
  }
}

/** Read the whole file behind a descriptor, from absolute offset 0. */
function readAllSync(fd: number): string {
  const size = fs.fstatSync(fd).size;
  if (size === 0) return "";
  const buf = Buffer.allocUnsafe(size);
  let read = 0;
  while (read < size) {
    const n = fs.readSync(fd, buf, read, size - read, read);
    if (n <= 0) break;
    read += n;
  }
  return buf.subarray(0, read).toString("utf8");
}

export const defaultJournalIo: JournalIo = {
  appendLine(journalPath, text, bound) {
    // THE LAST PROOF, IN THE SYSCALL'S OWN FRAME (MH-06-R6-B2). Nothing — no seam
    // wrapper, no competing process scheduled in between — can occupy the gap
    // between this line and the write below.
    bound?.guard?.("immediately before the append syscall");
    // A retained handle is opened O_APPEND, so this write lands at the end of the
    // PHYSICAL file the lock names — a rename of the parent cannot redirect it.
    if (bound && bound.writable && bound.fd >= 0) {
      writeAllSync(bound.fd, text);
      fs.fsyncSync(bound.fd);
      return;
    }
    fs.mkdirSync(path.dirname(journalPath), { recursive: true });
    const fd = fs.openSync(journalPath, "a");
    try {
      fs.writeSync(fd, text, null, "utf8");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  },
  readAll(journalPath, bound) {
    if (bound && bound.fd >= 0) {
      try {
        return readAllSync(bound.fd);
      } catch {
        return null;
      }
    }
    try {
      return fs.readFileSync(journalPath, "utf8");
    } catch {
      return null;
    }
  },
  writeCheckpoint(checkpointPath, content, bound) {
    // The checkpoint is the durability claim made visible, and it need not live
    // beside the journal — so the domain that covers ITS parent is re-proved here,
    // in the frame that replaces it (MH-06-R6-B2 / MH-06-R6-B3).
    bound?.guard?.("immediately before the checkpoint replacement");
    atomicWrite(checkpointPath, content);
  },
  truncate(journalPath, size, bound) {
    // A truncation is destructive and irreversible; its gate is in this frame.
    bound?.guard?.("immediately before the truncation syscall");
    if (bound && bound.writable && bound.fd >= 0) {
      fs.ftruncateSync(bound.fd, size);
      return;
    }
    fs.truncateSync(journalPath, size);
  },
  // `mkdir` is the portable atomic test-and-set: it either creates the
  // directory or fails EEXIST, with no window in between. `open(O_CREAT|O_EXCL)`
  // has the same guarantee locally but is famously unreliable over NFS, and
  // Guild journals can live on a shared volume.
  acquireLock(lockPath) {
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    try {
      fs.mkdirSync(lockPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw err;
    }
    // IDENTITY IS PART OF THE ACQUISITION (MH-06-R6-B1). The directory that
    // exists at this instant exists BECAUSE the `mkdir` above created it, so it
    // is named here — with nothing between — rather than looked up later by
    // whoever wanted to know what was taken. The descriptor is retained too, so
    // the object survives as an OS reference and not only as a name.
    let fd: number | null = null;
    try {
      fd = fs.openSync(lockPath, "r");
    } catch {
      fd = null; // platforms that refuse to open a directory keep dev/inode only
    }
    const stat = fd !== null ? fstatOrNull(fd) : lstatOrNull(lockPath);
    if (stat === null || !stat.isDirectory()) {
      if (fd !== null) closeQuietly(fd);
      throw new Error(
        `journal lock at ${lockPath} could not be identified immediately after it was created — ` +
          "refusing to hold an exclusion this writer cannot name",
      );
    }
    return publishLockGrant({ path: lockPath, device: stat.dev, inode: stat.ino, fd });
  },
  releaseLock(lockPath) {
    try {
      fs.rmdirSync(lockPath);
    } catch {
      /* already released — releasing twice is not an error */
    }
  },
};

export interface JournalPaths {
  journal: string;
  checkpoint: string;
}

/**
 * Bounded so a symlink cycle cannot spin. No real journal path is 32 links deep,
 * and one that is has a defect of its own — it gets a deterministic answer here,
 * never a hang.
 */
const CANONICAL_PATH_MAX_LINK_HOPS = 32;

function realpathOrNull(target: string): string | null {
  try {
    // `.native` resolves symlinks AND returns the on-disk spelling, so a
    // case-variant name on a case-insensitive volume lands on one identity.
    return (fs.realpathSync.native ?? fs.realpathSync)(target);
  } catch {
    return null;
  }
}

function readlinkOrNull(target: string): string | null {
  try {
    return fs.readlinkSync(target);
  } catch {
    return null;
  }
}

/**
 * The single canonical name of a journal — the identity everything about that
 * journal is keyed to.
 *
 * One file can be named many ways: relative or absolute, with `.` / `..` / `//`
 * segments, through a symlinked directory, through a symlink to the file itself,
 * or (on a case-insensitive volume) with different case. Every one of those must
 * produce the SAME identity, or two writers holding "the" lock for one journal is
 * a legal state.
 *
 * The derivation is: resolve to absolute, then `realpath` the longest existing
 * prefix and re-attach the segments that do not exist yet. A dangling symlink is
 * followed by hand, because a symlink to a not-yet-created journal still names
 * that journal. The unresolved segments are plain names, so creating them later
 * cannot change the answer — the derivation is stable over time, which matters:
 * a lock identity that changed the moment the journal was created would partition
 * the first writer from every later one.
 *
 * Never throws and reads no clock; an unresolvable path degrades to
 * `path.resolve`, which is still deterministic.
 */
export function canonicalJournalPath(journalPath: string): string {
  let current = path.resolve(journalPath);
  for (let hop = 0; hop < CANONICAL_PATH_MAX_LINK_HOPS; hop += 1) {
    const real = realpathOrNull(current);
    if (real !== null) return real;

    const link = readlinkOrNull(current);
    if (link !== null) {
      // A dangling symlink: resolve its target relative to the link's directory.
      const next = path.resolve(path.dirname(current), link);
      if (next === current) return current; // self-referential link
      current = next;
      continue;
    }

    const parent = path.dirname(current);
    if (parent === current) return current; // reached the root
    return path.join(canonicalJournalPath(parent), path.basename(current));
  }
  return current;
}

/**
 * Why a journal has no single lock identity.
 *
 * `journal_identity_ambiguous` — the physical file has MORE THAN ONE name (hard
 * links). Every name canonicalizes to itself, so a path-keyed lock gives each one
 * its own exclusion and neither excludes the other. No portable primitive keys a
 * lock to `(device, inode)`: a lock beside the canonical path partitions the
 * moment the links live in different directories, and a machine-global lock root
 * stops working the moment the journal lives on a shared volume. There is no
 * correct single answer, so the honest one is to refuse — before any durable
 * claim — rather than to invent one.
 *
 * `journal_identity_unstable` — the canonical name does not hold still, or does
 * not name a lockable regular file: a parent symlink was repointed, a symlink
 * appeared at the canonical name, or the physical file behind it was replaced.
 * Binding write authority to something that moves is how an append lands in a
 * journal whose own lock is held by somebody else.
 */
export type JournalIdentityFailureCode = "journal_identity_ambiguous" | "journal_identity_unstable";

export interface JournalIdentityFailure {
  code: JournalIdentityFailureCode;
  message: string;
}

/**
 * The physical journal an operation is authorised over: one canonical name, one
 * lock derived from it, and the filesystem identity of the file behind it.
 *
 * `device`/`inode` are null when the journal does not exist yet — that is a legal
 * state (the first writer creates it), and the canonical name is stable across
 * creation because its unresolved tail is a plain name under a fully resolved
 * parent. `links` is the hard-link count that made the identity admissible.
 */
export interface JournalIdentity {
  path: string;
  lock: string;
  device: number | null;
  inode: number | null;
  links: number | null;
}

export type JournalIdentityResult =
  | { ok: true; identity: JournalIdentity; failure: null }
  | { ok: false; identity: null; failure: JournalIdentityFailure };

/** Thrown by `journalLockPath` when a journal has no single lock identity. */
export class JournalIdentityError extends Error {
  readonly code: JournalIdentityFailureCode;
  constructor(failure: JournalIdentityFailure) {
    super(failure.message);
    this.name = "JournalIdentityError";
    this.code = failure.code;
  }
}

function lstatOrNull(target: string): fs.Stats | null {
  try {
    return fs.lstatSync(target);
  } catch {
    return null;
  }
}

/**
 * Resolve the PHYSICAL journal an operation may lock and write, or say exactly
 * why it cannot be resolved. Never throws, reads no clock.
 *
 * Three things are established, in this order:
 *
 *   1. the canonical name is a FIXED POINT — canonicalizing it again lands on
 *      itself. A name that resolves further on the second pass is a name that
 *      moved between the two derivations, and locking it would be locking a
 *      guess;
 *   2. the canonical name is not a symlink and is a regular file (or does not
 *      exist yet) — a symlink at the canonical name is another indirection that
 *      can be repointed after the lock is taken;
 *   3. the physical file has exactly ONE name. `nlink > 1` is refused, because a
 *      path-keyed advisory lock cannot serialise two names for one inode and
 *      pretending otherwise is what let two writers both report durable success.
 *
 * `appendReceipt`, `repairTornTail` and a durable reconciliation repair all call
 * this BEFORE taking the lock and again UNDER it; the append calls it once more
 * before it reports success.
 */
export function resolveJournalIdentity(journalPath: string): JournalIdentityResult {
  const refuse = (code: JournalIdentityFailureCode, message: string): JournalIdentityResult => ({
    ok: false,
    identity: null,
    failure: { code, message },
  });

  const canonical = canonicalJournalPath(journalPath);
  if (canonicalJournalPath(canonical) !== canonical) {
    return refuse(
      "journal_identity_unstable",
      `journal path "${journalPath}" canonicalizes to "${canonical}", which itself resolves further — ` +
        "the name is moving and cannot be bound to a lock",
    );
  }

  const stat = lstatOrNull(canonical);
  if (stat === null) {
    // Not created yet. The unresolved tail is a plain name under a fully resolved
    // parent, so the identity a writer computes now is the identity every later
    // writer computes — creating the file cannot change the answer.
    return { ok: true, identity: { path: canonical, lock: `${canonical}.lock`, device: null, inode: null, links: null }, failure: null };
  }
  if (stat.isSymbolicLink()) {
    return refuse(
      "journal_identity_unstable",
      `a symlink appeared at the canonical journal name "${canonical}" after it was resolved`,
    );
  }
  if (!stat.isFile()) {
    return refuse(
      "journal_identity_unstable",
      `canonical journal name "${canonical}" does not name a regular file`,
    );
  }
  if (stat.nlink > 1) {
    return refuse(
      "journal_identity_ambiguous",
      `journal at "${canonical}" is one physical file with ${stat.nlink} names (hard links) — ` +
        "a path-keyed lock cannot serialise writers that name it differently, so this operation is refused " +
        "(remove the extra link, or give each producer its own journal)",
    );
  }
  return {
    ok: true,
    identity: { path: canonical, lock: `${canonical}.lock`, device: stat.dev, inode: stat.ino, links: stat.nlink },
    failure: null,
  };
}

/**
 * Compare the identity a lock was taken over against the identity the caller's
 * path resolves to NOW. Returns the drift, or null when they are the same file.
 *
 * A null `inode` on the LOCKED side means the journal did not exist when the lock
 * was taken, so any file that has since appeared at that canonical name appeared
 * under our exclusion and is ours. The reverse — a locked inode that is now gone
 * or different — means the file we were authorised over was replaced.
 *
 * Exported so the append path and the reconciliation repair path apply the SAME
 * test. Two copies of this rule would drift apart, and the one that drifted would
 * be the one holding a lock over the wrong file.
 */
export function journalIdentityDrift(locked: JournalIdentity, current: JournalIdentity): string | null {
  if (current.path !== locked.path) {
    return (
      `the journal path now resolves to "${current.path}" while the lock is held on "${locked.path}" — ` +
      "refusing to write to a destination this writer does not hold"
    );
  }
  if (locked.inode !== null && (current.inode !== locked.inode || current.device !== locked.device)) {
    return (
      `the journal at "${locked.path}" was replaced under the lock ` +
      `(device/inode ${locked.device}/${locked.inode} → ${current.device}/${current.inode})`
    );
  }
  return null;
}

/**
 * Where the append/repair transaction serialises — DERIVED from the journal, never
 * supplied by the caller.
 *
 * `JournalPaths` deliberately carries no `lock` field. Round 3 found that a
 * caller-selected lock path partitions serialisation: twelve processes alternating
 * two legal overrides for one journal duplicated a sequence, left the journal
 * `order_violation`, and returned nine `durable: true` successes. A journal has
 * exactly one lock because it has exactly one canonical name.
 *
 * THROWS `JournalIdentityError` when the journal has no single lock identity.
 * Round 4 called this function on two hard links to one inode and got two lock
 * paths back, then held both at once. A function that cannot give a correct answer
 * must not give a wrong one, so this one refuses instead of returning a lock that
 * excludes nobody. Workflow paths use the non-throwing `resolveJournalIdentity`
 * and turn the same refusal into a typed failure.
 */
export function journalLockPath(paths: JournalPaths): string {
  const resolved = resolveJournalIdentity(paths.journal);
  if (!resolved.ok) throw new JournalIdentityError(resolved.failure);
  return resolved.identity.lock;
}

/** How long a writer waits for a contended journal before failing closed. */
export const JOURNAL_LOCK_MAX_ATTEMPTS = 600;
export const JOURNAL_LOCK_WAIT_MS = 20;

export interface JournalLockOptions {
  lock_max_attempts?: number;
  lock_wait_ms?: number;
}

/**
 * Sleep synchronously without reading a clock into any output. `Atomics.wait`
 * on a never-signalled SharedArrayBuffer is the only portable synchronous sleep
 * in Node; busy-spinning would burn a core per contending writer.
 */
function sleepSync(ms: number): void {
  if (ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export type LockFailureCode = "journal_lock_unavailable" | "journal_lock_failed";

export interface LockFailure {
  code: LockFailureCode;
  message: string;
}

/**
 * What an acquisition attempt yielded: the object it created, or why it did not.
 *
 * The two states are exclusive BY TYPE. There is no "held, but unnamed" value to
 * fall through with, so no caller can reach a mutation holding a lock it cannot
 * identify — round 7 recorded exactly that as `grant: null` and treated it as a
 * successful acquisition (MH-06-R7-NB1).
 */
type JournalLockAcquisition =
  | { grant: JournalLockGrant; failure: null }
  | { grant: null; failure: LockFailure };

/** Let go of a grant nobody retained, so a descriptor cannot outlive its use. */
function discardLockGrant(grant: JournalLockGrant | null): void {
  if (grant && grant.fd !== null) closeQuietly(grant.fd);
}

function lockRefusal(code: LockFailureCode, message: string): JournalLockAcquisition {
  return { grant: null, failure: { code, message } };
}

/**
 * The `JournalLockGrant` a seam actually returned, or null when what came back is
 * not one.
 *
 * Nothing here touches the filesystem. The identity has to come OUT of the
 * acquiring primitive, so a claim that is missing or malformed is rejected rather
 * than completed from an `lstat` of the pathname — that lookup would name
 * whatever occupies the name now, which is the substitution itself.
 */
function asLockGrant(value: boolean | JournalLockGrant, lockPath: string): JournalLockGrant | null {
  if (typeof value !== "object" || value === null) return null;
  const claim = value as Partial<JournalLockGrant>;
  if (claim.path !== lockPath) return null;
  if (typeof claim.device !== "number" || !Number.isFinite(claim.device)) return null;
  if (typeof claim.inode !== "number" || !Number.isFinite(claim.inode)) return null;
  if (claim.fd !== null && (typeof claim.fd !== "number" || !Number.isInteger(claim.fd) || claim.fd < 0)) return null;
  return {
    path: claim.path,
    device: claim.device,
    inode: claim.inode,
    fd: typeof claim.fd === "number" ? claim.fd : null,
  };
}

/** Do two grants name the same object? */
function sameLockObject(a: JournalLockGrant, b: JournalLockGrant): boolean {
  return a === b || (a.path === b.path && a.device === b.device && a.inode === b.inode);
}

/**
 * Close a duplicate grant's OWN descriptor without ever closing the retained
 * one's. A wrapper that copies a grant carries the same fd NUMBER, and closing it
 * would hand the OS a descriptor this transaction is still using.
 */
function discardDuplicateGrant(candidate: JournalLockGrant | null, retained: JournalLockGrant): void {
  if (candidate === null || candidate === retained) return;
  if (candidate.fd !== null && candidate.fd !== retained.fd) closeQuietly(candidate.fd);
}

/**
 * Take the journal lock, retrying a BOUNDED number of times, and RETURN THE
 * IDENTITY OF WHAT WAS TAKEN.
 *
 * The identity is whatever the acquiring primitive produced — never a later
 * observation of the pathname, which is the substitution MH-06-R6-B1 exploited.
 * The default primitive's out-of-band publication is authoritative when there is
 * one, because it was written inside the frame that ran the `mkdir` with no seam
 * in between; a wrapper may pass that same grant back, or discard it, but it may
 * not contradict it — and it may not bequeath it. The publication belongs to the
 * ONE invocation that produced it, so an attempt that ends in a refusal takes its
 * grant with it instead of leaving it for the next attempt or the next call
 * entirely (MH-06-R8-C1). A seam that never called the default primitive is
 * believed about the object it returns, since it IS the primitive.
 *
 * An acquisition that reports success and produces neither is refused
 * (MH-06-R7-NB1). Round 7 recorded that case as an identity of `null` and let the
 * transaction run with the lock checks switched off; there is no honest identity
 * to record, so there is no acquisition to hand back.
 */
function acquireJournalLockHeld(
  lockPath: string,
  io: JournalIo,
  options: JournalLockOptions,
): JournalLockAcquisition {
  const acquire = io.acquireLock ?? defaultJournalIo.acquireLock!;
  const attempts = Math.max(1, options.lock_max_attempts ?? JOURNAL_LOCK_MAX_ATTEMPTS);
  const wait = Math.max(0, options.lock_wait_ms ?? JOURNAL_LOCK_WAIT_MS);

  for (let i = 0; i < attempts; i += 1) {
    // ONE INVOCATION, ONE WINDOW (MH-06-R8-C1). The primitive may hand its grant
    // out of band only to the call that ran it, and only until that call returns,
    // so no attempt can inherit the identity another attempt was given.
    const publication = openLockPublication(lockPath);
    let got: boolean | JournalLockGrant;
    try {
      got = acquire(lockPath);
    } catch (err) {
      // A real IO fault on the lock itself is a durability failure, not a
      // reason to proceed unguarded.
      discardLockGrant(closeLockPublication(publication));
      return lockRefusal(
        "journal_lock_failed",
        `journal lock could not be evaluated at ${lockPath}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    const published = closeLockPublication(publication);
    if (got) {
      const returned = asLockGrant(got, lockPath);
      if (published !== null) {
        if (returned !== null && !sameLockObject(returned, published)) {
          // The seam called the default primitive and then named a DIFFERENT
          // object. One of those two is not what this call holds, and there is no
          // way to tell which, so neither is adopted and the name is left alone.
          discardDuplicateGrant(returned, published);
          discardLockGrant(published);
          return lockRefusal(
            "journal_lock_failed",
            `the acquisition of the journal lock at ${lockPath} returned a lock object that is not the one its own ` +
              "primitive created for this call — refusing to hold an exclusion whose identity the acquisition disputes",
          );
        }
        discardDuplicateGrant(returned, published);
        return { grant: published, failure: null };
      }
      if (returned !== null) return { grant: returned, failure: null };
      // HELD, BUT UNNAMED (MH-06-R7-NB1). Round 7 carried this on as `grant: null`
      // and read it as "an injected seam, skip the lock checks": the append and
      // the checkpoint landed under a directory this writer never created, and
      // the release then deleted it by pathname. The pathname cannot be consulted
      // to recover what was taken — it answers with whatever is there now — so
      // the only sound move is to refuse and to touch nothing at that name.
      return lockRefusal(
        "journal_lock_failed",
        `the journal lock at ${lockPath} was reported as taken by an acquisition that named no lock object — ` +
          "refusing to mutate under an exclusion this writer cannot identify, and leaving that lock in place " +
          "rather than deleting an object it cannot recognise as its own",
      );
    }
    // A REFUSED ACQUISITION AUTHORISES NOTHING (MH-06-R8-C1). Round 8's wrapper
    // really did take the lock through the default primitive and then answered
    // `false`: the grant stayed published, and the next bare-`true` acquisition —
    // one retry later, or one whole call later — claimed it, mutated durably and
    // released a lock it never took. So the publication dies here with the call
    // that produced it. Only the DESCRIPTOR is let go: the object at that name is
    // the seam's own doing and is left exactly where it is, because deleting a
    // lock this writer cannot claim to hold is how two writers come to share one
    // journal.
    discardLockGrant(published);
    if (i < attempts - 1) sleepSync(wait);
  }
  return lockRefusal(
    "journal_lock_unavailable",
    `journal lock at ${lockPath} is held by another writer after ${attempts} attempts — ` +
      "refusing to append without exclusive access (remove the lock only after confirming no writer is live)",
  );
}

/**
 * Take the journal lock, retrying a BOUNDED number of times.
 *
 * Returns `null` when the lock is HELD by this caller, or the typed reason it
 * could not be taken. Never returns "probably fine": a caller that cannot prove
 * exclusive access must fail closed.
 *
 * This boolean-shaped entry point retains no identity, so it releases the grant's
 * descriptor immediately; `acquireJournalAuthority` is the path that HOLDS one.
 * It still requires the acquisition to HAVE produced one, because a caller told
 * "held" about an object nobody can name goes on to release it by pathname —
 * which is how a replacement holder's exclusion gets deleted (MH-06-R7-NB1).
 */
export function acquireJournalLock(
  lockPath: string,
  io: JournalIo = defaultJournalIo,
  options: JournalLockOptions = {},
): LockFailure | null {
  const held = acquireJournalLockHeld(lockPath, io, options);
  discardLockGrant(held.grant);
  return held.failure;
}

/** Release the journal lock. Never throws. */
export function releaseJournalLock(lockPath: string, io: JournalIo = defaultJournalIo): void {
  const release = io.releaseLock ?? defaultJournalIo.releaseLock!;
  // Nothing to drain here: a publication never outlives the acquisition call it
  // was made to, so no grant for this path can be sitting around waiting to be
  // inherited by — or cleaned up on behalf of — anybody else (MH-06-R8-C1).
  try {
    release(lockPath);
  } catch {
    /* releasing must never mask the outcome of the guarded transaction */
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Retained authority — the exclusion domain HELD, not merely checked
// ─────────────────────────────────────────────────────────────────────────────

function statOrNull(target: string): fs.Stats | null {
  try {
    return fs.statSync(target);
  } catch {
    return null;
  }
}

function fstatOrNull(fd: number): fs.Stats | null {
  try {
    return fs.fstatSync(fd);
  } catch {
    return null;
  }
}

function closeQuietly(fd: number): void {
  try {
    fs.closeSync(fd);
  } catch {
    /* a descriptor that cannot be closed is already unusable */
  }
}

/** What the transaction is going to do to the journal it pins. */
export type JournalAccess = "append" | "truncate" | "read";

/**
 * `a+` is mandatory for the append path: O_APPEND makes every write land at the
 * end of the PHYSICAL file, so two writers can never overwrite each other's
 * bytes even if the advisory lock is broken by hand.
 */
const JOURNAL_ACCESS_FLAGS: Record<JournalAccess, string> = {
  append: "a+",
  truncate: "r+",
  read: "r",
};

export type JournalAuthorityFailureCode = JournalIdentityFailureCode | LockFailureCode;

export interface JournalAuthorityFailure {
  code: JournalAuthorityFailureCode;
  message: string;
}

/**
 * Exclusive, physically bound authority over one journal, held from acquisition
 * to release.
 *
 * Round 5 established the identity under the lock and then performed every
 * mutation through the caller's pathname, which is a name somebody else can
 * repoint. This object is the answer: it PINS the journal with a descriptor,
 * remembers the identity of the lock object the acquisition itself produced, of
 * the directory holding both, and of the checkpoint's own parent when that is
 * somewhere else, and offers one predicate — `verify` — that must be re-proved
 * before every mutation and before any durable or clean-close claim.
 *
 * `verify` is ALSO carried into the IO seam by `bind`, as `JournalHandle.guard`,
 * so the final proof runs in the frame that performs the syscall instead of one
 * call earlier (MH-06-R6-B2). Both gates are kept on purpose: the caller's gate
 * fixes the ORDER of refusals (identity denial outranks `repair_not_permitted`)
 * and covers seams that ignore the binding, while the seam's gate closes the
 * interval the caller cannot occupy.
 */
export interface RetainedJournalAuthority {
  /** The physical journal and the lock derived from it. */
  readonly identity: JournalIdentity;
  /** The pinned descriptor, or null while the journal does not exist yet. */
  readonly handle: JournalHandle | null;
  /**
   * An IO seam whose journal reads and writes carry the retained handle. A fake
   * that ignores the extra argument behaves exactly as it did before.
   */
  bind(io: JournalIo): JournalIo;
  /**
   * Re-prove the binding. Returns the typed loss, or null while authority is
   * still held. `stage` names the mutation the caller was about to perform, so a
   * failure says WHICH boundary refused.
   */
  verify(stage: string): JournalIdentityFailure | null;
  /**
   * Pin a journal that the first append has just created, then `verify`. A
   * journal that still does not exist is not an error — the append seam may be a
   * fake — and the append verification catches that on its own.
   */
  adopt(stage: string): JournalIdentityFailure | null;
  /** Close the handle, and release the lock ONLY if it is still the one held. */
  release(): void;
}

export type JournalAuthorityResult =
  | { ok: true; authority: RetainedJournalAuthority; identity: JournalIdentity; failure: null }
  | { ok: false; authority: null; identity: JournalIdentity | null; failure: JournalAuthorityFailure };

/**
 * Resolve the physical journal, take its lock, and PIN both for the duration of
 * the transaction. Never throws.
 *
 * The order matters and is the whole point: identity is resolved before the lock
 * (a lock is only exclusive over a resource it names uniquely), the lock is taken
 * AND NAMES ITSELF as it is taken, and only then is the physical file opened and
 * the rest of the exclusion domain recorded — so everything the caller does
 * afterwards is measured against what it actually holds rather than against what
 * a pathname currently means.
 *
 * `checkpointPath` is optional because not every transaction writes one: an
 * append and a durable repair do, a torn-tail repair does not. When it is given
 * and its parent is not the journal's, that directory joins the domain
 * (MH-06-R6-B3).
 *
 * On failure the lock is released before returning — unless the object at that
 * name is no longer the one this call created, in which case it is left alone —
 * so a refusal never wedges the journal for the next writer and never deletes a
 * stranger's exclusion.
 */
export function acquireJournalAuthority(
  journalPath: string,
  io: JournalIo = defaultJournalIo,
  lockOptions: JournalLockOptions = {},
  access: JournalAccess = "read",
  checkpointPath: string | null = null,
): JournalAuthorityResult {
  const resolved = resolveJournalIdentity(journalPath);
  if (!resolved.ok) return { ok: false, authority: null, identity: null, failure: resolved.failure };
  const identity = resolved.identity;

  const acquisition = acquireJournalLockHeld(identity.lock, io, lockOptions);
  if (acquisition.failure !== null) return { ok: false, authority: null, identity, failure: acquisition.failure };

  // The exclusion domain. The lock is the object the ACQUISITION named — round 6
  // sampled the pathname afterwards and adopted whatever replacement was sitting
  // there (MH-06-R6-B1). Reaching this line means such an object exists: an
  // acquisition that named none is a refusal above, not a grant of `null` that
  // silently turns the lock checks off (MH-06-R7-NB1).
  const grant: JournalLockGrant = acquisition.grant;
  const journalParent = path.dirname(identity.path);
  const parentStat = statOrNull(journalParent);
  const parentDevice = parentStat !== null ? parentStat.dev : null;
  const parentInode = parentStat !== null ? parentStat.ino : null;

  // THE CHECKPOINT'S OWN PARENT (MH-06-R6-B3). An append and a durable repair both
  // replace a checkpoint FILE, and nothing requires it to sit beside the journal.
  // Round 6 pinned only the journal's parent, so a caller that put its checkpoint
  // elsewhere could have that directory replaced and still be told the repair was
  // written, re-read and verified. When the checkpoint parent differs, it is held
  // in its own right — by descriptor where the platform allows one, and by
  // device/inode everywhere.
  //
  // The directory to hold is the one the WRITE lands in: `atomicWrite` creates a
  // temp file in `dirname(checkpointPath)` and `rename(2)`s it onto the name, so
  // it is the link's own directory that receives the bytes — a symlink AT the
  // checkpoint name is replaced, never followed. Canonicalizing the whole path
  // instead would pin a symlink TARGET's parent and hold the wrong directory.
  const checkpointParentPath = checkpointPath === null ? null : canonicalJournalPath(path.dirname(checkpointPath));
  const checkpointCanonical =
    checkpointParentPath === null || checkpointPath === null
      ? null
      : path.join(checkpointParentPath, path.basename(checkpointPath));
  const checkpointParent =
    checkpointParentPath === null || checkpointParentPath === journalParent ? null : checkpointParentPath;
  let checkpointParentPin: { device: number; inode: number; fd: number | null } | null = null;

  let handle: JournalHandle | null = null;
  let released = false;

  const unstable = (message: string): JournalIdentityFailure => ({ code: "journal_identity_unstable", message });
  const ambiguous = (message: string): JournalIdentityFailure => ({ code: "journal_identity_ambiguous", message });

  /** Pin the physical journal, if it exists yet. */
  const pin = (): JournalIdentityFailure | null => {
    const present = lstatOrNull(identity.path);
    if (present === null) return null; // the first writer creates it; nothing to pin
    if (present.isSymbolicLink() || !present.isFile()) {
      return unstable(`canonical journal name "${identity.path}" no longer names a regular file`);
    }
    let fd: number | null = null;
    let writable = false;
    try {
      fd = fs.openSync(identity.path, JOURNAL_ACCESS_FLAGS[access]);
      writable = access !== "read";
    } catch {
      fd = null;
    }
    if (fd === null) {
      // Pinning is about IDENTITY, not permission. A journal this caller may not
      // write is still pinned read-only, so the write fails with its own errno
      // (`journal_append_failed` / `repair_failed`) instead of being reported as
      // an unstable name.
      try {
        fd = fs.openSync(identity.path, "r");
        writable = false;
      } catch (err) {
        return unstable(
          `the journal at "${identity.path}" could not be opened for ${access}: ` +
            `${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    const st = fstatOrNull(fd);
    if (st === null || st.dev !== present.dev || st.ino !== present.ino) {
      closeQuietly(fd);
      return unstable(`the journal at "${identity.path}" was replaced while it was being opened`);
    }
    if (st.nlink > 1) {
      closeQuietly(fd);
      return ambiguous(
        `journal at "${identity.path}" is one physical file with ${st.nlink} names (hard links) — ` +
          "a path-keyed lock cannot serialise writers that name it differently, so this operation is refused",
      );
    }
    handle = { path: identity.path, fd, device: st.dev, inode: st.ino, writable };
    return null;
  };

  /**
   * Pin the checkpoint's own parent, once it exists. A directory that is not
   * there yet is not an error — `atomicWrite` creates it — and the first `verify`
   * that sees it adopts it, exactly as the journal's own pin is adopted after the
   * first append creates the file.
   */
  const pinCheckpointParent = (): void => {
    if (checkpointParent === null || checkpointParentPin !== null) return;
    let fd: number | null = null;
    try {
      fd = fs.openSync(checkpointParent, "r");
    } catch {
      fd = null; // platforms that refuse to open a directory keep dev/inode only
    }
    const st = fd !== null ? fstatOrNull(fd) : statOrNull(checkpointParent);
    if (st === null || !st.isDirectory()) {
      if (fd !== null) closeQuietly(fd);
      return;
    }
    checkpointParentPin = { device: st.dev, inode: st.ino, fd };
  };

  const verify = (stage: string): JournalIdentityFailure | null => {
    // 1. The descriptor still names the file it pinned, and that file still has
    //    exactly ONE name. This is the link-count race, caught by the handle
    //    itself rather than by re-reading a pathname.
    if (handle !== null) {
      const st = fstatOrNull(handle.fd);
      if (st === null) {
        return unstable(`the retained handle on "${identity.path}" can no longer be inspected ${stage}`);
      }
      if (st.dev !== handle.device || st.ino !== handle.inode) {
        return unstable(`the retained handle on "${identity.path}" no longer names the locked file ${stage}`);
      }
      if (st.nlink > 1) {
        return ambiguous(
          `the journal this writer holds gained a second name (${st.nlink} hard links) ${stage} — ` +
            "a path-keyed lock cannot serialise writers that name it differently, so this operation is refused " +
            "(remove the extra link, or give each producer its own journal)",
        );
      }
      if (st.nlink < 1) {
        return unstable(`the journal this writer holds was unlinked ${stage} — its canonical name is gone`);
      }
    }

    // 2. The canonical name still resolves to the file the handle pins.
    const named = lstatOrNull(identity.path);
    if (handle !== null) {
      if (named === null) return unstable(`canonical journal name "${identity.path}" disappeared ${stage}`);
      if (named.isSymbolicLink() || !named.isFile()) {
        return unstable(`canonical journal name "${identity.path}" no longer names a regular file ${stage}`);
      }
      if (named.dev !== handle.device || named.ino !== handle.inode) {
        return unstable(
          `canonical journal name "${identity.path}" now names a different physical file ${stage} ` +
            `(device/inode ${handle.device}/${handle.inode} → ${named.dev}/${named.ino})`,
        );
      }
    } else if (named !== null) {
      if (named.isSymbolicLink() || !named.isFile()) {
        return unstable(`canonical journal name "${identity.path}" no longer names a regular file ${stage}`);
      }
      if (named.nlink > 1) {
        return ambiguous(
          `the journal at "${identity.path}" has ${named.nlink} names ${stage} — ` +
            "a path-keyed lock cannot serialise writers that name it differently, so this operation is refused",
        );
      }
    }

    // 3. The directory holding the journal AND its lock is the same directory.
    //    A renamed canonical parent carries the acquired lock away with it, which
    //    is invisible to any test that only looks at the journal.
    if (parentInode !== null && parentDevice !== null) {
      const parentNow = statOrNull(path.dirname(identity.path));
      if (parentNow === null || parentNow.dev !== parentDevice || parentNow.ino !== parentInode) {
        return unstable(
          `the directory holding "${identity.path}" and its lock was replaced ${stage} — ` +
            "this writer's exclusion moved with the old directory and no longer covers this path",
        );
      }
    }

    // 4. The lock at the canonical name is still the EXACT object the acquisition
    //    created — compared against the identity that acquisition produced, not
    //    against a stat taken after it returned. This check is UNCONDITIONAL:
    //    round 7 skipped it whenever the acquisition supplied no identity, which
    //    made "supply no identity" the way past it (MH-06-R7-NB1).
    if (grant.fd !== null) {
      const heldLock = fstatOrNull(grant.fd);
      if (heldLock === null || heldLock.dev !== grant.device || heldLock.ino !== grant.inode) {
        return unstable(
          `the lock object this writer acquired at "${identity.lock}" can no longer be inspected ${stage}`,
        );
      }
    }
    const lockNow = lstatOrNull(identity.lock);
    if (lockNow === null || !lockNow.isDirectory() || lockNow.dev !== grant.device || lockNow.ino !== grant.inode) {
      return unstable(
        `the lock this writer acquired is no longer the lock at "${identity.lock}" ${stage} — ` +
          "another holder now owns that exclusion, so this operation is refused",
      );
    }

    // 5. The caller's own spelling still means this journal. A repointed parent
    //    symlink changes nothing physical, but it does mean the caller is asking
    //    about a different destination than the one being written.
    const current = resolveJournalIdentity(journalPath);
    if (!current.ok) return current.failure;
    const drift = journalIdentityDrift(identity, current.identity);
    if (drift) return unstable(`${drift} (${stage})`);

    // 6. The CHECKPOINT this transaction may replace. Its parent is pinned when
    //    it is not the one step 3 already covers — nothing else in this domain
    //    says anything about a directory somewhere else, and a repair that loses
    //    it writes durable state where it holds nothing (MH-06-R6-B3). Its
    //    canonical name is checked either way: a checkpoint reached through a
    //    symlink can be repointed OUT of a covered directory without any physical
    //    identity here changing at all.
    if (checkpointPath !== null) {
      pinCheckpointParent();
      const pinned = checkpointParentPin;
      if (checkpointParent !== null && pinned !== null) {
        if (pinned.fd !== null) {
          const heldDir = fstatOrNull(pinned.fd);
          if (heldDir === null || heldDir.dev !== pinned.device || heldDir.ino !== pinned.inode) {
            return unstable(
              `the directory holding the checkpoint "${checkpointCanonical}" can no longer be inspected ${stage}`,
            );
          }
        }
        const parentNow = statOrNull(checkpointParent);
        if (parentNow === null || parentNow.dev !== pinned.device || parentNow.ino !== pinned.inode) {
          return unstable(
            `the directory holding the checkpoint "${checkpointCanonical}" was replaced ${stage} — ` +
              "this writer's exclusion does not cover the checkpoint it was about to write",
          );
        }
      }
      const parentNamedNow = canonicalJournalPath(path.dirname(checkpointPath));
      if (parentNamedNow !== checkpointParentPath) {
        return unstable(
          `the checkpoint "${checkpointPath}" now resolves into "${parentNamedNow}" rather than ` +
            `"${checkpointParentPath}" ${stage} — this writer holds the directory it was granted, not that one`,
        );
      }
    }

    return null;
  };

  const release = (): void => {
    // Idempotent: closing a descriptor twice can close a NUMBER the OS has since
    // handed to somebody else's file, which is a data-loss bug wearing a cleanup
    // costume. A second call is a no-op, not a second close.
    if (released) return;
    released = true;
    if (handle !== null) {
      closeQuietly(handle.fd);
      handle = null;
    }
    const pinnedCheckpointParent = checkpointParentPin;
    if (pinnedCheckpointParent !== null && pinnedCheckpointParent.fd !== null) {
      closeQuietly(pinnedCheckpointParent.fd);
      checkpointParentPin = { ...pinnedCheckpointParent, fd: null };
    }
    // There is no "release whatever is at that name" branch left. An authority
    // only exists when its acquisition named the lock, so the release always has
    // something to compare against, and an unidentifiable acquisition never gets
    // this far to delete a stranger's directory by pathname (MH-06-R7-NB1).
    const lockNow = lstatOrNull(identity.lock);
    const stillOurs =
      lockNow !== null && lockNow.isDirectory() && lockNow.dev === grant.device && lockNow.ino === grant.inode;
    discardLockGrant(grant);
    if (stillOurs) {
      releaseJournalLock(identity.lock, io);
      return;
    }
    // The directory at that name is SOMEBODY ELSE'S exclusion — round 5 deleted it
    // by pathname and stranded its own, and round 6 could not even tell the
    // difference because it had adopted the replacement as its own identity.
    // Leaking a lock wedges this journal until an operator clears it; deleting a
    // stranger's hands two writers one journal. Leak.
  };

  const failClosed = (failure: JournalIdentityFailure): JournalAuthorityResult => {
    release();
    return { ok: false, authority: null, identity, failure };
  };

  const pinned = pin();
  if (pinned) return failClosed(pinned);

  // The caller's path may mean something else now than it did before the wait, and
  // the file may have been replaced while this writer queued for the lock.
  const held = verify("when the lock was taken");
  if (held) return failClosed(held);

  const authority: RetainedJournalAuthority = {
    identity,
    get handle() {
      return handle;
    },
    bind(target: JournalIo): JournalIo {
      /**
       * The gate the innermost seam runs in its own frame. A refusal here is a
       * refusal BEFORE the syscall, which is the only kind that counts: round 6
       * proved the domain one call earlier and the review simply stood in the
       * gap (MH-06-R6-B2).
       */
      const gate = (stage: string): void => {
        const failure = verify(stage);
        if (failure) throw new JournalAuthorityDetachedError(failure);
      };
      // `handle` is read at CALL time, not bind time: `adopt` can install one
      // half-way through the transaction, and every later read must use it. When
      // there is nothing to pin yet — the first append CREATES the journal — the
      // binding still carries the gate, so that mutation is gated too.
      const forPath = (p: string): JournalHandle | null => {
        if (p !== identity.path) return null;
        if (handle !== null) return { ...handle, guard: gate };
        return { path: identity.path, fd: UNPINNED_FD, device: -1, inode: -1, writable: false, guard: gate };
      };
      const checkpointBinding: JournalHandle = {
        path: checkpointCanonical ?? identity.path,
        fd: UNPINNED_FD,
        device: -1,
        inode: -1,
        writable: false,
        guard: gate,
      };
      return {
        ...target,
        readAll: (p: string) => target.readAll(p, forPath(p)),
        appendLine: (p: string, text: string) => target.appendLine(p, text, forPath(p)),
        truncate: (p: string, size: number) => target.truncate(p, size, forPath(p)),
        writeCheckpoint: (p: string, content: string) => target.writeCheckpoint(p, content, checkpointBinding),
      };
    },
    verify,
    adopt(stage: string): JournalIdentityFailure | null {
      if (handle === null) {
        const opened = pin();
        if (opened) return opened;
      }
      return verify(stage);
    },
    release,
  };
  return { ok: true, authority, identity, failure: null };
}

