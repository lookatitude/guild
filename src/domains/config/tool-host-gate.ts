/**
 * The host gate for project tools.
 *
 * A project tool is only as safe as the PreToolUse deny that guards its approval
 * file and its call-time pin. Anything that depends on enforcement is refused on
 * a host whose deny pair is not verified (KTD5: unverified fails closed). The
 * pair is verified when the host's registry row is verified AND its capability
 * row records both the PreToolUse hook and the deny decision. Today that is
 * Claude Code CLI and Codex CLI.
 */

import { getRegistryEntry } from "./host-registry";
import { hostKindToRegistryId } from "./host-id-namespace";
import { detectSession, isUnknownHost } from "./models/session-identity";
import { processEnv } from "../state";

/** The registry host id this process runs under, or null when no host is detected. */
export function sessionHostId(env: NodeJS.ProcessEnv = processEnv()): string | null {
  const detected = detectSession(env);
  if (isUnknownHost(detected)) return null;
  if (getRegistryEntry(detected.surface) !== null) return detected.surface;
  return hostKindToRegistryId(detected.host_family);
}

/** True when the host's PreToolUse/deny pair is verified. */
export function denyPairVerified(hostId: string | null | undefined): boolean {
  if (!hostId) return false;
  const row = getRegistryEntry(hostId);
  if (row === null || row.provenance !== "verified") return false;
  return row.capabilities.hooks.pre_tool_use === true && row.capabilities.permissions.deny === true;
}

export type ToolHostVerdict = { ok: true; host: string } | { ok: false; reason: string };

/** The gate every project tool call passes before anything runs. */
export function toolHostGate(env: NodeJS.ProcessEnv = processEnv()): ToolHostVerdict {
  const host = sessionHostId(env);
  if (host === null) return { ok: false, reason: "project tools need a detected host; none was detected (unknown hosts fail closed)" };
  if (!denyPairVerified(host)) {
    return { ok: false, reason: `project tools are refused on ${host}: its PreToolUse deny is not verified` };
  }
  return { ok: true, host };
}
