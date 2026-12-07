/**
 * src/domains/evolve/reflect/learning-checkpoint.ts
 *
 * HK-03 — per-phase `guild.learning_checkpoint.v1` emitter.
 *
 * CONTRACT (by pointer):
 *   .guild/initiatives/archived/drift-remediation/contracts/learning-checkpoint.v1.md
 *
 * DRIFT finding: HK-03 (high) — the once-at-Stop maybe-reflect pattern is
 * replaced by a per-phase checkpoint emitted at each phase review boundary.
 * Default: all 12 decision targets → `none`; advisory, no new gate.
 *
 * Emit path: .guild/runs/<run-id>/learning/<phase>-<run-id>.yaml
 * Reflections queue: .guild/reflections/<run-id>.md (appended when any
 * decision is non-`none`; nothing auto-promotes — operator reviews queue).
 *
 * ── EXPORTED SEAM (skill-author / SK-13) ──────────────────────────────────
 * `writeCheckpoint(opts)` is the public API. SK-13 calls it with a populated
 * `decisions` verdict block after classifying phase artifacts. This module
 * owns the envelope + write; SK-13 owns the classifier logic.
 *
 * ── CLI ──────────────────────────────────────────────────────────────────
 * The command-line entry is hooks/emit-learning-checkpoint.ts.
 *
 * ── INVARIANTS (VC-K7) ───────────────────────────────────────────────────
 * - Never writes to the wiki directly
 * - Non-`none` verdicts ONLY route to the reflections queue (operator gate)
 * - No permission / sandbox / runtime policy changes
 */

import * as fs from "fs";
import * as path from "path";
import { durableGuildDir, GUILD_DIR_NAME, guardRunWrite, knowledgeIndexesDir } from "../../state";
import { mutateEdgeDocument } from "../../knowledge";
import { appendEvent, type JsonlEvent } from "../../telemetry";

// ── Schema constants ───────────────────────────────────────────────────────

export const SCHEMA_VERSION = "guild.learning_checkpoint.v1" as const;

/** Closed 7-value phase enum per architect contract. */
export const VALID_PHASES = Object.freeze([
  "init",
  "ideation",
  "planning",
  "development",
  "quality",
  "operations",
  "reflection",
] as const);

export type CheckpointPhase = (typeof VALID_PHASES)[number];

/**
 * 12-target decision set (VC-K4). Machine-checked by `DECISION_TARGETS.length === 12`.
 * Each value is a freeform string; `none` = no action warranted.
 */
export const DECISION_TARGETS = Object.freeze([
  "memory",
  "wiki",
  "knowledge_graph",
  "domain_model",
  "agent_def",
  "skill_def",
  "agent_template",
  "skill_template",
  "config",
  "task_tracking",
  "workflow_rules",
  "review_policy",
] as const);

export type DecisionTarget = (typeof DECISION_TARGETS)[number];

export type CheckpointDecisions = Record<DecisionTarget, string>;

/** All-`none` default — safe advisory default for any phase checkpoint. */
export const ALL_NONE_DECISIONS: CheckpointDecisions = Object.fromEntries(
  DECISION_TARGETS.map((k) => [k, "none"]),
) as CheckpointDecisions;

/** Closed 9-edge type set for `knowledge_links_batch`. */
export const VALID_EDGE_TYPES = Object.freeze([
  "decided_by",
  "used_for",
  "produced",
  "touches",
  "supersedes",
  "learned_from",
  "constrains",
  "opens_question",
  "resolves",
] as const);

export type EdgeType = (typeof VALID_EDGE_TYPES)[number];

/** Allowed node-id prefixes in the work/decision space (closed set per contract §3). */
export const ALLOWED_NODE_PREFIXES = Object.freeze([
  "task:",
  "run:",
  "decision:",
  "skill:",
  "agent:",
  "feature:",
] as const);

/**
 * Forbidden node-id prefixes — cross-space references that bridge work/decision
 * space to code/wiki/domain space, violating the no-node-space-overlap invariant.
 * Any edge whose `from` or `to` starts with one of these is rejected before write.
 */
export const FORBIDDEN_NODE_PREFIXES = Object.freeze([
  "wiki:",
  "file:",
  "domain:",
  "component:",
] as const);

export interface KnowledgeLink {
  from: string;
  to: string;
  type: EdgeType;
  run_id: string;
}

// ── Public opts ───────────────────────────────────────────────────────────

export interface WriteCheckpointOpts {
  runId: string;
  phase: CheckpointPhase;
  evidenceRef: string;
  /**
   * The guild root (i.e. the directory that contains .git and .guild/).
   * Defaults to `process.cwd()` when invoked via CLI.
   */
  guildRoot?: string;
  /** Optional verdict block from SK-13; defaults to ALL_NONE_DECISIONS. */
  decisions?: CheckpointDecisions;
  /**
   * Short facts already present in the phase's receipt/review/provenance that
   * the classifier read (not new evidence — read off existing artifacts only).
   * Contract §1: REQUIRED field, may be empty list.
   */
  observed?: string[];
  /** Optional knowledge links; empty by default. */
  knowledgeLinksBatch?: KnowledgeLink[];
  /**
   * G-7 (SC-3, additive): marks a checkpoint written by the Stop-hook
   * BACKSTOP (hooks/learning-backstop.ts) rather than the per-phase
   * emitter. When true, the YAML gains a trailing `backstop: true` line so
   * analytics can distinguish a model-emitted checkpoint from the
   * guaranteed-record no-op. Default false/absent — existing callers and
   * existing YAML output are byte-identical.
   */
  backstop?: boolean;
}

// ── Validation ─────────────────────────────────────────────────────────────

function assertPhase(phase: string): asserts phase is CheckpointPhase {
  if (!(VALID_PHASES as readonly string[]).includes(phase)) {
    throw new Error(
      `[emit-learning-checkpoint] invalid phase: "${phase}". ` +
        `Expected one of: ${VALID_PHASES.join(", ")}`,
    );
  }
}

function assertEdgeTypes(links: KnowledgeLink[]): void {
  for (const link of links) {
    if (!(VALID_EDGE_TYPES as readonly string[]).includes(link.type)) {
      throw new Error(
        `[emit-learning-checkpoint] invalid edge type: "${link.type}". ` +
          `Expected one of: ${VALID_EDGE_TYPES.join(", ")}`,
      );
    }
  }
}

/**
 * ALLOWLIST gate: every `from`/`to` node id MUST start with one of the 6
 * allowed work/decision-space prefixes (`ALLOWED_NODE_PREFIXES`). Anything
 * else — a known forbidden prefix (wiki:/file:/domain:/component:), an
 * unknown/custom prefix, or a bare no-prefix id — is rejected.
 *
 * "No node-space overlap with the code/wiki KnowledgeGraph" (contract §3).
 * Throws immediately on the first violation so no partial index write occurs.
 */
function assertNodePrefixes(links: KnowledgeLink[]): void {
  for (const link of links) {
    for (const node of [link.from, link.to]) {
      const allowed = (ALLOWED_NODE_PREFIXES as readonly string[]).some((p) =>
        node.startsWith(p),
      );
      if (!allowed) {
        // Give a specific message for known forbidden prefixes; generic otherwise.
        const matchedForbidden = (FORBIDDEN_NODE_PREFIXES as readonly string[]).find(
          (p) => node.startsWith(p),
        );
        const detail = matchedForbidden
          ? `uses the cross-space prefix "${matchedForbidden}" (code/wiki/domain space)`
          : `uses an unknown or no-prefix node id "${node}"`;
        throw new Error(
          `[emit-learning-checkpoint] invalid node in edge ` +
            `(from: "${link.from}", to: "${link.to}") — ${detail}. ` +
            `Node ids must start with an allowed work/decision-space prefix: ` +
            `${ALLOWED_NODE_PREFIXES.join(", ")}.`,
        );
      }
    }
  }
}

// ── YAML serialization (manual — no external dep) ─────────────────────────

/**
 * Minimal safe YAML value serializer. Wraps values in double-quotes only when
 * strictly necessary for YAML safety. A colon is only special in YAML when
 * followed by a space or at end-of-line (mapping key indicator); bare colons
 * elsewhere (e.g. `candidate:.guild/...`) are legal unquoted scalars.
 */
function yamlValue(v: string): string {
  if (v === "none") return "none";
  // Must quote: colon-space (mapping key), or leading indicator chars that
  // YAML parsers treat as block/flow/alias/anchor/tag markers, or surrounding
  // whitespace, or empty string.
  if (
    /: /.test(v) ||            // colon-space → would be a mapping
    /:$/.test(v) ||            // trailing colon
    v.trim() !== v ||          // leading/trailing whitespace
    v === "" ||                // empty
    /^[{[\]}&*#?|<>=!%@`'"]/.test(v) // leading YAML indicator
  ) {
    return `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }
  return v;
}

function buildYaml(opts: {
  runId: string;
  phase: string;
  evidenceRef: string;
  decisions: CheckpointDecisions;
  observed: string[];
  reflectionsPath: string;
  knowledgeLinksBatch: KnowledgeLink[];
  backstop?: boolean;
}): string {
  // Contract §1: top-level comment + nested `learning_checkpoint:` wrapper.
  // Field order matches contract exactly:
  //   version, phase, run_id, observed, decisions, knowledge_links_batch,
  //   routed_to, evidence_ref
  const lines: string[] = [
    `# ${SCHEMA_VERSION}`,
    "learning_checkpoint:",
    `  version: ${SCHEMA_VERSION}`,
    `  phase: ${opts.phase}`,
    `  run_id: ${opts.runId}`,
  ];

  // observed: [] or list of short fact strings (already in receipt/review/provenance)
  if (opts.observed.length === 0) {
    lines.push("  observed: []");
  } else {
    lines.push("  observed:");
    for (const fact of opts.observed) {
      lines.push(`    - ${yamlValue(fact)}`);
    }
  }

  lines.push("  decisions:");
  for (const key of DECISION_TARGETS) {
    lines.push(`    ${key}: ${yamlValue(opts.decisions[key] ?? "none")}`);
  }

  if (opts.knowledgeLinksBatch.length === 0) {
    lines.push("  knowledge_links_batch: []");
  } else {
    lines.push("  knowledge_links_batch:");
    for (const link of opts.knowledgeLinksBatch) {
      lines.push(
        `    - from: ${yamlValue(link.from)}`,
        `      to: ${yamlValue(link.to)}`,
        `      type: ${link.type}`,
        `      run_id: ${link.run_id}`,
      );
    }
  }

  lines.push(`  routed_to: ${yamlValue(opts.reflectionsPath)}`);
  lines.push(`  evidence_ref: ${yamlValue(opts.evidenceRef)}`);

  // G-7 (additive): trailing backstop marker — emitted ONLY when true so
  // every pre-existing checkpoint shape stays byte-identical.
  if (opts.backstop === true) {
    lines.push("  backstop: true");
  }

  return lines.join("\n") + "\n";
}

// ── Knowledge-links index append ──────────────────────────────────────────

/**
 * Append new edges to `.guild/indexes/knowledge-links.json`.
 *
 * Append-only: reads existing links, deduplicates by `{from, to, type}` (run_id
 * excluded from the dedup key — the same conceptual edge from multiple runs is
 * one edge in the index), then writes the merged set back.
 *
 * VC-K7: index is additive only — no auto-promote path.
 *
 * 3-producer model (architect NN#8 — knowledge-links.json is a derived,
 * rebuildable projection):
 *   1. `knowledge-links-builder.ts` — canonical full rebuild (authoritative)
 *   2. This module (emit-learning-checkpoint.ts) — incremental append of
 *      checkpoint edges, ALL re-derivable by the builder. The W3 builder change
 *      landed (NN#8 W3): `knowledge-links-builder.ts` now emits decided_by /
 *      supersedes / resolves from decision-page frontmatter, so no checkpoint
 *      edge type is builder-ephemeral any more.
 *   3. `domain.ts` — incremental append of domain-graph edges
 *
 * Never throws: I/O failures are logged to stderr and swallowed.
 */
function appendKnowledgeLinksIndex(
  guildRoot: string,
  links: KnowledgeLink[],
): void {
  if (links.length === 0) return;

  const indexPath = path.join(knowledgeIndexesDir(guildRoot), "knowledge-links.json");
  // One locked read-dedupe-rename through the edge-document helper: a concurrent
  // link refresh or learn write is never lost.
  try {
    mutateEdgeDocument(indexPath, (doc) => {
      const existingKeys = new Set(doc.links.map((l) => `${l.from}\0${l.to}\0${l.type}`));
      const novel = links.filter((l) => !existingKeys.has(`${l.from}\0${l.to}\0${l.type}`));
      if (novel.length === 0) return null; // all already present — no write needed
      return { schema_version: "guild.knowledge_links.v1", links: [...doc.links, ...novel] };
    });
  } catch (e) {
    process.stderr.write(
      `[emit-learning-checkpoint] WARN: could not write knowledge-links.json: ${String(e)}\n`,
    );
  }
}

// ── Reflections queue append ───────────────────────────────────────────────

function appendReflections(
  guildRoot: string,
  runId: string,
  phase: string,
  decisions: CheckpointDecisions,
): void {
  const nonNone = DECISION_TARGETS.filter((k) => decisions[k] !== "none");
  if (nonNone.length === 0) return; // VC-K7: nothing to queue

  const reflectionsDir = path.join(durableGuildDir(guildRoot), "reflections");
  fs.mkdirSync(reflectionsDir, { recursive: true });
  const reflPath = path.join(reflectionsDir, `${runId}.md`);

  const entry =
    `\n## Phase: ${phase} (${runId})\n\n` +
    nonNone.map((k) => `- ${k}: ${decisions[k]}`).join("\n") +
    "\n";

  fs.appendFileSync(reflPath, entry, "utf8");
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Append the harvest enqueue line to the run's EXISTING event log. Never throws:
 * a failed append may not take the checkpoint down (the work-loop event rule).
 */
function appendHarvestEnqueue(runDir: string, event: JsonlEvent): void {
  try {
    appendEvent(runDir, event);
  } catch {
    // observability only
  }
}

/**
 * Write a `guild.learning_checkpoint.v1` YAML record for the given phase.
 *
 * @returns The absolute path of the written checkpoint file.
 *
 * SEAM: exported so SK-13 (skill-author) can call with a populated
 * `decisions` verdict block after classifying phase artifacts.
 */
export function writeCheckpoint(opts: WriteCheckpointOpts): string {
  // Validate inputs
  assertPhase(opts.phase);
  const links = opts.knowledgeLinksBatch ?? [];
  assertEdgeTypes(links);
  assertNodePrefixes(links);

  const guildRoot = opts.guildRoot ?? process.cwd();
  const decisions: CheckpointDecisions = opts.decisions ?? { ...ALL_NONE_DECISIONS };

  // Compute paths
  const learningDir = path.join(durableGuildDir(guildRoot), "runs", opts.runId, "learning");
  const checkpointFile = path.join(learningDir, `${opts.phase}-${opts.runId}.yaml`);

  // Relative reflections path (stored in the YAML for reference; actual write uses absolute)
  const reflectionsRelPath = `${GUILD_DIR_NAME}/reflections/${opts.runId}.md`;
  const reflectionsAbsPath = path.join(durableGuildDir(guildRoot), "reflections", `${opts.runId}.md`);

  const observed = opts.observed ?? [];

  // Build + write YAML (contract §1 nested shape)
  const yaml = buildYaml({
    runId: opts.runId,
    phase: opts.phase,
    evidenceRef: opts.evidenceRef,
    decisions,
    observed,
    reflectionsPath: reflectionsRelPath,
    knowledgeLinksBatch: links,
    ...(opts.backstop === true ? { backstop: true } : {}),
  });

  guardRunWrite(checkpointFile, () => {
    fs.mkdirSync(learningDir, { recursive: true });
    fs.writeFileSync(checkpointFile, yaml, "utf8");
  });

  // Append non-none verdicts to reflections queue (VC-K7 guard inside)
  appendReflections(guildRoot, opts.runId, opts.phase, decisions);

  // T10 (KTD38/KTD43/R53): ENQUEUE, never write.
  //
  // A `wiki` verdict is the checkpoint saying "this phase produced a decision
  // worth harvesting". KTD43 is explicit that the checkpoint classifies and may
  // enqueue harvest but is NEVER the writer, so what happens here is one
  // additive `harvest_event` at status `planned` on the run's EXISTING event log
  // — the enqueue signal the harvest writer picks up. No wiki path is touched
  // and no third log is created (KTD38).
  if (decisions.wiki !== "none" && decisions.wiki.length > 0) {
    appendHarvestEnqueue(path.join(durableGuildDir(guildRoot), "runs", opts.runId), {
      ts: new Date().toISOString(),
      event: "harvest_event",
      run_id: opts.runId,
      op_id: `checkpoint-${opts.phase}-${opts.runId}`,
      trigger: "harvest",
      status: "planned",
    } as JsonlEvent);
  }

  // D-edge-batch: append new edges to the project-level knowledge-links index.
  // Append-only, dedup by {from,to,type}, never auto-promotes (VC-K7).
  // 3-producer model: knowledge-links-builder.ts (canonical rebuild) +
  // this module (incremental checkpoint append) + domain.ts (incremental
  // domain append). See appendKnowledgeLinksIndex JSDoc for the full model.
  appendKnowledgeLinksIndex(guildRoot, links);

  // Suppress the unused-var warning on reflectionsAbsPath — it's intentionally
  // here as documentation that we use the relative path in YAML but the
  // absolute path when writing. The actual write is in appendReflections().
  void reflectionsAbsPath;

  return checkpointFile;
}
