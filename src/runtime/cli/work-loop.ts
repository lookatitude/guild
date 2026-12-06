#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/work-loop.ts — the T0 work-loop CLI (KTD33 / KTD41–44 / KTD49 / KTD53).
 *
 * The four things the T0 session (bare `/guild`) does to a run between nodes, as
 * deterministic code rather than prose:
 *
 *   component       --run-id <id> --input <file>
 *       Run the component the cursor's node names: {action, phase, ...}, where
 *       action is enter | begin-step | complete-step | complete-round | exit |
 *       accept-assurance and phase carries the phase's proposal, plan, QA policy,
 *       team decision and approved composition. Every action re-admits the
 *       component through the phase dispatch gate. A route decision that would
 *       leave a component node on its exit outcome, or leave the quality gate
 *       with assurance owed, is refused.
 *
 *   bind            --run-id <id> --class <c> [--source intake|typed_verb|class_flag]
 *       Load the class graph (plugin default + project overlay) and bind
 *       `guild.workflow_cursor.v1` on the run at the graph's entry. A run that
 *       already has a cursor keeps it.
 *   route           --run-id <id> --decision <json|@file>
 *       Apply one `guild.workflow_decision.v1` to the PERSISTED cursor. The next
 *       node is read off the merged graph; an unrecognised outcome escalates.
 *   redirect        --run-id <id> --input <file>
 *       Validate a T0-routed operator correction and ENQUEUE it on the run
 *       (`<runDir>/queue/harvest/<id>.json`); prints a `guild.t0_request.v1`
 *       receipt. This CLI never writes the ledger, the wiki or a playbook: the lead
 *       session's PostToolUse hook drains the receipt from its own tool result and
 *       runs `routeRedirect` (the count that crosses the threshold harvests; a
 *       harvest that supersedes a pinned decision routes `replan`). A lane worker's
 *       env (GUILD_TASK_ID, GUILD_LANE_ID or GUILD_TASK_CELL_INSTANCE_ID) is refused
 *       here too (KTD33/KTD35/KTD43).
 *   research-packet --run-id <id> --input <file>
 *       Write `guild.research_packet.v1` on the run record.
 *
 * Every verb takes [--cwd <dir>] and prints one JSON object on stdout.
 * Exit: 0 ok · 1 usage / IO error · 3 escalated or refused (T0 must stop and ask).
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { createGuildStorage, resolveGuildRoot, type GuildStorage } from "../../domains/state";
import {
  ComponentDispatchError,
  WORKFLOW_CLASSES,
  acceptAssurance,
  beginComponentStep,
  bindCursorAtRun,
  completeComponentRound,
  completeComponentStep,
  componentRouteGuard,
  enterComponent,
  exitComponent,
  loadClassGraph,
  loadComponentRegistry,
  enqueueT0Request,
  lastRoutingRecord,
  readWorkflowCursor,
  routeAtPersistedCursor,
  type ComponentPhaseInputs,
  type ComponentRunContext,
  type CursorBindSource,
  type WorkflowClass,
} from "../../domains/lifecycle";
import { writeResearchPacket } from "../../domains/knowledge";
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";
import { isLaneWorker } from "../../../hooks/lib/security/lane-wiki-guard";

const USAGE =
  "usage: work-loop <bind|route|component|redirect|research-packet> --run-id <id> [--cwd <dir>]\n" +
  "  bind            --class <product|research|debug|ops|init> [--source intake|typed_verb|class_flag]\n" +
  "  route           --decision <json|@file>\n" +
  "  component       --input <file>   {action, phase:{phase,proposal,plan,qa_policy,decision,approved}, ...}\n" +
  "  redirect        --input <file>   {agent_id, topic_key, correction, decision:{slug,title,body,reasoning,...}}\n" +
  "  research-packet --input <file>   {packet_id, questions, evidence, conclusions, confidence, ...}\n";

const SAFE_RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const BIND_SOURCES: readonly CursorBindSource[] = ["intake", "typed_verb", "class_flag"];

class UsageError extends Error {}

function flag(argv: readonly string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  const eq = argv.find((a) => a.startsWith(prefix));
  if (eq) return eq.slice(prefix.length);
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : undefined;
}

function required(argv: readonly string[], name: string): string {
  const v = flag(argv, name);
  if (v === undefined || v === "") throw new UsageError(`--${name} is required`);
  return v;
}

/** A JSON argument, inline or `@path`. */
function readJsonArg(raw: string): unknown {
  const text = raw.startsWith("@") ? fs.readFileSync(raw.slice(1), "utf8") : raw;
  return JSON.parse(text);
}

function readJsonFile(file: string): Record<string, unknown> {
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new UsageError(`${file} must hold a JSON object`);
  }
  return parsed as Record<string, unknown>;
}

function runDirOf(storage: GuildStorage, runId: string): string {
  const scope = storage.project ?? storage.workspace;
  if (!scope) throw new UsageError("this directory is not inside a Guild root");
  return scope.runRecord(runId);
}

/** The redirect input the drain hands to `routeRedirect`, checked for shape only. */
function redirectPayload(input: Record<string, unknown>): Record<string, unknown> {
  for (const k of ["agent_id", "topic_key", "correction"]) {
    if (typeof input[k] !== "string" || input[k] === "") throw new UsageError(`input.${k} must be a non-empty string`);
  }
  const d = input["decision"];
  if (!d || typeof d !== "object" || Array.isArray(d)) throw new UsageError("input.decision must be an object");
  return input;
}

function componentAction(root: string, runId: string, runDir: string, input: Record<string, unknown>): unknown {
  const phase = input["phase"] as ComponentPhaseInputs | undefined;
  if (!phase || typeof phase !== "object" || typeof phase.phase !== "string") throw new UsageError("input.phase must carry the phase inputs");
  const reg = loadComponentRegistry({ cwd: root });
  if (!reg.ok) return { refused: "registry", violations: reg.violations };
  const ctx: ComponentRunContext = { root, runDir, run_id: runId, loadGraph: (k) => loadClassGraph(k, { cwd: root }).graph, registry: reg.registry, phase };
  const str = (k: string): string => {
    const v = input[k];
    if (typeof v !== "string") throw new UsageError(`input.${k} must be a string`);
    return v;
  };
  const strs = (k: string): string[] => {
    const v = input[k] ?? [];
    if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) throw new UsageError(`input.${k} must be a list of strings`);
    return v as string[];
  };
  const view = (st: ReturnType<typeof enterComponent>) => ({ position: st.admission.position, next: st.next, carry: st.carry });
  switch (input["action"]) {
    case "enter":
      return view(enterComponent(ctx));
    case "begin-step": {
      const delivery = input["delivery"] as { agent: string; lane_id: string; bundle: string } | undefined;
      return view(beginComponentStep(ctx, { node_id: str("node_id"), iteration: str("iteration"), participant: str("participant"), subjects: strs("subjects"), ...(delivery ? { delivery } : {}) }));
    }
    case "complete-step":
      return view(completeComponentStep(ctx, { node_id: str("node_id"), iteration: str("iteration"), outcome: str("outcome"), receipt: str("receipt"), lane: str("lane"), authors: strs("authors") }));
    case "complete-round":
      return view(completeComponentRound(ctx, { outcome: str("outcome"), unresolved_questions: strs("unresolved_questions") }));
    case "exit":
      return exitComponent(ctx);
    case "accept-assurance":
      return acceptAssurance(root, runDir, runId, { kind: str("kind") as never, reviewer: str("reviewer"), subjects: strs("subjects"), ...(typeof input["report"] === "string" ? { report: input["report"] } : {}) });
    default:
      throw new UsageError("input.action must be enter | begin-step | complete-step | complete-round | exit | accept-assurance");
  }
}

export function runWorkLoop(argv: readonly string[]): { code: number; out: unknown } {
  const verb = argv[0];
  const cwd = path.resolve(flag(argv, "cwd") ?? process.env["GUILD_CWD"] ?? process.cwd());
  const root = resolveGuildRoot(cwd);
  ensureStorageLayout(root, { detectOnly: true });
  const runId = required(argv, "run-id");
  if (!SAFE_RUN_ID.test(runId)) throw new UsageError(`--run-id '${runId}' is not a safe run id`);
  const storage = createGuildStorage(root);
  const runDir = runDirOf(storage, runId);

  if (verb === "bind") {
    const klass = required(argv, "class");
    if (!(WORKFLOW_CLASSES as readonly string[]).includes(klass)) {
      throw new UsageError(`--class '${klass}' is not one of ${WORKFLOW_CLASSES.join(" | ")}`);
    }
    const source = (flag(argv, "source") ?? "intake") as CursorBindSource;
    if (!BIND_SOURCES.includes(source)) throw new UsageError(`--source '${source}' is not ${BIND_SOURCES.join(" | ")}`);
    const r = bindCursorAtRun(runDir, root, runId, klass as WorkflowClass, source);
    return { code: 0, out: r };
  }

  if (verb === "route") {
    const decision = readJsonArg(required(argv, "decision"));
    // The journal is ahead of the cursor file when a process died between them.
    const at = readWorkflowCursor(runDir) ?? lastRoutingRecord(runDir)?.cursor_after ?? null;
    if (!at) {
      return { code: 3, out: { escalated: true, detail: "the run has no workflow cursor; bind a class first" } };
    }
    const guard = componentRouteGuard({ runDir, loadGraph: (k) => loadClassGraph(k, { cwd: root }).graph, decision });
    if (guard) return { code: 3, out: { escalated: true, refused: guard.refusal, detail: guard.detail } };
    const result = routeAtPersistedCursor(runDir, root, at.class, decision);
    return { code: result.escalated ? 3 : 0, out: result };
  }

  if (verb === "component") {
    const input = readJsonFile(required(argv, "input"));
    try {
      return { code: 0, out: componentAction(root, runId, runDir, input) };
    } catch (err) {
      if (err instanceof ComponentDispatchError) return { code: 3, out: { refused: err.code, detail: err.message } };
      throw err;
    }
  }

  if (verb === "redirect") {
    if (isLaneWorker(process.env)) {
      return {
        code: 3,
        out: {
          refused: true,
          reason: "lane_worker",
          detail: "redirect harvesting is a T0-only writer; a lane worker stages a knowledge candidate instead (KTD35)",
        },
      };
    }
    const payload = redirectPayload(readJsonFile(required(argv, "input")));
    return { code: 0, out: enqueueT0Request({ kind: "harvest", runId, root, payload, storage }) };
  }

  if (verb === "research-packet") {
    const input = readJsonFile(required(argv, "input"));
    const packetId = String(input["packet_id"] ?? "");
    if (!SAFE_RUN_ID.test(packetId)) throw new UsageError("input.packet_id must be a safe id");
    const written = writeResearchPacket({ ...(input as object), run_id: runId, packet_id: packetId }, { storage });
    return { code: 0, out: written };
  }

  throw new UsageError(`unknown verb '${verb ?? ""}'`);
}

if (
  typeof module !== "undefined" && require.main === module &&
  /^work-loop\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")
) {
  try {
    const { code, out } = runWorkLoop(process.argv.slice(2));
    process.stdout.write(JSON.stringify(out) + "\n");
    process.exit(code);
  } catch (err) {
    const usage = err instanceof UsageError;
    process.stderr.write(`[work-loop] ${usage ? "ERROR" : "FATAL"}: ${(err as Error).message}\n${usage ? USAGE : ""}`);
    process.exit(1);
  }
}
