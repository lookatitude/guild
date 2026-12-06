/**
 * phase-start.ts — phase start is recall (KTD50 / KTD26 / KTD67 / R29 / R57 / R77).
 *
 * The recall CLI's `--phase` leg. One call, three reads, no scan:
 *
 *   1. the `guild.working_set.v1` card, served from cache when its fingerprint
 *      matches and rebuilt (the card only) when it does not;
 *   2. BM25 over the wiki index, through the `recall.backend` policy — `hybrid`
 *      reranks in cache and fails open to BM25 when no embedding model exists;
 *   3. `guild.lane_bundle.v1`: the card, the hits as citations, and the glossary
 *      terms the assignment text actually names (capped).
 *
 * The lane bundle is the only object here a parent may see (KTD26). Its hit gists
 * and glossary term names, aliases and definitions are wiki text, so they pass the
 * same D-RECALL choke point as recall (`protectChunks`): an injection is quarantined
 * to a marker, anything else is tag-neutralized and (gists, definitions) wrapped by
 * trust tier. Never raw.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { createGuildStorage, type GuildStorage, type LayoutActivation } from "../../state";
import { resolveGlossary, type Glossary } from "../sources/wiki/glossary";
import { neutralizeRecallTags, protectChunks, type ProtectChunksOpts } from "../retrieval/recall-protect";
import { buildLaneBundle, type LaneBundle } from "./lane-bundle";
import { searchWiki, type RecallBackend, type SearchResult } from "../index/wiki-index";
import { loadWorkingSet } from "./working-set";
import { storeHitPath, storeRecall, storeRecallActive } from "../retrieval/store-recall";
import { instrumentRetrieval } from "../retrieval/retrieval-ledger";
import { recallQueryKey } from "../retrieval/query-key";

export interface PhaseStartOptions {
  cwd: string;
  phase: string;
  /** The TaskCell / lane id the bundle is for. */
  cell_id: string;
  storage?: GuildStorage;
  pinned_decision_ids?: readonly string[];
  open_question_ids?: readonly string[];
  /** Where a quarantine security event lands. No event when absent. */
  runId?: string;
  runDir?: string;
  /** Layout 3 activation; an active root builds the bundle from a store query. */
  activation?: LayoutActivation;
}

export interface PhaseStartResult {
  /** True when the working-set card was served from cache. */
  working_set_fresh: boolean;
  working_set_path: string;
  recall_backend: RecallBackend;
  degraded_reason?: string;
  lane_bundle: LaneBundle;
}

interface RecallPolicy {
  backend: RecallBackend;
  min_score?: number;
  max_hits?: number;
}

/** `recall.backend` + `recall.thresholds.*` from the resolved policy. BM25 on any failure. */
export function resolveRecallPolicy(cwd: string): RecallPolicy {
  try {
    // Lazy require: the pure knowledge path never loads the config resolver.
    const { resolvePolicy, policyValue } = require("../../config") as typeof import("../../config");
    const resolved = resolvePolicy({ cwd });
    const backend = policyValue(resolved, "recall.backend") === "hybrid" ? "hybrid" : "bm25";
    const min = policyValue(resolved, "recall.thresholds.min_score");
    const max = policyValue(resolved, "recall.thresholds.max_hits");
    return {
      backend,
      ...(typeof min === "number" ? { min_score: min } : {}),
      ...(typeof max === "number" ? { max_hits: max } : {}),
    };
  } catch {
    return { backend: "bm25" };
  }
}

/** One line of wiki text through the D-RECALL pipeline: marker, raw operator line, or wrapped. */
function protectLine(line: string, probe: { source_path: string; content: string }, opts: ProtectChunksOpts): string {
  const [chunk] = protectChunks([probe], opts).chunks;
  if (!chunk || chunk.quarantined) return chunk?.rendered ?? "[QUARANTINED]";
  const safe = neutralizeRecallTags(line);
  return chunk.trust_tier === "operator" ? safe : `<guild:recall trust_tier="${chunk.trust_tier}">${safe}</guild:recall>`;
}

/** The page body a hit cites, for the probe. Empty when unreadable or outside the wiki. */
function pageText(storage: GuildStorage, rel: string): string {
  const root = (storage.project ?? storage.workspace)?.knowledge();
  if (!root) return "";
  const abs = path.resolve(root, rel);
  const back = path.relative(root, abs);
  if (back.startsWith("..") || path.isAbsolute(back)) return "";
  try {
    return fs.readFileSync(abs, "utf8");
  } catch {
    return "";
  }
}

/**
 * The glossary with every term probed on its name, aliases and definition together.
 * An injection anywhere in the entry quarantines BOTH emitted strings (name and
 * definition) to the marker; aliases (and a quarantined entry's original name) are
 * match keys only and never emitted.
 * A clean name is emitted tag-neutralized, a clean definition wrapped by tier.
 */
function protectGlossary(glossary: Glossary, opts: ProtectChunksOpts): Glossary {
  return {
    ...glossary,
    terms: glossary.terms.map((t) => {
      const content = [t.term, ...(t.aliases ?? []), t.definition].join("\n");
      const [chunk] = protectChunks([{ source_path: "glossary.md", content }], opts).chunks;
      if (!chunk || chunk.quarantined) {
        const marker = chunk?.rendered ?? "[QUARANTINED]";
        // The original name stays a match key (aliases are never emitted), so the lane
        // still sees that a term it named was excluded.
        return { ...t, term: marker, aliases: [t.term, ...(t.aliases ?? [])], definition: marker };
      }
      const def = neutralizeRecallTags(t.definition);
      return {
        ...t,
        term: neutralizeRecallTags(t.term),
        definition: chunk.trust_tier === "operator" ? def : `<guild:recall trust_tier="${chunk.trust_tier}">${def}</guild:recall>`,
      };
    }),
  };
}

export function phaseStartRecall(query: string, opts: PhaseStartOptions): PhaseStartResult {
  const storage = opts.storage ?? createGuildStorage(opts.cwd);
  const ws = loadWorkingSet({
    phase: opts.phase,
    storage,
    pinned_decision_ids: opts.pinned_decision_ids ?? [],
    open_question_ids: opts.open_question_ids ?? [],
  });

  const policy = resolveRecallPolicy(opts.cwd);
  // The phase start answers synchronously and never embeds, so `hybrid` is
  // served as keyword and graph results with the loss recorded — never an error,
  // never a silent pretend-hybrid. Async callers (MCP, CLI) fuse vectors.
  const fromStore = storeRecallActive(opts.cwd, opts.activation);
  const storeTexts = new Map<string, string>();
  // Quarantined store hits never reach the bundle; each still goes through the
  // D-RECALL choke point below so its security event is recorded.
  const storeQuarantined: { source_path: string; content: string }[] = [];
  const runSearch = (): SearchResult => fromStore ? storeSearch() : searchWiki(query, {
    storage,
    backend: policy.backend,
    ...(policy.min_score !== undefined ? { min_score: policy.min_score } : {}),
    ...(policy.max_hits !== undefined ? { max_hits: policy.max_hits } : {}),
  });
  // Layout 3: the store's query core, candidates off. A hit's gist is probed
  // with the protected text the store returned for it.
  function storeSearch(): SearchResult {
    const res = storeRecall(query, { cwd: opts.cwd, ...(opts.activation ? { activation: opts.activation } : {}), limit: policy.max_hits ?? 10 });
    for (const h of res.hits) {
      if (h.quarantined && !h.unapproved) storeQuarantined.push({ source_path: storeHitPath(h), content: pageText(storage, storeHitPath(h)) });
    }
    const hits = res.hits.filter((h) => !h.unapproved && !h.quarantined).map((h) => {
      const rel = storeHitPath(h);
      storeTexts.set(rel, h.text);
      return { rel, title: h.title, score: h.score };
    });
    return { hits, backend: "bm25", ...(policy.backend === "hybrid" ? { degraded_reason: res.degraded_reason ?? "a synchronous caller cannot embed the query; keyword and graph results only" } : {}), built_index: false };
  }
  // K05: a run-scoped phase start is one recorded retrieval. Its hits feed a lane
  // bundle with no use-reporting path, so use capture is unsupported here.
  const recordDir = opts.runDir ?? (opts.runId ? (storage.project ?? storage.workspace)?.runRecord(opts.runId) : undefined);
  const search: SearchResult = recordDir
    ? instrumentRetrieval(query, {
        runDir: path.resolve(recordDir),
        run_id: opts.runId ?? path.basename(recordDir),
        entry_point: "phase_start",
        mode: `phase_start_${policy.backend}`.replace(/[^a-z0-9_:-]/g, "_"),
        use_capture: "unsupported",
        query_key: recallQueryKey(storage),
        unbound_reason: "phase start reads the wiki cache index, which is not a published channel",
      }, runSearch, (s) => s.hits.map((h) => ({ ref: `wiki:${h.rel}`, content: h.title }))).result
    : runSearch();

  const protect: ProtectChunksOpts = {
    callerTool: "phaseStartRecall",
    ...(opts.runId
      ? { runId: opts.runId, runDir: opts.runDir ?? (storage.project ?? storage.workspace)?.runRecord(opts.runId) }
      : {}),
  };
  if (storeQuarantined.length > 0) protectChunks(storeQuarantined, protect);
  const lane_bundle = buildLaneBundle({
    cell_id: opts.cell_id,
    working_set: ws.card,
    // The title comes from the cache index, so it is probed with the page it names.
    hits: search.hits.map((h) => ({
      path: `wiki:${h.rel}`,
      gist: protectLine(h.title, { source_path: h.rel, content: `${h.title}\n${fromStore ? storeTexts.get(h.rel) ?? "" : pageText(storage, h.rel)}` }, protect),
      score: h.score,
    })),
    assignment_text: query,
    glossary: protectGlossary(resolveGlossary({ storage }), protect),
  });

  return {
    working_set_fresh: ws.fresh,
    working_set_path: ws.path,
    recall_backend: search.backend,
    ...(search.degraded_reason ? { degraded_reason: search.degraded_reason } : {}),
    lane_bundle,
  };
}
