/**
 * The guild-knowledge MCP tools over the knowledge store (layout 3 roots).
 *
 * knowledge_query | knowledge_get | knowledge_neighbors | knowledge_propose |
 * knowledge_status. The old wiki_search and wiki_get names answer through the
 * same handlers on an active root. Retrieval evidence goes through the spool:
 * the server writes an unbound envelope under the retrieval id the pre-tool
 * handler patched in (or a fresh one) and returns that id; with a `session`
 * argument, for a host with no post-tool event, the server also binds and
 * finalizes the record itself.
 */

import { z, type McpServer } from "../sdk";

import {
  contentDigest,
  createKnowledgeStore,
  createLocalStore,
  finalizeWithSessionBinding,
  KnowledgeStoreInactiveError,
  queryWithWorkspaceScope,
  queryWorkspaceSync,
  recallQueryKey,
  retrievalSpoolStatus,
  storeHitPath,
  writeRetrievalEnvelope,
  type KnowledgeResult,
} from "../../../domains/knowledge";
import { createIdleMerger, type IdleMerger } from "./idle-merge";
import { createGuildStorage, LAYOUT_3_ACTIVATION, layout3Active, layout3InactiveReason, type LayoutActivation } from "../../../domains/state";
import { GUILD_DIR_NAME } from "../../../domains/state";

const RUN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const ATTR_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export interface KnowledgeToolOptions {
  /** Resolves the project root a call is for (the `cwd` argument, the env, or the launch cwd). */
  resolveRoot: (cwd?: string) => string;
  /** The run a call records under: the named run, else the root's bound run. */
  resolveRun: (root: string, runId?: string) => { runId: string } | null;
  activation?: LayoutActivation;
  cwdDescription: string;
  /** The idle merge the server runs after knowledge calls (default: a real one). */
  idleMerger?: IdleMerger;
}

type ToolResult = { content: Array<{ type: "text"; text: string }>; isError?: boolean };
const json = (v: unknown): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(v, null, 2) }] });
const fail = (m: string): ToolResult => ({ content: [{ type: "text", text: m }], isError: true });

/** True when this root's knowledge tools answer from the store. */
export function knowledgeToolsActive(root: string, activation: LayoutActivation = LAYOUT_3_ACTIVATION): boolean {
  return layout3Active(root, activation);
}

function guarded(root: string, activation: LayoutActivation, fn: () => ToolResult): ToolResult {
  if (!layout3Active(root, activation)) return fail(`knowledge store unavailable: ${layout3InactiveReason(root, activation)}`);
  try {
    return fn();
  } catch (err) {
    if (err instanceof KnowledgeStoreInactiveError) return fail(err.message);
    return fail((err as Error).message);
  }
}

async function guardedAsync(root: string, activation: LayoutActivation, fn: () => Promise<ToolResult>): Promise<ToolResult> {
  if (!layout3Active(root, activation)) return fail(`knowledge store unavailable: ${layout3InactiveReason(root, activation)}`);
  try {
    return await fn();
  } catch (err) {
    return fail((err as Error).message);
  }
}

export interface EvidenceArgs {
  retrieval_id?: string;
  session?: string;
  run_id?: string;
  task_id?: string;
}

/** Write the envelope for an answered call and, with a session argument, finish its record. */
export function recordKnowledgeEvidence(
  root: string,
  query: string,
  res: KnowledgeResult,
  mode: string,
  args: EvidenceArgs,
  resolveRun: KnowledgeToolOptions["resolveRun"],
): { retrieval_id: string; recorded: boolean } {
  const storage = createGuildStorage(root);
  const id = writeRetrievalEnvelope({
    storage,
    retrieval_id: args.retrieval_id ?? null,
    query,
    items: res.hits.map((h) => ({ ref: h.id, content_sha256: contentDigest(h.text) })),
    sources: res.sources.map((s) => ({ ...s })),
    mode,
    query_key: recallQueryKey(root),
  });
  if (!args.session || !ATTR_RE.test(args.session)) return { retrieval_id: id, recorded: false };
  const run = resolveRun(root, args.run_id);
  if (!run) return { retrieval_id: id, recorded: false };
  const done = finalizeWithSessionBinding(storage, {
    retrieval_id: id,
    root,
    run_id: run.runId,
    task_id: args.task_id && ATTR_RE.test(args.task_id) ? args.task_id : null,
    worker_id: null,
    session_id: args.session,
  });
  return { retrieval_id: id, recorded: done.status === "written" };
}

function shapeHits(res: KnowledgeResult) {
  return res.hits.map((h) => ({
    id: h.id,
    path: storeHitPath(h),
    kind: h.kind,
    channel: h.channel,
    status: h.status,
    title: h.title,
    text: h.text,
    score: h.score,
    trust_tier: h.trust_tier,
    quarantined: h.quarantined,
    unapproved: h.unapproved,
    freshness: h.freshness,
    ...(h.retrieved_by ? { retrieved_by: h.retrieved_by } : {}),
    ...(h.via ? { via: h.via } : {}),
    ...(h.root_label ? { root: h.root_label } : {}),
    ...(h.remote ? { remote: h.remote } : {}),
  }));
}

const evidenceSchema = {
  retrieval_id: z.string().optional().describe("Set by Guild's pre-tool hook; leave unset"),
  session: z.string().optional().describe("Session id, for hosts with no post-tool event: the server writes the record itself"),
  run_id: z.string().regex(RUN_ID_RE).optional().describe("Run to record under; defaults to the bound run"),
  task_id: z.string().optional().describe("Task to attribute the record to"),
};

/**
 * The one query handler: knowledge_query, and wiki_search on an active root.
 * A project query goes through the store's async path, so `recall.backend:
 * hybrid` fuses vector candidates when an embedder and consent exist.
 */
export async function knowledgeQuery(
  root: string,
  args: { query: string; limit?: number; include_candidates?: boolean; scope?: "project" | "workspace"; child?: string; category?: string } & EvidenceArgs,
  opts: Pick<KnowledgeToolOptions, "activation" | "resolveRun">,
  mode = "knowledge_query",
): Promise<ToolResult> {
  const activation = opts.activation ?? LAYOUT_3_ACTIVATION;
  return guardedAsync(root, activation, async () => {
    const q = { text: args.query, limit: args.category ? Math.max((args.limit ?? 20) * 4, 40) : args.limit ?? 20, include_candidates: args.include_candidates === true };
    const wsOpts = { activation, ...(args.child ? { scope: args.child } : {}) };
    let res: KnowledgeResult = args.scope === "workspace"
      ? queryWithWorkspaceScope(root, q, wsOpts)
      : args.child
        ? queryWorkspaceSync(root, q, wsOpts)
        : await createKnowledgeStore({ root, activation }).query(q);
    if (args.category) {
      const prefix = `wiki:${args.category}/`;
      res = { ...res, hits: res.hits.filter((h) => h.id.startsWith(prefix)).slice(0, args.limit ?? 20) };
    }
    const ev = recordKnowledgeEvidence(root, args.query, res, mode, args, opts.resolveRun);
    return json({
      results: shapeHits(res),
      total: res.hits.length,
      snapshot_key: res.snapshot_key,
      verified: res.verified,
      cache_age_s: res.cache_age_s,
      recall_directive: res.directive,
      backend: res.backend ?? "bm25",
      degraded_reason: res.degraded_reason ?? null,
      sources: res.sources,
      retrieval_id: ev.retrieval_id,
      recorded: ev.recorded,
    });
  });
}

/** The one get handler: knowledge_get, and wiki_get on an active root. */
export function knowledgeGet(root: string, id: string, args: EvidenceArgs, opts: Pick<KnowledgeToolOptions, "activation" | "resolveRun">): ToolResult {
  const activation = opts.activation ?? LAYOUT_3_ACTIVATION;
  return guarded(root, activation, () => {
    const store = createLocalStore({ root, activation });
    const got = store.getSync(id);
    if (!got) return fail(`Item not found: ${id}`);
    const st = createGuildStorage(root);
    const rid = writeRetrievalEnvelope({
      storage: st,
      retrieval_id: args.retrieval_id ?? null,
      query: id,
      items: [{ ref: got.id, content_sha256: contentDigest(got.text) }],
      sources: [],
      mode: "knowledge_get",
      query_key: recallQueryKey(root),
    });
    const path = got.channel === "wiki" ? `${got.id.slice("wiki:".length)}.md` : got.id;
    const { frontmatter_text: _fm, ...rest } = got;
    return json({ ...rest, path, retrieval_id: rid });
  });
}

export function registerKnowledgeTools(server: McpServer, opts: KnowledgeToolOptions): void {
  const activation = opts.activation ?? LAYOUT_3_ACTIVATION;
  const cwd = z.string().optional().describe(opts.cwdDescription);
  const idle = opts.idleMerger ?? createIdleMerger();
  const rootOf = (c?: string): string => {
    const root = opts.resolveRoot(c);
    if (layout3Active(root, activation)) idle.touch(root);
    return root;
  };

  server.registerTool(
    "knowledge_query",
    {
      title: "Search Guild knowledge",
      description:
        "Ranked search over the knowledge store: wiki pages, graph rows, memory summaries and lessons. " +
        "Text is D-RECALL protected. Candidates are returned only with include_candidates, labelled unapproved and ranked last. " +
        "scope=workspace also searches the workspace and its other projects; child limits a workspace query to one project.",
      inputSchema: {
        query: z.string().min(1),
        limit: z.number().int().min(1).max(200).optional(),
        include_candidates: z.boolean().optional(),
        scope: z.enum(["project", "workspace"]).optional(),
        child: z.string().optional(),
        cwd,
        ...evidenceSchema,
      },
    },
    async (a) => knowledgeQuery(rootOf(a.cwd), a, { activation, resolveRun: opts.resolveRun }),
  );

  server.registerTool(
    "knowledge_get",
    {
      title: "Read one knowledge item",
      description: "Return one item by id (e.g. wiki:decisions/foo, memory:lessons/bar, graph:<node>) with its protected text.",
      inputSchema: { id: z.string().min(1), cwd, ...evidenceSchema },
    },
    async (a) => knowledgeGet(rootOf(a.cwd), a.id, a, { activation, resolveRun: opts.resolveRun }),
  );

  server.registerTool(
    "knowledge_neighbors",
    {
      title: "Items linked to an item",
      description: "Return the items joined to an item by an untombstoned edge (supersedes, cites, links from the edge document).",
      inputSchema: { id: z.string().min(1), cwd, ...evidenceSchema },
    },
    async (a) => {
      const root = rootOf(a.cwd);
      return guarded(root, activation, () => {
        const items = createLocalStore({ root, activation }).neighborsSync(a.id);
        const st = createGuildStorage(root);
        const id = writeRetrievalEnvelope({
          storage: st,
          retrieval_id: a.retrieval_id ?? null,
          query: a.id,
          items: items.map((i) => ({ ref: i.id, content_sha256: contentDigest(i.title) })),
          sources: [],
          mode: "knowledge_neighbors",
          query_key: recallQueryKey(root),
        });
        return json({ items: items.map((i) => ({ id: i.id, kind: i.kind, channel: i.channel, status: i.status, title: i.title, source_path: i.source_path })), retrieval_id: id });
      });
    },
  );

  server.registerTool(
    "knowledge_propose",
    {
      title: "Propose knowledge",
      description: `Write a candidate under ${GUILD_DIR_NAME}/knowledge/candidates/. It is found at once with include_candidates and never by a default query; a person promotes it.`,
      inputSchema: {
        title: z.string().min(1),
        body: z.string().min(1),
        kind: z.enum(["rule", "decision", "concept", "entity", "context", "pattern", "research", "glossary", "source", "lesson", "page"]).optional(),
        applies_to: z.array(z.string()).optional(),
        supersedes: z.array(z.string()).optional(),
        cwd,
      },
    },
    async (a) => {
      const root = rootOf(a.cwd);
      return guarded(root, activation, () =>
        json(createLocalStore({ root, activation }).proposeSync({
          title: a.title,
          body: a.body,
          ...(a.kind ? { kind: a.kind } : {}),
          ...(a.applies_to ? { applies_to: a.applies_to } : {}),
          ...(a.supersedes ? { supersedes: a.supersedes } : {}),
        })));
    },
  );

  server.registerTool(
    "knowledge_status",
    {
      title: "Knowledge store status",
      description: "The current snapshot, whether it is out of date, and the retrieval spool: pending, unattributed and lost evidence.",
      inputSchema: { cwd },
    },
    async (a) => {
      const root = rootOf(a.cwd);
      return guarded(root, activation, () =>
        json({ ...createLocalStore({ root, activation }).statusSync(), spool: retrievalSpoolStatus(createGuildStorage(root)) }));
    },
  );
}
