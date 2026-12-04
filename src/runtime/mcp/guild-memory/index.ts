#!/usr/bin/env -S npx tsx
/**
 * src/runtime/mcp/guild-memory/index.ts
 *
 * Optional Guild MCP server — BM25 search + read + list over .guild/wiki/.
 * See guild-plan.md §13.3 (MCP servers) and §10.5 (scale transition).
 *
 * Tools:
 *   - wiki_search { query, category?, limit? }
 *       → { results: [{ path, category, type, frontmatter_category, excerpt,
 *                        score, confidence, source_refs }] }
 *   - wiki_get { path }
 *       → { frontmatter, body }
 *   - wiki_list { category?, updated_since? }
 *       → { pages: [{ path, category, type, frontmatter_category, title, updated, confidence }] }
 *
 * Wiki root resolution (priority):
 *   1. Explicit per-tool `cwd` argument → <cwd>/.guild/wiki/ (wins — required for
 *      federated per-child cwd fan-out over a long-lived server: a single
 *      running server instance must be able to answer queries scoped to
 *      different consuming repos without an env var stuck at launch time).
 *   2. GUILD_MEMORY_WIKI_ROOT env var (used by tests when no cwd arg is given)
 *   3. process.cwd()/.guild/wiki/
 *
 * Frontmatter contract (§10.1.1, enforced by guild:wiki-lint / written by
 * guild:wiki-ingest and guild:decisions): canonical pages carry `type`,
 * `owner`, `confidence`, `source_refs` (inline flow list or block list),
 * `created_at`, `updated_at`, `expires_at`, `supersedes`, `sensitivity`. There
 * is no `title` field (title is derived — see deriveTitle) and `category` in
 * decision-page frontmatter is a TOPIC taxonomy (architecture|copy|...), NOT
 * the wiki directory — the directory segment is always the page's `category`
 * output field; the frontmatter value (when present) is surfaced separately
 * as `frontmatter_category`.
 *
 * Invariants:
 *   - Wiki read-only. Source intentionally imports no fs-write APIs. The one
 *     write is K05 telemetry: when a run is bound, wiki_search records one
 *     retrieval through the knowledge-domain ledger writer (contained under
 *     runs/<run_id>/knowledge/; HMAC query key, no query text by default).
 *   - Deterministic output. Sorted results, stable JSON.
 *   - Never traverses outside the resolved wiki root (path traversal guarded).
 *
 * Usage:
 *   npx tsx src/index.ts              # stdio server, CWD-aware
 *   GUILD_MEMORY_WIKI_ROOT=/... npx tsx src/index.ts   # override root
 */

import * as fs from "fs";
import * as path from "path";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ensureStorageLayout } from "../../../../scripts/lib/state/ensure-storage-layout";
// Pure fence-splitting logic shared with the rest of the plugin's frontmatter
// readers (src/domains/state/frontmatter.ts). Zero runtime deps —
// esbuild --bundle inlines it exactly like the shared bm25 module (./bm25.ts).
import { splitFrontmatter } from "../../../domains/state/index";
// The §10.1.1 wiki-page frontmatter field vocabulary — single source of truth
// for the `type:` enum (context|standard|product|entity|concept|decision|source).
// Zero runtime deps (pure constants), inlined by esbuild like the imports above.
import {
  WikiPageType,
  isWikiPageType,
  neutralizeRecallTags,
  protectChunks,
  protectFields,
  RECALL_INTEGRITY_DIRECTIVE,
  instrumentedRetrieval,
  recallRetrievalContext,
  type ProtectedChunk,
} from "../../../domains/knowledge/index";

// ─── Wiki root resolution ────────────────────────────────────────────────

/**
 * `--no-cwd-fallback` — set by a host whose launch cwd is NOT the consuming
 * project.
 *
 * A Codex plugin install must declare `cwd: "."` so Codex can resolve the server
 * path (measured: `${CLAUDE_PLUGIN_ROOT}`, bare-relative and `./`-relative args
 * all fail to start; only an absolute path or a relative path plus `cwd` works,
 * and an absolute path cannot be published from a version-keyed cache root).
 * That cwd is the PLUGIN payload root, and Codex hands the child a scrubbed env
 * with no workspace signal at all (measured: no PWD, no CODEX_*), so
 * `process.cwd()` would silently resolve to Guild's OWN bundled `.guild/wiki`
 * inside the install cache and serve Guild's self-build knowledge to the
 * consumer.
 *
 * This cannot be detected by inspecting paths: a Guild DEVELOPER working in the
 * guild checkout has cwd == plugin root too, and there the repo's own wiki is
 * exactly what they want. The two cases are path-identical, so the host that
 * knows the difference declares it — hence an explicit flag rather than a guess.
 *
 * With the flag set, the cwd fallback is removed: a root must arrive per-call
 * (`cwd` argument) or via the env override, else the tool fails closed with an
 * actionable message. Without it, behavior is unchanged (Claude Code and a dev
 * checkout both launch the server in the consuming project).
 */
const NO_CWD_FALLBACK = process.argv.includes("--no-cwd-fallback");

/**
 * The `cwd` parameter description the tools expose. Flag-aware for the same
 * reason as the server instructions: under --no-cwd-fallback it is REQUIRED in
 * practice, and a schema that calls it an optional override sends the caller
 * into a guaranteed first-call failure.
 */
const CWD_PARAM_DESCRIPTION = NO_CWD_FALLBACK
  ? "REQUIRED here — absolute path of the consuming project root. This server runs " +
    "outside the project and has no default; calls without it fail."
  : "Override consuming-repo root (defaults to the server's working directory).";

/** Thrown when no project root can be determined and guessing would be wrong. */
export class UnresolvedProjectRootError extends Error {
  constructor() {
    super(
      "guild-memory: no project root available. This host launches the MCP server " +
        "outside the consuming project (--no-cwd-fallback), so the working directory " +
        "cannot be used. Pass `cwd` with the absolute path of the project root on the " +
        "tool call, or set GUILD_MEMORY_WIKI_ROOT to the wiki directory."
    );
    this.name = "UnresolvedProjectRootError";
  }
}

/** Thrown when a root arrives but is RELATIVE, which would resolve to the payload. */
export class RelativeProjectRootError extends Error {
  constructor(source: string, value: string) {
    super(
      `guild-memory: ${source} must be an ABSOLUTE path here (got "${value}"). This server runs ` +
        "outside the consuming project, so a relative path would resolve against the plugin " +
        "payload and return the plugin's own data. Pass the absolute project root."
    );
    this.name = "RelativeProjectRootError";
  }
}

/** Thrown when a root points AT (or inside) this server's own payload tree. */
export class PayloadScopedRootError extends Error {
  constructor(source: string, value: string) {
    super(
      `guild-memory: ${source} resolves inside this server's own plugin payload ("${value}"). ` +
        "That would return the plugin's bundled data instead of the consuming project's. " +
        "Pass the absolute root of the project you are working in."
    );
    this.name = "PayloadScopedRootError";
  }
}

/**
 * The payload tree this server was launched from, canonicalized once.
 * Only meaningful in flagged mode, where cwd IS the plugin payload.
 */
const PAYLOAD_ROOT: string | null = NO_CWD_FALLBACK ? realpathOrSelf(process.cwd()) : null;

/**
 * Whether the payload lives on a case-insensitive filesystem, decided by
 * MEASUREMENT rather than by platform guess: flip the case of the path and see
 * whether it resolves to the same (device, inode). Only then may the string
 * backstop fold case — otherwise it would reject legitimate sibling paths that
 * differ only in case.
 */
const PAYLOAD_FS_CASE_INSENSITIVE: boolean = (() => {
  if (PAYLOAD_ROOT === null) return false;
  const flipped = PAYLOAD_ROOT.split("")
    .map((ch) => (ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase()))
    .join("");
  if (flipped === PAYLOAD_ROOT) return false; // no cased characters to test with
  try {
    const a = fs.statSync(PAYLOAD_ROOT);
    const b = fs.statSync(flipped);
    return a.dev === b.dev && a.ino === b.ino;
  } catch {
    return false; // flipped path does not resolve ⇒ case-sensitive
  }
})();

/**
 * Canonicalize a path that may not exist yet: realpath the nearest EXISTING
 * ancestor and re-append the remainder. A plain realpath on a missing directory
 * throws and would leave symlinked ancestors unresolved.
 */
function realpathOrSelf(p: string): string {
  let cur = path.resolve(p);
  const tail: string[] = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync(cur), ...tail.reverse());
    } catch {
      const parent = path.dirname(cur);
      if (parent === cur) return path.resolve(p); // reached the filesystem root
      tail.push(path.basename(cur));
      cur = parent;
    }
  }
}

/**
 * Reject a root that is the payload itself, lives beneath it, or reaches it
 * through a symlink. `path.isAbsolute` alone is not enough: an absolute path
 * naming the payload (directly or via a link) still returned the plugin's own
 * wiki/runs (gate r5, reproduced live against the shipped bundles).
 */
function sameDirectory(a: string, b: string): boolean {
  // Identity by (device, inode) — the only comparison that is correct on a
  // CASE-INSENSITIVE filesystem, where "…/Payload" and "…/payload" are one
  // directory but two different strings (a case-variant path defeated the
  // string compare and leaked payload data), and which also collapses
  // symlinks and hardlinks for free.
  try {
    const sa = fs.statSync(a);
    const sb = fs.statSync(b);
    return sa.dev === sb.dev && sa.ino === sb.ino;
  } catch {
    return false;
  }
}

function assertNotPayloadScoped(candidate: string, source: string): void {
  if (PAYLOAD_ROOT === null) return;
  const real = realpathOrSelf(candidate);
  // Walk the candidate's existing ancestry: the payload is off-limits whether
  // the candidate IS it or lives beneath it.
  let cur = real;
  for (;;) {
    if (sameDirectory(cur, PAYLOAD_ROOT)) {
      throw new PayloadScopedRootError(source, candidate);
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  // String backstop for paths that do not exist yet (stat cannot compare them).
  // Case folding is applied ONLY where the filesystem is actually
  // case-insensitive: on a case-SENSITIVE filesystem "/srv/Guild" and
  // "/srv/guild/project" are unrelated directories, and folding would reject the
  // second as payload-scoped — a legitimate root refused.
  const compare = (v: string): string => (PAYLOAD_FS_CASE_INSENSITIVE ? v.toLowerCase() : v);
  const c = compare(real);
  const pay = compare(PAYLOAD_ROOT);
  if (c === pay || c.startsWith(pay + path.sep)) {
    throw new PayloadScopedRootError(source, candidate);
  }
}

function resolveWikiRoot(cwdArg?: string): string {
  if (cwdArg) {
    // In flagged mode a RELATIVE root would be path.resolve()d against the
    // process cwd — which is the plugin payload — reopening the exact leak this
    // guard exists to close (`cwd: "."` served the payload's own wiki).
    if (NO_CWD_FALLBACK && !path.isAbsolute(cwdArg)) {
      throw new RelativeProjectRootError("cwd", cwdArg);
    }
    // Check the EFFECTIVE data dir, not the project root: a root outside the
    // payload whose `.guild/wiki` symlinks back INTO the payload would otherwise
    // pass (gate r6). Checking the final target subsumes the root check.
    const wikiRoot = path.join(durableGuildDir(path.resolve(cwdArg)), "wiki");
    assertNotPayloadScoped(wikiRoot, "cwd");
    return wikiRoot;
  }
  const envRoot = process.env.GUILD_MEMORY_WIKI_ROOT;
  if (envRoot) {
    if (NO_CWD_FALLBACK && !path.isAbsolute(envRoot)) {
      throw new RelativeProjectRootError("GUILD_MEMORY_WIKI_ROOT", envRoot);
    }
    const envWiki = path.resolve(envRoot);
    assertNotPayloadScoped(envWiki, "GUILD_MEMORY_WIKI_ROOT");
    return envWiki;
  }
  if (NO_CWD_FALLBACK) {
    throw new UnresolvedProjectRootError();
  }
  return path.join(durableGuildDir(process.cwd()), "wiki");
}

// ─── K05 retrieval binding ───────────────────────────────────────────────

/** A run id names one directory under `runs/`: no separator, no leading dot. */
const RUN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** The project root that owns a wiki dir (`<root>/.guild/wiki`); null for any other layout. */
function projectRootOf(wikiRoot: string): string | null {
  const guild = path.dirname(wikiRoot);
  return path.basename(wikiRoot) === "wiki" && path.basename(guild) === ".guild" ? path.dirname(guild) : null;
}

/** A real directory, not a symlink: a linked run dir would carry ledger writes outside the project. */
function isRealDirectory(p: string): boolean {
  try {
    return fs.lstatSync(p).isDirectory();
  } catch {
    return false;
  }
}

function absentOrRealDirectory(p: string): boolean {
  try {
    return fs.lstatSync(p).isDirectory();
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "ENOENT";
  }
}

function sentinelRunId(runsDir: string): string {
  try {
    const fd = fs.openSync(path.join(runsDir, "current-run-id"), fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
    try {
      if (!fs.fstatSync(fd).isFile()) return "";
      const buf = Buffer.alloc(256);
      return buf.subarray(0, fs.readSync(fd, buf, 0, buf.length, 0)).toString("utf8").trim();
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return "";
  }
}

/**
 * The run a wiki_search records under: the explicit `run_id`, else the
 * process binding (GUILD_RUN_ID, only for the project this server was launched
 * in), else the project's `runs/current-run-id`. An implicit binding must name
 * an existing run, so a stale one never creates a run directory. Neither
 * `runs/` nor the run dir may be a symlink. Null: the search runs unrecorded.
 */
function retrievalRun(projectRoot: string, runIdArg?: string): { runId: string; runDir: string } | null {
  const runsDir = path.join(durableGuildDir(projectRoot), "runs");
  if (!isRealDirectory(path.dirname(runsDir)) || !absentOrRealDirectory(runsDir)) return null;
  const explicit = typeof runIdArg === "string" && runIdArg !== "";
  const launchProject = realpathOrSelf(projectRoot) === realpathOrSelf(process.cwd());
  const envRun = launchProject ? (process.env.GUILD_RUN_ID ?? "").trim() : "";
  const runId = explicit ? runIdArg : envRun || sentinelRunId(runsDir);
  if (!runId || !RUN_ID_RE.test(runId)) return null;
  const runDir = path.join(runsDir, runId);
  if (explicit ? !absentOrRealDirectory(runDir) : !isRealDirectory(runDir)) return null;
  return { runId, runDir };
}

// ─── Frontmatter parsing ─────────────────────────────────────────────────
//
// The YAML itself is parsed with js-yaml directly (declared dependency of
// mcp-servers/guild-memory/package.json — scripts/compile.ts resolves it from
// that node_modules so esbuild --bundle inlines it into runtime/guild-mcp.js,
// exactly like @modelcontextprotocol/sdk and zod).
// This intentionally does NOT go through src/modules/kernel's loadYamlApi():
// that loader resolves js-yaml via a runtime-computed, multi-candidate
// require.resolve(path) keyed off __dirname depths that match the scripts/
// and hooks/dist bundle layouts, not this package's dist/ layout — reusing it
// here would make js-yaml resolution depend on incidental directory-depth
// coincidences instead of a guaranteed, statically-bundled dependency.

interface YamlApi {
  JSON_SCHEMA: unknown;
  load(text: string, opts?: { schema?: unknown }): unknown;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const yaml = require("js-yaml") as YamlApi;

interface Frontmatter {
  confidence?: "high" | "medium" | "low" | string;
  updated_at?: string;
  updated?: string;
  source_refs?: string[];
  category?: string;
  // Widened (not narrowed) on purpose: a real .guild/wiki/ tree may contain
  // pages that predate or don't yet conform to the §10.1.1 contract (fixtures,
  // in-progress migrations) — this server is read-only and must never throw
  // or drop a page just because its `type:` is absent or non-canonical. The
  // WikiPageType union is here for editor/reader documentation value (the
  // canonical 7-value enum from wiki-frontmatter-contract.ts), same pattern
  // as `confidence` above.
  type?: WikiPageType | string;
  [key: string]: unknown;
}

function parseFrontmatter(
  content: string
): { frontmatter: Frontmatter; body: string } {
  const { frontmatter: raw, body } = splitFrontmatter(content);
  if (raw === null || raw.trim() === "") return { frontmatter: {}, body };
  let parsed: unknown;
  try {
    parsed = yaml.load(raw, { schema: yaml.JSON_SCHEMA });
  } catch {
    parsed = null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { frontmatter: {}, body };
  }
  return { frontmatter: parsed as Frontmatter, body };
}

/**
 * Derive a display title: frontmatter `title` (nonconforming pages only — the
 * §10.1.1 contract has no such field) → first markdown H1 → filename stem.
 * Always returns a non-empty string so both the BM25 2x title-boost and the
 * wiki_list `title` output field are meaningful for canonical pages.
 */
function deriveTitle(frontmatter: Frontmatter, body: string, relPath: string): string {
  if (typeof frontmatter.title === "string" && frontmatter.title.trim() !== "") {
    return frontmatter.title.trim();
  }
  const h1 = body.match(/^#\s+(.+?)\s*$/m);
  if (h1) return h1[1].trim();
  const base = relPath.split("/").pop() ?? relPath;
  return base.replace(/\.md$/, "");
}

/** updated_at with legacy `updated` fallback (both real canonical pages and old fixtures). */
function pageUpdated(frontmatter: Frontmatter): string | undefined {
  const v =
    typeof frontmatter.updated_at === "string"
      ? frontmatter.updated_at
      : typeof frontmatter.updated === "string"
        ? frontmatter.updated
        : undefined;
  return v;
}

// ─── Wiki enumeration ────────────────────────────────────────────────────

interface WikiPage {
  absPath: string;
  relPath: string;     // posix style, relative to wiki root
  category: string;    // ALWAYS the directory segment ("index" for root files) —
                        // never the frontmatter `category` value (see header note).
  frontmatterCategory?: string; // raw frontmatter `category` (a topic taxonomy on
                                 // decision pages), surfaced separately.
  type?: WikiPageType | string; // raw frontmatter `type` (§10.1.1 base field — see wiki-frontmatter-contract.ts)
  title: string;        // derived — see deriveTitle
  frontmatter: Frontmatter;
  body: string;
  content: string;      // raw file text — what the D-RECALL probe and tier classify read
}

function walkDir(dir: string): string[] {
  const out: string[] = [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkDir(full));
    else if (e.isFile() && e.name.endsWith(".md")) out.push(full);
  }
  return out;
}

function loadAllPages(wikiRoot: string): WikiPage[] {
  if (!fs.existsSync(wikiRoot) || !fs.statSync(wikiRoot).isDirectory()) {
    return [];
  }
  const files = walkDir(wikiRoot).sort();
  const pages: WikiPage[] = [];
  for (const abs of files) {
    const rel = path.relative(wikiRoot, abs).split(path.sep).join("/");
    const category = rel.includes("/") ? rel.split("/")[0] : "index";
    const content = fs.readFileSync(abs, "utf8");
    const { frontmatter, body } = parseFrontmatter(content);
    pages.push({
      absPath: abs,
      relPath: rel,
      category, // directory segment, always — frontmatter never overrides (see header note)
      frontmatterCategory:
        typeof frontmatter.category === "string" ? frontmatter.category : undefined,
      type: typeof frontmatter.type === "string" ? frontmatter.type : undefined,
      title: deriveTitle(frontmatter, body, rel),
      frontmatter,
      body,
      content,
    });
  }
  return pages;
}

// ─── BM25 ranking (delegated to ./bm25.ts for testable re-use) ───────────────
// Pure BM25 utilities live in ./bm25.ts so tests can import them without
// starting the MCP server (index.ts executes main() at module load time).
import { tokenize, bm25Score } from "./bm25";
import { registerCapabilityTools, type CapabilityRegistration } from "./capabilities";
import { findPluginRoot } from "../../../domains/kernel";
import { LAYOUT_3_ACTIVATION, type LayoutActivation } from "../../../domains/state";
import { durableGuildDir } from "../../../domains/state";
import { knowledgeGet, knowledgeQuery, knowledgeToolsActive, registerKnowledgeTools } from "./knowledge-tools";

interface Scored {
  page: WikiPage;
  score: number;
}

function rankPages(
  pages: WikiPage[],
  query: string,
  limit: number
): Scored[] {
  const qTokens = tokenize(query);
  if (qTokens.length === 0) return [];
  const docTokens = pages.map((p) => {
    // Title weighted 2x by duplication — cheap and predictable. p.title is
    // always derived (frontmatter title → first H1 → filename), so this is
    // no longer inert for canonical pages (which carry no `title:` field).
    return { tokens: tokenize(p.title + "\n" + p.title + "\n" + p.body) };
  });
  const scores = bm25Score(qTokens, docTokens);
  const ranked: Scored[] = pages
    .map((p, i) => ({ page: p, score: scores[i] }))
    .filter((s) => s.score > 0);
  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      a.page.relPath.localeCompare(b.page.relPath)
  );
  return ranked.slice(0, limit);
}

function excerpt(body: string, queryTokens: string[], maxLen = 160): string {
  const lower = body.toLowerCase();
  let bestIdx = -1;
  for (const t of queryTokens) {
    const idx = lower.indexOf(t);
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) bestIdx = idx;
  }
  const start = bestIdx === -1 ? 0 : Math.max(0, bestIdx - 40);
  return body
    .slice(start, start + maxLen)
    .replace(/\s+/g, " ")
    .trim();
}

// ─── Path traversal guard ────────────────────────────────────────────────

function resolveInsideWiki(wikiRoot: string, rel: string): string | null {
  const full = path.resolve(wikiRoot, rel);
  const relCheck = path.relative(wikiRoot, full);
  if (relCheck.startsWith("..") || path.isAbsolute(relCheck)) return null;
  return full;
}

// ─── D-RECALL (TI-SEC-1) ─────────────────────────────────────────────────
//
// Every wiki text this server returns goes through protectChunks, the same
// probe → quarantine | trust-tier wrap pipeline wikiRecall uses. The whole page
// is probed and classified; `render` is the slice actually returned. Metadata
// copied out of a page goes through protectFields: identifier tokens pass raw,
// free text is wrapped in the page's tier. Paths are probed (safePath) and
// tag-neutralised but never wrapped, so they still round-trip into wiki_get.
// The probe also reads every DECODED frontmatter string: YAML escapes such as
// `\u0069` pass a raw-text probe and decode into the directive. A quarantined
// page returns no frontmatter-derived metadata at all. The page path is probed
// too; a quarantined hit shows its path only when the path itself is clean.
// YAML aliases can build cycles (`a: &x [*x]`), so both walks track visited nodes.

function stringLeaves(
  value: unknown,
  out: string[] = [],
  seen = new Set<object>(),
  depth = 0,
): string[] {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object") {
    if (seen.has(value) || depth >= 32) return out;
    seen.add(value);
    for (const [k, v] of Object.entries(value)) {
      if (!Array.isArray(value)) out.push(k);
      stringLeaves(v, out, seen, depth + 1);
    }
  }
  return out;
}

function safePath(relPath: string, chunk: ProtectedChunk): string | null {
  if (!chunk.quarantined) return relPath;
  return protectChunks([{ source_path: "wiki/path", content: relPath }]).chunks[0].quarantined
    ? null
    : relPath;
}

function protectPage(
  page: { relPath: string; content: string; frontmatter: Frontmatter },
  render: string,
): ProtectedChunk {
  const content = [page.content, page.relPath, ...stringLeaves(page.frontmatter)].join("\n");
  return protectChunks(
    [{ source_path: `wiki/${page.relPath}`, content, render }],
    { callerTool: "guild-memory" },
  ).chunks[0];
}

/** Frontmatter-derived fields: identifiers raw, free text wrapped in the page tier. */
function protectMeta<T>(page: { relPath: string; content: string }, meta: T, wrapped: boolean[]): T {
  const out = protectFields(meta, `wiki/${page.relPath}`, {
    callerTool: "guild-memory",
    tierContent: page.content,
  });
  wrapped.push(out.wrapped);
  return out.value;
}

function recallDirective(chunks: ProtectedChunk[], metaWrapped: boolean[] = []): string | null {
  return chunks.some((c) => !c.quarantined && c.trust_tier !== "operator") || metaWrapped.includes(true)
    ? RECALL_INTEGRITY_DIRECTIVE
    : null;
}

// ─── MCP server ──────────────────────────────────────────────────────────

function jsonResult(value: unknown): {
  content: { type: "text"; text: string }[];
} {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
  };
}

function errorResult(message: string): {
  content: { type: "text"; text: string }[];
  isError: true;
} {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true,
  };
}

export interface BuildServerOptions {
  /** The project whose tools are served; null (the default) serves none, as for --describe. */
  projectRoot?: string | null;
  activation?: LayoutActivation;
  env?: NodeJS.ProcessEnv;
  pluginRoot?: string;
}

/** The server and its capability registration, so the entry can re-sync project tools. */
export function buildServerWithCapabilities(opts: BuildServerOptions = {}): { server: McpServer; capabilities: CapabilityRegistration } {
  const server = buildServer({ ...(opts.activation ? { activation: opts.activation } : {}) });
  const capabilities = registerCapabilityTools(server, {
    projectRoot: opts.projectRoot ?? null,
    activation: opts.activation,
    env: opts.env,
    pluginRoot: opts.pluginRoot,
    cwdDescription: CWD_PARAM_DESCRIPTION,
    resolveCwd: (cwd) => {
      if (cwd) {
        if (NO_CWD_FALLBACK && !path.isAbsolute(cwd)) throw new RelativeProjectRootError("cwd", cwd);
        return path.resolve(cwd);
      }
      if (NO_CWD_FALLBACK) throw new UnresolvedProjectRootError();
      return process.cwd();
    },
  });
  return { server, capabilities };
}

export function buildServer(opts: { activation?: LayoutActivation } = {}): McpServer {
  const activation = opts.activation ?? LAYOUT_3_ACTIVATION;
  const server = new McpServer(
    { name: "guild-knowledge", version: "0.1.0" },
    {
      // Flag-aware: under --no-cwd-fallback there is no default root at all, so
      // the instructions must say REQUIRED, not "override". A caller reading the
      // old text would have its first call fail (gate r3 finding).
      instructions: NO_CWD_FALLBACK
        ? "BM25 search, read, and list over .guild/wiki/. Read-only. " +
          "IMPORTANT: this server was launched OUTSIDE the consuming project, so it has " +
          "no default root. You MUST pass `cwd` (absolute path of the project root) on " +
          "EVERY tool call, or set GUILD_MEMORY_WIKI_ROOT. Calls without it fail."
        : "BM25 search, read, and list over .guild/wiki/. Read-only. " +
          "Pass `cwd` to override the consuming repo root per-tool, or set " +
          "GUILD_MEMORY_WIKI_ROOT to point directly at a wiki directory.",
    }
  );

  // ─── wiki_search ──────────────────────────────────────────────────
  server.registerTool(
    "wiki_search",
    {
      title: "BM25 search over the Guild wiki",
      description:
        "Run a BM25 ranked search over .guild/wiki/ pages, optionally " +
        "filtered by category (the wiki directory segment, e.g. 'decisions'). " +
        "Returns page path, category, frontmatter type/frontmatter_category, " +
        "one-line excerpt, BM25 score, confidence, and source_refs (array). " +
        "Excerpts are D-RECALL protected: trust-tier wrapped, or quarantined " +
        "when the page fails the injection probe.",
      inputSchema: {
        query: z.string().min(1).describe("Free-text query"),
        category: z
          .string()
          .optional()
          .describe("Restrict to a single wiki category (e.g. 'decisions')"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(200)
          .optional()
          .describe("Max number of results (default 20)"),
        cwd: z
          .string()
          .optional()
          .describe(CWD_PARAM_DESCRIPTION),
        run_id: z
          .string()
          .regex(RUN_ID_RE)
          .optional()
          .describe("Run to record this search under (K05 retrieval ledger); defaults to the bound run"),
        retrieval_id: z.string().optional().describe("Set by Guild's pre-tool hook; leave unset"),
        session: z.string().optional().describe("Session id, for hosts with no post-tool event (layout 3 roots)"),
        task_id: z.string().optional().describe("Task to attribute the record to (layout 3 roots)"),
      },
    },
    async ({ query, category, limit, cwd, run_id, retrieval_id, session, task_id }) => {
      const wikiRoot = resolveWikiRoot(cwd);
      const projectRoot = projectRootOf(wikiRoot);
      // Layout 3: the old name answers through knowledge_query's handler.
      if (projectRoot && knowledgeToolsActive(projectRoot, activation)) {
        return knowledgeQuery(projectRoot, {
          query,
          ...(limit ? { limit } : {}),
          ...(category ? { category } : {}),
          ...(retrieval_id ? { retrieval_id } : {}),
          ...(session ? { session } : {}),
          ...(run_id ? { run_id } : {}),
          ...(task_id ? { task_id } : {}),
        }, { activation, resolveRun: retrievalRun }, "wiki_search");
      }
      const run = projectRoot ? retrievalRun(projectRoot, run_id) : null;
      const ctx = projectRoot && run
        ? recallRetrievalContext({
            cwd: projectRoot,
            runDir: run.runDir,
            runId: run.runId,
            mode: category ? "wiki_search_category" : "wiki_search",
            retrieval: { entry_point: "mcp_wiki_search", use_capture: "supported" },
            bindGeneration: false,
          })
        : undefined;
      const { result: ranked, retrieval } = instrumentedRetrieval(
        query,
        ctx,
        () => {
          const all = loadAllPages(wikiRoot);
          const scoped = category ? all.filter((p) => p.category === category) : all;
          return rankPages(scoped, query, limit ?? 20);
        },
        (hits) => hits.map((r) => ({ ref: r.page.relPath, content: r.page.body })),
      );
      const qTokens = tokenize(query);
      const chunks: ProtectedChunk[] = [];
      const metaWrapped: boolean[] = [];
      const results = ranked.map((r) => {
        const chunk = protectPage(r.page, excerpt(r.page.body, qTokens));
        chunks.push(chunk);
        const shownPath = safePath(r.page.relPath, chunk);
        const meta = protectMeta(r.page, {
          type: chunk.quarantined ? null : r.page.type ?? null,
          // Whether `type` conforms to the §10.1.1 closed enum (wiki-frontmatter-
          // contract.ts) — false for absent/legacy/non-conforming pages, which a
          // read-only server must still surface (never filter out).
          type_valid: !chunk.quarantined && isWikiPageType(r.page.type),
          frontmatter_category: chunk.quarantined ? null : r.page.frontmatterCategory ?? null,
          score: Math.round(r.score * 10000) / 10000,
          confidence: chunk.quarantined ? null : (r.page.frontmatter.confidence as string) ?? null,
          source_refs:
            !chunk.quarantined && Array.isArray(r.page.frontmatter.source_refs)
              ? (r.page.frontmatter.source_refs as string[])
              : [],
        }, metaWrapped);
        return {
          path: shownPath === null ? null : neutralizeRecallTags(shownPath),
          category: shownPath === null ? null : neutralizeRecallTags(r.page.category),
          ...meta,
          excerpt: chunk.rendered,
          trust_tier: chunk.trust_tier,
          quarantined: chunk.quarantined,
        };
      });
      return jsonResult({
        results,
        total: ranked.length,
        wiki_root: wikiRoot,
        recall_directive: recallDirective(chunks, metaWrapped),
        ...(retrieval ? { retrieval } : {}),
      });
    }
  );

  // ─── wiki_get ─────────────────────────────────────────────────────
  server.registerTool(
    "wiki_get",
    {
      title: "Read a wiki page",
      description:
        "Return the full content and parsed YAML frontmatter for a wiki page. " +
        "The body is D-RECALL protected (trust-tier wrapped, or quarantined). " +
        "`path` must be a relative path inside the wiki root.",
      inputSchema: {
        path: z
          .string()
          .min(1)
          .describe("Wiki-relative path, e.g. 'decisions/foo.md'"),
        cwd: z
          .string()
          .optional()
          .describe(CWD_PARAM_DESCRIPTION),
        retrieval_id: z.string().optional().describe("Set by Guild's pre-tool hook; leave unset"),
      },
    },
    async ({ path: rel, cwd, retrieval_id }) => {
      const wikiRoot = resolveWikiRoot(cwd);
      const getRoot = projectRootOf(wikiRoot);
      if (getRoot && knowledgeToolsActive(getRoot, activation)) {
        const id = `wiki:${rel.replace(/\\/g, "/").replace(/\.md$/, "")}`;
        return knowledgeGet(getRoot, id, retrieval_id ? { retrieval_id } : {}, { activation, resolveRun: retrievalRun });
      }
      const abs = resolveInsideWiki(wikiRoot, rel);
      if (!abs) return errorResult(`Path escapes wiki root: ${rel}`);
      if (!fs.existsSync(abs)) return errorResult(`Page not found: ${rel}`);
      const content = fs.readFileSync(abs, "utf8");
      const { frontmatter, body } = parseFrontmatter(content);
      const relPath = path.relative(wikiRoot, abs).split(path.sep).join("/");
      const chunk = protectPage({ relPath, content, frontmatter }, body);
      const metaWrapped: boolean[] = [];
      return jsonResult({
        path: safePath(neutralizeRecallTags(rel), chunk),
        frontmatter: chunk.quarantined ? null : protectMeta({ relPath, content }, frontmatter, metaWrapped),
        body: chunk.rendered,
        trust_tier: chunk.trust_tier,
        quarantined: chunk.quarantined,
        recall_directive: recallDirective([chunk], metaWrapped),
      });
    }
  );

  // ─── wiki_list ────────────────────────────────────────────────────
  server.registerTool(
    "wiki_list",
    {
      title: "List wiki pages",
      description:
        "List every wiki page, optionally filtered by category (the wiki " +
        "directory segment) or by an `updated_since` cutoff (ISO date, read " +
        "from `updated_at` with legacy `updated` as fallback). Results are " +
        "sorted by path for deterministic output.",
      inputSchema: {
        category: z.string().optional().describe("Filter by category"),
        updated_since: z
          .string()
          .optional()
          .describe("ISO date/time; keep pages with `updated_at` (or legacy `updated`) on/after this"),
        cwd: z
          .string()
          .optional()
          .describe(CWD_PARAM_DESCRIPTION),
      },
    },
    async ({ category, updated_since, cwd }) => {
      const wikiRoot = resolveWikiRoot(cwd);
      const all = loadAllPages(wikiRoot);
      const cutoff = updated_since ? new Date(updated_since).getTime() : null;
      const filtered = all.filter((p) => {
        if (category && p.category !== category) return false;
        if (cutoff !== null) {
          const u = pageUpdated(p.frontmatter);
          if (!u) return false;
          const t = new Date(u).getTime();
          if (Number.isNaN(t) || t < cutoff) return false;
        }
        return true;
      });
      const chunks: ProtectedChunk[] = [];
      const metaWrapped: boolean[] = [];
      const pages = filtered.map((p) => {
        const chunk = protectPage(p, p.title);
        chunks.push(chunk);
        const shownPath = safePath(p.relPath, chunk);
        return {
          path: shownPath === null ? null : neutralizeRecallTags(shownPath),
          category: shownPath === null ? null : neutralizeRecallTags(p.category),
          ...protectMeta(p, {
            type: chunk.quarantined ? null : p.type ?? null,
            type_valid: !chunk.quarantined && isWikiPageType(p.type),
            frontmatter_category: chunk.quarantined ? null : p.frontmatterCategory ?? null,
            confidence: chunk.quarantined ? null : (p.frontmatter.confidence as string) ?? null,
            updated: chunk.quarantined ? null : pageUpdated(p.frontmatter) ?? null,
          }, metaWrapped),
          title: chunk.rendered,
          trust_tier: chunk.trust_tier,
          quarantined: chunk.quarantined,
        };
      });
      pages.sort((a, b) => (a.path ?? "").localeCompare(b.path ?? ""));
      return jsonResult({
        pages,
        total: pages.length,
        wiki_root: wikiRoot,
        recall_directive: recallDirective(chunks, metaWrapped),
      });
    }
  );

  registerKnowledgeTools(server, {
    activation,
    cwdDescription: CWD_PARAM_DESCRIPTION,
    resolveRoot: (cwd) => {
      const wikiRoot = resolveWikiRoot(cwd);
      const root = projectRootOf(wikiRoot);
      if (!root) throw new UnresolvedProjectRootError();
      return root;
    },
    resolveRun: retrievalRun,
  });

  return server;
}

// ─── Main ────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  // Read-only entry: detect the layout (a future one fails closed), never upgrade.
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const { server, capabilities } = buildServerWithCapabilities({
    projectRoot: NO_CWD_FALLBACK ? null : process.cwd(),
    pluginRoot: findPluginRoot(__dirname) ?? undefined,
  });
  // A tool approved mid-session appears without a restart (list_changed on change).
  setInterval(() => {
    try {
      capabilities.sync();
    } catch {
      /* next tick */
    }
  }, 2000).unref();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stderr only — stdout is the MCP transport.
  process.stderr.write("[guild-knowledge] ready\n");
}

// KTD3: this module is a LIBRARY for the single compiled binary
// (`runtime/guild-mcp.js`), which selects one D-MCP id per process and calls
// `runAsEntry()`. It never self-starts on import — `--describe` builds the
// server to read its tool descriptions without opening a transport.
export function runAsEntry(): void {
  main().catch((err) => {
    process.stderr.write(`[guild-knowledge] fatal: ${err?.stack ?? err}\n`);
    process.exit(1);
  });
}
