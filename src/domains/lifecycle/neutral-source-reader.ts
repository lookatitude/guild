/**
 * src/domains/lifecycle/neutral-source-reader.ts
 *
 * The neutral core's source reader: the tokenizer (with its regex/division and
 * escape ambiguity diagnostics) and the import-edge extractor that
 * neutral-core-boundary.ts runs its closure and capability checks on.
 *
 * Declared member of the import-closed neutral core: its only import is another
 * core member. No I/O, no clock, no host handle.
 *
 * Pure library module; there is no CLI entrypoint.
 */

// ---------------------------------------------------------------------------
// Specifier extraction
// ---------------------------------------------------------------------------

/**
 * WHY A LEXER AND NOT A REGEX (MH-02-R1-B03)
 *
 * The previous extractor anchored static forms at column zero and allowed only
 * whitespace between `import`/`require` and `(`. Three concrete bypasses
 * followed, all of them valid TypeScript:
 *
 *     '  import * as fs from "fs";'    indented   → no specifier, verdict succeeded
 *     'import /_ core _/ ("fs")'       commented  → no specifier, verdict succeeded
 *     '// require("fs")'               commented-OUT → falsely reported forbidden
 *
 * A boundary sentinel that can be defeated by an indent proves nothing, so the
 * scan below is lexical: the source is tokenized once, with comments and string
 * bodies removed from the token stream, and edges are recognised over TOKENS.
 * Indentation, line breaks, and interleaved comments then cannot matter — they
 * are not tokens — and text inside a comment or a string can never be mistaken
 * for a dependency edge, because it never becomes an `import` token.
 *
 * This is also what makes the file safe to scan ITSELF: the prose above contains
 * the word `import` many times and the examples above contain whole import
 * statements, and none of them is an edge, because all of them are comment text.
 */

type NeutralTokenKind = "ident" | "string" | "punct";

export interface NeutralToken {
  readonly kind: NeutralTokenKind;
  readonly value: string;
}

function isIdentStart(ch: string): boolean {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_" || ch === "$";
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || (ch >= "0" && ch <= "9");
}

function isHexDigit(ch: string): boolean {
  return (ch >= "0" && ch <= "9") || (ch >= "a" && ch <= "f") || (ch >= "A" && ch <= "F");
}

/**
 * Read ONE `\uXXXX` or `\u{X..}` identifier escape at `start` (which must be the
 * backslash) and return the character it denotes.
 *
 * WHY THE LEXER MUST DECODE THESE (MH-02-R3-B01)
 *   ECMAScript identifiers may be written with Unicode escapes, and the escaped
 *   spelling is the SAME identifier: `require("fs")` binds and calls the
 *   very same `require`, and a direct Node control proves it returns a callable
 *   `fs.readFileSync`. The round-3 lexer had no case for `\`, so that source
 *   tokenized as ident(`requ`), punct(`\`), ident(`u0069re`) — no `require` token
 *   ever formed, zero edges were extracted, and the verdict was `succeeded`.
 *
 *   Decoding is therefore not a nicety: an exact-token recognizer that reads a
 *   different token stream than the engine does is not a recognizer at all. An
 *   escape that does NOT decode is reported rather than guessed, because a
 *   backslash the lexer cannot explain is precisely the position where the two
 *   readings could diverge again.
 */
function readIdentifierEscape(
  source: string,
  start: number
): { readonly char: string; readonly end: number } | undefined {
  if (source.charAt(start) !== "\\" || source.charAt(start + 1) !== "u") return undefined;
  if (source.charAt(start + 2) === "{") {
    let j = start + 3;
    let hex = "";
    while (j < source.length && isHexDigit(source.charAt(j))) {
      hex += source.charAt(j);
      j += 1;
    }
    if (hex.length === 0 || source.charAt(j) !== "}") return undefined;
    const code = parseInt(hex, 16);
    if (!Number.isFinite(code) || code > 0x10ffff) return undefined;
    return { char: String.fromCodePoint(code), end: j + 1 };
  }
  const hex = source.slice(start + 2, start + 6);
  if (hex.length < 4) return undefined;
  for (let k = 0; k < 4; k += 1) {
    if (!isHexDigit(hex.charAt(k))) return undefined;
  }
  return { char: String.fromCharCode(parseInt(hex, 16)), end: start + 6 };
}

function isSpace(ch: string): boolean {
  return ch === " " || ch === "\t" || ch === "\r" || ch === "\n" || ch === "\f" || ch === "\v";
}

/**
 * Decide whether a `/` at this point starts a regex literal rather than a
 * division, and say whether that decision is DECIDABLE without a parser.
 *
 * The standard lexical heuristic is "a regex may begin only where a value may
 * begin". Three positions defeat it, and all three are real (MH-02-R2-B02):
 *
 *   `)`     `if (x) /re/.test(s)` is a regex; `f(x) / 2` is division.
 *   `}`     `function f(){} /re/` is a regex; `obj.m() / 2` after a block is not.
 *   `++`/`--`  postfix (`x++ / y`, division) vs prefix (`++ /re/`, nonsense but
 *              lexically indistinguishable without knowing the operand).
 *
 * The round-2 extractor got the third one wrong in the unsafe direction: it read
 * `x++ / require("fs") / y` — valid code, plain division — as a regex literal
 * and swallowed the whole `require` call, then reported the core import-closed.
 * A sentinel that can be silenced by an increment proves nothing.
 *
 * So the choice at all three positions is DIVISION (which keeps ordinary
 * arithmetic working and keeps calls visible), and the position is reported as
 * `ambiguous` so the caller can fail closed when the counterfactual regex
 * reading would have hidden a dependency edge.
 */
type NeutralSlashReading = "regex" | "division" | "ambiguous_division";

function readSlashAs(
  previous: NeutralToken | undefined,
  beforePrevious: NeutralToken | undefined
): NeutralSlashReading {
  if (previous === undefined) return "regex";
  if (previous.kind === "string") return "division";
  if (previous.kind === "ident") {
    // Keywords may be followed by a regex; value-like identifiers may not.
    const keyword =
      previous.value === "return" ||
      previous.value === "typeof" ||
      previous.value === "instanceof" ||
      previous.value === "in" ||
      previous.value === "of" ||
      previous.value === "new" ||
      previous.value === "delete" ||
      previous.value === "void" ||
      previous.value === "case" ||
      previous.value === "do" ||
      previous.value === "else" ||
      previous.value === "yield" ||
      previous.value === "await";
    return keyword ? "regex" : "division";
  }
  if (previous.value === ")" || previous.value === "}") return "ambiguous_division";
  if (previous.value === "]") return "division";
  // `++` and `--` reach here as two consecutive single-character punct tokens.
  const doubled =
    beforePrevious !== undefined &&
    beforePrevious.kind === "punct" &&
    beforePrevious.value === previous.value;
  if (doubled && (previous.value === "+" || previous.value === "-")) return "ambiguous_division";
  return "regex";
}

/**
 * The kinds of lexical position where what the scan reads could differ from what
 * an engine executes.
 *
 *   regex_or_division    a `/` whose reading is undecidable without a parser AND
 *                        whose discarded reading spans `import`/`require`
 *   escaped_identifier   an identifier written with a Unicode escape. It DOES
 *                        decode (so the edge below is still seen), but escaping
 *                        an identifier in a core member has no legitimate use and
 *                        exists only to defeat a token recognizer, so the file is
 *                        reported rather than quietly accepted
 *   undecodable_escape   a backslash the lexer cannot explain at all, i.e. the
 *                        exact position where the two readings could diverge again
 */
export type NeutralSourceAmbiguityKind =
  | "regex_or_division"
  | "escaped_identifier"
  | "undecodable_escape";

/**
 * A lexical position where the reading is undecidable AND the readings disagree
 * about the dependency graph.
 *
 * Only that conjunction is reported for `regex_or_division`. Ordinary arithmetic
 * after a call or a block is ambiguous too, but both readings agree there is no
 * edge, so it is silent.
 */
export interface NeutralSourceAmbiguity {
  readonly kind: NeutralSourceAmbiguityKind;
  /** The text the discarded reading would have consumed, trimmed for reporting. */
  readonly hidden_text: string;
}

const DEPENDENCY_WORD = new RegExp("(^|[^A-Za-z0-9_$])(import|require)([^A-Za-z0-9_$]|$)");

/**
 * Walk a would-be regex literal starting at the `/` at `start`. Used BOTH to
 * consume a real regex and to compute the counterfactual body at an ambiguous
 * position, so the two can never drift apart.
 */
function scanRegexLiteral(source: string, start: number): { closed: boolean; end: number } {
  let j = start + 1;
  let inClass = false;
  while (j < source.length) {
    const c = source.charAt(j);
    if (c === "\\") {
      j += 2;
      continue;
    }
    if (c === "\n") return { closed: false, end: j };
    if (c === "[") inClass = true;
    else if (c === "]") inClass = false;
    else if (c === "/" && !inClass) {
      j += 1;
      while (j < source.length && isIdentPart(source.charAt(j))) j += 1;
      return { closed: true, end: j };
    }
    j += 1;
  }
  return { closed: false, end: j };
}

/**
 * Tokenize enough TypeScript to find module specifiers exactly. Comments are
 * dropped entirely; strings become a single `string` token carrying their
 * decoded-enough body; everything else is an identifier, a number-ish run, or a
 * single punctuation character. Template literals are treated as opaque strings
 * except for their `${...}` holes, whose contents are tokenized normally so an
 * edge cannot hide inside an interpolation.
 */
export function tokenizeNeutralSource(source: string): NeutralToken[] {
  return tokenizeNeutralSourceWithDiagnostics(source).tokens;
}

/**
 * The same lexer, plus the ambiguity ledger. `tokenizeNeutralSource` is the
 * token-only view kept for callers that do not need to fail closed.
 */
export function tokenizeNeutralSourceWithDiagnostics(source: string): {
  readonly tokens: NeutralToken[];
  readonly ambiguities: NeutralSourceAmbiguity[];
} {
  const tokens: NeutralToken[] = [];
  const ambiguities: NeutralSourceAmbiguity[] = [];
  const templateDepths: number[] = [];
  let braceDepth = 0;
  let i = 0;

  while (i < source.length) {
    const ch = source.charAt(i);

    if (isSpace(ch)) {
      i += 1;
      continue;
    }

    // Comments — dropped, never tokens.
    if (ch === "/" && source.charAt(i + 1) === "/") {
      while (i < source.length && source.charAt(i) !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && source.charAt(i + 1) === "*") {
      i += 2;
      while (i < source.length && !(source.charAt(i) === "*" && source.charAt(i + 1) === "/")) i += 1;
      i += 2;
      continue;
    }

    // Regex literal, division, or the undecidable position between them.
    if (ch === "/") {
      const reading = readSlashAs(tokens[tokens.length - 1], tokens[tokens.length - 2]);
      if (reading === "regex") {
        const scan = scanRegexLiteral(source, i);
        if (scan.closed) {
          // Consumed and discarded: a regex literal can never be a specifier,
          // which is what keeps `/require\("fs"\)/` from inventing an edge.
          i = scan.end;
          continue;
        }
        // Unterminated: fall through and treat as punctuation.
      } else if (reading === "ambiguous_division") {
        // Read it as division (so the call stays visible), but record the
        // ambiguity when the discarded alternative would have hidden an edge.
        const scan = scanRegexLiteral(source, i);
        if (scan.closed) {
          const hidden = source.slice(i, scan.end);
          if (DEPENDENCY_WORD.test(hidden)) {
            ambiguities.push({
              kind: "regex_or_division",
              hidden_text: hidden.length > 120 ? `${hidden.slice(0, 117)}...` : hidden,
            });
          }
        }
      }
    }

    // Quoted strings.
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      let body = "";
      while (j < source.length) {
        const c = source.charAt(j);
        if (c === "\\") {
          body += source.charAt(j + 1);
          j += 2;
          continue;
        }
        if (c === ch || c === "\n") break;
        body += c;
        j += 1;
      }
      tokens.push({ kind: "string", value: body });
      i = j + 1;
      continue;
    }

    // Template literal — opaque, except that `${` opens normal tokenization.
    if (ch === "`") {
      let j = i + 1;
      let body = "";
      let opened = false;
      while (j < source.length) {
        const c = source.charAt(j);
        if (c === "\\") {
          body += source.charAt(j + 1);
          j += 2;
          continue;
        }
        if (c === "$" && source.charAt(j + 1) === "{") {
          opened = true;
          break;
        }
        if (c === "`") break;
        body += c;
        j += 1;
      }
      tokens.push({ kind: "string", value: body });
      if (opened) {
        templateDepths.push(braceDepth);
        braceDepth += 1;
        tokens.push({ kind: "punct", value: "{" });
        i = j + 2;
      } else {
        i = j + 1;
      }
      continue;
    }

    // Identifier, possibly written with Unicode escapes. Decoding is what makes
    // the token stream the one the engine sees (MH-02-R3-B01).
    if (isIdentStart(ch) || (ch === "\\" && readIdentifierEscape(source, i) !== undefined)) {
      let j = i;
      let value = "";
      let escaped = false;
      while (j < source.length) {
        const c = source.charAt(j);
        if (c === "\\") {
          const decoded = readIdentifierEscape(source, j);
          if (decoded === undefined) break;
          value += decoded.char;
          escaped = true;
          j = decoded.end;
          continue;
        }
        if (!isIdentPart(c)) break;
        value += c;
        j += 1;
      }
      if (escaped) {
        ambiguities.push({
          kind: "escaped_identifier",
          hidden_text: `${source.slice(i, j)} decodes to ${value}`,
        });
      }
      tokens.push({ kind: "ident", value });
      i = j;
      continue;
    }

    // A backslash that is NOT a decodable identifier escape. The lexer cannot say
    // what an engine would do here, so it says so instead of dropping it.
    if (ch === "\\") {
      ambiguities.push({
        kind: "undecodable_escape",
        hidden_text: source.slice(i, Math.min(i + 12, source.length)),
      });
      tokens.push({ kind: "punct", value: ch });
      i += 1;
      continue;
    }

    if (ch >= "0" && ch <= "9") {
      let j = i;
      while (j < source.length && (isIdentPart(source.charAt(j)) || source.charAt(j) === ".")) j += 1;
      // Numbers are emitted as a value-like `ident` (never the literal text, so
      // they can never match `from`/`import`). Value-like matters: it is what
      // makes `regexMayStart` read the `/` in `10 / 2` as division.
      tokens.push({ kind: "ident", value: "0" });
      i = j;
      continue;
    }

    if (ch === "{") braceDepth += 1;
    if (ch === "}") {
      braceDepth -= 1;
      if (templateDepths.length > 0 && templateDepths[templateDepths.length - 1] === braceDepth) {
        // Closing a `${...}` hole: resume the enclosing template literal.
        templateDepths.pop();
        tokens.push({ kind: "punct", value: "}" });
        let j = i + 1;
        let body = "";
        let reopened = false;
        while (j < source.length) {
          const c = source.charAt(j);
          if (c === "\\") {
            body += source.charAt(j + 1);
            j += 2;
            continue;
          }
          if (c === "$" && source.charAt(j + 1) === "{") {
            reopened = true;
            break;
          }
          if (c === "`") break;
          body += c;
          j += 1;
        }
        tokens.push({ kind: "string", value: body });
        if (reopened) {
          templateDepths.push(braceDepth);
          braceDepth += 1;
          tokens.push({ kind: "punct", value: "{" });
          i = j + 2;
        } else {
          i = j + 1;
        }
        continue;
      }
    }

    tokens.push({ kind: "punct", value: ch });
    i += 1;
  }

  return { tokens, ambiguities };
}

const OPENERS = "([{";
const CLOSERS = ")]}";

export function bracketDelta(token: NeutralToken): number {
  if (token.kind !== "punct") return 0;
  if (OPENERS.indexOf(token.value) !== -1) return 1;
  if (CLOSERS.indexOf(token.value) !== -1) return -1;
  return 0;
}

/**
 * One dependency edge the scan found, resolved or not.
 *
 * WHY UNRESOLVED IS AN EDGE, NOT A NON-EVENT (MH-02-R2-B02)
 *   The round-2 extractor recorded a call's argument only when it was a string
 *   token, and silently dropped every other argument shape. So
 *   `const builtin = "fs"; require(builtin)` extracted nothing and the verdict
 *   was `succeeded` — the core could execute a Node builtin while the sentinel
 *   reported it import-closed. Closure is a claim about ALL edges, so an edge
 *   whose destination the scanner cannot resolve is not "no edge"; it is
 *   "closure unproven", and it must fail.
 */
export interface NeutralImportEdge {
  readonly kind: "resolved" | "unresolved";
  /** Present only when `kind === "resolved"`. */
  readonly specifier?: string;
  /** The syntactic form the edge was recognised in, for actionable reporting. */
  readonly form: string;
  /** Present only when `kind === "unresolved"`: why it could not be resolved. */
  readonly detail?: string;
}

const OPTIONAL_CALL = "optional_call";

/**
 * Collect the tokens of a call's FIRST argument, given the index of its `(`.
 * Returns `undefined` when the call never closes (truncated source).
 */
function firstArgumentTokens(
  tokens: readonly NeutralToken[],
  openIndex: number
): NeutralToken[] | undefined {
  const collected: NeutralToken[] = [];
  let depth = 1;
  for (let j = openIndex + 1; j < tokens.length; j += 1) {
    const token = tokens[j];
    const delta = bracketDelta(token);
    if (delta > 0) depth += 1;
    else if (delta < 0) {
      depth -= 1;
      if (depth === 0) return collected;
    }
    // A top-level comma ends the first argument (e.g. import attributes).
    if (depth === 1 && token.kind === "punct" && token.value === ",") return collected;
    collected.push(token);
  }
  return undefined;
}

/**
 * The literal specifier of an `as typeof import("s")` cast attached DIRECTLY to
 * the call opened at `openIndex`, else undefined. The cast names the module
 * surface the runtime value is required to satisfy, so a non-literal call
 * carrying it resolves to that literal instead of failing the closure verdict.
 */
function typedImportCastSpecifier(
  tokens: readonly NeutralToken[],
  openIndex: number
): string | undefined {
  let depth = 0;
  let close = -1;
  for (let i = openIndex; i < tokens.length; i += 1) {
    const delta = bracketDelta(tokens[i]);
    depth += delta;
    if (depth === 0 && delta < 0) {
      close = i;
      break;
    }
  }
  if (close === -1) return undefined;
  const [asTok, typeofTok, importTok, open, spec, end] = tokens.slice(close + 1, close + 7);
  return asTok?.kind === "ident" &&
    asTok.value === "as" &&
    typeofTok?.kind === "ident" &&
    typeofTok.value === "typeof" &&
    importTok?.kind === "ident" &&
    importTok.value === "import" &&
    open?.kind === "punct" &&
    open.value === "(" &&
    spec?.kind === "string" &&
    spec.value.length > 0 &&
    end?.kind === "punct" &&
    end.value === ")"
    ? spec.value
    : undefined;
}

export function describeTokens(tokens: readonly NeutralToken[]): string {
  const rendered = tokens
    .map((token) => (token.kind === "string" ? `"${token.value}"` : token.value))
    .join(" ");
  return rendered.length > 80 ? `${rendered.slice(0, 77)}...` : rendered;
}

/**
 * Every dependency edge a source file declares, de-duplicated, first-seen order.
 * Recognised RESOLVED forms, all indentation- and comment-insensitive:
 *
 *   import x from "s"      import type {T} from "s"      import * as n from "s"
 *   import "s"             export {x} from "s"           export * from "s"
 *   import("s")            require("s")                  import /_ c _/ ("s")
 *
 * Everything else that reaches an `import`/`require` token is UNRESOLVED and
 * fails the verdict: a computed argument (`require(name)`), a concatenated or
 * interpolated one, a conditional one, an empty or absent one, an optional call
 * (`require?.("s")` — resolvable, but only once the form is recognised at all),
 * and any use of `require` as a value rather than as a callee.
 *
 * `import` used as `import.meta` is deliberately NOT an edge: it is a property
 * access on the module record, not a module reference. A STATIC import
 * specifier cannot be computed in the language, so a static form that yields no
 * `from "s"` is likewise not treated as unresolved — there is nothing to hide.
 */
export function extractNeutralImportEdges(source: string): NeutralImportEdge[] {
  const tokens = tokenizeNeutralSource(source);
  const edges: NeutralImportEdge[] = [];
  const seen: string[] = [];

  const push = (edge: NeutralImportEdge): void => {
    const key = `${edge.kind}|${edge.specifier ?? ""}|${edge.form}|${edge.detail ?? ""}`;
    if (seen.indexOf(key) !== -1) return;
    seen.push(key);
    edges.push(edge);
  };
  const add = (specifier: string, form: string): void => {
    if (specifier.length > 0) push({ kind: "resolved", specifier, form });
    else push({ kind: "unresolved", form, detail: "empty specifier" });
  };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind !== "ident") continue;

    const isImport = token.value === "import";
    const isExport = token.value === "export";
    const isRequire = token.value === "require";
    if (!isImport && !isExport && !isRequire) continue;

    const next = tokens[index + 1];
    if (next === undefined) {
      if (isRequire) push({ kind: "unresolved", form: "require", detail: "require used as a value" });
      continue;
    }

    // Call form, plain or optional. Comments between the callee and the
    // parenthesis have already been dropped, so `import /* c */ ("fs")` reaches
    // here as the same tokens as `import("fs")`; `require?.("fs")` reaches here
    // as `require` `?` `.` `(` and is the same call.
    const optional =
      next.kind === "punct" &&
      next.value === "?" &&
      tokens[index + 2]?.kind === "punct" &&
      tokens[index + 2]?.value === "." &&
      tokens[index + 3]?.kind === "punct" &&
      tokens[index + 3]?.value === "(";
    const plainCall = next.kind === "punct" && next.value === "(";

    if ((isImport || isRequire) && (plainCall || optional)) {
      const callee = isImport ? "import" : "require";
      const form = optional ? `${callee}${OPTIONAL_CALL}` : `${callee}()`;
      const openIndex = optional ? index + 3 : index + 1;
      const argument = firstArgumentTokens(tokens, openIndex);
      if (argument === undefined) {
        push({ kind: "unresolved", form, detail: "unterminated call" });
      } else if (argument.length === 0) {
        push({ kind: "unresolved", form, detail: "no argument" });
      } else if (argument.length === 1 && argument[0].kind === "string") {
        add(argument[0].value, form);
      } else {
        // A computed, concatenated, interpolated, or conditional specifier. The
        // destination is decided at RUNTIME, so the scanner cannot prove it
        // stays inside the core, and must not pretend the edge is absent.
        // ONE sanctioned exception (C04 lazy chunks): a call cast in place to
        // `as typeof import("s")` declares its module surface with a literal
        // specifier, so the edge resolves to that literal; anything else stays
        // fail-closed.
        const cast = typedImportCastSpecifier(tokens, openIndex);
        if (cast !== undefined) {
          add(cast, form);
        } else {
          push({
            kind: "unresolved",
            form,
            detail: `non-literal specifier: ${describeTokens(argument)}`,
          });
        }
      }
      continue;
    }

    if (isRequire) {
      // `require` reached in any position that is not a call: aliased
      // (`const r = require`), member-invoked (`require.call(this, "fs")`), or
      // passed along. Each of those can perform a real import that no lexical
      // scan can follow, so the core declaring one is a closure failure.
      push({
        kind: "unresolved",
        form: "require",
        detail: `require used as a value (followed by ${describeTokens([next])})`,
      });
      continue;
    }

    // `import.meta` — a property access on the module record, not an edge.
    if (isImport && next.kind === "punct" && next.value === ".") continue;

    // Bare side-effect import: `import "s"`.
    if (isImport && next.kind === "string") {
      add(next.value, "import");
      continue;
    }

    // Static form: scan forward for `from "s"` at bracket depth 0, bounded by
    // the statement. Depth tracking is what lets `import { a, b } from "s"`
    // work while a `from` used as a parameter name stays invisible.
    let depth = 0;
    for (let j = index + 1; j < tokens.length; j += 1) {
      const candidate = tokens[j];
      const delta = bracketDelta(candidate);
      if (delta < 0 && depth === 0) break; // closed out of the enclosing block
      depth += delta;
      if (depth > 0) continue;
      if (candidate.kind === "punct" && candidate.value === ";") break;
      if (candidate.kind === "ident" && (candidate.value === "import" || candidate.value === "export")) {
        break;
      }
      if (candidate.kind === "ident" && candidate.value === "from") {
        const specifier = tokens[j + 1];
        if (specifier !== undefined && specifier.kind === "string") {
          add(specifier.value, isExport ? "export from" : "import from");
        }
        break;
      }
    }
  }

  return edges;
}

/**
 * Literal specifiers only, de-duplicated, first-seen order.
 *
 * Kept as the narrow view for callers that want the resolved destinations. It
 * is NOT the closure check: an unresolved edge is invisible here by
 * construction, which is exactly why `evaluateNeutralCoreBoundary` reads
 * `extractNeutralImportEdges` instead.
 */
export function extractNeutralImportSpecifiers(source: string): string[] {
  const found: string[] = [];
  for (const edge of extractNeutralImportEdges(source)) {
    if (edge.kind !== "resolved" || edge.specifier === undefined) continue;
    if (found.indexOf(edge.specifier) === -1) found.push(edge.specifier);
  }
  return found;
}
