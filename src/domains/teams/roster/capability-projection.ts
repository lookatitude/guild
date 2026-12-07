/**
 * Host-native projection of project capabilities, reconciled against a ledger.
 *
 * Opt-in per project (`capabilities.projection`, default off): stale generated
 * files are a risk, so nothing is projected unless a team asks for it.
 *
 * The ledger records every file (and every `.mcp.json` entry) the projection
 * wrote, with the hash of what it wrote. At SessionStart the reconcile:
 *   - writes a definition that is new or changed, into a file it owns;
 *   - removes an owned file whose definition was deleted or narrowed out of
 *     this project (a workspace definition no longer marked scope: workspace);
 *   - never touches a file it does not own: an existing target it did not
 *     write is a collision and is reported; an owned file a person edited is
 *     left in place, reported, and released from the ledger.
 *
 * A projected file grants nothing: dispatch re-reads the definition and checks
 * authority every time. Project tools reach the host only as an MCP entry that
 * runs `guild tool mcp <name>`, the broker that checks the approval pin.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { policyValue, resolvePolicy } from "../../config";
import { createGuildStorage, discoverGuild, layout3Active, LAYOUT_3_ACTIVATION, type LayoutActivation } from "../../state";
import { resolveCapabilities, type CapabilityEntry } from "./capability-resolve";

export const PROJECTION_LEDGER_SCHEMA = "guild.capability_projection_ledger.v1" as const;
export const PROJECTION_MARKER = "generated_by: guild.capability_projection.v1";
export const PROJECTION_POLICY_KEY = "capabilities.projection";
/** Prefix of every MCP entry the projection owns in the host config. */
export const PROJECTED_MCP_PREFIX = "guild-tool-";

export type ProjectionHost = "claude";

export interface ProjectionLedger {
  schema_version: typeof PROJECTION_LEDGER_SCHEMA;
  host: ProjectionHost;
  /** Root-relative file path -> sha256 of the bytes the projection wrote. */
  files: Record<string, string>;
  /** `.mcp.json` server key -> sha256 of the entry the projection wrote. */
  mcp: Record<string, string>;
}

export interface ProjectionReport {
  enabled: boolean;
  reason?: string;
  written: string[];
  removed: string[];
  collisions: string[];
  released: string[];
}

export interface ProjectionOptions {
  /** Any directory inside the Guild root. */
  cwd: string;
  host?: ProjectionHost;
  /** Absolute plugin root, for the broker entry an mcp tool gets. */
  pluginRoot: string;
  activation?: LayoutActivation;
  /** Overrides the policy key (tests). */
  enabled?: boolean;
  /** The node binary the broker entry runs under. */
  nodeCommand?: string;
}

const sha = (data: string | Buffer): string => crypto.createHash("sha256").update(data).digest("hex");

export function projectionLedgerPath(root: string, host: ProjectionHost): string {
  return createGuildStorage(root, { activeRoot: root, profile: "standalone" }).cache("projection", `${host}.json`);
}

export function readProjectionLedger(root: string, host: ProjectionHost): ProjectionLedger {
  try {
    const doc = JSON.parse(fs.readFileSync(projectionLedgerPath(root, host), "utf8")) as Partial<ProjectionLedger>;
    if (doc.schema_version === PROJECTION_LEDGER_SCHEMA && doc.host === host && doc.files && doc.mcp) return doc as ProjectionLedger;
  } catch {
    /* none yet */
  }
  return { schema_version: PROJECTION_LEDGER_SCHEMA, host, files: {}, mcp: {} };
}

function writeLedger(root: string, ledger: ProjectionLedger): void {
  const file = projectionLedgerPath(root, ledger.host);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(ledger, null, 2) + "\n", "utf8");
}

/**
 * The projected agent text: the definition with the ownership marker added and
 * Guild-only keys (`tools`, `scope`) dropped, because a host reads `tools:` as
 * its own tool allow-list.
 */
export function projectedAgentText(source: string): string {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/.exec(source);
  if (m === null) return source;
  const kept: string[] = [];
  let dropping = false;
  for (const line of (m[1] ?? "").split(/\r?\n/)) {
    if (/^(tools|scope)\s*:/.test(line)) {
      dropping = true;
      continue;
    }
    if (dropping && /^(\s+|-\s)/.test(line)) continue;
    dropping = false;
    kept.push(line);
  }
  kept.push(PROJECTION_MARKER);
  return `---\n${kept.join("\n")}\n---${m[2] ?? "\n"}${source.slice(m[0].length)}`;
}

function listFiles(dir: string, rel = ""): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel === "" ? e.name : path.join(rel, e.name);
    if (e.isDirectory()) out.push(...listFiles(dir, r));
    else if (e.isFile()) out.push(r);
  }
  return out;
}

/** Root-relative path -> bytes the projection wants on disk. */
function desiredFiles(agents: CapabilityEntry[], skills: CapabilityEntry[]): Map<string, Buffer> {
  const want = new Map<string, Buffer>();
  for (const a of agents) {
    if (a.home === "plugin") continue;
    want.set(path.join(".claude", "agents", `${a.name}.md`), Buffer.from(projectedAgentText(fs.readFileSync(a.file, "utf8")), "utf8"));
  }
  for (const s of skills) {
    const dir = path.dirname(s.file);
    for (const rel of listFiles(dir)) want.set(path.join(".claude", "skills", s.name, rel), fs.readFileSync(path.join(dir, rel)));
  }
  return want;
}

function brokerEntry(name: string, pluginRoot: string, node: string): Record<string, unknown> {
  return { type: "stdio", command: node, args: [path.join(pluginRoot, "runtime", "guild.js"), "tool", "mcp", name], env: {} };
}

function readJsonObject(file: string): Record<string, unknown> | null {
  try {
    const doc = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    return typeof doc === "object" && doc !== null && !Array.isArray(doc) ? (doc as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function removeEmptyParents(file: string, stopAt: string): void {
  let dir = path.dirname(file);
  while (dir.startsWith(stopAt + path.sep) && dir !== stopAt) {
    try {
      if (fs.readdirSync(dir).length > 0) return;
      fs.rmdirSync(dir);
    } catch {
      return;
    }
    dir = path.dirname(dir);
  }
}

function projectionEnabled(root: string, wsRoot: string | null, override: boolean | undefined): boolean {
  if (override !== undefined) return override;
  try {
    return policyValue(resolvePolicy({ cwd: root, workspaceRoot: wsRoot, overlayFile: null }), PROJECTION_POLICY_KEY) === true;
  } catch {
    return false;
  }
}

/** Reconcile the host folders with the current definitions. Idempotent. */
export function reconcileProjection(opts: ProjectionOptions): ProjectionReport {
  const host = opts.host ?? "claude";
  const root = discoverGuild(opts.cwd).activeRoot;
  const report: ProjectionReport = { enabled: false, written: [], removed: [], collisions: [], released: [] };
  if (!layout3Active(root, opts.activation ?? LAYOUT_3_ACTIVATION)) {
    report.reason = "layout 3 capabilities are not active on this root";
    return report;
  }
  const set = resolveCapabilities(root);
  const ledger = readProjectionLedger(root, host);
  const enabled = projectionEnabled(root, set.workspace_root, opts.enabled);
  report.enabled = enabled;
  if (!enabled) report.reason = `${PROJECTION_POLICY_KEY} is off`;

  // Disabled projection removes what it owns: turning it off must not leave stale files.
  const want = enabled ? desiredFiles(set.agents, set.skills) : new Map<string, Buffer>();
  const node = opts.nodeCommand ?? "node";
  const wantMcp = new Map<string, Record<string, unknown>>();
  if (enabled) for (const t of set.tools) if (t.tool_kind === "mcp") wantMcp.set(`${PROJECTED_MCP_PREFIX}${t.name}`, brokerEntry(t.name, opts.pluginRoot, node));

  for (const [rel, bytes] of want) {
    const abs = path.join(root, rel);
    const owned = ledger.files[rel];
    const exists = fs.existsSync(abs);
    if (exists) {
      const current = sha(fs.readFileSync(abs));
      if (owned === undefined) {
        if (current !== sha(bytes)) report.collisions.push(rel);
        continue;
      }
      if (current !== owned) {
        delete ledger.files[rel];
        report.released.push(rel);
        continue;
      }
      if (current === sha(bytes)) continue;
    }
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, bytes);
    ledger.files[rel] = sha(bytes);
    report.written.push(rel);
  }
  for (const [rel, hash] of Object.entries(ledger.files)) {
    if (want.has(rel)) continue;
    const abs = path.join(root, rel);
    delete ledger.files[rel];
    if (!fs.existsSync(abs)) continue;
    if (sha(fs.readFileSync(abs)) !== hash) {
      report.released.push(rel);
      continue;
    }
    fs.rmSync(abs);
    removeEmptyParents(abs, path.join(root, ".claude"));
    report.removed.push(rel);
  }

  // `.mcp.json`: entry-level ownership inside a shared file.
  const mcpFile = path.join(root, ".mcp.json");
  if (wantMcp.size > 0 || Object.keys(ledger.mcp).length > 0) {
    const doc = readJsonObject(mcpFile) ?? (fs.existsSync(mcpFile) ? null : {});
    if (doc === null) {
      report.collisions.push(".mcp.json (unreadable; left untouched)");
    } else {
      const servers = (typeof doc["mcpServers"] === "object" && doc["mcpServers"] !== null ? doc["mcpServers"] : {}) as Record<string, unknown>;
      let changed = false;
      for (const [key, entry] of wantMcp) {
        const current = servers[key];
        const owned = ledger.mcp[key];
        const next = sha(JSON.stringify(entry));
        if (current !== undefined) {
          const cur = sha(JSON.stringify(current));
          if (owned === undefined) {
            if (cur !== next) report.collisions.push(`.mcp.json#${key}`);
            continue;
          }
          if (cur !== owned) {
            delete ledger.mcp[key];
            report.released.push(`.mcp.json#${key}`);
            continue;
          }
          if (cur === next) continue;
        }
        servers[key] = entry;
        ledger.mcp[key] = next;
        report.written.push(`.mcp.json#${key}`);
        changed = true;
      }
      for (const [key, hash] of Object.entries(ledger.mcp)) {
        if (wantMcp.has(key)) continue;
        delete ledger.mcp[key];
        if (servers[key] === undefined) continue;
        if (sha(JSON.stringify(servers[key])) !== hash) {
          report.released.push(`.mcp.json#${key}`);
          continue;
        }
        delete servers[key];
        report.removed.push(`.mcp.json#${key}`);
        changed = true;
      }
      if (changed) {
        doc["mcpServers"] = servers;
        fs.writeFileSync(mcpFile, JSON.stringify(doc, null, 2) + "\n", "utf8");
      }
    }
  }
  writeLedger(root, ledger);
  return report;
}
