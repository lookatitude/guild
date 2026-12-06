/**
 * The workspace composite store. From the workspace root it queries the
 * workspace's own snapshot and each child's snapshot IN PLACE, keeping what
 * federation did: children come from the workspace manifest, a child with no
 * wiki is skipped, the optional scope filter names one child, and every result
 * is labelled with the root it came from, so two children with a page at the
 * same relative path stay distinct. Nothing from a child is copied.
 *
 * A project reaches its siblings the same way, by asking for workspace scope.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir, LAYOUT_3_ACTIVATION, layout3Active, type LayoutActivation } from "../../state";
import type { KnowledgeHit, KnowledgeQuery, KnowledgeResult } from "../model/store-model";
import { createLocalStore, type LocalStoreOptions } from "./store-local";
import { wikiDirOf } from "../sources/store-sources";

interface ManifestChild {
  name?: unknown;
  path?: unknown;
  has_wiki?: unknown;
}

export interface WorkspaceMember {
  label: string;
  root: string;
}

/** The workspace root and the children its manifest lists that have a wiki. */
export function workspaceMembers(workspaceRoot: string, scope?: string): WorkspaceMember[] {
  const manifestPath = path.join(durableGuildDir(workspaceRoot), "workspace.json");
  let children: ManifestChild[] = [];
  try {
    const doc = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as { sub_guilds?: ManifestChild[] };
    children = Array.isArray(doc.sub_guilds) ? doc.sub_guilds : [];
  } catch {
    children = [];
  }
  const out: WorkspaceMember[] = [];
  if (scope === undefined) out.push({ label: "workspace", root: workspaceRoot });
  for (const c of children) {
    if (typeof c.name !== "string" || typeof c.path !== "string") continue;
    if (scope !== undefined && c.name !== scope) continue;
    const root = path.resolve(workspaceRoot, c.path);
    const hasWiki = c.has_wiki === false ? false : fs.existsSync(path.join(durableGuildDir(root), "wiki"));
    if (!hasWiki) continue;
    out.push({ label: c.name, root });
  }
  return out;
}

/** The workspace root whose manifest lists `projectRoot` as a child, or null. */
export function findWorkspaceRoot(projectRoot: string): string | null {
  const target = path.resolve(projectRoot);
  let dir = path.dirname(target);
  for (;;) {
    const manifest = path.join(durableGuildDir(dir), "workspace.json");
    if (fs.existsSync(manifest)) {
      try {
        const doc = JSON.parse(fs.readFileSync(manifest, "utf8")) as { sub_guilds?: ManifestChild[] };
        if ((doc.sub_guilds ?? []).some((c) => typeof c.path === "string" && path.resolve(dir, c.path) === target)) return dir;
      } catch {
        /* unreadable manifest: keep walking */
      }
    }
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export interface WorkspaceQueryOptions extends Omit<LocalStoreOptions, "root" | "storage"> {
  /** Restrict to one child by its manifest name. */
  scope?: string;
}

/**
 * Query every member of a workspace in place and merge, labelling each hit with
 * its root. A member that is not active or has no wiki contributes nothing.
 */
export function queryWorkspaceSync(workspaceRoot: string, q: KnowledgeQuery, opts: WorkspaceQueryOptions = {}): KnowledgeResult {
  const activation: LayoutActivation = opts.activation ?? LAYOUT_3_ACTIVATION;
  const hits: KnowledgeHit[] = [];
  const sources: KnowledgeResult["sources"] = [];
  let verified = true;
  let age = 0;
  let directive: string | null = null;
  let degraded: string | null = null;
  for (const m of workspaceMembers(workspaceRoot, opts.scope)) {
    if (!layout3Active(m.root, activation)) continue;
    const store = createLocalStore({ ...opts, root: m.root, activation });
    if (!wikiDirOf(store.storage) && m.label !== "workspace") continue;
    const r = store.querySync(q);
    verified &&= r.verified;
    age = Math.max(age, r.cache_age_s);
    directive ??= r.directive;
    degraded ??= r.degraded_reason ?? null;
    for (const s of r.sources) sources.push({ ...s, root: m.root });
    for (const h of r.hits) hits.push({ ...h, root: m.root, root_label: m.label });
  }
  hits.sort((a, b) => Number(a.unapproved) - Number(b.unapproved) || b.score - a.score || (a.id < b.id ? -1 : 1));
  return { hits: hits.slice(0, Math.max(1, Math.min(q.limit ?? 10, 200))), snapshot_key: null, verified, cache_age_s: age, directive, sources, backend: "bm25", degraded_reason: degraded };
}

/** A project query with workspace scope: the project's workspace and all its children, siblings included. */
export function queryWithWorkspaceScope(projectRoot: string, q: KnowledgeQuery, opts: WorkspaceQueryOptions = {}): KnowledgeResult {
  const ws = findWorkspaceRoot(projectRoot);
  if (!ws) return createLocalStore({ ...opts, root: projectRoot }).querySync(q);
  return queryWorkspaceSync(ws, q, opts);
}
