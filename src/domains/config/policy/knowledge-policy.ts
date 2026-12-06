/**
 * The `knowledge.*` keys: how many hits a knowledge store query returns when
 * its caller names no limit, and how many the intake block cites. Read from
 * `.guild/settings.json`; a missing block, key or out-of-range value reads the
 * default. Backend and score thresholds stay on `recall.*`; the embedder and
 * the team store stay on `embeddings.*` and `remote_store.*`.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir } from "../../state";
import { DEFAULTS } from "../settings/config-defaults";

export interface KnowledgePolicy {
  /** Hits a query returns when its caller names no limit (1 to 200). */
  readonly query_limit: number;
  /** Hits the intake block cites for a prompt (1 to 50). */
  readonly intake_limit: number;
}

export const DEFAULT_KNOWLEDGE_POLICY: KnowledgePolicy = Object.freeze({ ...DEFAULTS.knowledge });

const intIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

export function knowledgePolicyFrom(block: unknown): KnowledgePolicy {
  const b = block !== null && typeof block === "object" && !Array.isArray(block) ? (block as Record<string, unknown>) : {};
  const d = DEFAULT_KNOWLEDGE_POLICY;
  return Object.freeze({
    query_limit: intIn(b["query_limit"], 1, 200) ? b["query_limit"] : d.query_limit,
    intake_limit: intIn(b["intake_limit"], 1, 50) ? b["intake_limit"] : d.intake_limit,
  });
}

/** The root's knowledge policy. */
export function readKnowledgePolicy(root: string): KnowledgePolicy {
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(durableGuildDir(root), "settings.json"), "utf8")) as Record<string, unknown>;
    return knowledgePolicyFrom(settings["knowledge"]);
  } catch {
    return DEFAULT_KNOWLEDGE_POLICY;
  }
}
