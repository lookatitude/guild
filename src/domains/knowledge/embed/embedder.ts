/**
 * Embedders for `recall.backend: hybrid`. Nothing is bundled: a local endpoint
 * when configured, or a hosted API, and only through the knowledge egress gate,
 * which holds the transport and refuses a destination the project has not
 * consented to. A key being present is not consent.
 *
 * Adding a provider: an embedder (id, model, destination, embed) here and a
 * destination the gate can check.
 */

import {
  createKnowledgeEgressGate,
  type EgressFetch,
  type EgressPurpose,
  type EgressText,
  type KnowledgeEgressGate,
} from "../../security";
// Types only: the config resolver is loaded lazily, on the first call that needs it.
import type { EmbeddingsPolicy, readEmbeddingsPolicy as ReadEmbeddingsPolicy } from "../../config";
import { processEnv } from "../../state";

type ConfigModule = { readEmbeddingsPolicy: typeof ReadEmbeddingsPolicy };

export interface Embedder {
  /** Store key for this model's vectors: `<provider>/<model>`. */
  readonly id: string;
  readonly provider: "local" | "hosted";
  readonly model: string;
  /** The URL the embedder sends to. */
  readonly endpoint: string;
  readonly gate: KnowledgeEgressGate;
  /** Embed texts in order; every vector is L2-normalized. */
  embed(texts: readonly EgressText[], purpose: EgressPurpose): Promise<Float32Array[]>;
}

/** Ollama's embed endpoint on the loopback interface. */
export const DEFAULT_LOCAL_EMBED_ENDPOINT = "http://127.0.0.1:11434/api/embed";
export const DEFAULT_HOSTED_EMBED_ENDPOINT = "https://api.openai.com/v1/embeddings";

export function normalizeVector(v: ArrayLike<number>): Float32Array {
  const out = new Float32Array(v.length);
  let n = 0;
  for (let i = 0; i < v.length; i++) n += Number(v[i]) * Number(v[i]);
  const norm = Math.sqrt(n) || 1;
  for (let i = 0; i < v.length; i++) out[i] = Number(v[i]) / norm;
  return out;
}

/** Vectors from either response shape: `{ embeddings: [[...]] }` or `{ data: [{ embedding: [...] }] }`. */
export function parseEmbeddingResponse(json: unknown, expected: number): Float32Array[] {
  const doc = (json ?? {}) as { embeddings?: unknown; data?: unknown };
  let rows: unknown[] | null = null;
  if (Array.isArray(doc.embeddings)) rows = doc.embeddings;
  else if (Array.isArray(doc.data)) {
    const data = [...(doc.data as Array<{ embedding?: unknown; index?: number }>)].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    rows = data.map((d) => d.embedding);
  }
  if (!rows || rows.length !== expected) throw new Error(`embedding response holds ${rows?.length ?? 0} vectors for ${expected} texts`);
  const dims = new Set<number>();
  const out = rows.map((r) => {
    if (!Array.isArray(r) || r.length === 0 || !r.every((x) => typeof x === "number" && Number.isFinite(x))) throw new Error("embedding response holds a malformed vector");
    dims.add(r.length);
    return normalizeVector(r as number[]);
  });
  if (dims.size > 1) throw new Error("embedding response mixes vector dimensions");
  return out;
}

const BATCH = 32;

function gatedEmbedder(spec: { provider: "local" | "hosted"; model: string; endpoint: string; gate: KnowledgeEgressGate; headers: Record<string, string> }): Embedder {
  return {
    id: `${spec.provider}/${spec.model}`,
    provider: spec.provider,
    model: spec.model,
    endpoint: spec.endpoint,
    gate: spec.gate,
    async embed(texts, purpose) {
      const out: Float32Array[] = [];
      for (let i = 0; i < texts.length; i += BATCH) {
        const batch = texts.slice(i, i + BATCH);
        out.push(
          ...(await spec.gate.send({
            url: spec.endpoint,
            purpose,
            texts: batch,
            headers: spec.headers,
            body: (scrubbed) => ({ model: spec.model, input: scrubbed }),
            parse: (json) => parseEmbeddingResponse(json, batch.length),
          })),
        );
      }
      return out;
    },
  };
}

/** A local endpoint (Ollama or any server answering the same request shape). */
export function createLocalEndpointEmbedder(opts: { model: string; endpoint?: string; gate: KnowledgeEgressGate }): Embedder {
  return gatedEmbedder({ provider: "local", model: opts.model, endpoint: opts.endpoint || DEFAULT_LOCAL_EMBED_ENDPOINT, gate: opts.gate, headers: {} });
}

/** A hosted embeddings API (OpenAI request shape), authorized by a key from the environment. */
export function createHostedEmbedder(opts: { model: string; endpoint?: string; apiKey: string; gate: KnowledgeEgressGate }): Embedder {
  return gatedEmbedder({ provider: "hosted", model: opts.model, endpoint: opts.endpoint || DEFAULT_HOSTED_EMBED_ENDPOINT, gate: opts.gate, headers: { authorization: `Bearer ${opts.apiKey}` } });
}

export interface EmbedderResolution {
  embedder: Embedder | null;
  /** Why there is no embedder; null when there is one. */
  reason: string | null;
}

export interface ResolveEmbedderOptions {
  env?: NodeJS.ProcessEnv;
  /** The gate's transport (tests). */
  fetch?: EgressFetch;
}

/** The model id (`<provider>/<model>`) a root's settings configure, without building an embedder; null for none. */
export function configuredEmbeddingModelId(root: string): string | null {
  try {
    const { readEmbeddingsPolicy } = require("../../config") as ConfigModule;
    const p = readEmbeddingsPolicy(root);
    return p.provider === "none" || p.model === "" ? null : `${p.provider}/${p.model}`;
  } catch {
    return null;
  }
}

/** The embedder a root's settings configure, behind a gate built from its consent list. */
export function resolveEmbedder(root: string, opts: ResolveEmbedderOptions = {}): EmbedderResolution {
  let policy: EmbeddingsPolicy;
  try {
    // Lazy require: the pure knowledge path never loads the config resolver.
    const { readEmbeddingsPolicy } = require("../../config") as ConfigModule;
    policy = readEmbeddingsPolicy(root);
  } catch (err) {
    return { embedder: null, reason: `embeddings settings unreadable: ${(err as Error).message}` };
  }
  if (policy.provider === "none") return { embedder: null, reason: "no embedder configured (embeddings.provider is none)" };
  if (policy.model === "") return { embedder: null, reason: "no embedding model configured (embeddings.model is empty)" };
  const gate = createKnowledgeEgressGate({ consented: policy.consented_destinations, maxSensitivity: policy.max_sensitivity, ...(opts.fetch ? { fetch: opts.fetch } : {}) });
  try {
    if (policy.provider === "local") return { embedder: createLocalEndpointEmbedder({ model: policy.model, endpoint: policy.endpoint, gate }), reason: null };
    const key = (opts.env ?? processEnv())[policy.api_key_env];
    if (!key) return { embedder: null, reason: `hosted embedder has no key in ${policy.api_key_env}` };
    return { embedder: createHostedEmbedder({ model: policy.model, endpoint: policy.endpoint, apiKey: key, gate }), reason: null };
  } catch (err) {
    return { embedder: null, reason: (err as Error).message };
  }
}
