/**
 * restructure — the planning half of the source-move tool (3.4.0 Source move).
 *
 * Pure over (root, file list, move map): it reads files, never writes. The CLI in
 * `restructure.ts` applies a plan with `git mv` so history follows each file.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as ts from "typescript";
import { importArea, isTestSource } from "../lint/import-order";

export interface Move {
  from: string;
  to: string;
}

export interface MoveMap {
  /** The domain this map moves; names the PR, not a filter. */
  domain: string;
  moves: Move[];
}

export interface ImportEdit {
  /** Path of the importing file BEFORE the move. */
  file: string;
  /** Path the importing file has AFTER the move (same as `file` when it stays). */
  fileAfter: string;
  line: number;
  before: string;
  after: string;
  /** Character range of the specifier text inside the importing file. */
  start: number;
  end: number;
}

export interface RestructurePlan {
  moves: Move[];
  edits: ImportEdit[];
  /** Files whose only content re-exports a moved file; deleted on apply. */
  forwarders: string[];
  /** Root-relative path text naming a moved file, to update by hand. */
  pathReferences: Array<{ file: string; line: number; text: string }>;
}

export interface UpwardImport {
  file: string;
  from: string;
  to: string;
  specifier: string;
}

const SCAN_PREFIXES = ["src/", "hooks/", "scripts/", "tests/", "mcp-servers/"];
const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", ".worktrees", "coverage", ".guild"]);
/** Compile outputs at the repo root only; src/runtime is source and is scanned. */
const IGNORED_ROOT_DIRS = new Set(["runtime"]);

const posix = (p: string): string => p.replace(/\\/g, "/");

/** Every file under root, repo-relative POSIX, deterministic order. */
export function listFiles(root: string, rel = "", out: string[] = []): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (!IGNORED_DIRS.has(e.name) && !(rel === "" && IGNORED_ROOT_DIRS.has(e.name))) listFiles(root, r, out);
    } else if (e.isFile()) {
      out.push(r);
    }
  }
  return out;
}

const isTsSource = (f: string): boolean => /\.tsx?$/.test(f) && !f.endsWith(".d.ts");
const isScanned = (f: string): boolean =>
  isTsSource(f) && (SCAN_PREFIXES.some((p) => f.startsWith(p)) || !f.includes("/")) && !/(^|\/)fixtures\//.test(f);

/** Reads and validates a move map. Throws with every problem found, not the first. */
export function loadMoveMap(root: string, raw: unknown, files: readonly string[]): MoveMap {
  const problems: string[] = [];
  const obj = (raw ?? {}) as { domain?: unknown; moves?: unknown };
  if (typeof obj.domain !== "string" || obj.domain.length === 0) problems.push("domain must be a non-empty string");
  if (!Array.isArray(obj.moves) || obj.moves.length === 0) problems.push("moves must be a non-empty array");
  const present = new Set(files);
  const moves: Move[] = [];
  const froms = new Set<string>();
  const tos = new Set<string>();
  for (const [i, m] of (Array.isArray(obj.moves) ? obj.moves : []).entries()) {
    const from = typeof m?.from === "string" ? posix(path.posix.normalize(m.from)) : "";
    const to = typeof m?.to === "string" ? posix(path.posix.normalize(m.to)) : "";
    if (!from || !to) {
      problems.push(`moves[${i}] needs string from and to`);
      continue;
    }
    for (const p of [from, to]) {
      if (p.startsWith("../") || p.startsWith("/") || path.isAbsolute(p)) problems.push(`moves[${i}] path leaves the repo: ${p}`);
    }
    if (from === to) problems.push(`moves[${i}] from equals to: ${from}`);
    if (!present.has(from)) problems.push(`moves[${i}] from does not exist: ${from}`);
    if (froms.has(from)) problems.push(`moves[${i}] duplicate from: ${from}`);
    if (tos.has(to)) problems.push(`moves[${i}] duplicate to: ${to}`);
    froms.add(from);
    tos.add(to);
    moves.push({ from, to });
  }
  for (const m of moves) {
    if (present.has(m.to) && !froms.has(m.to)) problems.push(`to already exists and is not itself moved: ${m.to}`);
  }
  if (problems.length > 0) throw new Error(`invalid move map:\n  - ${problems.join("\n  - ")}`);
  void root;
  return { domain: obj.domain as string, moves };
}

interface Specifier {
  text: string;
  start: number;
  end: number;
  line: number;
}

function specifiersOf(source: string, file: string): { specs: Specifier[]; sf: ts.SourceFile } {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const specs: Specifier[] = [];
  const push = (lit: ts.StringLiteralLike): void => {
    specs.push({
      text: lit.text,
      start: lit.getStart(sf) + 1,
      end: lit.getEnd() - 1,
      line: sf.getLineAndCharacterOfPosition(lit.getStart(sf)).line + 1,
    });
  };
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) {
      push(n.moduleSpecifier);
    } else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteralLike(n.argument.literal)) {
      push(n.argument.literal);
    } else if (ts.isCallExpression(n) && n.arguments.length >= 1) {
      const callee = n.expression;
      const isRequire = ts.isIdentifier(callee) && callee.text === "require";
      const isDynamicImport = callee.kind === ts.SyntaxKind.ImportKeyword;
      const isMock = ts.isPropertyAccessExpression(callee) && callee.name.text === "module" && ts.isIdentifier(callee.expression) && callee.expression.text === "mock";
      const arg = n.arguments[0];
      if ((isRequire || isDynamicImport || isMock) && arg !== undefined && ts.isStringLiteralLike(arg)) push(arg);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { specs, sf };
}

type SpecStyle = { ext: "" | ".js" | ".ts" | ".tsx"; implicitIndex: boolean };

/** Resolve a relative specifier to a known file, and remember how it was written. */
function resolveSpecifier(importer: string, spec: string, present: ReadonlySet<string>): { target: string; style: SpecStyle } | null {
  if (!spec.startsWith(".")) return null;
  const base = posix(path.posix.normalize(path.posix.join(path.posix.dirname(importer), spec)));
  const candidates: Array<{ target: string; style: SpecStyle }> = [];
  if (/\.tsx?$/.test(base)) candidates.push({ target: base, style: { ext: base.endsWith(".tsx") ? ".tsx" : ".ts", implicitIndex: false } });
  if (base.endsWith(".js")) {
    const stem = base.slice(0, -3);
    candidates.push({ target: `${stem}.ts`, style: { ext: ".js", implicitIndex: false } });
    candidates.push({ target: `${stem}.tsx`, style: { ext: ".js", implicitIndex: false } });
  }
  candidates.push({ target: `${base}.ts`, style: { ext: "", implicitIndex: false } });
  candidates.push({ target: `${base}.tsx`, style: { ext: "", implicitIndex: false } });
  candidates.push({ target: `${base}/index.ts`, style: { ext: "", implicitIndex: true } });
  for (const c of candidates) if (present.has(c.target)) return c;
  return null;
}

function writeSpecifier(importerAfter: string, targetAfter: string, style: SpecStyle): string {
  let to = targetAfter;
  if (style.implicitIndex && /\/index\.ts$/.test(to)) to = to.slice(0, -"/index.ts".length);
  else if (style.ext === "") to = to.replace(/\.tsx?$/, "");
  else if (style.ext === ".js") to = to.replace(/\.tsx?$/, ".js");
  let rel = path.posix.relative(path.posix.dirname(importerAfter), to);
  if (rel === "") rel = ".";
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
}

/**
 * A forwarder: every statement is an export-from, and all of them name one moved
 * file. An index.ts is a public API, never a forwarder, however short it is.
 */
function forwardedTarget(source: string, file: string, present: ReadonlySet<string>, moved: ReadonlyMap<string, string>): string | null {
  if (/(^|\/)index\.tsx?$/.test(file)) return null;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  if (sf.statements.length === 0) return null;
  let target: string | null = null;
  for (const st of sf.statements) {
    if (!ts.isExportDeclaration(st) || !st.moduleSpecifier || !ts.isStringLiteralLike(st.moduleSpecifier)) return null;
    const r = resolveSpecifier(file, st.moduleSpecifier.text, present);
    if (r === null || !moved.has(r.target)) return null;
    if (target !== null && target !== r.target) return null;
    target = r.target;
  }
  return target;
}

export function planRestructure(root: string, map: MoveMap, files: readonly string[]): RestructurePlan {
  const present = new Set(files);
  const moved = new Map(map.moves.map((m) => [m.from, m.to]));
  const after = (f: string): string => moved.get(f) ?? f;
  const scanned = files.filter(isScanned);
  const sources = new Map<string, string>();
  for (const f of scanned) sources.set(f, fs.readFileSync(path.join(root, f), "utf8"));

  // Forwarders first: an importer of a forwarder is redirected to what it forwarded.
  const forwarderOf = new Map<string, string>();
  for (const f of scanned) {
    if (moved.has(f)) continue;
    const t = forwardedTarget(sources.get(f) as string, f, present, moved);
    if (t !== null) forwarderOf.set(f, t);
  }

  const edits: ImportEdit[] = [];
  for (const f of scanned) {
    if (forwarderOf.has(f)) continue;
    const fileAfter = after(f);
    for (const spec of specifiersOf(sources.get(f) as string, f).specs) {
      const r = resolveSpecifier(f, spec.text, present);
      if (r === null) continue;
      const through = forwarderOf.get(r.target);
      const target = through ?? r.target;
      if (fileAfter === f && !moved.has(target) && through === undefined) continue;
      const style: SpecStyle = through === undefined ? r.style : { ext: r.style.ext, implicitIndex: false };
      const next = writeSpecifier(fileAfter, after(target), style);
      if (next === spec.text) continue;
      edits.push({ file: f, fileAfter, line: spec.line, before: spec.text, after: next, start: spec.start, end: spec.end });
    }
  }

  // Root-relative path text (compile tables, manifests, workflows) is listed, not edited.
  const pathReferences: RestructurePlan["pathReferences"] = [];
  const textFiles = files.filter((f) => /\.(ts|tsx|json|ya?ml|md|sh)$/.test(f) && !/(^|\/)fixtures\//.test(f) && !f.endsWith("package-lock.json"));
  const froms = [...moved.keys()];
  for (const f of textFiles) {
    const body = sources.get(f) ?? fs.readFileSync(path.join(root, f), "utf8");
    if (!froms.some((p) => body.includes(p))) continue;
    for (const [i, line] of body.split("\n").entries()) {
      for (const p of froms) {
        if (line.includes(p)) pathReferences.push({ file: f, line: i + 1, text: p });
      }
    }
  }

  return { moves: map.moves, edits, forwarders: [...forwarderOf.keys()].sort(), pathReferences };
}

/** The content each edited file should have, keyed by its path AFTER the move. */
export function editedContents(root: string, plan: RestructurePlan): Map<string, string> {
  const byFile = new Map<string, ImportEdit[]>();
  for (const e of plan.edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
  const out = new Map<string, string>();
  for (const [file, list] of byFile) {
    let body = fs.readFileSync(path.join(root, file), "utf8");
    for (const e of [...list].sort((a, b) => b.start - a.start)) body = body.slice(0, e.start) + e.after + body.slice(e.end);
    out.set((list[0] as ImportEdit).fileAfter, body);
  }
  return out;
}

/** Every import that points UP the ordered list, optionally for one area. */
export function upwardImports(root: string, files: readonly string[], domain?: string): UpwardImport[] {
  const present = new Set(files);
  const out: UpwardImport[] = [];
  const seen = new Set<string>();
  for (const f of files) {
    if (!f.startsWith("src/") || !isTsSource(f) || isTestSource(f)) continue;
    const from = importArea(f);
    if (!from || (domain !== undefined && from.name !== domain)) continue;
    for (const spec of specifiersOf(fs.readFileSync(path.join(root, f), "utf8"), f).specs) {
      const r = resolveSpecifier(f, spec.text, present);
      const to = importArea(r?.target ?? `${posix(path.posix.normalize(path.posix.join(path.posix.dirname(f), spec.text)))}/`);
      if (!to || to.rank <= from.rank || seen.has(`${f}\u0000${spec.text}`)) continue;
      seen.add(`${f}\u0000${spec.text}`);
      out.push({ file: f, from: from.name, to: to.name, specifier: spec.text });
    }
  }
  return out;
}
