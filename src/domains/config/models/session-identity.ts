/**
 * Session identity, the read side (KTD22, guild.session_binding.v1 and
 * guild.session_context.v1). Config reads a run's binding and frozen context to
 * report and gate model routing; lifecycle's intake writes them once per run
 * (src/domains/lifecycle/intake/session-binding.ts and session-context.ts).
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as fsReal from "node:fs";
import * as path from "node:path";

import { reservedIdentityFieldsIn, type RunBindingRecord } from "../../kernel";
import { durableGuildDir, processEnv, readRunKind } from "../../state";
import { type HostFamily } from "./provider-detect";

// ── guild.session_binding.v1 ─────────────────────────────────────────────────

/** The binding file inside a run record. */
export const SESSION_BINDING_FILE = "session-binding.json";

export type EvidenceGrade = "available" | "advertised" | "unknown";

export interface PromptComposeRef {
  dialect_id: string;
  overlay_ids: string[];
  hash: string;
}

export interface SessionBinding {
  schema_version: "guild.session_binding.v1";
  /** THIS run — never the initiative. */
  run_id: string;
  host_family: string;
  /** Adapter id / surface tuple this host presents. */
  surface: string;
  detected_at: string;
  models: { cheap?: string; mid?: string; powerful?: string };
  model_family: string;
  prompt_compose: PromptComposeRef;
  evidence: { cheap: EvidenceGrade; mid: EvidenceGrade; powerful: EvidenceGrade };
}

/** The honest unknown: not Claude, not empty-but-usable. */
export const UNKNOWN_HOST_FAMILY = "unknown";
export const UNKNOWN_MODEL_FAMILY = "unknown";

// ── Detection ────────────────────────────────────────────────────────────────

export interface DetectedSession {
  host_family: string;
  surface: string;
  model_family: string;
  evidence: SessionBinding["evidence"];
  /** Which signal identified the host; `"none"` when nothing did. */
  signal: string;
}

/**
 * Host family → model family. Deliberately a FAMILY map: it names no product, so
 * it stays correct when a provider ships a new model, and it is the only thing a
 * dialect fragment may key on.
 */
const HOST_TO_MODEL_FAMILY: Readonly<Record<string, string>> = Object.freeze({
  claude: "anthropic",
  codex: "openai",
  copilot: "openai",
  cursor: "openai",
  gemini: "google",
  antigravity: "google",
});

/**
 * Environment signals, most specific first. Each row is (env var, host family).
 * An unrecognised value never falls through to a default host.
 */
const ENV_SIGNALS: ReadonlyArray<{ env: string; family?: string; fromValue?: boolean }> = Object.freeze([
  { env: "GUILD_HOST_FAMILY", fromValue: true },
  { env: "CLAUDE_PLUGIN_ROOT", family: "claude" },
  { env: "CLAUDECODE", family: "claude" },
  { env: "CODEX_HOME", family: "codex" },
  { env: "CODEX_SANDBOX", family: "codex" },
  { env: "CURSOR_TRACE_ID", family: "cursor" },
  { env: "GEMINI_CLI", family: "gemini" },
]);

/** The model family of a registry host family, or null when the map does not name one. */
export function modelFamilyForHostFamily(hostFamily: string): string | null {
  return Object.prototype.hasOwnProperty.call(HOST_TO_MODEL_FAMILY, hostFamily) ? HOST_TO_MODEL_FAMILY[hostFamily]! : null;
}

const KNOWN_FAMILIES = new Set([...Object.keys(HOST_TO_MODEL_FAMILY), "cline", "zed", "aider", "windsurf", "pi"]);

/**
 * Detect the host family of the T0 process. Pure over `env`, so a fixture can pin
 * a Claude session and a Codex continuation without spawning either.
 */
export function detectSession(env: NodeJS.ProcessEnv = processEnv()): DetectedSession {
  for (const sig of ENV_SIGNALS) {
    const raw = env[sig.env];
    if (raw === undefined || raw === "") continue;
    const family = sig.fromValue ? raw.trim().toLowerCase() : sig.family!;
    if (sig.fromValue && !KNOWN_FAMILIES.has(family)) {
      // An explicit-but-unrecognised family is still UNKNOWN. Honouring a typo as
      // a host is how an initiative silently dispatches to the wrong provider.
      return unknownSession(`${sig.env}=${raw} (unrecognised family)`);
    }
    return {
      host_family: family,
      surface: env["GUILD_HOST_SURFACE"]?.trim() || family,
      model_family: HOST_TO_MODEL_FAMILY[family] ?? UNKNOWN_MODEL_FAMILY,
      // Family detection alone is `advertised`: the host says what it is. A live
      // catalog probe is what upgrades a tier to `available` (capability domain).
      evidence: { cheap: "advertised", mid: "advertised", powerful: "advertised" },
      signal: sig.env,
    };
  }
  return unknownSession("none");
}

function unknownSession(signal: string): DetectedSession {
  return {
    host_family: UNKNOWN_HOST_FAMILY,
    surface: UNKNOWN_HOST_FAMILY,
    model_family: UNKNOWN_MODEL_FAMILY,
    evidence: { cheap: "unknown", mid: "unknown", powerful: "unknown" },
    signal,
  };
}

/** True when the detection produced no usable host — the caller must degrade. */
export function isUnknownHost(d: Pick<DetectedSession, "host_family">): boolean {
  return d.host_family === UNKNOWN_HOST_FAMILY;
}

// ── Read / write on the run record ───────────────────────────────────────────

export function sessionBindingPath(runDir: string): string {
  return path.join(runDir, SESSION_BINDING_FILE);
}

/** Fields `guild.session_binding.v1` owns; every other R01 reserved identity field is refused. */
export const SESSION_BINDING_V1_FIELDS = Object.freeze([
  "schema_version", "run_id", "host_family", "surface", "detected_at", "models", "model_family", "prompt_compose", "evidence",
] as const);

export function readSessionBinding(runDir: string): SessionBinding | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(sessionBindingPath(runDir), "utf8")) as SessionBinding;
    if (parsed?.schema_version !== "guild.session_binding.v1") return null;
    // R01: a v1 session binding inside a run claimed as v2 is a mixed layout.
    const kind = readRunKind(runDir);
    if (kind !== null && kind !== "v1") return null;
    // R01: v1 stays host-bound; a v1 record carrying an execution identity field is refused, not trimmed.
    return reservedIdentityFieldsIn(parsed, SESSION_BINDING_V1_FIELDS).length > 0 ? null : parsed;
  } catch {
    return null;
  }
}

// ── guild.session_context.v1 ─────────────────────────────────────────────────

// ── Closed enums (§1) ────────────────────────────────────────────────────────

export type SessionHostFamily = HostFamily | "agents";

export type HostSurface =
  | "cli"
  | "app"
  | "web"
  | "api"
  | "connector"
  | "file"
  | "unknown";

export type IdentitySource =
  | "invocation_envelope"
  | "env_guild_host_id"
  | "native_adapter"
  | "host_handshake"
  | "none";

export type IdentityTrust = "asserted" | "verified";
export type IdentityConfidence = "high" | "medium" | "low";

export type TargetProviderKind =
  | "anthropic_api"
  | "anthropic_subscription"
  | "openai_api"
  | "chatgpt_subscription"
  | "gateway_bedrock"
  | "gateway_vertex"
  | "gateway_foundry"
  | "other_gateway"
  | "unknown";

export type AuthMode = "subscription" | "api_key" | "oauth" | "managed" | "unknown";

// ── Record shape (§1) ────────────────────────────────────────────────────────

export interface SessionHostBlock {
  family: SessionHostFamily;
  /** EXACTLY ONE closed-enum value; composites are schema-invalid (§2). */
  surface: HostSurface;
  adapter_id: string;
  adapter_version: string;
}

export interface SessionIdentityBlock {
  source: IdentitySource;
  trust: IdentityTrust;
  confidence: IdentityConfidence;
  /** Redacted, human-auditable basis — never secrets. */
  evidence: string;
}

export interface ExecutionTargetBlock {
  target_id: string;
  provider_kind: TargetProviderKind;
  auth_mode: AuthMode;
  /** Non-reversible digest (§6) — NEVER a raw account id/email/key. */
  account_fingerprint: string;
  /** Non-reversible digest — NEVER a raw URL with credentials. */
  endpoint_fingerprint: string;
  /** Digest of the observable org scope, or the literal "unknown" (§6). */
  org_fingerprint: string;
  tool_version: string;
}

export interface GuildSessionContextV1 {
  schema_version: "guild.session_context.v1";
  run_id: string;
  started_at: string;
  host: SessionHostBlock;
  identity: SessionIdentityBlock;
  execution_target: ExecutionTargetBlock;
  /** Only when the host exposes it; else null — never guessed (§1). */
  active_model: string | null;
  run_binding: {
    binding_ref: string;
    state: "open" | "closed";
  };
}

// ── Identity inputs (§4 precedence) ──────────────────────────────────────────

/**
 * Identity injected by the adapter that actually started the run
 * (precedence step 2 — trust `verified`).
 */
export interface NativeAdapterIdentity {
  family: SessionHostFamily;
  surface: HostSurface;
  adapter_id: string;
  adapter_version: string;
  /** Redacted basis, e.g. "host-set env CLAUDECODE=1 in the spawned process". */
  evidence: string;
}

/** Post-start probe the host answers authoritatively (step 3 — `verified`). */
export interface HostHandshakeIdentity {
  family: SessionHostFamily;
  surface?: HostSurface;
  evidence: string;
}

export interface BuildSessionContextInput {
  run_id: string;
  /** Caller-supplied RFC3339 timestamp — this module never reads a clock. */
  started_at: string;
  /** Explicit invocation-envelope host field (precedence step 1a). */
  envelope_host?: string;
  /** Env map for GUILD_HOST_ID (step 1b). Pass process.env at real call sites. */
  env?: Record<string, string | undefined>;
  /** Precedence step 2. */
  native_adapter?: NativeAdapterIdentity | null;
  /** Precedence step 3. */
  handshake?: HostHandshakeIdentity | null;
  /** Known execution-target facts; every omitted field records "unknown". */
  execution_target?: Partial<ExecutionTargetBlock>;
  /** Only when the host exposes it — never guessed. */
  active_model?: string | null;
  run_binding: { binding_ref: string; state: "open" | "closed" };
}

// ── Fingerprints (§6) ────────────────────────────────────────────────────────

/**
 * Non-reversible salted digest for account/endpoint/org identity. The salt is
 * machine-local and never shared; raw values never appear in any catalog,
 * cache, receipt, log, or diagnostic.
 */
export function makeFingerprint(raw: string, salt: string): string {
  return "fp-" + crypto.createHash("sha256").update(`${salt}\n${raw}`, "utf8").digest("hex");
}

export interface SessionContextFs {
  mkdirp(absPath: string): void;
  writeFile(absPath: string, contents: string): void;
  readFile(absPath: string): string | null;
  exists(absPath: string): boolean;
}

/** The real filesystem behind the session-context reader and writer. */
export function realSessionContextFs(): SessionContextFs {
  return {
    mkdirp: (p) => fsReal.mkdirSync(p, { recursive: true }),
    writeFile: (p, c) => fsReal.writeFileSync(p, c, "utf8"),
    readFile: (p) => (fsReal.existsSync(p) ? fsReal.readFileSync(p, "utf8") : null),
    exists: (p) => fsReal.existsSync(p),
  };
}

export function sessionContextPath(root: string, runId: string): string {
  return path.join(durableGuildDir(root), "runs", runId, "session-context.json");
}

/** Read the frozen record, or null when absent/invalid (non-throwing probe). */
export function loadSessionContext(
  root: string,
  runId: string,
  fs?: SessionContextFs
): GuildSessionContextV1 | null {
  const f = fs ?? realSessionContextFs();
  const raw = f.readFile(sessionContextPath(root, runId));
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as GuildSessionContextV1;
    if (parsed.schema_version !== "guild.session_context.v1") return null;
    if (parsed.run_id !== runId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export type { RunBindingRecord };
