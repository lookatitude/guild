// A TaskCell controller in its own process, for the close-admission tests.
//
//   controller-proc <mode> <root>
//
// Starts a session-class run at <root> with a reserved identity, runs one
// controller lane over the real runtime, and stops itself (SIGSTOP) at the
// point the mode names, after printing "paused <point>". The parent closes
// the run while it is stopped, then continues or kills it.
//
//   after-terminal       right after the attempt's terminal state is published
//   before-station       workers terminal, before the station result
//   before-shutdown      after the station result, before close()
//   run                  no pause
//
// A worker claim (retrieval) is written from inside the lane when CLAIM=1.
// Prints "done" when the controller has closed.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

// Bundled for Node, the distribution index must initialize before lifecycle
// (lifecycle/run-record-validate imports it back).
import "../../../src/domains/distribution/index";
import { createRealEnv, createRunLifecycle } from "../../../src/domains/lifecycle/run-lifecycle";
import { approveOraclePlan, recordAuthorityDecision, startTaskCellController, taskCellPaths, writeAckClaim } from "../../../src/domains/dispatch/index";
import { recordRetrievalForCaller } from "../../../src/domains/dispatch/worker-authority";
import { composeStationTeam } from "../../../src/domains/teams/index";
import { FIXED_NOW, FULL_RUNGS, FakeWorkerPort, receiptBytes } from "./e00-harness";
import { writeApprovedTeam } from "./team-authority-fixture";

const [mode, root] = process.argv.slice(2) as [string, string];
const LEAD = "lead-binding-proc";
const out = (s: string): void => void fs.writeSync(1, s + "\n");
const pause = (point: string): void => {
  out(`paused ${point}`);
  process.kill(process.pid, "SIGSTOP");
};

class ProcPort extends FakeWorkerPort {
  constructor() {
    super();
    this.onNotify = ({ assignment_path }) => {
      const abs = path.resolve(root, assignment_path);
      const a = JSON.parse(fs.readFileSync(abs, "utf8"));
      if (!writeAckClaim({ assignmentPath: abs, now: () => FIXED_NOW }).ok) throw new Error("fixture: ack claim refused");
      if (process.env["CLAIM"] === "1") {
        const r = recordRetrievalForCaller({ GUILD_ASSIGNMENT_PATH: abs }, { query: "how is T1 built", results: ["wiki/t1.md"] }, () => FIXED_NOW);
        if (!r.ok) throw new Error(`fixture: retrieval claim refused ${r.reason}`);
        out(`claimed ${r.path}`);
      }
      const receipt = path.join(root, ".guild", "runs", a.run_id, "handoffs", `${a.worker_role}-${a.logical_task_id}.md`);
      fs.mkdirSync(path.dirname(receipt), { recursive: true });
      fs.writeFileSync(receipt, receiptBytes(a.run_id, a));
      fs.mkdirSync(path.join(root, "src", "out"), { recursive: true });
      fs.writeFileSync(path.join(root, "src", "out", `${a.logical_task_id}.txt`), "done\n");
    };
  }
}

async function main(): Promise<void> {
  const runId = `run-20261204-000000-proc-${crypto.randomBytes(4).toString("hex")}`;
  const bindingRef = `rb-${crypto.randomBytes(16).toString("hex")}`;
  const env = createRealEnv(root, (requested) => ({ requested, resolved: "unknown" as never }));
  createRunLifecycle({ ...env, reservedStart: { run_id: runId, binding_ref: bindingRef } }).startRun({
    command: "/guild:build", arguments: {}, cwd: root, root, target_kind: "existing_guild_project",
    workspace: { is_workspace: false, root }, project: "proc", host_requested: "auto", model_tier_policy: "n/a",
    ignore_policy: "n/a", scan_policy: "n/a", initiative: null, run_class: "lightweight",
  });
  out(`run ${runId} ${bindingRef}`);
  const team = writeApprovedTeam(root, runId, [{ id: "T1", role: "backend" }], { reviewerId: "proc-review", planRel: ".guild/plan/proc.spec.json" });
  const dir = path.join(root, ".guild", "runs", runId, "oracle-plan");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "build.json"), JSON.stringify({
    schema_version: "guild.task_oracle_plan.v1", approved_plan_ref: team.approvedPlanRef, team_decision_ref: team.teamDecisionRef,
    lead_binding_id: LEAD, acceptance_policy_version: "E00.1",
    lanes: [{ logical_task_id: "T1", authorities_required: ["deterministic_floor", "team_lead"], reviewer_participant_id: null,
      done_when: [{ id: "artifact", oracle: "artifact_exists", target: JSON.stringify({ path: "src/out/T1.txt", sha256: null }) }] }],
  }, null, 2) + "\n");
  if (!approveOraclePlan({ cwd: root, runId, phase: "build", decidedBy: "proc-operator", now: () => FIXED_NOW }).ok) throw new Error("fixture: approval refused");
  let seq = 0;
  let controller: any = null;
  // The team lead accepts once the validation exists, as runControllerLane's lead option does.
  const sleep = async (): Promise<void> => {
    const inst = controller?.instances?.[0]?.handle;
    if (!inst) return;
    const ids = { run_id: runId, logical_task_id: "T1", attempt: inst.attempt, instance_id: inst.instance_id };
    if (!fs.existsSync(path.join(root, taskCellPaths(ids).validation_path))) return;
    if (fs.existsSync(path.join(root, ".guild", "runs", runId, "controller", "decisions", inst.instance_id, "team_lead.json"))) return;
    recordAuthorityDecision({ cwd: root, runId, instanceId: inst.instance_id, leadBindingId: LEAD, decision: "accepted", reason: null, now: () => FIXED_NOW } as never);
  };
  const started = startTaskCellController({
    cwd: root, runId, phase: "build", workerTrustPolicy: "cooperative_local", now: () => FIXED_NOW,
    binding: { binding_ref: bindingRef }, worker: new ProcPort(), rungPlan: FULL_RUNGS, proposal: team.proposal as never,
    sleep, idFactory: (k: string) => `${k}-${++seq}`,
  } as never) as { ok: boolean; reason?: string; controller: any };
  if (!started.ok) throw new Error(`fixture: start refused ${started.reason}`);
  controller = started.controller;
  // As closedE00 does: the host preflight is a source-only seam here.
  controller.preflight = () => ({ ok: true });
  if (mode === "after-terminal") {
    const runtime = controller.runtime;
    const terminate = runtime.terminate.bind(runtime);
    runtime.terminate = async (...args: unknown[]) => {
      const r = await terminate(...args);
      pause("after-terminal");
      return r;
    };
  }
  controller.writeStationPlan(composeStationTeam("build", {}, { tierIndex: {} }));
  const contextRel = `.guild/context/${runId}/backend-T1.md`;
  fs.mkdirSync(path.dirname(path.join(root, contextRel)), { recursive: true });
  fs.writeFileSync(path.join(root, contextRel), "# context T1\n");
  const lane = await controller.runLane({
    logical_task_id: "T1", worker_role: "backend",
    specialist: { type_id: "backend", type_version: "1", type_hash: "sha256:type", profile_id: "backend", profile_hash: "sha256:profile" },
    host: { host_id: "claude-code-cli", adapter_id: "claude-code-cli@1", host_capabilities_hash: "sha256:caps", host_family: "anthropic" },
    model: { tier: "mid", model_id: "fixture-model" }, context_bundle_id: contextRel, objective: "implement T1", non_goals: [],
    scope_paths: ["src"], acceptance_tests: ["fixture"], dependencies: [],
    projection: { tools: ["read", "write"], permissions: [], recorded_losses: [] },
    budgets: { tokens: null, wall_clock_ms: null, cost_usd: null }, autonomy_policy: "supervised", deadline: null,
    ready_timeout_ms: 0, ack_timeout_ms: 0, receipt_timeout_ms: 0, review_timeout_ms: 60_000,
  });
  out(`lane ${JSON.stringify({ state: lane.state, failure: lane.failure_reason, awaiting: lane.awaiting })}`);
  if (mode === "before-station") pause("before-station");
  controller.writeStationResult();
  if (mode === "before-shutdown") pause("before-shutdown");
  controller.close("closed");
  out("done");
}

main().catch((err) => {
  out(`error ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
  process.exitCode = 1;
});
