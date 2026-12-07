#!/usr/bin/env -S npx tsx
/**
 * hooks/prompt-gate.ts
 *
 * Event:   UserPromptSubmit
 * Purpose: Two responsibilities, in priority order. This is the port of
 *          hooks/check-skill-coverage.sh, which now only runs this file.
 *
 *          1. The lifecycle gate (issue #59): deterministic detection that a
 *             session with an active run stopped routing work through skills.
 *             When it produces a block or a correction, that envelope is this
 *             hook's ONLY stdout and the nudge below is skipped.
 *          2. The domain-coverage nudge: one line, at most once per session,
 *             when the prompt names a domain with no shipped specialist
 *             template. Coverage is read from templates/specialists/ at run
 *             time, never from a list in this file.
 *
 * Stdin:   JSON — the UserPromptSubmit payload.
 * Stdout:  Empty, the gate envelope (JSON), or the one-line nudge; never two.
 * Exit:    Always 0 — a block travels in the envelope, not the exit code.
 */

import { defineHook, hookExit } from "../src/runtime/hooks/hook-io.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { readHookStdin } from "../src/runtime/hooks/hook-io.js";
import { resolveGuildRoot } from "../src/domains/state/index.js";
import { ensureStorageLayout } from "../src/domains/state/index.js";
import { main as lifecycleGate } from "./lifecycle-gate.js";
import { resolvePluginRoot } from "../src/domains/kernel";

/** Per-session "already nudged" markers. A fixed path so every host process of a session agrees. */
const LOCK_DIR = "/tmp";
const LOCK_PREFIX = "guild-skill-nudge-";
const STALE_LOCK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Keyword to domain. The association is hand-authored (nothing derives "react
 * implies frontend" from a filename); the covered-or-not verdict never is.
 */
const NUDGE_DOMAINS: ReadonlyArray<{ template: string; label: string; pattern: RegExp }> = Object.freeze([
  { template: "frontend", label: "frontend / UI engineering", pattern: /\bfrontend\b|\bui component\b|\breact\b|\bvue\b|\bangular\b|\bsvelte\b|\bcss\b|\bstylesheet\b/ },
  { template: "data-analytics", label: "data / analytics engineering", pattern: /\bdata analytics\b|\bdata pipeline\b|\bdata warehouse\b|\bspark\b|\bdbt\b|\bairflow\b|\betl\b|\bdashboard analytics\b/ },
  { template: "ml-ai-engineering", label: "ML / AI engineering", pattern: /\bml engineering\b|\bmodel training\b|\bpytorch\b|\btensorflow\b|\bneural network\b|\bml pipeline\b|\bmlops\b/ },
]);

/** The nudge line for a prompt, or null when every domain it names is covered. */
export function nudgeFor(prompt: string, templatesDir: string): string | null {
  const lower = prompt.toLowerCase();
  for (const d of NUDGE_DOMAINS) {
    if (fs.existsSync(path.join(templatesDir, `${d.template}.md`))) continue;
    if (!d.pattern.test(lower)) continue;
    return `[Guild] No specialist covers "${d.label}" yet. The closest available specialists are Architect and Backend. Use /guild:guild to compose a team — or propose a new specialist via /guild:plan (team is composed as a plan sub-step).`;
  }
  return null;
}

function removeStaleLocks(now: number): void {
  try {
    for (const name of fs.readdirSync(LOCK_DIR)) {
      if (!name.startsWith(LOCK_PREFIX)) continue;
      const file = path.join(LOCK_DIR, name);
      try {
        if (now - fs.statSync(file).mtimeMs > STALE_LOCK_MS) fs.unlinkSync(file);
      } catch {
        // Another process removed it, or it is not ours to remove.
      }
    }
  } catch {
    // An unreadable temp dir only means the markers accumulate.
  }
}

/** Run `fn` and return what it wrote to stdout instead of letting it out. */
async function captureStdout(fn: () => unknown): Promise<string> {
  const chunks: string[] = [];
  const previous = process.stdout.write;
  process.stdout.write = ((chunk: string | Uint8Array): boolean => {
    chunks.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  }) as typeof process.stdout.write;
  try {
    await fn();
  } finally {
    process.stdout.write = previous;
  }
  return chunks.join("");
}

/** Only a complete, well-formed gate envelope is forwarded as a decision. */
export function isGateEnvelope(text: string): boolean {
  let d: unknown;
  try {
    d = JSON.parse(text);
  } catch {
    return false;
  }
  if (d === null || typeof d !== "object" || Array.isArray(d)) return false;
  const obj = d as Record<string, unknown>;
  const keys = Object.keys(obj).sort().join(",");
  if (keys === "decision,reason") return obj["decision"] === "block" && typeof obj["reason"] === "string";
  if (keys !== "hookSpecificOutput") return false;
  const h = obj["hookSpecificOutput"];
  if (h === null || typeof h !== "object" || Array.isArray(h)) return false;
  const hso = h as Record<string, unknown>;
  return (
    Object.keys(hso).sort().join(",") === "additionalContext,hookEventName" &&
    hso["hookEventName"] === "UserPromptSubmit" &&
    typeof hso["additionalContext"] === "string"
  );
}

export async function main(): Promise<void> {
  const raw = await readHookStdin();
  let payload: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(raw.trim());
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) payload = parsed as Record<string, unknown>;
  } catch {
    // A malformed payload has no prompt and no session; both steps see nothing.
  }

  removeStaleLocks(Date.now());

  // ── 1. The lifecycle gate ────────────────────────────────────────────────
  // KTD23: the gate writes fire-once state, so the layout check runs first
  // (detect only; SessionStart runs the upgrade). A layout this build does not
  // understand writes nothing: skip the gate and the nudge.
  const payloadCwd = typeof payload["cwd"] === "string" ? (payload["cwd"] as string) : undefined;
  const cwd = process.env["GUILD_CWD"] ?? payloadCwd ?? process.cwd();
  try {
    ensureStorageLayout(resolveGuildRoot(cwd), { detectOnly: true });
  } catch {
    hookExit(0);
  }

  const gateOutput = (await captureStdout(() => lifecycleGate(raw))).trim();
  if (gateOutput.length > 0) {
    if (isGateEnvelope(gateOutput)) {
      // The envelope must be this hook's ONLY stdout.
      process.stdout.write(`${gateOutput}\n`);
      hookExit(0);
    }
    process.stderr.write("warn: [prompt-gate] ignoring unrecognized lifecycle-gate output\n");
  }

  // ── 2. The domain-coverage nudge, once per session ───────────────────────
  const prompt = typeof payload["prompt"] === "string" ? (payload["prompt"] as string) : "";
  const session = typeof payload["session_id"] === "string" && payload["session_id"] !== "" ? (payload["session_id"] as string) : "unknown";
  const lock = path.join(LOCK_DIR, `${LOCK_PREFIX}${session.replace(/[^A-Za-z0-9._-]/g, "_")}`);
  if (fs.existsSync(lock)) hookExit(0);

  const templatesDir = path.join(resolvePluginRoot(__dirname, process.env), "templates", "specialists");
  const nudge = nudgeFor(prompt.replace(/[\n\t]/g, " "), templatesDir);
  if (nudge !== null) {
    try {
      fs.closeSync(fs.openSync(lock, "a"));
    } catch {
      // Without the marker the nudge can repeat; it must still be shown once.
    }
    process.stdout.write(`${nudge}\n`);
  }
  hookExit(0);
}

export const hook = defineHook({
  name: "prompt-gate",
  main,
  fatal: (err: unknown) => {
    process.stderr.write(`[prompt-gate] FATAL: ${err instanceof Error ? err.message : String(err)}\n`);
    hookExit(0); // never wedge a prompt
  },
});
