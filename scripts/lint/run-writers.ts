/**
 * Writers of a run directory, by kind (authority channel).
 *
 *   npx tsx lint/run-writers.ts [--root <plugin>] [--list]
 *
 * Every Guild function that writes under `.guild/runs/<run>/` belongs to one of
 * seven kinds, each with its own authorization. The inventory
 * (lint/run-writers.json) lists each such function with its kind; this lint
 * finds, by syntax, every function that both names a run directory and calls a
 * file-system write, and fails on one that is not in the inventory, or on an
 * inventory row that names no such function any more.
 *
 * A function "names a run directory" when its own text (nested functions
 * excluded) uses an identifier or property whose name says run dir / runs dir,
 * calls withRunWrite, or uses the string literal "runs". A write is a call of a file-system mutator
 * (fs.writeFileSync and friends) or of a Guild write helper listed below.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as ts from "typescript";

export const RUN_WRITER_KINDS = Object.freeze([
  "run_start",
  "binding_writer",
  "close",
  "reconcile",
  "controller",
  "worker_claim",
  "host_tool",
] as const);
export type RunWriterKind = (typeof RUN_WRITER_KINDS)[number];

export interface RunWriterRow {
  readonly file: string;
  readonly function: string;
  readonly kind: RunWriterKind;
}

const SCAN_ROOTS = ["src", "hooks", "scripts"] as const;
const SKIP_DIRS = new Set(["node_modules", "dist", "__tests__", "__fixtures__", "fixtures", "test-support", "evals"]);
const WRITE_CALLS = new Set([
  "writeFileSync", "appendFileSync", "renameSync", "mkdirSync", "rmSync", "unlinkSync", "copyFileSync", "cpSync", "symlinkSync", "truncateSync",
  "writeFile", "appendFile", "rename", "mkdir", "rm", "unlink", "copyFile",
  "writeContainedFile", "atomicWriteFile", "writeFileAtomic", "writeJsonAtomic", "appendJsonl",
]);
const RUN_DIR_NAME = /^(?:withRunWrite|runDir|runsDir|runsRoot|runRoot|runDirFor|runDirOf|resolveRunDir|runDirectory|runDirOverride)$/;

function sourceFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !e.name.startsWith(".")) walk(path.join(dir, e.name));
      } else if (/\.ts$/.test(e.name) && !/\.(test|spec|d)\.ts$/.test(e.name)) out.push(path.join(dir, e.name));
    }
  };
  for (const r of SCAN_ROOTS) walk(path.join(root, r));
  return out.sort();
}

const isFunctionLike = (n: ts.Node): n is ts.FunctionLikeDeclaration =>
  ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isConstructorDeclaration(n) || ts.isGetAccessor(n) || ts.isSetAccessor(n);

function functionName(n: ts.FunctionLikeDeclaration): string | null {
  if (n.name !== undefined && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name))) {
    const own = n.name.text;
    const cls = n.parent !== undefined && ts.isClassLike(n.parent) && n.parent.name !== undefined ? `${n.parent.name.text}.` : "";
    return cls + own;
  }
  if (ts.isConstructorDeclaration(n)) return n.parent.name !== undefined ? `${n.parent.name.text}.constructor` : null;
  const p = n.parent;
  if (p !== undefined && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text;
  if (p !== undefined && ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) return p.name.text;
  return null;
}

/** Facts about one function's own body: nested named functions are their own entries. */
function ownFacts(fn: ts.FunctionLikeDeclaration): { writes: boolean; namesRun: boolean } {
  let writes = false;
  let namesRun = false;
  const visit = (n: ts.Node): void => {
    if (n !== fn && isFunctionLike(n) && functionName(n) !== null) return;
    if (ts.isCallExpression(n)) {
      const callee = n.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
      if (WRITE_CALLS.has(name)) writes = true;
    }
    if (ts.isIdentifier(n) && RUN_DIR_NAME.test(n.text)) namesRun = true;
    if (ts.isStringLiteral(n) && n.text === "runs") namesRun = true;
    ts.forEachChild(n, visit);
  };
  if (fn.body !== undefined) visit(fn.body);
  for (const p of fn.parameters) if (ts.isIdentifier(p.name) && RUN_DIR_NAME.test(p.name.text)) namesRun = true;
  return { writes, namesRun };
}

/** Every named function in the scanned sources that names a run directory and writes. */
export function findRunWriters(root: string): { file: string; function: string }[] {
  const out: { file: string; function: string }[] = [];
  for (const abs of sourceFiles(root)) {
    const text = fs.readFileSync(abs, "utf8");
    if (!/runs|runDir|runsDir/.test(text)) continue;
    const sf = ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const file = path.relative(root, abs).split(path.sep).join("/");
    const seen = new Set<string>();
    const visit = (n: ts.Node): void => {
      if (isFunctionLike(n)) {
        const name = functionName(n);
        if (name !== null) {
          const f = ownFacts(n);
          if (f.writes && f.namesRun && !seen.has(name)) {
            seen.add(name);
            out.push({ file, function: name });
          }
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

export function readInventory(root: string): RunWriterRow[] {
  const raw = JSON.parse(fs.readFileSync(path.join(root, "scripts", "lint", "run-writers.json"), "utf8")) as { writers: RunWriterRow[] };
  return raw.writers;
}

export interface RunWriterLintResult {
  readonly unlisted: { file: string; function: string }[];
  readonly stale: RunWriterRow[];
  readonly bad_kind: RunWriterRow[];
}

export function lintRunWriters(root: string, inventory: readonly RunWriterRow[] = readInventory(root)): RunWriterLintResult {
  const found = findRunWriters(root);
  const key = (r: { file: string; function: string }): string => `${r.file}#${r.function}`;
  const listed = new Set(inventory.map(key));
  const present = new Set(found.map(key));
  return {
    unlisted: found.filter((f) => !listed.has(key(f))),
    stale: inventory.filter((r) => !present.has(key(r))),
    bad_kind: inventory.filter((r) => !(RUN_WRITER_KINDS as readonly string[]).includes(r.kind)),
  };
}

function main(argv: string[]): number {
  const i = argv.indexOf("--root");
  const root = path.resolve(i >= 0 ? (argv[i + 1] as string) : path.join(__dirname, "..", ".."));
  if (argv.includes("--list")) {
    for (const w of findRunWriters(root)) process.stdout.write(`${w.file}#${w.function}\n`);
    return 0;
  }
  const r = lintRunWriters(root);
  for (const u of r.unlisted) process.stderr.write(`run-writers: ${u.file} ${u.function} writes under a run directory and is not in lint/run-writers.json\n`);
  for (const s of r.stale) process.stderr.write(`run-writers: inventory row ${s.file} ${s.function} names no run-directory writer\n`);
  for (const b of r.bad_kind) process.stderr.write(`run-writers: inventory row ${b.file} ${b.function} has unknown kind ${b.kind}\n`);
  const bad = r.unlisted.length + r.stale.length + r.bad_kind.length;
  if (bad === 0) process.stdout.write(`run-writers: ok\n`);
  return bad === 0 ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
