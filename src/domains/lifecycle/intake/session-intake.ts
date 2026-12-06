// Intake for a session run: the class suggestion and the intake block.
//
// The prompt that opens a session run is classified with the work-class
// classifier into one of the five classes or other, and the result is recorded
// in the run as a suggestion (intake.json). It binds no workflow cursor: a
// cursor belongs to a full run, which a Guild phase command starts.
//
// The intake block is the one piece of context the opening prompt injects: the
// run id and session token, the suggestion, active and dormant initiatives, the
// parked, stale and abandoned runs from the run index (with the command that
// continues a parked one). Once the root's knowledge store is active, the
// session-run hook follows it with the prompt's knowledge block.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir, readScalarField } from "../../state";
import { readRunIndex } from "../runs/record/run-index";
import { SESSION_RUN_COMMAND } from "../runs/record/run-record-validate";
import { withRunWrite, type RunWriteAuthority } from "../runs/record/run-write";
import { classifyWorkClass, type WorkClassVerdict } from "./work-class";

export const INTAKE_SUGGESTION_FILE = "intake.json" as const;
export const INTAKE_SUGGESTION_SCHEMA = "guild.intake_suggestion.v1" as const;
/** An active initiative with no linked activity for this long is dormant. */
export const INITIATIVE_DORMANT_DAYS = 30;
/** At most this many runs are listed. */
export const INTAKE_LIST_LIMIT = 5;
const DAY = 86_400_000;

export interface ClassSuggestion {
  readonly schema_version: typeof INTAKE_SUGGESTION_SCHEMA;
  readonly run_id: string;
  readonly class: WorkClassVerdict;
  /** The prompt is not kept; only its digest, so a suggestion can be matched to its prompt. */
  readonly prompt_sha256: string;
  readonly recorded_at: string;
}

/** Classify the prompt and record the suggestion in the session run, through the run-write helper. */
export function recordClassSuggestion(auth: RunWriteAuthority, prompt: string, now: () => Date = () => new Date()): ClassSuggestion {
  const suggestion: ClassSuggestion = {
    schema_version: INTAKE_SUGGESTION_SCHEMA,
    run_id: auth.run_id,
    class: classifyWorkClass(prompt).class,
    prompt_sha256: crypto.createHash("sha256").update(prompt, "utf8").digest("hex"),
    recorded_at: now().toISOString(),
  };
  withRunWrite(auth, (runDir) => {
    const file = path.join(runDir, INTAKE_SUGGESTION_FILE);
    const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(suggestion, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, file);
  });
  return suggestion;
}

/** True for a session run: the lightweight run a session opens with no Guild command. */
export function isSessionRunDir(runDir: string): boolean {
  try {
    const manifest = fs.readFileSync(path.join(runDir, "run.yaml"), "utf8");
    const unquote = (v: string | undefined): string | undefined => v?.replace(/^["']|["']$/g, "");
    return unquote(readScalarField(manifest, "command")) === SESSION_RUN_COMMAND && unquote(readScalarField(manifest, "run_class")) === "lightweight";
  } catch {
    return false;
  }
}

export interface IntakeInitiative {
  readonly id: string;
  readonly state: "active" | "dormant";
  /** Newest linked activity: its activity log, its record, or a run attached to it. */
  readonly last_activity_ms: number;
}

function mtime(p: string): number {
  try {
    return fs.statSync(p).mtimeMs;
  } catch {
    return 0;
  }
}

function lastActivityLogMs(file: string): number {
  let newest = 0;
  try {
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      if (line.trim() === "") continue;
      try {
        const t = Date.parse((JSON.parse(line) as { ts?: string }).ts ?? "");
        if (Number.isFinite(t) && t > newest) newest = t;
      } catch {
        // a malformed line proves nothing
      }
    }
  } catch {
    // no activity log
  }
  return newest;
}

/** Active initiatives, each active or dormant by its newest linked activity. */
export function listIntakeInitiatives(root: string, nowMs: number): IntakeInitiative[] {
  const activeDir = path.join(durableGuildDir(root), "initiatives", "active");
  let ids: string[] = [];
  try {
    ids = fs.readdirSync(activeDir, { withFileTypes: true }).filter((e) => e.isDirectory() && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(e.name)).map((e) => e.name).sort();
  } catch {
    return [];
  }
  // Runs attached to an initiative count as its activity.
  const attached = new Map<string, number>();
  for (const s of readRunIndex(root)) {
    let initiative: string | undefined;
    try {
      initiative = readScalarField(fs.readFileSync(path.join(s.dir, "run.yaml"), "utf8"), "initiative_attachment");
    } catch {
      continue;
    }
    const id = initiative?.replace(/^["']|["']$/g, "");
    if (!id || id === "null" || id === "~") continue;
    attached.set(id, Math.max(attached.get(id) ?? 0, s.last_activity_ms));
  }
  return ids.map((id) => {
    const dir = path.join(activeDir, id);
    const last = Math.max(lastActivityLogMs(path.join(dir, "activity.jsonl")), mtime(path.join(dir, "initiative.yaml")), attached.get(id) ?? 0);
    return { id, state: nowMs - last > INITIATIVE_DORMANT_DAYS * DAY ? "dormant" : "active", last_activity_ms: last };
  });
}

export interface IntakeRun {
  readonly run_id: string;
  readonly state: "parked" | "stale" | "abandoned";
}

const LISTED_RUN_STATES: ReadonlySet<string> = new Set(["parked", "stale", "abandoned"]);

/** Parked, stale and abandoned runs from the run index, newest first; never `exclude`. */
export function listIntakeRuns(root: string, exclude: string): IntakeRun[] {
  return readRunIndex(root)
    .filter((s) => s.run_id !== exclude && s.location === "live" && LISTED_RUN_STATES.has(s.effective_state))
    .sort((a, b) => b.last_activity_ms - a.last_activity_ms || (a.run_id < b.run_id ? 1 : -1))
    .map((s) => ({ run_id: s.run_id, state: s.effective_state as IntakeRun["state"] }));
}

export interface IntakeBlockInput {
  readonly run_id: string;
  readonly token: string;
  readonly suggestion: WorkClassVerdict;
  readonly initiatives: readonly IntakeInitiative[];
  readonly runs: readonly IntakeRun[];
}

/** At most INTAKE_LIST_LIMIT ids, then a count of the rest. */
function capped(ids: readonly string[]): string {
  const shown = ids.slice(0, INTAKE_LIST_LIMIT).join(", ");
  return ids.length > INTAKE_LIST_LIMIT ? `${shown} and ${ids.length - INTAKE_LIST_LIMIT} more` : shown;
}

/** The intake block the opening prompt injects. The token is shown here and nowhere else. */
export function renderIntakeBlock(b: IntakeBlockInput): string {
  const out = [
    "<guild-session>",
    `run: ${b.run_id}`,
    `session token: ${b.token}`,
    `suggested class: ${b.suggestion}`,
    "Guild commands that act for this session take --session <token>. Never pass the token to a subagent, a pane, or a file.",
  ];
  const active = b.initiatives.filter((i) => i.state === "active").map((i) => i.id);
  const dormant = b.initiatives.filter((i) => i.state === "dormant").map((i) => i.id);
  if (active.length > 0) out.push(`active initiatives: ${capped(active)}`);
  if (dormant.length > 0) out.push(`dormant initiatives: ${capped(dormant)}`);
  if (b.runs.length > 0) {
    out.push("runs that are not finished:");
    for (const r of b.runs.slice(0, INTAKE_LIST_LIMIT)) out.push(`- ${r.run_id} (${r.state})`);
    if (b.runs.length > INTAKE_LIST_LIMIT) out.push(`- and ${b.runs.length - INTAKE_LIST_LIMIT} more (guild run sweep lists them)`);
    if (b.runs.some((r) => r.state === "parked")) out.push("A parked run continues with: guild run continue <run> --session <token>");
  }
  out.push(
    "When the prompt matches a listed run, continue it; when it matches a listed initiative, attach to it with --initiative=<id>.",
    b.suggestion === "other"
      ? "Start real work through a Guild phase command (/guild:guild, /guild:ideate, /guild:plan, /guild:build, /guild:qa, /guild:ops), passing --session <token> to its run start."
      : `Start real work through a Guild phase command, passing --session <token> to its run start; /guild:guild --class=${b.suggestion} uses the suggested class.`,
    "</guild-session>",
  );
  return out.join("\n");
}

/** Everything the block needs, read from the root now. */
export function buildIntakeBlock(input: {
  readonly root: string;
  readonly run_id: string;
  readonly token: string;
  readonly suggestion: WorkClassVerdict;
  readonly nowMs?: number;
}): string {
  const nowMs = input.nowMs ?? Date.now();
  return renderIntakeBlock({
    run_id: input.run_id,
    token: input.token,
    suggestion: input.suggestion,
    initiatives: listIntakeInitiatives(input.root, nowMs),
    runs: listIntakeRuns(input.root, input.run_id),
  });
}
