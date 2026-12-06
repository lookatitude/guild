/**
 * Recall on a layout 3 root: every recall surface (the recall API and CLI, the
 * phase-start lane bundle, the MCP wiki tools and the intake block) answers
 * through the knowledge store's one query core. Inactive roots keep the
 * layout 2 recall path; it is removed when the Layout 3 release activates.
 */

import type { KnowledgePolicy, readKnowledgePolicy as ReadKnowledgePolicy } from "../../config";
import type { LayoutActivation } from "../../state";
import type { CompositeConfig } from "./recall-score";
import type { KnowledgeHit, KnowledgeResult } from "../model/store-model";
import { createLocalStore, knowledgeStoreActive } from "../index/store-local";

/** `knowledge.*` from the root's settings. Lazy, like the other policy reads here. */
function knowledgePolicy(cwd: string): KnowledgePolicy {
  const { readKnowledgePolicy } = require("../../config") as { readKnowledgePolicy: typeof ReadKnowledgePolicy };
  return readKnowledgePolicy(cwd);
}

export interface StoreRecallOptions {
  cwd: string;
  activation?: LayoutActivation;
  /** Wiki category (directory segment) to keep; other channels are dropped. */
  category?: string;
  /** Absent: the root's `knowledge.query_limit`. */
  limit?: number;
  /** Absent: the root's settings. */
  composite?: CompositeConfig | null;
}

/** True when this root's recall answers from the knowledge store. */
export function storeRecallActive(cwd: string, activation?: LayoutActivation): boolean {
  return knowledgeStoreActive(cwd, activation);
}

/**
 * One verified store query with the candidates option off. Context bundles,
 * the intake block and recall never set it.
 */
export function storeRecall(query: string, opts: StoreRecallOptions): KnowledgeResult {
  const store = createLocalStore({
    root: opts.cwd,
    ...(opts.activation ? { activation: opts.activation } : {}),
    ...(opts.composite !== undefined ? { composite: opts.composite } : {}),
  });
  const limit = opts.limit ?? knowledgePolicy(opts.cwd).query_limit;
  const res = store.querySync({ text: query, limit: opts.category ? Math.max(limit * 4, 40) : limit, include_candidates: false });
  if (!opts.category) return res;
  const prefix = `wiki:${opts.category}/`;
  return { ...res, hits: res.hits.filter((h) => h.id.startsWith(prefix)).slice(0, limit) };
}

/** A hit's citation path: the wiki-relative path for wiki rows, the item id otherwise. */
export function storeHitPath(h: KnowledgeHit): string {
  return h.channel === "wiki" ? `${h.id.slice("wiki:".length)}.md` : h.id;
}

export interface IntakeKnowledgeBlock {
  text: string;
  snapshot_key: string | null;
  cited: string[];
}

/**
 * The knowledge lines the intake handler injects for a prompt: titles and
 * citations of approved items only, from a store query.
 */
export function intakeKnowledgeBlock(prompt: string, opts: { cwd: string; activation?: LayoutActivation; limit?: number }): IntakeKnowledgeBlock {
  const res = storeRecall(prompt, { cwd: opts.cwd, ...(opts.activation ? { activation: opts.activation } : {}), limit: opts.limit ?? knowledgePolicy(opts.cwd).intake_limit });
  const hits = res.hits.filter((h) => !h.unapproved && !h.quarantined);
  const lines = hits.map((h) => `- ${storeHitPath(h)}: ${h.title.replace(/\s+/g, " ").slice(0, 120)}`);
  return {
    text: lines.length === 0 ? "" : ["Relevant knowledge:", ...lines].join("\n"),
    snapshot_key: res.snapshot_key,
    cited: hits.map((h) => h.id),
  };
}
