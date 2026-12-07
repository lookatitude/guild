/**
 * src/domains/config/adapter-fallback-ladders.ts
 *
 * P1-L0 FOUNDATION - C3: the per-host fallback-ladder rung table for the four
 * runtime-adapter surfaces, plus the degradation-receipt shape.
 *
 * Contract authority (SoT):
 *   .guild/spec/universal-host-p1.md Section 11 (runtime adapters + minimum-loss ladder)
 *   .guild/plan/universal-host-p1.md Foundation-contract specifications C3
 *   .guild/wiki/decisions/universal-host-p1-l0-foundation-contracts.md (ADR-addendum)
 *
 * CONTRACT: pure types + the frozen rung table + a pure `resolveRung()` + a receipt
 * factory + validators. No I/O, no clock, never throws.
 */

import { HOST_IDS, type HostId } from "./host-registry-schema";
import { sealSet } from "../kernel";

// ---------------------------------------------------------------------------
// Rungs + surfaces
// ---------------------------------------------------------------------------

/** The minimum-loss ladder, strongest -> weakest. Lower index = less loss. */
export const RUNGS = Object.freeze(["native", "wrapped", "bridged", "emulated", "degraded"] as const);
export type Rung = (typeof RUNGS)[number];

/** The four adapter surfaces P1 fills. */
export const ADAPTER_SURFACES = Object.freeze(["interaction", "session", "semantic_tool", "browser"] as const);
export type AdapterSurface = (typeof ADAPTER_SURFACES)[number];

/** Loss rank for a rung (0 = native/no-loss ... 4 = degraded/total-loss). */
export function rungLoss(r: Rung): number {
  return RUNGS.indexOf(r);
}

// ---------------------------------------------------------------------------
// The rung table (verbatim from the gated C3 contract)
//   agents-file / pi-cli / antigravity-cli / app-host rungs are INFERRED.
//   The verified-multi-host new hosts (cursor / github-copilot / opencode / rovo-dev
//   new-CLI; kiro / qoder / trae new-IDE) are ALSO INFERRED — off-box target rows with
//   no live-host verification yet (L0 ADR §1.2). New-CLI hosts take the wrapped-CLI
//   posture from their inferred capability row; new-IDE hosts DEREFERENCE agents-file
//   (adapter_binding: "agents-file") so their rungs mirror agents-file exactly. L2/L7
//   refine these once an operator box verifies the host.
// ---------------------------------------------------------------------------

export const FALLBACK_LADDER_TABLE: Record<AdapterSurface, Record<HostId, Rung>> = {
  interaction: {
    "claude-code-cli": "native", // AskUserQuestion
    "codex-cli": "wrapped", // CLI prompt
    "agents-file": "bridged", // file-bus / instruction file
    "pi-cli": "wrapped", // VERIFIED on-host 2026-06-16: print mode
    "antigravity-cli": "wrapped", // VERIFIED on-host 2026-06-16: print mode
    "claude-code-app": "degraded",
    "claude-code-web": "degraded",
    "codex-app": "degraded",
    "claude-ai-connector": "degraded",
    // new-CLI (INFERRED) — wrapper CLI prompt
    cursor: "wrapped",
    "github-copilot": "wrapped",
    opencode: "wrapped",
    "rovo-dev": "wrapped",
    // new-IDE (INFERRED) — dereference agents-file (bridged file-bus / instruction file)
    kiro: "bridged",
    qoder: "bridged",
    trae: "bridged",
    // added in 3.4.0 (INFERRED): the CLIs take the wrapped-CLI posture; Devin is an app
    "gemini-cli": "wrapped",
    "devin-desktop": "bridged",
    "factory-droid": "wrapped",
    "qwen-code": "wrapped",
    "cline": "wrapped",
    "amp": "wrapped",
    "goose": "wrapped",
    "aider": "wrapped",
  },
  session: {
    "claude-code-cli": "native", // session id/resume
    "codex-cli": "wrapped", // run-dir state
    "agents-file": "emulated", // re-bootstrap through instruction file
    "pi-cli": "native", // VERIFIED on-host 2026-06-16: --resume/-r + --session-id + --fork
    "antigravity-cli": "wrapped", // VERIFIED on-host 2026-06-16: --continue/-c + --conversation <id>
    "claude-code-app": "degraded",
    "claude-code-web": "degraded",
    "codex-app": "degraded",
    "claude-ai-connector": "degraded",
    // new-CLI (INFERRED) — no native session in the inferred caps row; re-bootstrap
    cursor: "emulated",
    "github-copilot": "emulated",
    opencode: "emulated",
    "rovo-dev": "emulated",
    // new-IDE (INFERRED) — mirror agents-file (re-bootstrap through the instruction file)
    kiro: "emulated",
    qoder: "emulated",
    trae: "emulated",
    // added in 3.4.0 (INFERRED): the CLIs take the wrapped-CLI posture; Devin is an app
    "gemini-cli": "emulated",
    "devin-desktop": "emulated",
    "factory-droid": "emulated",
    "qwen-code": "emulated",
    "cline": "emulated",
    "amp": "emulated",
    "goose": "emulated",
    "aider": "emulated",
  },
  semantic_tool: {
    "claude-code-cli": "native", // tool names
    "codex-cli": "bridged", // name map
    "agents-file": "bridged", // instruction/file-bus name map
    "pi-cli": "bridged", // VERIFIED on-host 2026-06-16: read/bash/edit/write + --tools allowlist
    "antigravity-cli": "bridged",
    "claude-code-app": "degraded",
    "claude-code-web": "degraded",
    "codex-app": "degraded",
    "claude-ai-connector": "degraded",
    // new-CLI (INFERRED) — tool-name map over the wrapper
    cursor: "bridged",
    "github-copilot": "bridged",
    opencode: "bridged",
    "rovo-dev": "bridged",
    // new-IDE (INFERRED) — mirror agents-file (instruction/file-bus name map)
    kiro: "bridged",
    qoder: "bridged",
    trae: "bridged",
    // added in 3.4.0 (INFERRED): the CLIs take the wrapped-CLI posture; Devin is an app
    "gemini-cli": "bridged",
    "devin-desktop": "bridged",
    "factory-droid": "bridged",
    "qwen-code": "bridged",
    "cline": "bridged",
    "amp": "bridged",
    "goose": "bridged",
    "aider": "bridged",
  },
  browser: {
    "claude-code-cli": "bridged", // chrome-devtools MCP
    "codex-cli": "bridged", // MCP
    "agents-file": "degraded", // none
    "pi-cli": "degraded", // VERIFIED on-host 2026-06-16: no browser tool in help output
    "antigravity-cli": "native", // host browser control - still inferred until live-host confirmation
    "claude-code-app": "degraded",
    "claude-code-web": "degraded",
    "codex-app": "degraded",
    "claude-ai-connector": "degraded",
    // new-CLI (INFERRED) — inferred caps row has no browser tool
    cursor: "degraded",
    "github-copilot": "degraded",
    opencode: "degraded",
    "rovo-dev": "degraded",
    // new-IDE (INFERRED) — mirror agents-file (none)
    kiro: "degraded",
    qoder: "degraded",
    trae: "degraded",
    // added in 3.4.0 (INFERRED): the CLIs take the wrapped-CLI posture; Devin is an app
    "gemini-cli": "degraded",
    "devin-desktop": "degraded",
    "factory-droid": "degraded",
    "qwen-code": "degraded",
    "cline": "degraded",
    "amp": "degraded",
    "goose": "degraded",
    "aider": "degraded",
  },
};

/**
 * The hosts with at least one still-INFERRED rung (not fully live-verified).
 * Remove a host here once ALL its cells are live-verified.
 */
export const INFERRED_HOSTS = sealSet([
  "agents-file",
  "pi-cli",
  "antigravity-cli",
  "claude-code-app",
  "claude-code-web",
  "codex-app",
  "claude-ai-connector",
  // verified-multi-host new hosts — off-box target rows, no live-host verification yet.
  "cursor",
  "github-copilot",
  "opencode",
  "rovo-dev",
  "kiro",
  "qoder",
  "trae",
  // added in 3.4.0 (rungs not yet live-verified).
  "gemini-cli",
  "devin-desktop",
  "factory-droid",
  "qwen-code",
  "cline",
  "amp",
  "goose",
  "aider",
], "INFERRED_HOSTS");

export function isHostInferred(host: HostId): boolean {
  return INFERRED_HOSTS.has(host);
}

// ---------------------------------------------------------------------------
// Resolution + degradation receipt
// ---------------------------------------------------------------------------

/** A degradation receipt - written whenever a surface resolves a rung for a host. */
export interface DegradationReceipt {
  schema_version: "guild.degradation_receipt.v1";
  surface: AdapterSurface;
  host: HostId | string;
  rung: Rung;
  /** True when the chosen rung is below `native` (i.e. some loss was recorded). */
  degraded: boolean;
  /** True when the rung is an INFERRED (off-box) value. */
  inferred: boolean;
  reason: string;
}

/**
 * Resolve the rung for a (surface, host) and produce a degradation receipt. An UNKNOWN
 * host degrades to `degraded` and records - never silently assumes a capability.
 * Deterministic; never throws.
 */
export function resolveRung(surface: AdapterSurface, host: HostId | string): DegradationReceipt {
  const known = (HOST_IDS as readonly string[]).includes(host);
  if (!known) {
    return {
      schema_version: "guild.degradation_receipt.v1",
      surface,
      host,
      rung: "degraded",
      degraded: true,
      inferred: false,
      reason: `unknown host "${host}" - no ladder entry; degraded + recorded (minimum-loss rule)`,
    };
  }
  const hid = host as HostId;
  const rung = FALLBACK_LADDER_TABLE[surface][hid];
  const inferred = isHostInferred(hid);
  return {
    schema_version: "guild.degradation_receipt.v1",
    surface,
    host: hid,
    rung,
    degraded: rungLoss(rung) > 0,
    inferred,
    reason: `${surface}@${hid} resolves to "${rung}"${inferred ? " (INFERRED - verify at live-host availability)" : ""}`,
  };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const RUNG_SET = new Set<string>(RUNGS);
const SURFACE_SET = new Set<string>(ADAPTER_SURFACES);

/** Validate a degradation receipt. Never throws. */
export function validateDegradationReceipt(value: unknown): ValidationResult {
  const errors: string[] = [];
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { valid: false, errors: ["degradation receipt must be a non-null object"] };
  }
  const o = value as Record<string, unknown>;
  if (o["schema_version"] !== "guild.degradation_receipt.v1") {
    errors.push(`schema_version must be "guild.degradation_receipt.v1"; got ${JSON.stringify(o["schema_version"])}`);
  }
  if (typeof o["surface"] !== "string" || !SURFACE_SET.has(o["surface"] as string)) {
    errors.push(`surface must be one of ${ADAPTER_SURFACES.join("|")}; got ${JSON.stringify(o["surface"])}`);
  }
  if (typeof o["host"] !== "string" || (o["host"] as string).trim() === "") {
    errors.push("host must be a non-empty string");
  }
  if (typeof o["rung"] !== "string" || !RUNG_SET.has(o["rung"] as string)) {
    errors.push(`rung must be one of ${RUNGS.join("|")}; got ${JSON.stringify(o["rung"])}`);
  }
  if (typeof o["degraded"] !== "boolean") errors.push("degraded must be a boolean");
  if (typeof o["inferred"] !== "boolean") errors.push("inferred must be a boolean");
  if (typeof o["reason"] !== "string" || (o["reason"] as string).trim() === "") {
    errors.push("reason must be a non-empty string");
  }
  return { valid: errors.length === 0, errors };
}

/** Validate the full ladder table: every surface x every host id present + a valid rung. */
export function validateLadderTableComplete(): ValidationResult {
  const errors: string[] = [];
  for (const surface of ADAPTER_SURFACES) {
    const row = FALLBACK_LADDER_TABLE[surface];
    if (!row) {
      errors.push(`missing surface row ${surface}`);
      continue;
    }
    for (const host of HOST_IDS) {
      const rung = row[host];
      if (!rung || !RUNG_SET.has(rung)) {
        errors.push(`ladder[${surface}][${host}] must be a valid rung; got ${JSON.stringify(rung)}`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}
