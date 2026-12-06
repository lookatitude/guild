#!/usr/bin/env -S npx tsx
/**
 * Backward-compatible executable entrypoint.
 *
 * Task-run writing lives in src/domains/lifecycle so the reorg can move
 * internals without breaking existing script paths.
 */
import { writeTaskRun, type AutonomyPolicy, type LoopsApplicable, type TaskRunHostParams, type TaskRunModelParams, type TaskRunParams } from "../../domains/lifecycle";

export {
  taskRunPath,
  readTaskRunCapReqs,
  writeTaskRun,
  type AutonomyPolicy,
  type LoopsApplicable,
  type NetworkPolicy,
  type ApprovalPolicy,
  type TaskRunIds,
  type TaskRunPermissions,
  type TaskRunBudget,
  type TaskRunCapabilityRequirements,
  type TaskRunModelParams,
  type TaskRunHost,
  type TaskRunTrace,
  type TaskRun,
  type TaskRunDocument,
  type TaskRunCapabilityRequirementsParams,
  type TaskRunPermissionsParams,
  type TaskRunBudgetParams,
  type TaskRunHostParams,
  type TaskRunParams,
} from "../../domains/lifecycle";

// ── CLI ──────────────────────────────────────────────────────────────────────

function parseArgs(argv: string[]): {
  cwd: string;
  runId: string;
  taskId: string;
  params: TaskRunParams;
} | { error: string } {
  let cwd = "";
  let runId = "";
  let taskId = "";
  let taskRunId = "trun-001";
  let specialist = "unknown";
  let objective = "";
  let contextBundle = "";
  let initiativeId: string | null = null;
  let phase = "execute";
  let dependsOnRaw = "";
  let autonomyPolicy: AutonomyPolicy = "autonomous_after_plan_approval";
  let loopsApplicable: LoopsApplicable = "none";
  let maxTurns = 20;
  let maxTokens = 80000;
  let hostRequested: TaskRunHostParams["requested"] = "any";
  let needsPr = false;
  let needsParallel = false;
  let needsNetwork = false;
  let isolation: "worktree" | "none" = "worktree";
  let modelParams: TaskRunModelParams | null = null;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = argv[i + 1];
    switch (a) {
      case "--cwd":           cwd = next; i++; break;
      case "--run-id":        runId = next; i++; break;
      case "--task-id":       taskId = next; i++; break;
      case "--task-run-id":   taskRunId = next; i++; break;
      case "--specialist":    specialist = next; i++; break;
      case "--objective":     objective = next; i++; break;
      case "--context-bundle": contextBundle = next; i++; break;
      case "--initiative-id": initiativeId = next; i++; break;
      case "--phase":         phase = next; i++; break;
      case "--depends-on":    dependsOnRaw = next; i++; break;
      case "--autonomy-policy": autonomyPolicy = next as AutonomyPolicy; i++; break;
      case "--loops-applicable": loopsApplicable = next as LoopsApplicable; i++; break;
      case "--host-requested": hostRequested = next as TaskRunHostParams["requested"]; i++; break;
      case "--max-turns":     maxTurns = parseInt(next, 10); i++; break;
      case "--max-tokens":    maxTokens = parseInt(next, 10); i++; break;
      case "--needs-pr":      needsPr = true; break;
      case "--needs-parallel": needsParallel = true; break;
      case "--needs-network": needsNetwork = true; break;
      case "--isolation":     isolation = next as "worktree" | "none"; i++; break;
      case "--model-params": {
        try {
          const parsed = JSON.parse(next) as TaskRunModelParams;
          if (parsed && typeof parsed.model === "string" && parsed.model.trim()) {
            modelParams = parsed;
          }
        } catch {
          return { error: "--model-params must be JSON with a non-empty model string" };
        }
        i++;
        break;
      }
    }
  }

  if (!cwd) return { error: "--cwd is required" };
  if (!runId) return { error: "--run-id is required" };
  if (!taskId) return { error: "--task-id is required" };

  const dependsOn = dependsOnRaw
    ? dependsOnRaw.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return {
    cwd,
    runId,
    taskId,
    params: {
      initiativeId,
      taskRunId,
      specialist,
      objective,
      contextBundle,
      phase,
      dependsOn,
      autonomyPolicy,
      loopsApplicable,
      budget: { maxTurns, maxTokens },
      host: {
        requested: hostRequested,
        capabilityRequirements: { needsPr, needsParallel, needsNetwork, isolation },
        modelParams,
      },
    },
  };
}

export function runWriteTaskRunCli(argv: string[] = process.argv.slice(2)): void {
  const parsed = parseArgs(argv);
  if ("error" in parsed) {
    process.stderr.write(`[write-task-run] ${parsed.error}\n`);
    process.exit(1);
  }
  try {
    const outPath = writeTaskRun(parsed.cwd, parsed.runId, parsed.taskId, parsed.params);
    process.stdout.write(outPath + "\n");
    process.exit(0);
  } catch (err) {
    process.stderr.write(`[write-task-run] Error: ${err}\n`);
    process.exit(2);
  }
}

// esbuild inlines this entry into other bundles, where `require.main === module`
// holds for every inlined module: run only when invoked as write-task-run itself.
if (require.main === module && /^write-task-run\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runWriteTaskRunCli();
}
