/**
 * Retrieval evidence for the knowledge MCP tools: two native kernel handlers.
 *
 *   PreToolUse   allocate a Guild retrieval id, write the immutable call binding
 *                (root, run, task, worker, session at this moment) and patch
 *                `retrieval_id` into the tool input, so server and binding share it.
 *   PostToolUse  a prompt to finish now: take the run lock and finalize.
 *
 * Neither is required for a record: a binding plus the server's envelope is
 * enough, and the sweep and the run close finish what the post-tool event missed.
 * A host that cannot apply the patch gives the server no id; its envelope stays
 * unattributed and counts for no acceptance.
 */


import type * as knowledge from "../../domains/knowledge";
import { isWorkerProcess, resolveCurrentRun } from "../../domains/lifecycle";
import { createGuildStorage, LAYOUT_3_ACTIVATION, layout3Active, type LayoutActivation } from "../../domains/state";
import type { Handler, HandlerResult, HookInput } from "./kernel";

/** Every spelling a host gives the knowledge server: the .mcp.json key and the Claude plugin form. */
export const KNOWLEDGE_SERVER_SPELLINGS = Object.freeze(["guild-knowledge", "plugin_guild_guild-knowledge"] as const);

/** Knowledge tools whose calls produce retrieval evidence (the wiki_search alias included). */
export const KNOWLEDGE_EVIDENCE_TOOLS = Object.freeze(["knowledge_query", "knowledge_get", "knowledge_neighbors", "wiki_search"] as const);

/** Host tool names, `mcp__<server>__<tool>`, for every spelling. */
export const KNOWLEDGE_EVIDENCE_TOOL_NAMES: readonly string[] = Object.freeze(
  KNOWLEDGE_SERVER_SPELLINGS.flatMap((s) => KNOWLEDGE_EVIDENCE_TOOLS.map((t) => `mcp__${s}__${t}`)),
);

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TOOL_MATCHER = KNOWLEDGE_EVIDENCE_TOOL_NAMES.map(escapeRe).join("|");

export type EvidenceHost = "claude" | "copilot";

/** One decoded value and the payload field it came from, per host. */
export interface EvidencePair<T> {
  value: T;
  /** `<host>:<field>`; null value means the host's payload did not carry it. */
  source: string;
}

/** The decode contract the knowledge handlers read: result, call id and worker id as host evidence pairs. */
export interface KnowledgeToolEvent {
  tool: string | null;
  call_id: EvidencePair<string | null>;
  worker_id: EvidencePair<string | null>;
  session_id: EvidencePair<string | null>;
  retrieval_id: EvidencePair<string | null>;
  result: EvidencePair<unknown>;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const RID_RE = /^r-[a-f0-9]{32}$/;

/** Find a `retrieval_id` in a tool result: an object, a JSON text, or MCP content blocks. */
function retrievalIdIn(v: unknown, depth = 0): string | null {
  if (depth > 4 || v === null || v === undefined) return null;
  if (typeof v === "string") {
    const t = v.trim();
    if (!t.startsWith("{") && !t.startsWith("[")) return null;
    try {
      return retrievalIdIn(JSON.parse(t), depth + 1);
    } catch {
      return null;
    }
  }
  if (Array.isArray(v)) {
    for (const x of v) {
      const id = retrievalIdIn(x, depth + 1);
      if (id) return id;
    }
    return null;
  }
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o["retrieval_id"] === "string" && RID_RE.test(o["retrieval_id"])) return o["retrieval_id"];
    for (const k of ["content", "text", "output", "result", "structuredContent"]) {
      const id = retrievalIdIn(o[k], depth + 1);
      if (id) return id;
    }
  }
  return null;
}

/**
 * Decode a knowledge tool event. Claude Code sends `tool_use_id`, `agent_id` (set
 * inside a subagent) and `tool_response`; Copilot sends `tool_use_id` and its
 * result as `tool_result` (decoded to `tool_response` by its adapter) and no worker id.
 */
export function decodeKnowledgeToolEvent(payload: Readonly<Record<string, unknown>>, host: EvidenceHost = "claude"): KnowledgeToolEvent {
  const input = payload["tool_input"];
  const inputObj = input !== null && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const fromInput = str(inputObj["retrieval_id"]);
  const resultField = payload["tool_response"] !== undefined ? "tool_response" : "tool_result";
  const result = payload[resultField];
  const fromResult = fromInput ? null : retrievalIdIn(result);
  return {
    tool: str(payload["tool_name"]),
    call_id: { value: str(payload["tool_use_id"]), source: `${host}:tool_use_id` },
    worker_id: host === "claude" ? { value: str(payload["agent_id"]), source: "claude:agent_id" } : { value: null, source: "copilot:none" },
    session_id: { value: str(payload["session_id"]), source: `${host}:session_id` },
    retrieval_id: fromInput ? { value: fromInput, source: `${host}:tool_input.retrieval_id` } : { value: fromResult, source: `${host}:${resultField}.retrieval_id` },
    result: { value: result ?? null, source: `${host}:${resultField}` },
  };
}

/**
 * The session's current run: the orchestrator's env first, then the run of the
 * session the payload names (never for a worker). No pointer file is read.
 */
export function currentRunFor(root: string, env: NodeJS.ProcessEnv = process.env, payload: Record<string, unknown> = {}): string | null {
  const fromEnv = str(env["GUILD_RUN_ID"]);
  if (fromEnv) return fromEnv;
  const sessionKey = str(payload["session_id"]);
  if (sessionKey === null || isWorkerProcess(env)) return null;
  const host = str(payload["host"]) ?? "claude";
  return resolveCurrentRun(root, { env: {}, session: { host_id: host, session_key: sessionKey } })?.run_id ?? null;
}

function knowledgeApi(): Promise<typeof knowledge> {
  return import("../../domains/knowledge");
}

export interface KnowledgeEvidenceOptions {
  activation?: LayoutActivation;
  env?: NodeJS.ProcessEnv;
  host?: EvidenceHost;
}

/** The PreToolUse handler: bind the call to its run before it runs, and hand the id to the tool. */
export function knowledgeBindingHandler<Ctx extends { root: string }>(opts: KnowledgeEvidenceOptions = {}): Handler<Ctx> {
  return Object.freeze({
    id: "knowledge-call-binding",
    events: Object.freeze(["PreToolUse"] as const),
    matcher: TOOL_MATCHER,
    failMode: "open" as const,
    order: 5,
    patches: KNOWLEDGE_EVIDENCE_TOOL_NAMES,
    async run(input: HookInput, ctx: Ctx): Promise<HandlerResult> {
      if (!layout3Active(ctx.root, opts.activation ?? LAYOUT_3_ACTIVATION)) return { kind: "none" };
      const env = opts.env ?? process.env;
      const ev = decodeKnowledgeToolEvent(input.payload, opts.host);
      if (ev.retrieval_id.value !== null && ev.retrieval_id.source.endsWith("tool_input.retrieval_id")) return { kind: "none" };
      const runId = currentRunFor(ctx.root, env, input.payload);
      if (runId === null) return { kind: "none" };
      const knowledge = await knowledgeApi();
      const storage = createGuildStorage(ctx.root);
      const id = knowledge.allocateRetrievalId();
      knowledge.writeCallBinding(storage, {
        retrieval_id: id,
        root: ctx.root,
        run_id: runId,
        task_id: str(env["GUILD_TASK_ID"]) ?? str(env["GUILD_LANE_ID"]),
        worker_id: ev.worker_id.value ?? str(env["GUILD_TASK_CELL_INSTANCE_ID"]),
        session_id: ev.session_id.value,
      });
      return { kind: "allow", patch: { retrieval_id: id } };
    },
  });
}

/** The PostToolUse handler: finish the record now, under the run lock. */
export function knowledgeFinalizeHandler<Ctx extends { root: string }>(opts: KnowledgeEvidenceOptions = {}): Handler<Ctx> {
  return Object.freeze({
    id: "knowledge-call-finalize",
    events: Object.freeze(["PostToolUse"] as const),
    matcher: TOOL_MATCHER,
    failMode: "open" as const,
    order: 5,
    async run(input: HookInput, ctx: Ctx): Promise<HandlerResult> {
      if (!layout3Active(ctx.root, opts.activation ?? LAYOUT_3_ACTIVATION)) return { kind: "none" };
      const ev = decodeKnowledgeToolEvent(input.payload, opts.host);
      const id = ev.retrieval_id.value;
      if (id === null) return { kind: "none" };
      const knowledge = await knowledgeApi();
      knowledge.finalizeRetrievalLocked(createGuildStorage(ctx.root), id);
      return { kind: "none" };
    },
  });
}

/** The native handlers the kernel registers beside the hooks/handlers.json rows. */
export function knowledgeEvidenceHandlers<Ctx extends { root: string }>(opts: KnowledgeEvidenceOptions = {}): Handler<Ctx>[] {
  return [knowledgeBindingHandler<Ctx>(opts), knowledgeFinalizeHandler<Ctx>(opts)];
}
