/**
 * wiki-write.ts — the one journaled wiki write, for every page category.
 *
 * Harvest renders decision pages; ingest, decision capture and the lead write
 * every other category. All of them use this operation, which applies the
 * protocol harvest uses for decision pages:
 *
 *   1. take the page lock (`harvestCasLockDir`, the same lock harvest takes),
 *   2. screen the content (injection probe, recall tag) and check the page on
 *      disk still has the digest the caller read,
 *   3. record the approval and the full inverse (the bytes being replaced, or
 *      that the page is new) in the run's harvest journal,
 *   4. only then write the page: the scrubbing writer fills a staging file in
 *      the same filesystem and the staging file is renamed onto the page,
 *   5. mark the journal entry `reported`.
 *
 * A process that dies between 3 and 5 leaves a `planned` entry. `recoverWikiWrites`
 * finishes it by comparing digests: the page carries the new bytes (completed) or
 * still the old ones (discarded). `revertHarvest` restores any completed write
 * from the recorded inverse, whatever its category.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { resolveRunDir, sanitizeForInjection } from "../security";
import { createGuildStorage, withStableLock, type GuildStorage } from "../state";
import {
  assertThisCwdWiki,
  harvestCasLockDir,
  HarvestRefusal,
  scrubbedWikiWriter,
  assertScrubbedWriter,
} from "./harvest";
import {
  newOpId,
  readHarvestJournal,
  readInverse,
  recordInverse,
  sha256,
  upsertOp,
  type HarvestOp,
} from "./harvest-journal";
import { containsRecallTag } from "./recall-protect";
import { renderWikiPage } from "./wiki-render";

/** Points at which a test stops the process. Production passes none. */
export interface WikiWriteFaults {
  /** After the journal entry and inverse exist, before the staging file is written. */
  beforeWrite?: () => void;
  /** After the staging file is complete, before it is renamed onto the page. */
  beforeRename?: () => void;
  /** After the rename, before the journal entry is marked done. */
  afterRename?: () => void;
}

export interface WikiWriteInput {
  storage?: GuildStorage;
  cwd?: string;
  run_id: string;
  /** The run record directory; defaults to the run under this root. */
  runDir?: string;
  /** The page category: decisions, standards, concepts, entities, context, glossary, index, log, ... */
  category: string;
  /** Wiki-relative page path, e.g. `standards/naming.md`. */
  rel: string;
  frontmatter: Record<string, unknown>;
  body: string;
  /** sha256 of the page the caller read; null when the page must not exist yet. */
  expected_sha256: string | null;
  approval: { by: string; reason: string; at?: string };
  op_id?: string;
  faults?: WikiWriteFaults;
}

export type WikiWriteRefusal = "scope" | "injection" | "cas" | "secrets" | "invalid";

export interface WikiWriteResult {
  ok: boolean;
  op_id: string;
  /** Absolute page path. */
  path: string;
  /** sha256 of the bytes on disk after the write. */
  sha256?: string;
  refused?: WikiWriteRefusal;
  detail?: string;
}

/** Where a page's bytes are staged before the rename: beside the wiki, same filesystem, never indexed. */
export function wikiWriteStagingPath(wikiRoot: string, opId: string): string {
  return path.join(path.dirname(wikiRoot), ".wiki-write-staging", `${opId}.md`);
}

function readOrNull(p: string): string | null {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return null;
  }
}

function scopeWikiRoot(storage: GuildStorage): string {
  const scope = storage.project ?? storage.workspace;
  if (!scope) throw new HarvestRefusal("this root owns no wiki", "scope");
  return scope.knowledge();
}

const OP_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/** Write one wiki page through the journaled operation. Never throws for a refused write. */
export function writeWikiPage(input: WikiWriteInput): WikiWriteResult {
  const storage = input.storage ?? createGuildStorage(input.cwd ?? process.cwd());
  const storeOpts = { storage };
  const opId = input.op_id ?? newOpId(input.rel);
  const wikiRoot = scopeWikiRoot(storage);
  const abs = path.resolve(wikiRoot, input.rel);
  const fail = (refused: WikiWriteRefusal, detail: string): WikiWriteResult => ({ ok: false, op_id: opId, path: abs, refused, detail });

  if (!OP_ID_RE.test(opId)) return fail("invalid", `op id '${opId}' is not a safe file name`);
  if (typeof input.category !== "string" || input.category.trim() === "") return fail("invalid", "a page category is required");
  if (!abs.endsWith(".md")) return fail("invalid", `'${input.rel}' is not a Markdown page`);
  if (typeof input.approval?.by !== "string" || input.approval.by.trim() === "") return fail("invalid", "the write needs a recorded approver");
  try {
    assertThisCwdWiki(storage, abs);
  } catch (err) {
    return fail("scope", (err as Error).message);
  }

  const content = renderWikiPage(input.frontmatter, input.body);
  const probe = sanitizeForInjection(content);
  if (probe.result === "flagged") return fail("injection", `directive language in the page (${probe.matchedPatterns.join(", ")})`);
  if (containsRecallTag(content)) return fail("injection", "the page spells the <guild:recall> wrapper tag");

  const runDir = input.runDir ?? resolveRunDir(storage.activeRoot, input.run_id);
  const approval: NonNullable<HarvestOp["approval"]> = {
    by: input.approval.by,
    reason: input.approval.reason,
    at: input.approval.at ?? new Date().toISOString(),
  };
  const writer = assertScrubbedWriter(scrubbedWikiWriter);

  return withStableLock(harvestCasLockDir(storage, abs), (): WikiWriteResult => {
    const before = readOrNull(abs);
    const beforeSha = before === null ? null : sha256(before);
    if (beforeSha !== input.expected_sha256) {
      return fail("cas", `the page on disk is ${beforeSha ?? "absent"}, the caller read ${input.expected_sha256 ?? "absent"}`);
    }
    const afterSha = sha256(content);
    // Inverse first, then the journal entry that points at it: a planned entry
    // always has the bytes recovery and revert need.
    recordInverse(
      input.run_id,
      {
        op_id: opId,
        files: [{ path: abs, before, ...(before === null ? {} : { before_sha256: beforeSha as string }), after_sha256: afterSha }],
      },
      storeOpts,
    );
    const op: HarvestOp = {
      op_id: opId,
      trigger: "manual",
      kind: "wiki_write",
      category: input.category,
      wiki_path: abs,
      before_hash: beforeSha ?? "",
      after_hash: afterSha,
      approval,
      status: "planned",
    };
    upsertOp(input.run_id, op, storeOpts);

    input.faults?.beforeWrite?.();
    const staging = wikiWriteStagingPath(wikiRoot, opId);
    storage.ensureDir(path.dirname(staging));
    const wrote = writer(staging, content, { runDir, runId: input.run_id });
    if (!wrote.written || readOrNull(staging) !== content) {
      fs.rmSync(staging, { force: true });
      upsertOp(input.run_id, { ...op, status: "refused", refuse_reason: "secrets" }, storeOpts);
      return fail("secrets", wrote.blocked ? "the secret scrub refused the page" : "the staged page did not land as rendered");
    }
    input.faults?.beforeRename?.();
    storage.ensureDir(path.dirname(abs));
    fs.renameSync(staging, abs);
    input.faults?.afterRename?.();
    upsertOp(input.run_id, { ...op, status: "reported" }, storeOpts);
    return { ok: true, op_id: opId, path: abs, sha256: afterSha };
  });
}

export interface WikiWriteRecovery {
  /** The page carries the new bytes: the entry is marked reported. */
  completed: string[];
  /** The page still carries the old bytes: the entry is closed as failed. */
  discarded: string[];
  /** The page carries neither: left planned for the operator. */
  conflicts: Array<{ op_id: string; path: string }>;
}

/**
 * Finish every interrupted wiki write of one run. Safe to repeat. Each entry is
 * decided under its page lock, by comparing the page's digest with the inverse.
 */
export function recoverWikiWrites(runId: string, opts: { storage?: GuildStorage; cwd?: string } = {}): WikiWriteRecovery {
  const storage = opts.storage ?? createGuildStorage(opts.cwd ?? process.cwd());
  const storeOpts = { storage };
  const out: WikiWriteRecovery = { completed: [], discarded: [], conflicts: [] };
  const wikiRoot = scopeWikiRoot(storage);
  for (const op of readHarvestJournal(runId, storeOpts).ops) {
    if (op.kind !== "wiki_write" || op.status !== "planned" || op.wiki_path === undefined) continue;
    const page = op.wiki_path;
    withStableLock(harvestCasLockDir(storage, page), () => {
      fs.rmSync(wikiWriteStagingPath(wikiRoot, op.op_id), { force: true });
      const file = readInverse(runId, op.op_id, storeOpts)?.files.find((f) => f.path === page);
      const current = readOrNull(page);
      const currentSha = current === null ? null : sha256(current);
      if (file !== undefined && currentSha !== null && currentSha === file.after_sha256) {
        upsertOp(runId, { ...op, status: "reported" }, storeOpts);
        out.completed.push(op.op_id);
      } else if (file !== undefined && (file.before === null ? current === null : currentSha === file.before_sha256)) {
        upsertOp(runId, { ...op, status: "failed" }, storeOpts);
        out.discarded.push(op.op_id);
      } else {
        out.conflicts.push({ op_id: op.op_id, path: page });
      }
    });
  }
  return out;
}
