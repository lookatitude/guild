#!/usr/bin/env -S npx tsx
/**
 * hooks/agent-team/task-created.ts
 *
 * Event:   TaskCreated
 * Purpose: Validates a task BEFORE it enters the agent-team shared queue.
 *          Blocks creation (exit non-zero) if:
 *            1. No owner specialist assigned (teammate_name is empty/missing).
 *            2. Output contract missing (task_description is absent/empty).
 *            3. depends-on: references INLINED as free text in
 *               task_subject/description ("depends-on: task-XXX") point
 *               to task IDs that don't exist in any plan file under
 *               .guild/plan/*.md. NOTE: this is a payload-text check only —
 *               structured `depends-on:` edges authored inside plan-task
 *               blocks are NOT cross-validated against the current task_id
 *               (that richer check is a P5/P6 refinement that will require
 *               plan-block parsing by task_id). Best-effort: if no plan
 *               file exists, the deps check is skipped with a warning.
 *          Exits 0 (pass-through) when:
 *            - CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS is unset or not "1" (opt-in gate).
 *            - The task passes all three validations.
 *
 * Stdin:   JSON — Claude Code TaskCreated hook payload:
 *   {
 *     "session_id": string,
 *     "cwd": string,
 *     "hook_event_name": "TaskCreated",
 *     "task_id": string,
 *     "task_subject": string,
 *     "task_description"?: string,
 *     "teammate_name"?: string,
 *     "team_name"?: string
 *   }
 *
 * Stdout:  Silent (Claude Code may consume stdout).
 * Stderr:  Human-readable reason if blocking.
 *
 * Manual usage:
 *   echo '{"hook_event_name":"TaskCreated","task_id":"t1","task_subject":"Build auth","task_description":"Add JWT login","teammate_name":"backend","team_name":"guild","session_id":"s1","cwd":"/path/to/project"}' \
 *     | CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1 npx tsx hooks/agent-team/task-created.ts
 */

import { defineHook, hookExit, kernelStdin } from "../../src/runtime/hooks/hook-io.js";
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import { resolveGuildRoot } from "../../src/domains/state/index.js";
import { markLaneInProgress } from "../../src/domains/lifecycle/index.js";
import { emitBusEvent } from "../../src/domains/dispatch/index.js";
import { authorizeHookWrite, formatBindingRejected } from "../../src/runtime/hooks/hook-binding.js";
// T10 (KTD23/R45): the layout bootstrap, fail-open wrapper for hook entries.
import { ensureStorageLayout } from "../../src/runtime/hooks/ensure-layout.js";
import { durableGuildDir } from "../../src/domains/state";

// ── Types ──────────────────────────────────────────────────────────────────

interface TaskCreatedPayload {
  session_id?: string;
  cwd?: string;
  hook_event_name?: string;
  task_id?: string;
  task_subject?: string;
  task_description?: string;
  teammate_name?: string;
  team_name?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function die(reason: string): never {
  process.stderr.write(`[task-created] BLOCKED: ${reason}\n`);
  hookExit(1);
}

function warn(msg: string): void {
  process.stderr.write(`[task-created] WARN: ${msg}\n`);
}

/** Extract all "depends-on: <id>" references from a string */
function extractDependsOn(text: string): string[] {
  const matches = text.matchAll(/depends[\s-]on:\s*([^\s,;]+)/gi);
  return Array.from(matches, (m) => m[1].trim());
}

/** Return all task IDs found in a plan markdown file (lines like "- task-001:" or "id: task-001") */
function loadPlanTaskIds(cwd: string): Set<string> | null {
  // Look for any .guild/plan/*.md
  const planDir = path.join(durableGuildDir(resolveGuildRoot(cwd)), "plan");
  if (!fs.existsSync(planDir)) return null;
  const files = fs.readdirSync(planDir).filter((f) => f.endsWith(".md"));
  if (files.length === 0) return null;

  const ids = new Set<string>();
  for (const file of files) {
    const content = fs.readFileSync(path.join(planDir, file), "utf8");
    // Match patterns: `id: task-001`, `- task-001:`, `task_id: task-001`, `**task-001**`
    const patterns = [
      /\bid:\s*(task-[\w-]+)/gi,
      /^\s*[-*]\s*(task-[\w-]+):/gim,
      /task_id:\s*(task-[\w-]+)/gi,
      /\*\*(task-[\w-]+)\*\*/gi,
    ];
    for (const re of patterns) {
      for (const m of content.matchAll(re)) {
        ids.add(m[1].toLowerCase());
      }
    }
  }
  return ids.size > 0 ? ids : null;
}

// ── Main ───────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  // Opt-in gate: agent-team backend must be explicitly enabled
  const agentTeamEnabled = process.env["CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS"] === "1";
  if (!agentTeamEnabled) {
    // No-op: feature not enabled
    hookExit(0);
  }

  // Read JSON payload from stdin
  const fromKernel = kernelStdin();
  const lines: string[] = [];
  if (fromKernel !== null) {
    lines.push(fromKernel);
  } else {
    const rl = readline.createInterface({ input: process.stdin });
    for await (const line of rl) {
      lines.push(line);
    }
  }
  const raw = lines.join("\n").trim();

  let payload: TaskCreatedPayload;
  try {
    payload = JSON.parse(raw) as TaskCreatedPayload;
  } catch {
    die(`Invalid JSON on stdin: ${raw.slice(0, 120)}`);
  }

  const taskId = payload.task_id ?? "(unknown)";
  const subject = payload.task_subject ?? "";
  const description = payload.task_description ?? "";
  const owner = (payload.teammate_name ?? "").trim();
  const cwd = payload.cwd ?? process.cwd();

  // ── Validation 1: owner must be assigned ──────────────────────────────────
  if (!owner) {
    die(
      `Task "${taskId}" has no owner specialist assigned (teammate_name is empty). ` +
        `Assign a specialist before queueing this task.`
    );
  }

  // ── Validation 2: output contract (description/scope) must be present ─────
  const combinedText = `${subject} ${description}`.trim();
  if (!description.trim()) {
    die(
      `Task "${taskId}" is missing an output contract. ` +
        `Provide a task_description with success criteria or scope before queueing.`
    );
  }

  // ── Validation 3: depends-on references must exist in plan ────────────────
  const deps = extractDependsOn(combinedText);
  if (deps.length > 0) {
    const planIds = loadPlanTaskIds(cwd);
    if (planIds === null) {
      warn(
        `Task "${taskId}" has depends-on references [${deps.join(", ")}] ` +
          `but no plan file found at ${path.join(resolveGuildRoot(cwd), ".guild/plan/")}. Skipping dependency check.`
      );
    } else {
      const missing = deps.filter((d) => !planIds.has(d.toLowerCase()));
      if (missing.length > 0) {
        die(
          `Task "${taskId}" has depends-on references to unknown task IDs: [${missing.join(", ")}]. ` +
            `Ensure those tasks exist in the plan before adding dependencies.`
        );
      }
    }
  }

  // ── Seed run-state in_progress (ADR-RE-1 dispatch seam) ──────────────────
  // TaskCreated is the closest hook-layer observable to a lane dispatch.
  // There is no "TaskStarted" event, so this is the best proxy available.
  // The agent-team launcher (src/runtime/cli/agent-team-launcher.ts) MUST ALSO call
  // `markLaneInProgress` per specialist pane before spawning so the transition
  // is seeded from the launch side (launcher owns the authoritative write;
  // this hook-side write is the earliest observable hook checkpoint).
  // Non-fatal: run-state is a rebuildable cache, never the system of record.
  // T3b (session_context §5): the run-state write is binding-gated — run
  // identity comes from the launcher-exported binding env (GUILD_RUN_ID [+
  // GUILD_RUN_BINDING_REF]) verified against the run's minted binding. No
  // sentinel and no run-<session_id> fallback: an unbound write is refused
  // (structured binding_rejected note), never redirected.
  const guildRootForRun = resolveGuildRoot(cwd);

  // T10 (KTD23): layout bootstrap on a write-capable entry. A hook can be the
  // first thing to touch a root after an upgrade landed, so it runs the
  // bootstrap itself; on a current root this is a stat plus one marker read.
  // Fail-open by contract — a refused root still exits 0.
  const layout = ensureStorageLayout(guildRootForRun, "task-created");
  // KTD23 fails CLOSED on a layout this build does not understand: a future
  // marker means every write below would land in a root that is not ours.
  if (!layout.ok) {
    process.stderr.write(`warn: [task-created] .guild layout refused (${layout.refused}) — no writes\n`);
    return;
  }

  const runStateAuth = authorizeHookWrite(guildRootForRun);
  if (runStateAuth.ok === false) {
    process.stderr.write(formatBindingRejected("task-created", runStateAuth));
  } else {
    const runId = runStateAuth.run_id;
    const runDir = path.join(durableGuildDir(guildRootForRun), "runs", runId);
    try {
      markLaneInProgress(runDir, { runId }, taskId);
      process.stderr.write(
        `[task-created] run-state: lane "${taskId}" → in_progress ` +
          `(${path.join(runDir, "run-state.json")}).\n`
      );
    } catch (err) {
      process.stderr.write(
        `[task-created] WARN: run-state in_progress write failed (non-fatal, ` +
          `rebuildable cache): ${err instanceof Error ? err.message : String(err)}\n`
      );
    }

    // All validations passed — emit bus event (SK-5 / CMD-007: agent-bus
    // producer). Best-effort: a write failure logs a warning and never blocks
    // the task. Same binding gate as run-state: the bus file lives under the
    // run dir, so an unbound event is refused above, never redirected.
    emitBusEvent(runDir, {
      run_id: runId,
      event: "dispatched",
      lane_id: owner,
      task_id: taskId,
      team_name: (payload.team_name ?? "").trim() || undefined,
    });
  }

  process.stderr.write(
    `[task-created] OK: task "${taskId}" owned by "${owner}" passed all validations.\n`
  );
  hookExit(0);
}

export const hook = defineHook({
  name: "task-created",
  main,
  fatal: (err: unknown) => {
    process.stderr.write(
      `[task-created] FATAL: ${err instanceof Error ? err.message : String(err)}\n`
    );
    hookExit(1);
  },
});
