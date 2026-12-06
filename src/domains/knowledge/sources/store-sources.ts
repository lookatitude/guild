/**
 * Knowledge sources: what a snapshot is built from.
 *
 * Sources are not enumerated in the index code. Each registered source reads its
 * inputs ONCE, hashes those bytes and turns the same bytes into items, chunks and
 * edges, then contributes one entry to the source manifest: its id, its version
 * and the digest of what it read. The snapshot key is a hash of that manifest, so
 * a new source changes the key with no change to the index, and an edit between
 * "hash" and "read" cannot put different content under a key.
 *
 * Built in: wiki, memory (summaries and lessons, archive excluded), candidates,
 * the published code graph (pinned K03 generation) and the edge document.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir, knowledgeIndexesDir, parseFrontmatter, splitFrontmatter, type GuildStorage } from "../../state";
import { resolveRecallImportance } from "../write/ingest-importance";
import { readPublication } from "../publish/publication";
import { knowledgeLinksFile } from "./graph/edge-document";
import type { KnowledgeChannel, KnowledgeChunk, KnowledgeEdge, KnowledgeItemKind, ScopeItem } from "../model/store-model";

export const CHUNKER_VERSION = "1";

export interface SourceInput {
  /** Root-relative POSIX path. */
  path: string;
  sha256: string;
}

export interface SourceRead {
  id: string;
  version: string;
  /** Digest of every input this read used; null when the source has nothing. */
  digest: string | null;
  inputs: SourceInput[];
  items: ScopeItem[];
  chunks: KnowledgeChunk[];
  edges: KnowledgeEdge[];
  /** Source-specific facts the store reports (the graph's generation). */
  meta?: Record<string, string | null>;
}

export interface SourceContext {
  root: string;
  storage: GuildStorage;
  scope: "workspace" | "project";
  /** Test seam: called after each file's bytes are read. */
  onFileRead?: (absPath: string) => void;
}

export interface KnowledgeSource {
  id: string;
  version: string;
  read(ctx: SourceContext): SourceRead;
}

export function sha256Hex(data: string | Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

const posix = (p: string): string => p.split(path.sep).join("/");

function walkFiles(dir: string, accept: (rel: string) => boolean, base = dir, out: string[] = []): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(abs, accept, base, out);
    else if (e.isFile() && accept(posix(path.relative(base, abs)))) out.push(abs);
  }
  return out;
}

/** Read each file once; the digest and the content come from the same bytes. */
function readOnce(ctx: SourceContext, files: string[]): Array<{ abs: string; rel: string; bytes: Buffer; sha256: string }> {
  const out: Array<{ abs: string; rel: string; bytes: Buffer; sha256: string }> = [];
  for (const abs of files) {
    let bytes: Buffer;
    try {
      bytes = fs.readFileSync(abs);
    } catch {
      continue; // vanished between listing and reading: not an input
    }
    ctx.onFileRead?.(abs);
    out.push({ abs, rel: posix(path.relative(ctx.root, abs)), bytes, sha256: sha256Hex(bytes) });
  }
  return out;
}

function digestOf(inputs: SourceInput[]): string | null {
  if (inputs.length === 0) return null;
  const sorted = [...inputs].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return sha256Hex(sorted.map((i) => `${i.path}\0${i.sha256}`).join("\n"));
}

function strings(v: unknown): string[] {
  const list = Array.isArray(v) ? v : v === undefined || v === null ? [] : [v];
  return list.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter((x) => x !== "" && x !== "null");
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : v instanceof Date ? v.toISOString() : null;
}

const CATEGORY_KIND: Readonly<Record<string, KnowledgeItemKind>> = Object.freeze({
  standards: "rule",
  decisions: "decision",
  concepts: "concept",
  entities: "entity",
  context: "context",
  patterns: "pattern",
  research: "research",
  sources: "source",
  glossary: "glossary",
});

/**
 * Split a body into heading-bounded chunks. Offsets are into the full file text.
 */
export function chunkText(itemId: string, sourcePath: string, sourceSha: string, text: string, bodyOffset: number, body: string): KnowledgeChunk[] {
  const lines = body.split("\n");
  const chunks: KnowledgeChunk[] = [];
  const headings: string[] = [];
  let start = 0;
  let cursor = 0;
  let buf: string[] = [];
  let path_ = "";
  const flush = (end: number): void => {
    const t = buf.join("\n").trim();
    if (t !== "") {
      const normalized = t.replace(/\s+/g, " ");
      chunks.push({
        chunk_sha256: sha256Hex(`${itemId}\0${path_}\0${normalized}`),
        item_id: itemId,
        source_path: sourcePath,
        source_sha256: sourceSha,
        span_start: bodyOffset + start,
        span_end: bodyOffset + end,
        heading_path: path_,
        text: t,
        chunker_version: CHUNKER_VERSION,
      });
    }
    buf = [];
  };
  for (const line of lines) {
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (m) {
      flush(cursor);
      start = cursor;
      const level = m[1]!.length;
      headings.splice(level - 1);
      headings[level - 1] = m[2]!.trim();
      path_ = headings.filter(Boolean).join(" > ");
    }
    buf.push(line);
    cursor += line.length + 1;
  }
  flush(Math.min(cursor, body.length));
  void text;
  return chunks;
}

function titleFrom(fm: Record<string, unknown>, body: string, rel: string): string {
  const t = str(fm["title"]);
  if (t) return t;
  const h = /^#\s+(.+)$/m.exec(body);
  return h ? h[1]!.trim() : path.basename(rel, path.extname(rel));
}

function importanceOf(content: string, category: string | undefined): number | null {
  try {
    return resolveRecallImportance(content, category);
  } catch {
    return null;
  }
}

/** One markdown file as an item plus chunks. */
function markdownItem(
  ctx: SourceContext,
  f: { rel: string; bytes: Buffer; sha256: string },
  opts: { id: string; channel: KnowledgeChannel; tier: ScopeItem["tier"]; kind: KnowledgeItemKind; status?: ScopeItem["status"]; category?: string },
): { item: ScopeItem; chunks: KnowledgeChunk[] } {
  const content = f.bytes.toString("utf8");
  let fm: Record<string, unknown> = {};
  let frontmatterText = "";
  let body = content;
  let bodyOffset = 0;
  try {
    const split = splitFrontmatter(content);
    if (split.frontmatter !== null) {
      frontmatterText = content.slice(0, content.length - split.body.length);
      body = split.body;
      bodyOffset = content.length - split.body.length;
      fm = (parseFrontmatter(content) as Record<string, unknown> | null) ?? {};
    }
  } catch {
    fm = {};
  }
  const declared = str(fm["status"])?.toLowerCase();
  const status: ScopeItem["status"] = opts.status ?? (declared === "superseded" ? "superseded" : declared === "candidate" ? "candidate" : "active");
  const item: ScopeItem = {
    id: opts.id,
    kind: opts.kind,
    scope: ctx.scope,
    tier: opts.tier,
    status,
    supersedes: strings(fm["supersedes"]),
    channel: opts.channel,
    source_path: f.rel,
    source_sha256: f.sha256,
    title: titleFrom(fm, body, f.rel),
    frontmatter_text: frontmatterText,
    metadata: {
      applies_to: strings(fm["applies_to"]),
      sensitivity: (str(fm["sensitivity"]) ?? "internal").toLowerCase(),
      confidence: str(fm["confidence"]),
      importance: importanceOf(content, opts.category),
      author: str(fm["author"]) ?? str(fm["owner"]),
      updated_at: str(fm["updated_at"]) ?? str(fm["updated"]) ?? str(fm["created_at"]) ?? str(fm["date"]),
      source_refs: strings(fm["source_refs"]),
    },
  };
  return { item, chunks: chunkText(opts.id, f.rel, f.sha256, content, bodyOffset, body) };
}

export function wikiDirOf(storage: GuildStorage): string | null {
  const scope = storage.project ?? storage.workspace;
  return scope ? scope.knowledge() : null;
}

/** `wiki:<path without .md>` — the stable id of a wiki page. */
export function wikiItemId(wikiRel: string): string {
  return `wiki:${wikiRel.replace(/\.md$/, "")}`;
}

export const WIKI_SOURCE: KnowledgeSource = Object.freeze({
  id: "wiki",
  version: "1",
  read(ctx: SourceContext): SourceRead {
    const wiki = wikiDirOf(ctx.storage);
    const files = wiki ? walkFiles(wiki, (rel) => rel.endsWith(".md")) : [];
    const read = readOnce(ctx, files);
    const items: ScopeItem[] = [];
    const chunks: KnowledgeChunk[] = [];
    const edges: KnowledgeEdge[] = [];
    for (const f of read) {
      const wikiRel = posix(path.relative(wiki!, f.abs));
      const category = wikiRel.includes("/") ? wikiRel.split("/")[0] : wikiRel === "glossary.md" ? "glossary" : undefined;
      const kind = (category && CATEGORY_KIND[category]) || "page";
      const r = markdownItem(ctx, f, { id: wikiItemId(wikiRel), channel: "wiki", tier: "curated", kind, category });
      items.push(r.item);
      chunks.push(...r.chunks);
      for (const s of r.item.supersedes) edges.push({ from: r.item.id, to: s, type: "supersedes", channel: "wiki", tombstoned: false });
      for (const s of r.item.metadata.source_refs) edges.push({ from: r.item.id, to: s, type: "cites", channel: "wiki", tombstoned: false });
    }
    const inputs = read.map((f) => ({ path: f.rel, sha256: f.sha256 }));
    return { id: "wiki", version: "1", digest: digestOf(inputs), inputs, items, chunks, edges };
  },
});

/** memory/summaries and memory/lessons; memory/_archive is never indexed. */
export const MEMORY_SOURCE: KnowledgeSource = Object.freeze({
  id: "memory",
  version: "1",
  read(ctx: SourceContext): SourceRead {
    const dir = path.join(durableGuildDir(ctx.root), "memory");
    const files = walkFiles(dir, (rel) => !rel.startsWith("_archive/") && (rel.startsWith("summaries/") || rel.startsWith("lessons/")) && /\.(md|json)$/.test(rel));
    const read = readOnce(ctx, files);
    const items: ScopeItem[] = [];
    const chunks: KnowledgeChunk[] = [];
    for (const f of read) {
      const memRel = posix(path.relative(dir, f.abs));
      const kind: KnowledgeItemKind = memRel.startsWith("lessons/") ? "lesson" : "run_summary";
      const id = `memory:${memRel.replace(/\.(md|json)$/, "")}`;
      if (memRel.endsWith(".json")) {
        // A JSON summary is indexed as its text.
        const md = { ...f, bytes: Buffer.from(`# ${path.basename(memRel, ".json")}\n\n${f.bytes.toString("utf8")}`) };
        const r = markdownItem(ctx, md, { id, channel: "memory", tier: "memory", kind, status: "active" });
        r.item.source_sha256 = f.sha256;
        items.push(r.item);
        chunks.push(...r.chunks);
      } else {
        const r = markdownItem(ctx, f, { id, channel: "memory", tier: "memory", kind, status: "active" });
        items.push(r.item);
        chunks.push(...r.chunks);
      }
    }
    const inputs = read.map((f) => ({ path: f.rel, sha256: f.sha256 }));
    return { id: "memory", version: "1", digest: digestOf(inputs), inputs, items, chunks, edges: [] };
  },
});

export function candidatesDir(root: string): string {
  return path.join(durableGuildDir(root), "knowledge", "candidates");
}

/** knowledge/candidates: proposals, findable at once and never active. */
export const CANDIDATES_SOURCE: KnowledgeSource = Object.freeze({
  id: "candidates",
  version: "1",
  read(ctx: SourceContext): SourceRead {
    const dir = candidatesDir(ctx.root);
    const read = readOnce(ctx, walkFiles(dir, (rel) => rel.endsWith(".md")));
    const items: ScopeItem[] = [];
    const chunks: KnowledgeChunk[] = [];
    for (const f of read) {
      const rel = posix(path.relative(dir, f.abs));
      const r = markdownItem(ctx, f, { id: `candidate:${rel.replace(/\.md$/, "")}`, channel: "candidate", tier: "curated", kind: "page", status: "candidate" });
      items.push(r.item);
      chunks.push(...r.chunks);
    }
    const inputs = read.map((f) => ({ path: f.rel, sha256: f.sha256 }));
    return { id: "candidates", version: "1", digest: digestOf(inputs), inputs, items, chunks, edges: [] };
  },
});

interface GraphDoc {
  nodes?: Array<Record<string, unknown>>;
  edges?: Array<Record<string, unknown>>;
}

/** The structural graph of the pinned K03 generation; K03 verifies its bytes. */
export const GRAPH_SOURCE: KnowledgeSource = Object.freeze({
  id: "graph",
  version: "1",
  read(ctx: SourceContext): SourceRead {
    const empty: SourceRead = { id: "graph", version: "1", digest: null, inputs: [], items: [], chunks: [], edges: [], meta: { k03_generation: null, publication_sha256: null } };
    let pinned: ReturnType<typeof readPublication>;
    try {
      pinned = readPublication(knowledgeIndexesDir(ctx.root));
    } catch {
      return empty;
    }
    if (!pinned) return empty;
    const artifactName = Object.entries(pinned.manifest.layers).find(([layer]) => layer === "structural_graph")?.[1]?.artifact ?? "knowledge-graph.json";
    const bytes = pinned.artifacts[artifactName];
    const items: ScopeItem[] = [];
    const chunks: KnowledgeChunk[] = [];
    const edges: KnowledgeEdge[] = [];
    if (bytes) {
      let doc: GraphDoc = {};
      try {
        doc = JSON.parse(bytes.toString("utf8")) as GraphDoc;
      } catch {
        doc = {};
      }
      const sha = sha256Hex(bytes);
      for (const n of doc.nodes ?? []) {
        const nid = typeof n["id"] === "string" ? (n["id"] as string) : null;
        if (!nid) continue;
        const name = str(n["name"]) ?? str(n["label"]) ?? nid;
        const file = str(n["path"]) ?? str(n["file"]) ?? str(n["source_path"]) ?? "";
        const summary = str(n["summary"]) ?? str(n["description"]) ?? "";
        const id = `graph:${nid}`;
        const text = [name, str(n["type"]) ?? str(n["kind"]) ?? "", file, summary].filter((s) => s !== "").join("\n");
        items.push({
          id,
          kind: "code_symbol",
          scope: ctx.scope,
          tier: "derived",
          status: "active",
          supersedes: [],
          channel: "graph",
          source_path: file,
          source_sha256: sha,
          title: name,
          frontmatter_text: "",
          metadata: { applies_to: [], sensitivity: "internal", confidence: str(n["confidence"]), importance: null, author: null, updated_at: null, source_refs: file ? [file] : [] },
        });
        chunks.push({ chunk_sha256: sha256Hex(`${id}\0\0${text.replace(/\s+/g, " ")}`), item_id: id, source_path: file, source_sha256: sha, span_start: 0, span_end: text.length, heading_path: "", text, chunker_version: CHUNKER_VERSION });
      }
      for (const e of doc.edges ?? []) {
        const s = str(e["source"]) ?? str(e["from"]);
        const t = str(e["target"]) ?? str(e["to"]);
        if (!s || !t) continue;
        edges.push({ from: `graph:${s}`, to: `graph:${t}`, type: str(e["type"]) ?? "relates", channel: "graph", tombstoned: e["tombstoned"] === true });
      }
    }
    const gen = pinned.pointer.generation as string;
    const pub = pinned.pointer.publication_sha256 as string;
    return {
      id: "graph",
      version: "1",
      digest: sha256Hex(`${gen}\0${pub}`),
      inputs: [{ path: `k03:${gen}`, sha256: pub }],
      items,
      chunks,
      edges,
      meta: { k03_generation: gen, publication_sha256: pub },
    };
  },
});

/** Normalise an edge endpoint to an item id where it names one. */
export function edgeEndpointId(ref: string): string {
  if (ref.startsWith("wiki:")) return wikiItemId(ref.slice("wiki:".length));
  return ref;
}

/** The edge document (`guild.knowledge_links.v1`), with its own digest. Tombstones are loaded and kept. */
export const EDGES_SOURCE: KnowledgeSource = Object.freeze({
  id: "edges",
  version: "1",
  read(ctx: SourceContext): SourceRead {
    const file = knowledgeLinksFile(ctx.storage);
    let bytes: Buffer;
    try {
      bytes = fs.readFileSync(file);
    } catch {
      return { id: "edges", version: "1", digest: null, inputs: [], items: [], chunks: [], edges: [] };
    }
    ctx.onFileRead?.(file);
    const sha = sha256Hex(bytes);
    const edges: KnowledgeEdge[] = [];
    try {
      const doc = JSON.parse(bytes.toString("utf8")) as { links?: Array<Record<string, unknown>> };
      for (const l of doc.links ?? []) {
        const from = str(l["from"]);
        const to = str(l["to"]);
        if (!from || !to) continue;
        edges.push({ from: edgeEndpointId(from), to: edgeEndpointId(to), type: str(l["type"]) ?? str(l["kind"]) ?? "relates", channel: "edges", tombstoned: l["tombstoned"] === true });
      }
    } catch {
      /* an unreadable edge document contributes its digest and no edges */
    }
    return { id: "edges", version: "1", digest: sha, inputs: [{ path: "cache:knowledge-links.json", sha256: sha }], items: [], chunks: [], edges };
  },
});

const BUILT_IN: readonly KnowledgeSource[] = Object.freeze([WIKI_SOURCE, MEMORY_SOURCE, CANDIDATES_SOURCE, GRAPH_SOURCE, EDGES_SOURCE]);
const registered: KnowledgeSource[] = [];

/** Register an extra source. Returns the function that removes it. */
export function registerKnowledgeSource(source: KnowledgeSource): () => void {
  if ([...BUILT_IN, ...registered].some((s) => s.id === source.id)) throw new Error(`knowledge source '${source.id}' is already registered`);
  registered.push(source);
  return () => {
    const i = registered.indexOf(source);
    if (i >= 0) registered.splice(i, 1);
  };
}

export function knowledgeSources(): readonly KnowledgeSource[] {
  return [...BUILT_IN, ...registered].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
