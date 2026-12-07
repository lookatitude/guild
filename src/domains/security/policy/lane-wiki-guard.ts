/**
 * src/domains/security/policy/lane-wiki-guard.ts
 *
 * KTD35 "specialists never Write wiki", as code (plr-wi-15-3). A lane worker —
 * a session with GUILD_TASK_ID, GUILD_LANE_ID or GUILD_TASK_CELL_INSTANCE_ID set — may not write under this
 * root's wiki (the caller passes the roots from GuildStorage `knowledge()`). It
 * stages a knowledge candidate instead and the lead promotes it through harvest. The lead / T0 session (neither var
 * set) is not a lane worker, and the harvest writer is an in-process knowledge
 * domain call, not a tool call, so neither reaches this guard.
 *
 * The target is resolved PHYSICALLY, one raw segment at a time (a symlink is
 * followed before a later `..` pops it, as the kernel does), and containment is
 * a path.relative check, so `alias/../x` and `wiki/..hidden` are both judged
 * where they really land. Write / Edit / MultiEdit / NotebookEdit are fully
 * gated. Bash fails closed: a command whose shell-word-normalized text (quotes
 * and escapes stripped, substitutions included), any quoted literal or absolute
 * run of it (spaces kept), names any path resolving under
 * the wiki is refused, whatever the verb; there is no reader allowlist, and a
 * lane reads the wiki through Read / Grep / Glob. A path computed at run time
 * (variables, string joins, globs, `cd` then a relative path) is not visible in
 * the text.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/** True when the env names a lane worker (any of the three ids set, non-empty). */
export function isLaneWorker(env: NodeJS.ProcessEnv): boolean {
  return ["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"].some((k) => {
    const v = env[k];
    return typeof v === "string" && v.length > 0;
  });
}

/** The work-loop entry, compiled (`runtime/scripts/work-loop.js`) or source (`src/runtime/cli/work-loop.ts`). */
const WORK_LOOP_ENTRY = /(^|[\\/])work-loop(\.[cm]?[jt]s)?$/;
/** The names the entry can be spelled as, for matching a glob word (`work-loo?.js`). */
const WORK_LOOP_NAMES = ["work-loop", "work-loop.js", "work-loop.cjs", "work-loop.mjs", "work-loop.ts"];

/** Does a word name the work-loop entry, literally or as a shell glob that expands to it? */
function namesWorkLoopEntry(word: string): boolean {
  if (WORK_LOOP_ENTRY.test(word)) return true;
  const base = word.split(/[\\/]/).pop() ?? "";
  if (!/[*?[]/.test(base)) return false;
  let re = "";
  for (let i = 0; i < base.length; i++) {
    const c = base[i]!;
    if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else if (c === "[") {
      const end = base.indexOf("]", i + 2);
      if (end === -1) return true; // unreadable class: fail closed
      re += `[${base.slice(i + 1, end).replace(/^!/, "^").replace(/\\/g, "\\\\")}]`;
      i = end;
    } else re += c.replace(/[.+^${}()|\\]/g, "\\$&");
  }
  try {
    const g = new RegExp(`^${re}$`);
    return WORK_LOOP_NAMES.some((n) => g.test(n));
  } catch {
    return true;
  }
}

/** The work-loop verbs that do not harvest. Anything else after the entry is refused. */
const NON_HARVEST_VERBS = new Set(["bind", "route", "research-packet"]);

/** Operators that hide the verb from the scanner: a substitution computes it. */
const UNREADABLE_VERB_OPS = new Set(["$(", "`", "<(", ">("]);

/**
 * Does a Bash command invoke the work-loop harvest path (the `redirect` verb)?
 * Defense in depth only: `redirect` now just enqueues, and the harvest runs in the
 * lead session's hook (src/runtime/hooks/t0-drain.ts). A glob word that expands to the
 * entry counts as the entry. The
 * token right after the entry is the verb the CLI reads: a literal non-harvest
 * verb passes, and so does no verb at all (the entry is only read, as in
 * `cat work-loop.ts | head`); `redirect`, a variable or a substitution is
 * refused, never guessed. Quoted strings (`sh -c '...'`) are re-lexed so a
 * nested call counts.
 */
export function bashInvokesHarvest(command: string): boolean {
  try {
    return [command, ...quotedLiterals(command)].some((text) => {
      const toks = shellTokens(text);
      return toks.some((t, i) => {
        if (t.kind !== "word" || !namesWorkLoopEntry(t.value)) return false;
        const next = toks[i + 1];
        if (next === undefined) return false;
        if (next.kind === "op") return UNREADABLE_VERB_OPS.has(next.value);
        return !NON_HARVEST_VERBS.has(next.value);
      });
    });
  } catch (err) {
    if (err instanceof ScanExhausted) return true;
    throw err;
  }
}

/**
 * Resolve absolute `p` physically, walking its RAW segments: each existing
 * segment is realpath'd before the next `..` applies; a dangling symlink is
 * followed to its target; segments past the deepest existing one join lexically.
 */
export function realpathDeep(p: string, depth = 0): string {
  const abs = path.isAbsolute(p) ? p : process.cwd() + path.sep + p;
  let current = path.parse(abs).root;
  let exists = true;
  // Split on the platform separator only: on POSIX a backslash is part of a name
  // (`..\\x.md` is a file inside the directory, not a climb out of it).
  const SEP = path.sep === "\\" ? /[\\/]+/ : /\/+/;
  for (const seg of abs.slice(current.length).split(SEP)) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      current = path.dirname(current);
      continue;
    }
    const next = path.join(current, seg);
    if (!exists) {
      current = next;
      continue;
    }
    try {
      current = fs.realpathSync(next);
      continue;
    } catch {
      /* missing, or a dangling / looping symlink */
    }
    let link: string | null = null;
    try {
      if (fs.lstatSync(next).isSymbolicLink()) link = fs.readlinkSync(next);
    } catch {
      /* does not exist */
    }
    if (link !== null && depth < 40) {
      current = realpathDeep(path.isAbsolute(link) ? link : current + path.sep + link, depth + 1);
    } else {
      exists = false;
      current = next;
    }
  }
  return current;
}

/** Is `child` equal to or inside `root` (both absolute, resolved)? */
export function isWithin(root: string, child: string): boolean {
  const rel = path.relative(root, child);
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

/** Does `target` (resolved against `cwd`) realpath under one of `wikiRoots`? */
export function resolvesUnderWiki(wikiRoots: readonly string[], target: string, cwd: string): boolean {
  if (target.length === 0) return false;
  // A quoted `~` is literal to the shell and an unquoted one expands; the scanner
  // cannot tell which, so both readings are checked.
  const readings = [target];
  if (target === "~" || target.startsWith("~/")) readings.push(os.homedir() + target.slice(1));
  const roots = wikiRoots.map((root) => realpathDeep(root));
  return readings.some((r) => {
    const abs = realpathDeep(path.isAbsolute(r) ? r : cwd + path.sep + r);
    return roots.some((root) => isWithin(root, abs));
  });
}

type Tok = { kind: "word"; value: string } | { kind: "op"; value: string };

/**
 * Shell-word lexer: quotes and backslash escapes are removed from words, and
 * control / redirection operators come out as separate tokens. Not a full shell
 * grammar; anything it cannot read stays a word, which the guard then scans.
 */
export function shellTokens(command: string): Tok[] {
  const out: Tok[] = [];
  let word = "";
  let inWord = false;
  let quoted = false;
  const flush = (): void => {
    if (inWord) out.push({ kind: "word", value: word });
    word = "";
    inWord = false;
    quoted = false;
  };
  const s = command;
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === "\\") {
      if (s[i + 1] === "\n") {
        i += 2;
        continue;
      }
      word += s[i + 1] ?? "";
      inWord = true;
      quoted = true;
      i += 2;
      continue;
    }
    if (c === "'" || (c === "$" && s[i + 1] === "'")) {
      const start = c === "$" ? i + 2 : i + 1;
      const end = s.indexOf("'", start);
      word += s.slice(start, end === -1 ? s.length : end);
      inWord = true;
      quoted = true;
      i = end === -1 ? s.length : end + 1;
      continue;
    }
    if (c === '"') {
      i++;
      while (i < s.length && s[i] !== '"') {
        if (s[i] === "\\" && i + 1 < s.length && '"\\$`\n'.includes(s[i + 1]!)) {
          if (s[i + 1] !== "\n") word += s[i + 1];
          i += 2;
        } else {
          word += s[i];
          i++;
        }
      }
      i++;
      inWord = true;
      quoted = true;
      continue;
    }
    if (c === "#" && !inWord) {
      const nl = s.indexOf("\n", i);
      i = nl === -1 ? s.length : nl;
      continue;
    }
    if (c === " " || c === "\t") {
      flush();
      i++;
      continue;
    }
    if (c === ">" || c === "<") {
      // A bare digit run right before the operator is its fd number.
      const fd = inWord && !quoted && /^\d+$/.test(word) ? word : "";
      if (fd !== "") {
        word = "";
        inWord = false;
      }
      flush();
      const m = /^(<<<|<<-|<<|<>|<&|<|>>|>\||>&|>)/.exec(s.slice(i))!;
      out.push({ kind: "op", value: fd + m[1] });
      i += m[1]!.length;
      continue;
    }
    if (c === "&" && s[i + 1] === ">") {
      flush();
      const op = s[i + 2] === ">" ? "&>>" : "&>";
      out.push({ kind: "op", value: op });
      i += op.length;
      continue;
    }
    if (c === "$" && s[i + 1] === "(") {
      flush();
      out.push({ kind: "op", value: "$(" });
      i += 2;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (two === "&&" || two === "||" || two === "|&" || two === ";;") {
      flush();
      out.push({ kind: "op", value: two });
      i += 2;
      continue;
    }
    if (";&|()`\n".includes(c) || ((c === "{" || c === "}") && !inWord)) {
      flush();
      out.push({ kind: "op", value: c });
      i++;
      continue;
    }
    word += c;
    inWord = true;
    i++;
  }
  flush();
  return out;
}

const SUBSTITUTION = /\$\(|`|\$\{|[<>]\(/;
const FRAGMENT_SPLIT = /[\s'"`(),;=<>|&{}[\]+:]+/;

/**
 * Every shell word of `command`, quotes and escapes stripped, plus the words of
 * any `$(...)`, backtick, `${...}` or process substitution inside a word
 * (double-quoted substitutions included), re-lexed to a bounded depth.
 */
export function bashWords(command: string, depth = 0): string[] {
  const words: string[] = [];
  for (const t of shellTokens(command)) {
    if (t.kind !== "word") continue;
    words.push(t.value);
    if (depth < 8 && SUBSTITUTION.test(t.value)) words.push(...bashWords(t.value, depth + 1));
  }
  return words;
}

const QUOTES = "'\"`";
const SPAN_START = /[\s'"`(,=:[{]/;
const SPAN_END = /['"`),;\]}|&<>\n]/;

/**
 * Every quoted string literal in `text`, spaces kept: the content from EACH
 * quote character to the next same unescaped quote, so a stray apostrophe
 * cannot shift the pairing off the path literal. Nested literals are re-read
 * to a bounded depth; a backslash-unescaped copy is added too.
 */
/** Candidate ceiling per scan; a command that reaches it is refused, never half-scanned. */
export const MAX_SCAN_CANDIDATES = 4096;

/** Thrown when a command yields more candidates than the scanner will check. */
export class ScanExhausted extends Error {}

export function quotedLiterals(text: string, depth = 0): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i++) {
    if (out.length >= MAX_SCAN_CANDIDATES) throw new ScanExhausted("quoted-literal scan exhausted");
    const q = text[i]!;
    if (!QUOTES.includes(q)) continue;
    let j = i + 1;
    while (j < text.length && text[j] !== q) j += q !== "'" && text[j] === "\\" ? 2 : 1;
    if (j >= text.length) continue;
    const body = text.slice(i + 1, j);
    out.push(body, body.replace(/\\(.)/g, "$1"));
    if (depth < 4) out.push(...quotedLiterals(body, depth + 1));
  }
  return out;
}

/** Every absolute (`/`, `~/`) run in `text` up to a hard delimiter, spaces kept. */
export function absoluteSpans(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const starts = text[i] === "/" || (text[i] === "~" && text[i + 1] === "/");
    if (!starts || (i > 0 && !SPAN_START.test(text[i - 1]!))) continue;
    let j = i;
    while (j < text.length && !SPAN_END.test(text[j]!)) j++;
    out.push(text.slice(i, j), text.slice(i, j).trimEnd());
  }
  return out;
}

/**
 * The first path a Bash command names that resolves under the wiki, or null,
 * whatever the command verb. Checked: each normalized word; every quoted
 * literal and absolute run in the raw text and in each word, spaces kept; each
 * fragment of a word (`--output=`, `of=`, `${x:-...}` defaults); and the raw
 * text with quotes and backslashes removed. `inWiki` decides one string.
 */
export function bashWikiPath(command: string, inWiki: (p: string) => boolean): string | null {
  try {
    return scanBashWikiPath(command, inWiki);
  } catch (err) {
    // Fail closed: a command too large to scan fully is refused as if it named the wiki.
    if (err instanceof ScanExhausted) return "(command exceeds the wiki-path scan limit)";
    throw err;
  }
}

function scanBashWikiPath(command: string, inWiki: (p: string) => boolean): string | null {
  const seen = new Set<string>();
  const check = (c: string): boolean => {
    if (c.length === 0 || seen.has(c)) return false;
    seen.add(c);
    return inWiki(c);
  };
  const words = bashWords(command);
  for (const w of [...words, command]) {
    for (const c of [...quotedLiterals(w), ...absoluteSpans(w)]) if (check(c)) return c;
  }
  for (const w of [...words, command.replace(/["'\\]/g, "")]) {
    if (check(w)) return w;
    for (const f of w.split(FRAGMENT_SPLIT)) {
      if (check(f)) return f;
      const bare = f.replace(/^[-?#%!@*]+/, "");
      if (check(bare)) return bare;
    }
  }
  return null;
}

/** Every file target a Write / Edit / MultiEdit / NotebookEdit call writes. */
export function toolWriteTargets(tool: string, input: Record<string, unknown>): string[] {
  if (tool === "Write" || tool === "Edit" || tool === "MultiEdit" || tool === "NotebookEdit") {
    const t = typeof input["file_path"] === "string" ? input["file_path"] : input["notebook_path"];
    return typeof t === "string" && t.length > 0 ? [t] : [];
  }
  return [];
}

/** Every file an apply_patch body names: Add, Update, Delete, or the target of a Move. */
const PATCH_FILE_HEADER = /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)\s*$/;

function applyPatchTargets(input: Record<string, unknown>): string[] {
  const body = ["patch", "input", "command"].map((k) => input[k]).find((v): v is string => typeof v === "string");
  if (body === undefined) return [];
  const out: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    const m = PATCH_FILE_HEADER.exec(line);
    if (m && m[1]) out.push(m[1]);
  }
  return out;
}

/** Operators that end one simple command and start the next. */
const COMMAND_BREAKS = new Set([";", "&&", "||", "|", "|&", "&", "\n", "(", ")", "$(", "`", "{", "}", ";;"]);
/** A redirection that opens its word for writing (`>&2` and `>&-` name a descriptor, not a file). */
const WRITE_REDIRECT = /^\d*(>|>>|>\||<>|&>|&>>|>&)$/;
/** Prefixes that run the next word as the command. */
const COMMAND_PREFIXES = new Set(["sudo", "doas", "env", "command", "builtin", "exec", "nohup", "time", "nice", "ionice", "stdbuf", "timeout", "xargs"]);
/** Every positional argument is written, removed or created. */
const WRITES_EVERY_OPERAND = new Set(["tee", "rm", "rmdir", "unlink", "touch", "mkdir", "truncate", "shred", "mv", "chmod", "chown", "chgrp", "patch"]);
/** The last positional argument (or `-t <dir>`) is the destination. */
const WRITES_LAST_OPERAND = new Set(["cp", "install", "ln", "rsync", "scp"]);
/** Edits its file operands in place when given `-i` / `--in-place`. */
const IN_PLACE_EDITORS = new Set(["sed", "gsed", "perl", "ruby"]);
/** Interpreters whose inline program (`-c` / `-e`) cannot be read: naming the wiki in it is refused. */
const INLINE_INTERPRETERS = /^(python[\d.]*|node|bun|deno|perl|ruby|php|osascript)$/;
const GIT_WRITE_VERBS = new Set(["checkout", "restore", "mv", "rm", "stash", "reset", "clean", "apply", "am", "merge", "pull", "switch"]);

function isKnownVerb(v: string): boolean {
  return WRITES_EVERY_OPERAND.has(v) || WRITES_LAST_OPERAND.has(v) || IN_PLACE_EDITORS.has(v) || INLINE_INTERPRETERS.test(v) || ["dd", "curl", "wget", "tar", "unzip", "git"].includes(v);
}

/** One simple command's words and the files its redirections write. */
interface SimpleCommand {
  words: string[];
  redirects: string[];
}

function simpleCommands(command: string): SimpleCommand[] {
  const out: SimpleCommand[] = [];
  let cur: SimpleCommand = { words: [], redirects: [] };
  const toks = shellTokens(command);
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    if (t.kind === "word") {
      cur.words.push(t.value);
      continue;
    }
    if (COMMAND_BREAKS.has(t.value)) {
      if (cur.words.length > 0 || cur.redirects.length > 0) out.push(cur);
      cur = { words: [], redirects: [] };
      continue;
    }
    const next = toks[i + 1];
    if (next?.kind === "word") {
      i++;
      if (WRITE_REDIRECT.test(t.value) && !(t.value.endsWith(">&") && /^(\d+|-)$/.test(next.value))) cur.redirects.push(next.value);
    }
  }
  if (cur.words.length > 0 || cur.redirects.length > 0) out.push(cur);
  return out;
}

const isOption = (w: string): boolean => w.startsWith("-") && w !== "-";
const positionals = (words: readonly string[]): string[] => {
  const out: string[] = [];
  let ended = false;
  for (const w of words) {
    if (!ended && w === "--") ended = true;
    else if (ended || !isOption(w)) out.push(w);
  }
  return out;
};

/** The files one simple command writes, from its verb and operands. */
function commandWriteTargets(words: readonly string[]): string[] {
  let i = 0;
  let prefixed = false;
  while (i < words.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i]!) || COMMAND_PREFIXES.has(path.basename(words[i]!)))) {
    prefixed = prefixed || COMMAND_PREFIXES.has(path.basename(words[i]!));
    i++;
  }
  // A prefix's own options and their values (`sudo -u me`, `timeout -s KILL 5`): the verb is the first known writer after them.
  if (prefixed) {
    const k = words.findIndex((w, n) => n >= i && isKnownVerb(path.basename(w)));
    if (k !== -1) i = k;
  }
  const verb = words[i] !== undefined ? path.basename(words[i]!) : "";
  const args = words.slice(i + 1);
  const out: string[] = [];
  for (const a of args) {
    const m = /^(?:of|--output|--target-directory|--directory|--in-place)=(.+)$/.exec(a);
    if (m && verb !== "") out.push(m[1]!);
  }
  if (WRITES_EVERY_OPERAND.has(verb)) out.push(...positionals(args));
  if (WRITES_LAST_OPERAND.has(verb)) {
    const pos = positionals(args);
    if (pos.length > 0) out.push(pos[pos.length - 1]!);
    const t = args.findIndex((a) => a === "-t" || a === "--target-directory");
    if (t !== -1 && args[t + 1] !== undefined) out.push(args[t + 1]!);
  }
  if (IN_PLACE_EDITORS.has(verb) && args.some((a) => /^-[A-Za-z]*i/.test(a) || a.startsWith("--in-place"))) out.push(...positionals(args));
  if (INLINE_INTERPRETERS.test(verb)) {
    // The inline program is not parsed: any path it names counts as written.
    args.forEach((a, k) => {
      const program = /^-[A-Za-z]*[ceE]$/.test(a) ? args[k + 1] : undefined;
      if (program !== undefined) out.push(...quotedLiterals(program), ...absoluteSpans(program), ...program.split(FRAGMENT_SPLIT));
    });
  }
  if (verb === "curl" || verb === "wget") {
    args.forEach((a, k) => {
      if ((a === "-o" || a === "-O" || a === "--output" || a === "--output-document" || a === "-P") && args[k + 1] !== undefined) out.push(args[k + 1]!);
    });
  }
  if (verb === "tar" || verb === "unzip") {
    args.forEach((a, k) => {
      if ((a === "-C" || a === "-d" || a === "-f") && args[k + 1] !== undefined) out.push(args[k + 1]!);
    });
  }
  if (verb === "git" && args.some((a) => GIT_WRITE_VERBS.has(a))) out.push(...positionals(args));
  return out;
}

/**
 * The first wiki path a Bash command WRITES, or null. Reads are allowed (`cat`,
 * `grep`, `cp <wiki page> /tmp/`); a write is a redirection into the wiki
 * (`>`, `>>`, `&>`, `>|`, `<>`), a writer verb with a wiki operand (`tee`, `rm`,
 * `touch`, `mkdir`, `mv`, `cp`/`install`/`ln`/`rsync` destination, `sed -i`,
 * `dd of=`, `curl -o`, `tar -C`, `git checkout|restore|...`), or an inline
 * interpreter program (`python -c`, `node -e`) that names the wiki at all. The
 * lane lexer reads the words; quoted programs (`sh -c '...'`) and substitutions
 * are re-read to a bounded depth, and a `cd`/`pushd` moves the base later
 * relative paths resolve from. A path computed at run time is not visible.
 */
export function bashWikiWriteTarget(command: string, inWikiFrom: (p: string, cwd: string | null) => boolean): string | null {
  try {
    return scanBashWikiWrite(command, inWikiFrom, 0);
  } catch (err) {
    if (err instanceof ScanExhausted) return "(command exceeds the wiki-path scan limit)";
    throw err;
  }
}

function scanBashWikiWrite(command: string, inWikiFrom: (p: string, cwd: string | null) => boolean, depth: number): string | null {
  let base: string | null = null;
  for (const c of simpleCommands(command)) {
    const verb = c.words[0] !== undefined ? path.basename(c.words[0]) : "";
    if ((verb === "cd" || verb === "pushd") && c.words[1] !== undefined) {
      base = base === null || path.isAbsolute(c.words[1]) ? c.words[1] : path.join(base, c.words[1]);
      continue;
    }
    for (const t of [...c.redirects, ...commandWriteTargets(c.words)]) if (inWikiFrom(t, base)) return t;
  }
  if (depth < 4) {
    // `sh -c '...'`, `eval "..."`, `$(...)` and backticks: the nested program is re-read.
    const nested = [...quotedLiterals(command), ...bashWords(command).filter((w) => SUBSTITUTION.test(w) || /[\s;&|><]/.test(w))];
    for (const n of new Set(nested)) {
      if (n === command) continue;
      const hit = scanBashWikiWrite(n, inWikiFrom, depth + 1);
      if (hit !== null) return hit;
    }
  }
  return null;
}

/**
 * Layout 3: the first wiki target a tool call would write, for ANY caller (lead
 * included), or null. Every wiki write goes through the journaled operation,
 * which runs in process and never through a tool; a Bash command that writes
 * into the wiki is read by `bashWikiWriteTarget`.
 */
export function wikiDirectWriteTarget(
  tool: string,
  input: Record<string, unknown>,
  wikiRoots: readonly string[],
  cwd: string,
): string | null {
  if (tool === "Bash") {
    const command = input["command"];
    if (typeof command !== "string") return null;
    return bashWikiWriteTarget(command, (t, base) => resolvesUnderWiki(wikiRoots, t, base === null ? cwd : path.resolve(cwd, base)));
  }
  const targets = tool === "apply_patch" ? applyPatchTargets(input) : toolWriteTargets(tool, input);
  return targets.find((t) => resolvesUnderWiki(wikiRoots, t, cwd)) ?? null;
}

/**
 * The first wiki target a lane worker's call would write, or null. Pure apart
 * from the realpath reads. Null for any non-lane session.
 */
export function laneWikiWriteTarget(
  env: NodeJS.ProcessEnv,
  tool: string,
  input: Record<string, unknown>,
  wikiRoots: readonly string[],
  cwd: string,
): string | null {
  if (!isLaneWorker(env)) return null;
  const inWiki = (t: string): boolean => resolvesUnderWiki(wikiRoots, t, cwd);
  if (tool === "Bash") {
    if (typeof input["command"] !== "string") return null;
    if (bashInvokesHarvest(input["command"])) return "(work-loop redirect: harvest writes the wiki; T0 only)";
    return bashWikiPath(input["command"], inWiki);
  }
  return toolWriteTargets(tool, input).find(inWiki) ?? null;
}
