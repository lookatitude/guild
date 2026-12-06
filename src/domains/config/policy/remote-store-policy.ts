/**
 * The `remote_store.*` keys: which team store a root reads and its CI job
 * publishes to, the destinations the project consented to send knowledge text
 * to, and the whole-query deadline with the retention period it bounds.
 *
 * Read from `.guild/settings.json`; a missing block, key or a value of the
 * wrong type reads the default (provider none). A retention period under ten
 * times the query deadline is refused, not corrected: a reader may hold a
 * generation for its whole deadline, and the generation it holds must outlive it.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir } from "../../state";
import { DEFAULTS } from "../settings/config-defaults";

export type RemoteStoreProviderKind = "none" | "pgvector" | "qdrant";

export interface RemoteStorePolicy {
  readonly provider: RemoteStoreProviderKind;
  /** postgres://host:port/db for pgvector, http(s)://host:port for qdrant; no credentials. */
  readonly url: string;
  /** Team namespace: the first part of every remote item id. */
  readonly namespace: string;
  /** This repo's configured name in the store. */
  readonly repo_id: string;
  /** Database role (pgvector); unused by qdrant. */
  readonly user: string;
  /** Environment variable holding the password (pgvector) or API key (qdrant). */
  readonly credential_env: string;
  /** Whole-query deadline the remote client enforces across all of a query's requests. */
  readonly query_deadline_ms: number;
  /** How long a replaced generation is kept after the switch. */
  readonly retention_seconds: number;
  /** Highest item sensitivity uploaded or sent in a query. */
  readonly max_sensitivity: string;
  /** Destinations the project consented to. */
  readonly consented_destinations: readonly string[];
}

export class RemoteStoreConfigError extends Error {
  constructor(message: string) {
    super(`remote_store: ${message}`);
    this.name = "RemoteStoreConfigError";
  }
}

/** Retention must be at least this many query deadlines. */
export const RETENTION_DEADLINE_RATIO = 10;

export const DEFAULT_REMOTE_STORE_POLICY: RemoteStorePolicy = Object.freeze({
  ...DEFAULTS.remote_store,
  consented_destinations: Object.freeze([...DEFAULTS.remote_store.consented_destinations]) as readonly string[],
}) as RemoteStorePolicy;

const PROVIDERS: readonly string[] = ["none", "pgvector", "qdrant"];
const SENSITIVITIES: readonly string[] = ["public", "internal", "confidential", "restricted"];
/** Namespace and repo id: lower-case words joined by hyphens; they are part of collection names. */
export const REMOTE_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,62})$/;
const str = (v: unknown): v is string => typeof v === "string";
const posInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;

/** The policy a settings block reads as. Never throws; see `remoteStorePolicyProblems`. */
export function remoteStorePolicyFrom(block: unknown): RemoteStorePolicy {
  const b = block !== null && typeof block === "object" && !Array.isArray(block) ? (block as Record<string, unknown>) : {};
  const d = DEFAULT_REMOTE_STORE_POLICY;
  const consent = Array.isArray(b["consented_destinations"]) ? (b["consented_destinations"] as unknown[]).filter(str) : d.consented_destinations;
  return Object.freeze({
    provider: str(b["provider"]) && PROVIDERS.includes(b["provider"]) ? (b["provider"] as RemoteStoreProviderKind) : d.provider,
    url: str(b["url"]) ? b["url"].trim() : d.url,
    namespace: str(b["namespace"]) ? b["namespace"].trim() : d.namespace,
    repo_id: str(b["repo_id"]) ? b["repo_id"].trim() : d.repo_id,
    user: str(b["user"]) ? b["user"].trim() : d.user,
    credential_env: str(b["credential_env"]) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(b["credential_env"]) ? b["credential_env"] : d.credential_env,
    query_deadline_ms: posInt(b["query_deadline_ms"]) ? b["query_deadline_ms"] : d.query_deadline_ms,
    retention_seconds: posInt(b["retention_seconds"]) ? b["retention_seconds"] : d.retention_seconds,
    max_sensitivity: str(b["max_sensitivity"]) && SENSITIVITIES.includes(b["max_sensitivity"]) ? b["max_sensitivity"] : d.max_sensitivity,
    consented_destinations: Object.freeze([...consent]),
  });
}

/** Why a configured store is refused; empty when it is usable or provider is none. */
export function remoteStorePolicyProblems(p: RemoteStorePolicy): string[] {
  if (p.provider === "none") return [];
  const out: string[] = [];
  if (p.url === "") out.push("url is empty");
  if (!REMOTE_NAME_RE.test(p.namespace)) out.push(`namespace ${JSON.stringify(p.namespace)} must be lower-case letters, digits and hyphens`);
  if (!REMOTE_NAME_RE.test(p.repo_id)) out.push(`repo_id ${JSON.stringify(p.repo_id)} must be lower-case letters, digits and hyphens`);
  if (p.retention_seconds * 1000 < RETENTION_DEADLINE_RATIO * p.query_deadline_ms) {
    out.push(`retention_seconds (${p.retention_seconds}) must be at least ${RETENTION_DEADLINE_RATIO} times query_deadline_ms (${p.query_deadline_ms} ms)`);
  }
  return out;
}

/** The policy, or a refusal naming every problem. */
export function validRemoteStorePolicy(p: RemoteStorePolicy): RemoteStorePolicy {
  const problems = remoteStorePolicyProblems(p);
  if (problems.length > 0) throw new RemoteStoreConfigError(problems.join("; "));
  return p;
}

/** The root's remote-store policy, unvalidated. */
export function readRemoteStorePolicy(root: string): RemoteStorePolicy {
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(durableGuildDir(root), "settings.json"), "utf8")) as Record<string, unknown>;
    return remoteStorePolicyFrom(settings["remote_store"]);
  } catch {
    return DEFAULT_REMOTE_STORE_POLICY;
  }
}
