#!/usr/bin/env -S npx tsx
/**
 * wiki-write.ts — write one wiki page through the journaled wiki write operation.
 *
 * Ingest and the lead write every non-decision page with this CLI; a direct
 * Write/Edit under .guild/wiki/ is denied on a layout 3 root. The draft is a
 * Markdown file (frontmatter + body) the caller prepared in scratch.
 *
 *   wiki-write <draft.md> --category <c> --path <wiki-rel.md> --approved-by <who> --reason <text>
 *              (--new | --expect <sha256>) [--run <run-id>] [--op <op-id>] [--cwd <dir>]
 *   wiki-write --recover --run <run-id> [--cwd <dir>]
 *
 * Prints the result as JSON. Exit 0 on a written page or a clean recovery; 1 otherwise.
 * Undo a write with `wiki-revert <op_id> --run <run-id>`.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { recoverWikiWrites, writeWikiPage } from "../src/domains/knowledge";
import { createGuildStorage, parseFrontmatter, splitFrontmatter } from "../src/domains/state";

interface Args {
  draft: string | null;
  category: string | null;
  rel: string | null;
  approvedBy: string | null;
  reason: string;
  expect: string | null | undefined;
  runId: string | null;
  opId: string | null;
  recover: boolean;
  cwd: string;
}

export function parseArgs(argv: readonly string[]): Args {
  const out: Args = {
    draft: null,
    category: null,
    rel: null,
    approvedBy: null,
    reason: "",
    expect: undefined,
    runId: null,
    opId: null,
    recover: false,
    cwd: process.env["GUILD_CWD"] ?? process.cwd(),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const next = (): string | null => argv[++i] ?? null;
    if (a === "--category") out.category = next();
    else if (a === "--path") out.rel = next();
    else if (a === "--approved-by") out.approvedBy = next();
    else if (a === "--reason") out.reason = next() ?? "";
    else if (a === "--expect") out.expect = next();
    else if (a === "--new") out.expect = null;
    else if (a === "--run") out.runId = next();
    else if (a === "--op") out.opId = next();
    else if (a === "--cwd") out.cwd = next() ?? out.cwd;
    else if (a === "--recover") out.recover = true;
    else if (!a.startsWith("-") && out.draft === null) out.draft = a;
  }
  return out;
}

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

const USAGE =
  "usage: wiki-write <draft.md> --category <c> --path <wiki-rel.md> --approved-by <who> --reason <text> (--new | --expect <sha256>) [--run <id>] [--op <id>] [--cwd <dir>]\n" +
  "       wiki-write --recover --run <run-id> [--cwd <dir>]\n";

export function runWikiWriteCli(argv: string[] = process.argv.slice(2)): number {
  const args = parseArgs(argv);
  const cwd = path.resolve(args.cwd);
  const storage = createGuildStorage(cwd);
  if (args.recover) {
    if (!args.runId) {
      process.stderr.write(`[wiki-write] --recover needs --run\n${USAGE}`);
      return 1;
    }
    const r = recoverWikiWrites(args.runId, { storage });
    process.stdout.write(JSON.stringify(r) + "\n");
    return r.conflicts.length === 0 ? 0 : 1;
  }
  if (!args.draft || !args.category || !args.rel || !args.approvedBy || args.expect === undefined) {
    process.stderr.write(`[wiki-write] missing argument\n${USAGE}`);
    return 1;
  }
  const scope = storage.project ?? storage.workspace;
  if (!scope) {
    process.stderr.write("[wiki-write] this root owns no wiki\n");
    return 1;
  }
  const text = fs.readFileSync(path.resolve(cwd, args.draft), "utf8");
  const split = splitFrontmatter(text);
  const frontmatter = split.frontmatter === null ? {} : (parseFrontmatter(text) ?? null);
  if (frontmatter === null) {
    process.stderr.write("[wiki-write] the draft's frontmatter does not parse to a mapping\n");
    return 1;
  }
  const runId = args.runId ?? `run-${stamp()}-wiki-write`;
  const runDir = scope.runRecord(runId);
  fs.mkdirSync(runDir, { recursive: true });
  const result = writeWikiPage({
    storage,
    run_id: runId,
    runDir,
    category: args.category,
    rel: args.rel,
    frontmatter,
    body: split.body,
    expected_sha256: args.expect,
    approval: { by: args.approvedBy, reason: args.reason },
    ...(args.opId ? { op_id: args.opId } : {}),
  });
  process.stdout.write(JSON.stringify({ ...result, run_id: runId }) + "\n");
  return result.ok ? 0 : 1;
}

if (require.main === module) {
  process.exit(runWikiWriteCli());
}
