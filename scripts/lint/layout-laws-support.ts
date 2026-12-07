/**
 * layout-laws-support — the analysis layout-laws.ts runs its checks on: the locked
 * lists, the fs walk, the TypeScript and shell readers, the overlay enforcement
 * proof and the shared derivations. The checks and the runner stay in layout-laws.ts.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as ts from "typescript";
import { importArea } from "./import-order";

// ---------------------------------------------------------------- locked lists
// Not editable by a lane. Changing either list requires operator confirmation.
export const COMMAND_NAMES_13 = [
  "guild", "init", "ideate", "plan", "build", "qa", "ops",
  "learn", "wiki", "initiative", "config", "status", "maintain",
];
export const ASSEMBLER_NAMES_17 = [
  "using-guild", "init", "brainstorm", "plan", "team-compose", "execute-plan",
  "quality", "operations", "learn", "wiki", "initiative", "review", "diagnose",
  "evolve", "create-skill", "create-specialist", "reflect",
];
export const MACHINERY_AGENTS_4 = ["team-lead", "context-manager", "advisor", "developer"];
export const WORKFLOW_CLASSES_5 = ["product", "research", "debug", "ops", "init"];

// ---------------------------------------------------------------- tiny fs utils
export const IGNORED_DIRS = new Set([
  "node_modules", ".git", "dist", "build", ".worktrees", "coverage", ".guild",
]);

export function exists(p: string): boolean {
  try { fs.statSync(p); return true; } catch { return false; }
}

export function isDir(p: string): boolean {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

export function read(p: string): string {
  try { return fs.readFileSync(p, "utf8"); } catch { return ""; }
}

/** Recursive file walk, repo-relative POSIX paths, deterministic order. */
export function walk(root: string, rel = "", out: string[] = []): string[] {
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

export function walkDirs(root: string, rel = "", out: string[] = []): string[] {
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
export function isFixturePath(f: string): boolean {
  const live = liveOf(f);
  return live.includes("__tests__/fixtures/") || live.includes("__fixtures__/") ||
    live.includes("/fixtures/");
}

/**
 * A module-resource mirror: `src/modules/<mod>/resources/<live path>`, written by
 * `sync:module-resources` from the live file and never hand-edited (AGENTS.md).
 */
export const MODULE_RESOURCE_MIRROR_RE = /^src\/modules\/[^/]+\/resources\//;

export function isModuleResourceMirror(f: string): boolean {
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
export function liveOf(f: string): string {
  return f.replace(MODULE_RESOURCE_MIRROR_RE, "");
}

/**
 * The lint tooling's own source names every forbidden pattern it greps for, so it
 * must never be its own subject. Resolved through `liveOf` so the live file and
 * every mirror of it get the identical verdict, at any mirror depth or future
 * mirror home. (T02: without this, `lint:layout` is red on a clean tree for the
 * lint's own text — 12 open, all mirror-only.)
 */
export function isLayoutLawsSource(f: string): boolean {
  return liveOf(f).startsWith("scripts/lint/");
}

export function under(files: string[], ...prefixes: string[]): string[] {
  return files.filter((f) => prefixes.some((p) => f === p || f.startsWith(p)));
}

export function readJson(p: string): any {
  const raw = read(p);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// ---------------------------------------------------------------- model types
export interface Violation { check: string; path: string; detail: string; }
export interface Check {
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
export interface Ctx {
  root: string;
  files: string[];
  dirs: string[];
  manifest: any;
}

export function key(v: Violation): string { return `${v.check}::${v.path}::${v.detail}`; }

/** True when this finding fails the run: a failing check, or a moved domain's file. */
export function isFailing(c: Pick<Check, "reportOnly" | "failingIn">, v: Violation): boolean {
  if (!c.reportOnly) return true;
  const area = importArea(v.path.replace(/:\d+$/, ""));
  return area !== null && (c.failingIn ?? []).includes(area.name);
}

// ------------------------------------------------------------------ TS analysis
// Guard checks must see a real CALL SITE, never a token that happens to appear in a
// comment or a string. Everything below parses with the TypeScript compiler API
// (typescript is already a devDependency of scripts/).

export const AST_CACHE = new Map<string, ts.SourceFile | null>();

export function parse(root: string, rel: string): ts.SourceFile | null {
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

export function isCompiledJs(rel: string): boolean {
  return /\.(js|mjs|cjs)$/.test(rel);
}

export function eachNode(node: ts.Node, fn: (n: ts.Node) => void): void {
  fn(node);
  node.forEachChild((c) => eachNode(c, fn));
}

/** The callee name of a CallExpression: `f()` -> "f", `a.b.f()` -> "f". */
export function calleeName(n: ts.CallExpression): string | null {
  const e = n.expression;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.name)) return e.name.text;
  return null;
}

/** True only when `name` appears as an actual invoked callee in this file. */
export function hasCallTo(root: string, rel: string, name: string): boolean {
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

export interface ShWord { text: string; quoted: boolean; }
export interface ShCommand { words: ShWord[]; redirects: ShWord[]; index: number; }

export const SH_KEYWORDS = new Set(["then", "do", "else", "elif", "fi", "done", "in", "{", "}", "!"]);

/** Split a shell script into commands, honouring quotes, escapes, heredocs, comments. */
export function lexShell(text: string): ShCommand[] {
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
export function shellHead(c: ShCommand): ShWord | null {
  let ws = c.words;
  while (ws.length && (SH_KEYWORDS.has(ws[0].text) ||
         (!ws[0].quoted && /^[A-Za-z_][A-Za-z0-9_]*=/.test(ws[0].text)) ||
         ws[0].text === "command" || ws[0].text === "exec" || ws[0].text === "sudo")) {
    ws = ws.slice(1);
  }
  return ws[0] ?? null;
}

/** Index of the first real invocation of `name`, or -1. Quoted heads never count. */
export function shellInvokeIndex(root: string, rel: string, name: string): number {
  for (const c of lexShell(read(path.join(root, rel)))) {
    const head = shellHead(c);
    if (!head || head.quoted) continue;
    if (head.text === name || head.text.endsWith(`/${name}`)) return c.index;
  }
  return -1;
}

export function shellInvokes(root: string, rel: string, name: string): boolean {
  return shellInvokeIndex(root, rel, name) >= 0;
}

export const SHELL_WRITING_COMMANDS = new Set([
  "mkdir", "cp", "mv", "tee", "touch", "rm", "ln", "install", "rsync", "dd", "truncate",
]);

/**
 * The first command that writes a path this analyzer cannot prove is outside
 * `.guild`. A literal `.guild` target is a proven write; a target built from a shell
 * variable is UNPROVABLE and counts as a write too — fail closed, so a guard cannot
 * be evaded by assigning the path first.
 */
export const SHELL_INTERPRETERS = new Set([
  "node", "npx", "bun", "bunx", "tsx", "deno", "python", "python3", "bash", "sh", "zsh",
]);

export type ShWriteKind = "guild" | "variable" | "spawn";

export function shellGuildWriteIndex(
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
export function callsAnything(root: string, rel: string, names: string[]): boolean {
  const isShell = rel.endsWith(".sh") || rel.endsWith(".bash");
  return names.some((n) => (isShell ? shellInvokes(root, rel, n) : hasCallTo(root, rel, n)));
}

export const WRITE_CALL_NAMES = [
  "writeFileSync", "writeFile", "mkdirSync", "mkdir", "appendFileSync", "appendFile",
  "rmSync", "rm", "renameSync", "rename", "cpSync", "copyFileSync", "outputFileSync",
];

export const FS_MODULES = new Set([
  "fs", "node:fs", "fs/promises", "node:fs/promises", "graceful-fs", "fs-extra",
]);

/**
 * Does this file reach the fs module in ANY form — a direct import/require/dynamic
 * import/export-from, or a relative module that itself does (a re-export)? Name-based
 * write detection is defeated by `fs["writeFileSync"]`, aliases and indirection, so
 * the entry guard keys off fs REACHABILITY instead and over-approximates on purpose.
 */
export const FS_REACH_CACHE = new Map<string, boolean>();

export function referencesFsModule(root: string, rel: string, depth = 1): boolean {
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
export function fsWriteBindings(root: string, rel: string): { direct: Set<string>; ns: Set<string> } {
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
export function performsWrite(root: string, rel: string): boolean {
  if (rel.endsWith(".sh") || rel.endsWith(".bash") || isShellEntry(root, rel)) {
    const stripped = shellCodeText(root, rel);
    return /(^|\s)(mkdir|cp|mv|touch|tee|install)\s/.test(stripped) || />>?\s*"?\$/.test(stripped);
  }
  return writeCalls(root, rel).length > 0;
}

/** Every fs write call site in a JS/TS file. */
export function writeCalls(root: string, rel: string): ts.CallExpression[] {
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
export function shellCodeText(root: string, rel: string): string {
  return read(path.join(root, rel))
    .split("\n").map((l) => l.replace(/(^|\s)#.*$/, "")).join("\n");
}

/**
 * The code text of a file with comments removed. For JS/TS this is the text of
 * every string, template and regex literal (a `.guild` path can only live there);
 * for shell it is the script minus `#` comments.
 */
export function codeText(root: string, rel: string): string {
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
export function moduleSpecifiers(root: string, rel: string): string[] {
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
export function stringLiterals(root: string, rel: string): string[] {
  const sf = parse(root, rel);
  if (!sf) return [];
  const out: string[] = [];
  eachNode(sf, (n) => {
    if (ts.isStringLiteralLike(n)) out.push(n.text);
    else if (ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) out.push(n.text);
  });
  return out;
}

export function mentionsPathInCode(root: string, rel: string, needle: string): boolean {
  return stringLiterals(root, rel).some((s) => s.includes(needle));
}

// ---------------------------------------------------- overlay enforcement proof
/** The nearest enclosing function-like body, or the source file. */
export function enclosingBody(n: ts.Node): ts.Node {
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

export const FAILURE_CALL_NAMES = new Set([
  "push", "fail", "reject", "invalid", "error", "throwError", "addViolation", "violation",
]);

/** A node that produces a failure: a throw, a `return false`, or a rejection call. */
export function isFailureNode(n: ts.Node): boolean {
  if (ts.isThrowStatement(n)) return true;
  if (ts.isReturnStatement(n) && n.expression &&
      n.expression.kind === ts.SyntaxKind.FalseKeyword) return true;
  if (ts.isCallExpression(n)) {
    const c = calleeName(n);
    if (c && FAILURE_CALL_NAMES.has(c)) return true;
  }
  return false;
}

export function containsRef(n: ts.Node, names: Set<string>): boolean {
  let hit = false;
  eachNode(n, (x) => { if (!hit && ts.isIdentifier(x) && names.has(x.text)) hit = true; });
  return hit;
}

export const ITERATION_METHODS = new Set(["every", "some", "filter", "find", "forEach", "map", "flatMap"]);
export const PREDICATE_METHODS = new Set(["every", "some", "includes", "has", "find", "filter"]);

/**
 * Names that carry the required-node set's value: the set itself, a `for…of` binding
 * over it, a variable initialised from it, and a callback parameter it iterates.
 * Without this, `for (const n of REQUIRED_NODES) if (!overlay.includes(n)) throw`
 * would read as non-enforcing.
 */
export function aliasesOf(sf: ts.SourceFile, name: string): Set<string> {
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
export type EnforcementVerdict =
  | { ok: true }
  | { ok: false; reason: string };

export const REJECT_CALL_RE = /fail|reject|error|violation|push/i;
export const ERROR_KEY_RE = /error|violation|invalid|fail|refus|reject|blocked/i;
export const LOG_CALL_RE = /^(log|info|debug|warn|trace|table|dir)$/;

/** A `return` that hands back a failure value. */
export function returnsFailure(r: ts.ReturnStatement): boolean {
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
export function branchRejects(branch: ts.Node): boolean {
  let rejects = false;
  eachNode(branch, (n) => {
    if (rejects) return;
    if (ts.isThrowStatement(n)) { rejects = true; return; }
    if (ts.isReturnStatement(n) && returnsFailure(n)) { rejects = true; return; }
  });
  return rejects;
}

export function isValidatorFunction(n: ts.Node): boolean {
  return ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) ||
    ts.isArrowFunction(n) || ts.isMethodDeclaration(n);
}

export function enforcementVerdict(sf: ts.SourceFile, name: string): EnforcementVerdict {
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
export function nonEmptySet(init: ts.Expression | undefined): boolean {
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

export const PROTECTED_NODES = ["product.qa", "d5", "d8", "ops.first-run"];
export const DEFAULT_GRAPH_IDS = [
  "product.define", "product.build", "product.qa", "d5", "d8", "ops.first-run",
  "product.release",
];
/** The overlay under test drops `product.qa` — the KTD42 "qa before release" node. */
export const OVERLAY_MISSING_IDS = DEFAULT_GRAPH_IDS.filter((n) => n !== "product.qa");
export const asGraph = (ids: string[]) => ({ class: "product", nodes: ids.map((id) => ({ id })) });

export const VALIDATOR_EXPORT_RE = /^(applyOverlay|validateOverlay|checkOverlay|assertOverlay|overlay\w*|\w*Overlay)$/;

/** Does the returned value serialize to something the lint can call a failure? */
export function classifyOracleResult(value: unknown): "failure" | "not-failure" {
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
export function overlayValidatorFiles(ctx: Ctx): string[] {
  return tsFiles(ctx, DOMAIN_PREFIXES)
    .filter((f) => /overlay|workflow[-_]?graph/i.test(f) && !f.endsWith(".test.ts"));
}

export async function runOverlayOracle(ctx: Ctx): Promise<Violation[]> {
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
export function silenceConsole(): () => void {
  const saved = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  const noop = () => {};
  console.log = noop; console.warn = noop; console.error = noop; console.info = noop;
  return () => {
    console.log = saved.log; console.warn = saved.warn;
    console.error = saved.error; console.info = saved.info;
  };
}

export function pathToFileUrl(abs: string): string {
  const p = path.resolve(abs).replace(/\\/g, "/");
  return `file://${p.startsWith("/") ? "" : "/"}${p}`;
}

/**
 * SessionStart must bootstrap AND project the Guild surface (KTD31 / R48). Pinned
 * by T14 to the four calls hooks/using-guild-bootstrap.ts makes, one exact name
 * each: a loose alias (`compose`, `project`) matched unrelated calls.
 */
export const SESSION_START_REQUIRED_CALLS: Array<{ names: string[]; label: string }> = [
  { names: ["ensureStorageLayout"], label: "ensureStorageLayout (layout bootstrap)" },
  { names: ["bindSession"], label: "bindSession (session binding on the run)" },
  { names: ["projectSurfaces"], label: "projectSurfaces (surface projection)" },
  { names: ["composeSessionPrompt"], label: "composeSessionPrompt (prompt compose at bind)" },
];

// ------------------------------------------------------------- shared derivations
/** Every surface tree that ships as prompt-loaded markdown, pre- and post-fold. */
export const SURFACE_PREFIXES = [
  "commands/", "skills/", "agents/", "templates/", "src/surfaces/",
];
/** Every TypeScript tree that is domain (business) code, pre- and post-fold. */
export const DOMAIN_PREFIXES = ["src/modules/", "src/domains/"];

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
export function writesWikiPath(root: string, rel: string): boolean {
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
export const GUILD_JOIN_ALLOWLIST = [
  // state storage: the ONLY code that may build a .guild path. Kept minimal on
  // purpose — every entry here is a file that provably needs the exemption today,
  // never a directory added "in case".
  "src/domains/state/storage/",
  // storage-v2 / layout migration: must name the legacy shape in order to move it.
  // T12 folded `migrations` into the state domain, so the exemption is now the
  // migration files by name rather than a whole module directory.
  "src/domains/knowledge/index/wiki-importance.ts",
  "src/domains/lifecycle/runs/controller/host-cutover-controller.ts",
  "scripts/dot-guild/",
];

export function isStorageAllowlisted(f: string): boolean {
  const live = liveOf(f);
  return GUILD_JOIN_ALLOWLIST.some((p) => live === p || live.startsWith(p));
}

/** Strip redundant parentheses: `(path.join)` and `(".guild")` are their inner node. */
export function unwrapParens(n: ts.Expression): ts.Expression {
  return ts.isParenthesizedExpression(n) ? unwrapParens(n.expression) : n;
}

/**
 * Constant-fold a string expression. Handles a literal, a parenthesized literal,
 * and `+` concatenation of those, so `"." + "guild"` is the same argument as
 * `".guild"` (codex G-lane r5). `null` when the value is not static.
 */
export function staticString(n: ts.Expression): string | null {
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
export function pathJoinAliases(sf: ts.SourceFile): Set<string> {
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
export function invokedName(n: ts.CallExpression): string | null {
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
export const TEMPLATE_HOLE = " ";
export const TEMPLATE_GUILD_RE = new RegExp(`${TEMPLATE_HOLE}[\\s\\S]*[\\\\/]\\.guild(?![A-Za-z0-9_-])`);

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
export function guildPathConstructions(root: string, rel: string): Array<{ line: number }> {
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

export function tsFiles(ctx: Ctx, prefixes: string[]): string[] {
  return under(ctx.files, ...prefixes).filter(
    (f) => (f.endsWith(".ts") || f.endsWith(".tsx")) &&
      !f.endsWith(".d.ts") && !isFixturePath(f),
  );
}

export function skillGlobEntries(ctx: Ctx): string[] {
  const m = ctx.manifest;
  return Array.isArray(m?.skills) ? m.skills : [];
}

/** Resolve the plugin.json skills glob to concrete skill ids + their folder. */
export function resolveIndexedSkills(ctx: Ctx): Array<{ id: string; dir: string }> {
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

export function commandFiles(ctx: Ctx): string[] {
  return ctx.files.filter(
    (f) => (/^commands\/[^/]+\.md$/.test(f) || /^src\/surfaces\/commands\/[^/]+\.md$/.test(f)),
  );
}

export function aliasAllowlist(ctx: Ctx): string[] {
  for (const p of ["commands/aliases.allowlist.json", "src/surfaces/commands/aliases.allowlist.json"]) {
    const j = readJson(path.join(ctx.root, p));
    if (Array.isArray(j)) return j.map(String);
    if (Array.isArray(j?.aliases)) return j.aliases.map(String);
  }
  return [];
}

/** hooks.json command string -> the authored source file it is built from. */
export function hookSources(ctx: Ctx): Array<{ event: string; source: string }> {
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

export const WRITE_CALL = /\b(writeFileSync|writeFile|mkdirSync|appendFileSync|rmSync|renameSync|cpSync)\s*\(/;

export function isShellEntry(root: string, rel: string): boolean {
  if (rel.endsWith(".sh") || rel.endsWith(".bash")) return true;
  const first = read(path.join(root, rel)).split("\n", 1)[0] ?? "";
  return /^#!.*\b(bash|sh|zsh|dash)\b/.test(first);
}

export const PROGRAM_CACHE = new Map<string, ts.Program | null>();

export function singleFileProgram(root: string, rel: string): ts.Program | null {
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
