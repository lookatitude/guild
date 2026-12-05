#!/usr/bin/env node
/**
 * guild knowledge — the knowledge store from the shell (3.4.0 Knowledge core).
 *
 *   guild knowledge query <text> [--limit <n>] [--candidates] [--workspace] [--child <name>]
 *   guild knowledge get <id>
 *   guild knowledge neighbors <id>
 *   guild knowledge propose --title <t> (--body <text> | --body-file <path>) [--kind <k>]
 *   guild knowledge status
 *   guild knowledge sweep
 *   guild knowledge embed            embed chunks with no vector for the configured model
 *   guild knowledge merge            merge the model's segments and reclaim replaced ones
 *   guild knowledge publish [--default-branch <b>]
 *                                    CI only: publish this clean default-branch checkout to the team store
 *   guild knowledge remote-init [--user <role>]
 *                                    create the team store's service schema and roles (administrator)
 *
 * Output is JSON on stdout. Exit codes: 0 ok, 1 not found, 2 usage, 3 refused.
 *
 * Run through `guild knowledge`, the dispatcher's admitCommand hands this process
 * its authority: a session token becomes GUILD_RUN_ID / GUILD_RUN_BINDING_REF /
 * GUILD_RUN_ROOT, a worker's live assignment GUILD_ASSIGNMENT_PATH (its
 * --assignment flag stays in the arguments and is read past here). A query, get
 * or neighbors call then records its retrieval through that authority before it
 * prints; one with no authority records nothing.
 */

import * as fs from "node:fs";

import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";
import {
  configuredEmbeddingModelId,
  createKnowledgeStore,
  createLocalStore,
  createRemoteStore,
  publishRepo,
  mergeIfNeeded,
  queryWithWorkspaceScope,
  runEmbeddingJob,
  runMergeJob,
  queryWorkspaceSync,
  retrievalSpoolStatus,
  storeHitPath,
  sweepRetrievalSpool,
  type KnowledgeItemKind,
} from "../../domains/knowledge";
import { recordRetrievalForCaller } from "../../domains/dispatch";
import { createGuildStorage, discoverGuild, layout3Active, layout3InactiveReason, LAYOUT_3_ACTIVATION, type LayoutActivation } from "../../domains/state";
import { readRemoteStorePolicy } from "../../domains/config";

export interface KnowledgeCliDeps {
  cwd?: string;
  activation?: LayoutActivation;
  stdout?: (s: string) => void;
  stderr?: (s: string) => void;
  /** The authority admitCommand handed this process (default: process.env). */
  env?: NodeJS.ProcessEnv;
  /** The layout bootstrap (KTD23); tests on a layout 3 fixture pass a no-op. */
  ensureLayout?: (cwd: string, opts: { detectOnly: boolean }) => void;
  /** The egress gate's transport for embedding calls (tests). */
  egressFetch?: import("../../domains/security").EgressFetch;
  /** The team store gate's transport (tests). */
  remoteFetch?: import("../../domains/security").EgressFetch;
}

const USAGE =
  "usage: guild knowledge query <text> [--limit <n>] [--candidates] [--workspace] [--child <name>] | get <id> | neighbors <id> | propose --title <t> (--body <text> | --body-file <path>) [--kind <k>] | status | sweep | embed | merge | publish [--default-branch <b>] | remote-init [--user <role>]   [--cwd <dir>]\n";

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
}

function bool(args: string[], name: string): boolean {
  const i = args.indexOf(name);
  if (i === -1) return false;
  args.splice(i, 1);
  return true;
}

export function knowledgeMain(argv: readonly string[], deps: KnowledgeCliDeps = {}): number {
  const out = deps.stdout ?? ((s: string) => void process.stdout.write(s));
  const err = deps.stderr ?? ((s: string) => void process.stderr.write(s));
  const args = [...argv];
  const cwdArg = flag(args, "--cwd") ?? deps.cwd ?? process.cwd();
  const limit = flag(args, "--limit");
  const child = flag(args, "--child");
  const title = flag(args, "--title");
  const body = flag(args, "--body");
  const bodyFile = flag(args, "--body-file");
  const kind = flag(args, "--kind");
  const candidates = bool(args, "--candidates");
  const workspace = bool(args, "--workspace");
  flag(args, "--assignment"); // admitted by the dispatcher; the authority is GUILD_ASSIGNMENT_PATH
  const [verb, ...rest] = args;
  const activation = deps.activation ?? LAYOUT_3_ACTIVATION;
  if (verb === undefined || verb === "help" || verb === "--help") {
    out(USAGE);
    return verb === undefined ? 2 : 0;
  }
  try {
    (deps.ensureLayout ?? ((dir, o) => void ensureStorageLayout(dir, o)))(cwdArg, { detectOnly: verb !== "propose" && verb !== "sweep" });
  } catch (e) {
    err(`guild knowledge: ${e instanceof Error ? e.message : String(e)}\n`);
    return 3;
  }
  const root = discoverGuild(cwdArg)?.activeRoot ?? cwdArg;
  if (!layout3Active(root, activation)) {
    err(`guild knowledge: ${layout3InactiveReason(root, activation)}\n`);
    return 3;
  }
  const json = (v: unknown): number => (out(JSON.stringify(v, null, 2) + "\n"), 0);
  const env = deps.env ?? process.env;
  /** Record a retrieval through the caller's authority, then print. A refused record prints nothing. */
  const recorded = (query: string, results: string[], v: unknown): number => {
    const r = recordRetrievalForCaller(env, { query, results });
    if (r.ok === false && r.reason !== "no_authority") return (err(`guild knowledge: retrieval not recorded (${r.reason})\n`), 3);
    return json(v);
  };
  try {
    switch (verb) {
      case "query": {
        const text = rest.join(" ").trim();
        if (text === "") return (err(USAGE), 2);
        const n = limit !== undefined ? Number(limit) : 10;
        if (!Number.isInteger(n) || n < 1) return (err("guild knowledge: --limit must be a positive integer\n"), 2);
        const q = { text, limit: n, include_candidates: candidates };
        const res = workspace
          ? queryWithWorkspaceScope(root, q, { activation, ...(child ? { scope: child } : {}) })
          : child
            ? queryWorkspaceSync(root, q, { activation, scope: child })
            : createLocalStore({ root, activation }).querySync(q);
        const hits = res.hits.map((h) => ({ ...h, path: storeHitPath(h) }));
        return recorded(text, hits.map((h) => h.path), { ...res, hits });
      }
      case "get": {
        if (!rest[0]) return (err(USAGE), 2);
        const item = createLocalStore({ root, activation }).getSync(rest[0]);
        if (!item) return (err(`guild knowledge: no item ${rest[0]}\n`), 1);
        const { frontmatter_text: _fm, ...shown } = item;
        return recorded(rest[0], [item.id], shown);
      }
      case "neighbors": {
        if (!rest[0]) return (err(USAGE), 2);
        const items = createLocalStore({ root, activation }).neighborsSync(rest[0]).map((i) => ({ id: i.id, kind: i.kind, channel: i.channel, status: i.status, title: i.title, source_path: i.source_path }));
        return recorded(rest[0], items.map((i) => i.id), { items });
      }
      case "propose": {
        const text = bodyFile !== undefined ? fs.readFileSync(bodyFile, "utf8") : body;
        if (!title || text === undefined) return (err(USAGE), 2);
        return json(createLocalStore({ root, activation }).proposeSync({ title, body: text, ...(kind ? { kind: kind as KnowledgeItemKind } : {}) }));
      }
      case "status":
        return json({ ...createLocalStore({ root, activation }).statusSync(), spool: retrievalSpoolStatus(createGuildStorage(root)) });
      case "sweep":
        return json(sweepRetrievalSpool(createGuildStorage(root)));
      default:
        err(USAGE);
        return 2;
    }
  } catch (e) {
    err(`guild knowledge: ${e instanceof Error ? e.message : String(e)}\n`);
    return 3;
  }
}

/**
 * The CLI entry. `embed` and `merge` are async jobs, and a project `query`
 * takes the store's async path so `recall.backend: hybrid` can embed the query;
 * every other verb is the synchronous form above.
 */
export async function knowledgeMainAsync(argv: readonly string[], deps: KnowledgeCliDeps = {}): Promise<number> {
  const args = [...argv];
  const verb = args.find((a, i) => !a.startsWith("--") && !(i > 0 && ["--cwd", "--limit", "--child", "--title", "--body", "--body-file", "--kind", "--assignment", "--default-branch", "--user"].includes(args[i - 1]!)));
  const asyncQuery = verb === "query" && !args.includes("--workspace") && !args.includes("--child");
  if (verb !== "embed" && verb !== "merge" && verb !== "publish" && verb !== "remote-init" && !asyncQuery) return knowledgeMain(argv, deps);
  const out = deps.stdout ?? ((s: string) => void process.stdout.write(s));
  const err = deps.stderr ?? ((s: string) => void process.stderr.write(s));
  const cwdArg = flag(args, "--cwd") ?? deps.cwd ?? process.cwd();
  const limit = flag(args, "--limit");
  flag(args, "--assignment");
  const candidates = bool(args, "--candidates");
  const defaultBranch = flag(args, "--default-branch");
  const user = flag(args, "--user");
  const activation = deps.activation ?? LAYOUT_3_ACTIVATION;
  try {
    (deps.ensureLayout ?? ((dir, o) => void ensureStorageLayout(dir, o)))(cwdArg, { detectOnly: true });
  } catch (e) {
    err(`guild knowledge: ${e instanceof Error ? e.message : String(e)}\n`);
    return 3;
  }
  const root = discoverGuild(cwdArg)?.activeRoot ?? cwdArg;
  if (!layout3Active(root, activation)) {
    err(`guild knowledge: ${layout3InactiveReason(root, activation)}\n`);
    return 3;
  }
  const json = (v: unknown): number => (out(JSON.stringify(v, null, 2) + "\n"), 0);
  const storeOpts = { root, activation, ...(deps.egressFetch ? { egressFetch: deps.egressFetch } : {}), ...(deps.remoteFetch ? { remoteFetch: deps.remoteFetch } : {}), ...(deps.env ? { env: deps.env } : {}) };
  try {
    if (verb === "query") {
      const text = args.slice(args.indexOf("query") + 1).join(" ").trim();
      if (text === "") return (err(USAGE), 2);
      const n = limit !== undefined ? Number(limit) : 10;
      if (!Number.isInteger(n) || n < 1) return (err("guild knowledge: --limit must be a positive integer\n"), 2);
      const res = await createKnowledgeStore(storeOpts).query({ text, limit: n, include_candidates: candidates });
      const hits = res.hits.map((h) => ({ ...h, path: storeHitPath(h) }));
      const r = recordRetrievalForCaller(deps.env ?? process.env, { query: text, results: hits.map((h) => h.path) });
      if (r.ok === false && r.reason !== "no_authority") return (err(`guild knowledge: retrieval not recorded (${r.reason})\n`), 3);
      return json({ ...res, hits });
    }
    if (verb === "publish") {
      return json(
        await publishRepo({
          root,
          ...(defaultBranch ? { defaultBranch } : {}),
          ...(deps.env ? { env: deps.env } : {}),
          ...(deps.remoteFetch ? { storeFetch: deps.remoteFetch } : {}),
          ...(deps.egressFetch ? { embedFetch: deps.egressFetch } : {}),
        }),
      );
    }
    if (verb === "remote-init") {
      const store = createRemoteStore({ policy: readRemoteStorePolicy(root), ...(user ? { user } : {}), ...(deps.env ? { env: deps.env } : {}), ...(deps.remoteFetch ? { fetch: deps.remoteFetch } : {}) });
      if (!store) return (err("guild knowledge: no team store configured (remote_store.provider is none)\n"), 3);
      await store.ensureSchema();
      return json({ store_id: store.store_id, schema: "ready" });
    }
    if (verb === "merge") {
      const model = configuredEmbeddingModelId(root);
      if (!model) return (err("guild knowledge: no embedding model configured (embeddings.provider / embeddings.model)\n"), 3);
      return json({ model, ...runMergeJob(createGuildStorage(root), model) });
    }
    const store = createLocalStore(storeOpts);
    const { embedder, reason } = store.embedder();
    if (!embedder) return (err(`guild knowledge: ${reason}\n`), 3);
    const res = await runEmbeddingJob({ store, embedder });
    if (res.status === "blocked") {
      out(JSON.stringify(res, null, 2) + "\n");
      return 3;
    }
    if (!res.compaction) mergeIfNeeded(store.storage, embedder.id);
    return json(res);
  } catch (e) {
    err(`guild knowledge: ${e instanceof Error ? e.message : String(e)}\n`);
    return 3;
  }
}

if (require.main === module && /^knowledge\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  void knowledgeMainAsync(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
