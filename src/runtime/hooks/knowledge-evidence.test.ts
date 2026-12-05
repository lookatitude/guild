/**
 * knowledge-evidence.test.ts — the pre-tool handler binds a knowledge call to the
 * run it started in and patches the retrieval id into the tool input; the
 * post-tool handler finishes the record there, however late it runs.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { contentDigest, readRetrievalLedger, sweepRetrievalSpool, writeRetrievalEnvelope } from "../../domains/knowledge";
import { createGuildStorage, type LayoutActivation } from "../../domains/state";
import { encodeClaudeCode } from "./claude-code";
import { decodeCopilot } from "./copilot";
import { dispatch } from "./kernel";
import { decodeKnowledgeToolEvent, knowledgeEvidenceHandlers, KNOWLEDGE_EVIDENCE_TOOL_NAMES } from "./knowledge-evidence";

const RELEASED: LayoutActivation = { layout: 3, released: true };
const RUN_A = "run-20261204-100000-alpha";
const RUN_B = "run-20261204-110000-bravo";
const TOOL = "mcp__plugin_guild_guild-knowledge__knowledge_query";

let base: string;
let root: string;
const savedCache = process.env["GUILD_CACHE_HOME"];

beforeEach(() => {
  delete handlerEnv["GUILD_RUN_ID"];
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-kev-")));
  root = path.join(base, "proj");
  fs.mkdirSync(path.join(root, ".git"), { recursive: true });
  for (const r of [RUN_A, RUN_B]) fs.mkdirSync(path.join(root, ".guild", "runs", r), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nlevel: project\n");
  fs.writeFileSync(path.join(root, ".guild", "storage-layout.json"), JSON.stringify({ storage_layout_version: 3 }));
  process.env["GUILD_CACHE_HOME"] = path.join(base, "cache");
});

afterEach(() => {
  if (savedCache === undefined) delete process.env["GUILD_CACHE_HOME"];
  else process.env["GUILD_CACHE_HOME"] = savedCache;
  fs.rmSync(base, { recursive: true, force: true });
});

/** The orchestrator's binding the handlers see; no pointer file is read. */
const handlerEnv: NodeJS.ProcessEnv = { PATH: process.env["PATH"] ?? "" };
const setCurrent = (run: string): void => {
  handlerEnv["GUILD_RUN_ID"] = run;
};
const records = (run: string) => readRetrievalLedger(path.join(root, ".guild", "runs", run)).records;
const storage = () => createGuildStorage(root, { activeRoot: root });

async function fire(event: "PreToolUse" | "PostToolUse", payload: Record<string, unknown>, activation: LayoutActivation = RELEASED) {
  return dispatch({
    eventName: event,
    raw: JSON.stringify(payload),
    handlers: knowledgeEvidenceHandlers<{ root: string }>({ activation, env: handlerEnv }),
    decode: (t) => JSON.parse(t) as Record<string, unknown>,
    buildContext: () => ({ root }),
    warn: () => {},
  });
}

/** The pre-tool event; returns the input the host hands the server (patched when it can apply a patch). */
async function pre(callId: string, session = "sess-1", agent?: string): Promise<Record<string, unknown>> {
  const input = { query: "how do we publish", cwd: root };
  const out = await fire("PreToolUse", { tool_name: TOOL, tool_input: input, tool_use_id: callId, session_id: session, ...(agent ? { agent_id: agent } : {}), cwd: root });
  expect(out.merged.kind).toBe("allow");
  const encoded = encodeClaudeCode("PreToolUse", out.merged, input);
  return (JSON.parse(encoded.stdout) as { hookSpecificOutput: { updatedInput: Record<string, unknown> } }).hookSpecificOutput.updatedInput;
}

/** The server's half: one envelope under the id it was given (or its own). */
function serve(input: Record<string, unknown>): string {
  return writeRetrievalEnvelope({
    storage: storage(),
    retrieval_id: typeof input["retrieval_id"] === "string" ? (input["retrieval_id"] as string) : null,
    query: String(input["query"]),
    items: [{ ref: "wiki:decisions/a.md", content_sha256: contentDigest("a") }],
    sources: [{ kind: "local_snapshot", snapshot_key: "k" }],
    mode: "knowledge_query",
  });
}

describe("knowledge call binding", () => {
  it("is registered to patch every spelling of the knowledge tools, and only adds retrieval_id", async () => {
    expect(KNOWLEDGE_EVIDENCE_TOOL_NAMES).toContain(TOOL);
    expect(KNOWLEDGE_EVIDENCE_TOOL_NAMES).toContain("mcp__guild-knowledge__wiki_search");
    setCurrent(RUN_A);
    const patched = await pre("toolu_1");
    expect(Object.keys(patched).sort()).toEqual(["cwd", "query", "retrieval_id"]);
    expect(patched["retrieval_id"]).toMatch(/^r-[a-f0-9]{32}$/);
  });

  it("does nothing on a root where layout 3 is not active", async () => {
    setCurrent(RUN_A);
    const out = await fire("PreToolUse", { tool_name: TOOL, tool_input: { query: "x" } }, { layout: 3, released: false });
    expect(out.merged.kind).toBe("none");
  });

  it("a session that moves to another run before its delayed post-tool handler runs: the record goes to the run the query started in", async () => {
    setCurrent(RUN_A);
    const input = await pre("toolu_1", "sess-1", "agent-7");
    const id = serve(input);
    setCurrent(RUN_B);
    await fire("PostToolUse", { tool_name: TOOL, tool_input: input, tool_response: [{ type: "text", text: JSON.stringify({ retrieval_id: id }) }] });
    expect(records(RUN_A).map((r) => r.query_id)).toEqual([id]);
    expect(records(RUN_B)).toEqual([]);
    const attribution = JSON.parse(fs.readFileSync(path.join(root, ".guild", "runs", RUN_A, "knowledge", "retrieval-attribution", `${id}.json`), "utf8"));
    expect(attribution.worker_id).toBe("agent-7");
  });

  it("two sessions whose hosts reuse the same call id get distinct retrieval ids and separate records", async () => {
    setCurrent(RUN_A);
    const a = await pre("toolu_SAME", "sess-a");
    setCurrent(RUN_B);
    const b = await pre("toolu_SAME", "sess-b");
    expect(a["retrieval_id"]).not.toBe(b["retrieval_id"]);
    serve(a);
    serve(b);
    sweepRetrievalSpool(storage());
    expect(records(RUN_A).map((r) => r.query_id)).toEqual([a["retrieval_id"] as string]);
    expect(records(RUN_B).map((r) => r.query_id)).toEqual([b["retrieval_id"] as string]);
  });

  it("a host that applies the patch: attributed with no post-tool event; one that cannot: unattributed", async () => {
    setCurrent(RUN_A);
    const patched = await pre("toolu_1");
    const attributed = serve(patched);
    await pre("toolu_2"); // the host drops the patch: the server sees the original input
    const dropped = serve({ query: "how do we publish" });
    const swept = sweepRetrievalSpool(storage());
    expect(records(RUN_A).map((r) => r.query_id)).toEqual([attributed]);
    expect(swept.unattributed.map((e) => e.retrieval_id)).toEqual([dropped]);
  });
});

describe("decode contract", () => {
  it("Claude Code: call id, worker id and result from their own fields", () => {
    const ev = decodeKnowledgeToolEvent({ tool_name: TOOL, tool_use_id: "toolu_9", agent_id: "a-1", session_id: "s", tool_input: {}, tool_response: { content: [{ type: "text", text: '{"retrieval_id":"r-0123456789abcdef0123456789abcdef"}' }] } });
    expect(ev.call_id).toEqual({ value: "toolu_9", source: "claude:tool_use_id" });
    expect(ev.worker_id).toEqual({ value: "a-1", source: "claude:agent_id" });
    expect(ev.retrieval_id).toEqual({ value: "r-0123456789abcdef0123456789abcdef", source: "claude:tool_response.retrieval_id" });
  });

  it("Copilot: the result arrives as tool_result and there is no worker id", () => {
    const raw = JSON.stringify({ hook_event_name: "PostToolUse", session_id: "s", tool_use_id: "call_1", tool_name: TOOL, tool_input: { retrieval_id: "r-0123456789abcdef0123456789abcdef" }, tool_result: { result_type: "success", text_result_for_llm: "{}" } });
    const ev = decodeKnowledgeToolEvent(decodeCopilot(raw).payload, "copilot");
    expect(ev.call_id).toEqual({ value: "call_1", source: "copilot:tool_use_id" });
    expect(ev.worker_id.value).toBeNull();
    expect(ev.retrieval_id.source).toBe("copilot:tool_input.retrieval_id");
    expect(ev.result.source).toBe("copilot:tool_response");
  });
});
