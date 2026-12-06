/**
 * The `embeddings.*` keys: which embedder serves `recall.backend: hybrid`, and
 * the destinations the project consented to send knowledge text to. Read from
 * `.guild/settings.json`; a missing block, key or a value of the wrong type
 * reads the default (provider none, no consent).
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { durableGuildDir } from "../../state";
import { DEFAULTS } from "../settings/config-defaults";

export type EmbeddingProviderKind = "none" | "local" | "hosted";

export interface EmbeddingsPolicy {
  readonly provider: EmbeddingProviderKind;
  /** Endpoint URL; empty selects the provider's default endpoint. */
  readonly endpoint: string;
  /** Model id; empty means no embedder. */
  readonly model: string;
  /** Environment variable holding the hosted provider's key. */
  readonly api_key_env: string;
  /** Highest item sensitivity sent for embedding. */
  readonly max_sensitivity: string;
  /** Destinations the project consented to. */
  readonly consented_destinations: readonly string[];
}

export const DEFAULT_EMBEDDINGS_POLICY: EmbeddingsPolicy = Object.freeze({
  ...DEFAULTS.embeddings,
  consented_destinations: Object.freeze([...DEFAULTS.embeddings.consented_destinations]) as readonly string[],
}) as EmbeddingsPolicy;

const PROVIDERS: readonly string[] = ["none", "local", "hosted"];
const SENSITIVITIES: readonly string[] = ["public", "internal", "confidential", "restricted"];
const str = (v: unknown): v is string => typeof v === "string";

export function embeddingsPolicyFrom(block: unknown): EmbeddingsPolicy {
  const b = block !== null && typeof block === "object" && !Array.isArray(block) ? (block as Record<string, unknown>) : {};
  const d = DEFAULT_EMBEDDINGS_POLICY;
  const consent = Array.isArray(b["consented_destinations"]) ? (b["consented_destinations"] as unknown[]).filter(str) : d.consented_destinations;
  return Object.freeze({
    provider: str(b["provider"]) && PROVIDERS.includes(b["provider"]) ? (b["provider"] as EmbeddingProviderKind) : d.provider,
    endpoint: str(b["endpoint"]) ? b["endpoint"].trim() : d.endpoint,
    model: str(b["model"]) ? b["model"].trim() : d.model,
    api_key_env: str(b["api_key_env"]) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(b["api_key_env"]) ? b["api_key_env"] : d.api_key_env,
    max_sensitivity: str(b["max_sensitivity"]) && SENSITIVITIES.includes(b["max_sensitivity"]) ? b["max_sensitivity"] : d.max_sensitivity,
    consented_destinations: Object.freeze([...consent]),
  });
}

/** The root's embeddings policy. */
export function readEmbeddingsPolicy(root: string): EmbeddingsPolicy {
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(durableGuildDir(root), "settings.json"), "utf8")) as Record<string, unknown>;
    return embeddingsPolicyFrom(settings["embeddings"]);
  } catch {
    return DEFAULT_EMBEDDINGS_POLICY;
  }
}
