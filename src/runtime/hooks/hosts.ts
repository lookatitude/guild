/**
 * The hosts the one hook entry speaks to (`guild-hook <Event> --host <id>`):
 * per host a decoder, an encoder, the registry host its evidence is recorded
 * under, and the observe gate that withholds any answer whose pairs are not
 * verified on that host.
 */

import * as fs from "node:fs";

import { deliveryVerdict, type PairLevel } from "../../adapters";
import { antigravityWorkingDir, decodeAntigravity, encodeAntigravity } from "./antigravity";
import { decodeClaudeCode, encodeClaudeCode, type EncodedHookOutput } from "./claude-code";
import { codexDelivered, decodeCodex, encodeCodex } from "./codex";
import { decodeCopilot } from "./copilot";
import { cursorDelivered, decodeCursor, encodeCursor } from "./cursor";
import type { HookEvent, MergedResult } from "./kernel";
import { decodeDevin, devinDelivered, encodeDevin } from "./devin";
import { decodeFactory } from "./factory";
import { decodeGemini, encodeGemini, geminiDelivered } from "./gemini";
import { decodeGoose, encodeGoose, gooseDelivered } from "./goose";
import { decodeShim, encodeShim, shimDelivered, type ShimHost } from "./module-shims";
import { decodeQwen } from "./qwen";

export const HOOK_HOSTS = Object.freeze(["claude", "copilot", "codex", "antigravity", "cursor", "opencode", "pi", "gemini", "qwen", "factory", "devin", "goose", "cline", "amp"] as const);
export type HookHost = (typeof HOOK_HOSTS)[number];

/** The registry host id each hook host's evidence is recorded under. */
export const HOOK_HOST_REGISTRY_ID: Readonly<Record<HookHost, string>> = Object.freeze({
  claude: "claude-code-cli",
  copilot: "github-copilot",
  codex: "codex-cli",
  antigravity: "antigravity-cli",
  cursor: "cursor",
  opencode: "opencode",
  pi: "pi-cli",
  gemini: "gemini-cli",
  qwen: "qwen-code",
  factory: "factory-droid",
  devin: "devin-desktop",
  goose: "goose",
  cline: "cline",
  amp: "amp",
});

const SHIM_HOSTS: ReadonlySet<string> = new Set(["pi", "opencode", "cline", "amp"]);
const isShimHost = (host: HookHost): host is HookHost & ShimHost => SHIM_HOSTS.has(host);

export function isHookHost(v: unknown): v is HookHost {
  return typeof v === "string" && (HOOK_HOSTS as readonly string[]).includes(v);
}

export interface HostDecoded {
  payload: Record<string, unknown>;
  /** One tool input per file when a patch tool touches several files. */
  patchCalls: Array<Record<string, unknown>> | null;
  /** The tool input was a patch string: an input patch cannot be written back into it. */
  stringInput: boolean;
}

export function decodeFor(host: HookHost, raw: string): HostDecoded {
  if (host === "codex") return decodeCodex(raw);
  if (host === "antigravity") {
    const d = decodeAntigravity(raw);
    return { payload: d.payload, patchCalls: null, stringInput: d.rewritten };
  }
  if (isShimHost(host)) return decodeShim(host, raw);
  const single = (payload: Record<string, unknown>): HostDecoded => ({ payload, patchCalls: null, stringInput: false });
  if (host === "gemini") return single(decodeGemini(raw));
  if (host === "qwen") return single(decodeQwen(raw));
  if (host === "factory") return single(decodeFactory(raw));
  if (host === "devin") return single(decodeDevin(raw));
  if (host === "goose") return single(decodeGoose(raw));
  if (host === "cursor") return { payload: decodeCursor(raw), patchCalls: null, stringInput: false };
  if (host === "copilot") {
    const d = decodeCopilot(raw);
    return { ...d, stringInput: typeof (JSON.parse(raw.trim()) as Record<string, unknown>)["tool_input"] === "string" };
  }
  return { payload: decodeClaudeCode(raw), patchCalls: null, stringInput: false };
}

/** Hosts whose payload names the project folder; the entry moves there when it starts elsewhere. */
const PAYLOAD_DIR_KEY: Readonly<Partial<Record<HookHost, string>>> = Object.freeze({ gemini: "cwd", qwen: "cwd", factory: "cwd", devin: "cwd", goose: "working_dir" });

/** The directory the hook process must run in, when the host starts it elsewhere; null to stay. */
export function workingDirFor(host: HookHost, raw: string): string | null {
  if (host === "antigravity") return antigravityWorkingDir(raw);
  const key = PAYLOAD_DIR_KEY[host];
  if (key === undefined) return null;
  try {
    const dir = (JSON.parse(raw.trim()) as Record<string, unknown>)[key];
    return typeof dir === "string" && dir.length > 0 && fs.statSync(dir).isDirectory() ? dir : null;
  } catch {
    return null;
  }
}

export function encodeFor(host: HookHost, event: HookEvent, merged: MergedResult, toolInput: Readonly<Record<string, unknown>>): EncodedHookOutput {
  if (host === "antigravity") return encodeAntigravity(event, merged);
  if (host === "codex") return encodeCodex(event, merged, toolInput);
  if (isShimHost(host)) return encodeShim(host, event, merged);
  if (host === "cursor") return encodeCursor(event, merged);
  if (host === "gemini") return encodeGemini(event, merged);
  if (host === "devin") return encodeDevin(event, merged);
  if (host === "goose") return encodeGoose(event, merged);
  return encodeClaudeCode(event, merged, toolInput);
}

/** The merged result as the host can carry it (an ask becomes a deny where the host has no ask). */
function hostDelivered(host: HookHost, merged: MergedResult): MergedResult {
  if (host === "codex") return codexDelivered(merged);
  if (isShimHost(host)) return shimDelivered(host, merged);
  if (host === "cursor") return cursorDelivered(merged);
  if (host === "gemini") return geminiDelivered(merged);
  if (host === "devin") return devinDelivered(merged);
  if (host === "goose") return gooseDelivered(merged);
  return merged;
}

/** The event-and-decision pairs an answer uses on this host. Empty means nothing is delivered. */
export function deliveredPairs(host: HookHost, event: HookEvent, merged: MergedResult): string[] {
  const m = hostDelivered(host, merged);
  switch (m.kind) {
    case "none":
      return m.exitCode !== 0 ? [`${event}:exit_code`] : [];
    case "deny":
    case "ask":
    case "block":
      return [`${event}:${m.kind}`];
    case "allow":
      return Object.keys(m.patch).length > 0 ? [`${event}:input_patch`] : [];
    case "text": {
      const out: string[] = [];
      if (m.context.length > 0) out.push(`${event}:context`);
      if (m.banner.length > 0) out.push(`${event}:banner`);
      if (m.exitCode !== 0) out.push(`${event}:exit_code`);
      return out;
    }
  }
}

export const OBSERVE_SCHEMA = "guild.hook_observe.v1" as const;

export interface ObserveRecord {
  schema_version: typeof OBSERVE_SCHEMA;
  host_id: string;
  event: HookEvent;
  /** What the kernel decided and did not deliver: a hypothetical decision. */
  hypothetical: MergedResult["kind"];
  reason: string | null;
  pairs: Record<string, PairLevel>;
}

/**
 * Encode for the host, or observe. A verified answer is delivered as the host
 * reads it. Any other answer delivers nothing: no stdout, exit 0, and one
 * `guild.hook_observe.v1` line on stderr naming the hypothetical decision.
 */
export function answerFor(host: HookHost, event: HookEvent, merged: MergedResult, toolInput: Readonly<Record<string, unknown>>): EncodedHookOutput {
  const pairs = deliveredPairs(host, event, merged);
  if (pairs.length === 0) return encodeFor(host, event, merged, toolInput);
  const hostId = HOOK_HOST_REGISTRY_ID[host];
  const verdict = deliveryVerdict(hostId, pairs);
  if (verdict.deliver) return encodeFor(host, event, merged, toolInput);
  const record: ObserveRecord = {
    schema_version: OBSERVE_SCHEMA,
    host_id: hostId,
    event,
    hypothetical: merged.kind,
    reason: "reason" in merged ? merged.reason : null,
    pairs: verdict.levels,
  };
  return { stdout: "", stderr: `${JSON.stringify(record)}\n`, exitCode: 0 };
}
