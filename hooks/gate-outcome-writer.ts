#!/usr/bin/env -S npx tsx
/**
 * hooks/gate-outcome-writer.ts
 *
 * Event:   PostToolUse (matcher: Write|Edit)
 * Purpose: records the gate outcome of a report the moment it is written:
 *          review.md (review), verify.md (verify-done) and
 *          quality/<run-id>.md (product.qa).
 *
 *          The run is the session's own, found through its binding. For a
 *          marked run the report is judged by the strict per-report
 *          predicate (src/domains/lifecycle/gate-verdict.ts) together with
 *          its cited input manifest, under the run's write authority, and the
 *          outcome (passed, failed or invalidated) is appended as a gate
 *          record to the transition journal and mirrored into run.yaml. The
 *          close re-evaluates every report from its current bytes with the
 *          same function, so a handler delayed past the close changes
 *          nothing: its write is refused by the closed-run guard.
 *
 *          A run started before 3.4.0 (no run meta file) keeps the legacy
 *          parser until it ends.
 *
 * Stdin:   JSON — Claude Code PostToolUse hook payload.
 * Stdout:  Silent.
 * Stderr:  Diagnostics only.
 * Exit:    Always 0.
 */

import { defineHook, hookExit, kernelStdin, rememberStandalonePayload } from "./lib/hook-io.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { resolveGuildRoot } from "./lib/guild-root.js";
import { authorizeHookWrite } from "./lib/hook-binding.js";
import { appendGateOutcome, isMarkedRun, recordReportGate, reportGateOf, withRunWrite } from "../src/domains/lifecycle";
import { evaluateProseContent, readSecurityConfig } from "../src/domains/security";
// T10 (KTD23/R45): the layout bootstrap, fail-open wrapper for hook entries.
import { ensureStorageLayout } from "./lib/ensure-layout.js";
import { durableGuildDir } from "../src/domains/state";

interface GateWriterPayload {
  tool_name?: string;
  tool_input?: { file_path?: string };
  cwd?: string;
}

/** A legacy run's id from GUILD_RUN_ID or the old per-root pointer; used only for an unmarked run. */
function legacyRunId(root: string): string | undefined {
  const envRunId = process.env["GUILD_RUN_ID"];
  if (typeof envRunId === "string" && envRunId.length > 0) return envRunId;
  try {
    const value = fs.readFileSync(path.join(durableGuildDir(root), "runs", "current-run-id"), "utf8").trim();
    return value.length > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

/** The two gate-report artifacts the legacy (unmarked-run) path watches. */
const LEGACY_GATE_REPORTS: Record<string, string> = {
  "review.md": "review",
  "verify.md": "verify-done",
};

/**
 * The legacy parser, kept for a run started before 3.4.0 (no run meta file)
 * until it ends. A marked run uses the strict per-report predicate instead.
 * Exported for direct unit testing of the parser in isolation.
 */
export function parseGateOutcome(gate: string, content: string): "pass" | "fail" | null {
  if (gate === "verify-done") {
    const m = content.match(/overall\s*status\b[\s\S]{0,40}?\b(pass|fail)\b/i);
    if (m) return m[1].toLowerCase() as "pass" | "fail";
  }
  if (content.includes("✗")) return "fail";
  if (content.includes("✓")) return "pass";
  return null;
}

const realFs = {
  readFile(p: string): string | null {
    try {
      return fs.readFileSync(p, "utf8");
    } catch {
      return null;
    }
  },
  writeFile(p: string, contents: string): void {
    fs.writeFileSync(p, contents, "utf8");
  },
};

async function readStdin(): Promise<string> {
  const fromKernel = kernelStdin();
  if (fromKernel !== null) return fromKernel;
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    process.stdin.on("data", (c: Buffer) => chunks.push(c));
    process.stdin.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      // The session key in the payload names the session's run.
      rememberStandalonePayload(raw);
      resolve(raw);
    });
    process.stdin.on("error", () => resolve(""));
  });
}

export async function main(): Promise<void> {
  const raw = await readStdin();
  let payload: GateWriterPayload = {};
  try {
    if (raw.trim().length > 0) {
      const parsed: unknown = JSON.parse(raw.trim());
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        payload = parsed as GateWriterPayload;
      }
    }
  } catch {
    process.stderr.write("warn: [gate-outcome-writer] invalid JSON on stdin; skipping.\n");
    return;
  }

  const toolName = payload.tool_name;
  if (toolName !== "Write" && toolName !== "Edit") return;
  const filePath = payload.tool_input?.file_path;
  if (typeof filePath !== "string" || filePath.length === 0) return;

  const basename = path.basename(filePath);
  if (!basename.endsWith(".md")) return;

  const cwd = process.env["GUILD_CWD"] ?? payload.cwd ?? process.cwd();
  const root = resolveGuildRoot(cwd);

  // T10 (KTD23): layout bootstrap on a write-capable entry. A hook can be the
  // first thing to touch a root after an upgrade landed, so it runs the
  // bootstrap itself; on a current root this is a stat plus one marker read.
  // Fail-open by contract — a refused root still exits 0.
  const layout = ensureStorageLayout(root, "gate-outcome-writer");
  // KTD23 fails CLOSED on a layout this build does not understand: a future
  // marker means every write below would land in a root that is not ours.
  if (!layout.ok) {
    process.stderr.write(`warn: [gate-outcome-writer] .guild layout refused (${layout.refused}) — no writes\n`);
    return;
  }

  const abs = path.isAbsolute(filePath) ? filePath : path.resolve(cwd, filePath);

  // The session's own run, through its binding. A marked run records with the
  // strict predicate under the run's write authority; a write after the close
  // is refused and records nothing.
  const auth = authorizeHookWrite(root);
  if (auth.ok !== false) {
    const runDir = path.join(durableGuildDir(root), "runs", auth.run_id);
    const gate = reportGateOf(runDir, auth.run_id, abs);
    if (gate !== null && isMarkedRun(runDir)) {
      // A report the prose policy refuses is restored by post-tool-use; its
      // bytes are not decided here.
      const text = realFs.readFile(abs);
      if (text !== null && !evaluateProseContent(text, readSecurityConfig(root).secrets_policy).ok) {
        process.stderr.write(`[gate-outcome-writer] ${path.basename(abs)}: refused by the prose policy; not decided.\n`);
        return;
      }
      try {
        const outcome = withRunWrite({ root, run_id: auth.run_id, binding_ref: auth.binding_ref }, () => recordReportGate(root, auth.run_id, gate));
        if (outcome !== null) process.stderr.write(`[gate-outcome-writer] ${gate}: ${outcome}.\n`);
      } catch (err) {
        process.stderr.write(`warn: [gate-outcome-writer] ${gate} not recorded: ${err instanceof Error ? err.message : String(err)}\n`);
      }
      return;
    }
  }

  // A run started before 3.4.0 keeps the legacy parser until it ends.
  const runId = auth.ok !== false ? auth.run_id : legacyRunId(root);
  if (typeof runId !== "string" || runId.length === 0) return;
  const expectedDir = path.join(durableGuildDir(root), "runs", runId);
  if (isMarkedRun(expectedDir)) return;
  const legacyGate = LEGACY_GATE_REPORTS[path.basename(abs)];
  if (legacyGate === undefined || path.dirname(abs) !== expectedDir) return;
  const content = realFs.readFile(abs);
  if (content === null) return;
  const outcome = parseGateOutcome(legacyGate, content);
  if (outcome === null) {
    process.stderr.write(`[gate-outcome-writer] ${path.basename(abs)}: no unambiguous pass/fail signal — gates: left unrecorded.\n`);
    return;
  }
  try {
    if (!appendGateOutcome(realFs, root, runId, legacyGate, { posture: "auto", outcome, codex_review: "unknown" })) {
      process.stderr.write("warn: [gate-outcome-writer] appendGateOutcome did not record (missing/invalid run.yaml?).\n");
    }
  } catch (err) {
    process.stderr.write(`warn: [gate-outcome-writer] write failed: ${err instanceof Error ? err.message : String(err)}\n`);
  }
}

export const hook = defineHook({
  name: "gate-outcome-writer",
  main,
  fatal: (err: unknown) => {
    process.stderr.write(
      `fatal: [gate-outcome-writer] ${err instanceof Error ? err.message : String(err)}\n`,
    );
    hookExit(0);
  },
});
