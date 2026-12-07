/**
 * Every host family's adapter map (`guild.adapter_map.v2`) and the adapter lock,
 * with no domain imports, so the hook bundle can read them.
 */

import LOCK from "../adapter.lock.json";
import AGENTS_MAP from "../agents/map.json";
import AIDER_MAP from "../aider/map.json";
import AMP_MAP from "../amp/map.json";
import ANTIGRAVITY_MAP from "../antigravity/map.json";
import CLAUDE_MAP from "../claude/map.json";
import CLINE_MAP from "../cline/map.json";
import CODEX_MAP from "../codex/map.json";
import COPILOT_MAP from "../copilot/map.json";
import CURSOR_MAP from "../cursor/map.json";
import DEVIN_MAP from "../devin/map.json";
import FACTORY_MAP from "../factory/map.json";
import GEMINI_MAP from "../gemini/map.json";
import GOOSE_MAP from "../goose/map.json";
import KIRO_MAP from "../kiro/map.json";
import OPENCODE_MAP from "../opencode/map.json";
import PI_MAP from "../pi/map.json";
import QODER_MAP from "../qoder/map.json";
import QWEN_MAP from "../qwen/map.json";
import ROVO_MAP from "../rovo/map.json";
import TRAE_MAP from "../trae/map.json";

export const ADAPTER_LOCK_SCHEMA = "guild.adapter_lock.v2" as const;
export const ADAPTER_MAP_SCHEMA = "guild.adapter_map.v2" as const;

/** How Guild registers its hook entry with a host. */
export const REGISTER_KINDS = Object.freeze(["plugin-manifest", "json-hooks-file", "module-shim", "none"] as const);
export type RegisterKind = (typeof REGISTER_KINDS)[number];

/** The fields a decoded payload carries, each named by the host's own key, or null where the host has none. */
export const DECODE_FIELDS = Object.freeze(["session_key", "cwd", "tool", "input", "result", "call_id", "agent_id"] as const);
export type DecodeField = (typeof DECODE_FIELDS)[number];

export interface AdapterMap {
  schema_version: typeof ADAPTER_MAP_SCHEMA;
  family: string;
  host_ids: readonly string[];
  /** `dist/<tree>` package directories this family's hosts install from. */
  package_trees: readonly string[];
  /** Surface -> path inside the package. The projector copies exactly these. */
  projects: Readonly<Record<string, string>>;
  runtime: readonly string[];
  /** Globs a package of this family must never contain (KTD28: no domain copies). */
  never_projects: readonly string[];
  rungs: string;
  register: RegisterKind;
  /**
   * The hook entry's codec for this host (`--host <id>`), or null when Guild has
   * none. TRAP: a codec behaviour change must bump `revision`; the revision is in
   * the adapter digest, so every proof bound to the old digest drops to documented.
   */
  codec: { id: string; revision: number } | null;
  /** Where the host reads hook registrations, as its documentation states. */
  hooks_config: string | null;
  /** Guild event -> the host's event name, or null where the host has none. */
  events: Readonly<Record<string, string | null>>;
  /** Decoded field -> the host payload key carrying it, or null. */
  decode: Readonly<Record<DecodeField, string | null>>;
  /** Guild event -> decision -> where the host reads it (`path`, `path=value`, `stderr`, `stdout`, `exit`). */
  encode: Readonly<Record<string, Readonly<Record<string, string>>>>;
  surfaces: Readonly<Record<"mcp" | "skills" | "agents" | "commands" | "instructions", string | null>>;
}

export const PAIR_LEVELS = Object.freeze(["declared", "documented", "verified"] as const);
export type PairLevel = (typeof PAIR_LEVELS)[number];

/** One event-and-decision pair on one host, with the proof that sets its level. */
export interface PairEvidence {
  host_id: string;
  /** `<GuildEvent>:<decision>`; decision is observe | deny | ask | input_patch | context | banner | block | exit_code. */
  pair: string;
  level: PairLevel;
  proof: string;
  /** A verified proof is bound to these; null on a pair that is not verified. */
  host_version_range: string | null;
  surface: string;
  platform: string | null;
  adapter_digest: string | null;
}

export interface LockFamily {
  host_ids: string[];
  map: string;
  rungs: unknown;
  evidence: PairEvidence[];
}

export interface AdapterLock {
  schema_version: string;
  revision: number;
  rung_names: string[];
  pair_levels: string[];
  families: Record<string, LockFamily>;
}

export const ADAPTER_LOCK = LOCK as unknown as AdapterLock;

export const ADAPTER_MAPS: Readonly<Record<string, AdapterMap>> = Object.freeze({
  claude: CLAUDE_MAP,
  codex: CODEX_MAP,
  agents: AGENTS_MAP,
  pi: PI_MAP,
  antigravity: ANTIGRAVITY_MAP,
  cursor: CURSOR_MAP,
  copilot: COPILOT_MAP,
  opencode: OPENCODE_MAP,
  rovo: ROVO_MAP,
  kiro: KIRO_MAP,
  qoder: QODER_MAP,
  trae: TRAE_MAP,
  gemini: GEMINI_MAP,
  devin: DEVIN_MAP,
  factory: FACTORY_MAP,
  qwen: QWEN_MAP,
  cline: CLINE_MAP,
  amp: AMP_MAP,
  goose: GOOSE_MAP,
  aider: AIDER_MAP,
} as unknown as Record<string, AdapterMap>);
