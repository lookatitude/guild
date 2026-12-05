/**
 * The knowledge egress gate: every network call the knowledge store makes
 * (embedding a document, embedding a query) goes through here.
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

import { redact } from "./scrub-redact";

export type EgressPurpose = "embed_document" | "embed_query";

/** Sensitivity labels in ascending order; an unknown label reads as internal. */
export const EGRESS_SENSITIVITY_ORDER = Object.freeze(["public", "internal", "confidential", "restricted"] as const);
export type EgressSensitivity = (typeof EGRESS_SENSITIVITY_ORDER)[number];

export function sensitivityRank(label: string | null | undefined): number {
  const i = EGRESS_SENSITIVITY_ORDER.indexOf(String(label ?? "internal").toLowerCase() as EgressSensitivity);
  return i < 0 ? 1 : i;
}

export class EgressConsentError extends Error {
  readonly destination: string;
  constructor(destination: string) {
    super(`no consent for knowledge egress to ${destination}; add it to embeddings.consented_destinations to allow it`);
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
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error(`unsupported egress scheme ${u.protocol}`);
  if (u.username || u.password) throw new Error("an egress URL must not carry credentials");
  const port = u.port || (u.protocol === "https:" ? "443" : "80");
  const p = u.pathname.replace(/\/+$/, "") || "/";
  return `${u.protocol}//${u.hostname.toLowerCase()}:${port}${p}`;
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

export type EgressFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface KnowledgeEgressGateOptions {
  /** Destinations the project consented to (any URL form; compared canonically). */
  consented: readonly string[];
  /** Highest sensitivity that may leave (default internal). */
  maxSensitivity?: string;
  /** The transport; defaults to the runtime's fetch. Only the gate holds it. */
  fetch?: EgressFetch;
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
  return {
    consented,
    maxSensitivity,
    log,
    allows,
    async send<T>(req: EgressRequest<T>): Promise<T> {
      const destination = canonicalDestination(req.url);
      if (!consented.includes(destination)) throw new EgressConsentError(destination);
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
