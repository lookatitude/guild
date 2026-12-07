/**
 * scripts/write-task-run.test.ts
 *
 * TE-01/ARCH-1 — guild.task_run.v1 writer.
 *
 * Covers:
 *   - writeTaskRun creates .guild/runs/<run-id>/task-runs/<task-id>.yaml
 *     with the exact frozen guild.task_run.v1 shape (target-architecture.md §task_run).
 *   - taskRunPath returns the canonical path.
 *   - All required top-level fields are present + schema_version is correct.
 *   - Atomic write: the file appears completely (temp+rename pattern).
 *   - Idempotent re-write (last write wins, used on re-dispatch).
 *   - Never writes to .guild/wiki/.
 *   - capability_requirements block is present and properly set.
 *   - CLI smoke: --cwd --run-id --task-id writes the file and prints its path.
 */

import { describe, it, expect, afterAll } from "bun:test";
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as yaml from "js-yaml";
import {
  writeTaskRun,
  taskRunPath,
  type TaskRunParams,
  type TaskRunDocument,
} from "../src/runtime/cli/write-task-run";

const SCRIPT = path.resolve(__dirname, "../src/runtime/cli/write-task-run.ts");
const NODE_ENV = {
  ...process.env,
  NODE_NO_WARNINGS: "1",
  PATH: `${require("node:path").dirname(process.execPath)}:${process.env["PATH"] ?? "/usr/bin:/bin"}`,
} as NodeJS.ProcessEnv;

function mkTmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "guild-taskrun-"));
}

function readTaskRun(root: string, runId: string, taskId: string): TaskRunDocument {
  const raw = fs.readFileSync(taskRunPath(root, runId, taskId), "utf8");
  return yaml.load(raw) as TaskRunDocument;
}

const BASE_PARAMS: TaskRunParams = {
  initiativeId: null,
  taskRunId: "trun-001",
  specialist: "backend",
  objective: "Implement POST /auth with argon2id",
  contextBundle: ".guild/context/run-001/backend-api-001.md",
  inputs: [".guild/spec/alpha.md", ".guild/plan/alpha.md"],
  expectedOutputs: ["handoff_receipt", "changed_files", "evidence"],
  dependsOn: ["architect-design-001"],
  permissions: {
    read: ["repo"],
    write: ["assigned_worktree"],
    network: "disabled_by_default",
    shell: "approval_required",
    destructive: "approval_required",
  },
  budget: { maxTurns: 20, maxTokens: 80000 },
  autonomyPolicy: "autonomous_after_plan_approval",
  loopsApplicable: "none",
  host: {
    requested: "any",
    capabilityRequirements: {
      needsPr: false,
      needsParallel: false,
      needsNetwork: false,
      isolation: "worktree",
    },
  },
};

describe("write-task-run — taskRunPath (TE-01/ARCH-1)", () => {
  it("returns the canonical .guild/runs/<run-id>/task-runs/<task-id>.yaml path", () => {
    const p = taskRunPath("/repo", "run-001", "backend-api-001");
    expect(p).toBe(
      path.join("/repo", ".guild", "runs", "run-001", "task-runs", "backend-api-001.yaml")
    );
  });
});

describe("write-task-run — writeTaskRun (TE-01/ARCH-1)", () => {
  const tmpDirs: string[] = [];
  afterAll(() => tmpDirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const mkRoot = () => {
    const d = mkTmp();
    tmpDirs.push(d);
    return d;
  };

  it("creates the task-runs directory and writes the YAML file", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const outPath = taskRunPath(root, "run-001", "backend-api-001");
    expect(fs.existsSync(outPath)).toBe(true);
  });

  it("returns the written file path", () => {
    const root = mkRoot();
    const returned = writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    expect(returned).toBe(taskRunPath(root, "run-001", "backend-api-001"));
  });

  it("schema_version is guild.task_run.v1", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.schema_version).toBe("guild.task_run.v1");
  });

  it("ids block carries run_id, task_id, task_run_id, initiative_id", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.ids.run_id).toBe("run-001");
    expect(doc.task_run.ids.task_id).toBe("backend-api-001");
    expect(doc.task_run.ids.task_run_id).toBe("trun-001");
    expect(doc.task_run.ids.initiative_id).toBeNull();
  });

  it("specialist, objective, context_bundle are serialized correctly", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.specialist).toBe("backend");
    expect(doc.task_run.objective).toBe("Implement POST /auth with argon2id");
    expect(doc.task_run.context_bundle).toBe(
      ".guild/context/run-001/backend-api-001.md"
    );
  });

  it("inputs, expected_outputs, depends_on arrays are serialized", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.inputs).toEqual([
      ".guild/spec/alpha.md",
      ".guild/plan/alpha.md",
    ]);
    expect(doc.task_run.expected_outputs).toEqual([
      "handoff_receipt",
      "changed_files",
      "evidence",
    ]);
    expect(doc.task_run.depends_on).toEqual(["architect-design-001"]);
  });

  it("permissions block is serialized", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.permissions.read).toEqual(["repo"]);
    expect(doc.task_run.permissions.write).toEqual(["assigned_worktree"]);
    expect(doc.task_run.permissions.network).toBe("disabled_by_default");
    expect(doc.task_run.permissions.shell).toBe("approval_required");
    expect(doc.task_run.permissions.destructive).toBe("approval_required");
  });

  it("budget block is serialized with max_turns + max_tokens", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.budget.max_turns).toBe(20);
    expect(doc.task_run.budget.max_tokens).toBe(80000);
  });

  it("autonomy_policy and loops_applicable are serialized", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.autonomy_policy).toBe("autonomous_after_plan_approval");
    expect(doc.task_run.loops_applicable).toBe("none");
  });

  it("host block: requested=any, selected=null, capability_requirements populated", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.host.requested).toBe("any");
    expect(doc.task_run.host.selected).toBeNull();
    const cr = doc.task_run.host.capability_requirements;
    expect(cr.needs_pr).toBe(false);
    expect(cr.needs_parallel).toBe(false);
    expect(cr.needs_network).toBe(false);
    expect(cr.isolation).toBe("worktree");
    expect(doc.task_run.host.model_params).toBeNull();
  });

  it("host block can carry R5 model_params", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", {
      ...BASE_PARAMS,
      host: {
        ...BASE_PARAMS.host,
        modelParams: {
          model: "opus-4.8",
          effort: "low",
          reasoning: "xhigh",
          thinking: "enabled",
          verbosity: "low",
        },
      },
    });
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.host.model_params).toEqual({
      model: "opus-4.8",
      effort: "low",
      reasoning: "xhigh",
      thinking: "enabled",
      verbosity: "low",
    });
  });

  it("trace block carries events_ref pointing to the run log", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.trace.events_ref).toContain("run-001");
    expect(doc.task_run.trace.events_ref).toContain("v1.4-events.jsonl");
  });

  it("initiative_id is preserved when non-null", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-002", "arch-001", {
      ...BASE_PARAMS,
      initiativeId: "init-alpha",
    });
    const doc = readTaskRun(root, "run-002", "arch-001");
    expect(doc.task_run.ids.initiative_id).toBe("init-alpha");
  });

  it("re-write is idempotent (last write wins — one file per re-dispatch attempt)", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    // Re-dispatch: new task_run_id
    const secondParams = { ...BASE_PARAMS, taskRunId: "trun-002" };
    writeTaskRun(root, "run-001", "backend-api-001", secondParams);
    const doc = readTaskRun(root, "run-001", "backend-api-001");
    expect(doc.task_run.ids.task_run_id).toBe("trun-002"); // latest attempt wins
  });

  it("never writes to .guild/wiki/", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const wikiDir = path.join(root, ".guild", "wiki");
    expect(fs.existsSync(wikiDir)).toBe(false);
  });

  it("file is valid YAML (not JSON) — top-level key is task_run:", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-001", "backend-api-001", BASE_PARAMS);
    const raw = fs.readFileSync(taskRunPath(root, "run-001", "backend-api-001"), "utf8");
    // YAML format: the trimmed document must START with the task_run key, not JSON `{`.
    expect(raw.trimStart().startsWith("task_run:")).toBe(true);
  });
});

// ── R-TRACE phase field (fix: phase must NEVER be derived from initiativeId) ──

function readTraceLines(root: string, runId: string): Record<string, unknown>[] {
  const logPath = path.join(root, ".guild", "runs", runId, "logs", "v1.4-events.jsonl");
  if (!fs.existsSync(logPath)) return [];
  return fs
    .readFileSync(logPath, "utf8")
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l) as Record<string, unknown>);
}

describe("write-task-run — guild.trace.dispatch.v1 phase field (TE-01 fix)", () => {
  const tmpDirs: string[] = [];
  afterAll(() => tmpDirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const mkRoot = () => {
    const d = mkTmp();
    tmpDirs.push(d);
    return d;
  };

  it("defaults the dispatch trace event's phase to 'execute' when no phase param is given", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-phase-001", "backend-api-001", BASE_PARAMS);
    const lines = readTraceLines(root, "run-phase-001");
    const dispatchEvents = lines.filter((l) => l["schema_version"] === "guild.trace.dispatch.v1");
    expect(dispatchEvents).toHaveLength(1);
    expect(dispatchEvents[0]!["phase"]).toBe("execute");
  });

  it("honors an explicit phase param instead of deriving it from initiativeId", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-phase-002", "backend-api-001", {
      ...BASE_PARAMS,
      initiativeId: "init-alpha",
      phase: "review",
    });
    const lines = readTraceLines(root, "run-phase-002");
    const dispatchEvents = lines.filter((l) => l["schema_version"] === "guild.trace.dispatch.v1");
    expect(dispatchEvents).toHaveLength(1);
    // The bug this fixes: phase used to be (initiativeId ?? "execute").replace(...),
    // so it would have read "init-alpha" here instead of the real phase "review".
    expect(dispatchEvents[0]!["phase"]).toBe("review");
    expect(dispatchEvents[0]!["phase"]).not.toBe("init-alpha");
  });

  it("still defaults phase to 'execute' when initiativeId is set but phase is omitted", () => {
    const root = mkRoot();
    writeTaskRun(root, "run-phase-003", "backend-api-001", {
      ...BASE_PARAMS,
      initiativeId: "init-bravo",
    });
    const lines = readTraceLines(root, "run-phase-003");
    const dispatchEvents = lines.filter((l) => l["schema_version"] === "guild.trace.dispatch.v1");
    expect(dispatchEvents[0]!["phase"]).toBe("execute");
    expect(dispatchEvents[0]!["phase"]).not.toBe("init-bravo");
  });
});

describe("write-task-run — CLI --phase flag (TE-01 fix)", () => {
  const tmpDirs: string[] = [];
  afterAll(() => tmpDirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const mkRoot = () => {
    const d = mkTmp();
    tmpDirs.push(d);
    return d;
  };

  it("plumbs --phase through to the dispatch trace event", () => {
    const root = mkRoot();
    const result = spawnSync(
      "npx",
      [
        "tsx",
        SCRIPT,
        "--cwd", root,
        "--run-id", "run-cli-phase-001",
        "--task-id", "backend-001",
        "--specialist", "backend",
        "--phase", "review",
      ],
      { env: NODE_ENV, encoding: "utf8" }
    );
    expect(result.status).toBe(0);
    const lines = readTraceLines(root, "run-cli-phase-001");
    const dispatchEvents = lines.filter((l) => l["schema_version"] === "guild.trace.dispatch.v1");
    expect(dispatchEvents).toHaveLength(1);
    expect(dispatchEvents[0]!["phase"]).toBe("review");
  });

  it("defaults --phase to 'execute' when omitted", () => {
    const root = mkRoot();
    const result = spawnSync(
      "npx",
      [
        "tsx",
        SCRIPT,
        "--cwd", root,
        "--run-id", "run-cli-phase-002",
        "--task-id", "backend-001",
        "--specialist", "backend",
      ],
      { env: NODE_ENV, encoding: "utf8" }
    );
    expect(result.status).toBe(0);
    const lines = readTraceLines(root, "run-cli-phase-002");
    const dispatchEvents = lines.filter((l) => l["schema_version"] === "guild.trace.dispatch.v1");
    expect(dispatchEvents[0]!["phase"]).toBe("execute");
  });
});

describe("write-task-run — CLI smoke (TE-01/ARCH-1)", () => {
  const tmpDirs: string[] = [];
  afterAll(() => tmpDirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const mkRoot = () => {
    const d = mkTmp();
    tmpDirs.push(d);
    return d;
  };

  it("writes the file and prints its path to stdout", () => {
    const root = mkRoot();
    const result = spawnSync(
      "npx",
      [
        "tsx",
        SCRIPT,
        "--cwd", root,
        "--run-id", "run-cli-001",
        "--task-id", "backend-001",
        "--task-run-id", "trun-001",
        "--specialist", "backend",
        "--objective", "CLI smoke test objective",
      ],
      { env: NODE_ENV, encoding: "utf8" }
    );
    expect(result.status).toBe(0);
    const outPath = result.stdout.trim();
    expect(fs.existsSync(outPath)).toBe(true);
    expect(outPath).toContain("task-runs");
    expect(outPath).toContain("backend-001.yaml");
  });

  it("exits 1 on missing required --cwd", () => {
    const result = spawnSync(
      "npx",
      ["tsx", SCRIPT, "--run-id", "r", "--task-id", "t"],
      { env: NODE_ENV, encoding: "utf8" }
    );
    expect(result.status).toBe(1);
  });

  it("exits 1 on missing required --run-id", () => {
    const root = mkRoot();
    const result = spawnSync(
      "npx",
      ["tsx", SCRIPT, "--cwd", root, "--task-id", "t"],
      { env: NODE_ENV, encoding: "utf8" }
    );
    expect(result.status).toBe(1);
  });

  it("exits 1 on missing required --task-id", () => {
    const root = mkRoot();
    const result = spawnSync(
      "npx",
      ["tsx", SCRIPT, "--cwd", root, "--run-id", "r"],
      { env: NODE_ENV, encoding: "utf8" }
    );
    expect(result.status).toBe(1);
  });
});
