---
name: guild-execute-plan
description: For each specialist lane in the plan: invoke `guild:context-assemble` to build the bundle, auto-score the lane to its lowest viable model tier (dispatched via the Agent `model` param; honors `--model-tier` and per-lane pins), then dispatch each lane via the agent_mode-resolved backend (team / tmux primary; in-process Agent() dispatch for no-tmux hosts; subagent last resort) as an ephemeral one-agent-per-task §task§agent (spawn → work → extract learnings → dismiss). Runs the advisor escalation protocol when a low-tier agent emits `escalate`. Parallelize lanes when `depends-on:` allows. Collect per-lane handoff receipts at `.guild/runs/<run-id>/handoffs/<specialist>-<task-id>.md`. TRIGGER: "execute the plan", "run the lanes", "start specialist work", "dispatch the team", "dispatch each lane at its tier", "escalate this to the advisor". DO NOT TRIGGER for: explaining the plan (guild:plan owns that), reviewing results (guild:review), writing more tests.
when_to_use: Fifth step of Guild lifecycle, after plan approved and per-specialist context bundles staged.
type: meta
indexed: true
---

# guild:execute-plan

Implements the task lifecycle execute step. Runs after `guild:plan` has produced an approved `.guild/plan/<slug>.md` and before `guild:review`. Dispatches every specialist lane per the DAG encoded by the lanes' `depends-on:` edges, and gathers one handoff receipt per lane into a single run directory `guild:review` consumes verbatim.

## Input

Five things, all required:

1. `.guild/plan/<slug>.md` — the approved per-specialist lane plan. Must have frontmatter `approved: true`; if approval is missing, refuse to dispatch and loop back to `guild:plan`'s approval gate.
1b. **The phase's team decision (`guild.team_decision.v1`) — the dispatch gate.** Dispatch accepts only a **current `approve` decision whose `proposal_hash` equals the hash recomputed from the persisted `guild.team_proposal.v2` artifact** (canonical-YAML SHA-256, hash field omitted — the frozen team-contracts rule). Stale, missing, or hash-mismatched decisions **fail closed**: refuse to dispatch and loop back to `guild:team-compose`'s decision gate (`guild:team-compose §"Team decision gate"`). This applies to EVERY dispatchable participant — workers, advisors, challengers, and reviewer slots alike — in every phase; an advisory label never bypasses the gate. Guild never auto-approves. Any post-approval change to a participant, obligation, dependency, tier/purpose, capability scope, backend, wave structure, concurrency, cost posture, or review independence invalidates the decision and requires renewed user approval.
2. The resolved per-phase team file from `guild:team-compose` — **resolved via `resolveTeamFile(guildRoot, slug, readActivePhase(cwd))`** (`src/domains/teams/compose/team-file.ts`) → `.guild/team/<slug>.<phase>.yaml` (current) or the legacy `.guild/team/<slug>.yaml` (read-only back-compat). **Pass the resolved per-phase path onward to the launcher** (`## Backend + routing`); a `null` return → request a phase-composition pass (loop back to `guild:team-compose`), never fabricate a path; a legacy hit → emit the one-line deprecation notice once per run (*"single-file team.yaml is legacy; re-compose to adopt per-phase teams"*). Authoritative for **team composition**: the specialist roster, per-specialist scope/dependencies/tiers, and agent-definition paths. **Not** the backend authority — the execution backend is resolved at command intake (`runStartPreflight`) and read from the run's resolved-settings snapshot (`snapshot.effective.agent_mode`, see `## Backend + routing (summary)`).
3. The run's **resolved-settings snapshot** — `.guild/runs/<run-id>/resolved-settings.json`, read via `readResolvedSettingsSnapshot` (`src/domains/lifecycle/runs/record/run-lifecycle.ts`). Authoritative for the execution backend (`snapshot.effective.agent_mode`) and the detected/recommended/selected review providers (`snapshot.providers`).
4. `.guild/runs/<run-id>/` — the run directory already created by the lifecycle start. Consume the lifecycle-owned canonical `run-<yyyymmdd-hhmmss>-<slug>` identity from the start result / `.guild/runs/current-run-id` sentinel and pass it unchanged as `--run-id` to the launcher. This skill and the launcher never mint, reshape, or replace a run id; every context bundle, handoff receipt, and assumption log roots under the inherited directory. A missing, unbound, or non-canonical identity blocks dispatch and must be repaired by starting the lifecycle, not by inventing a fallback.

Do not re-derive lanes from chat or from the spec. The plan is the single source of truth for what gets dispatched.

## Per-lane flow

Four strict phases per lane. A lane does not advance until the previous phase has produced its artifact:

1. **Context bundle.** Invoke `guild:context-assemble` for the lane; it writes `.guild/context/<run-id>/<specialist>-<task-id>.md` per §9.3. Read back the bundle's handoff receipt to confirm `bundle_path`, `token_estimate`, `layers_included`, and the linter-returned `definition_ref`. Join the lane owner to the team specialist and require the bundle ref to equal the team's committed ref exactly. A missing/malformed/mismatched ref or bundle blocks dispatch — never fall back to an absolute definition path or chat context.
2. **Tier resolution.** Auto-score the lane and resolve its tier per `## Tier resolution` — print the score + chosen tier (never silent). The resolved tier becomes the Agent `model` param at dispatch.
3. **Dispatch.** **First write the lane's `guild.task_run.v1` descriptor** (TE-01 — see `## Task-run descriptor + routing persistence`); then spawn an **ephemeral one-agent-per-task** agent (see `## §task§agent lifecycle`) at the resolved tier, using the snapshot-resolved backend (`snapshot.effective.agent_mode`), passing the bundle path as the primary task brief. Before spawning, inject three things: the **producer marker** — prompt line 1 plus its env twin (`## Capability-scope env injection` steps (2b)/(2c); contract in `dispatch.md §"Producer marker (line-1 + env)"`); the **capability-scope env vars** (`## Capability-scope env injection`); and **the canonical handoff protocol block** verbatim into the agent's prompt (`dispatch.md §"Handoff protocol"`) — substituting `<RECEIPT_PATH>` and `<TASK_ID>` for this lane before sending. The agent escalates via `## Advisor escalation` if it hits something above its tier. Routing rules, backend mechanics, env injection, and handoff protocol injection: `dispatch.md`.
4. **Receipt.** Confirm the agent wrote its handoff receipt to `.guild/runs/<run-id>/handoffs/<specialist>-<task-id>.md` per §8.2, **populate the receipt `host` block (`selected` / `degraded` / `independence`) from the lane's routing decision** (TE-03 — see `## Task-run descriptor + routing persistence`), then **extract its `learnings[]` and dismiss the agent** (lifecycle below). Gate the receipt with `node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/check-handoff-receipts.js" --cwd <repo-root> --receipt .guild/runs/<run-id>/handoffs/<specialist>-<task-id>.md` (this lane's receipt only) — a non-zero exit (a missing §8.2 `## changed_files` / `## opens_for` / `## assumptions` / `## evidence` / `## followups` section, or not exactly one valid ```` ```guild.handoff.v2 ```` fence) means the receipt is malformed → treat the lane as **FAILED**: record the failure in the run log and route it into `## Lane retry + dead-lettering` (retry up to `defaults.retry.max_attempts`, then checkpoint as dead) rather than immediately halting the run.

A specialist dispatched without a bundle violates the context contract (§9); one that completes without a receipt violates the handoff contract (§8.2). Either condition blocks `guild:review`.

## Task-run descriptor + routing persistence (TE-01 / TE-03)

The snapshot-resolved backend selects **how** a lane is dispatched, but the
**subagent / in-process (non-tmux) path runs through this skill** — the
tmux/team launcher (`src/runtime/cli/agent-team-launcher.ts`) covers only the team
backend. So on the model-driven path the task-run write and routing persistence
are done **here**, per lane.

> **Ownership guard — do these ONLY when `snapshot.effective.agent_mode ∈
> {`subagent`, `agent`}`** (the model-driven path; `agent` is the D5 **in-process**
> rung — use the enum value, not the concept name). The resolved
> `snapshot.effective.agent_mode` enum is `team | agent | subagent | auto`
> (`src/domains/config/settings/settings-resolver.ts`) — there is **no** `in-process` value; the
> in-process backend's value is **`agent`**. When `agent_mode` resolves to `team`
> (tmux/agent-team) **or** a remote backend, the **launcher owns the TE-01
> task_run write + the routing-decision persistence**
> (`src/runtime/cli/agent-team-launcher.ts`, EDIT-2/3) — this skill **MUST NOT** also
> write them, or the lane double-writes its `task_run.yaml` / receipt `host`
> block. The two backends partition the work cleanly: launcher = team + remote;
> this skill = `subagent` + `agent` (in-process). Test the snapshot's
> `agent_mode` value against `{subagent, agent}` before the writer call below;
> skip it on `team`/remote. (`auto` is resolved to a concrete value at intake, so
> the snapshot never carries `auto` here.)

**TE-01 — write the `guild.task_run.v1` descriptor BEFORE each dispatch attempt
(model-driven path only — see the ownership guard above).** After tier
resolution and before spawning, invoke the writer CLI (one file per attempt; a
re-dispatch overwrites — the writer handles it):

```bash
node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/write-task-run.js" \
  --cwd <repo-root> --run-id <run-id> --task-id <task-id> \
  --specialist <owner-role> \
  --context-bundle .guild/context/<run-id>/<specialist>-<task-id>.md \
  --depends-on <id,id,...> \
  --max-tokens <scored-budget> --max-turns <scored-turns> \
  [--needs-pr] [--needs-parallel] [--needs-network] \
  [--phase <phase>] \
  --isolation <worktree|none> --host-requested <kind>
```

It writes `.guild/runs/<run-id>/task-runs/<task-id>.yaml` (top-level
`task_run:` wrapper, `context_bundle`, `host.capability_requirements`). Derive
`--max-tokens`/`--max-turns` from the lane's **scored tier** (step 2 — not a flat
default) and the `--needs-*`/`--isolation`/`--host-requested` flags from the
lane's `team.yaml` `host:` block + scope. `--phase <phase>` (default `execute`)
sets the lifecycle phase stamped into the `guild.trace.dispatch.v1` event — it is
a real, caller-supplied phase, not derived from `--initiative-id`. Lanes running
mid-`/guild:build` should pass `--phase execute` explicitly (or the phase they
are actually in, e.g. `review` for a review-loop lane) rather than relying on
the default. The written
`host.capability_requirements` is the **same object** the router reads as
`LaneRequest.capabilityRequirements` in `route()` — writer→router round-trip
identity.

**TE-03 — persist the routing decision into the receipt `host` block** (model-driven
path only — same ownership guard; on team/remote the launcher persists it). When the
lane's handoff receipt is written, populate its `host` block from the
`RoutingDecision` (`route()` return / launcher-surfaced) — `selected`
(`RoutingDecision.host`), `degraded` (`RoutingDecision.degraded`), and
`independence` (`"strong" | "weak"`), with values **equal to** the decision (and
mirrored into run-state `LaneState.host` by the dispatch path).

**Single-host independence rule (state it, never leave implicit).** On the
single-host subagent path with no cross-host routing, set
`selected: <local host>`, `degraded: false`, and **`independence: "weak"` whenever
the reviewer shares the producer's host family** (the common no-cross-host case —
a same-host review is weak independence, exactly as the review broker stamps it).
`independence: "strong"` requires a genuinely different reviewer host family. A
single-host run is therefore `weak`, recorded — never silently `strong`.

## Tier resolution

Implements the cost-aware-tiering ADR (§2). Each lane is dispatched at the **lowest viable tier** — the default biases cheap; a `powerful` invocation must be justified by the score, an explicit override, or an advisor request.

1. **Auto-score (deterministic, via `scripts/score-tier.ts`).** Invoke the pure, LLM-free scorer — `node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/score-tier.js" --signals '<json>' --cwd <repo-root> [--model-tier <pin>]` → `{score, tier, model}` — passing the lane's signals (work-type verb read/summarize=0, draft/extract=+1, architect/review/schema=+2; blast-radius / file count; presence of an upstream `depends-on:` contract; security/correctness sensitivity; prior-attempt escalation on this lane +1, sticky for the run). The scorer is deterministic and costs **zero tokens** (a script call, not an LLM judgment) — so the dispatch trace is reproducible (SC-5). It applies steps 2–4 below internally and returns `score`+`tier`+`model` in one call. The plan's `complexity_score`/`tier` are the authoring estimate; the scorer confirms or supersedes them.
2. **Map score → tier** via the band cutoffs `models.thresholds` (default `{mid:1, powerful:3}`): `0 → cheap`, `1–2 → mid`, `≥3 → powerful`.
3. **Apply the precedence ladder (normative):** `--model-tier=` CLI escape hatch > per-lane plan `tier:` pin > `settings.json` `models.tiers`/`models.thresholds` > built-in default. A `--model-tier` value pins **every** lane in the run; a per-lane plan `tier:` pin overrides the auto-score for that one lane.
3b. **Research floor (above the ladder, non-downgradable).** A lane whose participant carries `purpose: research` (authoritative `work_class` metadata from its role definition — never inferred from the lane label) resolves `effective_complexity: hard` / `tier: powerful` (`research_always_hard`), regardless of the auto-score, any `--model-tier` value, or a per-lane pin — the ladder chooses *among tiers at or above the floor*, never below it. The floor is **transitive through every handoff**: advisor consults, retries, resumes, nested delegation, and generic sub-dispatches spawned from a research lane inherit it and cannot downgrade it. Record `forced_floor_reason: research_always_hard` in the dispatch trace and the lane's receipt whenever it fires.
4. **Resolve tier → model** through the host-agnostic `models.tiers` map (ADR §1/§10 — bound by pointer; within Claude `cheap=haiku`, `mid=sonnet`, `powerful=opus`). Within Claude this binds directly to the Agent tool `model:` param at dispatch.
5. **Print + record.** Surface the dispatch line (`lane <task-id> · score N · tier <tier> · model <model>`) and write the score + resolved tier into the run record under `.guild/runs/<run-id>/` (never silent — spec Risk). **Approved-tier consistency:** the approved `guild.team_proposal.v2` records each participant's tier — the re-score CONFIRMS it; if they differ, that is a §4 invalidating change (tier/purpose): do not silently dispatch at either value — surface a restructure (new proposal version) for renewed user approval. When `models.enabled: false`, skip scoring and dispatch at the backend default — EXCEPT `purpose: research` lanes, which dispatch `powerful` regardless (the step-3b floor holds with scoring disabled).
6. **Persist the re-scored tier into `team.yaml` (ARCH-6 Part 2 / W2-A3).** After auto-scoring a lane, write the scored tier back into the resolved per-phase `team.yaml`'s matching specialist entry via the **concurrent-safe writeback helper** — so the team-backend launcher's `tier ?? default_tier` (tooling's ARCH-6 Part 1) consumes the **re-scored** tier and tmux panes route at the per-lane score, not just the roster `default_tier`:

   ```ts
   import { writeBackScoredTier } from "../src/domains/config/capability/write-back-scored-tier";
   const result = writeBackScoredTier(resolvedTeamYamlPath, lane.owner, scoredTier);
   if (!result.ok) console.warn(result.message);  // non-fatal — degrades to default_tier, observably
   ```

   The helper is **lock-based** (`O_EXCL` lock on `<team.yaml>.scoring.lock`, atomic temp+rename, idempotent, **never throws**, releases the lock even on error), so parallel lanes completing at the same instant cannot clobber the generated team-shape artifact — this is why a raw inline hand-edit was wrong and this helper is right. `result.ok` is the success check; on `false`, surface `result.message` as a warning — a writeback failure is **non-fatal**: the lane still dispatches and the team backend simply routes that specialist at `default_tier` (observable degradation, never silent, never a hard stop) — EXCEPT a `purpose: research` lane, which must still route `powerful`: on writeback failure for a research lane, reassert the floor at dispatch (Agent `model` param / pane routing) rather than accept a `default_tier` downgrade (`research_always_hard` survives scoring-off, writeback failure, retries, and resume alike).

   The two backend paths now both honor the score: the **model-driven path** (subagent / `agent` in-process) applies the re-scored tier directly via the Agent `model:` param at dispatch; the **team-backend path** (tmux panes) reads the just-written `tier:` from `team.yaml`. `resolvedTeamYamlPath` is the path resolved via `resolveTeamFile` (the per-phase file). Skip the writeback when `models.enabled: false` (no scoring ran).

Config keys (`models.enabled`, `models.tiers`, `models.scoreWeights`, `models.thresholds`, …) are the closed-key `settings.json` `models:` block (ADR §10 — bound by pointer, never re-spelled).

## Advisor escalation

Implements ADR §3. When a low-tier agent hits something above its tier it gets **one powerful sub-answer for that sub-question only**, then continues — it is **not** re-run wholesale on the expensive model.

1. **Trigger.** Any of three conditions independently triggers an advisor escalation:
   - **`status: "escalate"`** — the agent emits `status: "escalate"` + an `escalate_reason` in its `guild.handoff.v2` envelope (in-flight dispatch envelope — canonical body at cost-aware-tiering ADR §5, bound by pointer; distinct from and never superseding the frozen `guild.handoff_receipt.v1`).
   - **Uncertainty markers** — the agent's output contains a phrase from `models.escalationMarkers` (e.g. "I'm not sure", "unclear", "cannot determine").
   - **Anomalously short output** (O-3; enabled by D-OBS-3 — the lane's output-token count falls below `models.shortOutputThreshold[task_type][tier]` in `settings.json`. **This trigger activates only when the threshold key exists** for the `(task_type, tier)` bucket; when absent, the trigger is silent and only the two deterministic triggers above govern. The benchmark analyzer derives and writes the threshold after ≥30 samples per bucket; the coordinator **reads `settings.json` only — no JSONL scanning at dispatch**.
2. **Advisor answers the sub-question only.** Spawn a `powerful` **advisor** agent that sees the **draft + the question + a compact critique instruction (~50 tokens)** and **never the raw file context** — this is what keeps the expensive call cheap. **Route the advisor to the resolved advisory substrate (universal-host C1).** Read the per-run advisory role from the snapshot — `snapshot.roles.advisory.substrate` (`RoleResolutionSet`, recorded by `runStartPreflight`) — and dispatch the advisor on that host. The DEFAULT Claude+Codex box resolves `advisory = claude` (the local advisor), so this is **byte-identical to today** on a default box; a box whose advisory role resolved to a different substrate routes the consult there. Never re-resolve the substrate here or guess from the host name — consume the snapshot's `roles.advisory` (capability-matrix-driven at preflight).
3. **Fold + continue.** The advisor returns via the same `guild.handoff.v2` envelope; the original cheap agent continues with the advisor's answer folded in. No wholesale re-run.
4. **Round cap.** `models.advisorRounds` (default `2`) caps advisor consults per lane — mirrors the `codex_cap`/`loop_cap` discipline. On exhaustion, record the lane `inconclusive: advisor budget exhausted` rather than silently escalating cost.
5. **Trail.** Record the escalation trail (trigger, sub-question, advisor tier, result ref, round count) in the run record under `.guild/runs/<run-id>/` alongside the dispatch trace, so SC-6 is verifiable. **When the escalation is persisted as a durable `guild.advisory.v1` AdvisoryRecord** (`src/domains/review/receipts/advisory-record.ts` `makeAdvisoryRecord`), **stamp the C1 `substrate` field from the resolved advisory role** — pass `advisorySubstrateFromRoles(snapshot.roles)` (`src/domains/config/models/role-resolver.ts`) as the `substrate:` input so the record carries `substrate == roles.advisory`:

   ```ts
   import { advisorySubstrateFromRoles } from "../src/domains/config/models/role-resolver";
   const rec = makeAdvisoryRecord({
     /* …id, recorded_at, phase, backend, question, advisors, … */
     substrate: advisorySubstrateFromRoles(snapshot.roles),  // C1: routed advisory host
   });
   ```

   `advisorySubstrateFromRoles` returns `undefined` when the role's substrate is absent/unknown — and an **absent `substrate` means the default local advisor (`"claude"`)** per advisory-record back-compat, so a default Claude box records `substrate: "claude"` (equivalently absent). This is the C1 routing change L8 deferred to this call-site (SC-5): advisory advice now ROUTES to and is RECORDED with the resolved substrate, not just resolved in preflight.

Review/critic work folds into this advisor pass + the existing `guild:review`/`qa` lanes — there is **no standalone reviewer agent type** (ADR O-1 resolution).

## Capability-scope env injection

Implements the dispatch-side of the v2 security ADR (bound by pointer). This is a **real orchestrator step, not aspirational scoping**: the scope IS published for the lane, the PreToolUse hook (`src/domains/security/policy/enforce.ts`) reads it, and an out-of-scope tool call is **blocked**.

**Environment-only delivery on code-backed transports.** Cmux, tmux, and remote backends inject the resolved scope into the real spawned process environment. They do not publish a pathname fallback: the shared writer documents a same-user ancestor-swap race, and raw writes can follow a planted scope symlink. The direct `Agent()` rungs are **unavailable for every scoped lane** until the host capability contract ships and verifies child-env carriage. The launcher enforces that refusal in code before emitting a production agent/subagent signal.

First, the **env vars**, injected **on the spawned lane agent only** (never the orchestrator process):

- **`GUILD_CAPABILITY_SCOPE`** = the resolver's `JSON.stringify(capability_scope)`. An explicit team value wins; when a canonical role omits the field, the source-owned role default is materialized. Only an unknown/project role with no explicit scope retains the legacy unscoped behavior.
- **`GUILD_AUTONOMY_CONTRACT`** = a JSON string array of tool-permission rules derived from the plan lane's `autonomy-policy` `may act without asking` entries, in Claude Code permission-rule grammar (e.g. `"Bash"`, `"Write"`, `"Read(*)"` — syntax per `src/domains/security/policy/enforce.ts`). **Omit when no machine-readable rules can be derived** (absent ⇒ no additional AND-masking).

**Per-backend injection (concrete, code-backed):**

- **Subagent / in-process (`agent`) — model-driven path:** the launcher refuses this rung when any lane has a resolved scope. The resolver contract below is retained for the future verified child-env capability and for the legacy unscoped unknown/project-role path; it does not authorize a scoped production `Agent()` call. Every `--dry-run`—scoped or unscoped—emits a non-dispatchable, write-free preview (`dispatchAllowed:false`, `previewOnly:true`) for inspection only; it consumes no approval override and writes no run-tree state:

  ```ts
  // (-1) CONSUME THE LAUNCHER'S FAIL-CLOSED DECISION BEFORE ANY LANE WORK.
  //      This applies whether the backend came from an explicit ladder choice
  //      or the run's frozen snapshot. Missing fields are not legacy permission:
  //      only the exact production tuple true/false authorizes Agent(). A scoped
  //      dry-run is inspection data and MUST terminate before task-run writes,
  //      scope resolution, descriptor consumption, or Agent().
  if (signal.dispatchAllowed !== true || signal.previewOnly !== false) {
    throw new Error(
      `direct dispatch refused: launcher did not authorize Agent() ` +
        `(dispatchAllowed=${String(signal.dispatchAllowed)}, ` +
        `previewOnly=${String(signal.previewOnly)})`,
    );
  }

  // (0) RESOLVE THE LANE'S SPECIALIST — do this FIRST; everything below reads it.
  //     The plan lane carries `owner` (+ task-id, depends-on, scope). `definition`
  //     and `definition_source` live on the TEAM file's `specialists[]`, keyed by
  //     `name` — they are NOT lane fields. Join them explicitly and FAIL CLOSED.
  //     Mirror `composeInProcessDispatch` EXACTLY (src/domains/dispatch/backends/inprocess-backend.ts):
  //     for a project specialist the definition must be the role-matched path
  //     `.guild/agents/<name>.md` — a missing, whitespace, arbitrary, or
  //     role-MISMATCHED path is not a valid GUILD_AGENT_DEFINITION, and the
  //     composer THROWS rather than emit a persona-stripped descriptor (#58).
  //     On this rung the skill is the producer, so the skill owns that check.
  const spec = team.specialists.find((s) => s.name === lane.owner);
  if (!spec) throw new Error(`lane ${lane.taskId}: no specialist named ${lane.owner} in the team file`);
  const isProject = spec.definition_source === "project";
  if (isProject && (!spec.definition_ref || spec.definition_ref.schema_version !== "guild.project_definition_ref.v1"))
    throw new Error(`lane ${lane.taskId}: project specialist ${spec.name} has no validated definition_ref`);
  const bundleLint = JSON.parse(runContextBundleLint(bundlePath));
  // Shipped lanes have no team ref: expect the producer's synthesized plugin-shipped ref (#221).
  const expectedRef = isProject ? spec.definition_ref
    : JSON.parse(runDefinitionRefForDispatch(["--name", spec.name, "--definition", spec.definition, "--source", "shipped",
        ...(spec.tier ? ["--tier", spec.tier] : []), ...(spec.default_tier ? ["--default-tier", spec.default_tier] : []),
        ...(spec.capability_scope ? ["--capability-scope", spec.capability_scope.join(",")] : [])])).ref;
  if (!bundleLint.pass || JSON.stringify(bundleLint.definition_ref) !== JSON.stringify(expectedRef))
    throw new Error(`lane ${lane.taskId}: context bundle definition_ref does not match the team`);
  //   NORMALIZE ONCE, then use `definitionPath` for BOTH carriers. The composer
  //   compares TRIMMED, so a padded-but-canonical `"  .guild/agents/x.md  "`
  //   passes validation — and emitting the RAW field would then produce the
  //   malformed line-1 marker `GUILD_AGENT_DEFINITION=  .guild/agents/x.md  `,
  //   which the whole-line parser rejects outright. Normalizing here makes the
  //   two carriers agree by construction.
  const definitionPath = isProject
    ? (typeof spec.definition === "string" ? spec.definition.trim() : "")
    : undefined;
  if (isProject) {
    const expected = `.guild/agents/${spec.name}.md`;   // role-matched — that is WHY every
    if (definitionPath !== expected)                    // carrier can derive from spec.name
      throw new Error(
        `lane ${lane.taskId}: project specialist "${spec.name}" has an invalid definition ` +
          `path ${JSON.stringify(spec.definition)} — expected "${expected}"`,
      );
  }
  // (1) APPROVAL-BOUND SCOPE RESOLUTION — run the shipped resolver before the
  //     spawn. It requires the exact team path + SHA-256 emitted by the
  //     approve-before-dispatch launcher signal, refuses changed/substituted
  //     bytes, preserves an explicit approval-bound scope, and returns the exact
  //     env payload without a race-prone pathname backstop.
  //     Do not retype the defaults or read lane.capability_scope yourself.
  const scopeArgs = [
    path.join(pluginRoot, "runtime", "scripts", "resolve-specialist-capability-scope.js"),
    "--team", signal.teamPath, "--team-sha256", signal.teamSha256,
    "--cwd", repoRoot, "--run-id", runId,
    "--task-id", lane.taskId, "--role", lane.owner,
  ];
  if (autonomyRules?.length) {
    scopeArgs.push("--autonomy-contract", JSON.stringify(autonomyRules));
  }
  const scopeResolution = JSON.parse(
    execFileSync("node", scopeArgs, { encoding: "utf8" }),
  );
  // (2) ENV — resolver env includes GUILD_RUN_ID + GUILD_TASK_ID and
  //     GUILD_CAPABILITY_SCOPE when resolved.
  //     `descriptor` is the lane's entry in `signal.dispatchPlan` on the in-process rung, and
  //     `undefined` on the bare `subagent` rung (the launcher returned no plan) — that is the
  //     value the FORK below branches on.
  const descriptor = signal.dispatchPlan?.find((d) => d.name === lane.owner);
  const env = { ...(descriptor?.env ?? {}), ...scopeResolution.env };
  // ── FORK — TWO BRANCHES. Take exactly one; they do not share step (3). ─────
  if (descriptor) {
    // ── BRANCH A — IN-PROCESS (`agent`): a descriptor exists. ────────────────
    //   `composeInProcessDispatch` + `buildPrompt` already built the WHOLE
    //   dispatch: both producer-marker halves AND the teammate identity, lane
    //   scope, context-bundle pointer, assignment read-ack gate and wait
    //   instruction. Issue it AS-IS (`dispatch.md §"In-process dispatchPlan
    //   consumption"`). The ONLY permitted layering is the resolved `model` and
    //   the scope/run env keys built in steps (1)/(2). Do NOT rebuild the
    //   prompt and do NOT recompute `subagentType` — a rebuild silently DROPS
    //   everything in that list. Nothing below this branch applies.
    Agent({
      subagent_type: descriptor.subagentType,   // as-is — never recomputed here
      model: resolvedModel,                     // tiering is orthogonal (backend sends model:null)
      prompt: descriptor.prompt,                // as-is — never rebuilt here
      env,                                      // descriptor.env + steps (1)/(2)
    });
  } else {
    // ── BRANCH B — BARE `subagent` rung: NO descriptor. ──────────────────────
    //   `agent-team-launcher.ts` returned a bare {backend, reason, slug} signal
    //   for `resolvedMode !== "team"`, handing the whole `Agent()` construction
    //   back to this skill. HERE the skill IS the producer, so it stamps what
    //   composeInProcessDispatch/buildPrompt stamp on every other class.
    //
    // (2b) PRODUCER MARKER, ENV HALF — an env map is composed by whoever issues
    //     the dispatch, so it is structurally out of reach of quoted prose.
    env.GUILD_DISPATCH_PRODUCER = "guild.dispatch.v1";   // emit v1; parsers accept guild.dispatch.v<N>
    env.GUILD_SPECIALIST = spec.name;                    // identity carrier the guards match on
    if (resolvedTier) env.GUILD_TIER = resolvedTier;     // scored tier ?? default_tier — NEVER fabricate one
    if (Number.isFinite(laneScore)) env.GUILD_TIER_SCORE = String(laneScore); // audit-only; 0 IS a real score
    if (isProject) env.GUILD_AGENT_DEFINITION = definitionPath;  // #58 — unconditional for a project
                                                                 // specialist; the NORMALIZED team path
    // (2c) PRODUCER MARKER, PROMPT HALF — the line-1 twin of the env carrier, on
    //     a producer-owned position the lane's appended scope text can neither
    //     forge nor contradict. Emit exactly ONE line-1 marker, chosen by
    //     definition source — never both, never neither:
    //       project specialist → `GUILD_AGENT_DEFINITION=<definitionPath>`
    //         (#58 — carries the role via its path AND is the machine adoption proof)
    //       everything else    → `GUILD_DISPATCH_PRODUCER=guild.dispatch.v1 role=<name>`
    //     The marker is the prompt's FIRST LINE, `\n`-terminated, with nothing
    //     before it (no blank line, no leading whitespace, no preamble). Use the
    //     NORMALIZED `definitionPath`, never the raw field: a padded value would
    //     emit `GUILD_AGENT_DEFINITION=  .guild/agents/x.md  `, which the line-1
    //     parser rejects. Every role-bearing carrier derives from `spec.name`.
    const line1Marker = isProject
      ? `GUILD_AGENT_DEFINITION=${definitionPath}\n`
      : `GUILD_DISPATCH_PRODUCER=guild.dispatch.v1 role=${spec.name}\n`;
    // (2d) ADOPTION INSTRUCTION — the marker is MACHINE proof for the guard; it
    //     is NOT what makes the agent adopt the persona. A project specialist
    //     dispatches as the host-generic type, so without this human-readable
    //     instruction the lane runs as a generic agent that merely LOOKS
    //     compliant — syntactically complete, functionally persona-stripped.
    //     Emit the SAME instruction `buildPrompt` emits
    //     (`src/domains/config/prompting/team-prompt.ts` — keep them in step):
    const adoption = isProject
      ? `Your role definition is at \`${definitionPath}\` — read it FIRST and adopt it ` +
        `fully (persona, boundaries, TRIGGER / DO NOT TRIGGER limits). For each skill listed ` +
        `in its frontmatter \`skills:\`, load the project-local instance at ` +
        `\`.guild/skills/<skill>/SKILL.md\` when it exists before starting your lane. `
      : "";
    // The BRIEF — on this rung nothing built it for you, so build it here. It
    // must carry what `buildPrompt` gives every other class; the marker and
    // adoption text ADD to it and never replace it. NOTE what is deliberately
    // ABSENT: the `$GUILD_TASK_ASSIGNMENT` read-ack gate is PANE-ONLY — only
    // `tmux-backend.ts` / `pane-adapter.ts` export that variable, so instructing
    // a subagent to read it would point the lane at an unset env var.
    const handoffBlock = readHandoffProtocolBlock()               // the canonical block, verbatim
      .replace("<RECEIPT_PATH>", `.guild/runs/${runId}/handoffs/${spec.name}-${lane.taskId}.md`)
      .replace("<TASK_ID>", lane.taskId);                         // dispatch.md §"Handoff protocol"
    const brief =
      `You are the \`${spec.name}\` teammate for run-id \`${runId}\`. ` +
      `Your lane scope: \`${lane.scope}\`. ` +
      `Your context bundle is at \`.guild/context/${runId}/${spec.name}-${lane.taskId}.md\` — read it first. ` +
      handoffBlock;
    const prompt = line1Marker + adoption + brief;
    // (3) SPAWN — subagent_type is DEFINITION-SOURCE-RESOLVED (dispatch.md hard
    //     constraint). A project specialist has no host-registered agent under
    //     its name, so it dispatches as the host-generic type carrying
    //     GUILD_AGENT_DEFINITION + the adoption instruction above; a PreToolUse
    //     guard DENIES a general-purpose dispatch that claims a persona without
    //     them (#58). Only a SHIPPED machinery/dev-team agent goes by bare name.
    const subagentType = isProject ? GENERIC_SUBAGENT_TYPE : spec.name;
    Agent({ subagent_type: subagentType, model: resolvedModel, prompt, env });
  }
  ```

  **The `dispatchAllowed:true` / `previewOnly:false` check is unconditional before either direct branch.** A missing field, a scoped preview, or a frozen direct signal that was not evaluated by the current launcher is a refusal; no task-run write, resolver call, descriptor consumption, or `Agent()` may follow it. **The line-1 producer marker is UNCONDITIONAL on the BARE `subagent` rung — it is what makes a direct `Agent()` dispatch attributable at all.** Every OTHER dispatch class (team/tmux panes, cmux surfaces, in-process descriptors, remote) gets its marker from `composeInProcessDispatch` / `buildPrompt` / `paneCommand` in code. The D5 `subagent` rung is the ONE class with no launcher descriptor — the launcher hands the whole `Agent()` construction back to this skill — so an unmarked lane here is a lane the PreToolUse guards and the run trace cannot tell apart from an arbitrary non-Guild `Agent` call. **On the in-process (`agent`) rung, do NOT construct any of this**: the descriptor already carries both marker halves and the full brief — issue `descriptor.prompt` / `descriptor.subagentType` verbatim (`dispatch.md §"In-process dispatchPlan consumption"`), because rebuilding the prompt drops the teammate identity, scope, context pointer, read-ack gate, and wait instruction `buildPrompt` put there. Stamp both halves (env + prompt line 1) on every lane you construct yourself, at the first attempt and at every retry, resumed-dead re-dispatch, and nudge-replacement spawn. Never invent a value to fill a slot: omit `GUILD_TIER` when no tier resolved and `GUILD_TIER_SCORE` when no real score exists — a fabricated tier is worse than an absent one, because the guard would verify the model against a fiction. Full marker contract, the parse rules the guards apply, and the per-class table: `dispatch.md §"Producer marker (line-1 + env)"`.

  **Absent `capability_scope` is resolved, not interpreted by the model.** Canonical roles receive a source-owned default and therefore make direct Agent dispatch refuse until verified child-env carriage ships. An unknown/project role with no explicit scope retains the legacy clean fall-through. Omit `GUILD_AUTONOMY_CONTRACT` when its source is absent — never set an empty/`"undefined"` value.
- **Cmux, team/tmux, and remote:** the **launcher/backend** injects `GUILD_CAPABILITY_SCOPE` directly into the spawned process environment. It writes no scope file.

Enforcement engages from the environment. Absence is a clean fall-through only for the orchestrator, non-Guild sessions, and unknown/project roles with no approved scope; a canonical/scoped direct Agent lane is refused before dispatch. Full backend-specific wiring: `dispatch.md §"Capability-scope env injection"` and `dispatch.md §"In-process dispatchPlan consumption"`.

## §task§agent lifecycle

Implements ADR §6 (D3). The **default execution unit is an ephemeral per-task agent** — one agent per task, never shared across tasks, never left idle. This is **orthogonal to** (composes with, never replaces) the D5 `agent_mode` backend ladder: D5 picks the *backend* (team / agent / subagent), this fixes the *lifecycle* (ephemeral, per-task) on whichever backend D5 selected. The backend itself is settings-resolved at run-start intake (`runStartPreflight` → the resolved-settings snapshot) per the D5 ladder — team/tmux is **primary whenever tmux is available**, not opt-in; subagent is the fallback for CI / no-tmux hosts.

**Single-channel handoff protocol.** Every agent in this lifecycle writes its receipt file as its final action — a `guild.handoff_receipt.v1` wrapper embedding exactly one `guild.handoff.v2` block — never to chat. The canonical protocol block is injected verbatim into every brief at dispatch (step 3 of `## Per-lane flow`); full rules, the frozen field set (schema by pointer), and the injection block: `dispatch.md §"Handoff protocol"`.

Sequence **spawn → work → extract → dismiss**:

1. **Spawn.** Dispatch creates a **new** agent for the task at its resolved tier (`## Tier resolution`) with its pulled task-scoped context (`guild:context-assemble`). Two concurrent tasks get two **distinct** agents — never shared (SC-8).
2. **Work.** The agent executes, escalating via `## Advisor escalation` if it hits something above its tier.
3. **Extract.** On completion the agent extracts **learnings** into its `guild.handoff.v2` envelope (`learnings[]`); the coordinator lands them in the run record (`.guild/runs/<run-id>/`) and, where the gated reflection policy applies, into gated reflections (`.guild/reflections/` via `guild:reflect`). Learnings are **candidates only** — no auto-promotion (promotion stays with `guild:wiki-ingest`/`guild:decisions`).
4. **Dismiss.** The agent **terminates**. No idle agents persist; the next task is a **new** agent. This is why the default is an ephemeral per-task agent and not a long-lived worker pool.

The lead learns a lane finished only from its receipt, through `lane-receipt-wait` (`dispatch.md §"§task§agent lifecycle at dispatch"`). A host idle notification is never a result.

## Backend + routing (summary)

The backend is **not** chosen here, and it is **not** chosen at `guild:team-compose` either. It is resolved **once at command intake** by `runStartPreflight` (U3) per the D5 `agent_mode` ladder — **including the first-class cmux rung: cmux > tmux when the intake probe records `CMUX_WORKSPACE_ID`** — and frozen in the run's resolved-settings snapshot (U6 writes `.guild/runs/<run-id>/resolved-settings.json`). The snapshot carries the decision as **`snapshot.dispatch` = `{backend: cmux|tmux|agent|subagent, reason, facts}`** (W4, initiative `run-identity-and-dispatch`). **`execute-plan` reads that snapshot via `readResolvedSettingsSnapshot` (`src/domains/lifecycle/runs/record/run-lifecycle.ts`) and acts on `snapshot.dispatch.backend` (falling back to `snapshot.effective.agent_mode` + `snapshot.providers` only for a legacy snapshot that predates the field)** — it does NOT re-resolve settings, re-run the preflight, or re-read the ambient environment. The launcher enforces the same authority: `agent-team-launcher.ts` consumes the frozen `snapshot.dispatch` and performs **no dispatch-time ambient CMUX/tmux re-probe** when the block is present, so a mid-run environment change (a cmux workspace appearing or vanishing, tmux installed mid-run) **cannot** select a different backend than the run-start decision. `team.yaml` is authoritative for the **team composition** (which specialists, their scope, dependencies, tiers, agent-definition paths), **not** for the backend selection — the backend authority is the resolved snapshot. Mid-run config edits do not silently change execution behavior because the snapshot is fixed at intake. Three invariants you enforce at dispatch — full detail (backend table, launcher invocation, self-build routing table, parallelism rules) in `dispatch.md`:

- **cmux-first dispatch — the frozen `snapshot.dispatch.backend === "cmux"` rung, checked before tmux at the top of `team` (W4 landed: snapshot-frozen, first-class).** When the run's frozen snapshot records **`snapshot.dispatch.backend: "cmux"`** — resolved ONCE at run-start intake from the `CMUX_WORKSPACE_ID` fact and never re-read from the ambient environment at dispatch time (a legacy snapshot that predates the `dispatch` block falls back to one ambient `CMUX_WORKSPACE_ID` check at dispatch setup, then held constant for the whole run) — dispatch each lane as a **visible cmux terminal surface in the caller's workspace** instead of a tmux pane: one surface per lane via `cmux new-pane` / `cmux new-surface --focus false` (or the host-current equivalent) — **never** a focus-stealing verb; set each lane's own sidebar status/progress (`set-status` / `set-progress`) as it advances, a per-lane signal, never shared/aggregate. Lanes still write their handoff to `.guild/runs/<run-id>/handoffs/<specialist>-<task-id>.md` per the single-channel protocol (`## §task§agent lifecycle` below) — the surface is a dispatch/visibility mechanism, never a second handoff channel. The lead arms a **per-lane completion watcher** on each lane's own handoff file — never one watcher shared across lanes, since a finished lane must be actionable immediately, not sit behind whatever lane a shared watcher happens to be polling next. Once a lane's receipt is accepted, **reap its surface** — do not let finished surfaces linger. **The lead does all commits — lanes dispatched via cmux never commit their own work**, the same invariant as every other backend. **Launcher-owned obligations transfer to the lead.** Dispatching via cmux surfaces bypasses the tmux agent-team launcher, so the lead explicitly assumes what the launcher otherwise owns: (a) the team-mode task-run persistence under `.guild/runs/<run-id>/` — **auto-emit the dispatch receipts the launcher would have** by running the **cmux dispatch-receipt CLI** (`src/domains/dispatch/backends/pane-dispatch-trace.ts` — the cmux rung's launcher-bypass entry point, the executable form of "the dispatch records the launcher would have"), never by hand-writing those records. Invoke it ONCE per settled dispatch batch, after the surfaces are created and their pane ids collected — one `guild.trace.dispatch.v1` receipt per lane into the ORCHESTRATING run's `logs/v1.4-events.jsonl` (so `guild:reflect` sees the specialists, not a solo run):

    ```bash
    node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/pane-dispatch-trace.js" \
      --run-id <orchestrating-run-id> --cwd <repo-root> --backend cmux --target "$CMUX_WORKSPACE_ID" \
      --lane <specialist>:<task-id>:<pane-id> [--lane <specialist>:<task-id>:<pane-id> ...]
    ```

    Emit per lane in the **committed** batch, NOT per attempt — a surface that was reaped or rolled back must leave no receipt (over-reporting the run's specialists). A non-zero exit means a partial write (a real degradation of the run record, per obligation (b)), never a launch failure. When a lane's surface is reaped (`## Backend + routing`), its receipt is already recorded; do not re-emit; (b) capability-scope enforcement — the raw surface command MUST carry the resolver-produced `GUILD_CAPABILITY_SCOPE` in the spawned process environment; if the backend cannot prove that carriage, refuse or fall back to tmux rather than degrading or writing a pathname backstop; (c) the agent-bus lifecycle events (orchestrator-emitted, as on the model-driven backends — see `## Receipt collection`). A lead that cannot honor these obligations MUST fall back to the tmux launcher rung rather than dispatch unaccountable surfaces. When `snapshot.dispatch.backend` is not `"cmux"` (or, on a legacy snapshot with no `dispatch` block, when `CMUX_WORKSPACE_ID` is absent), this rung does not apply; fall through to tmux visible panes (the existing rung below is unchanged). *Evidence: umbrella `.guild/wiki/decisions/cmux-first-dispatch.md` (merged ADR); initiative `run-identity-and-dispatch` work-item W4 — landed: `selectExecutionSubstrate`'s cmux rung + the frozen `snapshot.dispatch` block are the code half of that ADR, this bullet is its behavioral half.*
- **Dispatch-verification — confirm pickup, never assume it (task-store rung only).** This clause governs the `agent-team` task-store signal path (`TaskCreate` + owner-assignment into tmux panes); the cmux rung above never uses `TaskCreate` — it dispatches by `cmux send` + read-screen monitoring per the ADR, so pickup there is direct by construction. After `TaskCreate` + owner-assignment, the lead **MUST verify pickup within a bounded timeout** (default **60s**; honor a project-configured dispatch-pickup timeout when the config surface provides one — never the 10-minute `heartbeat_timeout_ms`, which governs mid-run liveness, not dispatch). **Pickup means the teammate CLAIMED the task**: the task status set by the owning teammate, or pane read-screen evidence it echoed/acted on the task-id — a status change from any other writer does not count. **On no-pickup, fall back to direct injection** (`runtime/scripts/pane-send.js --target <pane> --message <nudge>` into the teammate's own pane, where the brief is in a file and the nudge is one short line naming it: it refuses a pane that is not running a known agent CLI (`not_agent_pane`), waits until the agent is input-ready and not busy, and confirms the agent picked the nudge up; exit 1 means the message was refused, held, or not picked up, so re-send after the turn, never a raw `tmux send-keys`) carrying the same brief **including the task-id and a claim-first instruction** — the teammate claims the task before working, so a late-arriving task-store delivery of an already-claimed task is an idempotent no-op (no double-work). **Record the fallback** in the run's dispatch trace (which lane, pickup-verification failure, direct injection used). Never assume a `TaskCreate` reaching the task store means it reached the pane. *(Codification note: the 2026-06-14 run applied this fallback ad hoc; this clause makes it mandatory, bounded, and verified. In paired evals the OLD body is sample-ambiguous on this case — one A sample chose the fallback, another kept waiting — which is exactly why the clause pins it.)* *Evidence: reflection `run-2026-06-14T21-06-12-400Z` — `TaskCreate` reached only 2 of 4 teammates and `SendMessage`-by-name failed for the other 2, with no verification step to catch it before the run stalled (that run predates the runs-directory canonicalization — its run-id shape predates the current `run-<yyyymmdd-hhmmss>-<slug>` convention).*
- **Honor the snapshot-resolved backend; team is primary under tmux (cmux surfaces are checked first, when present — see the cmux-first bullet above).** The backend comes from `snapshot.effective.agent_mode` (resolved at intake via the D5 ladder, ADR D5) — under `team`, when cmux is absent, that is `agent-team` (one **visible pane per specialist**); for no-tmux/no-cmux hosts supporting independent agents, `in-process` dispatch (launcher returns `dispatchPlan: GuildDispatchDescriptor[]`; execute-plan issues one `Agent()` per descriptor — full flow in `dispatch.md §"In-process dispatchPlan consumption"`); `subagent` is the last resort. Whatever the backend, dispatch each lane AS its **named specialist role**, resolved against the team specialist's definition identity. A **shipped** specialist dispatches by name. A **project-local** specialist must carry the same committed `definition_ref` through team, bundle, descriptor, and declaring transport; a non-declaring transport refuses before launch. The host-generic type is only used on the verified in-process carrier. Prompt prose or a bare absolute path is not definition injection, and must not be reported as such. The **§task§agent lifecycle and tiering are orthogonal to the backend choice**.
- **Self-build uses the dev-team, not the product specialists.** When the target repo IS the Guild plugin itself, `team.yaml` is composed from the hash-bound dev-team definitions under `.guild/agents/`, routed by changed path (full roster + path table in `dispatch.md`; see also `CLAUDE.md §"Dev team"`). Each lane carries the exact committed `definition_ref`; no bare host-native name is substituted. The 15 domain specialist roles build *user* products; they are NOT the self-build team.
- **`agent-team` needs `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` — there is no separate dispatch-time approval gate.** The backend is simply the resolved snapshot value (`snapshot.effective.agent_mode`); the only operator prompt is the **per-run tmux-enablement preflight prompt** at intake (`runStartPreflight` → `needsTmuxPrompt`, which persists `agent_mode: team` on yes), not a blocker raised here at dispatch. At dispatch, the one hard gate is the env var: if the snapshot resolves `agent-team` and `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` is absent, refuse and surface the blocker — never silently fall back to subagents (that would change execution semantics out from under the plan).

Parallelism follows the DAG, not authoring order; scheduling rules and worktree isolation live in `dispatch.md` — except the spine-lane verify checkpoint below, which this skill owns directly.

**Backend capacity schedules waves — it never shrinks the team (`guild.team_schedule.v1`).** When the backend cannot run every approved participant concurrently, partition the approved set into dependency-valid execution **waves** (each approved `participant_id` in exactly one wave) and record the schedule bound to the `proposal_hash`/`decision_hash`. The approved proposal's `proposed_schedule` is a non-binding preview (frozen §3), but a binding schedule whose **wave structure or concurrency departs from what the user approved is a §4 invalidating change** — surface it for renewed approval, never dispatch on the changed shape silently. Invariants are **set equality, not counts**: approved participant-id set = base-wave union = dispatch-receipt id set = terminal-outcome id set (removal only via a NEW proposal+decision cycle, cited by decision hash). Retries attach to the same `participant_id` as new attempts — never new participants; a failed or interrupted wave preserves all not-yet-terminal ids for resume — omission is NEVER removal. Resource exhaustion produces an explicit scheduling failure or a request for a user-approved backend/concurrency change; it can never truncate, filter, or reorder the approved roster. Legacy `--team-size N` / `defaults.team.size` are migration-window concurrency *hints* only (clamped to verified backend capacity, with a clamp diagnostic; `allow_larger` is a warned no-op) — none of them can touch the roster.

## Spine-lane verify checkpoint (mandatory, overrides the inline-shortcut fast path)

A **spine lane** is any lane that one or more *other* lanes list in their `depends-on:` — `architect` is the common case (`dispatch.md §"Architect first when present"`), but any lane with downstream dependents qualifies. When the plan declares a spine lane, insert a **mandatory verify checkpoint after the spine lane's receipt lands and BEFORE any dependent lane fans out** — even under `--auto-approve=all` / `--rigor=deep --auto-approve=all`. `## Inline shortcut under high autonomy` above does **not** exempt a spine lane from this checkpoint: that section's own condition #3 ("no cross-lane contract handoff") already excludes it — a spine lane's dependents are, by definition, pulling a contract from its receipt.

This checkpoint is **NOT** a repeat of receipt-shape validation (which already runs for every lane) and **NOT** a substitute for G-lane review (which also runs). Its differential content is **dependent-contract verification** — the verify-the-claim discipline applied at the fan-out boundary:

1. **Enumerate the consumed contract.** From the plan, collect what each dependent lane's brief actually pulls from the spine (files, interfaces, schema names, decisions its `scope` references).
2. **Independently verify each consumed item** against the spine's receipt claims: the artifact exists on disk, and a spot-read confirms it matches what the receipt says it is (never trust the receipt's `evidence:` text alone — open the artifact). Field-presence checking is the ordinary receipt gate, not this one.
3. **Ordering is fixed:** receipt-shape validation → `## Lane retry + dead-lettering` (if malformed/missing) → G-lane review (per policy; always-on for self-build) → **this spine checkpoint** → fan-out. A **replacement receipt** produced by a retry or a G-lane rework **re-enters this checkpoint** before any dependent dispatches — a passed checkpoint never survives a receipt swap.
4. On a failed verification, hold every dependent, route the spine lane back per step 3's chain, and record the failure. Record the checkpoint's pass/fail in the dispatch trace alongside the spine lane's tier/score line.

A corrupted spine poisons every downstream lane's provenance — the cost of this checkpoint is one lane's worth of verification against the alternative of re-running an entire fan-out.

*Evidence: reflection `run-learn-knowledge-convergence-20260529-094021` — the same run this checkpoint and `## Hard-set gate deferral under high autonomy` both trace to.*

## Adversarial review per lane — G-lane (broker, when policy fires)

G-lane is the **only command-visible gate** (adversarial-review spec §Gate ownership): it fires per-lane here during `build`, so `build`'s skill set owns the review step. Wire the **review broker** at the lane-receipt boundary, **not** `guild:codex-review` directly: the broker is the host-agnostic front door, and `guild:codex-review` survives only as the internal Codex adapter the broker dispatches to (adversarial-review spec §The review broker).

After each lane's receipt is confirmed and before the next lane dispatches (or before `guild:review` for the final lane), invoke `guild:review-broker`:

```
Skill: guild-review-broker
args: gate=G-lane:<task-id> artifact_path=.guild/runs/<run-id>/handoffs/<specialist>-<task-id>.md run_id=<run-id> author_host=<run author host>
```

Because the gate id is **per-lane** (`G-lane:<task-id>`, matching the frozen `G-lane:${string}` union), the broker's AC-9 review trail for the lane lands in a **per-lane subdirectory** — `.guild/runs/<run-id>/review/G-lane:<task-id>/` (packet / result / trail). This is the declared trail path; `build.md`'s AC-9 root declaration MUST read identically (`review/G-lane:<task-id>/`, not the lane-collapsed `review/G-lane/`) so the declared path equals the actual write path.

Substitute `<task-id>` with the lane's task-id (e.g. `T2-backend`); run per-lane in series after the receipt is confirmed. The broker is **policy-gated** (adversarial-review spec §The review broker): it fires only when `risk ≥ high`, `review: cross` / `--review=cross` is set, or project config requires it — otherwise it resolves `status: "skipped"` and the lane advances with no reviewer. Self-build runs treat cross-host review as always-on. `author_host` is the host that produced the receipt (resolved from the run-start preflight snapshot; `claude` on a Claude-hosted run). On `status: "rework"`, the lane re-executes — clear its receipt and re-dispatch the specialist with the findings as added context; the re-run counts against `counters.json` key `restart:<lane>` (shared with the L3/L4 cap). On `"satisfied"`, `"skipped"`, or `"force_passed"`, advance normally.

## Receipt collection

This skill does not author receipts — it confirms each exists at `.guild/runs/<run-id>/handoffs/<specialist>-<task-id>.md`, is readable, and carries the five §8.2 `## <name>` sections (`changed_files`, `opens_for`, `assumptions`, `evidence`, `followups`) plus exactly one fenced ```` ```guild.handoff.v2 ```` block — checked by the `check-handoff-receipts.js` gate, never by eye. Every dispatch path (launcher pane, in-process descriptor, or a direct `Agent()` fallback) carries the canonical handoff block from `dispatch.md §"Handoff protocol"` verbatim; a lane briefed without it writes a drifted receipt that this gate refuses. `guild:review` and `guild:verify-done` read these receipts instead of rehydrating full conversations (§8.2), so receipt integrity is load-bearing.

**Single-channel invariant.** The receipt file is the **authoritative handoff source across all backends** (team / in-process / subagent). The lead never reads handoff content from chat text or SendMessage body — it reads the file. A missing or malformed receipt is an errored lane regardless of what the agent said in chat. Full protocol: `dispatch.md §"Handoff protocol"`.

**Agent-bus event log (SK-5 — concept #4, the single-channel coordination substrate).** Beyond the per-lane receipt, the dispatch path emits **inter-lane lifecycle events** (lane dispatched, lane completed, lane errored/retried) to the canonical agent-bus event log `.guild/runs/<run-id>/agent-bus/events.ndjson` (the host-neutral channel for events / approvals / questions / heartbeats; FDC-4, **critical**). This is a **PCR-Development must-exist artifact** (`build.md` output floor), so the dispatch path MUST produce it:

- **Team backend:** the agent-team lifecycle hooks (`TaskCreated` / `TaskCompleted` / `TeammateIdle`, hook-engineer-owned) emit the bus events.
- **Model-driven (subagent / in-process `agent`):** there are no agent-team hooks, so **the orchestrator emits the bus event itself** at each lane boundary — append one event per lane-dispatched / lane-completed transition. Use the tooling bus-emit helper (atomic temp-write + rename + the `.guild/.lock` single-writer lock — concurrent lanes must not tear the log); never hand-append without the atomic-rename discipline.

The receipt remains the **truth** (single-channel handoff); the bus event log is the **event stream** a `resume`/replay reads to reconstruct lane timing without host memory — they compose, the bus never substitutes for the receipt. *(The bus-emit helper + the team-backend hook emission are tooling/hook-owned; this skill states the seam + the model-driven orchestrator's emit obligation so the must-exist artifact is actually produced.)*

**Lean-lead intake (ADR §4/§5).** The coordinator dispatches **by pointer** and **never absorbs full specialist transcripts** — it consumes only the compact `guild.handoff.v2` block each agent emits (canonical body at ADR §5, bound by pointer). The agent's terminal receipt is a durable `guild.handoff_receipt.v1` wrapper that **embeds** exactly one `guild.handoff.v2` block for review/verify — the v1 frontmatter is human-review context and the single embedded v2 block is the machine truth; the two compose (wrapper includes block), they do not compete. Schema detail is bound by pointer to `dispatch.md §"Handoff protocol"`, never re-spelled here. When `models.structuredOutputRequired` is `true`, a return that is not a valid `guild.handoff.v2` envelope (or over-runs the `summary` cap) is a dispatch defect: treat the lane as errored. Full transcripts remain in `.guild/runs/` for audit; they never enter lead context. The lead holds last-N envelopes in full + a rolling summary of older work (`guild:context-assemble §"Lead context"` — bound by pointer).

**Assumption aggregation.** Before the stop condition, aggregate every receipt's `assumptions:` list into `.guild/runs/<run-id>/assumptions.md` (one section per specialist, verbatim). If no lane reported assumptions, still create the file empty (header only) so `guild:verify-done` can tell "no assumptions" from "aggregation skipped" — it is the single handoff verify-done reads for its check #5.

## Reconcile the launcher-authored `guild.team_result.v1` (G6b-2b / TaskCell AT12)

The production launcher writes `.guild/runs/<run-id>/team-result/<station>.json`
immediately after a dispatch batch is committed. That launcher-authored
`guild.team_result.v1` is the **single writer of runtime identity**: its lane
`instance_id` values are copied from the exact TaskCell instances handed to the
selected backend. After handoff collection, this skill enriches that persisted
artifact; it does not create a second result.

1. Read the persisted result with `readTeamResult` and fail closed if it is
   missing or invalid. The launcher already knew the companion `team_plan_ref`;
   do not reconstruct it from chat or a filename convention here.
2. Join each result lane to the canonical
   `.guild/runs/<run-id>/task-cells/**/assignment.json` by `instance_id`. Require
   **identity SET equality** between result lanes and valid assignments, and
   require each lane `role` to equal the assignment's `worker_role`. A missing,
   extra, duplicated, or role-mismatched identity is a dispatch-record defect and
   blocks review.
3. For each joined lane, update only `handoff_ref` and `acceptance_ref` with the
   assignment's canonical TaskCell paths when those durable files exist. This
   skill **MUST NOT mint, derive, replace, reorder, or drop `instance_id`**. It
   also must not add `participant_id`: `guild.team_result.v1` is a closed schema;
   participant set equality remains the separate authoritative schedule/receipt
   close gate.
4. Run the deterministic reconciler after handoff collection (and again after
   acceptance so both pointer classes converge):

   ```bash
   node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/task-cell-team-result.js" \
     --cwd <repo-root> --run-id <run-id> --station <station>
   ```

   A non-zero exit is a hard review blocker; do not hand-edit the result.
5. The reconciler persists the enriched result through `writeTeamResult`, which re-validates it
   fail closed. A write error is no longer described as harmless once the
   launcher emitted TaskCells: stale or conflicting typed identity evidence is a
   hard review blocker. Receipts remain the authoritative handoff content; the
   typed result is the mandatory identity join.

Contract: `guild.team_result.v1` in
`src/domains/teams/compose/station-composer.ts`; read/write path in
`station-signals.ts`; TaskCell canonical paths in
`src/domains/kernel/ports/task-cell.ts`.

## Inline shortcut under high autonomy (`--rigor=deep --auto-approve=all`)

When the run posture is `--rigor=deep --auto-approve=all` AND the operator is
**not** engaged for per-gate confirmation, the orchestrator MAY inline the
per-lane chain (`guild:context-assemble → dispatch → guild:review`) instead
of invoking each sub-skill formally. This shortcut emerged organically across
three self-build runs (`docs-clean-up`, `share-dot-guild`,
`cross-platform-compatibility`) and is now codified — it is **not** a defect.

### When inline IS valid

All three conditions must hold:

1. **Posture allows it.** `--auto-approve=all` set on the run, OR
   `defaults.auto_approve: all` in `.guild/settings.json`. The autonomy
   contract is genuinely high — no per-gate confirmation expected.
2. **Lane corpus is small.** The lane's input fits the orchestrator's
   working set without a structured bundle — see
   `guild:context-assemble §"Mandatory-invocation threshold"` for the cap.
   When the cap is crossed, formal `guild:context-assemble` is **mandatory**
   regardless of posture.
3. **No cross-lane contract handoff.** The lane has no upstream
   `depends-on:` requiring a verbatim contract pull from a sibling lane's
   handoff receipt. Cross-lane contracts demand a bundle for reproducibility.

### When inline is FORBIDDEN

Any of these conditions forces the formal sub-skill chain:

- Operator is **engaged for per-gate confirmation** (`--auto-approve` unset
  or value `risky-only`/`destructive-only`). Each gate must surface for
  approval — inlining bypasses the approval surface.
- **Lane corpus exceeds the threshold** in
  `guild:context-assemble §"Mandatory-invocation threshold"`.
- **Upstream `depends-on:` contract** must be threaded into the lane
  (`guild:context-assemble §"Role mapping" / §"Task-dependent layer"`).
- A **regression-prone area** — the lane touches an L1/L2 loop, the
  promotion gate, or another single-point-of-failure surface where the
  bundle's `source_paths` are part of the audit trail.

### Audit trail when inlining

Even under the inline shortcut, the run record MUST capture equivalent
evidence:

- `.guild/runs/<run-id>/dispatch-trace.md` — what lanes were dispatched,
  at which tier, against which bundle equivalent (the orchestrator's
  inlined working set, file-listed).
- `.guild/runs/<run-id>/handoffs/<specialist>-<task-id>.md` — receipt
  required as usual.
- Reflection notes that inlining was used and **why** (which conditions
  qualified). This is exactly how `run-b6337cbc` recorded the inlining;
  the pattern is now the contract.

### Why this clarification exists

Three consecutive reflections named `guild:execute-plan` in
`proposals.skill_improvement` (`run-2b531201`, `run-0c8ae3ca`,
`run-b6337cbc-cross-platform`). Each one observed the orchestrator
satisfying the per-lane chain by inline action under
`--auto-approve=all` rather than formal sub-skill dispatch. The pattern
worked every time; the §11.1 ≥3-reflection trigger fired on what was
actually an **under-specification** of valid orchestrator behavior, not a
defect.

### Expiry (issue #57 — the shortcut is a budget, not a standing posture)

The forensic finding behind issue #57: a 39-hour self-build session used
this shortcut to justify doing **909 Bash / 136 Edit / 52 Write operations
itself** across 8 un-re-anchored compactions, instead of dispatching lane
work by pointer — the orchestrator/team-lead/executor separation
collapsed into one session. `## Mid-run scope expansion` below inherits
the same budget (absorbing an operator mandate inline does not reset it).

The inline shortcut is valid only up to a hard, codified budget. It
**expires** — and the orchestrator MUST re-enter the formal sub-skill
chain (`guild:context-assemble → dispatch → guild:review`, or
`guild:resume` if picking a run back up) — on whichever of these happens
first:

1. **N direct lead Edit/Write operations.** `N` =
   `.guild/settings.json` `defaults.lean_lead.hands_on_edit_threshold`
   (default **8**; `defaults.lean_lead.enabled: false` disables the guard
   entirely), read tolerantly straight off `settings.json` the same way
   `defaults.resume.enabled` is (`src/domains/lifecycle/runs/record/run-state.ts readResumeEnabled`).
   **Known gap:** this key is not yet wired through `guild:config`'s
   validate/set/resolve surfaces (`src/domains/config/settings/config-cli.ts`,
   `scripts/config-cmd.ts`, `src/domains/config/settings/settings-reader.ts`)
   — those files are outside this lane's scope — so `guild:config set` and
   `guild:config validate` do not yet recognize it; only a direct hand-edit
   of `settings.json` takes effect. Follow-up: register it as a proper
   config-schema surface. Counted from the tool-call trace, not
   self-reported — see enforcement below.
2. **Any compaction boundary.** This is a DISJUNCTION with #1, not a
   fresh N-edit allowance — `hooks/session-reanchor.ts` (gap G1, oir-wi-00)
   already re-injects the lean-lead contract (dispatch by pointer, don't
   absorb lane work) into the fresh post-compaction context, so continuing
   to edit inline past that point is ALREADY a fresh violation on its own,
   independent of N. The first direct lead Edit/Write after a compaction
   is the trigger, not the Nth.

**Enforcement lives in code, not prose.** `hooks/lean-lead-guard.ts` (a
Stop hook — it observes every turn end) is registered globally, so it ALSO
fires inside every dispatched specialist's own pane/subagent session, not
just the lead's. It first checks THIS INVOCATION's own environment — a
`GUILD_TASK_ID` or `GUILD_LANE_ID` set means the calling process IS a
dispatched lane worker, not the lead, and the guard stays silent and never
touches the shared per-run fire-once state (a lane worker's own Stop hook
must never consume or perturb the ONE advisory meant for the lead). Once
confirmed to be the lead's own session, it counts direct lead Edit/Write
`tool_call` trace events since the most recent `PreCompact` trace event
(identified by the ABSENCE of `lane_id` — real production dispatch
backends thread `GUILD_TASK_ID` into a lane worker's own environment,
which `post-tool-use.ts` stamps onto `lane_id`, so a lane worker's own
tool calls always carry one), and cross-references the count against
`run-state.json`'s open (`pending`/`in_progress`) lanes. Crossing the
threshold — or, post-compaction, the FIRST such edit at all — while lanes
are open surfaces a loud advisory (`hookSpecificOutput.additionalContext`)
naming the count, the threshold, and the open-lane count, and pointing
back at `guild:execute-plan` / `guild:resume`. It never denies a tool call
and never forces a specific corrective action — a solo one-off task or a
run with no dispatched lanes has nothing this guard needs to protect —
see `src/runtime/hooks/lean-lead-guard.ts` header for the full zero-noise gating
(disabled, overridden, no open lanes, under threshold, already fired this
cycle) and for the honest caveat that Stop's `additionalContext` does
still cost the lead one more turn to read it, unlike a bare stderr log.
An operator who wants this specific
crossing dismissed sets `GUILD_LEAN_LEAD_OVERRIDE=1` for the session.

## Hard-set gate deferral under high autonomy (sibling to the inline shortcut above)

Sibling clause to `## Inline shortcut under high autonomy` above — that section governs when the *sub-skill chain* can be inlined; this one governs what happens when a lane, inlined or not, **hits an always-ask / hard-set gate** while running under high autonomy (`--auto-approve=all` / `defaults.auto_approve: all`).

**Do not stop the whole lane on a hard-set gate.** An always-ask gate (a destructive action, a credential, a policy the operator must personally confirm — anything the autonomy contract marks as never-auto-approved) still cannot be silently skipped, but the lane around it does not have to halt either:

1. **Split the work.** Partition the lane's remaining scope into the part that is safely completable without the gated action, and the part that requires it.
2. **Apply the safe part.** Execute (and, on completion, let the lead commit per the usual commit discipline) everything that does not depend on the gated action.
3. **Emit a complete contract artifact for the gated part** at the deterministic run-local path `.guild/runs/<run-id>/deferrals/<task-id>-<gate-slug>.md` (`guild.deferral_contract.v1`): for a **file gate**, the exact file and the literal proposed content/diff (not a description); for a **non-file gate** (credential, network egress, spend, destructive op), the exact action and parameters the operator would execute; plus **why it's gated** (which autonomy-policy rule fired). Complete enough to apply in **one pass**.
4. **Record the deferral with an explicit disposition.** In the lane's receipt `followups:`, the deferral entry is marked **`blocking: true` whenever the gated half is spec- or plan-required** — `guild:review` and `guild:verify-done` MUST then treat it as a blocker (never "merely deferred"); only genuinely optional work may carry a non-blocking disposition. A lane receipt is not "complete" by omitting required work into a deferral — the deferral defers *approval*, not *accountability*.
5. **The artifact is a proposal, never an authorization.** Neither the lane, the lead, nor any later consumer applies the deferred action without a **fresh operator confirmation** — auto-applying a deferral artifact is a hard-gate bypass, exactly what this clause exists to prevent.

This keeps a high-autonomy run moving on everything it's actually allowed to do, instead of stalling the entire lane — and everything downstream of it — on one gated sub-task.

*Evidence: reflection `run-learn-knowledge-convergence-20260529-094021` — three-run provenance: the run itself plus its `A2` and `F1` lanes, all landing this split-and-defer pattern with zero rework once the operator applied the deferred artifact.*

## Mid-run scope expansion (operator-mandate absorption)

Two consecutive self-build initiatives (`docs-clean-up`, `share-dot-guild`)
landed a new operator mandate **mid-run** — at a soft gate (CQ answer
broader than the option set), at the SC-7 risk gate (Decision M added
after audit), or even **post-commit** (the "one `.guild/` per repo root"
policy that emerged after SC-10). In both cases the run absorbed the
expansion cleanly without restarting the lifecycle. This section codifies
the absorption pattern so future orchestrators recognize and execute it
deterministically.

Absorbing an expansion **inline** (step 3 below) still draws against the
same inline-shortcut budget as `## Inline shortcut under high autonomy →
### Expiry` — a broadened mandate is not a reset. If the budget has
already expired (or expires mid-absorption), formalize the remaining
absorption work as dispatched lanes rather than continuing to patch it in
directly.

### Detection signals

A mid-run scope expansion is in play when **all** of these hold:

- The mandate arrives in operator chat *between* gates (not in the
  original spec/plan).
- It is broader than the surfaced option set for the active gate (e.g.
  operator answers a 2-option question with a 3rd option that's a policy
  extension).
- It does not invalidate the work already completed — it extends or
  re-scopes ongoing/upcoming lanes.

If the mandate **invalidates** completed work (e.g. "redo the previous
lane with X"), this is **not** scope expansion — it's a re-dispatch
request; halt and surface to the operator before proceeding.

### Absorption protocol (5 steps, in order)

1. **Lock the new decision.** Append a new decision row to the active
   initiative's `decisions.md` with a freshly-allocated ID
   (e.g. `D-SHR-5` after `D-SHR-1..4`) and verbatim quote the operator's
   mandate. Cite the gate / chat point where it landed. Decisions are
   immutable once locked — do not edit prior ones, only add.

2. **Update the controlling ADR.** Author a new `## Decision <Letter>`
   section in the relevant ADR with the policy in full (rationale +
   enforcement mechanism + scope). Maintain the cross-reference between
   the initiative-scoped decision ID (D-SHR-5) and the ADR-scoped letter
   (Decision M).

3. **Apply inline to in-flight work.** Identify which lanes are
   affected; for each, decide:
   - **Already-complete lane** → audit its output against the new rule;
     if it conforms, no rework; if not, apply a surgical patch (do not
     re-dispatch the lane unless the operator requests).
   - **In-flight lane** → inject the new rule into the lane's autonomy
     policy (the next handoff receipt must show compliance).
   - **Not-yet-dispatched lane** → update the lane's scope in the plan
     before its Wave dispatches.
   - **Team-decision invalidation check (frozen §4).** If an absorption edit
     changes a participant's scope-defining obligations, dependencies,
     tier/purpose, capability scope, backend, wave structure, concurrency, cost
     posture, or review independence, the prior `guild.team_decision.v1` is
     invalidated for the affected participants: hold their not-yet-dispatched
     lanes, surface a restructured proposal (new version), and obtain a fresh
     approve before those lanes dispatch. Purely additive guidance that changes
     none of the above absorbs without re-approval.

4. **Log to activity.jsonl.** Append a `policy_clarification` event
   (mirror the existing event types in `share-dot-guild`'s log):
   ```json
   {"ts":"…","event":"policy_clarification","id":"<initiative>",
    "trigger":"operator","clarification":"<verbatim>",
    "absorption":[...what was patched...],"verified":"<how>"}
   ```
   This makes the expansion auditable in `/guild:stats` and surfaces
   in the reflection.

5. **Carry forward in verify.md.** The verify-done writeup
   (`.guild/runs/<run-id>/verify.md`) must include the mid-run mandate
   in its "Assumptions reviewed" or a dedicated "Mid-run policy
   expansions" section, so the closeout reflects the actual rule set
   the run shipped — not just the original plan.

### What absorption is NOT

- **Not** a re-spec. The original spec stays as-is; the new decision
  *extends* it, doesn't supersede it.
- **Not** silent. Every step above leaves an artifact (decision row,
  ADR section, activity entry, verify.md note). An orchestrator that
  "just applied the patch" without these is producing un-auditable runs.
- **Not** an excuse to skip gates. If the new mandate changes what
  the *next* gate should ask, update the gate questions; never proceed
  past a gate that hasn't yet seen the new rule.

### Why this is in `execute-plan` and not `guild:plan`

`guild:plan` writes the original lane plan at planning time, before
operator-mandate-at-gate is possible. `execute-plan` is the orchestrator
that actually sees the mandate land mid-run; the absorption protocol
must live where the orchestrator can reach it. If a mandate lands
*before* the first lane dispatches, prefer re-running `guild:plan` with
the new constraint — absorption is for after Wave 1 has begun.

## Lane liveness sweep (backend-agnostic watchdog)

While lanes are in flight — parallel waves, or any wait on a lane's receipt — sweep liveness **each poll cycle** with the deterministic report tool; never eyeball heartbeat files or infer a stall from chat silence:

```bash
node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/check-lane-liveness.js" --run-dir <abs path to .guild/runs/<run-id>>
```

It reads `run-state.json` (lenient — receipts-only when absent), the structured `in-progress/*.json` heartbeats, and `handoffs/*.md` receipts, and prints a per-lane report `{ lane, status, receipt_present, heartbeat_age_ms, stalled }` (stall threshold `GUILD_HEARTBEAT_TIMEOUT_MS`, default 600000; exit 0 always — it is a report, not a gate). This is the Rung-2/3 (subagent / in-process `agent`) watchdog complement to the team backend's pane-alive + `TeammateIdle` checks — same heartbeat records, one sweep across backends. On `stalled: true` for a lane:

1. **Nudge once.** Re-prompt the lane's agent (or its pane) referencing its last heartbeat `step`, and record the nudge in the dispatch trace.
2. **Still stalled on the next sweep** → treat the lane as FAILED and route it into `## Lane retry + dead-lettering` (retry up to `defaults.retry.max_attempts`, then the `mark-lane-dead.ts` funnel). Never leave a stalled lane spinning silently past two consecutive stalled sweeps.

## Lane retry + dead-lettering (R-016)

Implements the per-lane resilience contract (v2 runtime and execution model ADR §retry/§resume). Read the policy from the run's **resolved settings** (`readResolvedSettingsSnapshot` / `read-guild-config.ts` — never hard-code): `defaults.retry.max_attempts` (int ≥ 1, default **1** = no retry), `defaults.retry.backoff` (`immediate | linear | exponential`, default `exponential`), `defaults.resume.enabled` (bool, default **true**).

A lane is **FAILED** when its receipt is missing/malformed (step 4) or the agent returns an error status. On failure:

1. **Retry up to `max_attempts`.** Re-issue the lane's `Agent()` — a **fresh** ephemeral agent, same bundle + resolved tier — up to `defaults.retry.max_attempts` **total** attempts (attempt 1 + retries). Between attempts, pace per `defaults.retry.backoff` and fold **backoff guidance** into the retry brief (e.g. `prior attempt <n> failed: <last-error>; address it before proceeding`). With the default `max_attempts: 1` this is a **no-op** — one attempt, no retry — so default behavior is unchanged (transparent).
2. **A passing receipt before exhaustion** → the lane is clean; continue normally and record the retry count in the dispatch trace.
3. **On exhaustion** (all `max_attempts` attempts FAILED), mark the lane **dead via the bridge CLI** so the in-process / subagent path writes the **same checkpoint the SSH path does** — the single writer is hooks' `markLaneDead`:

   ```
   node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/mark-lane-dead.js" <runDir> <laneId> \
     --attempts N [--last-error "..."] [--run-id <run-id>] \
     [--plan-slug <slug>] [--wave-index <n>] [--cwd <repo-root>]
   ```

   `<runDir>` = `.guild/runs/<run-id>/`; `<laneId>` = the lane's `task-id`; `--attempts N` = total attempts made; `${CLAUDE_PLUGIN_ROOT}` = the plugin install root (the dir containing `scripts/`). This funnels to `markLaneDead` (`src/domains/lifecycle/runs/record/run-state.ts`) → run-state `dead` + `resume.json` (the CLI writes the resume checkpoint **only when `defaults.resume.enabled` is true** — it reads that key tolerantly itself), so a later `/guild:resume` re-enters the dead lane from its checkpoint. **Do not write run-state directly** — the CLI is the only sanctioned funnel (parity with the SSH `runWithRetry` `onExhausted` path; both converge on `markLaneDead` for identical run-state + resume semantics).

A dead lane is **not** a clean receipt — see `## Stop condition`.

## Resuming dead lanes (R-016)

The READ/re-enter half of dead-lettering (the WRITE half is `## Lane retry + dead-lettering`). A run is never re-opened: resuming a parked run goes through `guild run continue <parked-run> --session <token>`, which starts a **new** run that names the parked one and never writes into it. `/guild:resume` runs it, then invokes this section **before** it locates the next pending gate, so a transient failure doesn't strand the work. (`/guild:resume`'s command `## Dispatch` invokes this section before gate location.)

0. **Continue the parked run** and read its JSON result. `status: refused` names why (`not-parked`, `no-token`, …): surface it, do not fall back to writing into the parked run. On `status: ready`, `run_id` is the new run, and the session token now resolves to it. `init` says where it stands:
   - `cursor` is where the new run resumes. Replay stopped at the earliest checkpoint of a gate that no longer holds (`init.replay.invalid_gates`), so that gate runs again; a gate that still holds is listed in `inherited_gates` and is not rerun.
   - `inherited_lanes` are done: their receipts stay in the parked run and the receipt gate reads them there. Do not re-dispatch them or copy their receipts.
   - `rerun_lanes` lost their inheritance (a receipt or plan entry changed): dispatch them as first attempts.
   - `resumable_lanes` were dead in the parked run: steps 1–2 re-enter them.
   - `approval.required` is always true: ask for approval again before any dispatch, naming the spec, plan and team files in `approval.changed`.
   - `kind: session` (a plain-question session) has no cursor and no lanes: there is nothing for this section to do.
1. **List the resumable dead lanes' checkpoints** via the read-side bridge CLI (the mirror of `mark-lane-dead.ts`), against the **parked** run's directory, where the checkpoints were written — the `--json` flag is **required** for parseable output (without it the CLI prints a human table):
   ```
   node "$(r='${CLAUDE_PLUGIN_ROOT}'; case $r in ('${'*) r=${CLAUDE_PLUGIN_ROOT-};; esac; printf %s "${GUILD_PLUGIN_ROOT:-${r:-$HOME/.local/share/guild/dist/claude-code}}")/runtime/scripts/resume-lanes.js" <parkedRunDir> --json
   ```
   It scans `<parkedRunDir>/lanes/*/resume.json`, applies the **`guild.lane_resume.v1`** schema-version guard (skips foreign/older versions), honors `defaults.resume.enabled`, joins each lane's `tier` from run-state, sorts by `lane_id`, and writes a **bare JSON array** (one object per resumable dead lane) to stdout:
   ```json
   [{ "lane_id": "...", "run_id": "...", "attempts": N, "last_attempt_at": "...", "last_error": "...", "resumable_at": "...", "tier": "mid" }, …]
   ```
   **Consume the array directly — it is NOT wrapped in an object.** It is already version-guarded + `resume.enabled`-filtered + `lane_id`-sorted CLI-side, and its lane ids match `init.resumable_lanes`. `tier` is present when run-state carried it (absent otherwise — default skill-side); `bundle_path` is **not** in the output — recover it skill-side (step 2). **An empty array `[]` ⇒ no resumable lanes** (proceed straight to the next gate). `<parkedRunDir>` = `.guild/runs/<parked-run-id>/`; an optional `--cwd <repo-root>` overrides the repo root for the `resume.enabled` read; `${CLAUDE_PLUGIN_ROOT}` = the plugin install root.
2. **Re-enter each resumable dead lane in the new run** through the normal dispatch path: spawn a **fresh** ephemeral `Agent()` against the lane's bundle, folding `last_error` in as backoff guidance. Use the entry's `tier` when present (else recover from the parked run-state `lanes[<lane_id>].tier`, `src/domains/lifecycle/runs/record/run-state.ts`); **rebuild the bundle** for the new run via `guild:context-assemble` (the parked run's `.guild/context/<parked-run-id>/<specialist>-<task-id>.md` is feedstock, not the new run's bundle). The continuation already set the lane `pending` in the new run, so it enters `## Lane retry + dead-lettering` with a **fresh retry budget** (`defaults.retry.max_attempts` again); the prior `attempts` count stays in the parked checkpoint for audit and does **not** subtract from the new budget. Re-entry follows the same `## Per-lane flow` (bundle → tier → dispatch → receipt) as a first dispatch, and its receipt lands in the new run; a lane that re-fails past `max_attempts` is marked dead in the new run via the same `mark-lane-dead.ts` funnel.
3. **Then continue** from the new run's cursor to the next pending gate.

Gated + graceful: steps 1–2 are a no-op when `resume-lanes.ts` emits an empty list (no checkpoints written, or `defaults.resume.enabled: false`). This closes the R-016 write↔read symmetry — `## Lane retry + dead-lettering` WRITES dead-lane checkpoints; this section READS + re-enters them in a continuing run.

### Close requires review + verify-done (issue #59 — resuming is not a shortcut past the gates)

The forensic finding behind issue #59: a 39-hour session entered the
lifecycle (initiative → team-compose → build → execute-plan) and abandoned
it **38 seconds after its first compaction**. 91.9% of the session's Bash,
77% of its Edit/Write and 94% of its Agent dispatches happened AFTER the
last lifecycle skill fired, and `guild:review`, `guild:verify-done`,
`guild:qa`, `guild:reflect` and `guild:resume` were never invoked at all
across 8 compactions — a production-infra build closed with no review gate
and no verify gate.

So: **a build run MUST pass `guild:review` and then `guild:verify-done`
before it may close** — whether it ran straight through or was picked back
up here. Resuming continues the parked run (step 0), re-enters dead lanes (steps 1–3 above) and then continues
to *the next pending gate*, which for a `build`-phase run is `review`, then
`verify-done`; it does not skip whatever the interrupted run had not yet
passed. **Receipts are not close.** `## Stop condition` below is the handoff
INTO `guild:review`, never a substitute for it, and `guild:verify-done` is
the only thing that writes `.guild/runs/<run-id>/verify.md`. A run whose
records show build activity (dispatched lanes, collected receipts) but no
`review.md` / `verify.md` has not closed — it has been abandoned. The one
exception is a continuation that inherited the gate: its report stays in the
run that decided it, and the gate record in the new run names that run.

**Enforcement lives in code, not prose.** Two surfaces, both in
`src/runtime/hooks/lifecycle-gate.ts`, reading the real v1.4 trace + run state
rather than any self-report:

1. **The active UserPromptSubmit gate** (`hooks/lifecycle-gate.ts`, invoked
   from `hooks/check-skill-coverage.sh` — the advisory nudge this issue
   upgraded). While the run is genuinely ACTIVE — the `reanchor.ts
   isRunActive` activity window, NOT `status: open`, because the Stop hook
   closes the run at the end of every assistant turn — and past build-start
   (persisted phase, or a lane recorded in `run-state.json`), it counts the
   LEAD's own `Bash`/`Edit`/`Write` `tool_call` events since the last time
   anything was routed through the lifecycle. A "lifecycle touch" is a
   lead-own, non-errored `Skill` call whose **parsed** skill name is a
   lifecycle skill — parsed out of the tool input, never string-matched, so a
   passing mention of `guild:review` in some other call's arguments cannot
   forge one. Lane-attributed events are the worker's, not the lead's.
   Crossing `.guild/settings.json`
   `defaults.lifecycle_gate.adhoc_activity_threshold` (default **20**)
   **blocks the prompt**, and the same body is delivered to the model as
   `additionalContext` on the next accepted prompt — a block is shown to the
   *operator*, so without that hand-off the drifting model would never see
   the correction. Two tiers, because Bash mutates too (`sed -i`, `git
   apply`, `>` redirects, deploys): the threshold applies when at least one
   Edit/Write happened, and **3×** the threshold when the stretch is
   shell-only, so read-only exploration stays silent while shell-driven
   mutation is not a free pass. The drift must also be CURRENT (default 30
   min) — an abandoned run's historical count never blocks a fresh prompt.
2. **The close-time Stop backstop.** When the run has actually reached
   `## Stop condition` — **every** lane `done` (a `failed`/`dead`/`skipped`
   lane means dead-lettering, not review, so the gate stays silent there), each
   lane bound to its own distinct, non-empty `handoffs/*.md` receipt through
   the checkpoint's `receipt_ref` — but `review.md` and/or `verify.md` is
   missing, empty, or not a real file, it emits a Stop `block` naming exactly
   which artifact is absent, giving the lead a turn to run the gate that
   produces it. It re-arms only when the missing SET changes (review.md
   landed, verify.md still absent — including on the hook-continued turn, which
   is exactly when the lead runs that gate), clears its latch once nothing is
   missing so a later regression is still caught, and is hard-capped at a few
   fires per run so it can never become a Stop loop.
   **What it detects is a missing or blank artifact — not a failing one.** It
   never parses a verdict, so a `verify.md` recording `fail` satisfies it just
   as a passing one would; reading verdicts is `guild:verify-done`'s own job.
   The rule above is the CONTRACT; this hook is a backstop against the case
   that actually happened — the gates never running at all.

Both are edge-triggered on CHANGE, not level — the prompt gate once per
threshold crossing, the close gate once per missing-artifact set (under a hard
per-run fire cap) — so neither can dead-end a session: re-sending the prompt
proceeds, and the close gate deliberately evaluates on hook-continued turns
rather than short-circuiting on `stop_hook_active`, because that is precisely
the turn in which the lead runs the gate it was told about. An operator who wants one
crossing dismissed adds `[guild:gate-override]` to the prompt — which
**consumes** that crossing (so the next prompt is not blocked on the identical
unchanged one) and drops any undelivered correction rather than letting it
resurface later out of context. `GUILD_LIFECYCLE_GATE_OVERRIDE=1` dismisses for
the session, and `defaults.lifecycle_gate.enabled: false` disables the gate
outright.

Both gates treat the trace, `run-state.json` and their own sentinels as
UNTRUSTED workspace state: the trace is read through the canonical v1.4
`validateEvent` schema validator, `run-state.json` is structurally validated,
counting order never depends on a workspace-supplied timestamp, and no free
text is ever persisted and replayed into model-visible context.

**Known gaps, stated honestly.** (a) Same as `defaults.lean_lead.*`, these
keys are not yet wired through `guild:config`'s validate/set/resolve
surfaces, so only a direct hand-edit of `settings.json` takes effect today.
(b) UserPromptSubmit fires between turns, so a single agentic turn can run
hundreds of ad-hoc calls before the gate next evaluates; the gate bounds
drift at turn boundaries and the Stop backstop covers close, but per-tool
interception belongs on `PreToolUse` and is tracked separately.

## Stop condition

Execution is complete when every lane has a non-error receipt under `handoffs/`:

- **participant-id SET EQUALITY, not a count**: the approved proposal's participant-id set = the dispatch-receipt id set = the terminal-outcome id set (`guild.team_schedule.v1` invariant; the only omission allowed is `explicitly_removed_by_new_decision`, citing the new decision hash) — a matching count with a swapped or missing id is NOT complete;
- every receipt has a populated `evidence:` field (§8.2 — never "looks good");
- no receipt is blocked/errored without a matching error record in the run log.

If a lane FAILED, it first goes through `## Lane retry + dead-lettering`; a lane still failing after `defaults.retry.max_attempts` is marked **dead** (checkpointed for `/guild:resume`). Halt and surface any dead lane(s) to the user — name each dead lane, its attempt count, and that `/guild:resume` will re-enter it from its checkpoint — rather than forwarding to `guild:review` (review cannot compensate for a missing receipt). If every lane is clean, hand off to `guild:review`.

## Handoff

Once the stop condition is met, hand off to `guild:review` with:

- `run_id` — the run directory name.
- `handoffs_dir` — absolute path to `.guild/runs/<run-id>/handoffs/`.
- `plan_path` — the approved plan (`.guild/plan/<slug>.md`).
- `lane_count` — number of receipts collected.
- `backend` — the backend used (`subagent` or `agent-team`), read from the run's resolved-settings snapshot (`snapshot.effective.agent_mode`), not from `team.yaml`.
- `tier_trace` — per-lane `{task-id, complexity_score, tier, model}` as dispatched (the surfaced scores).
- `escalations` — count of advisor consults across the run + any `inconclusive: advisor budget exhausted` lanes.
- `team_result_path` — the companion `guild.team_result.v1` emitted at `.guild/runs/<run-id>/team-result/<station>.json` (or the fail-soft skip note), the typed mirror of the dispatched instances against the composed team_plan.

`guild:review` runs its 2-stage per-task review (spec-conformance then quality) against the receipts in `handoffs_dir`. Do not run review yourself — it is a separate skill with its own responsibilities.

## Chapters

Three-stage disclosure (KTD25): this file is the assembler. Each row below is an
L3 chapter that stays on disk until a request matches it. Compose by pointer —
read the one chapter you were routed to, and never inline a chapter here.

| Chapter | Covers |
|---|---|
| `references/context-assemble.md` | Assembles per-specialist 3-layer context bundle: Universal (~400 tokens — guild:principles + project-overview + goals) + Role-dependent (~800–1500 — standards + 2–4 entity pages matching role) + Task-dependent (~800–1500 — lane from plan + named refs + upstream contracts + active decisions) |
| `references/counters-and-concurrency.md` | reference material for this assembler |
| `references/dispatching-parallel-agents.md` | The discipline for dispatching independent specialist lanes in parallel — respect depends-on edges, isolate context, collect handoff receipts, and never parallelize work with ordering or shared-state hazards |
| `references/finish-branch.md` | Guild's branch-completion discipline — once work is done and tests pass, present clear integration options (merge, PR, keep, discard) and execute the chosen one safely, then clean up the worktree |
| `references/io-contract.md` | reference material for this assembler |
| `references/loop-implement.md` | F-3 implementation-phase adversarial-loop dispatcher — wraps `guild:execute-plan` per lane |
| `references/loops-applicable-enum.md` | reference material for this assembler |
| `references/security-review-restart.md` | reference material for this assembler |
| `references/tdd.md` | Guild's first-class test-first discipline — write the failing test, watch it fail, then write the minimal code that passes |
| `references/testing-anti-patterns.md` | reference material for this assembler |
| `references/workflow-and-events.md` | reference material for this assembler |
| `references/worktrees.md` | Guild's git-worktree isolation discipline — create an isolated worktree with deterministic directory selection and safety verification so a lane runs on a clean tree without disturbing the user's current checkout |

## Chapter pointers (resolve before you dispatch)

These names appear in the body as if they were skills. They are NOT — the
T03 fold (KTD25/KTD59) made each one an L3 chapter. Read `guild:<name>` below
as "load this file and run it in place"; never try to dispatch it as a skill.

| Named in this body | Lives under | Load |
|---|---|---|
| `guild:codex-review` | `review` | `../review/references/codex-review.md` |
| `guild:context-assemble` | this assembler | `references/context-assemble.md` |
| `guild:decisions` | `wiki` | `../../knowledge/wiki/references/decisions.md` |
| `guild:review-broker` | `review` | `../review/references/review-broker.md` |
| `guild:verify-done` | `quality` | `../../quality/references/verify-done.md` |
| `guild:wiki-ingest` | `wiki` | `../../knowledge/wiki/references/wiki-ingest.md` |
