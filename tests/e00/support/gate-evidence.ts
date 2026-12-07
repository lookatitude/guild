/**
 * Real gate evidence for a run, written the way the deciding skills write it:
 * a team proposal and an approve decision per phase, the quality report
 * citing the manifest `guild gate inputs` wrote, the operations first-run
 * consent record. The gate evaluator reads these; nothing here writes a gate
 * record.
 */
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { composeProposal, recordDecision, writeDecision, writeProposal } from "../../../src/domains/teams";
import { runGateCommand } from "../../../src/runtime/cli/guild-gate";

export interface EvidenceRun {
  readonly root: string;
  readonly runId: string;
  readonly bindingRef: string;
  readonly runDir: string;
}

/** A team proposal for `phase` (naming the plan it was composed from, when given) and the user's approve decision over it. */
export function approveTeam(run: EvidenceRun, phase: string, opts: { decision?: "approve" | "restructure" | "none"; decidedAt?: string; plan?: string } = {}): void {
  const participants = [
    { participant_id: "t1", participation_kind: "worker", role_ref: "backend", necessity_rationale: "owns T1", owned_obligations: ["ob-t1"], depends_on: [], tier: "mid", purpose: "implementation", capability_scope: null, backend: "team" },
  ];
  const proposal = composeProposal({
    run_id: run.runId,
    phase,
    participants,
    obligations: [{ obligation_id: "ob-t1", source: "plan_item", text: "work owned by t1", disposition: { owners: ["t1"] } }],
    excluded_roles: [],
    ...(opts.plan !== undefined ? { plan_ref: { path: opts.plan, sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(run.root, opts.plan))).digest("hex") } } : {}),
  } as never);
  if (!fs.existsSync(path.join(run.runDir, "team-plan", `${phase}.proposal.v1.yaml`))) writeProposal(run.root, proposal);
  if (opts.decision === "none") return;
  const decision = recordDecision(proposal, {
    decision: (opts.decision ?? "approve") as "approve" | "restructure",
    decided_by: { kind: "operator" },
    decision_channel: "interactive_prompt",
    ...(opts.decision === "restructure" ? { restructure_edits: [{ remove: { participant_id: "t1" } }] } : {}),
    ...(opts.decidedAt ? { decided_at: opts.decidedAt } : {}),
  } as never);
  writeDecision(run.root, decision);
}

/** Run `guild gate inputs <gate>` for the run and return its citation line. */
export function gateInputs(run: EvidenceRun, gate: string, slug?: string): string {
  const r = runGateCommand(["inputs", gate, ...(slug ? ["--slug", slug] : [])], { root: run.root, run_id: run.runId, binding_ref: run.bindingRef });
  if (r.code !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout).cite as string;
}

/** The quality report, citing a fresh manifest. */
export function writeQualityReport(run: EvidenceRun, verdict: "release" | "block" | "abort" = "release", recommendation: "RELEASE-READY" | "BLOCK" = "RELEASE-READY", override?: string): string {
  const cite = gateInputs(run, "product.qa");
  const file = path.join(run.runDir, "quality", `${run.runId}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    [`# Quality — ${run.runId}`, "", "## Checks", "- unit: pass", "", `Recommendation: ${recommendation}`, ...(override ? [`Override: ${override}`] : []), cite, "", `Verdict: ${verdict}`, ""].join("\n"),
  );
  return file;
}

/** The operations first-run consent record. */
export function writeOpsConsent(run: EvidenceRun, runId = run.runId): string {
  const file = path.join(run.runDir, "ops", "first-run-consent.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ schema_version: "guild.ops_first_run_consent.v1", run_id: runId, consented_by: "operator", consented_at: "2026-12-04T00:00:00Z" }) + "\n");
  return file;
}

/** Passing evidence for every protected gate a class graph carries. */
export function satisfyClassGates(run: EvidenceRun, klass: string): void {
  if (klass === "product") {
    approveTeam(run, "build");
    writeQualityReport(run);
  }
  if (klass === "ops") writeOpsConsent(run);
}
