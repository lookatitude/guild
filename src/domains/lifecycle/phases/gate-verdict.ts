// The strict gate-verdict parser and the per-report format table.
//
// One function per report type extracts the verdict and judges the report
// valid, and every reader uses it: the post-write handler, the close's gate
// reconciliation and the initiative close reader. A report is valid for one
// reader exactly when it is valid for every other.
//
// A verdict line is the one line whose label names the verdict. A report with
// no such line, more than one, a line that is not exactly `<Label>: <word>`
// with one allowed word, a verdict only inside a quotation or code example, or
// a check mark with no verdict line is ambiguous. Nothing is inferred from
// check marks.
//
//   review        last line `Verdict: pass|fail`; the lane table names every
//                 planned lane and the verdict equals the lanes combined
//   verify-done   second line `Overall status: pass|fail` (unchanged), title
//                 `# Verify — <run-id>`, named checks, each applicable one
//                 present and passed for a pass
//   quality       last line `Verdict: release|block|abort`, one
//                 `Recommendation: RELEASE-READY|BLOCK` line, an optional
//                 named `Override: <name> — <rationale>`
//
// Each report cites the input manifest it was decided on with one
// `Gate inputs: sha256:<hex>` line; the evaluator checks that manifest.

/** The report types the format table knows. */
export type ReportType = "review" | "verify-done" | "quality";

export interface ReportFormat {
  readonly type: ReportType;
  /** The gate instance the report decides. */
  readonly gate: string;
  /** The verdict line's label. */
  readonly label: string;
  /** Where the verdict line sits among the report's non-empty lines. */
  readonly position: "second" | "last";
  readonly words: readonly string[];
}

export const REPORT_FORMATS: Readonly<Record<ReportType, ReportFormat>> = Object.freeze({
  review: Object.freeze({ type: "review", gate: "review", label: "Verdict", position: "last", words: Object.freeze(["pass", "fail"]) }),
  "verify-done": Object.freeze({ type: "verify-done", gate: "verify-done", label: "Overall status", position: "second", words: Object.freeze(["pass", "fail"]) }),
  quality: Object.freeze({ type: "quality", gate: "product.qa", label: "Verdict", position: "last", words: Object.freeze(["release", "block", "abort"]) }),
}) as Readonly<Record<ReportType, ReportFormat>>;

/** The verification checks, by stable name, and when each applies. */
export const VERIFICATION_CHECKS = Object.freeze([
  Object.freeze({ name: "tests", applies: "always" } as const),
  Object.freeze({ name: "scope", applies: "always" } as const),
  Object.freeze({ name: "success-criteria", applies: "always" } as const),
  Object.freeze({ name: "followups", applies: "always" } as const),
  Object.freeze({ name: "assumptions", applies: "always" } as const),
  Object.freeze({ name: "taskcell-join", applies: "taskcells" } as const),
  Object.freeze({ name: "dispatch-integrity", applies: "always" } as const),
] as const);
export type VerificationCheckName = (typeof VERIFICATION_CHECKS)[number]["name"];

/** What a validity predicate needs beyond the report's bytes. */
export interface ReportContext {
  /** The run the report belongs to; a verification title must name it. */
  readonly runId?: string;
  /** The lanes the run's plan expects; a review must name every one. */
  readonly plannedLanes?: readonly string[];
  /** Whether the run used TaskCells (the TaskCell join then applies). */
  readonly usedTaskCells?: boolean;
}

export type ReportVerdict =
  | {
      readonly status: "valid";
      readonly verdict: string;
      /** The gate's decision: pass or fail. */
      readonly decision: "pass" | "fail";
      /** The input manifest the report cites, or null when it cites none. */
      readonly inputs: string | null;
      readonly detail: string;
    }
  | { readonly status: "ambiguous"; readonly reason: string; readonly inputs: string | null };

const ambiguous = (reason: string, inputs: string | null = null): ReportVerdict => ({ status: "ambiguous", reason, inputs });

interface Line {
  readonly text: string;
  /** Inside a fenced code block or a block quotation. */
  readonly quoted: boolean;
}

/** The report's non-empty lines, each marked when it sits in a code fence or a quotation. */
function reportLines(content: string): Line[] {
  const out: Line[] = [];
  let fence: string | null = null;
  for (const raw of content.split(/\r?\n/)) {
    const t = raw.trim();
    const marker = /^(```+|~~~+)/.exec(t);
    if (marker !== null) {
      const m = marker[1] as string;
      if (fence === null) fence = m[0] as string;
      else if (m[0] === fence) fence = null;
      out.push({ text: t, quoted: true });
      continue;
    }
    if (t.length === 0) continue;
    out.push({ text: t, quoted: fence !== null || t.startsWith(">") });
  }
  return out;
}

const labelRe = (label: string): RegExp => new RegExp(`^[^A-Za-z0-9]*${label.replace(/ /g, "\\s+")}\\b`, "i");

/** The one verdict line, its word, and the cited manifest; or why the report is ambiguous. */
function verdictOf(content: string, fmt: ReportFormat): { word: string; inputs: string | null; lines: Line[] } | { reason: string; inputs: string | null } {
  const lines = reportLines(content);
  const cites = lines.filter((l) => /^[^A-Za-z0-9]*gate\s+inputs\b/i.test(l.text));
  let inputs: string | null = null;
  if (cites.length > 1) return { reason: "more than one Gate inputs line", inputs };
  if (cites.length === 1) {
    const m = /^Gate inputs: (sha256:[0-9a-f]{64})$/.exec((cites[0] as Line).text);
    if (m === null || (cites[0] as Line).quoted) return { reason: "the Gate inputs line is not exactly `Gate inputs: sha256:<hex>`", inputs };
    inputs = m[1] as string;
  }
  const labelled = lines.filter((l) => labelRe(fmt.label).test(l.text));
  if (labelled.length === 0) return { reason: `no ${fmt.label}: line`, inputs };
  if (labelled.length > 1) return { reason: `more than one ${fmt.label} line`, inputs };
  const line = labelled[0] as Line;
  if (line.quoted) return { reason: `the ${fmt.label} line is inside a quotation or code example`, inputs };
  const exact = new RegExp(`^${fmt.label}: (${fmt.words.join("|")})$`).exec(line.text);
  if (exact === null) return { reason: `the ${fmt.label} line is not exactly \`${fmt.label}: ${fmt.words.join("|")}\``, inputs };
  const unquoted = lines.filter((l) => !(l.quoted && /^(```|~~~)/.test(l.text)));
  const at = fmt.position === "second" ? unquoted[1] : unquoted[unquoted.length - 1];
  if (at !== line) return { reason: `the ${fmt.label} line is not the ${fmt.position} line`, inputs };
  return { word: exact[1] as string, inputs, lines };
}

/** A lane-table cell: pass, fail, follow-up (passes), skipped (fails), or unknown. */
function cellResult(cell: string): "pass" | "fail" | "follow-up" | "skipped" | null {
  const c = cell.toLowerCase();
  if (c.includes("fail") || c.includes("✗")) return "fail";
  if (c.includes("skip")) return "skipped";
  if (c.includes("follow") || c.includes("→")) return "follow-up";
  if (c.includes("pass") || c.includes("✓")) return "pass";
  return null;
}

function tableCells(text: string): string[] {
  return text.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

/** The review report's lane table: task-id, stage 1 and stage 2 per row. */
function laneTable(lines: readonly Line[]): { lanes: Map<string, boolean> } | { reason: string } {
  const rows = lines.filter((l) => !l.quoted && l.text.startsWith("|"));
  const headerAt = rows.findIndex((r) => tableCells(r.text).some((c) => c.toLowerCase() === "task-id"));
  if (headerAt === -1) return { reason: "no lane table with a task-id column" };
  const header = tableCells((rows[headerAt] as Line).text).map((c) => c.toLowerCase());
  const id = header.indexOf("task-id");
  const s1 = header.findIndex((c) => /stage\s*1/.test(c));
  const s2 = header.findIndex((c) => /stage\s*2/.test(c));
  if (s1 === -1 || s2 === -1) return { reason: "the lane table has no Stage 1 and Stage 2 columns" };
  const lanes = new Map<string, boolean>();
  for (const row of rows.slice(headerAt + 1)) {
    const cells = tableCells(row.text);
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
    const task = cells[id] ?? "";
    if (task.length === 0) return { reason: "a lane row has no task-id" };
    if (lanes.has(task)) return { reason: `lane ${task} appears twice` };
    const a = cellResult(cells[s1] ?? "");
    const b = cellResult(cells[s2] ?? "");
    if (a === null || b === null) return { reason: `lane ${task} has a result that is neither pass nor fail` };
    lanes.set(task, a === "pass" && (b === "pass" || b === "follow-up"));
  }
  if (lanes.size === 0) return { reason: "the lane table has no lanes" };
  return { lanes };
}

/** The review report's verdict and validity. */
export function reviewReportVerdict(content: string, ctx: ReportContext = {}): ReportVerdict {
  const v = verdictOf(content, REPORT_FORMATS.review);
  if ("reason" in v) return ambiguous(v.reason, v.inputs);
  const table = laneTable(v.lines);
  if ("reason" in table) return ambiguous(table.reason, v.inputs);
  const missing = (ctx.plannedLanes ?? []).filter((lane) => !table.lanes.has(lane));
  if (missing.length > 0) return ambiguous(`the lane table omits planned lane(s) ${missing.join(", ")}`, v.inputs);
  const combined = [...table.lanes.values()].every(Boolean) ? "pass" : "fail";
  if (combined !== v.word) return ambiguous(`the verdict ${v.word} disagrees with the lane table (${combined})`, v.inputs);
  return { status: "valid", verdict: v.word, decision: v.word as "pass" | "fail", inputs: v.inputs, detail: `${table.lanes.size} lane(s)` };
}

/** The verification report's verdict and validity, its checks included. */
export function verificationReportVerdict(content: string, ctx: ReportContext = {}): ReportVerdict {
  const v = verdictOf(content, REPORT_FORMATS["verify-done"]);
  if ("reason" in v) return ambiguous(v.reason, v.inputs);
  const title = v.lines[0] as Line;
  if (ctx.runId !== undefined ? title.text !== `# Verify — ${ctx.runId}` : !title.text.startsWith("# Verify — ")) {
    return ambiguous("the title is not `# Verify — <run-id>` for this run", v.inputs);
  }
  const results = new Map<string, "pass" | "fail">();
  for (const l of v.lines) {
    if (l.quoted) continue;
    const m = /^- ([a-z-]+): (pass|fail)\b/.exec(l.text);
    if (m === null) continue;
    const name = m[1] as string;
    if (!VERIFICATION_CHECKS.some((c) => c.name === name)) return ambiguous(`unknown check ${name}`, v.inputs);
    if (results.has(name)) return ambiguous(`check ${name} appears twice`, v.inputs);
    results.set(name, m[2] as "pass" | "fail");
  }
  const applicable = VERIFICATION_CHECKS.filter((c) => c.applies === "always" || ctx.usedTaskCells === true).map((c) => c.name);
  if (v.word === "pass") {
    const missing = applicable.filter((n) => !results.has(n));
    if (missing.length > 0) return ambiguous(`pass with applicable check(s) missing: ${missing.join(", ")}`, v.inputs);
    const failed = [...results].filter(([, r]) => r === "fail").map(([n]) => n);
    if (failed.length > 0) return ambiguous(`pass with failed check(s): ${failed.join(", ")}`, v.inputs);
  } else if (![...results.values()].includes("fail")) {
    return ambiguous("fail with no failed check named", v.inputs);
  }
  return { status: "valid", verdict: v.word, decision: v.word as "pass" | "fail", inputs: v.inputs, detail: `${results.size} check(s)` };
}

/**
 * The quality report's verdict and validity. The gate passes only on a release
 * choice over a RELEASE-READY recommendation, or over a BLOCK with a named
 * human override; block and abort fail whatever the recommendation says.
 */
export function qualityReportVerdict(content: string, _ctx: ReportContext = {}): ReportVerdict {
  const v = verdictOf(content, REPORT_FORMATS.quality);
  if ("reason" in v) return ambiguous(v.reason, v.inputs);
  const recs = v.lines.filter((l) => /^[^A-Za-z0-9]*recommendation\b/i.test(l.text));
  if (recs.length !== 1 || (recs[0] as Line).quoted) return ambiguous("there is not exactly one Recommendation line", v.inputs);
  const rec = /^Recommendation: (RELEASE-READY|BLOCK)$/.exec((recs[0] as Line).text);
  if (rec === null) return ambiguous("the Recommendation line is not exactly `Recommendation: RELEASE-READY|BLOCK`", v.inputs);
  const overrides = v.lines.filter((l) => !l.quoted && /^[^A-Za-z0-9]*override\b/i.test(l.text));
  if (overrides.length > 1) return ambiguous("more than one Override line", v.inputs);
  const ov = overrides.length === 1 ? /^Override: (\S.*?) (?:—|-) (\S.*)$/.exec((overrides[0] as Line).text) : null;
  if (overrides.length === 1 && ov === null) return ambiguous("the Override line does not name a person and a rationale", v.inputs);
  const choice = v.word;
  const recommendation = rec[1] as string;
  if (choice !== "release") return { status: "valid", verdict: choice, decision: "fail", inputs: v.inputs, detail: `choice ${choice}` };
  if (recommendation === "RELEASE-READY") return { status: "valid", verdict: choice, decision: "pass", inputs: v.inputs, detail: "release over RELEASE-READY" };
  if (ov !== null) return { status: "valid", verdict: choice, decision: "pass", inputs: v.inputs, detail: `release over BLOCK, override by ${ov[1] as string}` };
  return { status: "valid", verdict: choice, decision: "fail", inputs: v.inputs, detail: "release over BLOCK with no named human override" };
}

/** The validity predicate of a report type. */
export function reportVerdict(type: ReportType, content: string, ctx: ReportContext = {}): ReportVerdict {
  if (type === "review") return reviewReportVerdict(content, ctx);
  if (type === "verify-done") return verificationReportVerdict(content, ctx);
  return qualityReportVerdict(content, ctx);
}
