/**
 * The CI publisher: publishes one repo's knowledge to the team store from a
 * clean checkout of the default branch, never from a developer's working tree.
 *
 * A job writes the complete item set for its commit under a new generation,
 * unchanged items included: chunks whose content hash is in the previous
 * generation are copied from it with their vectors (none recomputed), the rest
 * are embedded. Then it switches the head with a compare-and-swap naming the
 * generation it started from, and removes generations that can no longer be
 * read. A job whose commit is not a descendant of the published one is
 * rejected, so a delayed job for an older commit cannot replace a newer publish.
 *
 * Nothing leaves before the egress gates allow it: the store's destination must
 * be consented, and so must the embedding endpoint when one is configured;
 * items above `remote_store.max_sensitivity` are not uploaded.
 */

import * as crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";

import { readRemoteStorePolicy, validRemoteStorePolicy, type RemoteStorePolicy } from "../../config";
import { EgressConsentError, sensitivityRank, type EgressFetch } from "../../security";
import { createGuildStorage } from "../../state";
import { resolveEmbedder, type Embedder } from "../embed/embedder";
import { createRemoteStore } from "./remote-factory";
import { REMOTE_INDEX_SCHEMA, remoteKey, type GenerationMeta, type RemoteChunkRow, type RemoteEdgeRow, type RemoteHead, type RemoteItemRow, type RemoteStore } from "./remote-store";
import { computeEligibility, readSources } from "../index/store-snapshot";
import { CHUNKER_VERSION, knowledgeSources } from "../sources/store-sources";

export class RemotePublishRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RemotePublishRefusedError";
  }
}

export interface PublishFaults {
  /** After the new generation is written, before the head switch. */
  beforeSwitch?: () => Promise<void> | void;
  /** After the head switch, before the sweep. */
  afterSwitch?: () => Promise<void> | void;
}

export interface PublishOptions {
  /** The checkout to publish. */
  root: string;
  policy?: RemoteStorePolicy;
  /** A store built by the caller; default: from the policy. */
  store?: RemoteStore;
  /** The embedder; null for none; default: the root's embeddings settings. */
  embedder?: Embedder | null;
  /** Default branch; default: origin's HEAD, then main. */
  defaultBranch?: string;
  env?: NodeJS.ProcessEnv;
  /** Transports for the store's and the embedder's gates (tests). */
  storeFetch?: EgressFetch;
  embedFetch?: EgressFetch;
  faults?: PublishFaults;
}

export interface PublishResult {
  repo_id: string;
  store_id: string;
  commit: string;
  generation: number;
  previous: { generation: number; commit: string } | null;
  items: number;
  chunks: number;
  /** Chunks copied with their vectors from the previous generation. */
  copied: number;
  /** Chunks embedded by this job. */
  embedded: number;
  /** Items not uploaded because of their sensitivity. */
  withheld: string[];
  removed_generations: number[];
}

function git(root: string, args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function gitOk(root: string, args: string[]): number {
  return spawnSync("git", args, { cwd: root, stdio: "ignore" }).status ?? -1;
}

/** host/path of a remote URL, lower-cased, without credentials, scheme or `.git`. */
export function normalizeOriginUrl(url: string): string {
  let s = url.trim();
  const scp = /^(?:[^@/]+@)?([^:/]+):(?!\/)(.+)$/.exec(s);
  if (scp && !/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `ssh://${scp[1]}/${scp[2]}`;
  let host = "";
  let p = s;
  try {
    const u = new URL(s);
    host = u.hostname;
    p = u.pathname;
  } catch {
    /* a local path */
  }
  return `${host}/${p.replace(/^\/+/, "").replace(/\/+$/, "").replace(/\.git$/, "")}`.toLowerCase();
}

export function originHash(root: string): string {
  let origin = "";
  try {
    origin = git(root, ["remote", "get-url", "origin"]);
  } catch {
    origin = "";
  }
  return crypto.createHash("sha256").update(origin === "" ? "" : normalizeOriginUrl(origin)).digest("hex");
}

function defaultBranchOf(root: string, given?: string): string {
  if (given) return given;
  try {
    return git(root, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]).replace(/^origin\//, "");
  } catch {
    return "main";
  }
}

/** The commit to publish: HEAD of a clean checkout that is the default branch's tip. */
export function checkPublishCheckout(root: string, defaultBranch?: string): { commit: string; branch: string } {
  let commit: string;
  try {
    commit = git(root, ["rev-parse", "--verify", "HEAD^{commit}"]);
  } catch {
    throw new RemotePublishRefusedError(`${root} is not a git checkout with a commit`);
  }
  const dirty = git(root, ["status", "--porcelain", "--untracked-files=normal"]);
  if (dirty !== "") throw new RemotePublishRefusedError(`refusing to publish a dirty checkout:\n${dirty}`);
  const branch = defaultBranchOf(root, defaultBranch);
  const tips: string[] = [];
  for (const ref of [`refs/heads/${branch}`, `refs/remotes/origin/${branch}`]) {
    try {
      tips.push(git(root, ["rev-parse", "--verify", `${ref}^{commit}`]));
    } catch {
      /* ref absent */
    }
  }
  if (!tips.includes(commit)) throw new RemotePublishRefusedError(`HEAD ${commit.slice(0, 12)} is not the tip of the default branch ${branch}; publish only from the default branch`);
  return { commit, branch };
}

/** True when `commit` descends from (or is) `ancestor`. Unknown history refuses. */
export function isDescendant(root: string, ancestor: string, commit: string): boolean {
  const code = gitOk(root, ["merge-base", "--is-ancestor", ancestor, commit]);
  if (code === 0) return true;
  if (code === 1) return false;
  throw new RemotePublishRefusedError(`cannot check that ${commit.slice(0, 12)} descends from the published ${ancestor.slice(0, 12)}: commit unknown to this checkout (fetch full history)`);
}

/** Publish the checkout at `opts.root` to its team store. */
export async function publishRepo(opts: PublishOptions): Promise<PublishResult> {
  const root = opts.root;
  const policy = validRemoteStorePolicy(opts.policy ?? readRemoteStorePolicy(root));
  if (policy.provider === "none") throw new RemotePublishRefusedError("no team store configured (remote_store.provider is none)");
  const store = opts.store ?? createRemoteStore({ policy, ...(opts.env ? { env: opts.env } : {}), ...(opts.storeFetch ? { fetch: opts.storeFetch } : {}) })!;
  // Consent first: an unconsented store gets no upload, and no document is embedded for it.
  if (!store.gate.allows(policy.url)) throw new EgressConsentError(policy.url);
  let embedder: Embedder | null;
  if (opts.embedder !== undefined) embedder = opts.embedder;
  else {
    const r = resolveEmbedder(root, { ...(opts.embedFetch ? { fetch: opts.embedFetch } : {}), ...(opts.env ? { env: opts.env } : {}) });
    if (!r.embedder && r.reason && !/provider is none/.test(r.reason)) throw new RemotePublishRefusedError(r.reason);
    embedder = r.embedder;
  }
  if (embedder && !embedder.gate.allows(embedder.endpoint)) throw new EgressConsentError(embedder.endpoint);

  const { commit } = checkPublishCheckout(root, opts.defaultBranch);
  const storage = createGuildStorage(root);
  const set = readSources({ root, storage, scope: storage.project ? "project" : "workspace" }, knowledgeSources().filter((s) => s.id !== "candidates"));
  const eligibility = computeEligibility(set.reads);
  const ceiling = sensitivityRank(policy.max_sensitivity);
  const withheld: string[] = [];
  const items: RemoteItemRow[] = [];
  const kept = new Set<string>();
  for (const r of set.reads) {
    for (const it of r.items) {
      if (!eligibility.get(it.id)?.eligible) continue;
      if (sensitivityRank(it.metadata.sensitivity) > ceiling) {
        withheld.push(it.id);
        continue;
      }
      kept.add(it.id);
      items.push({ item_id: it.id, kind: it.kind, title: it.title, source_path: it.source_path, content_sha256: it.source_sha256, sensitivity: it.metadata.sensitivity, metadata: { ...it.metadata } });
    }
  }
  const chunks = set.reads.flatMap((r) => r.chunks).filter((c) => kept.has(c.item_id));
  const edges: RemoteEdgeRow[] = set.reads.flatMap((r) => r.edges).filter((e) => !e.tombstoned && !withheld.includes(e.from) && !withheld.includes(e.to)).map((e) => ({ from: e.from, to: e.to, type: e.type }));

  const meta: GenerationMeta = { commit, index_schema: REMOTE_INDEX_SCHEMA, chunker_version: CHUNKER_VERSION, embed_model: embedder?.id ?? null, dim: null, origin_hash: originHash(root) };
  const session = await store.openPublisher(policy.repo_id);
  try {
    const head: RemoteHead | null = await session.head();
    if (head) {
      if (head.origin_hash !== meta.origin_hash) throw new RemotePublishRefusedError(`repo id ${policy.repo_id} is published from another origin; choose a different remote_store.repo_id`);
      if (!isDescendant(root, head.commit, commit)) throw new RemotePublishRefusedError(`commit ${commit.slice(0, 12)} is not a descendant of the published ${head.commit.slice(0, 12)}; rejected`);
    }
    const swept = await session.sweep();
    // Vectors for chunks the previous generation does not hold.
    const keys = chunks.map((c) => remoteKey(c.item_id, c.chunk_sha256));
    let dim: number | null = head && head.embed_model === meta.embed_model ? head.dim : null;
    const vectors = new Map<string, Float32Array>();
    const sens = new Map(items.map((it) => [it.item_id, it.sensitivity]));
    // A new model's vector length is needed before the generation exists: embed one chunk first.
    const first = chunks[0];
    if (embedder && dim === null && first) {
      const [v] = await embedder.embed([{ text: first.text, sensitivity: sens.get(first.item_id) ?? null }], "embed_document");
      vectors.set(remoteKey(first.item_id, first.chunk_sha256), v!);
      dim = v!.length;
    }
    const generation = await session.begin({ ...meta, dim });
    const copied = head ? await session.copyUnchanged(generation, head, keys, meta.embed_model) : new Set<string>();
    const fresh = chunks.filter((c) => !copied.has(remoteKey(c.item_id, c.chunk_sha256)));
    let embedded = vectors.size;
    if (embedder) {
      const todo = fresh.filter((c) => !vectors.has(remoteKey(c.item_id, c.chunk_sha256)));
      const out = todo.length ? await embedder.embed(todo.map((c) => ({ text: c.text, sensitivity: sens.get(c.item_id) ?? null })), "embed_document") : [];
      todo.forEach((c, i) => vectors.set(remoteKey(c.item_id, c.chunk_sha256), out[i]!));
      embedded += todo.length;
    }
    const rows: RemoteChunkRow[] = fresh.map((c) => ({
      item_id: c.item_id,
      chunk_sha256: c.chunk_sha256,
      heading_path: c.heading_path,
      span_start: c.span_start,
      text: c.text,
      vector: vectors.get(remoteKey(c.item_id, c.chunk_sha256)) ?? null,
    }));
    await session.write(generation, { items, chunks: rows, edges: store.provider === "pgvector" ? edges : [], embed_model: meta.embed_model });
    await opts.faults?.beforeSwitch?.();
    await session.switchHead(head, generation, { ...meta, dim });
    await opts.faults?.afterSwitch?.();
    const removed = [...swept, ...(await session.sweep())];
    return {
      repo_id: policy.repo_id,
      store_id: store.store_id,
      commit,
      generation,
      previous: head ? { generation: head.generation, commit: head.commit } : null,
      items: items.length,
      chunks: chunks.length,
      copied: copied.size,
      embedded,
      withheld,
      removed_generations: removed,
    };
  } finally {
    await session.release();
  }
}
