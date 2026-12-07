#!/usr/bin/env node
/**
 * layout-laws — the U1 grep set of the plugin layout reshape (architecture rev 20).
 *
 * Canonical rules: AGENTS.md §"Layout laws" (KTD1-KTD70) and the operator-locked
 * source at .guild/artifacts/reports/plugin-layout-implementation-plan.html §U1.
 *
 * Runs on Bun (`bun run lint:layout`), on tsx, and on plain Node after compile.
 *
 *   npm run lint:layout                 # baseline applied; exit 0 when no regression
 *   npm run lint:layout -- --no-baseline# raw truth; exits non-zero on the current tree
 *   npm run lint:layout -- --fixtures   # anti-vacuity: every check flags its fixture
 *   npm run lint:layout -- --write-baseline
 *   npm run lint:layout -- --root=<dir> [--check=<id>] [--json] [--all]
 *
 * A check marked `reportOnly` prints its findings and never fails the run, except
 * in the domains listed in its `failingIn`: those have been moved and must stay clean.
 *
 * SCOPE, by design: the entry guards are RAW-TEXT rules. A file that builds the
 * string ".guild" by concatenation evades them, and `overlay-cannot-drop-required-nodes`
 * executes the validator it finds. These are KTD regression guards for a repo we
 * control -- not a sandbox, not a security boundary, and not safe against hostile code.
 *
 * No baseline: T16 retired scripts/lint/layout-baseline.json, so every violation
 * fails the run. `--no-baseline` is accepted and changes nothing.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as ts from "typescript";
import { importArea, isTestSource } from "./import-order";

// ---------------------------------------------------------------- locked lists
// Not editable by a lane. Changing either list requires operator confirmation.
const COMMAND_NAMES_13 = [
  "guild", "init", "ideate", "plan", "build", "qa", "ops",
  "learn", "wiki", "initiative", "config", "status", "maintain",
];
const ASSEMBLER_NAMES_17 = [
  "using-guild", "init", "brainstorm", "plan", "team-compose", "execute-plan",
  "quality", "operations", "learn", "wiki", "initiative", "review", "diagnose",
  "evolve", "create-skill", "create-specialist", "reflect",
];
const MACHINERY_AGENTS_4 = ["team-lead", "context-manager", "advisor", "developer"];
const WORKFLOW_CLASSES_5 = ["product", "research", "debug", "ops", "init"];

// ---------------------------------------------------------------- tiny fs utils
const IGNORED_DIRS = new Set([
  "node_modules", ".git", "dist", "build", ".worktrees", "coverage", ".guild",
]);

function exists(p: string): boolean {
  try { fs.statSync(p); return true; } catch { return false; }
}

function isDir(p: string): boolean {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

function read(p: string): string {
  try { return fs.readFileSync(p, "utf8"); } catch { return ""; }
}

/** Recursive file walk, repo-relative POSIX paths, deterministic order. */
function walk(root: string, rel = "", out: string[] = []): string[] {
  const abs = path.join(root, rel);
  let entries: fs.Dirent[];
  try { entries = fs.readdirSync(abs, { withFileTypes: true }); } catch { return out; }
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (IGNORED_DIRS.has(e.name)) continue;
      walk(root, r, out);
    } else if (e.isFile()) {
      out.push(r);
    }
  }
  return out;
}

function walkDirs(root: string, rel = "", out: string[] = []): string[] {
  const abs = path.join(root, rel);
  let entries: fs.Dirent[];
  try { entries = fs.readdirSync(abs, { withFileTypes: true }); } catch { return out; }
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (!e.isDirectory() || IGNORED_DIRS.has(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    out.push(r);
    walkDirs(root, r, out);
  }
  return out;
}

/** Lint fixtures live under scripts/lint/__tests__/fixtures and are never linted. */
function isFixturePath(f: string): boolean {
  const live = liveOf(f);
  return live.includes("__tests__/fixtures/") || live.includes("__fixtures__/") ||
    live.includes("/fixtures/");
}

/**
 * A module-resource mirror: `src/modules/<mod>/resources/<live path>`, written by
 * `sync:module-resources` from the live file and never hand-edited (AGENTS.md).
 */
const MODULE_RESOURCE_MIRROR_RE = /^src\/modules\/[^/]+\/resources\//;

function isModuleResourceMirror(f: string): boolean {
  return MODULE_RESOURCE_MIRROR_RE.test(f);
}

/**
 * The LIVE path a file is classified as. A mirror is byte-identical to its live
 * file, so every text-reading check must reach the same verdict for both — a rule
 * that holds for `scripts/foo.ts` and not for its mirror is a lint bug, not a
 * finding. Non-mirror paths are returned unchanged.
 *
 * Use this for EXEMPTION and CLASSIFICATION only. It deliberately does NOT change
 * which prefixes a check scans: violations stay reported at the path they were
 * found, so the baseline keys stay stable.
 */
function liveOf(f: string): string {
  return f.replace(MODULE_RESOURCE_MIRROR_RE, "");
}

/**
 * The lint tooling's own source names every forbidden pattern it greps for, so it
 * must never be its own subject. Resolved through `liveOf` so the live file and
 * every mirror of it get the identical verdict, at any mirror depth or future
 * mirror home. (T02: without this, `lint:layout` is red on a clean tree for the
 * lint's own text — 12 open, all mirror-only.)
 */
function isLayoutLawsSource(f: string): boolean {
  return liveOf(f).startsWith("scripts/lint/");
}

function under(files: string[], ...prefixes: string[]): string[] {
  return files.filter((f) => prefixes.some((p) => f === p || f.startsWith(p)));
}

function readJson(p: string): any {
  const raw = read(p);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// ---------------------------------------------------------------- model types
interface Violation { check: string; path: string; detail: string; }
interface Check {
  id: string;
  ktd: string;
  title: string;
  /**
   * A report-only check prints its findings and never fails the run. It is how a
   * 3.4.0 source rule lands before the tree obeys it; the source move switches
   * each one to failing, domain by domain.
   */
  reportOnly?: true;
  /**
   * Domains (or `adapters` / `runtime`) a report-only check already fails in. The
   * source move adds each domain here as it lands, in IMPORT_ORDER.
   */
  failingIn?: readonly string[];
  run(ctx: Ctx): Violation[] | Promise<Violation[]>;
}
interface Ctx {
  root: string;
  files: string[];
  dirs: string[];
  manifest: any;
}

function key(v: Violation): string { return `${v.check}::${v.path}::${v.detail}`; }

/** Domains whose source move has landed; their report-only source rules fail. */
const MOVED_DOMAINS = Object.freeze(["kernel", "state", "security", "telemetry", "config", "knowledge", "review", "evolve", "teams", "dispatch", "adapters"] as const);

/** True when this finding fails the run: a failing check, or a moved domain's file. */
function isFailing(c: Pick<Check, "reportOnly" | "failingIn">, v: Violation): boolean {
  if (!c.reportOnly) return true;
  const area = importArea(v.path.replace(/:\d+$/, ""));
  return area !== null && (c.failingIn ?? []).includes(area.name);
}

// ------------------------------------------------------------------ TS analysis
// Guard checks must see a real CALL SITE, never a token that happens to appear in a
// comment or a string. Everything below parses with the TypeScript compiler API
// (typescript is already a devDependency of scripts/).

const AST_CACHE = new Map<string, ts.SourceFile | null>();

function parse(root: string, rel: string): ts.SourceFile | null {
  const k = `${root}::${rel}`;
  if (AST_CACHE.has(k)) return AST_CACHE.get(k)!;
  let sf: ts.SourceFile | null = null;
  const text = read(path.join(root, rel));
  if (text) {
    // Committed compile outputs are JavaScript; parse them in JS mode so the same
    // guards apply to the graph users actually run (KTD7).
    const kind = /\.(js|mjs|cjs)$/.test(rel) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
    try {
      sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, kind);
    } catch { sf = null; }
  }
  // Compiled bundles are large and read once or twice per check: caching their
  // ASTs holds every bundle in memory at once and exhausts the default heap.
  if (!isCompiledJs(rel)) AST_CACHE.set(k, sf);
  return sf;
}

function isCompiledJs(rel: string): boolean {
  return /\.(js|mjs|cjs)$/.test(rel);
}

function eachNode(node: ts.Node, fn: (n: ts.Node) => void): void {
  fn(node);
  node.forEachChild((c) => eachNode(c, fn));
}

/** The callee name of a CallExpression: `f()` -> "f", `a.b.f()` -> "f". */
function calleeName(n: ts.CallExpression): string | null {
  const e = n.expression;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.name)) return e.name.text;
  return null;
}

/** True only when `name` appears as an actual invoked callee in this file. */
function hasCallTo(root: string, rel: string, name: string): boolean {
  const sf = parse(root, rel);
  if (!sf) return false;
  let found = false;
  eachNode(sf, (n) => {
    if (found) return;
    if (ts.isCallExpression(n) && calleeName(n) === name) found = true;
  });
  return found;
}

// ------------------------------------------------------------------ shell lexer
// A quote- and heredoc-aware lexer. `echo "; ensureStorageLayout"` and a heredoc body
// mentioning the name are NOT invocations; only a bare word in command position is.

interface ShWord { text: string; quoted: boolean; }
interface ShCommand { words: ShWord[]; redirects: ShWord[]; index: number; }

const SH_KEYWORDS = new Set(["then", "do", "else", "elif", "fi", "done", "in", "{", "}", "!"]);

/** Split a shell script into commands, honouring quotes, escapes, heredocs, comments. */
function lexShell(text: string): ShCommand[] {
  const cmds: ShCommand[] = [];
  let words: ShWord[] = [];
  let redirects: ShWord[] = [];
  let buf = "";
  let quoted = false;
  let started = false;
  let index = 0;
  let pendingRedirect = false;
  const heredocQueue: Array<{ tag: string; strip: boolean }> = [];

  const flushWord = () => {
    if (!started) return;
    (pendingRedirect ? redirects : words).push({ text: buf, quoted });
    pendingRedirect = false;
    buf = ""; quoted = false; started = false;
  };
  const flushCmd = () => {
    flushWord();
    if (words.length || redirects.length) cmds.push({ words, redirects, index: index++ });
    words = []; redirects = [];
  };

  const lines = text.split("\n");
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    // Consume any heredoc bodies opened on the previous line: their contents are data.
    if (heredocQueue.length) {
      const h = heredocQueue[0];
      const probe = h.strip ? line.replace(/^\t+/, "") : line;
      if (probe.trim() === h.tag) heredocQueue.shift();
      continue;
    }
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === "\\") { buf += line[++i] ?? ""; started = true; continue; }
      if (ch === "'") {
        const end = line.indexOf("'", i + 1);
        buf += end === -1 ? line.slice(i + 1) : line.slice(i + 1, end);
        quoted = true; started = true;
        i = end === -1 ? line.length : end;
        continue;
      }
      if (ch === '"') {
        let j = i + 1; let acc = "";
        while (j < line.length && line[j] !== '"') {
          if (line[j] === "\\") { acc += line[++j] ?? ""; j++; continue; }
          acc += line[j++];
        }
        buf += acc; quoted = true; started = true; i = j;
        continue;
      }
      if (ch === "#" && !started) { i = line.length; break; }
      if (ch === "<" && line[i + 1] === "<") {
        let j = i + 2; let strip = false;
        if (line[j] === "-") { strip = true; j++; }
        if (line[j] === "<") { i = j; continue; } // here-string `<<<`
        const m = line.slice(j).match(/^\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/);
        if (m) { heredocQueue.push({ tag: m[2], strip }); i = j + m[0].length - 1; flushWord(); continue; }
        i = j - 1; continue;
      }
      if (ch === ">" || ch === "<") {
        flushWord();
        pendingRedirect = ch === ">";
        if (line[i + 1] === ">") i++;
        continue;
      }
      if (ch === "&" && line[i + 1] === "&") { flushCmd(); i++; continue; }
      if (ch === "|" && line[i + 1] === "|") { flushCmd(); i++; continue; }
      if (ch === "|" || ch === ";" || ch === "(" || ch === ")" || ch === "`") { flushCmd(); continue; }
      if (ch === "$" && line[i + 1] === "(") { flushCmd(); i++; continue; }
      if (ch === " " || ch === "\t") { flushWord(); continue; }
      buf += ch; started = true;
    }
    flushCmd();
  }
  flushCmd();
  return cmds;
}

/** The command name of a shell command: unquoted head, env assignments stripped. */
function shellHead(c: ShCommand): ShWord | null {
  let ws = c.words;
  while (ws.length && (SH_KEYWORDS.has(ws[0].text) ||
         (!ws[0].quoted && /^[A-Za-z_][A-Za-z0-9_]*=/.test(ws[0].text)) ||
         ws[0].text === "command" || ws[0].text === "exec" || ws[0].text === "sudo")) {
    ws = ws.slice(1);
  }
  return ws[0] ?? null;
}

/** Index of the first real invocation of `name`, or -1. Quoted heads never count. */
function shellInvokeIndex(root: string, rel: string, name: string): number {
  for (const c of lexShell(read(path.join(root, rel)))) {
    const head = shellHead(c);
    if (!head || head.quoted) continue;
    if (head.text === name || head.text.endsWith(`/${name}`)) return c.index;
  }
  return -1;
}

function shellInvokes(root: string, rel: string, name: string): boolean {
  return shellInvokeIndex(root, rel, name) >= 0;
}

const SHELL_WRITING_COMMANDS = new Set([
  "mkdir", "cp", "mv", "tee", "touch", "rm", "ln", "install", "rsync", "dd", "truncate",
]);

/**
 * The first command that writes a path this analyzer cannot prove is outside
 * `.guild`. A literal `.guild` target is a proven write; a target built from a shell
 * variable is UNPROVABLE and counts as a write too — fail closed, so a guard cannot
 * be evaded by assigning the path first.
 */
const SHELL_INTERPRETERS = new Set([
  "node", "npx", "bun", "bunx", "tsx", "deno", "python", "python3", "bash", "sh", "zsh",
]);

type ShWriteKind = "guild" | "variable" | "spawn";

function shellGuildWriteIndex(
  root: string, rel: string,
): { index: number; kind: ShWriteKind | null } {
  const text = read(path.join(root, rel));
  const mentionsGuild = text.includes(".guild");
  for (const c of lexShell(text)) {
    const head = shellHead(c);
    const classify = (ws: ShWord[]): ShWriteKind | null => {
      if (ws.some((w) => w.text.includes(".guild"))) return "guild";
      if (ws.some((w) => w.text.includes("$"))) return "variable";
      return null;
    };
    // `> path` / `>> path` redirection (ignore the /dev/null idiom).
    const reds = c.redirects.filter((r) => !r.text.startsWith("/dev/"));
    const red = classify(reds);
    if (red) return { index: c.index, kind: red };
    if (!head) continue;
    const name = head.text.replace(/^.*\//, "");
    const args = c.words.filter((w) => w !== head);
    // A spawned interpreter writes wherever its program writes; from the shell that
    // target is unprovable, so a script that also names `.guild` fails closed.
    if (SHELL_INTERPRETERS.has(name) && mentionsGuild) return { index: c.index, kind: "spawn" };
    const isWriter = SHELL_WRITING_COMMANDS.has(name) ||
      (name === "sed" && args.some((a) => /^-[a-zA-Z]*i/.test(a.text))) ||
      (name === "git" && args[0]?.text === "worktree" && args[1]?.text === "add");
    if (!isWriter) continue;
    const verdict = classify(args);
    if (verdict) return { index: c.index, kind: verdict };
  }
  return { index: -1, kind: null };
}

/**
 * A real invocation of any of `names`. TypeScript/JavaScript is matched on the AST;
 * shell is matched by the lexer above. A mention in a comment, a string, or a heredoc
 * body never counts.
 */
function callsAnything(root: string, rel: string, names: string[]): boolean {
  const isShell = rel.endsWith(".sh") || rel.endsWith(".bash");
  return names.some((n) => (isShell ? shellInvokes(root, rel, n) : hasCallTo(root, rel, n)));
}

const WRITE_CALL_NAMES = [
  "writeFileSync", "writeFile", "mkdirSync", "mkdir", "appendFileSync", "appendFile",
  "rmSync", "rm", "renameSync", "rename", "cpSync", "copyFileSync", "outputFileSync",
];

const FS_MODULES = new Set([
  "fs", "node:fs", "fs/promises", "node:fs/promises", "graceful-fs", "fs-extra",
]);

/**
 * Does this file reach the fs module in ANY form — a direct import/require/dynamic
 * import/export-from, or a relative module that itself does (a re-export)? Name-based
 * write detection is defeated by `fs["writeFileSync"]`, aliases and indirection, so
 * the entry guard keys off fs REACHABILITY instead and over-approximates on purpose.
 */
const FS_REACH_CACHE = new Map<string, boolean>();

function referencesFsModule(root: string, rel: string, depth = 1): boolean {
  const k = `${root}::${rel}::${depth}`;
  const hit = FS_REACH_CACHE.get(k);
  if (hit !== undefined) return hit;
  FS_REACH_CACHE.set(k, false); // cycle guard
  const specs = moduleSpecifiers(root, rel);
  let found = specs.some((s) => FS_MODULES.has(s));
  if (!found && depth > 0) {
    for (const s of specs) {
      if (!s.startsWith(".")) continue;
      const base = path.normalize(path.join(path.dirname(rel), s.replace(/\.js$/, "")))
        .replace(/\\/g, "/");
      const candidate = [`${base}.ts`, `${base}.js`, `${base}/index.ts`, `${base}/index.js`]
        .find((c) => exists(path.join(root, c)));
      if (candidate && referencesFsModule(root, candidate, depth - 1)) { found = true; break; }
    }
  }
  FS_REACH_CACHE.set(k, found);
  return found;
}

/**
 * Local names bound to an fs write API, so an alias cannot hide a write:
 * `import { writeFileSync as save }`, `const { writeFileSync: w } = require("fs")`,
 * `import * as fs` / `const fsp = require("fs").promises` (namespace form).
 */
function fsWriteBindings(root: string, rel: string): { direct: Set<string>; ns: Set<string> } {
  const direct = new Set<string>();
  const ns = new Set<string>();
  const sf = parse(root, rel);
  if (!sf) return { direct, ns };

  const fromFsModule = (e: ts.Expression | undefined): boolean =>
    !!e && ts.isStringLiteralLike(e) && FS_MODULES.has(e.text);
  const requireOfFs = (e: ts.Expression | undefined): boolean => {
    if (!e) return false;
    let cur: ts.Expression = e;
    // Unwrap `require("fs").promises`, `(await import("fs")).promises`, etc.
    while (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
    if (ts.isAwaitExpression(cur)) cur = cur.expression;
    if (ts.isParenthesizedExpression(cur)) cur = cur.expression;
    while (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
    if (!ts.isCallExpression(cur)) return false;
    const isReq = ts.isIdentifier(cur.expression) && cur.expression.text === "require";
    const isDyn = cur.expression.kind === ts.SyntaxKind.ImportKeyword;
    return (isReq || isDyn) && fromFsModule(cur.arguments[0]);
  };

  eachNode(sf, (n) => {
    if (ts.isImportDeclaration(n) && fromFsModule(n.moduleSpecifier as ts.Expression)) {
      const c = n.importClause;
      if (!c) return;
      if (c.name) ns.add(c.name.text);
      if (c.namedBindings && ts.isNamespaceImport(c.namedBindings)) ns.add(c.namedBindings.name.text);
      if (c.namedBindings && ts.isNamedImports(c.namedBindings)) {
        for (const el of c.namedBindings.elements) {
          const original = (el.propertyName ?? el.name).text;
          if (WRITE_CALL_NAMES.includes(original)) direct.add(el.name.text);
          else ns.add(el.name.text); // e.g. `import { promises } from "fs"`
        }
      }
      return;
    }
    if (ts.isVariableDeclaration(n) && requireOfFs(n.initializer)) {
      if (ts.isIdentifier(n.name)) { ns.add(n.name.text); return; }
      if (ts.isObjectBindingPattern(n.name)) {
        for (const el of n.name.elements) {
          if (!ts.isIdentifier(el.name)) continue;
          const original = el.propertyName && ts.isIdentifier(el.propertyName)
            ? el.propertyName.text : el.name.text;
          if (WRITE_CALL_NAMES.includes(original)) direct.add(el.name.text);
          else ns.add(el.name.text);
        }
      }
      return;
    }
    // `const fsp = fs.promises` where `fs` is already a namespace binding.
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer &&
        ts.isPropertyAccessExpression(n.initializer)) {
      let root2: ts.Expression = n.initializer;
      while (ts.isPropertyAccessExpression(root2)) root2 = root2.expression;
      if (ts.isIdentifier(root2) && ns.has(root2.text)) ns.add(n.name.text);
    }
  });
  return { direct, ns };
}

/** True when the file performs a filesystem write through a real call site. */
function performsWrite(root: string, rel: string): boolean {
  if (rel.endsWith(".sh") || rel.endsWith(".bash") || isShellEntry(root, rel)) {
    const stripped = shellCodeText(root, rel);
    return /(^|\s)(mkdir|cp|mv|touch|tee|install)\s/.test(stripped) || />>?\s*"?\$/.test(stripped);
  }
  return writeCalls(root, rel).length > 0;
}

/** Every fs write call site in a JS/TS file. */
function writeCalls(root: string, rel: string): ts.CallExpression[] {
  const sf = parse(root, rel);
  if (!sf) return [];
  const { direct } = fsWriteBindings(root, rel);
  const out: ts.CallExpression[] = [];
  eachNode(sf, (n) => {
    if (!ts.isCallExpression(n)) return;
    const e = n.expression;
    if (ts.isIdentifier(e) && direct.has(e.text)) { out.push(n); return; }
    const c = calleeName(n);
    if (!c || !WRITE_CALL_NAMES.includes(c)) return;
    // Bare `writeFileSync(...)` or any receiver whose method is an fs write API
    // (`fs.writeFileSync`, `fsp.writeFile`, `fs.promises.writeFile`).
    if (ts.isIdentifier(e) || ts.isPropertyAccessExpression(e)) out.push(n);
  });
  return out;
}

/** A shell script with `#` comments removed. */
function shellCodeText(root: string, rel: string): string {
  return read(path.join(root, rel))
    .split("\n").map((l) => l.replace(/(^|\s)#.*$/, "")).join("\n");
}

/**
 * The code text of a file with comments removed. For JS/TS this is the text of
 * every string, template and regex literal (a `.guild` path can only live there);
 * for shell it is the script minus `#` comments.
 */
function codeText(root: string, rel: string): string {
  if (isShellEntry(root, rel)) return shellCodeText(root, rel);
  const sf = parse(root, rel);
  if (!sf) return "";
  const parts: string[] = [];
  eachNode(sf, (n) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ||
        ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n) ||
        n.kind === ts.SyntaxKind.RegularExpressionLiteral) {
      parts.push(n.getText(sf));
    }
  });
  return parts.join("\n");
}

/** Every module specifier: import, export-from, require(), and dynamic import(). */
function moduleSpecifiers(root: string, rel: string): string[] {
  const sf = parse(root, rel);
  if (!sf) return [];
  const out: string[] = [];
  eachNode(sf, (n) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) &&
        n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      out.push(n.moduleSpecifier.text);
      return;
    }
    if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) &&
        ts.isStringLiteral(n.argument.literal)) {
      out.push(n.argument.literal.text);
      return;
    }
    if (ts.isCallExpression(n)) {
      const isRequire = ts.isIdentifier(n.expression) && n.expression.text === "require";
      const isDynamic = n.expression.kind === ts.SyntaxKind.ImportKeyword;
      if ((isRequire || isDynamic) && n.arguments.length && ts.isStringLiteral(n.arguments[0])) {
        out.push(n.arguments[0].text);
      }
    }
  });
  return out;
}

/** String literals + template text only — a path check that ignores comments. */
function stringLiterals(root: string, rel: string): string[] {
  const sf = parse(root, rel);
  if (!sf) return [];
  const out: string[] = [];
  eachNode(sf, (n) => {
    if (ts.isStringLiteralLike(n)) out.push(n.text);
    else if (ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) out.push(n.text);
  });
  return out;
}

function mentionsPathInCode(root: string, rel: string, needle: string): boolean {
  return stringLiterals(root, rel).some((s) => s.includes(needle));
}

// ---------------------------------------------------- overlay enforcement proof
/** The nearest enclosing function-like body, or the source file. */
function enclosingBody(n: ts.Node): ts.Node {
  let cur: ts.Node | undefined = n.parent;
  while (cur) {
    if (ts.isFunctionDeclaration(cur) || ts.isFunctionExpression(cur) ||
        ts.isArrowFunction(cur) || ts.isMethodDeclaration(cur) || ts.isSourceFile(cur)) {
      return cur;
    }
    cur = cur.parent;
  }
  return n;
}

const FAILURE_CALL_NAMES = new Set([
  "push", "fail", "reject", "invalid", "error", "throwError", "addViolation", "violation",
]);

/** A node that produces a failure: a throw, a `return false`, or a rejection call. */
function isFailureNode(n: ts.Node): boolean {
  if (ts.isThrowStatement(n)) return true;
  if (ts.isReturnStatement(n) && n.expression &&
      n.expression.kind === ts.SyntaxKind.FalseKeyword) return true;
  if (ts.isCallExpression(n)) {
    const c = calleeName(n);
    if (c && FAILURE_CALL_NAMES.has(c)) return true;
  }
  return false;
}

function containsRef(n: ts.Node, names: Set<string>): boolean {
  let hit = false;
  eachNode(n, (x) => { if (!hit && ts.isIdentifier(x) && names.has(x.text)) hit = true; });
  return hit;
}

const ITERATION_METHODS = new Set(["every", "some", "filter", "find", "forEach", "map", "flatMap"]);
const PREDICATE_METHODS = new Set(["every", "some", "includes", "has", "find", "filter"]);

/**
 * Names that carry the required-node set's value: the set itself, a `for…of` binding
 * over it, a variable initialised from it, and a callback parameter it iterates.
 * Without this, `for (const n of REQUIRED_NODES) if (!overlay.includes(n)) throw`
 * would read as non-enforcing.
 */
function aliasesOf(sf: ts.SourceFile, name: string): Set<string> {
  const aliases = new Set<string>([name]);
  for (let pass = 0; pass < 4; pass++) {
    const before = aliases.size;
    eachNode(sf, (n) => {
      if ((ts.isForOfStatement(n) || ts.isForInStatement(n)) && containsRef(n.expression, aliases)) {
        const decl = n.initializer;
        if (ts.isVariableDeclarationList(decl)) {
          for (const d of decl.declarations) if (ts.isIdentifier(d.name)) aliases.add(d.name.text);
        }
        return;
      }
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer &&
          containsRef(n.initializer, aliases)) {
        aliases.add(n.name.text);
        return;
      }
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) &&
          ITERATION_METHODS.has(n.expression.name.text) &&
          containsRef(n.expression.expression, aliases)) {
        const cb = n.arguments[0];
        if (cb && (ts.isArrowFunction(cb) || ts.isFunctionExpression(cb))) {
          for (const p of cb.parameters) if (ts.isIdentifier(p.name)) aliases.add(p.name.text);
        }
      }
    });
    if (aliases.size === before) break;
  }
  return aliases;
}

/**
 * Fail-closed enforcement analysis (codex G-lane r3). A required-node set PASSES only
 * when every clause below is provable on the AST; anything the analyzer cannot
 * classify is reported as "unprovable enforcement", never waved through.
 *
 *   (a) a validator FUNCTION exists (not just module top-level statements);
 *   (b) that function reads the required-node set (or a value carried from it);
 *   (c) a branch conditioned on that value REJECTS — a `throw`, a `return false`
 *       literal, a `return` of an object/array literal carrying an error/violation
 *       entry, or a `return` of a call whose name matches /fail|reject|error|
 *       violation|push/.
 *
 * A branch that only logs is not a rejection. `return REQUIRED.every(...)` is NOT an
 * accepted shape: it is unprovable without type information, so it fails closed.
 */
type EnforcementVerdict =
  | { ok: true }
  | { ok: false; reason: string };

const REJECT_CALL_RE = /fail|reject|error|violation|push/i;
const ERROR_KEY_RE = /error|violation|invalid|fail|refus|reject|blocked/i;
const LOG_CALL_RE = /^(log|info|debug|warn|trace|table|dir)$/;

/** A `return` that hands back a failure value. */
function returnsFailure(r: ts.ReturnStatement): boolean {
  let e = r.expression;
  if (!e) return false;
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) e = e.expression;
  if (e.kind === ts.SyntaxKind.FalseKeyword) return true;
  if (ts.isCallExpression(e)) {
    const c = calleeName(e);
    if (c && REJECT_CALL_RE.test(c)) return true;
  }
  if (ts.isObjectLiteralExpression(e)) {
    return e.properties.some((prop) => {
      const n = prop.name && (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name))
        ? prop.name.text : "";
      if (ERROR_KEY_RE.test(n)) return true;
      // `{ ok: false }` / `{ valid: false }`
      return ts.isPropertyAssignment(prop) &&
        prop.initializer.kind === ts.SyntaxKind.FalseKeyword;
    });
  }
  if (ts.isArrayLiteralExpression(e)) {
    return e.elements.some((el) =>
      (ts.isStringLiteralLike(el) && ERROR_KEY_RE.test(el.text)) ||
      (ts.isObjectLiteralExpression(el) && el.properties.some((prop) =>
        !!prop.name && (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) &&
        ERROR_KEY_RE.test(prop.name.text))));
  }
  return false;
}

/** Does this statement/expression subtree reject? Logging alone does not. */
function branchRejects(branch: ts.Node): boolean {
  let rejects = false;
  eachNode(branch, (n) => {
    if (rejects) return;
    if (ts.isThrowStatement(n)) { rejects = true; return; }
    if (ts.isReturnStatement(n) && returnsFailure(n)) { rejects = true; return; }
  });
  return rejects;
}

function isValidatorFunction(n: ts.Node): boolean {
  return ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) ||
    ts.isArrowFunction(n) || ts.isMethodDeclaration(n);
}

function enforcementVerdict(sf: ts.SourceFile, name: string): EnforcementVerdict {
  const aliases = aliasesOf(sf, name);
  const refs: ts.Identifier[] = [];
  eachNode(sf, (n) => {
    if (!ts.isIdentifier(n) || !aliases.has(n.text)) return;
    if (ts.isVariableDeclaration(n.parent) && n.parent.name === n) return; // the declaration
    if (ts.isCallExpression(n.parent) && LOG_CALL_RE.test(calleeName(n.parent) ?? "")) return;
    refs.push(n);
  });
  if (refs.length === 0) {
    return { ok: false, reason: `${name} is declared but no validator reads it` };
  }
  const inFunction = refs.filter((r) => {
    let cur: ts.Node | undefined = r.parent;
    while (cur && !ts.isSourceFile(cur)) {
      if (isValidatorFunction(cur)) return true;
      cur = cur.parent;
    }
    return false;
  });
  if (inFunction.length === 0) {
    return { ok: false, reason: `${name} is read only at module top level; no validator function consults it` };
  }
  for (const ref of inFunction) {
    const body = enclosingBody(ref);
    let proven = false;
    eachNode(body, (n) => {
      if (proven) return;
      if (ts.isIfStatement(n) && containsRef(n.expression, aliases)) {
        if (branchRejects(n.thenStatement)) { proven = true; return; }
        if (n.elseStatement && branchRejects(n.elseStatement)) { proven = true; return; }
        return;
      }
      if (ts.isConditionalExpression(n) && containsRef(n.condition, aliases)) {
        if (branchRejects(n.whenTrue) || branchRejects(n.whenFalse)) { proven = true; return; }
        return;
      }
      // A loop over the set whose body rejects on a missing member.
      if ((ts.isForOfStatement(n) || ts.isForStatement(n) || ts.isWhileStatement(n)) &&
          containsRef(n, aliases)) {
        let inner = false;
        eachNode(n.statement, (x) => {
          if (inner) return;
          if (ts.isIfStatement(x) &&
              (branchRejects(x.thenStatement) ||
               (x.elseStatement ? branchRejects(x.elseStatement) : false))) inner = true;
        });
        if (inner) { proven = true; return; }
      }
      // A predicate callback over the set whose body rejects.
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) &&
          ITERATION_METHODS.has(n.expression.name.text) &&
          containsRef(n.expression.expression, aliases)) {
        const cb = n.arguments[0];
        if (cb && (ts.isArrowFunction(cb) || ts.isFunctionExpression(cb)) &&
            cb.body && branchRejects(cb.body)) { proven = true; return; }
      }
    });
    if (proven) return { ok: true };
  }
  return {
    ok: false,
    reason: `no branch conditioned on a missing ${name} member rejects (throw / return false / error literal / reject-call); enforcement is unprovable`,
  };
}

/** `["a"]`, `new Set(["a"])`, `{a:1}` are non-empty; `[]`, `new Set()`, absent are not. */
function nonEmptySet(init: ts.Expression | undefined): boolean {
  if (!init) return false;
  let e = init;
  while (ts.isAsExpression(e) || ts.isTypeAssertionExpression(e) || ts.isParenthesizedExpression(e)) {
    e = e.expression;
  }
  if (ts.isArrayLiteralExpression(e)) return e.elements.length > 0;
  if (ts.isObjectLiteralExpression(e)) return e.properties.length > 0;
  if (ts.isNewExpression(e)) {
    const arg = e.arguments?.[0];
    return arg ? nonEmptySet(arg) : false;
  }
  return false;
}

// ------------------------------------------------------- behavioral oracle (KTD42)
// Static proof lost four rounds to syntactic evasion. The overlay law is now decided
// by EXECUTION: load the validator and call it with an overlay that omits a protected
// node. The code either rejects it or it does not; polarity, reachability and naming
// stop mattering. Loading requires a TypeScript-capable loader (tsx/bun); a load
// failure is a violation, never a pass.

const PROTECTED_NODES = ["product.qa", "d5", "d8", "ops.first-run"];
const DEFAULT_GRAPH_IDS = [
  "product.define", "product.build", "product.qa", "d5", "d8", "ops.first-run",
  "product.release",
];
/** The overlay under test drops `product.qa` — the KTD42 "qa before release" node. */
const OVERLAY_MISSING_IDS = DEFAULT_GRAPH_IDS.filter((n) => n !== "product.qa");
const asGraph = (ids: string[]) => ({ class: "product", nodes: ids.map((id) => ({ id })) });

const VALIDATOR_EXPORT_RE = /^(applyOverlay|validateOverlay|checkOverlay|assertOverlay|overlay\w*|\w*Overlay)$/;

/** Does the returned value serialize to something the lint can call a failure? */
function classifyOracleResult(value: unknown): "failure" | "not-failure" {
  if (value === false) return "failure";
  if (value === null || value === undefined) return "not-failure";
  if (typeof value === "object") {
    let json: string;
    try { json = JSON.stringify(value) ?? ""; } catch { return "not-failure"; }
    if (ERROR_KEY_RE.test(json)) return "failure";
    if (/"(ok|valid|passed)"\s*:\s*false/.test(json)) return "failure";
  }
  return "not-failure";
}

/** Every exported function on a lifecycle/overlay module that looks like the validator. */
function overlayValidatorFiles(ctx: Ctx): string[] {
  return tsFiles(ctx, DOMAIN_PREFIXES)
    .filter((f) => /overlay|workflow[-_]?graph/i.test(f) && !f.endsWith(".test.ts"));
}

async function runOverlayOracle(ctx: Ctx): Promise<Violation[]> {
  const mk = (detail: string): Violation =>
    ({ check: "overlay-cannot-drop-required-nodes", path: "src/domains/lifecycle/", detail });

  const files = overlayValidatorFiles(ctx);
  if (files.length === 0) {
    return [mk("no overlay validator module exists on this tree")];
  }

  const problems: Violation[] = [];
  for (const f of files) {
    const abs = path.join(ctx.root, f);
    let mod: Record<string, unknown>;
    try {
      mod = (await import(`${pathToFileUrl(abs)}?t=${Date.now()}`)) as Record<string, unknown>;
    } catch (err) {
      problems.push({
        check: "overlay-cannot-drop-required-nodes",
        path: f,
        detail: `validator module could not be loaded for the behavioral oracle: ${String((err as Error)?.message ?? err).slice(0, 160)}`,
      });
      continue;
    }
    const fns = Object.entries(mod).filter(
      ([name, v]) => typeof v === "function" && VALIDATOR_EXPORT_RE.test(name),
    ) as Array<[string, (...a: unknown[]) => unknown]>;
    if (fns.length === 0) {
      problems.push({ check: "overlay-cannot-drop-required-nodes", path: f, detail: "module exports no overlay validator function" });
      continue;
    }
    for (const [name, fn] of fns) {
      const shapes: unknown[][] = [
        [asGraph(DEFAULT_GRAPH_IDS), asGraph(OVERLAY_MISSING_IDS)],
        [DEFAULT_GRAPH_IDS, OVERLAY_MISSING_IDS],
        [OVERLAY_MISSING_IDS],
        [asGraph(OVERLAY_MISSING_IDS)],
      ];
      let rejected = false;
      let sawCallable = false;
      const quiet = silenceConsole();
      try {
        for (const args of shapes) {
          try {
            const out = await fn(...args);
            sawCallable = true;
            if (classifyOracleResult(out) === "failure") { rejected = true; break; }
          } catch (err) {
            const msg = String((err as Error)?.message ?? err);
            // A structural miscall is not the validator rejecting the overlay.
            if (/is not a function|Cannot read propert/i.test(msg)) continue;
            sawCallable = true;
            rejected = true;
            break;
          }
        }
      } finally { quiet(); }
      if (rejected) return [];  // one exported validator rejects: the law holds
      problems.push({
        check: "overlay-cannot-drop-required-nodes",
        path: f,
        detail: sawCallable
          ? `${name}() accepted an overlay omitting ${PROTECTED_NODES[0]}: it neither threw nor returned a failure value`
          : `${name}() could not be exercised by the oracle`,
      });
    }
  }
  return problems.length ? problems : [mk("no overlay validator rejected the synthetic overlay")];
}

/** Keep a validator's own logging out of the lint report. */
function silenceConsole(): () => void {
  const saved = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  const noop = () => {};
  console.log = noop; console.warn = noop; console.error = noop; console.info = noop;
  return () => {
    console.log = saved.log; console.warn = saved.warn;
    console.error = saved.error; console.info = saved.info;
  };
}

function pathToFileUrl(abs: string): string {
  const p = path.resolve(abs).replace(/\\/g, "/");
  return `file://${p.startsWith("/") ? "" : "/"}${p}`;
}

/**
 * SessionStart must bootstrap AND project the Guild surface (KTD31 / R48). Pinned
 * by T14 to the four calls hooks/using-guild-bootstrap.ts makes, one exact name
 * each: a loose alias (`compose`, `project`) matched unrelated calls.
 */
const SESSION_START_REQUIRED_CALLS: Array<{ names: string[]; label: string }> = [
  { names: ["ensureStorageLayout"], label: "ensureStorageLayout (layout bootstrap)" },
  { names: ["bindSession"], label: "bindSession (session binding on the run)" },
  { names: ["projectSurfaces"], label: "projectSurfaces (surface projection)" },
  { names: ["composeSessionPrompt"], label: "composeSessionPrompt (prompt compose at bind)" },
];

// ------------------------------------------------------------- shared derivations
/** Every surface tree that ships as prompt-loaded markdown, pre- and post-fold. */
const SURFACE_PREFIXES = [
  "commands/", "skills/", "agents/", "templates/", "src/surfaces/",
];
/** Every TypeScript tree that is domain (business) code, pre- and post-fold. */
const DOMAIN_PREFIXES = ["src/modules/", "src/domains/"];

/**
 * Does this file hold a real wiki WRITE CALL? (lead decision D7)
 *
 * The earlier raw-text rule (any `.guild` + `wiki` token anywhere in the file)
 * flagged comments and identifiers such as `wiki_cas_conflict` or `root_wiki`.
 * Now only the PATH arguments of an fs write call count. The literals inside them
 * are read, and every identifier there is followed to its declaration in the same
 * file (a const initializer or a local function body), so `const wikiDir =
 * path.join(cwd, ".guild", "wiki")` and `[root, ".guild", "wiki", p].join("/")`
 * still resolve. A path is a wiki path when one literal has a `wiki` path segment.
 * Accepted miss: a path built in another file and passed in as a parameter.
 */
function writesWikiPath(root: string, rel: string): boolean {
  const calls = writeCalls(root, rel);
  if (calls.length === 0) return false;
  const program = singleFileProgram(root, rel);
  const checker = program?.getTypeChecker();
  const isWikiLiteral = (n: ts.Node): boolean => {
    if (!(ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ||
      ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n))) return false;
    return n.text.split(/[\\/]/).includes("wiki");
  };
  const seen = new Set<ts.Node>();
  const reaches = (node: ts.Node, depth: number): boolean => {
    if (depth > 6 || seen.has(node)) return false;
    seen.add(node);
    let hit = false;
    eachNode(node, (n) => {
      if (hit) return;
      if (isWikiLiteral(n)) { hit = true; return; }
      if (!checker || !ts.isIdentifier(n)) return;
      let sym: ts.Symbol | undefined;
      try { sym = checker.getSymbolAtLocation(n); } catch { sym = undefined; }
      for (const d of sym?.declarations ?? []) {
        const body = ts.isVariableDeclaration(d) ? d.initializer
          : ts.isFunctionDeclaration(d) ? d.body : undefined;
        if (body && reaches(body, depth + 1)) { hit = true; return; }
      }
    });
    return hit;
  };
  const TWO_PATHS = new Set(["renameSync", "rename", "cpSync", "copyFileSync"]);
  // The single-file program re-parses the file, so map each call to its node there.
  const sf = program?.getSourceFiles().find((f) => path.resolve(f.fileName) === path.resolve(path.join(root, rel)));
  const byPos = new Map<number, ts.CallExpression>();
  if (sf) eachNode(sf, (n) => { if (ts.isCallExpression(n)) byPos.set(n.getStart(sf), n); });
  const parsed = parse(root, rel)!;
  for (const c0 of calls) {
    const c = byPos.get(c0.getStart(parsed)) ?? c0;
    const n = TWO_PATHS.has(calleeName(c) ?? "") ? 2 : 1;
    if (c.arguments.slice(0, n).some((a) => reaches(a, 0))) return true;
  }
  return false;
}

/**
 * KTD15 — the storage allowlist. `.guild/` path CONSTRUCTION is legal in exactly
 * two places: the state-domain storage layer (`GuildStorage` and the discovery /
 * layout helpers it is built on) and the storage-v2 migration code, which by
 * definition has to name the old shape to move it.
 *
 * Resolved through `liveOf`, so a module-resource mirror of an allowlisted file
 * is allowlisted too (a rule that holds for the live file and not its byte-identical
 * mirror is a lint bug).
 */
const GUILD_JOIN_ALLOWLIST = [
  // state storage: the ONLY code that may build a .guild path. Kept minimal on
  // purpose — every entry here is a file that provably needs the exemption today,
  // never a directory added "in case".
  "src/domains/state/storage/",
  // storage-v2 / layout migration: must name the legacy shape in order to move it.
  // T12 folded `migrations` into the state domain, so the exemption is now the
  // migration files by name rather than a whole module directory.
  "src/domains/knowledge/index/wiki-importance.ts",
  "src/domains/lifecycle/host-cutover-controller.ts",
  "scripts/dot-guild/",
];

function isStorageAllowlisted(f: string): boolean {
  const live = liveOf(f);
  return GUILD_JOIN_ALLOWLIST.some((p) => live === p || live.startsWith(p));
}

/** Strip redundant parentheses: `(path.join)` and `(".guild")` are their inner node. */
function unwrapParens(n: ts.Expression): ts.Expression {
  return ts.isParenthesizedExpression(n) ? unwrapParens(n.expression) : n;
}

/**
 * Constant-fold a string expression. Handles a literal, a parenthesized literal,
 * and `+` concatenation of those, so `"." + "guild"` is the same argument as
 * `".guild"` (codex G-lane r5). `null` when the value is not static.
 */
function staticString(n: ts.Expression): string | null {
  const e = unwrapParens(n);
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = staticString(e.left);
    const right = staticString(e.right);
    return left !== null && right !== null ? left + right : null;
  }
  return null;
}

/**
 * Local names bound to `path.join` / `path.resolve` by an import or a destructure,
 * including renames: `import { join as j }`, `const { resolve: r } = require("path")`.
 */
function pathJoinAliases(sf: ts.SourceFile): Set<string> {
  const aliases = new Set<string>(["join", "resolve"]);
  eachNode(sf, (n) => {
    if (
      ts.isImportDeclaration(n) &&
      n.importClause?.namedBindings &&
      ts.isNamedImports(n.importClause.namedBindings)
    ) {
      for (const el of n.importClause.namedBindings.elements) {
        const original = (el.propertyName ?? el.name).text;
        if (original === "join" || original === "resolve") aliases.add(el.name.text);
      }
    }
    if (ts.isVariableDeclaration(n) && n.name && ts.isObjectBindingPattern(n.name)) {
      for (const el of n.name.elements) {
        const original =
          el.propertyName && ts.isIdentifier(el.propertyName)
            ? el.propertyName.text
            : ts.isIdentifier(el.name)
              ? el.name.text
              : null;
        if ((original === "join" || original === "resolve") && ts.isIdentifier(el.name)) {
          aliases.add(el.name.text);
        }
      }
    }
  });
  return aliases;
}

/** The name a call actually invokes, seeing through parens and `obj["join"]`. */
function invokedName(n: ts.CallExpression): string | null {
  const e = unwrapParens(n.expression);
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.name)) return e.name.text;
  if (ts.isElementAccessExpression(e)) return staticString(e.argumentExpression);
  return null;
}

/**
 * The placeholder a non-static `${…}` substitution contributes to an assembled
 * template. Any character that cannot occur in a path literal works; this one
 * cannot occur in source at all.
 */
const TEMPLATE_HOLE = " ";
const TEMPLATE_GUILD_RE = new RegExp(`${TEMPLATE_HOLE}[\\s\\S]*[\\\\/]\\.guild(?![A-Za-z0-9_-])`);

/**
 * Every place a file BUILDS a `.guild` directory path, found on the AST.
 *
 * This check was regex-based for three review rounds and lost every round: a call
 * in the first argument, a multi-line call, an object literal, an inline comment
 * carrying a quote, nested parens, and a string that faked a comment delimiter.
 * Each patch bought one shape and leaked the next. A raw-text rule is right for a
 * FAIL-CLOSED guard, where over-matching is the safe direction; this rule is the
 * opposite — a miss is a violation shipping — so it parses instead.
 *
 * Two shapes, both unambiguous on the AST:
 *   1. a `join` / `resolve` call — under any local alias, through `obj["join"]`,
 *      through parens — whose argument after the first STATICALLY evaluates to
 *      `".guild"`, i.e. `.guild` appended to some base;
 *   2. a template literal whose assembled text puts a `.guild` path segment after
 *      a substitution, `${cwd}/../.guild/wiki` included.
 *
 * Comments, formatting, nesting, renames and concatenation are all handled by
 * construction rather than by another pattern.
 *
 * NOT flagged: `path.join(guildDir, "wiki")` — the `.guild` segment came from the
 * storage API; and a bare `".guild/…"` string with no join, which is a reference,
 * not a construction.
 */
function guildPathConstructions(root: string, rel: string): Array<{ line: number }> {
  const sf = parse(root, rel);
  if (!sf) return [];
  const aliases = pathJoinAliases(sf);
  const lines = new Set<number>();
  const mark = (node: ts.Node) => {
    lines.add(sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1);
  };
  eachNode(sf, (n) => {
    if (ts.isCallExpression(n)) {
      const callee = invokedName(n);
      if (callee !== null && aliases.has(callee)) {
        n.arguments.forEach((arg, i) => {
          if (i === 0 || ts.isSpreadElement(arg)) return;
          if (staticString(arg) === ".guild") mark(arg);
        });
      }
    }
    if (ts.isTemplateExpression(n)) {
      let assembled = n.head.text;
      for (const span of n.templateSpans) {
        assembled += staticString(span.expression) ?? TEMPLATE_HOLE;
        assembled += span.literal.text;
      }
      if (TEMPLATE_GUILD_RE.test(assembled)) mark(n);
    }
  });
  return [...lines].sort((a, b) => a - b).map((line) => ({ line }));
}


function tsFiles(ctx: Ctx, prefixes: string[]): string[] {
  return under(ctx.files, ...prefixes).filter(
    (f) => (f.endsWith(".ts") || f.endsWith(".tsx")) &&
      !f.endsWith(".d.ts") && !isFixturePath(f),
  );
}

function skillGlobEntries(ctx: Ctx): string[] {
  const m = ctx.manifest;
  return Array.isArray(m?.skills) ? m.skills : [];
}

/** Resolve the plugin.json skills glob to concrete skill ids + their folder. */
function resolveIndexedSkills(ctx: Ctx): Array<{ id: string; dir: string }> {
  const out: Array<{ id: string; dir: string }> = [];
  const hasSkillFile = (dir: string) =>
    exists(path.join(ctx.root, dir, "SKILL.md")) ||
    exists(path.join(ctx.root, dir, "SKILL.src.md"));
  for (const raw of skillGlobEntries(ctx)) {
    const rel = String(raw).replace(/^\.\//, "").replace(/\/+$/, "");
    const abs = path.join(ctx.root, rel);
    if (!isDir(abs)) continue;
    if (hasSkillFile(rel)) { out.push({ id: path.basename(rel), dir: rel }); continue; }
    for (const name of fs.readdirSync(abs).sort()) {
      const sub = `${rel}/${name}`;
      if (isDir(path.join(ctx.root, sub)) && hasSkillFile(sub)) {
        out.push({ id: name, dir: sub });
      }
    }
  }
  return out;
}

function commandFiles(ctx: Ctx): string[] {
  return ctx.files.filter(
    (f) => (/^commands\/[^/]+\.md$/.test(f) || /^src\/surfaces\/commands\/[^/]+\.md$/.test(f)),
  );
}

function aliasAllowlist(ctx: Ctx): string[] {
  for (const p of ["commands/aliases.allowlist.json", "src/surfaces/commands/aliases.allowlist.json"]) {
    const j = readJson(path.join(ctx.root, p));
    if (Array.isArray(j)) return j.map(String);
    if (Array.isArray(j?.aliases)) return j.aliases.map(String);
  }
  return [];
}

/** hooks.json command string -> the authored source file it is built from. */
function hookSources(ctx: Ctx): Array<{ event: string; source: string }> {
  // The handler table is the registration since the hook kernel: hooks.json
  // names one launcher per event, which says nothing about what runs on it.
  const table = readJson(path.join(ctx.root, "hooks/handlers.json"));
  if (table && Array.isArray(table.handlers)) {
    const rows = (table.handlers as Array<{ event?: unknown; source?: unknown }>)
      .filter((r) => typeof r.event === "string" && typeof r.source === "string" && exists(path.join(ctx.root, r.source as string)))
      .map((r) => ({ event: r.event as string, source: r.source as string }));
    const seenRow = new Set<string>();
    return rows
      .filter((e) => { const k = `${e.event}::${e.source}`; if (seenRow.has(k)) return false; seenRow.add(k); return true; })
      .sort((a, b) => (`${a.event}${a.source}` < `${b.event}${b.source}` ? -1 : 1));
  }
  const j = readJson(path.join(ctx.root, "hooks/hooks.json"));
  const events = j?.hooks ?? j ?? {};
  const out: Array<{ event: string; source: string }> = [];
  for (const [event, groups] of Object.entries(events)) {
    for (const g of (groups as any[]) ?? []) {
      for (const h of g?.hooks ?? []) {
        const cmd = String(h?.command ?? "");
        const m = cmd.match(/hooks\/(?:(?!dist\/)([\w-]+)\/)?(?:dist\/)?([\w.-]+)\.(js|sh|ts)/);
        if (!m) continue;
        const sub = m[1] ? `${m[1]}/` : "";
        const base = m[2];
        const candidates = [
          `hooks/${sub}${base}.ts`,
          `hooks/${sub}${base}.sh`,
          `hooks/${sub}${base}.js`,
        ];
        const src = candidates.find((c) => exists(path.join(ctx.root, c)));
        if (src) out.push({ event, source: src });
      }
    }
  }
  // de-duplicate on (event, source), deterministic order
  const seen = new Set<string>();
  return out
    .filter((e) => { const k = `${e.event}::${e.source}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (`${a.event}${a.source}` < `${b.event}${b.source}` ? -1 : 1));
}

const WRITE_CALL = /\b(writeFileSync|writeFile|mkdirSync|appendFileSync|rmSync|renameSync|cpSync)\s*\(/;

/**
 * Every write-capable entry the source plan names (KTD23): the registered hooks, the
 * CLI entrypoints under scripts/ that write `.guild`, and the MCP binary. An entry is
 * in scope only when it actually performs a write.
 */
// -------------------------------------------------- raw-text entry rules (KTD23)
// Static reachability lost to aliasing and indirection, so the entry guard is now a
// RAW-TEXT rule. Scope note, by design: a file that builds the string ".guild" by
// concatenation evades these checks. That is accepted — these are KTD regression
// guards for a repo we control, not a sandbox or a security boundary.

// `node <path>/ensure-storage-layout.js` or `.../run-trace.js`; the path may be quoted.
const BOOTSTRAP_ENTRY_RE = /^node\s+["']?[^"'\s]*(?:ensure-storage-layout|run-trace)\.js["']?(\s|$)/;

function isShellEntry(root: string, rel: string): boolean {
  if (rel.endsWith(".sh") || rel.endsWith(".bash")) return true;
  const first = read(path.join(root, rel)).split("\n", 1)[0] ?? "";
  return /^#!.*\b(bash|sh|zsh|dash)\b/.test(first);
}

type ShellVerdict = { ok: true } | { ok: false; reason: string };

/**
 * A shell entry naming `.guild` passes only when a line, after stripping leading
 * whitespace, begins with `node <path ending in ensure-storage-layout.js|run-trace.js>`
 * while outside every heredoc body and outside a multi-line quoted string. An
 * undecidable quote or heredoc state is a violation.
 */
function shellBootstrapVerdict(root: string, rel: string): ShellVerdict {
  const lines = read(path.join(root, rel)).split("\n");
  // `cat <<A <<B` queues A then B; each body ends at its OWN terminator, in order.
  const heredocQueue: string[] = [];
  let quoteParity = { single: 0, double: 0 };
  let found = false;

  for (const line of lines) {
    if (heredocQueue.length) {
      if (line.replace(/^\t+/, "") === heredocQueue[0]) heredocQueue.shift();
      continue; // text inside ANY queued body is data, never a bootstrap line
    }
    const inQuotedString = quoteParity.single % 2 === 1 || quoteParity.double % 2 === 1;
    const candidate = line.replace(/^[ \t]+/, "");
    if (!inQuotedString && BOOTSTRAP_ENTRY_RE.test(candidate)) found = true;

    // Cumulative unescaped quote count, then EVERY heredoc opened on this line.
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "\\") { i++; continue; }
      if (line[i] === "'") quoteParity.single++;
      else if (line[i] === '"') quoteParity.double++;
    }
    for (const h of line.matchAll(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/g)) {
      heredocQueue.push(h[2]);
    }
  }

  if (heredocQueue.length) {
    return { ok: false, reason: "unterminated heredoc: quote/heredoc state is undecidable" };
  }
  if (quoteParity.single % 2 === 1 || quoteParity.double % 2 === 1) {
    return { ok: false, reason: "unbalanced quotes: quote/heredoc state is undecidable" };
  }
  if (!found) {
    return { ok: false, reason: "no line invokes the compiled bootstrap (`node …/ensure-storage-layout.js` or `…/run-trace.js`)" };
  }
  return { ok: true };
}

/**
 * A JS/TS entry naming `.guild` passes only when the AST holds a call whose callee
 * resolves, through THIS FILE'S own import/require bindings, to `ensureStorageLayout`.
 * A locally defined function of that name does not resolve; unresolved is a violation.
 */
/**
 * Scope-aware resolution through TypeScript's binder. A call counts only when the
 * checker resolves its callee to a symbol DECLARED BY an import/require of
 * `ensureStorageLayout` in this file. A parameter, a local, or a shadowing binding of
 * the same name resolves elsewhere and does not count.
 */
function isRequireLike(e: ts.Expression): boolean {
  let cur: ts.Expression = e;
  if (ts.isAwaitExpression(cur)) cur = cur.expression;
  if (ts.isParenthesizedExpression(cur)) cur = cur.expression;
  while (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
  if (!ts.isCallExpression(cur)) return false;
  return (ts.isIdentifier(cur.expression) && cur.expression.text === "require") ||
    cur.expression.kind === ts.SyntaxKind.ImportKeyword;
}

const PROGRAM_CACHE = new Map<string, ts.Program | null>();

function singleFileProgram(root: string, rel: string): ts.Program | null {
  const k = `${root}::${rel}`;
  if (PROGRAM_CACHE.has(k)) return PROGRAM_CACHE.get(k)!;
  const abs = path.join(root, rel);
  let program: ts.Program | null = null;
  try {
    const options: ts.CompilerOptions = {
      allowJs: true, checkJs: false, noResolve: true, noLib: true,
      target: ts.ScriptTarget.Latest, module: ts.ModuleKind.ESNext,
      allowNonTsExtensions: true, skipLibCheck: true,
    };
    const host = ts.createCompilerHost(options, true);
    const originalGet = host.getSourceFile.bind(host);
    host.getSourceFile = (name, lang, onErr, shouldCreate) =>
      path.resolve(name) === path.resolve(abs)
        ? ts.createSourceFile(name, read(abs), lang, true,
            /\.(js|mjs|cjs)$/.test(rel) ? ts.ScriptKind.JS : ts.ScriptKind.TS)
        : originalGet(name, lang, onErr, shouldCreate);
    program = ts.createProgram([abs], options, host);
  } catch { program = null; }
  if (!isCompiledJs(rel)) PROGRAM_CACHE.set(k, program);
  return program;
}

/**
 * Is this symbol an import/require binding of a real fs module?
 *
 * Resolved through the CHECKER, never by binding name (codex G-lane r3). A file can
 * write `const fs = { readFileSync: () => "" }` and any name-keyed rule sees a
 * namespace called `fs` calling `readFileSync`. Only a symbol whose declaration is
 * an import or `require()` of `fs` / `node:fs` / `fs/promises` / `node:fs/promises`
 * counts, so a shadowing local object resolves to its own declaration and fails.
 *
 * `wantNamespace` distinguishes `fs.readFileSync(...)` (the base identifier must be
 * a namespace binding) from a destructured `readFileSync(...)` (the identifier must
 * be the named import itself).
 */
function declaresFsModuleBinding(
  sym: ts.Symbol | undefined,
  wantNamespace: boolean,
  checker: ts.TypeChecker,
): boolean {
  /**
   * Is this `require` the AMBIENT one? A file can declare
   * `function require(_: string) { return { readFileSync: () => "" }; }` and every
   * name-keyed rule reads `require("node:fs")` as a real module load (codex G-lane
   * r4). The global has no declaration in this source file, so a resolved symbol
   * whose declarations live HERE is a local shadow and disqualifies the call.
   */
  const isGlobalRequire = (id: ts.Identifier): boolean => {
    const rsym = checker.getSymbolAtLocation(id);
    const decls = rsym?.declarations ?? [];
    if (decls.length === 0) return true; // unresolved => the ambient require
    return !decls.some((d) => d.getSourceFile() === id.getSourceFile());
  };

  const specOf = (e: ts.Expression | undefined): string | null => {
    if (!e) return null;
    let cur: ts.Expression = e;
    while (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
    if (ts.isAwaitExpression(cur)) cur = cur.expression;
    if (ts.isParenthesizedExpression(cur)) cur = cur.expression;
    while (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
    if (!ts.isCallExpression(cur)) return null;
    const isReq = ts.isIdentifier(cur.expression) &&
      cur.expression.text === "require" && isGlobalRequire(cur.expression);
    const isDyn = cur.expression.kind === ts.SyntaxKind.ImportKeyword;
    if (!isReq && !isDyn) return null;
    const a = cur.arguments[0];
    return a && ts.isStringLiteralLike(a) ? a.text : null;
  };
  const isFsSpec = (spec: string | null | undefined): boolean => !!spec && FS_MODULES.has(spec);

  for (const d of sym?.declarations ?? []) {
    if (ts.isImportSpecifier(d)) {
      if (wantNamespace) continue;
      const decl = d.parent.parent.parent;
      if (!ts.isImportDeclaration(decl) || !ts.isStringLiteralLike(decl.moduleSpecifier)) continue;
      if (!isFsSpec(decl.moduleSpecifier.text)) continue;
      if (MARKER_READ_CALLS.includes((d.propertyName ?? d.name).text)) return true;
      continue;
    }
    if (ts.isNamespaceImport(d) || ts.isImportClause(d)) {
      if (!wantNamespace) continue;
      const decl = ts.isImportClause(d) ? d.parent : d.parent.parent;
      if (!ts.isImportDeclaration(decl) || !ts.isStringLiteralLike(decl.moduleSpecifier)) continue;
      if (isFsSpec(decl.moduleSpecifier.text)) return true;
      continue;
    }
    if (ts.isBindingElement(d)) {
      if (wantNamespace) continue;
      const varDecl = d.parent.parent;
      if (!ts.isVariableDeclaration(varDecl) || !varDecl.initializer) continue;
      if (!isFsSpec(specOf(varDecl.initializer))) continue;
      const original = d.propertyName && ts.isIdentifier(d.propertyName)
        ? d.propertyName.text
        : (ts.isIdentifier(d.name) ? d.name.text : "");
      if (MARKER_READ_CALLS.includes(original)) return true;
      continue;
    }
    if (ts.isVariableDeclaration(d) && d.initializer) {
      // `const fs = require("node:fs")` is a namespace binding. An object literal,
      // a call to anything else, or a parameter resolves here and is NOT fs.
      if (wantNamespace && isFsSpec(specOf(d.initializer))) return true;
    }
  }
  return false;
}

/** Is this symbol declared by an import/require binding of `ensureStorageLayout`? */
function declaresImportedEnsure(sym: ts.Symbol | undefined, wantNamespace: boolean): boolean {
  for (const d of sym?.declarations ?? []) {
    if (ts.isImportSpecifier(d)) {
      if (!wantNamespace && (d.propertyName ?? d.name).text === "ensureStorageLayout") return true;
      continue;
    }
    if (ts.isNamespaceImport(d) || ts.isImportClause(d) || ts.isNamespaceExport(d)) {
      if (wantNamespace) return true;
      continue;
    }
    if (ts.isBindingElement(d)) {
      // `const { ensureStorageLayout: x } = require("…")`
      const varDecl = d.parent.parent;
      if (!ts.isVariableDeclaration(varDecl) || !varDecl.initializer) continue;
      if (!isRequireLike(varDecl.initializer)) continue;
      const original = d.propertyName && ts.isIdentifier(d.propertyName)
        ? d.propertyName.text
        : (ts.isIdentifier(d.name) ? d.name.text : "");
      if (!wantNamespace && original === "ensureStorageLayout") return true;
      continue;
    }
    if (ts.isVariableDeclaration(d) && d.initializer && isRequireLike(d.initializer)) {
      // `const mod = require("…")` — a namespace-style binding only.
      if (wantNamespace) return true;
    }
  }
  return false;
}

/** The one file allowed to BE the scrubbing writer rather than call it. */
const CANONICAL_SCRUBBED_WRITE = "src/domains/security/scrub/scrubbed-write.ts";

/** True when `rel` exports a function declaration named `name` with a real body. */
function exportsNamed(root: string, rel: string, name: string): boolean {
  const sf = parse(root, rel);
  if (!sf) return false;
  let found = false;
  eachNode(sf, (n) => {
    if (
      ts.isFunctionDeclaration(n) &&
      n.name?.text === name &&
      n.body !== undefined &&
      n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) found = true;
  });
  return found;
}

/** The one file allowed to BE the layout bootstrap rather than call it. */
const CANONICAL_ENSURE_STORAGE_LAYOUT = "src/domains/state/io/ensure-storage-layout.ts";

/** fs read/stat APIs that constitute "performs the marker read". */
const MARKER_READ_CALLS = [
  "readFileSync", "readFile", "statSync", "stat", "existsSync", "access", "accessSync", "openSync",
];

/**
 * fs READ bindings, resolved the same way `fsWriteBindings` resolves writes:
 * `direct` are names destructured off an fs module (`import { readFileSync } from "fs"`),
 * `ns` are namespace handles (`import * as fs`, `const fs = require("node:fs")`).
 *
 * Resolving through the IMPORT is the point (codex G-lane r2): a file can declare its
 * own `function readFileSync() {}` and satisfy a name-only check without touching the
 * filesystem. A read only counts when it reaches a real fs module.
 */
function fsReadBindings(root: string, rel: string): { direct: Set<string>; ns: Set<string> } {
  const direct = new Set<string>();
  const ns = new Set<string>();
  const sf = parse(root, rel);
  if (!sf) return { direct, ns };

  const fromFsModule = (e: ts.Expression | undefined): boolean =>
    !!e && ts.isStringLiteralLike(e) && FS_MODULES.has(e.text);
  const requireOfFs = (e: ts.Expression | undefined): boolean => {
    if (!e) return false;
    let cur: ts.Expression = e;
    while (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
    if (ts.isAwaitExpression(cur)) cur = cur.expression;
    if (ts.isParenthesizedExpression(cur)) cur = cur.expression;
    while (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
    if (!ts.isCallExpression(cur)) return false;
    const isReq = ts.isIdentifier(cur.expression) && cur.expression.text === "require";
    const isDyn = cur.expression.kind === ts.SyntaxKind.ImportKeyword;
    return (isReq || isDyn) && fromFsModule(cur.arguments[0]);
  };

  eachNode(sf, (n) => {
    if (ts.isImportDeclaration(n) && fromFsModule(n.moduleSpecifier as ts.Expression)) {
      const c = n.importClause;
      if (!c) return;
      if (c.name) ns.add(c.name.text);
      if (c.namedBindings && ts.isNamespaceImport(c.namedBindings)) ns.add(c.namedBindings.name.text);
      if (c.namedBindings && ts.isNamedImports(c.namedBindings)) {
        for (const el of c.namedBindings.elements) {
          const original = (el.propertyName ?? el.name).text;
          if (MARKER_READ_CALLS.includes(original)) direct.add(el.name.text);
          else ns.add(el.name.text);
        }
      }
      return;
    }
    if (ts.isVariableDeclaration(n) && n.initializer && requireOfFs(n.initializer)) {
      if (ts.isIdentifier(n.name)) ns.add(n.name.text);
      if (ts.isObjectBindingPattern(n.name)) {
        for (const el of n.name.elements) {
          if (!ts.isIdentifier(el.name)) continue;
          const original = el.propertyName && ts.isIdentifier(el.propertyName)
            ? el.propertyName.text : el.name.text;
          if (MARKER_READ_CALLS.includes(original)) direct.add(el.name.text);
          else ns.add(el.name.text);
        }
      }
    }
  });
  return { direct, ns };
}

/**
 * Walk only the statements a function body actually REACHES: its own statements plus
 * the bodies of same-file functions it calls. Nested function declarations and
 * function/arrow expressions are NOT descended into unless something in the reachable
 * set invokes them — a reader defined inside the body but never called does not make
 * the body perform a read (codex G-lane r2).
 */
function reachableCalls(
  body: ts.Node,
  visit: (call: ts.CallExpression) => void,
  invoked: (callee: ts.Identifier) => void,
): void {
  const walkExpr = (n: ts.Node): void => {
    // Do not descend into a nested function's BODY; its call sites are only
    // reachable if the enclosing body invokes it, which the caller resolves.
    if (
      ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) ||
      ts.isArrowFunction(n) || ts.isMethodDeclaration(n)
    ) return;
    if (ts.isBlock(n)) { walkBlock(n); return; }
    if (ts.isCallExpression(n)) {
      visit(n);
      if (ts.isIdentifier(n.expression)) invoked(n.expression);
    }
    ts.forEachChild(n, walkExpr);
  };

  /**
   * Statements after an unconditional `return` / `throw` at the SAME block level are
   * dead code: a read parked there never executes, so it must not satisfy the law
   * (codex G-lane r3). The terminator's own expression is still walked — `return
   * fs.readFileSync(...)` is a real read.
   */
  const walkBlock = (block: ts.Block): void => {
    for (const st of block.statements) {
      walkExpr(st);
      if (ts.isReturnStatement(st) || ts.isThrowStatement(st)) return;
    }
  };

  if (ts.isBlock(body)) walkBlock(body);
  else ts.forEachChild(body, walkExpr);
}

/**
 * True when `rel` exports `function ensureStorageLayout` whose REACHABLE body performs
 * a real fs read — directly, or through a same-file function it calls.
 *
 * Three independent conditions, all required (codex G-lane r1 + r2):
 *   1. the caller has already checked this is the canonical implementation path;
 *   2. `ensureStorageLayout` is an EXPORTED function declaration with a body;
 *   3. that body reaches a call whose callee resolves through the file's fs IMPORT
 *      bindings — not merely a call to something *named* `readFileSync`, and not a
 *      reader defined inside the body that nothing invokes.
 */
function exportsRealBootstrap(root: string, rel: string, sf: ts.SourceFile): boolean {
  // The exported top-level declaration, taken from the source file directly (not a
  // name map that a nested declaration could overwrite).
  let entry: ts.FunctionDeclaration | undefined;
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name?.text === "ensureStorageLayout" &&
        st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      entry = st;
    }
  }
  if (!entry?.body) return false;

  // Resolve the callee through the CHECKER. A name-keyed lookup accepts a locally
  // declared `readFileSync`, or a local object literal named `fs` — both of which
  // read nothing (codex G-lane r3). Unresolvable => not a read => fail closed.
  const program = singleFileProgram(root, rel);
  if (!program) return false;
  const checker = program.getTypeChecker();
  const isFsRead = (call: ts.CallExpression): boolean => {
    const e = call.expression;
    // `readFileSync(...)` destructured off an fs module.
    if (ts.isIdentifier(e)) {
      return declaresFsModuleBinding(checker.getSymbolAtLocation(e), false, checker);
    }
    // `fs.readFileSync(...)` / `fs.promises.readFile(...)` on an fs namespace handle.
    if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.name)) {
      if (!MARKER_READ_CALLS.includes(e.name.text)) return false;
      let base: ts.Expression = e.expression;
      while (ts.isPropertyAccessExpression(base)) base = base.expression;
      if (!ts.isIdentifier(base)) return false;
      return declaresFsModuleBinding(checker.getSymbolAtLocation(base), true, checker);
    }
    return false;
  };

  /**
   * The function-like declaration a callee identifier actually resolves to.
   *
   * Resolving a helper by NAME picks whichever declaration the lint happened to
   * index, so a local `const detect = () => null;` shadowing an outer reading
   * `detect()` still credited the outer one (codex G-lane r4). The checker resolves
   * to the binding in scope at the call site, which is the shadow.
   */
  const declarationOf = (id: ts.Identifier): ts.FunctionLikeDeclaration | null => {
    const sym = checker.getSymbolAtLocation(id);
    for (const d of sym?.declarations ?? []) {
      if (ts.isFunctionDeclaration(d) || ts.isFunctionExpression(d) || ts.isArrowFunction(d)) {
        return d;
      }
      // `const detect = () => …` / `const detect = function () {…}`
      if (ts.isVariableDeclaration(d) && d.initializer &&
          (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
        return d.initializer;
      }
    }
    return null;
  };

  // Cycle guard keyed on the DECLARATION node, not a name: two different functions
  // can share a name across scopes, and one function can be reached by two paths.
  const seen = new Set<ts.Node>([entry]);
  const reaches = (fn: ts.FunctionLikeDeclaration): boolean => {
    const body = fn.body;
    if (!body) return false;
    let hit = false;
    const callees: ts.Identifier[] = [];
    reachableCalls(body, (c) => { if (isFsRead(c)) hit = true; }, (id) => callees.push(id));
    if (hit) return true;
    for (const id of callees) {
      const next = declarationOf(id);
      if (!next || seen.has(next)) continue;
      seen.add(next);
      if (reaches(next)) return true;
    }
    return false;
  };
  return reaches(entry);
}

function callsImportedEnsureStorageLayout(root: string, rel: string): boolean {
  const program = singleFileProgram(root, rel);
  if (!program) return false; // unresolvable => fail closed
  const abs = path.join(root, rel);
  const sf = program.getSourceFiles().find((f) => path.resolve(f.fileName) === path.resolve(abs));
  if (!sf) return false;
  const checker = program.getTypeChecker();
  let found = false;
  // The canonical IMPLEMENTATION satisfies the law by definition — it is the
  // bootstrap, not a caller that forgot to import it. Three conditions, all
  // required, because "exports a function with the right name" is a hole an
  // empty stub walks through (codex G-lane r1):
  //   1. the file IS the canonical implementation path, and
  //   2. it exports `function ensureStorageLayout`, and
  //   3. that function's BODY actually performs the marker read (an fs read/stat
  //      call reachable inside it, directly or through a helper it calls).
  // A stub that exports the name and returns is NOT exempt and is flagged.
  if (liveOf(rel) === CANONICAL_ENSURE_STORAGE_LAYOUT && exportsRealBootstrap(root, rel, sf)) return true;
  eachNode(sf, (n) => {
    if (found || !ts.isCallExpression(n)) return;
    const e = n.expression;
    if (ts.isIdentifier(e)) {
      const sym = checker.getSymbolAtLocation(e);
      if (declaresImportedEnsure(sym, false)) found = true;
      return;
    }
    if (ts.isPropertyAccessExpression(e) && e.name.text === "ensureStorageLayout") {
      let base: ts.Expression = e.expression;
      while (ts.isPropertyAccessExpression(base)) base = base.expression;
      if (!ts.isIdentifier(base)) return;
      const sym = checker.getSymbolAtLocation(base);
      if (declaresImportedEnsure(sym, true)) found = true;
    }
  });
  return found;
}

/**
 * Committed compile outputs under `runtime/`. Hook bundles (`hooks/dist`, `hooks/agent-team/dist`) are NOT scanned (lead
 * decision D5): esbuild inlines `ensureStorageLayout`, so a bundle can never show an
 * imported callee, and `compile --check` already proves each bundle equals its source.
 */
function compiledOutputs(root: string): string[] {
  const out: string[] = [];
  for (const base of ["runtime", "runtime/scripts"]) {
    if (!isDir(path.join(root, base))) continue;
    for (const f of walk(path.join(root, base))) {
      if (/\.(js|mjs|cjs)$/.test(f)) out.push(`${base}/${f}`);
    }
  }
  return out;
}

/** The MCP binary source (KTD3: one runtime/guild-mcp.js). Always a process entry. */
const MCP_BINARY_SOURCE = "src/runtime/mcp.ts";

/**
 * D4: is this file a PROCESS ENTRY (something a host or a user runs), not a library?
 * Shell scripts count when they write. JS/TS counts when it is the MCP binary or its
 * AST holds `require.main`, `import.meta.main`, `process.argv[1]`, or
 * a top-level expression statement that reads `process.argv` (`main(process.argv…)`).
 */
function isProcessEntry(root: string, rel: string): boolean {
  if (liveOf(rel) === MCP_BINARY_SOURCE) return true;
  if (isShellEntry(root, rel)) return performsWrite(root, rel);
  const sf = parse(root, rel);
  if (!sf) return false;
  const isProcessArgv = (e: ts.Node): boolean =>
    ts.isPropertyAccessExpression(e) && e.name.text === "argv" &&
    ts.isIdentifier(e.expression) && e.expression.text === "process";
  let found = false;
  eachNode(sf, (n) => {
    if (found) return;
    if (ts.isPropertyAccessExpression(n) && n.name.text === "main") {
      const b = n.expression;
      if (ts.isIdentifier(b) && b.text === "require") found = true;
      if (ts.isMetaProperty(b) && b.keywordToken === ts.SyntaxKind.ImportKeyword) found = true;
    }
    if (ts.isElementAccessExpression(n) && isProcessArgv(n.expression) &&
        ts.isNumericLiteral(n.argumentExpression) && n.argumentExpression.text === "1") found = true;
  });
  if (found) return true;
  for (const st of sf.statements) {
    if (!ts.isExpressionStatement(st)) continue;
    eachNode(st, (n) => { if (!found && isProcessArgv(n)) found = true; });
    if (found) return true;
  }
  return false;
}

function writeCapableEntries(ctx: Ctx): Array<{ kind: string; source: string }> {
  const out: Array<{ kind: string; source: string }> = [];
  for (const { event, source } of hookSources(ctx)) {
    out.push({ kind: `${event} hook`, source });
  }
  // TypeScript authoring sources, the committed JavaScript graph users run, AND every
  // shell/shebang script under the entry roots — registered in hooks.json or not.
  // There is NO string-literal prefilter: write-capability is decided on raw text by
  // the check itself, so a `.guild` path inside a comment keeps the file in scope.
  const ENTRY_ROOTS = [
    "scripts/", "mcp-servers/", "src/runtime/", "src/domains/state/io/", "runtime/", "hooks/",
    ".githooks/",
  ];
  const excluded = (f: string) =>
    f.endsWith(".d.ts") ||
    isFixturePath(f) ||
    f.includes("__tests__/") ||
    f.includes("node_modules/") ||
    /\.test\.(ts|js)$/.test(f);
  // Membership stays on the RAW path: `liveOf` governs exemption and classification,
  // never which prefixes a check scans. Widening scope here would pull ~150 mirror
  // files in as fresh findings and force the baseline to grow — the opposite of the
  // shrink-only rule. A mirror already in scope is CLASSIFIED by its live path below.
  const cliCandidates = [...ctx.files, ...compiledOutputs(ctx.root)].filter(
    (f) => !excluded(f) && ENTRY_ROOTS.some((p) => f.startsWith(p)) &&
      (/\.(ts|js|mjs|cjs)$/.test(f) || isShellEntry(ctx.root, f)),
  );
  for (const f of [...new Set(cliCandidates)].sort()) {
    if (isLayoutLawsSource(f)) continue; // this lint writes only its own baseline
    if (/^hooks\/(.+\/)?dist\//.test(liveOf(f))) continue; // D5: compile --check owns bundles
    if (!isProcessEntry(ctx.root, f)) continue; // D4: libraries are reached via their entry
    // `runtime/**` is COMPILED from an entry that is itself in this candidate set
    // (scripts/compile.ts owns the table). A bundle can only carry the violation its
    // source carries, so flagging both double-counts one program and would force a
    // baseline to GROW when a lane merely starts shipping a compiled copy. Fix the
    // source and the bundle follows.
    if (liveOf(f).startsWith("runtime/")) continue;
    const shell = isShellEntry(ctx.root, f);
    const live = liveOf(f);
    const kind = live.startsWith("mcp-servers/") || live === MCP_BINARY_SOURCE ? "MCP binary"
      : live.startsWith(".githooks/") ? "git hook script"
      : live.startsWith("src/runtime/") || live.startsWith("runtime/") ||
          live.startsWith("src/domains/state/io/") ? "runtime graph entry"
      : live.startsWith("hooks/") ? (shell ? "hook script" : "hook module")
      : shell ? "scripts shell entrypoint"
      : "scripts CLI entrypoint";
    out.push({ kind, source: f });
  }
  const seen = new Set<string>();
  return out
    .filter((e) => { if (seen.has(e.source)) return false; seen.add(e.source); return true; })
    .sort((a, b) => (a.source < b.source ? -1 : 1));
}

// ---------------------------------------------------------------- KTD22 helpers
/** Host FAMILY tokens a durable file may never carry as authority. */
const HOST_FAMILY_LINT = [
  "claude", "codex", "cursor", "gemini", "copilot", "windsurf", "aider",
  "antigravity", "pi", "cline", "zed",
];

/** Model FAMILIES are fine — they name no product and are what a dialect keys on. */
const MODEL_FAMILY_LINT = new Set(["anthropic", "openai", "google"]);

const MODEL_NAME_LINT_RE =
  /\b(opus|sonnet|haiku|fable|gpt-?[0-9][^\s]*|gemini-[0-9][^\s]*|claude-[a-z0-9][^\s]*|llama-?[0-9][^\s]*|mistral|grok-?[0-9][^\s]*|deepseek|qwen)\b/i;

/** Key paths that persist per-host inventory regardless of their value. */
const INVENTORY_KEY_LINT = [
  /^models(\.|$)/, /^defaults\.models(\.|$)/,
  /^host_profiles(\.|$)/, /^defaults\.host_profiles(\.|$)/,
  /^host(\.|$)/, /^defaults\.host(\.|$)/,
];

/** Every host-identity finding in one parsed config object, as detail strings. */
function hostIdentityHits(obj: unknown, prefix = "", out: string[] = []): string[] {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    if (typeof obj === "string" && prefix !== "") {
      const m = MODEL_NAME_LINT_RE.exec(obj);
      if (m) out.push(`'${prefix}' holds the concrete model name '${m[0]}'`);
    }
    return out;
  }
  for (const [k, val] of Object.entries(obj as Record<string, unknown>)) {
    const dotted = prefix === "" ? k : `${prefix}.${k}`;
    if (INVENTORY_KEY_LINT.some((re) => re.test(dotted))) {
      out.push(`'${dotted}' persists per-host model inventory`);
      continue;
    }
    if (!MODEL_FAMILY_LINT.has(k.toLowerCase())) {
      const fam = HOST_FAMILY_LINT.find((h) =>
        new RegExp(`(^|[^a-z0-9])${h}([^a-z0-9]|$)`, "i").test(k),
      );
      if (fam) {
        out.push(`'${dotted}' keys durable config on the host family '${fam}'`);
        continue;
      }
    }
    hostIdentityHits(val, dotted, out);
  }
  return out;
}

/** The KTD48 upgrade step that deletes leftover skill-versions/ trees (exact path). */
const SKILL_VERSIONS_DELETER = "src/domains/state/migrations/upgrade-steps.ts";

// ---------------------------------------------------------------- the checks
/**
 * KTD29 outranks KTD27 for these imports only. T16 (lead decision D1 after the
 * R43 cycle cut): through the domain index, guild-root pulls upgrade steps and
 * js-yaml into the SessionStart bundle. K01: learn scripts import the source
 * basis directly, because the knowledge index would pull recall/harvest into the
 * learn runtime bundles. Key: importer -> ["<domain>/<file>"].
 */
const LEARN_SOURCE_BASIS = ["knowledge/publish/source-basis"] as const;
const KTD29_DEEP_IMPORTS: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
  ["scripts/lib/retention.ts", ["state/storage/guild-root", "state/storage/ensure-storage-layout"]],
  // Tool-use hot paths read a write classifier and lane attribution; the full indexes would be evaluated per call.
  ["hooks/pre-tool-use.ts", ["config/capability/context-manager-contract", "telemetry/capture/lane-attribution"]],
  ["hooks/post-tool-use.ts", ["telemetry/capture/lane-attribution"]],
  ["hooks/lib/lean-lead-guard.ts", ["telemetry/capture/lane-attribution"]],
  ["hooks/lib/lifecycle-gate.ts", ["telemetry/capture/lane-attribution"]],
  // The capability-profile CLI reads two config defaults; the config index adds ~100 KB.
  ["scripts/capability-profile.ts", ["config/settings/config-defaults", "config/capability/candidate-surface", "config/capability/profile-emit", "config/capability/project-capability-profile", "state/storage/ensure-storage-layout"]],
  // K01 (CW-13): avoids pulling recall/harvest into learn runtime bundles.
  ["scripts/learn/k-stage-staleness.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
  ["scripts/learn/lib/ignore.ts", LEARN_SOURCE_BASIS],
  ["scripts/learn/lib/paths.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
  ["scripts/learn/lib/resolve-calls-ts.ts", LEARN_SOURCE_BASIS],
  ["scripts/learn/lib/tsconfig-chain.ts", LEARN_SOURCE_BASIS],
  ["scripts/learn/scan.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
  // K02 (CW-16): same bundle reason; staleness also reaches the freshness boundary.
  ["scripts/learn/staleness.ts", ["knowledge/publish/source-basis", "knowledge/publish/freshness-boundary", "knowledge/publish/publication-boundary"]],
  ["scripts/learn/lib/dependency-manifest.ts", LEARN_SOURCE_BASIS],
  ["scripts/learn/lib/dependency-invalidation.test.ts", ["knowledge/publish/source-basis", "knowledge/publish/freshness-boundary"]],
  ["scripts/learn/lib/source-basis.test.ts", ["knowledge/publish/source-basis", "knowledge/context/working-set"]],
  // K03 (CW-20): same bundle reason; learn writers publish through the generation store.
  // K04 (CW-25): same bundle reason; learn generations carry the decision refs.
  ["scripts/learn/lib/publish.ts", ["state/storage/ensure-storage-layout", "knowledge/publish/publication", "knowledge/publish/source-basis", "knowledge/write/decision-propagation", "kernel/collections/sealed-collections"]],
  ["scripts/learn/lib/publication-writers.test.ts", ["knowledge/publish/publication", "knowledge/write/decision-propagation"]],
  // A04: only the packaged Stack entrypoints carry the v2 reader and its ~250KB contract
  // JSON; the lifecycle barrel is whole-required by other bundles, so it must not export them.
  // T04: the complete project read serves from the same packaged entry; telemetry's barrel stays
  // free of it for the same reason.
  ["scripts/stack-operations.ts", ["lifecycle/stack-contract-reader", "telemetry/dashboard/project-read-v2", "telemetry/dashboard/metric-series-v2"]],
  ["scripts/lib/stack-contract-reader-validator.ts", ["lifecycle/stack-contracts.v2.generated.json"]],
  ["scripts/lib/stack-contract-reader.test.ts", ["lifecycle/stack-contract-reader", "lifecycle/stack-contracts.v2.generated.json"]],
  // T01: the AT19/AT20 test drives the R01 records (lifecycle-internal) into the
  // trace capture, which stays off the telemetry index until activation.
  ["src/domains/lifecycle/trace-capture.test.ts", ["telemetry/capture/trace-capture-v3"]],
]);

const CHECKS: Check[] = [
  {
    id: "skills-glob-17",
    ktd: "KTD59",
    title: "plugin.json skills glob resolves to exactly the 17 assembler names",
    run(ctx) {
      const v: Violation[] = [];
      const resolved = resolveIndexedSkills(ctx);
      for (const s of resolved) {
        if (!ASSEMBLER_NAMES_17.includes(s.id)) {
          v.push({ check: "skills-glob-17", path: s.dir, detail: `indexed skill '${s.id}' is not one of the 17 assemblers` });
        }
      }
      const present = new Set(resolved.map((s) => s.id));
      for (const want of ASSEMBLER_NAMES_17) {
        if (!present.has(want)) {
          v.push({ check: "skills-glob-17", path: ".claude-plugin/plugin.json", detail: `assembler '${want}' is missing from the skills glob` });
        }
      }
      return v;
    },
  },
  {
    id: "agents-glob-4",
    ktd: "KTD19",
    title: "plugin.json agents glob is exactly the 4 machinery agents",
    run(ctx) {
      const v: Violation[] = [];
      const entries: string[] = Array.isArray(ctx.manifest?.agents) ? ctx.manifest.agents : [];
      const ids = entries.map((e) => path.basename(String(e), ".md"));
      for (const id of ids) {
        if (!MACHINERY_AGENTS_4.includes(id)) {
          v.push({ check: "agents-glob-4", path: ".claude-plugin/plugin.json", detail: `agent '${id}' is not a machinery agent` });
        }
      }
      for (const want of MACHINERY_AGENTS_4) {
        if (!ids.includes(want)) {
          v.push({ check: "agents-glob-4", path: ".claude-plugin/plugin.json", detail: `machinery agent '${want}' is missing from the agents glob` });
        }
      }
      return v;
    },
  },
  {
    id: "no-dispatched-claude-agents",
    ktd: "KTD24",
    title: "shipped surfaces never dispatch .claude/agents (authoring-only)",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of under(ctx.files, ...SURFACE_PREFIXES, "hooks/", ...DOMAIN_PREFIXES)) {
        // Tests never ship; their fixtures name the legacy directory on purpose.
        if (isFixturePath(f) || isLayoutLawsSource(f) || isTestSource(f)) continue;
        const body = read(path.join(ctx.root, f));
        if (!body.includes(".claude/agents")) continue;
        v.push({ check: "no-dispatched-claude-agents", path: f, detail: "shipped surface references .claude/agents" });
      }
      return v;
    },
  },
  {
    id: "no-authored-registry-sot",
    ktd: "KTD44/KTD56",
    title: "no authored loops/registry.yaml or workflows/registry.yaml as source of truth",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of ctx.files) {
        if (f.startsWith(".guild/") || isFixturePath(f)) continue;
        if (/(^|\/)(loops|workflows)\/registry\.ya?ml$/.test(f)) {
          v.push({ check: "no-authored-registry-sot", path: f, detail: "authored registry YAML is not source of truth" });
        }
      }
      return v;
    },
  },
  {
    id: "no-ts-workflows-dir",
    ktd: "KTD27",
    title: "no TypeScript workflows/ directory under src/",
    run(ctx) {
      return ctx.dirs
        .filter((d) => d.startsWith("src/") && path.basename(d) === "workflows")
        .map((d) => ({ check: "no-ts-workflows-dir", path: d, detail: "workflows/ directory name is retired" }));
    },
  },
  {
    id: "index-only-domain-imports",
    ktd: "KTD27",
    title: "every consumer imports a domain through src/<tree>/<domain>/index only",
    // KTD27: surfaces, hooks, scripts, tests, MCP servers and adapters reach a
    // domain only through its index.ts. Scanning src/ alone let a hook or script
    // import a private domain file unseen. Compiled output is not a consumer.
    run(ctx) {
      const v: Violation[] = [];
      const domainOf = (f: string) => {
        const m = f.match(/^src\/(modules|domains)\/([^/]+)\//);
        return m ? { tree: m[1], name: m[2] } : null;
      };
      const consumers = tsFiles(ctx, ["src/", "hooks/", "scripts/", "tests/", "mcp-servers/"]).filter(
        (f) => !/(^|\/)(node_modules|dist)\//.test(f),
      );
      for (const f of consumers) {
        const self = domainOf(f);
        // import / export-from / require() / dynamic import(), via the AST.
        for (const spec of moduleSpecifiers(ctx.root, f)) {
          if (!spec.startsWith(".")) continue;
          const resolved = path
            .normalize(path.join(path.dirname(f), spec))
            .replace(/\\/g, "/")
            .replace(/\.(ts|tsx|js)$/, "");
          const target = domainOf(`${resolved}/`);
          if (!target) continue;
          if (self && self.name === target.name && self.tree === target.tree) continue;
          const tail = resolved.slice(`src/${target.tree}/${target.name}/`.length);
          if (tail === "index" || tail === "") continue;
          if (KTD29_DEEP_IMPORTS.get(f)?.includes(`${target.name}/${tail}`)) continue;
          v.push({
            check: "index-only-domain-imports",
            path: f,
            detail: `imports '${spec}' past ${target.name}/index`,
          });
        }
      }
      return v;
    },
  },
  {
    id: "no-domain-adapter-import",
    ktd: "KTD4",
    title: "a domain never imports src/adapters (host maps flow the other way)",
    // KTD4/KTD1: host family maps live in src/adapters and are NOT a thirteenth
    // domain. Adapters may read a domain index; a domain reaching back into the
    // adapter tree binds business logic to a host family. T12 relocated the tree
    // and recorded the existing consumers as a baselined worklist for T14 (the
    // adapter-matrix lane); what this check buys NOW is that no NEW one appears.
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, ["src/domains/"])) {
        if (isFixturePath(f)) continue;
        for (const spec of moduleSpecifiers(ctx.root, f)) {
          if (!spec.startsWith(".")) continue;
          const resolved = path
            .normalize(path.join(path.dirname(f), spec))
            .replace(/\\/g, "/")
            .replace(/\.(ts|tsx|js)$/, "");
          if (resolved !== "src/adapters" && !resolved.startsWith("src/adapters/")) continue;
          v.push({
            check: "no-domain-adapter-import",
            path: f,
            detail: `imports '${spec}' — a domain must not depend on the adapter tree`,
          });
        }
      }
      return v;
    },
  },
  {
    id: "no-website-benchmark-import",
    ktd: "KTD66",
    title: "plugin TypeScript never imports website/ or benchmark/ source",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, ["src/", "hooks/", "scripts/", "mcp-servers/"])) {
        for (const spec of moduleSpecifiers(ctx.root, f)) {
          if (/(^|\/)(website|benchmark)\//.test(spec)) {
            v.push({ check: "no-website-benchmark-import", path: f, detail: `imports sibling repo '${spec}'` });
          }
        }
      }
      return v;
    },
  },
  {
    id: "write-entry-calls-ensure-storage-layout",
    ktd: "KTD23",
    title: "every entry naming a .guild path calls the layout bootstrap (raw-text rule)",
    // Scope (lead decision D4): PROCESS ENTRIES only — registered hooks, CLIs with a
    // require.main / import.meta.main / process.argv[1] guard (or a top-level
    // statement that reads process.argv), shell scripts that write, and
    // the MCP binary. Library modules are covered through the entry that loads them.
    // An entry is in scope when its code text (comments excluded) names `.guild`.
    // Shell entries must invoke the compiled bootstrap on a line outside heredocs
    // and quoted strings; JS/TS entries must call an IMPORTED `ensureStorageLayout`.
    // Out of scope by design: building the string ".guild" by concatenation.
    run(ctx) {
      const v: Violation[] = [];
      for (const { kind, source } of writeCapableEntries(ctx)) {
        // Comments do not count: only code text naming `.guild` puts an entry in scope.
        if (!codeText(ctx.root, source).includes(".guild")) continue;
        if (isShellEntry(ctx.root, source)) {
          const verdict = shellBootstrapVerdict(ctx.root, source);
          if (verdict.ok) continue;
          v.push({
            check: "write-entry-calls-ensure-storage-layout",
            path: source,
            detail: `${kind} names a .guild path and ${verdict.reason}`,
          });
          continue;
        }
        if (callsImportedEnsureStorageLayout(ctx.root, source)) continue;
        v.push({
          check: "write-entry-calls-ensure-storage-layout",
          path: source,
          detail: `${kind} names a .guild path with no call to an imported ensureStorageLayout`,
        });
      }
      return v;
    }
  },
  {
    id: "sessionstart-projects-guild",
    ktd: "KTD31",
    title: "SessionStart on a Guild root bootstraps AND projects the Guild surface",
    run(ctx) {
      const starts = hookSources(ctx).filter((h) => h.event === "SessionStart");
      if (starts.length === 0) {
        return [{ check: "sessionstart-projects-guild", path: "hooks/hooks.json", detail: "no SessionStart hook is registered" }];
      }
      const where = starts.map((s) => s.source).join(",");
      const v: Violation[] = [];
      for (const req of SESSION_START_REQUIRED_CALLS) {
        const satisfied = starts.some((h) => callsAnything(ctx.root, h.source, req.names));
        if (!satisfied) {
          v.push({
            check: "sessionstart-projects-guild",
            path: where,
            detail: `no SessionStart source calls ${req.label}`,
          });
        }
      }
      return v;
    },
  },
  {
    id: "latest-only-context-files",
    ktd: "KTD32",
    title: "no dated \"Update (…)\" appendix or changelog in prompt-loaded markdown",
    run(ctx) {
      const v: Violation[] = [];
      const targets = [
        // `.claude/agents/**` is authoring-only but still context-loaded (KTD24 rank 3
        // neighbourhood), so it obeys the same latest-only law.
        ...under(ctx.files, ...SURFACE_PREFIXES, ".claude/agents/").filter((f) => f.endsWith(".md")),
        ...ctx.files.filter((f) => f === "AGENTS.md" || f === "CLAUDE.md"),
      ];
      for (const f of targets) {
        if (isFixturePath(f)) continue;
        const lines = read(path.join(ctx.root, f)).split("\n");
        lines.forEach((line, i) => {
          if (/^\s*#{0,6}\s*\**Update\s*\(\s*\d{4}[-/]\d{2}/.test(line) ||
              /^\s*#{1,6}\s*Changelog\b/i.test(line)) {
            v.push({ check: "latest-only-context-files", path: `${f}:${i + 1}`, detail: "dated update / changelog block in a prompt-loaded file" });
          }
        });
      }
      return v;
    },
  },
  {
    id: "no-direct-guild-join",
    ktd: "KTD15",
    title: "only state storage + storage-v2 construct a .guild path",
    // The consumer migration is T12's; until then every existing construction is a
    // declared baseline entry. What this check buys NOW is that no NEW one appears.
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, [...DOMAIN_PREFIXES, "hooks/", "scripts/", "mcp-servers/"])) {
        // A module-resource mirror is a generated byte-copy of a live file that is
        // itself scanned here, so reporting it too would double every baseline key
        // for zero extra signal. The live file carries the verdict.
        if (isModuleResourceMirror(f)) continue;
        if (f.endsWith(".test.ts") || isLayoutLawsSource(f) || isStorageAllowlisted(f)) continue;
        if (!read(path.join(ctx.root, f)).includes(".guild")) continue;
        for (const { line } of guildPathConstructions(ctx.root, f)) {
          v.push({
            check: "no-direct-guild-join",
            path: `${f}:${line}`,
            detail: "builds a .guild path directly; use GuildStorage (state storage is the only constructor)",
          });
        }
      }
      return v;
    },
  },
  {
    id: "no-hardcoded-tmp-in-domain-ts",
    ktd: "KTD34",
    title: "no hardcoded /tmp in domain TypeScript",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, DOMAIN_PREFIXES)) {
        if (f.endsWith(".test.ts")) continue;
        const lines = read(path.join(ctx.root, f)).split("\n");
        lines.forEach((line, i) => {
          if (/["'`]\/tmp[/"'`]/.test(line)) {
            v.push({ check: "no-hardcoded-tmp-in-domain-ts", path: `${f}:${i + 1}`, detail: "hardcoded /tmp; use GuildStorage.temporary()" });
          }
        });
      }
      return v;
    },
  },
  {
    id: "specialists-never-write-wiki",
    ktd: "KTD35",
    title: "specialist surfaces never instruct a wiki Write",
    run(ctx) {
      const v: Violation[] = [];
      // guild:decisions runs inside lanes, so it stages candidates too (plr-wi-15-3).
      const specialistFiles = ctx.files.filter(
        (f) =>
          (/(^|\/)specialists\//.test(f) || f === "skills/knowledge/wiki/references/decisions.md") &&
          f.endsWith(".md") && !isFixturePath(f),
      );
      for (const f of specialistFiles) {
        const lines = read(path.join(ctx.root, f)).split("\n");
        lines.forEach((line, i) => {
          // A line that forbids the write ("never writes .guild/wiki") is not an instruction to write.
          if (/\b(never|not)\b/i.test(line)) return;
          if (line.includes(".guild/wiki") && /\bWrite\b|\bwrite to\b|\bwrites\b|\bupdates\b|\bappends to\b/.test(line)) {
            v.push({ check: "specialists-never-write-wiki", path: `${f}:${i + 1}`, detail: "specialist surface writes the wiki" });
          }
        });
      }
      return v;
    },
  },
  {
    id: "harvest-writer-calls-scrubbed-write",
    ktd: "KTD37",
    title: "any wiki writer in domain TypeScript goes through scrubbedWrite",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, DOMAIN_PREFIXES)) {
        if (f.endsWith(".test.ts") || isLayoutLawsSource(f)) continue;
        // The canonical IMPLEMENTATION of scrubbedWrite cannot call scrubbedWrite;
        // it IS the scrubbing write. Same three conditions as the layout-bootstrap
        // exemption: canonical path, exported by that name, real body. Anything
        // else that merely exports the name is still flagged.
        if (liveOf(f) === CANONICAL_SCRUBBED_WRITE && exportsNamed(ctx.root, f, "scrubbedWrite")) continue;
        if (!performsWrite(ctx.root, f)) continue;
        if (!writesWikiPath(ctx.root, f)) continue;
        // A comment or a string saying "scrubbedWrite" is not a call site.
        if (hasCallTo(ctx.root, f, "scrubbedWrite")) continue;
        v.push({ check: "harvest-writer-calls-scrubbed-write", path: f, detail: "writes the wiki without a call to scrubbedWrite" });
      }
      return v;
    },
  },
  {
    id: "no-sixth-workflow-class",
    ktd: "KTD40",
    title: "exactly five authored class graphs at src/surfaces/graphs/",
    run(ctx) {
      const v: Violation[] = [];
      const graphs = ctx.files.filter((f) => /^src\/surfaces\/graphs\/[^/]+\.ya?ml$/.test(f));
      if (graphs.length === 0) {
        return [{ check: "no-sixth-workflow-class", path: "src/surfaces/graphs/", detail: "no authored class graphs exist yet" }];
      }
      const ids = graphs.map((f) => path.basename(f).replace(/\.ya?ml$/, ""));
      for (const id of ids) {
        if (!WORKFLOW_CLASSES_5.includes(id)) {
          v.push({ check: "no-sixth-workflow-class", path: `src/surfaces/graphs/${id}.yaml`, detail: `'${id}' is not one of the five classes` });
        }
      }
      for (const want of WORKFLOW_CLASSES_5) {
        if (!ids.includes(want)) {
          v.push({ check: "no-sixth-workflow-class", path: "src/surfaces/graphs/", detail: `class graph '${want}' is missing` });
        }
      }
      return v;
    },
  },
  {
    id: "overlay-cannot-drop-required-nodes",
    ktd: "KTD42",
    title: "an overlay omitting a protected node is REJECTED when the validator is executed",
    // Behavioral oracle, not static analysis: the validator is imported at lint time
    // and called with a synthetic plugin default graph plus an overlay that drops
    // `product.qa`. Pass requires a throw or a failure return. A missing module, an
    // unloadable module, an absent export, or any other outcome is a violation.
    async run(ctx) {
      return await runOverlayOracle(ctx);
    }
  },
  {
    id: "checkpoint-never-writes-wiki",
    ktd: "KTD43",
    title: "LearningCheckpoint classifies only; it never writes the wiki",
    run(ctx) {
      const v: Violation[] = [];
      const targets = ctx.files.filter(
        (f) => /learning[-_]?checkpoint/i.test(f) && !isFixturePath(f) &&
          (f.endsWith(".ts") || f.endsWith(".md")),
      );
      for (const f of targets) {
        const body = read(path.join(ctx.root, f));
        const writesWiki = /\.guild\/wiki/.test(body) && (WRITE_CALL.test(body) || /\bWrite\b/.test(body));
        if (writesWiki) {
          v.push({ check: "checkpoint-never-writes-wiki", path: f, detail: "LearningCheckpoint surface writes the wiki" });
        }
      }
      return v;
    },
  },
  {
    id: "no-durable-skill-versions",
    ktd: "KTD48",
    title: "nothing writes a durable .guild/skill-versions/ tree",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of under(ctx.files, ...DOMAIN_PREFIXES, "hooks/", ...SURFACE_PREFIXES)) {
        if (isFixturePath(f) || f.endsWith(".test.ts") || isLayoutLawsSource(f)) continue;
        // D3: the KTD48 upgrade step names skill-versions/ in order to DELETE it.
        if (liveOf(f) === SKILL_VERSIONS_DELETER) continue;
        const lines = read(path.join(ctx.root, f)).split("\n");
        lines.forEach((line, i) => {
          if (line.includes("skill-versions")) {
            v.push({ check: "no-durable-skill-versions", path: `${f}:${i + 1}`, detail: "references a durable skill-versions/ tree" });
          }
        });
      }
      return v;
    },
  },
  {
    id: "no-guild-raw-writes",
    ktd: "KTD47",
    title: "nothing writes .guild/raw (ingested blobs are definition sources)",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of under(ctx.files, ...DOMAIN_PREFIXES, "hooks/", ...SURFACE_PREFIXES)) {
        if (isFixturePath(f) || f.endsWith(".test.ts") || isLayoutLawsSource(f)) continue;
        const lines = read(path.join(ctx.root, f)).split("\n");
        lines.forEach((line, i) => {
          if (/\.guild\/raw\b/.test(line)) {
            v.push({ check: "no-guild-raw-writes", path: `${f}:${i + 1}`, detail: "references .guild/raw" });
          }
        });
      }
      return v;
    },
  },
  {
    id: "refresh-touched-scope",
    ktd: "KTD50",
    title: "refreshTouched never touches the graph or the recall projection",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, DOMAIN_PREFIXES)) {
        if (isLayoutLawsSource(f)) continue;
        const body = read(path.join(ctx.root, f));
        if (!body.includes("refreshTouched")) continue;
        for (const forbidden of ["knowledge-recall.json", "knowledge-graph.json", "validate-graph"]) {
          if (body.includes(forbidden)) {
            v.push({ check: "refresh-touched-scope", path: f, detail: `refreshTouched module references ${forbidden}` });
          }
        }
      }
      return v;
    },
  },
  {
    id: "e00-no-legacy-release-primitives",
    ktd: "KTD21",
    title: "E00 controller modules reach release only through the qualified CD17b facade",
    run(ctx) {
      // Legacy release primitives keep their semantics for legacy callers; E00
      // gates must never consume an unqualified acceptance (fixture_non_authority).
      const e00 = [
        "src/domains/dispatch/taskcell/task-cell-controller.ts",
        "src/domains/dispatch/taskcell/task-cell-controller-support.ts",
        "src/domains/dispatch/taskcell/principal-provider.ts",
        "src/runtime/cli/task-cell-controller-cli.ts",
        "src/runtime/cli/task-cell-ack.ts",
      ];
      const banned = ["isDownstreamReleased", "gateDependencies", "releasedLogicalTasks", "dependencyGate"];
      const v: Violation[] = [];
      for (const f of e00) {
        const abs = path.join(ctx.root, f);
        if (!fs.existsSync(abs)) continue;
        const body = read(abs);
        for (const name of banned) {
          if (new RegExp(`\\b${name}\\b`).test(body)) {
            v.push({ check: "e00-no-legacy-release-primitives", path: f, detail: `E00 module references ${name}` });
          }
        }
        // findRunAcceptances is legal only inside the findQualifiedRunAcceptances wrapper.
        const decl = /function\s+findQualifiedRunAcceptances\b[^{]*\{/.exec(body);
        let outside = body;
        if (decl) {
          let depth = 1;
          let i = decl.index + decl[0].length;
          for (; i < body.length && depth > 0; i++) depth += body[i] === "{" ? 1 : body[i] === "}" ? -1 : 0;
          outside = body.slice(0, decl.index) + body.slice(i);
        }
        if (/\bfindRunAcceptances\s*\(/.test(outside)) {
          v.push({ check: "e00-no-legacy-release-primitives", path: f, detail: "raw findRunAcceptances outside the qualified wrapper" });
        }
      }
      return v;
    },
  },
  {
    id: "learning-checkpoint-not-indexed",
    ktd: "KTD57",
    title: "learning-checkpoint is a domain function, not an indexed skill",
    run(ctx) {
      return resolveIndexedSkills(ctx)
        .filter((s) => /^learning[-_]?checkpoint$/.test(s.id))
        .map((s) => ({ check: "learning-checkpoint-not-indexed", path: s.dir, detail: "learning-checkpoint is in the skills glob" }));
    },
  },
  {
    id: "no-14th-command-file",
    ktd: "KTD20/KTD69",
    title: "command files are the 13 dispatchers plus allowlisted print-only aliases",
    run(ctx) {
      const v: Violation[] = [];
      const allow = aliasAllowlist(ctx);
      const files = commandFiles(ctx);
      if (files.length === 0) {
        return [{ check: "no-14th-command-file", path: "commands/", detail: "no command files found; the 13 dispatchers must exist" }];
      }
      const present = new Set(files.map((f) => path.basename(f, ".md")));
      for (const f of files) {
        const id = path.basename(f, ".md");
        if (COMMAND_NAMES_13.includes(id) || allow.includes(id)) continue;
        v.push({ check: "no-14th-command-file", path: f, detail: `'${id}' is neither a dispatcher nor an allowlisted alias` });
      }
      // An empty or hollowed-out tree must not pass by having nothing to reject.
      for (const want of COMMAND_NAMES_13) {
        if (!present.has(want)) {
          v.push({ check: "no-14th-command-file", path: "commands/", detail: `dispatcher '${want}' is missing` });
        }
      }
      return v;
    },
  },
  {
    id: "command-max-40-lines",
    ktd: "KTD24",
    title: "every command file is thin dispatch (≤40 lines)",
    run(ctx) {
      const v: Violation[] = [];
      const files = commandFiles(ctx);
      if (files.length === 0) {
        return [{ check: "command-max-40-lines", path: "commands/", detail: "no command files found; nothing to measure" }];
      }
      for (const f of files) {
        const n = read(path.join(ctx.root, f)).replace(/\n$/, "").split("\n").length;
        if (n > 40) {
          v.push({ check: "command-max-40-lines", path: f, detail: `${n} lines > 40` });
        }
      }
      return v;
    },
  },
  {
    id: "glossary-not-indexed-skill",
    ktd: "KTD70",
    title: "the glossary is a wiki page, never an 18th indexed skill",
    run(ctx) {
      const v: Violation[] = [];
      for (const s of resolveIndexedSkills(ctx)) {
        if (/glossar/i.test(s.id)) {
          v.push({ check: "glossary-not-indexed-skill", path: s.dir, detail: "glossary shipped as an indexed skill" });
        }
      }
      for (const f of under(ctx.files, ...SURFACE_PREFIXES)) {
        if (/\/glossary\/(SKILL\.md|SKILL\.src\.md)$/.test(f)) {
          v.push({ check: "glossary-not-indexed-skill", path: f, detail: "glossary authored as a skill folder" });
        }
      }
      return v;
    },
  },
  // ---------------------------------------------------------------- KTD22 / U-CFG
  // Durable config is POLICY. Host family, host id, and concrete model names are
  // session facts on the run record. These three checks are the grep form of that
  // law on the SHIPPED tree: a template or scaffold that seeds one of them puts a
  // host pin into every project that runs init.
  {
    id: "no-host-ids-in-durable-config",
    ktd: "KTD22",
    title: "shipped durable-config templates carry no host family, host id, or model name",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of under(ctx.files, "templates/", "src/surfaces/", "src/modules/", "skills/")) {
        if (isFixturePath(f) || isLayoutLawsSource(f)) continue;
        if (!/\.json$/.test(f)) continue;
        const base = path.posix.basename(f);
        const isConfigSeed =
          base === "settings.json" ||
          base === "settings.local.json" ||
          /(^|\/)config\/(project|workspace)(\.local)?\.json$/.test(f);
        if (!isConfigSeed) continue;
        const json = readJson(path.join(ctx.root, f));
        if (json === null || typeof json !== "object") continue;
        for (const hit of hostIdentityHits(json as Record<string, unknown>)) {
          v.push({ check: "no-host-ids-in-durable-config", path: f, detail: hit });
        }
      }
      return v;
    },
  },
  {
    id: "plan-lanes-pin-tier-only",
    ktd: "KTD22",
    title: "plan-lane and team templates pin tier:, never model: or host:",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of under(ctx.files, "templates/", "src/surfaces/")) {
        if (isFixturePath(f) || isLayoutLawsSource(f)) continue;
        if (!/\.(md|ya?ml)$/.test(f)) continue;
        const body = read(path.join(ctx.root, f));
        // Only files that actually declare lanes are in scope; a prose page that
        // mentions a model is documentation, not a durable pin.
        if (!/^\s*[-#]?\s*(task-id|task_id|participant-id|lane):/m.test(body)) continue;
        for (const [i, line] of body.split("\n").entries()) {
          const m = /^\s*[-*]?\s*(model|host|host_id|host_family)\s*:\s*(\S+)/.exec(line);
          if (!m) continue;
          if (/^(null|~|)$/.test(m[2])) continue;
          v.push({
            check: "plan-lanes-pin-tier-only",
            path: f,
            detail: `line ${i + 1}: lane declares '${m[1]}: ${m[2]}' — lanes pin tier: only (the adapter fills the name at dispatch)`,
          });
        }
      }
      return v;
    },
  },
  {
    id: "dialect-fragment-budget",
    ktd: "KTD31",
    title: "model-family dialect fragments are <=200 tokens and name no concrete model",
    run(ctx) {
      const v: Violation[] = [];
      for (const f of ctx.files) {
        if (isFixturePath(f) || isLayoutLawsSource(f)) continue;
        if (!/(^|\/)(prompts\/)?dialects\/[a-z]+\.md$/.test(f)) continue;
        const body = read(path.join(ctx.root, f));
        const tokens = Math.ceil(
          Math.max(body.trim().split(/\s+/).filter(Boolean).length * 1.3, body.length / 4),
        );
        if (tokens > 200) {
          v.push({ check: "dialect-fragment-budget", path: f, detail: `dialect is ~${tokens} tokens (budget 200)` });
        }
        const model = MODEL_NAME_LINT_RE.exec(body);
        if (model) {
          v.push({ check: "dialect-fragment-budget", path: f, detail: `names the concrete model '${model[0]}' — dialects key on a model FAMILY` });
        }
      }
      return v;
    },
  },
  {
    id: "glossary-not-in-always-on-prefix",
    ktd: "KTD70",
    title: "the full glossary is never pasted into the always-on prefix",
    run(ctx) {
      const v: Violation[] = [];
      const prefixFiles = ctx.files.filter(
        (f) => f === "AGENTS.md" || f === "CLAUDE.md" || /using-guild\/SKILL(\.src)?\.md$/.test(f),
      );
      for (const f of prefixFiles) {
        const body = read(path.join(ctx.root, f));
        const lines = body.split("\n");
        lines.forEach((line, i) => {
          if (/^\s*#{1,6}\s*Glossary\b/i.test(line)) {
            v.push({ check: "glossary-not-in-always-on-prefix", path: `${f}:${i + 1}`, detail: "glossary heading in an always-on file" });
          }
        });
        const termLines = lines.filter((l) => /^\s*[-*]\s+\*\*[^*]+\*\*\s*[—:-]\s+/.test(l)).length;
        if (termLines >= 12) {
          v.push({ check: "glossary-not-in-always-on-prefix", path: f, detail: `${termLines} term-definition lines look like a glossary dump` });
        }
      }
      return v;
    },
  },
  {
    id: "cli-commands-declare-authority",
    ktd: "KTD27",
    title: "every guild command has a row naming who may run it",
    run(ctx) {
      const v: Violation[] = [];
      const tablePath = "src/runtime/cli/commands.json";
      const usagePath = "scripts/runtime-usage.ts";
      if (!exists(path.join(ctx.root, usagePath))) return v;
      const table = readJson(path.join(ctx.root, tablePath));
      if (!table || typeof table.commands !== "object" || table.commands === null) {
        return [{ check: "cli-commands-declare-authority", path: tablePath, detail: "missing or has no commands object" }];
      }
      const commands = table.commands as Record<string, { script?: unknown; authority?: unknown }>;
      const allowed = new Set(["session", "assignment", "operator", "none", "bootstrap"]);
      // Every runtime script that is not a library is a command.
      const usage = read(path.join(ctx.root, usagePath));
      const body = usage.slice(Math.max(0, usage.indexOf("deepFreeze({")));
      const executables = [...body.matchAll(/^\s+"?([a-z0-9-]+)"?:\s*(LIBRARY)?/gm)].filter((m) => !m[2]).map((m) => m[1] as string);
      for (const id of executables) {
        if (!commands[id]) v.push({ check: "cli-commands-declare-authority", path: tablePath, detail: `runtime script '${id}' has no command row` });
      }
      for (const [name, row] of Object.entries(commands)) {
        const script = typeof row.script === "string" ? row.script : "";
        if (script === `runtime/scripts/${name}.js` ? !executables.includes(name) : !/^hooks\/dist\/[a-z-]+\.js$/.test(script)) {
          v.push({ check: "cli-commands-declare-authority", path: tablePath, detail: `command '${name}' names '${script}', which is not a compiled command` });
        }
        const authority = Array.isArray(row.authority) ? (row.authority as unknown[]) : [];
        if (authority.length === 0) {
          v.push({ check: "cli-commands-declare-authority", path: tablePath, detail: `command '${name}' declares no authority` });
        }
        for (const a of authority) {
          if (typeof a !== "string" || !allowed.has(a)) {
            v.push({ check: "cli-commands-declare-authority", path: tablePath, detail: `command '${name}' declares unknown authority '${String(a)}'` });
          }
        }
        // `none` means read-only for everyone: it cannot sit beside a credential.
        if (authority.includes("none") && authority.length > 1) {
          v.push({ check: "cli-commands-declare-authority", path: tablePath, detail: `command '${name}' mixes 'none' with another authority` });
        }
        if (authority.includes("bootstrap") && name !== "run-ensure") {
          v.push({ check: "cli-commands-declare-authority", path: tablePath, detail: `command '${name}' declares 'bootstrap', which only run-ensure may` });
        }
      }
      for (const [alias, target] of Object.entries((table.aliases ?? {}) as Record<string, unknown>)) {
        if (typeof target !== "string" || !commands[target]) {
          v.push({ check: "cli-commands-declare-authority", path: tablePath, detail: `alias '${alias}' points at a command that does not exist` });
        }
      }
      return v;
    },
  },
  {
    id: "domain-import-direction",
    failingIn: MOVED_DOMAINS,
    ktd: "KTD27",
    title: "imports point down the ordered domain list (report-only outside moved domains)",
    reportOnly: true,
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, ["src/"])) {
        if (isTestSource(f)) continue;
        const from = importArea(f);
        if (!from) continue;
        for (const spec of moduleSpecifiers(ctx.root, f)) {
          if (!spec.startsWith(".")) continue;
          const resolved = path.normalize(path.join(path.dirname(f), spec)).replace(/\\/g, "/");
          const to = importArea(`${resolved}/`);
          if (!to || to.rank <= from.rank) continue;
          v.push({
            check: "domain-import-direction",
            path: f,
            detail: `upward import: ${from.name} imports ${to.name} ('${spec}')`,
          });
        }
      }
      return v;
    },
  },
  {
    id: "index-named-exports",
    failingIn: MOVED_DOMAINS,
    ktd: "KTD1",
    title: "a domain index.ts lists named exports, never export * (report-only outside moved domains)",
    reportOnly: true,
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, ["src/domains/", "src/adapters/"])) {
        if (!/^src\/(?:domains\/[^/]+|adapters)\/index\.ts$/.test(f)) continue;
        const sf = parse(ctx.root, f);
        if (!sf) continue;
        for (const st of sf.statements) {
          if (!ts.isExportDeclaration(st) || st.exportClause !== undefined) continue;
          const line = sf.getLineAndCharacterOfPosition(st.getStart(sf)).line + 1;
          const spec = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? st.moduleSpecifier.text : "?";
          v.push({ check: "index-named-exports", path: `${f}:${line}`, detail: `export * from '${spec}'; list the names` });
        }
      }
      return v;
    },
  },
  {
    id: "entry-code-in-runtime-only",
    failingIn: MOVED_DOMAINS,
    ktd: "KTD27",
    title: "process.exit, argv, env and require.main only in src/runtime and state/io (report-only outside moved domains)",
    reportOnly: true,
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, ["src/domains/", "src/adapters/"])) {
        if (isTestSource(f) || f.startsWith("src/domains/state/io/")) continue;
        const sf = parse(ctx.root, f);
        if (!sf) continue;
        eachNode(sf, (n) => {
          if (!ts.isPropertyAccessExpression(n) || !ts.isIdentifier(n.expression)) return;
          const owner = n.expression.text;
          const member = n.name.text;
          const hit =
            (owner === "process" && (member === "exit" || member === "argv" || member === "env")) ||
            (owner === "require" && member === "main");
          if (!hit) return;
          const line = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
          v.push({ check: "entry-code-in-runtime-only", path: `${f}:${line}`, detail: `${owner}.${member} outside src/runtime and src/domains/state/io` });
        });
      }
      return v;
    },
  },
  {
    id: "guild-paths-from-storage-only",
    failingIn: MOVED_DOMAINS,
    ktd: "KTD15",
    title: ".guild path text only in src/domains/state/storage (report-only outside moved domains)",
    reportOnly: true,
    run(ctx) {
      const v: Violation[] = [];
      for (const f of tsFiles(ctx, ["src/"])) {
        if (isTestSource(f) || f.startsWith("src/domains/state/storage/")) continue;
        if (!read(path.join(ctx.root, f)).includes(".guild")) continue;
        const sf = parse(ctx.root, f);
        if (!sf) continue;
        eachNode(sf, (n) => {
          const text =
            ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text
            : ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n) ? n.text
            : null;
          if (text === null || !/(^|[\/"'\s])\.guild(\/|$)/.test(text)) return;
          const line = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
          v.push({ check: "guild-paths-from-storage-only", path: `${f}:${line}`, detail: "names a .guild path; resolve it through state storage" });
        });
      }
      return v;
    },
  },
];

// ---------------------------------------------------------------- runner
function buildCtx(root: string): Ctx {
  return {
    root,
    files: walk(root),
    dirs: walkDirs(root),
    manifest: readJson(path.join(root, ".claude-plugin/plugin.json")) ?? {},
  };
}

async function runChecks(root: string, only?: string): Promise<Violation[]> {
  const ctx = buildCtx(root);
  const out: Violation[] = [];
  for (const c of CHECKS) {
    if (only && c.id !== only) continue;
    const seen = new Set<string>();
    for (const v of await c.run(ctx)) {
      // One finding per (path, detail): two hits on one line are one thing to fix.
      const k = `${v.path}\u0000${v.detail}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(v);
    }
  }
  return out.sort((a, b) => (key(a) < key(b) ? -1 : 1));
}

function repoRoot(): string {
  // scripts/lint/ -> plugin root. Falls back to cwd when __dirname is absent (ESM).
  const here = typeof __dirname !== "undefined" ? __dirname : path.join(process.cwd(), "lint");
  return path.resolve(here, "..", "..");
}


async function main(argv: string[]): Promise<number> {
  const flag = (n: string) => argv.includes(`--${n}`);
  const opt = (n: string) => {
    const hit = argv.find((a) => a.startsWith(`--${n}=`));
    return hit ? hit.slice(n.length + 3) : undefined;
  };

  const root = path.resolve(opt("root") ?? repoRoot());
  const only = opt("check");

  if (flag("fixtures")) return await runFixtures(root);

  const violations = await runChecks(root, only);
  // The T01 baseline was retired at T16: nothing is waived.
  const baseline = new Set<string>();
  if (flag("write-baseline")) {
    console.error("layout-laws: the baseline was retired at T16; fix the violation instead");
    return 2;
  }

  const byCheck = new Map<string, { open: Violation[]; waived: Violation[] }>();
  for (const c of CHECKS) byCheck.set(c.id, { open: [], waived: [] });
  for (const v of violations) {
    const bucket = byCheck.get(v.check);
    if (!bucket) continue;
    (baseline.has(key(v)) ? bucket.waived : bucket.open).push(v);
  }

  const stale = [...baseline].filter((b) => !violations.some((v) => key(v) === b));
  const reportOnlyIds = new Set(CHECKS.filter((c) => c.reportOnly).map((c) => c.id));
  const checkById = new Map(CHECKS.map((c) => [c.id, c]));
  const failingOf = (id: string, list: Violation[]): Violation[] => list.filter((v) => isFailing(checkById.get(id)!, v));
  const failingOpen = (): number =>
    [...byCheck.entries()].reduce((n, [id, b]) => n + failingOf(id, b.open).length, 0);

  if (flag("json")) {
    console.log(JSON.stringify({ violations, baselined: baseline.size, stale, report_only: [...reportOnlyIds] }, null, 2));
  } else {
    console.log(`layout-laws — ${CHECKS.length} checks · root ${path.relative(process.cwd(), root) || "."} · no baseline`);
    for (const c of CHECKS) {
      if (only && c.id !== only) continue;
      const b = byCheck.get(c.id)!;
      const status = b.open.length === 0 ? "PASS" : failingOf(c.id, b.open).length > 0 ? "FAIL" : "REPORT";
      const waived = b.waived.length ? ` (+${b.waived.length} baselined)` : "";
      console.log(`  ${status}  ${c.id.padEnd(42)} ${c.ktd.padEnd(11)} open=${b.open.length}${waived}  ${c.title}`);
      const shown = flag("all") ? b.open.length : 12;
      for (const v of b.open.slice(0, shown)) console.log(`        · ${v.path} — ${v.detail}`);
      if (b.open.length > shown) console.log(`        · … ${b.open.length - shown} more`);
    }
    const open = failingOpen();
    const reported = violations.length - open;
    console.log(`total: ${open} violations · 0 baselined · ${open} open` + (reported > 0 ? ` · ${reported} report-only` : ""));
    if (stale.length) {
      console.log(`note: ${stale.length} baseline entries no longer reproduce — a lane fixed them; run --write-baseline to shrink.`);
    }
  }

  return failingOpen() === 0 ? 0 : 1;
}

/** Anti-vacuity: every check must flag its own known-positive fixture. */
async function runFixtures(root: string): Promise<number> {
  const dir = path.join(root, "scripts/lint/__tests__/fixtures");
  let failed = 0;
  const all = isDir(dir) ? fs.readdirSync(dir).filter((d) => isDir(path.join(dir, d))).sort() : [];
  console.log(`layout-laws fixtures — ${CHECKS.length} checks, ${all.length} fixture trees`);
  for (const c of CHECKS) {
    // `<id>/` is the base fixture; `<id>.<variant>/` pins a specific bypass.
    const mine = all.filter((d) => d === c.id || d.startsWith(`${c.id}.`));
    if (!mine.includes(c.id)) {
      console.log(`  MISSING  ${c.id.padEnd(42)} no fixture at scripts/lint/__tests__/fixtures/${c.id}/`);
      failed++;
    }
    for (const name of mine) {
      // `<id>.__<variant>` is a NEGATIVE control: a compliant tree the check must
      // leave alone, so a check cannot pass anti-vacuity by failing everything.
      const negative = /\.__/.test(name);
      const hits = await runChecks(path.join(dir, name), c.id);
      const ok = negative ? hits.length === 0 : hits.length > 0;
      if (!ok) failed++;
      const label = negative ? (ok ? "CLEAN " : "OVERFLAG") : (ok ? "FLAGS " : "VACUOUS");
      const tail = !negative && ok ? ` — ${hits[0].path}: ${hits[0].detail}` : "";
      console.log(`  ${label}  ${name.padEnd(52)} hits=${hits.length}${tail}`);
    }
  }
  const orphan = all.filter((d) => !CHECKS.some((c) => d === c.id || d.startsWith(`${c.id}.`)));
  for (const o of orphan) {
    console.log(`  ORPHAN   ${o.padEnd(42)} fixture has no matching check`);
    failed++;
  }
  console.log(failed === 0 ? "all checks flag their fixture" : `${failed} check(s) did not flag their fixture`);
  return failed === 0 ? 0 : 1;
}

// `process.exitCode`, never `process.exit()`: on a pipe, exiting truncates any
// stdout still buffered, which silently cut `--json` off mid-object at 64 KiB.
main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    console.error(err);
    process.exitCode = 2;
  },
);
