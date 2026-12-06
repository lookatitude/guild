/**
 * The knowledge egress gate: every network call the knowledge store makes
 * (embedding a document, embedding a query, uploading a document to a team
 * store, a remote search) goes through here.
 *
 * Consent is bound to a destination, not to a provider or a key: a call is made
 * only when the canonical destination (scheme, host, port, path) is in the
 * project's consented list. Changing the configured endpoint changes the
 * destination, so calls stop until that new destination is consented to. A key
 * being present is not consent.
 *
 * Text leaves only after two checks made here, not by the caller: a sensitivity
 * filter (an item above the ceiling is refused) and the shared redaction pass
 * (secrets and private paths), applied to documents and query text alike.
 */

import { redact } from "../scrub/scrub-redact";

export type EgressPurpose = "embed_document" | "embed_query" | "upload_document" | "remote_search";

/** Sensitivity labels in ascending order; an unknown label reads as internal. */
export const EGRESS_SENSITIVITY_ORDER = Object.freeze(["public", "internal", "confidential", "restricted"] as const);
export type EgressSensitivity = (typeof EGRESS_SENSITIVITY_ORDER)[number];

export function sensitivityRank(label: string | null | undefined): number {
  const i = EGRESS_SENSITIVITY_ORDER.indexOf(String(label ?? "internal").toLowerCase() as EgressSensitivity);
  return i < 0 ? 1 : i;
}

export class EgressConsentError extends Error {
  readonly destination: string;
  constructor(destination: string, setting = "embeddings.consented_destinations") {
    super(`no consent for knowledge egress to ${destination}; add it to ${setting} to allow it`);
    this.name = "EgressConsentError";
    this.destination = destination;
  }
}

export class EgressSensitivityError extends Error {
  constructor(label: string, ceiling: string) {
    super(`refused knowledge egress of ${label} text (ceiling ${ceiling})`);
    this.name = "EgressSensitivityError";
  }
}

/**
 * The destination a URL names: lower-case scheme and host, explicit port, path
 * without a trailing slash. Query strings, fragments and credentials are not part
 * of a destination; a URL carrying credentials is refused.
 */
export function canonicalDestination(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error(`not a URL: ${JSON.stringify(url)}`);
  }
  const pg = u.protocol === "postgres:" || u.protocol === "postgresql:";
  if (u.protocol !== "https:" && u.protocol !== "http:" && !pg) throw new Error(`unsupported egress scheme ${u.protocol}`);
  if (u.username || u.password) throw new Error("an egress URL must not carry credentials");
  if (u.hostname === "") throw new Error(`an egress URL needs a host: ${JSON.stringify(url)}`);
  const port = u.port || (pg ? "5432" : u.protocol === "https:" ? "443" : "80");
  const p = u.pathname.replace(/\/+$/, "") || "/";
  return `${pg ? "postgres:" : u.protocol}//${u.hostname.toLowerCase()}:${port}${p}`;
}

export interface EgressText {
  text: string;
  /** The item's sensitivity label; absent reads as internal. */
  sensitivity?: string | null;
}

export interface PreparedEgressText {
  text: string;
  /** Secret-pattern matches and private paths replaced. */
  redactions: number;
}

/** Classify and scrub one text for egress. Throws when its label is above the ceiling. */
export function prepareEgressText(t: EgressText, ceiling: string): PreparedEgressText {
  const label = String(t.sensitivity ?? "internal").toLowerCase();
  if (sensitivityRank(label) > sensitivityRank(ceiling)) throw new EgressSensitivityError(label, ceiling);
  const r = redact(t.text);
  return { text: r.out, redactions: r.secrets.length + r.opPaths };
}

export type EgressFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface KnowledgeEgressGateOptions {
  /** Destinations the project consented to (any URL form; compared canonically). */
  consented: readonly string[];
  /** Highest sensitivity that may leave (default internal). */
  maxSensitivity?: string;
  /** The transport; defaults to the runtime's fetch. Only the gate holds it. */
  fetch?: EgressFetch;
  /** The setting that lists consented destinations, named in a refusal. */
  setting?: string;
}

export interface EgressRequest<T> {
  url: string;
  purpose: EgressPurpose;
  texts: readonly EgressText[];
  headers?: Record<string, string>;
  /** Build the JSON body from the scrubbed texts. */
  body: (texts: string[]) => unknown;
  /** Read the response JSON. */
  parse: (json: unknown) => T;
}

/** A request whose response status the caller handles (team-store APIs). */
export interface EgressHttpRequest {
  url: string;
  /**
   * The consented destination this request belongs to, when the URL is a path
   * under it (a store's API). The URL must lie under it.
   */
  destination?: string;
  purpose: EgressPurpose;
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  /** Text that leaves with the request; classified and scrubbed first. */
  texts?: readonly EgressText[];
  headers?: Record<string, string>;
  /** The JSON body, built from the scrubbed texts; absent sends no body. */
  body?: (texts: string[]) => unknown;
  signal?: AbortSignal;
}

export interface EgressHttpResponse {
  ok: boolean;
  status: number;
  json: unknown;
}

export interface EgressLogEntry {
  destination: string;
  purpose: EgressPurpose;
  texts: number;
  redactions: number;
}

export interface KnowledgeEgressGate {
  readonly consented: readonly string[];
  readonly maxSensitivity: string;
  allows(url: string): boolean;
  send<T>(req: EgressRequest<T>): Promise<T>;
  /** One HTTP request through the gate; the caller reads the status. */
  request(req: EgressHttpRequest): Promise<EgressHttpResponse>;
  /**
   * For a transport the gate does not hold (a database wire protocol): check
   * consent for the destination and classify and scrub the texts. The caller
   * opens its connection only after this returns, and sends only the returned texts.
   */
  release(url: string, purpose: EgressPurpose, texts?: readonly EgressText[]): string[];
  /** True when `url` is the destination `base` names or a path under it, and `base` is consented. */
  allowsUnder(base: string, url: string): boolean;
  /** Calls that left, in order. */
  readonly log: readonly EgressLogEntry[];
}

export function createKnowledgeEgressGate(opts: KnowledgeEgressGateOptions): KnowledgeEgressGate {
  const consented = opts.consented.flatMap((d) => {
    try {
      return [canonicalDestination(d)];
    } catch {
      return [];
    }
  });
  const maxSensitivity = String(opts.maxSensitivity ?? "internal").toLowerCase();
  const log: EgressLogEntry[] = [];
  const allows = (url: string): boolean => {
    try {
      return consented.includes(canonicalDestination(url));
    } catch {
      return false;
    }
  };
  const under = (base: string, url: string): string => {
    const b = canonicalDestination(base);
    const u = canonicalDestination(url);
    if (u !== b && !u.startsWith(b.endsWith("/") ? b : `${b}/`)) throw new Error(`${url} is not under the destination ${base}`);
    return b;
  };
  const release = (url: string, purpose: EgressPurpose, texts: readonly EgressText[] = [], base?: string): string[] => {
    const destination = base ? under(base, url) : canonicalDestination(url);
    if (!consented.includes(destination)) throw new EgressConsentError(destination, opts.setting);
    const prepared = texts.map((t) => prepareEgressText(t, maxSensitivity));
    log.push({ destination, purpose, texts: prepared.length, redactions: prepared.reduce((n, p) => n + p.redactions, 0) });
    return prepared.map((p) => p.text);
  };
  return {
    consented,
    maxSensitivity,
    log,
    allows,
    release: (url, purpose, texts) => release(url, purpose, texts),
    allowsUnder(base: string, url: string): boolean {
      try {
        return consented.includes(under(base, url));
      } catch {
        return false;
      }
    },
    async request(req: EgressHttpRequest): Promise<EgressHttpResponse> {
      const texts = release(req.url, req.purpose, req.texts, req.destination);
      const transport = opts.fetch ?? (globalThis.fetch as unknown as EgressFetch | undefined);
      if (!transport) throw new Error("this runtime has no fetch");
      const res = await transport(req.url, {
        method: req.method,
        headers: { ...(req.body ? { "content-type": "application/json" } : {}), ...(req.headers ?? {}) },
        ...(req.body ? { body: JSON.stringify(req.body(texts)) } : {}),
        ...(req.signal ? { signal: req.signal } : {}),
      });
      let json: unknown = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }
      return { ok: res.ok, status: res.status, json };
    },
    async send<T>(req: EgressRequest<T>): Promise<T> {
      const destination = canonicalDestination(req.url);
      if (!consented.includes(destination)) throw new EgressConsentError(destination, opts.setting);
      const prepared = req.texts.map((t) => prepareEgressText(t, maxSensitivity));
      const transport = opts.fetch ?? (globalThis.fetch as unknown as EgressFetch | undefined);
      if (!transport) throw new Error("this runtime has no fetch");
      const res = await transport(req.url, {
        method: "POST",
        headers: { "content-type": "application/json", ...(req.headers ?? {}) },
        body: JSON.stringify(req.body(prepared.map((p) => p.text))),
      });
      log.push({ destination, purpose: req.purpose, texts: prepared.length, redactions: prepared.reduce((n, p) => n + p.redactions, 0) });
      if (!res.ok) throw new Error(`knowledge egress to ${destination} failed with HTTP ${res.status}`);
      return req.parse(await res.json());
    },
  };
}
