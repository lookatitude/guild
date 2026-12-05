---
name: guild-verify-done
description: Final gate before task close, and the home of Guild's verify-the-claim discipline — no completion language before an independent VCS diff confirms the change exists on disk. Runs five checks: (1) tests the spec defined, (2) scope — every changed file traces to a lane's diff, (3) success-criteria match, (4) no open blocker `followups:`, (5) assumptions reviewed. Writes `.guild/runs/<run-id>/verify.md` (pass/fail + run summary); on pass hands off to `guild:reflect`. TRIGGER: "is this done", "final check", "verify the task is complete", "run the done-gate", "ready to hand off — confirm the diff", "tests pass, are we done". DO NOT TRIGGER for: reviewing individual handoffs (guild:review), or starting new work.
when_to_use: Seventh and final step of Guild lifecycle, after guild:review confirms all lanes passed. Also the per-claim precondition a lane self-applies before emitting a handoff receipt — confirm the change with an independent diff before any success language.
type: meta
---

# guild:verify-done

The final checkpoint before a Guild task is allowed to close. Runs after `guild:review` has produced `.guild/runs/<run-id>/review.md` with no outstanding Stage 1 or Stage 2 blockers. Enforces the planning contract's success-criteria rule: every criterion from the spec must be demonstrably met. It is a gate, not a re-implementation: it reads artifacts and says pass or fail, it does not re-do specialist work.

## Input

Three required inputs, all already on disk by the time this skill fires:

1. `.guild/runs/<run-id>/review.md` — the per-lane pass/fail table from `guild:review`. If any lane is ✗, verify-done should never have been called; abort and return control to review.
2. The spec's `success_criteria` — from the source spec at `.guild/spec/<slug>.md` (written by `guild:brainstorm`) or a user-provided spec path referenced by the plan frontmatter. `§8.1` requires these be verifiable; this skill is where they are verified.
3. `.guild/runs/<run-id>/assumptions.md` — the assumption log aggregated from per-lane receipts by `guild:execute-plan` (see its Receipt collection section). If specialists flagged no assumptions during the run, this file may be empty or absent — treat an empty/missing file as "no assumptions to review" and skip the `assumptions` check's user-acknowledgement step. Only hard-fail the gate if the file exists with unresolved disputed entries.

Secondary inputs (re-read for the scope check): `.guild/runs/<run-id>/handoffs/*.md` for the full set of `changed_files` across lanes, and the approved plan `.guild/plan/<slug>.md` for each lane's declared `scope`. When a receipt is consumed, the embedded ```` ```guild.handoff.v2 ```` JSON block is the machine truth a consumer reads; the `guild.handoff_receipt.v1` YAML frontmatter is human-review context only (see §"Handoff contract" of the communication format policy). Read the `changed_files` / `evidence` / `followups` fields from that one embedded envelope — a frontmatter-only receipt with no embedded v2 block is not a valid machine receipt. Also, when present, `.guild/runs/<run-id>/diff-learn.json` (`guild.diff_understanding.v1` — bound by pointer to the implementation contract map, row 13; produced at P2 by `guild:plan`'s plan-impact step) for the brownfield blast-radius cross-check in the `scope` check. The two dispatch-integrity sinks (`logs/backend-degradation.jsonl`, `logs/tier-dispatch.jsonl`) feed the `dispatch-integrity` check and are read only through the `audit-run-sinks.ts` CLI — never hand-parsed here.

Before reading any input, fix what this gate rests on: run `guild gate inputs verify-done --session <token>` (add `--slug <plan-slug>` when the run has none) and keep the `Gate inputs: sha256:<hex>` line it prints. The manifest records the spec, plan, receipts, `review.md`, `assumptions.md`, `diff-learn.json`, both dispatch-integrity sinks, the TaskCell records under `task-cells/`, and the identity of the tested worktree (its HEAD and every changed source, test or configuration file). Any of them changed afterwards leaves the gate invalidated until verify-done runs again.

## Named checks

Each check has a stable name, used as its line in the report: `tests`, `scope`, `success-criteria`, `followups`, `assumptions`, `taskcell-join` (only when the run used TaskCells) and `dispatch-integrity`. All applicable checks must pass. Stop at the first failure and record which check failed.

1. **`tests` — tests pass.** Run whatever command the spec defined as the acceptance test. `§8.1` makes success criteria a planning-contract precondition, so there is a command to run — if there isn't, that is itself a fail (the spec was approved without a verifiable criterion). Capture exit code and tail of output into the verify report.
2. **`scope` — scope boundary.** First run the receipt gate and gate on its exit code — never eyeball the receipts:
   `node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/check-handoff-receipts.js" --cwd <repo-root> --run-id <run-id>`.
   A non-zero exit **FAILS** this check: a receipt without the five §8.2 `## <name>` sections or exactly one valid ```` ```guild.handoff.v2 ```` fence (a `## files changed` heading or a plain ```` ```json ```` fence) cannot prove its scope. Paste the refused files and defects as the `scope` evidence. Then union the `changed_files` across every lane's handoff receipt. For each file, confirm it falls inside the `scope` of the lane that produced it. Any file not traceable to a lane's `scope` is a boundary violation even if review missed it — verify-done is the last place to catch scope creep before merge. **Brownfield cross-check (P3 scope-check, when `diff-learn.json` is present):** the spec's plug point P3 (from the codebase-understanding spec §"Where it sits") feeds this check. Treat its `untraced_files` (changed files no graph node explains) and any `changed_files` whose `affected_layers` exceed what the plan's lanes declared as scope-creep signals — a changed file that the plan-impact step flagged as untraced and that no lane `scope` covers fails this check, not just a soft warning. Do not re-derive the diff here; consume the P2 artifact.
3. **`success-criteria` — success criteria match.** Walk the spec's `success_criteria` list item by item and tick each off against the receipts' `evidence:` fields and the test output from the `tests` check. A criterion with no corroborating evidence fails here even if tests pass, because `§8.1` makes criteria the contract, not the test suite.
4. **`followups` — no open blocker `followups:`.** Scan the union of `followups:` across receipts and `review.md`. A `followup` tagged or phrased as blocking (e.g., "must fix before merge", "blocks release") fails this check. Deferred/nice-to-have follow-ups are allowed through and carried into the run summary.
5. **`assumptions` — assumptions reviewed.** Surface `.guild/runs/<run-id>/assumptions.md` to the user. The user either acknowledges the log (pass) or disputes a specific assumption (fail — that assumption becomes a blocker to resolve before re-running verify-done). Per `§8.1`, review at the end is the whole point of the assumption log; do not skip it just because review.md was clean.
6. **`taskcell-join` — TaskCell artifact join (mandatory when TaskCells exist).** Run:
   `node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/task-cell-audit.js" --cwd . --run-id <run-id>`.
   A non-zero exit is a hard closeout failure. The audit reconstructs the run from the canonical bus/CAS and requires every assignment to join to its context, instance, attempt, acknowledgment, handoff, deterministic validation, acceptance, and immutable terminal record. Do not infer completion from chat transcripts or legacy `.guild/runs/<run-id>/tasks/` files.
7. **`dispatch-integrity` — dispatch integrity (sink audit).** Read the run's two dedicated dispatch-integrity sinks — `logs/backend-degradation.jsonl` (`guild.backend_degradation.v1` — a lane that ran on a DOWNGRADED backend) and `logs/tier-dispatch.jsonl` (`guild.tier_dispatch.v1` — a dispatch that violated the tier contract, including an un-tiered `missing_model`). These sinks are deliberately separate from `logs/v1.4-events.jsonl` and are surfaced NOWHERE else, so a silent backend downgrade or an un-tiered dispatch would otherwise pass this gate unseen — a run that is auditable-by-path only must instead be VISIBLY dirty. Do not eyeball the jsonl; run the deterministic audit and gate on its exit code:
   ```bash
   node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/audit-run-sinks.js" --run-id <run-id> --cwd <repo-root>
   ```
   Exit 0 → clean (no degradations, no tier violations), this check passes; exit 1 → the run is dispatch-dirty and this check **FAILS** — paste the printed `## Sink audit` block as the `dispatch-integrity` evidence line. The only way a dirty run passes is if the operator explicitly accepts each named degradation/violation as a documented entry in the assumption log (the `assumptions` check); an unreviewed degradation is a hard fail.

## Output

Write a single artifact:

```
.guild/runs/<run-id>/verify.md
```

It contains, in order:

- **Overall status** — the first line after the title is exactly `Overall status: pass` or `Overall status: fail` (consumers grep this literal; do not reword it). `pass` needs every applicable named check present and passed; `fail` needs at least one named check failed.
- **Per-check result** — one line per applicable check, `- <name>: pass|fail — <evidence>` (test command + exit code, scope-creep file list if any, criterion-to-evidence mapping, blocker-followup list, assumption-review outcome, the `task-cell-audit.ts` exit code, and the dispatch-integrity Sink audit block + `audit-run-sinks.ts` exit code). Omit `taskcell-join` only when the run used no TaskCells.
- **The citation** — the `Gate inputs: sha256:<hex>` line from `guild gate inputs`, exactly once.
- **Run summary** — what shipped (changed files grouped by lane), which assumptions were acknowledged, open non-blocking follow-ups to carry forward into the next task's plan.

Start the file from this skeleton; keep the first two lines byte-for-byte (fill `<run-id>`, pick one of `pass`/`fail`):

```markdown
# Verify — <run-id>
Overall status: pass

- tests: pass — <command>, exit 0
- scope: pass — every changed file traces to a lane
- success-criteria: pass — <criterion> ← <evidence>
- followups: pass — no blocking follow-up
- assumptions: pass — acknowledged by <name>
- taskcell-join: pass — task-cell-audit exit 0
- dispatch-integrity: pass — audit-run-sinks exit 0

Gate inputs: sha256:<hex>

## Run summary
- <lane>: <changed files>
```

Keep it terse and grep-friendly; downstream (`guild:reflect`) reads this file, not the specialist transcripts.

## Verify the claim against an independent diff (absorbed)

This skill is the home of Guild's per-claim verification discipline: **no
completion or success language before an independent VCS diff confirms the
change exists on disk.** A completion claim is a hypothesis until the diff
proves it — a lane that writes "done — all changes applied" over an empty tree,
a partial edit, or changes in the wrong path poisons the receipt that
`guild:review` then trusts, and the gap surfaces a lane later, far from its
origin.

One principle, two scopes:

- **Per-claim precondition (every lane, before its receipt).** Before writing
  any of "done", "complete", "finished", "ready to hand off", or "tests pass",
  the specialist takes an independent diff and gates the claim on it — never
  trusting its own running narrative of what it changed:
  ```bash
  git status --porcelain            # every modified/added/untracked path
  git diff --stat HEAD              # scope of the change
  git diff HEAD -- <expected-paths> # the change is where the lane scoped it
  ```
  For every scoped file, confirm a diff hunk exists; for every diff hunk,
  confirm it traces to the lane scope (an out-of-scope edit is a finding, not a
  pass). Run the spec's defined checks and capture the **actual** exit status —
  never infer pass from "it should pass". Diff present + in-scope + checks green
  → the claim is evidence-backed, proceed to the receipt; otherwise do **not**
  claim completion — report the gap with the diff output as evidence and
  continue the work.

- **Final multi-lane gate (the named checks above).** They re-apply the same
  diff-is-the-evidence rule across the whole run: the `scope` check unions the
  `changed_files` across every receipt and re-confirms each traces to its
  lane's `scope`, and the `tests` check re-runs the spec's test rather than trusting a
  receipt's word.

The VCS diff — not the narrative — is the single source of truth for what
changed, at both scopes.

## Handoff

On pass, hand off to `guild:reflect` (lands in P5 — for P1 this is a forward reference and acceptable; if `guild:reflect` is not yet installed, stop here and return the verify.md path to the user). The handoff payload:

- `run_id` — the run directory name.
- `verify_path` — absolute path to `.guild/runs/<run-id>/verify.md`.
- `review_path` — carried forward from `guild:review`.
- `assumptions_path` — `.guild/runs/<run-id>/assumptions.md`, acknowledged.
- `followups` — the non-blocking follow-up list from the run summary, for the next task's plan.

## Failure mode

On fail, annotate `verify.md` with the specific failing check and the evidence that failed it (test output, scope-creep file, unmet criterion, blocker `followup`, or disputed assumption). Do **not** auto-rollback, do **not** re-dispatch specialists, do **not** amend receipts. Return control to the user with the path to `verify.md` and a one-line summary of what failed. The user decides whether to loop back to `guild:execute-plan` (for `tests`, `success-criteria` or `followups` failures), to `guild:plan` (for `scope` violations that imply the plan was wrong), or to live with an assumption dispute (`assumptions`). Verify-done is a gate; gates report, they do not self-heal.
