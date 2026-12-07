/**
 * src/adapters/core/host-run-envelope.ts — parse a wrapped host's machine-readable
 * stdout (Claude `-p --output-format json`, Codex `exec --json`) into the
 * result text, the native session id and the reported usage.
 *
 * Text-mode stdout carries neither a session id nor usage on either host, so
 * the wrapper asks for the envelope and reads these here. Anything that is not
 * a recognized envelope falls back to the raw text with usage unavailable.
 * Missing counters are null, never zero.
 */

export type HostEnvelopeKind = "claude_json" | "codex_jsonl";

/** Counters in one shared semantics: input is inclusive; cache and reasoning are subsets. */
export interface HostRunUsage {
  input_inclusive: number | null;
  output: number | null;
  cache_read_subset: number | null;
  cache_write_subset: number | null;
  reasoning_subset: number | null;
  /** Host-reported spend estimate (Claude only); never derived from a price table. */
  cost_usd: number | null;
}

export interface HostRunEnvelope {
  envelope: HostEnvelopeKind | "text";
  /** The model's final message text; the raw stdout when no envelope was recognized. */
  text: string;
  session_id: string | null;
  usage: HostRunUsage | null;
  /** Why usage is null or incomplete; null when every counter was reported. */
  usage_reason: string | null;
  /** A failure the host reported only inside the envelope; null when none. */
  error: string | null;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function count(v: unknown): number | null {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;
}

function sessionId(v: unknown): string | null {
  return typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v) ? v : null;
}

function usageReason(u: HostRunUsage): string | null {
  return u.input_inclusive === null || u.output === null ? "host reported partial usage" : null;
}

function claudeUsage(result: Record<string, unknown>): HostRunUsage | null {
  const raw = result["usage"];
  if (!isObj(raw)) return null;
  // Anthropic input_tokens excludes cache reads and writes; inclusive input adds them.
  const base = count(raw["input_tokens"]);
  const cacheRead = count(raw["cache_read_input_tokens"]);
  const cacheWrite = count(raw["cache_creation_input_tokens"]);
  const details = isObj(raw["output_tokens_details"]) ? raw["output_tokens_details"] : {};
  const cost = result["total_cost_usd"];
  return {
    input_inclusive: base !== null && cacheRead !== null && cacheWrite !== null ? base + cacheRead + cacheWrite : null,
    output: count(raw["output_tokens"]),
    cache_read_subset: cacheRead,
    cache_write_subset: cacheWrite,
    reasoning_subset: count(details["thinking_tokens"]),
    cost_usd: typeof cost === "number" && Number.isFinite(cost) && cost >= 0 ? cost : null,
  };
}

function parseClaude(stdout: string): HostRunEnvelope | null {
  let doc: unknown;
  try {
    doc = JSON.parse(stdout.trim());
  } catch {
    return null;
  }
  // `--output-format json` prints one result object; tolerate a stream-json array.
  const result = Array.isArray(doc) ? [...doc].reverse().find((r) => isObj(r) && r["type"] === "result") : doc;
  if (!isObj(result) || result["type"] !== "result") return null;
  const usage = claudeUsage(result);
  const errors = Array.isArray(result["errors"]) ? result["errors"].filter((e): e is string => typeof e === "string") : [];
  const failed = result["is_error"] === true || errors.length > 0;
  return {
    envelope: "claude_json",
    error: failed ? errors.join("; ") || String(result["subtype"] ?? "host reported an error") : null,
    text: typeof result["result"] === "string" ? result["result"] : "",
    session_id: sessionId(result["session_id"]),
    usage,
    usage_reason: usage === null ? "host did not report usage" : usageReason(usage),
  };
}

function parseCodex(stdout: string): HostRunEnvelope | null {
  const rows: Record<string, unknown>[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (isObj(row)) rows.push(row);
    } catch {
      // Non-JSON lines (warnings) are not part of the event stream.
    }
  }
  if (!rows.some((r) => r["type"] === "thread.started" || r["type"] === "turn.completed")) return null;
  let session: string | null = null;
  let text = "";
  let usage: HostRunUsage | null = null;
  let turns = 0;
  const errors: string[] = [];
  for (const row of rows) {
    const err = row["type"] === "error" ? row : row["type"] === "turn.failed" && isObj(row["error"]) ? row["error"] : null;
    if (err !== null) errors.push(typeof err["message"] === "string" ? err["message"] : "host reported an error");
    if (row["type"] === "thread.started" && session === null) session = sessionId(row["thread_id"]);
    if (row["type"] === "item.completed" && isObj(row["item"]) && row["item"]["type"] === "agent_message" && typeof row["item"]["text"] === "string") {
      text = row["item"]["text"];
    }
    if (row["type"] === "turn.completed" && isObj(row["usage"])) {
      turns++;
      const u = row["usage"];
      // OpenAI input_tokens already includes cached input; reasoning is part of output.
      const next: HostRunUsage = {
        input_inclusive: count(u["input_tokens"]),
        output: count(u["output_tokens"]),
        cache_read_subset: count(u["cached_input_tokens"]),
        cache_write_subset: count(u["cache_write_input_tokens"]),
        reasoning_subset: count(u["reasoning_output_tokens"]),
        cost_usd: null,
      };
      usage = usage === null ? next : sumUsage([usage, next]).usage;
    }
  }
  return {
    envelope: "codex_jsonl",
    error: errors.length > 0 ? errors.join("; ") : null,
    text,
    session_id: session,
    usage,
    usage_reason: usage === null ? "host did not report usage" : turns > 0 ? usageReason(usage) : null,
  };
}

/** Parse host stdout; never throws. */
export function parseHostRunEnvelope(kind: HostEnvelopeKind | null, stdout: string): HostRunEnvelope {
  const parsed = kind === "claude_json" ? parseClaude(stdout) : kind === "codex_jsonl" ? parseCodex(stdout) : null;
  if (parsed) return parsed;
  return {
    envelope: "text",
    text: stdout,
    session_id: null,
    usage: null,
    error: null,
    usage_reason: kind === null ? "host has no machine-readable envelope" : "host output was not a recognized envelope",
  };
}

function add(a: number | null, b: number | null): number | null {
  return a === null || b === null ? null : a + b;
}

/** Sum per-spawn usage. A counter any spawn did not report is null in the sum. */
export function sumUsage(parts: Array<HostRunUsage | null>): { usage: HostRunUsage | null; complete: boolean } {
  if (parts.length === 0 || parts.every((p) => p === null)) return { usage: null, complete: false };
  const nil: HostRunUsage = { input_inclusive: null, output: null, cache_read_subset: null, cache_write_subset: null, reasoning_subset: null, cost_usd: null };
  const first = parts[0] ?? nil;
  const usage = parts.slice(1).reduce<HostRunUsage>((acc, p) => {
    const q = p ?? nil;
    return {
      input_inclusive: add(acc.input_inclusive, q.input_inclusive),
      output: add(acc.output, q.output),
      cache_read_subset: add(acc.cache_read_subset, q.cache_read_subset),
      cache_write_subset: add(acc.cache_write_subset, q.cache_write_subset),
      reasoning_subset: add(acc.reasoning_subset, q.reasoning_subset),
      cost_usd: add(acc.cost_usd, q.cost_usd),
    };
  }, { ...first });
  return { usage, complete: parts.every((p) => p !== null) };
}
