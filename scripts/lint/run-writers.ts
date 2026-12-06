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
 * excluded) uses an identifier whose name says run dir / runs dir (an object
 * literal key does not count), calls withRunWrite, or uses the string literal
 * "runs". A write is a call of a file-system mutator (fs.writeFileSync and
 * friends) or of a Guild write helper listed below.
 *
 * A binding writer must be converted: each of its writes sits inside the
 * callback of withRunWrite or guardRunWrite (run lock, close check), directly
 * or through a function of the same file that is itself converted. The run
 * lock's own implementation is not scanned.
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

/** The run lock's implementation: the guard every converted writer goes through. */
const LOCK_IMPLEMENTATION = new Set(["src/domains/state/storage/stable-lock.ts", "src/domains/state/storage/run-write-guard.ts"]);
/** Calls whose callback runs under the run lock with the close check. */
const GUARDS = new Set(["withRunWrite", "guardRunWrite"]);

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

const calleeName = (n: ts.CallExpression): string =>
  ts.isIdentifier(n.expression) ? n.expression.text : ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : "";

/** Whether `n` lies inside an argument of a call to one of `guards`, before reaching `fn`. */
function insideGuard(n: ts.Node, fn: ts.Node, guards: ReadonlySet<string>): boolean {
  for (let cur: ts.Node | undefined = n; cur !== undefined && cur !== fn; cur = cur.parent) {
    const parent: ts.Node | undefined = cur.parent;
    if (parent !== undefined && ts.isCallExpression(parent) && parent.arguments.some((a) => a === cur) && guards.has(calleeName(parent))) return true;
  }
  return false;
}

interface OwnFacts {
  readonly writes: boolean;
  readonly namesRun: boolean;
  /** Whether every write lies inside a guard's callback, given the converted names of this file. */
  readonly covered: (guards: ReadonlySet<string>) => boolean;
}

/** Facts about one function's own body: nested named functions are their own entries. */
function ownFacts(fn: ts.FunctionLikeDeclaration): OwnFacts {
  let namesRun = false;
  const writes: ts.Node[] = [];
  const visit = (n: ts.Node): void => {
    if (n !== fn && isFunctionLike(n) && functionName(n) !== null) return;
    if (ts.isCallExpression(n) && WRITE_CALLS.has(calleeName(n))) writes.push(n);
    const isKey = n.parent !== undefined && ts.isPropertyAssignment(n.parent) && n.parent.name === n;
    if (ts.isIdentifier(n) && RUN_DIR_NAME.test(n.text) && !isKey) namesRun = true;
    if (ts.isStringLiteral(n) && n.text === "runs") namesRun = true;
    ts.forEachChild(n, visit);
  };
  if (fn.body !== undefined) visit(fn.body);
  for (const p of fn.parameters) if (ts.isIdentifier(p.name) && RUN_DIR_NAME.test(p.name.text)) namesRun = true;
  return { writes: writes.length > 0, namesRun, covered: (guards) => writes.every((w) => insideGuard(w, fn, guards)) };
}

export interface FoundWriter {
  readonly file: string;
  readonly function: string;
  /** Every write runs under the run lock with the close check. */
  readonly converted: boolean;
}

/** Every named function in the scanned sources that names a run directory and writes. */
export function findRunWriters(root: string): FoundWriter[] {
  const out: FoundWriter[] = [];
  for (const abs of sourceFiles(root)) {
    const file = path.relative(root, abs).split(path.sep).join("/");
    if (LOCK_IMPLEMENTATION.has(file)) continue;
    const text = fs.readFileSync(abs, "utf8");
    if (!/runs|runDir|runsDir/.test(text)) continue;
    const sf = ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const facts: { name: string; f: OwnFacts }[] = [];
    const visit = (n: ts.Node): void => {
      if (isFunctionLike(n)) {
        const name = functionName(n);
        if (name !== null) facts.push({ name, f: ownFacts(n) });
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    // A same-file function whose writes are all guarded is itself a guard for its callers.
    const guards = new Set(GUARDS);
    for (let changed = true; changed; ) {
      changed = false;
      for (const { name, f } of facts) {
        const bare = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : name;
        if (f.writes && !guards.has(bare) && f.covered(guards)) {
          guards.add(bare);
          changed = true;
        }
      }
    }
    const seen = new Set<string>();
    for (const { name, f } of facts) {
      if (f.writes && f.namesRun && !seen.has(name)) {
        seen.add(name);
        out.push({ file, function: name, converted: f.covered(guards) });
      }
    }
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
  /** Binding writers with a write outside withRunWrite / guardRunWrite. */
  readonly unconverted: RunWriterRow[];
}

export function lintRunWriters(root: string, inventory: readonly RunWriterRow[] = readInventory(root)): RunWriterLintResult {
  const found = findRunWriters(root);
  const key = (r: { file: string; function: string }): string => `${r.file}#${r.function}`;
  const listed = new Set(inventory.map(key));
  const present = new Map(found.map((f) => [key(f), f]));
  return {
    unlisted: found.filter((f) => !listed.has(key(f))).map((f) => ({ file: f.file, function: f.function })),
    stale: inventory.filter((r) => !present.has(key(r))),
    bad_kind: inventory.filter((r) => !(RUN_WRITER_KINDS as readonly string[]).includes(r.kind)),
    unconverted: inventory.filter((r) => r.kind === "binding_writer" && present.get(key(r))?.converted === false),
  };
}

function main(argv: string[]): number {
  const i = argv.indexOf("--root");
  const root = path.resolve(i >= 0 ? (argv[i + 1] as string) : path.join(__dirname, "..", ".."));
  if (argv.includes("--list")) {
    for (const w of findRunWriters(root)) process.stdout.write(`${w.file}#${w.function}${w.converted ? " converted" : ""}\n`);
    return 0;
  }
  const r = lintRunWriters(root);
  for (const u of r.unlisted) process.stderr.write(`run-writers: ${u.file} ${u.function} writes under a run directory and is not in lint/run-writers.json\n`);
  for (const s of r.stale) process.stderr.write(`run-writers: inventory row ${s.file} ${s.function} names no run-directory writer\n`);
  for (const b of r.bad_kind) process.stderr.write(`run-writers: inventory row ${b.file} ${b.function} has unknown kind ${b.kind}\n`);
  for (const c of r.unconverted) process.stderr.write(`run-writers: binding writer ${c.file} ${c.function} writes outside withRunWrite / guardRunWrite\n`);
  const bad = r.unlisted.length + r.stale.length + r.bad_kind.length + r.unconverted.length;
  if (bad === 0) process.stdout.write(`run-writers: ok\n`);
  return bad === 0 ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
