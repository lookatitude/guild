#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/team-decide.ts
 *
 * Stable CLI shim for the REUSABLE pre-dispatch team-decision interaction
 * (lane T6b). Implementation:
 * src/domains/teams/compose/team-decision-surface.ts.
 *
 * Every phase that can dispatch runs `gate` FIRST and stops on a non-zero exit:
 *
 *   review      npx tsx src/runtime/cli/team-decide.ts review  --proposal <f.yaml|f.json>
 *                   [--previous <f>] [--schedule <f>] [--decision <f>] [--json]
 *   restructure npx tsx src/runtime/cli/team-decide.ts restructure --proposal <f> --edits <f.json>
 *                   --decided-by <user|operator>[:<id>] --channel <interactive_prompt|terminal_prompt|file_gate> [--json]
 *   gate        npx tsx src/runtime/cli/team-decide.ts gate --proposal <f>
 *                   --cwd <repo-root> [--run-id <id>] [--phase <p>] [--json]
 *   persist     npx tsx src/runtime/cli/team-decide.ts persist --proposal <f> --cwd <root>
 *   record      npx tsx src/runtime/cli/team-decide.ts record --proposal <f> --cwd <root>
 *                   --decision <approve|reject> --decided-by <user|operator>[:<id>]
 *                   --channel <interactive_prompt|terminal_prompt|file_gate> [--decided-at <ts>]
 *   bind        npx tsx src/runtime/cli/team-decide.ts bind --cwd <root> --phase <p> --class <c>
 *                   --source-id <id> --workflow-id <id> --component <id>@<version>
 *                   --proposal <rel> --plan <rel> --qa-policy <rel>
 *
 * `bind` (W03/W04) prints the `plan_ref` + `provenance` a phase proposal must
 * carry before approval when the phase runs a composed workflow, and the
 * proposal stamped with them under its recomputed `proposal_hash`. It runs every
 * W03 composition check except the binding itself; exit 3 on any violation.
 *
 * `gate` reads the PERSISTED decision trail under
 * `.guild/runs/<run-id>/team-plan/` - an in-memory or caller-supplied approval
 * is never accepted. Exit 0 = dispatch authorized; exit 3 = refused (fails
 * closed); exit 1 = usage/argument error; exit 2 = unreadable artifact.
 *
 * ── T7R-R1-B1: WHY `persist` AND `record` EXIST ─────────────────────────────
 * The approve-before-dispatch gate is now MANDATORY on the real launcher path,
 * so the trail it reads must actually be WRITTEN by production composition.
 * Before this, `writeProposal` / `writeDecision` had no non-test callers at all
 * - composition was skill prose, and prose is not a security step. These two
 * verbs are the deterministic code that lands the trail:
 *
 *   persist  writes the composed guild.team_proposal.v2 into the run trail
 *            (immutable; a changed roster is a NEW version, never an edit).
 *            Persisting a PROPOSAL is not an approval and authorizes nothing.
 *   record   routes the user's decision through `recordDecision` -> the frozen
 *            §4 user-actor allowlist - and persists it via `writeDecision`.
 *
 * `record` still cannot manufacture an approval: `recordDecision` refuses any
 * actor kind outside {user, operator} (every agent-side identity included) and
 * any channel outside the closed provenance enum, and `writeDecision` refuses an
 * artifact whose self-referential decision_hash does not recompute. The verb is
 * the CONFIRMATION PATH's recording step, not a substitute for the confirmation.
 */

import * as fs from "fs";
import * as path from "path";

import { parseYaml } from "../../domains/state";
import {
  buildProposalReview,
  loadPersistedDecisions,
  planRestructure,
  preDispatchGate,
  renderProposalReview,
  renderRestructurePlan,
  type LoadedDecision,
} from "../../domains/teams/index";
import { proposalHashOf, writeProposal, type TeamProposalV2 } from "../../domains/teams/index";
import type { TeamScheduleV1 } from "../../domains/teams/index";
import { recordDecision, writeDecision, type TeamDecisionV1 } from "../../domains/teams/index";
import { ensureStorageLayout } from "../../../scripts/lib/state/ensure-storage-layout";
import { COMPONENT_DEFINITION_SEGMENT, loadComponentRegistry, loadPhaseCompositionInputs, phaseBinding, recordTeamApproval, type WorkflowClass } from "../../domains/lifecycle";
import { checkContained, isRefused } from "../../domains/kernel";
import { createGuildStorage } from "../../domains/state";

const USAGE = [
  "usage: team-decide.ts <review|restructure|gate|persist|record|bind> [flags]",
  "  review      --proposal <f> [--previous <f>] [--schedule <f>] [--decision <f>] [--json]",
  "  restructure --proposal <f> --edits <f.json> --decided-by <actor> --channel <c> [--json]",
  "  gate        --proposal <f> --cwd <root> [--run-id <id>] [--phase <p>] [--json]",
  "  persist     --proposal <f> --cwd <root> [--json]",
  "  record      --proposal <f> --cwd <root> --decision <approve|reject> --decided-by <actor>",
  "              --channel <c> [--decided-at <rfc3339>] [--json]",
  "  bind        --cwd <root> --phase <p> --class <c> --source-id <id> --workflow-id <id>",
  "              --component <id>@<version> --proposal <rel> --plan <rel> --qa-policy <rel>",
].join("\n");

interface Flags {
  [k: string]: string | boolean | undefined;
}

function parseFlags(argv: string[]): Flags | { error: string } {
  const out: Flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) return { error: "unexpected positional argument: " + a };
    const eq = a.indexOf("=");
    const key = (eq === -1 ? a.slice(2) : a.slice(2, eq)).replace(/-/g, "_");
    if (eq !== -1) out[key] = a.slice(eq + 1);
    else if (a === "--json") out[key] = true;
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith("--")) out[key] = argv[++i];
    else out[key] = true;
  }
  return out;
}

/** Read a proposal/decision/schedule artifact (YAML or JSON) - read-only. */
function readArtifact(p: unknown): any {
  if (typeof p !== "string" || p.length === 0) throw new Error("missing file argument");
  const abs = path.resolve(p);
  const raw = fs.readFileSync(abs, "utf8");
  return abs.endsWith(".json") ? JSON.parse(raw) : parseYaml(raw);
}

export function main(argv: string[] = process.argv.slice(2)): number {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const verb = argv[0];
  const parsed = parseFlags(argv.slice(1));
  if ("error" in parsed) {
    process.stderr.write(parsed.error + "\n" + USAGE + "\n");
    return 1;
  }
  const f = parsed as Flags;
  const json = f["json"] === true;

  try {
    if (verb === "review") {
      const proposal = readArtifact(f["proposal"]) as TeamProposalV2;
      const previous = f["previous"] ? (readArtifact(f["previous"]) as TeamProposalV2) : null;
      const schedule = f["schedule"] ? (readArtifact(f["schedule"]) as TeamScheduleV1) : null;
      const decision = f["decision"] ? (readArtifact(f["decision"]) as TeamDecisionV1) : null;
      const view = buildProposalReview({ proposal, previous, schedule, decision });
      process.stdout.write(json ? JSON.stringify(view, null, 2) + "\n" : renderProposalReview(view));
      return 0;
    }

    if (verb === "restructure") {
      const proposal = readArtifact(f["proposal"]) as TeamProposalV2;
      const edits = readArtifact(f["edits"]);
      if (!Array.isArray(edits)) {
        process.stderr.write("--edits must be a JSON array of restructure edits\n");
        return 1;
      }
      const decidedBy = f["decided_by"];
      const channel = f["channel"];
      if (typeof decidedBy !== "string" || typeof channel !== "string") {
        process.stderr.write(
          "--decided-by and --channel are required: a restructure is a USER act and is " +
            "recorded with its confirmation provenance\n"
        );
        return 1;
      }
      // `--decided-by <kind>[:<id>]` is parsed into the TYPED §4 actor object;
      // the validator in team-decision.ts owns which kinds/ids are allowed, so
      // an agent-side identity is refused there, not here.
      const [actorKind, actorId] = decidedBy.split(":");
      const actor = actorId === undefined ? { kind: actorKind } : { kind: actorKind, id: actorId };
      const plan = planRestructure(proposal, {
        decision: "restructure",
        restructure_edits: edits,
        decided_by: actor,
        decision_channel: channel,
      } as any);
      // T6B-R1-B4: a CONVERGED iteration mints nothing - `plan.result` is null,
      // `plan.proposal` is the untouched current proposal, and the JSON says so
      // with explicit nulls rather than echoing a freshly-minted version.
      process.stdout.write(
        json
          ? JSON.stringify(
              {
                converged: plan.converged,
                proposal: plan.proposal,
                new_proposal: plan.result?.new_proposal ?? null,
                restructure_decision: plan.result?.restructure_decision ?? null,
                new_decision_state: plan.result?.new_decision_state ?? null,
                lost_obligations: plan.result?.lost_obligations ?? [],
                no_op_edits: plan.no_op_edits,
                uncited_roster_delta: plan.uncited_roster_delta,
                cap_reintroduction: plan.cap_reintroduction,
                valid: plan.valid,
              },
              null,
              2
            ) + "\n"
          : renderRestructurePlan(plan) +
              renderProposalReview(
                buildProposalReview({
                  proposal: plan.proposal,
                  previous: plan.converged ? null : proposal,
                  lost_obligations: plan.result?.lost_obligations ?? [],
                })
              )
      );
      return plan.valid ? 0 : 3;
    }

    if (verb === "gate") {
      const proposal = readArtifact(f["proposal"]) as TeamProposalV2;
      const cwd = typeof f["cwd"] === "string" ? path.resolve(f["cwd"]) : process.cwd();
      const runId = typeof f["run_id"] === "string" ? f["run_id"] : proposal.run_id;
      const phase = typeof f["phase"] === "string" ? f["phase"] : proposal.phase;
      const decisions: LoadedDecision[] = loadPersistedDecisions(cwd, runId, phase);
      const verdict = preDispatchGate(proposal, decisions);
      const view = buildProposalReview({ proposal, gate: verdict });
      process.stdout.write(
        json
          ? JSON.stringify({ verdict, view }, null, 2) + "\n"
          : renderProposalReview(view) +
              "\nTRAIL (" +
              decisions.length +
              " persisted decision artifact(s) considered)\n" +
              verdict.considered.map((c) => "  " + c.source_path + ": " + c.verdict).join("\n") +
              "\n"
      );
      if (!verdict.allowed) {
        process.stderr.write(
          "DISPATCH BLOCKED (" + verdict.refusal + "): " + verdict.reason + "\n"
        );
        return 3;
      }
      return 0;
    }

    if (verb === "persist") {
      // T7R-R1-B1: the composition-side writer. Persisting a PROPOSAL is not an
      // approval - it only puts the exact bytes the user is asked about into the
      // immutable §1 trail so the mandatory dispatch gate has something to bind.
      const proposal = readArtifact(f["proposal"]) as TeamProposalV2;
      const cwd = typeof f["cwd"] === "string" ? path.resolve(f["cwd"]) : process.cwd();
      const written = writeProposal(cwd, proposal);
      process.stdout.write(
        json
          ? JSON.stringify({ proposal_path: written, proposal_hash: proposal.proposal_hash }, null, 2) + "\n"
          : "persisted proposal: " + written + "\n"
      );
      return 0;
    }

    if (verb === "record") {
      // The user's decision, recorded through the canonical builder. Every
      // refusal that matters lives in recordDecision/writeDecision: the §4
      // user-actor allowlist (no agent identity can ever decide), the closed
      // channel enum, and the recomputed decision_hash. Nothing is decided here.
      const proposal = readArtifact(f["proposal"]) as TeamProposalV2;
      const cwd = typeof f["cwd"] === "string" ? path.resolve(f["cwd"]) : process.cwd();
      const decision = f["decision"];
      const decidedBy = f["decided_by"];
      const channel = f["channel"];
      if (
        typeof decision !== "string" ||
        typeof decidedBy !== "string" ||
        typeof channel !== "string"
      ) {
        process.stderr.write(
          "--decision, --decided-by and --channel are required: a team decision is a USER act " +
            "and is recorded with its confirmation provenance\n"
        );
        return 1;
      }
      const [actorKind, actorId] = decidedBy.split(":");
      const actor = actorId === undefined ? { kind: actorKind } : { kind: actorKind, id: actorId };
      const built = recordDecision(proposal, {
        decision,
        decided_by: actor,
        decision_channel: channel,
        ...(typeof f["decided_at"] === "string" ? { decided_at: f["decided_at"] } : {}),
      } as any);
      const written = writeDecision(cwd, built);
      // The phase's approval gate, recorded with the manifest of what was approved.
      let gate: string | null = null;
      try {
        gate = recordTeamApproval(cwd, built.run_id, built.phase);
      } catch (err) {
        process.stderr.write(`warn: d5@${built.phase} not recorded: ${err instanceof Error ? err.message : String(err)}\n`);
      }
      process.stdout.write(
        json
          ? JSON.stringify({ decision_path: written, decision: built, gate }, null, 2) + "\n"
          : "recorded " +
              built.decision +
              " by " +
              built.decided_by +
              "\npersisted decision: " +
              written +
              "\n"
      );
      return 0;
    }

    if (verb === "bind") {
      const need = ["phase", "class", "source_id", "workflow_id", "component", "proposal", "plan", "qa_policy"];
      const missing = need.filter((k) => typeof f[k] !== "string");
      const ref = typeof f["component"] === "string" ? /^([^@]+)@([^@]+)$/.exec(f["component"]) : null;
      if (missing.length || !ref) {
        process.stderr.write(
          (missing.length ? "missing --" + missing.join(", --").replace(/_/g, "-") : "--component must be <id>@<version>") + "\n" + USAGE + "\n"
        );
        return 1;
      }
      const cwd = typeof f["cwd"] === "string" ? path.resolve(f["cwd"]) : process.cwd();
      const refused = (violations: Array<{ rule: string; detail: string }>): number => {
        process.stderr.write("BIND REFUSED:\n" + violations.map((v) => "  " + v.rule + ": " + v.detail).join("\n") + "\n");
        return 3;
      };
      const loaded = loadPhaseCompositionInputs({ root: cwd, proposal: f["proposal"] as string, plan: f["plan"] as string, qa_policy: f["qa_policy"] as string });
      if (!loaded.ok) return refused(loaded.violations);
      // The registry loader reads every *.yaml under the component tree; prove the
      // tree and each file resolve inside the project root before it does.
      const storage = createGuildStorage(cwd, { activeRoot: cwd, profile: "standalone" }); // no discovery reads outside the checked root
      const compDir = storage.definition(COMPONENT_DEFINITION_SEGMENT);
      const escapes: Array<{ rule: string; detail: string }> = [];
      const relDir = path.relative(cwd, compDir);
      const dirCheck = checkContained(cwd, relDir);
      if (isRefused(dirCheck)) escapes.push({ rule: "path-not-contained", detail: `${relDir} [${dirCheck.code}]` });
      else if (fs.existsSync(compDir)) {
        for (const name of fs.readdirSync(compDir).filter((n) => /\.ya?ml$/.test(n))) {
          const c = checkContained(cwd, path.join(relDir, name), { policy: "physical", requireRegularFileLeaf: true });
          if (isRefused(c)) escapes.push({ rule: "path-not-contained", detail: `${path.join(relDir, name)} [${c.code}]` });
        }
      }
      if (escapes.length) return refused(escapes);
      const reg = loadComponentRegistry({ cwd, storage });
      if (!reg.ok) return refused(reg.violations);
      const b = phaseBinding(reg.registry, {
        phase: f["phase"] as string,
        class: f["class"] as WorkflowClass,
        workflow: { source_id: f["source_id"] as string, id: f["workflow_id"] as string },
        root: { id: ref[1], version: ref[2] },
        proposal: loaded.proposal,
        plan: loaded.plan,
        qa_policy: loaded.qa_policy,
      });
      if (!b.ok) return refused(b.violations);
      // The binding changes the proposal bytes, so the stamped proposal is returned under its recomputed hash.
      const stamped: Record<string, unknown> = { ...(loaded.proposal as Record<string, unknown>), plan_ref: b.plan_ref, provenance: b.provenance };
      stamped.proposal_hash = proposalHashOf(stamped as unknown as TeamProposalV2);
      process.stdout.write(JSON.stringify({ plan_ref: b.plan_ref, provenance: b.provenance, proposal: stamped }, null, 2) + "\n");
      return 0;
    }

    process.stderr.write("unknown sub-verb: " + String(verb) + "\n" + USAGE + "\n");
    return 1;
  } catch (err) {
    process.stderr.write(String(err instanceof Error ? err.message : err) + "\n");
    return 2;
  }
}

if (require.main === module) {
  process.exit(main());
}
