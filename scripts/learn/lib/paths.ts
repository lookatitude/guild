/**
 * learn/lib/paths.ts
 *
 * Repo-root resolution with worktree-redirect safety.
 *
 * Per codebase-understanding.md §"Refresh/staleness":
 *   "Worktree-redirect safety: always write to the main repo root, never an
 *    ephemeral worktree."
 *
 * The 4 frozen artifacts live under .guild/ ONLY — never the external
 * plugin's dotfolder (which would re-introduce a runtime dependency).
 */

import * as fs from "fs";
import * as path from "path";
import { execFileSync } from "child_process";
import { durableGuildDir } from "../../../src/domains/state/storage/ensure-storage-layout";
import { indexesAreOffTree, knowledgeIndexesDir, legacyIndexesDir, knowledgeIndexReadPath } from "../../../src/domains/state";
import { canonicalizeRealPath, isWithin } from "../../../src/domains/kernel";
import {
  computeSourceBasis,
  probeWorktree,
  readContainedFile,
  resolveSourceWorktreeRoot,
  type SourceBasis,
} from "../../../src/domains/knowledge/publish/source-basis";
import { DEFAULT_IGNORE_PATTERNS } from "./ignore";
import { registeredSubGuildPaths, walkRepo } from "./walk";
import { loadTsconfigChain, TSCONFIG_MAX_DEPTH } from "./tsconfig-chain";

export const SCHEMA = {
  codebaseMap: "guild.codebase_map.v1",
  knowledgeGraph: "guild.knowledge_graph.v1",
  diffUnderstanding: "guild.diff_understanding.v1",
  knowledgeLinks: "guild.knowledge_links.v1",
} as const;

/** Parse a leading/anywhere `--cwd <path>` flag, else $GUILD_CWD, else process.cwd(). */
export function parseCwd(argv: string[]): string {
  return parseFlag(argv, "cwd") ?? process.env["GUILD_CWD"] ?? process.cwd();
}

/**
 * `--<name> <v>` or `--<name>=<v>`. A present flag with no value throws: it used
 * to fall through to the default and run against the wrong repo (#270).
 */
export function parseFlag(argv: string[], name: string): string | undefined {
  const eq = `--${name}=`;
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i] === `--${name}` ? argv[i + 1] : argv[i].startsWith(eq) ? argv[i].slice(eq.length) : undefined;
    if (v === undefined && argv[i] !== `--${name}`) continue;
    if (!v || v.startsWith("--")) throw new Error(`--${name} needs a value (--${name} <v> or --${name}=<v>)`);
    return v;
  }
  return undefined;
}

export function hasFlag(argv: string[], name: string): boolean {
  return argv.includes(`--${name}`);
}

/**
 * Resolve the canonical MAIN repo root for a given cwd.
 *
 * If cwd is inside a git worktree, `git rev-parse --git-common-dir` points at
 * the main repo's .git; its parent is the main worktree. We always anchor
 * .guild/ writes there so a brownfield scan run from an ephemeral worktree
 * never strands artifacts that vanish on worktree cleanup.
 */
export function resolveMainRepoRoot(cwd: string): string {
  try {
    const commonDir = execFileSync("git", ["rev-parse", "--git-common-dir"], {
      cwd,
      encoding: "utf-8",
    }).trim();
    const abs = path.isAbsolute(commonDir) ? commonDir : path.resolve(cwd, commonDir);
    // commonDir is ".../<main>/.git" → main repo root is its parent.
    const root = path.dirname(abs);
    if (fs.existsSync(root)) return root;
  } catch {
    /* not a git repo or git unavailable — fall back to cwd */
  }
  return path.resolve(cwd);
}

export interface GuildPaths {
  /** Durable owner: the MAIN worktree whose `.guild/` holds canonical artifacts. */
  repoRoot: string;
  /** Scanned worktree: the toplevel containing cwd. Learn reads source bytes here. */
  sourceRoot: string;
  guildDir: string;
  indexesDir: string;
  runsDir: string;
  codebaseMap: string;
  knowledgeGraph: string;
  knowledgeLinks: string;
  /** Recall-optimised projection (guild.knowledge_links.v2) written by write-knowledge-links.ts */
  knowledgeRecall: string;
  fingerprint: string;
  partialGraph: string;
  /**
   * Existing bytes for one of the index paths above: the path itself, or the legacy
   * `.guild/indexes` copy of the same file until the next upgrade removes it.
   * Read-only; never a write target.
   */
  readPath(p: string): string;
}

function isLink(p: string): boolean {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

function sameDir(a: string, b: string): boolean {
  try {
    return fs.realpathSync(a) === fs.realpathSync(b);
  } catch {
    return path.resolve(a) === path.resolve(b);
  }
}

/**
 * On a layout 2 root the legacy `.guild/indexes` is read-only. An explicit `--in` /
 * `--out` inside it would bypass the cache (and the empty-cache refusal), so it is
 * refused with the cache dir named. Other explicit paths are unaffected.
 */
export function assertNotLegacyIndexTarget(repoRoot: string, target: string, who: string): void {
  if (!indexesAreOffTree(repoRoot)) return;
  const legacy = canonicalizeRealPath(legacyIndexesDir(repoRoot));
  if (isWithin(canonicalizeRealPath(target), legacy)) {
    throw new Error(
      `[${who}] ${target} is inside the legacy .guild/indexes, which is read-only on a layout 2 root; ` +
        `use the cache index dir ${knowledgeIndexesDir(repoRoot)} (omit the flag) after a full learn`,
    );
  }
}

export function guildPaths(cwd: string): GuildPaths {
  const repoRoot = resolveMainRepoRoot(cwd);
  const sourceRoot = resolveSourceWorktreeRoot(cwd);
  const guildDir = durableGuildDir(repoRoot);
  const indexesDir = knowledgeIndexesDir(repoRoot);
  const runsDir = path.join(guildDir, "runs");
  return {
    repoRoot,
    sourceRoot: sameDir(sourceRoot, repoRoot) ? repoRoot : sourceRoot,
    guildDir,
    indexesDir,
    runsDir,
    codebaseMap: path.join(indexesDir, "codebase-map.json"),
    knowledgeGraph: path.join(indexesDir, "knowledge-graph.json"),
    knowledgeLinks: path.join(indexesDir, "knowledge-links.json"),
    knowledgeRecall: path.join(indexesDir, "knowledge-recall.json"),
    fingerprint: path.join(indexesDir, "understand-fingerprint.json"),
    partialGraph: path.join(indexesDir, "understand-partial-graph.json"),
    readPath: (p) => knowledgeIndexReadPath(repoRoot, path.relative(indexesDir, p)),
  };
}

/** Max files walkRepo inventories; part of the declared scan policy. */
const SCAN_MAX_FILES = 20000;

/**
 * C13 source basis of the worktree containing `cwd`, under the learn scan policy
 * (walkRepo: defaults + root .guildignore, regular files only, symlinks not
 * followed, registered sub-guilds skipped, bytes read raw).
 */
export function computeLearnSourceBasis(cwd: string, opts: { maxFiles?: number; deadline?: number } = {}): SourceBasis {
  const probe = probeWorktree(cwd);
  const sourceRoot = probe.root;
  const maxFiles = opts.maxFiles ?? SCAN_MAX_FILES;
  const { files, filter, truncated, unreadable, unsupported } = walkRepo(sourceRoot, maxFiles);
  const subGuilds = [...registeredSubGuildPaths(sourceRoot)].sort();
  const guildignore = readContainedFile(sourceRoot, ".guildignore");
  const ignorePath = path.join(sourceRoot, ".guildignore");
  const guildignoreRefused = !guildignore && (isLink(ignorePath) || fs.existsSync(ignorePath));
  const scanPolicy = {
    policy: "guild.learn.scan_policy.v1",
    walker: "walkRepo",
    default_ignore: [...DEFAULT_IGNORE_PATTERNS],
    guildignore: guildignore ? guildignore.toString("utf8") : null,
    sub_guilds_skipped: subGuilds,
    symlinks: "not_followed",
    max_files: maxFiles,
    bytes: "raw",
  };
  const tsconfig = loadTsconfigChain(sourceRoot);
  return computeSourceBasis({
    sourceRoot,
    probe,
    deadline: opts.deadline,
    files,
    inScope: (rel) => !filter.isIgnored(rel) && !subGuilds.some((g) => rel === g || rel.startsWith(`${g}/`)),
    scanPolicy,
    resolverPolicy: {
      policy: "guild.learn.resolver_policy.v1",
      resolver: "structural",
      version: 1,
      tsconfig: `extends chain; contained regular files only; depth<=${TSCONFIG_MAX_DEPTH}`,
    },
    resolverInputs: ["package.json", ...tsconfig.hops.map((h) => h.path), ...tsconfig.probed],
    resolverUnresolved: [
      ...tsconfig.unresolved,
      ...(guildignoreRefused ? [".guildignore: not a contained regular file"] : []),
      // K02: files past the cap are neither inventoried nor compared.
      ...(truncated ? [`scan: max_files (${maxFiles}) exceeded; inventory incomplete`] : []),
      ...unreadable.map((d) => `scan: directory ${d || "."} unreadable; inventory incomplete`),
      ...unsupported.map((p) => `scan: ${JSON.stringify(p)} has a backslash or non-UTF-8 bytes in its name; inventory incomplete`),
    ],
  });
}

/**
 * Budget for a freshness check outside a build (the installed staleness CLI):
 * the scan policy's file cap, plus a byte and a wall-clock cap. Over budget the
 * basis is not computed and freshness is `pending`.
 */
export const LEARN_VERIFY_BUDGET = Object.freeze({ max_files: SCAN_MAX_FILES, max_bytes: 256 * 1024 * 1024, max_ms: 10_000 });

/**
 * `LEARN_VERIFY_BUDGET`, tightened by GUILD_LEARN_VERIFY_MAX_{FILES,BYTES,MS}.
 * An override can only lower a cap; a larger or malformed value is ignored.
 */
export function learnVerifyBudget(env: NodeJS.ProcessEnv = process.env): { max_files: number; max_bytes: number; max_ms: number } {
  const cap = (name: string, def: number): number => {
    const raw = env[name];
    const n = raw !== undefined && /^\d+$/.test(raw) ? Number(raw) : NaN;
    return Number.isSafeInteger(n) && n < def ? n : def;
  };
  return {
    max_files: cap("GUILD_LEARN_VERIFY_MAX_FILES", LEARN_VERIFY_BUDGET.max_files),
    max_bytes: cap("GUILD_LEARN_VERIFY_MAX_BYTES", LEARN_VERIFY_BUDGET.max_bytes),
    max_ms: cap("GUILD_LEARN_VERIFY_MAX_MS", LEARN_VERIFY_BUDGET.max_ms),
  };
}

export interface LearnScanEstimate {
  /** Walked files, regular-file lstat only (no bytes read). */
  files: string[];
  /** Sum of their sizes; stops counting once past `maxBytes`. */
  bytes: number;
  /** True when the walk and stat ran past `deadline`. */
  overdue: boolean;
}

/** Cheap size of a learn scan of the worktree at `sourceRoot`: walk + lstat, no reads. */
export function estimateLearnScan(sourceRoot: string, opts: { maxBytes: number; deadline: number }): LearnScanEstimate {
  const { files } = walkRepo(sourceRoot, SCAN_MAX_FILES);
  let bytes = 0;
  for (const rel of files) {
    if (bytes > opts.maxBytes || Date.now() >= opts.deadline) break;
    try {
      bytes += fs.lstatSync(path.join(sourceRoot, rel)).size;
    } catch {
      /* gone since the walk: the basis will not inventory it either */
    }
  }
  return { files, bytes, overdue: Date.now() >= opts.deadline };
}

/**
 * Files to analyze: always a fresh walk of the scanned worktree. The owner's
 * codebase-map may come from another worktree or an older tree, so it is never
 * the inventory.
 */
export function scannedFileList(gp: GuildPaths): string[] {
  return walkRepo(gp.sourceRoot, SCAN_MAX_FILES).files;
}

/** True when `cwd` scans the owner worktree itself (not a linked lane). */
export function scansOwner(gp: GuildPaths): boolean {
  return sameDir(gp.sourceRoot, gp.repoRoot);
}

/** Deterministic JSON write (stable key order via replacer-free 2-space). */
export function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export function readJson<T = unknown>(filePath: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}
