/** Split from agent-team-launcher.ts to keep each module under 2000 lines. */

import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import { hostCapabilityCacheDir, hostCapabilityCacheFile } from "../../domains/state";
import { InProcessTeamBackend, probeTmuxAvailable, type Specialist, type LaunchMode, type HostKind } from "../../domains/dispatch/index";
import { resolvedSpecialistCapabilityScope, specialistDispatchKey } from "../../domains/dispatch/index";
import { buildStationTaskCellResult, type TaskCellLaunchLane } from "../../domains/dispatch/index";
import type { TaskCellSubstrate } from "../../domains/kernel";
import { validateProjectDefinitionRefV1 } from "../../domains/config/index";
import { specialistTypeFromTemplateFrontmatter } from "../../domains/dispatch/index";
import { parseFrontmatter } from "../../domains/state";
import { inlineSpecialistIdentity } from "../../domains/dispatch/index";
import { buildCompatibilityCatalog, type CompatibilityCatalog } from "../../domains/config/index";
import { readCompatibilityAsset } from "../../domains/distribution/capability/compatibility-loader";
import { recordMigrationSubstantiveTaskOperationUnderExclusion } from "../../domains/distribution/capability/migration-evidence";
import { completePendingSubstantiveOperation, readPendingSubstantiveOperation, readRunBindingRecord, stagePendingSubstantiveOperation, withRunBindingExclusion } from "../../domains/lifecycle/index";
import type { CapabilityResolverMode } from "../../domains/config";
import { boundIdentityOf, paneIdentityCarrierPath, PANE_IDENTITY_SCHEMA, readPaneIdentityCarrier, sharedPeersAgree, terminateBoundPane, writePaneIdentityCarrier, type PaneIdentityCarrierV1, type TmuxSpawnCapture } from "../../domains/dispatch/index";
import { findRunTaskCells, readAttemptForInstance, sealTerminalAttempt, markAttemptOrphaned, type RunAcceptance, type TaskCellInstanceIds } from "../../domains/dispatch/index";
import { type RoutableHost } from "../../domains/config/index";
import { normalizeHostId, registryIdToCanonicalHostKind, hostKindToRegistryId } from "../../domains/config/index";
import { isClaudeCli } from "../../domains/config/index";
import { resolveSettings, isPlainObject } from "../../domains/config/index";
import { loadRunBinding, readHookBindingEnvelope } from "../../domains/lifecycle/index";
import { assertCanonicalRunId, resolveCurrentRun } from "../../domains/lifecycle/index";
import { type ExecutionCapabilityProbe, type ExecutionDispatchMode, type ExecutionTransportPort } from "../../domains/dispatch/index";
import { TeamDispatchExecutionTransport } from "../../domains/dispatch/index";
import { buildTaskCell, planProductionDispatchModel, writeTaskCell, type ProductionDispatchModelOutcome } from "../../domains/dispatch/index";
import { createPreviewConfirmationSession } from "../../domains/security";
import { recordRunInspectionEvidence } from "../../domains/config/index";
import { readRoutingFlags } from "../../domains/config/index";
import { resolveTierModel } from "../../domains/config/index";
import { detectSession, isUnknownHost, readSessionBinding } from "../../domains/config/index";
import { createGuildStorage } from "../../domains/state";
import { resolvePolicy } from "../../domains/config/index";
import { resolveAssignmentBinding } from "../../domains/dispatch/index";
import { reserveInstanceBatch, reserveRefused, resolveMaxInstances } from "../../domains/security";
import { phaseFromTeamPath } from "../../domains/teams";
import { captureHostCapabilitySnapshot, familyForHostId, rungKeyForSession, rungPlanForFamily } from "../../adapters";
import { recordRungLosses, rungLossesAsRecordedLosses } from "../../domains/dispatch";
import { resolvePluginRoot } from "../../domains/kernel";
import { durableGuildDir } from "../../domains/state";
import { writeTeamResult } from "../../domains/dispatch";
import { GUILD_DIR_NAME } from "../../domains/state";

export interface TerminalSubstantiveReconciliation {
  readonly attempted: number;
  readonly emitted: number;
  readonly errors: readonly string[];
}


export interface AtomicTerminalSubstantiveResult {
  readonly emitted: number;
}


/**
 * Linearize an accepted terminal transition and its substantive receipt against
 * lifecycle close. A close that wins the exclusion is refused before any
 * terminal mutation; a terminal transition that wins retains the open binding
 * through the evidence append, so close cannot strand the operation between the
 * two durable writes.
 */
export function sealTerminalAttemptWithSubstantiveEvidence(
  input: {
    readonly cwd: string;
    readonly runId: string;
    readonly ids: TaskCellInstanceIds;
    readonly terminalState: "terminated" | "rejected";
    readonly reason: string | null;
    readonly accepted: boolean;
    readonly orphaned?: boolean;
    readonly now: () => string;
  },
  deps: {
    readonly withExclusion: typeof withRunBindingExclusion;
    readonly readBinding: typeof readRunBindingRecord;
    readonly stage: typeof stagePendingSubstantiveOperation;
    readonly seal: typeof sealTerminalAttempt;
    readonly recordUnderExclusion: typeof recordMigrationSubstantiveTaskOperationUnderExclusion;
    readonly complete: typeof completePendingSubstantiveOperation;
  } = {
    withExclusion: withRunBindingExclusion,
    readBinding: readRunBindingRecord,
    stage: stagePendingSubstantiveOperation,
    seal: sealTerminalAttempt,
    recordUnderExclusion: recordMigrationSubstantiveTaskOperationUnderExclusion,
    complete: completePendingSubstantiveOperation,
  },
): AtomicTerminalSubstantiveResult {
  return deps.withExclusion(input.cwd, input.runId, () => {
    const binding = deps.readBinding({ root: input.cwd, run_id: input.runId });
    if (binding.status !== "ok" || binding.record.state !== "open") {
      throw new Error("terminal TaskCell transition requires an open run binding");
    }
    if (input.accepted) {
      deps.stage({ root: input.cwd, run_id: input.runId, task_id: input.ids.logical_task_id });
    }
    deps.seal({
      cwd: input.cwd,
      ids: input.ids,
      terminal_state: input.terminalState,
      reason: input.reason,
      ...(input.orphaned === undefined ? {} : { orphaned: input.orphaned }),
      now: input.now,
      // The open record read under the exclusion is the verified binding.
      binding: { binding_ref: binding.record.binding_ref },
    });
    const emitted = input.accepted
      ? deps.recordUnderExclusion({
          projectRoot: input.cwd,
          runId: input.runId,
          taskId: input.ids.logical_task_id,
        }).length
      : 0;
    if (input.accepted) {
      deps.complete({ root: input.cwd, run_id: input.runId, task_id: input.ids.logical_task_id });
    }
    return Object.freeze({ emitted });
  });
}


/**
 * Repair the crash boundary anywhere inside terminal-attempt sealing and
 * substantive migration evidence recording. Re-running the complete idempotent
 * terminal transaction repairs the sibling instance/terminal artifacts before
 * evidence is admitted; a terminal attempt alone is not proof that the whole
 * transition landed. Rejected/non-terminal attempts never qualify. The default
 * dependencies are injectable only for the planted recovery control in the
 * launcher suite.
 */
export function reconcileTerminalSubstantiveOperations(
  input: {
    readonly cwd: string;
    readonly runId: string;
    readonly acceptances: readonly RunAcceptance[];
  },
  deps: {
    readonly readAttempt: typeof readAttemptForInstance;
    readonly readPending: typeof readPendingSubstantiveOperation;
    readonly recover: typeof sealTerminalAttemptWithSubstantiveEvidence;
  } = {
    readAttempt: readAttemptForInstance,
    readPending: readPendingSubstantiveOperation,
    recover: sealTerminalAttemptWithSubstantiveEvidence,
  },
): TerminalSubstantiveReconciliation {
  let attempted = 0;
  let emitted = 0;
  const errors: string[] = [];
  for (const ra of input.acceptances) {
    if (ra.acceptance.downstream_release_at === null) continue;
    const attempt = deps.readAttempt(input.cwd, ra.ids);
    if (attempt?.terminal_state !== "terminated") continue;
    const pending = deps.readPending(input.cwd, input.runId);
    if (pending?.state !== "pending" || pending.task_id !== ra.ids.logical_task_id) continue;
    attempted++;
    try {
      emitted += deps.recover({
        cwd: input.cwd,
        runId: input.runId,
        ids: ra.ids,
        terminalState: "terminated",
        reason: attempt.terminal_reason,
        accepted: true,
        orphaned: attempt.orphaned,
        now: () => attempt.terminated_at ?? new Date().toISOString(),
      }).emitted;
    } catch (error) {
      errors.push(
        `${ra.ids.logical_task_id}/${ra.ids.instance_id}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return Object.freeze({ attempted, emitted, errors: Object.freeze(errors) });
}


const ADAPTER_VERSION = "1";
 // CH-5 — PaneAdapter version recorded per pane.

// ── Types ──────────────────────────────────────────────────────────────────

export interface TeamYaml {
  backend: string;
  specialists: Specialist[];
}


interface CliArgs {
  team: string | null;
  sessionName: string | null;
  cwd: string;
  dryRun: boolean;
  /** Explicit agent_mode override (D5). null = not provided → use team.yaml backend check (old behavior). */
  agentMode: "team" | "agent" | "subagent" | "auto" | null;
  /**
   * P1-3 A2b: force-reap dead members from the team registry.
   * When set, skip the normal launch path and run reapDeadMembers for the
   * specified run (--run-id) or all runs under <cwd>/.guild/runs/ that have a
   * session.json.  Exits 0 on completion.
   */
  reap: boolean;
  /**
   * P1-3: explicit run ID (used with --reap or future ops).
   * null = not provided; callers may default to scanning all runs.
   */
  runId: string | null;
  /**
   * task-cell-runtime G4: acceptance-gated teardown. When set, requires --run-id.
   * Terminates a lane ONLY when a durable `guild.handoff_acceptance.v1` record
   * authorizes it (accepted or rejected) — a receipt on disk alone never does (D5).
   * Kills the shared per-specialist pane only once ALL that specialist's task-cells
   * are terminal (G4 M2), then seals `guild.task_attempt.v1` terminal records; a
   * kill that fails to confirm parks the attempt orphaned for `--reap` to retry.
   * Falls through to reapDeadMembers for registry hygiene. Always exits 0.
   */
  dismissCompleted: boolean;
  /**
   * T7-H1 LEGACY: accepted and ignored. Approve-before-dispatch verification is
   * now UNCONDITIONAL, so there is nothing left to force on.
   */
  requireApproval: boolean;
  /**
   * T7R-R1-B1: the ONE audited escape hatch. `--approval-override "<reason>"`
   * lets an un-migrated caller dispatch DESPITE an approval refusal. The value
   * is the operator's stated reason; a boolean-shaped value ("1"/"true"/…) is
   * REFUSED, and the override is written to a durable audit log before any pane
   * is created. It is reported as a degradation, never as a pass.
   */
  approvalOverride: string | null;
}


// ── CLI parsing ────────────────────────────────────────────────────────────

const VALID_AGENT_MODE_VALUES = new Set(["team", "agent", "subagent", "auto"]);


function requiredOptionValue(argv: string[], index: number, option: string): string {
  const value = argv[index + 1];
  if (value === undefined || value.length === 0 || value.startsWith("--")) {
    throw new Error(`${option} requires a non-flag value`);
  }
  return value;
}


export function parseArgs(argv: string[]): CliArgs {
  const out: CliArgs = {
    team: null,
    sessionName: null,
    cwd: ".",
    dryRun: false,
    agentMode: null,
    reap: false,
    runId: null,
    dismissCompleted: false,
    requireApproval: false,
    approvalOverride: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--team") out.team = requiredOptionValue(argv, i++, a);
    else if (a === "--session-name") out.sessionName = requiredOptionValue(argv, i++, a);
    else if (a === "--cwd") out.cwd = requiredOptionValue(argv, i++, a);
    else if (a === "--dry-run") out.dryRun = true;
    else if (a === "--reap") out.reap = true;
    else if (a === "--dismiss-completed") out.dismissCompleted = true;
    else if (a === "--require-approval") out.requireApproval = true;
    else if (a === "--approval-override") out.approvalOverride = requiredOptionValue(argv, i++, a);
    else if (a.startsWith("--approval-override=")) {
      out.approvalOverride = a.slice("--approval-override=".length);
    }
    else if (a === "--run-id") out.runId = requiredOptionValue(argv, i++, a);
    else if (a.startsWith("--agent-mode=")) {
      const v = a.slice("--agent-mode=".length);
      if (VALID_AGENT_MODE_VALUES.has(v)) out.agentMode = v as CliArgs["agentMode"];
    }
  }
  if (out.reap && out.dismissCompleted) {
    throw new Error("--reap and --dismiss-completed are mutually exclusive maintenance modes");
  }
  return out;
}


// ── Minimal YAML parser for our known schema ───────────────────────────────
//
// team.yaml is authored by guild:team-compose with a fixed shape: scalar
// top-level keys (`backend`, `allow_larger`, `spec`, …) and a `specialists:`
// list of inline-or-block maps with `name`, `scope`, `depends-on`. Rather
// than pull in js-yaml as a direct dep, we parse the narrow schema by hand
// and reject anything surprising.

export function parseYaml(raw: string): TeamYaml {
  const lines = raw.split(/\r?\n/);
  let backend = "";
  const specialists: Specialist[] = [];
  let inSpecialists = false;
  let cur: Partial<Specialist> | null = null;

  const flush = () => {
    if (cur && cur.name) {
      if (cur.definition_ref && cur.definition_ref.id !== cur.name) {
        throw new Error(`team.yaml definition_ref id ${cur.definition_ref.id} disagrees with specialist ${cur.name}`);
      }
      if (cur.definition_ref && cur.definition && cur.definition_ref.relative_path !== cur.definition) {
        throw new Error(`team.yaml definition_ref path ${cur.definition_ref.relative_path} disagrees with definition ${cur.definition}`);
      }
      specialists.push({
        name: cur.name,
        participant_id: cur.participant_id,
        scope: cur.scope ?? "",
        dependsOn: cur.dependsOn ?? [],
        backend: cur.backend,
        host_kind: cur.host_kind,
        // ARCH-6 Part 1: tier precedence — scored `tier:` (Part 2, execute-plan) >
        // authoring `default_tier:` (team-compose) > undefined (opts.tier mid fallback).
        // This ensures generated teams (default_tier only) route at their roster tier,
        // not collapse to mid. Scored tier wins when execute-plan writes it.
        tier: cur.tier ?? cur.default_tier,
        // rf-wi-03 (G3): the raw cost score, carried through to GUILD_TIER_SCORE
        // on the dispatch env (audit-only). Undefined until a producer writes it.
        score: cur.score,
        capabilityRequirements: cur.capabilityRequirements, // GAP-A1/ARCH-2 (may be undefined)
        // FU09: explicit approved scopes win; canonical roles otherwise receive
        // their source-owned runtime default. Unknown/project roles retain the
        // legacy optional behavior until their approved team record supplies one.
        declared_capability_scope:
          cur.capability_scope === undefined ? undefined : [...cur.capability_scope],
        capability_scope: resolvedSpecialistCapabilityScope({
          name: cur.name,
          scope: cur.scope ?? "",
          dependsOn: cur.dependsOn ?? [],
          capability_scope: cur.capability_scope,
        }),
        // Agent-definition path + source (team-compose writes them; load-bearing
        // for project-local specialists — buildPrompt embeds the adoption
        // instruction and in-process dispatch swaps to the generic subagent type).
        definition: cur.definition,
        definition_source: cur.definition_source,
        definition_ref: cur.definition_ref,
      });
    }
    cur = null;
  };

  for (const rawLine of lines) {
    // Strip comments outside of quoted strings. Team yaml scope values may
    // contain colons but never unquoted `#`, so this is safe for our schema.
    const line = rawLine.replace(/\s+#.*$/, "");
    if (!line.trim()) continue;

    // Top-level keys (no leading indentation).
    if (!/^\s/.test(line)) {
      flush();
      inSpecialists = false;
      const m = /^([A-Za-z0-9_]+)\s*:\s*(.*)$/.exec(line);
      if (!m) continue;
      const key = m[1];
      const value = m[2].trim();
      if (key === "specialists") {
        inSpecialists = true;
      } else if (key === "backend") {
        backend = stripQuotes(value);
      }
      continue;
    }

    if (!inSpecialists) continue;

    // List item opener:  "  - name: architect"
    //
    // D-CAP block-list intercept: if the current specialist has started
    // collecting capability_scope items (sentinel = []) AND this dash-line
    // carries a bare string (no key:value colon), it is a block list item for
    // capability_scope — NOT the start of a new specialist. Append and continue.
    //
    // The distinction: "  - name: foo" (key:value) → new specialist.
    //                  "      - "Read"" (bare string) → block list item.
    // Guard: /^[A-Za-z0-9_-]+\s*:/ matches any valid YAML key followed by colon.
    // Tool names like "Read", "Write", "Edit" never contain a colon, so they
    // safely fall through to the block-list path.
    const itemMatch = /^\s+-\s+(.*)$/.exec(line);
    if (itemMatch) {
      const rest = itemMatch[1];
      if (cur && Array.isArray(cur.capability_scope) && !/^[A-Za-z0-9_-]+\s*:/.test(rest)) {
        // Block list item for capability_scope — append, do NOT flush.
        cur.capability_scope.push(stripQuotes(rest));
        continue;
      }
      flush();
      cur = {};
      applyMapEntry(cur, rest);
      continue;
    }

    // Continuation of current map item: "    scope: …"
    if (cur && /^\s+\S/.test(line)) {
      const content = line.replace(/^\s+/, "");
      applyMapEntry(cur, content);
    }
  }
  flush();

  if (!backend) {
    throw new Error("team.yaml missing required top-level `backend:` key");
  }
  return { backend, specialists };
}


function stripQuotes(s: string): string {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}


function applyMapEntry(target: Partial<Specialist>, raw: string): void {
  const m = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(raw);
  if (!m) return;
  const key = m[1];
  const value = m[2].trim();
  if (key === "name") target.name = stripQuotes(value);
  else if (key === "participant_id" || key === "participant-id") {
    target.participant_id = stripQuotes(value);
  }
  else if (key === "scope") target.scope = stripQuotes(value);
  else if (key === "depends-on" || key === "depends_on" || key === "dependsOn") {
    target.dependsOn = parseFlowList(value);
  } else if (key === "backend") target.backend = stripQuotes(value);
  // Agent-definition path (team-compose writes it): `.guild/agents/<role>.md`
  // for project-local specialists (load-bearing), `agents/<role>.md` for
  // shipped ones (informational).
  // Only the explicit `definition_source` key is accepted — a generic `source:`
  // is common provenance metadata and must never silently change dispatch
  // semantics (codex G-lane finding).
  else if (key === "definition") target.definition = stripQuotes(value);
  else if (key === "definition_ref") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(stripQuotes(value));
    } catch {
      throw new Error("team.yaml definition_ref must be single-line JSON");
    }
    const ref = validateProjectDefinitionRefV1(parsed);
    if (!ref) throw new Error("team.yaml definition_ref is invalid");
    if (target.name && target.name !== ref.id) {
      throw new Error(`team.yaml definition_ref id ${ref.id} disagrees with specialist ${target.name}`);
    }
    if (target.definition && target.definition !== ref.relative_path) {
      throw new Error(`team.yaml definition_ref path ${ref.relative_path} disagrees with definition ${target.definition}`);
    }
    target.definition_ref = ref;
  }
  else if (key === "definition_source") {
    const v = stripQuotes(value).trim().toLowerCase();
    if (v === "shipped" || v === "project") {
      target.definition_source = v as "shipped" | "project";
    }
  }
  // CH-1: per-specialist `host:` brand. Only the known brands are accepted; an
  // unknown value is ignored (the pane defaults to the orchestrator host,
  // claude), keeping the parser lenient like the rest of the known schema.
  else if (key === "host" || key === "host_kind") {
    const hk = parseHostKind(value);
    if (hk) target.host_kind = hk;
  }
  // ARCH-6: per-specialist scored tier — explicit `tier:` key written by
  // execute-plan Part 2 (highest-scored override across the specialist's lanes).
  else if (key === "tier") {
    const t = stripQuotes(value).trim().toLowerCase();
    if (t === "cheap" || t === "mid" || t === "powerful") {
      target.tier = t as "cheap" | "mid" | "powerful";
    }
  }
  // ARCH-6 Part 1: `default_tier:` is what guild:team-compose writes at authoring time.
  // Parsed into a SEPARATE field so flush() can apply tier ?? default_tier precedence.
  else if (key === "default_tier") {
    const t = stripQuotes(value).trim().toLowerCase();
    if (t === "cheap" || t === "mid" || t === "powerful") {
      target.default_tier = t as "cheap" | "mid" | "powerful";
    }
  }
  // rf-wi-03 (G3): the raw cost-scorer `score:` for this specialist, when a
  // producer wrote one back to team.yaml. composeInProcessDispatch carries it as
  // GUILD_TIER_SCORE (audit-only — the tier guard never gates on it). Populating
  // this key is the execute-plan writeback's job (a followup owned by rf-wi-06,
  // the SKILL-surface lane); the parse + descriptor plumbing is complete here so
  // the value flows the moment the writeback emits it.
  else if (key === "score") {
    const s = stripQuotes(value).trim();
    // Guard the empty string — Number("") === 0 would fabricate a score of 0
    // where none was written ("never a fake value"). A real 0 (cheap lane) is a
    // non-empty "0" and still parses.
    if (s.length > 0) {
      const n = Number(s);
      if (Number.isFinite(n)) target.score = n;
    }
  }
  // GAP-A1/ARCH-2: capability requirements from team.yaml, forwarded by
  // planTeamRouting into route()'s capabilityGap() intersection (true round-trip:
  // same object feeds both the route decision AND the task_run writer).
  else if (key === "needs_parallel" || key === "needs-parallel") {
    target.capabilityRequirements = {
      ...target.capabilityRequirements,
      needs_parallel: stripQuotes(value).trim() === "true",
    };
  } else if (key === "needs_pr" || key === "needs-pr") {
    target.capabilityRequirements = {
      ...target.capabilityRequirements,
      needs_pr: stripQuotes(value).trim() === "true",
    };
  } else if (key === "needs_network" || key === "needs-network") {
    target.capabilityRequirements = {
      ...target.capabilityRequirements,
      needs_network: stripQuotes(value).trim() === "true",
    };
  } else if (key === "isolation" && !target.capabilityRequirements?.isolation) {
    // Only parsed as capability requirement if not already set by `host:` parsing.
    const iv = stripQuotes(value).trim().toLowerCase();
    if (iv === "worktree" || iv === "none") {
      target.capabilityRequirements = {
        ...target.capabilityRequirements,
        isolation: iv as "worktree" | "none",
      };
    }
  }
  // D-CAP (Wave-3): per-specialist tool allow-list. Supports both YAML shapes
  // team-compose may emit:
  //   Block list (team-compose/SKILL.md §"Capability scope defaults"):
  //     capability_scope:
  //       - "Read"
  //       - "Write"
  //   Flow list (inline):
  //     capability_scope: ["Read", "Write"]
  // Block list: this call sets the sentinel [] — the YAML block items (`- "Read"`)
  // are appended by the block-list interceptor in parseYaml (they match the list-
  // item opener regex before reaching the continuation handler, so applyMapEntry
  // never sees them directly).
  else if (key === "capability_scope") {
    if (value.startsWith("[")) {
      // Flow list: parse inline.
      target.capability_scope = parseFlowList(value);
    } else {
      // Block list sentinel: items follow as `- "item"` lines, parsed by parseYaml.
      target.capability_scope = [];
    }
  }
}


/** Collapse the app/web/desktop/connector registry HostKinds onto their bare
 * family HostKind ("claude"/"codex") — the same collapse the old hand-typed
 * literal table applied. Shared by both resolution paths below. */
function collapseAppVariant(registryKind: HostKind | null): HostKind | null {
  if (!registryKind) return null;
  if (
    registryKind === "claude-code-desktop" ||
    registryKind === "claude-code-web" ||
    registryKind === "claude-ai-connector"
  ) {
    return "claude";
  }
  if (registryKind === "codex-app") return "codex";
  return registryKind;
}


/**
 * STRICT registry-bridge resolution (`normalizeHostId` + `registryIdToCanonicalHostKind`):
 * exact registry id or exact legacy alias only, NO prefix fuzz. DERIVED from the
 * registry instead of a private per-host literal list — G4b (host-reachability
 * fix): a NEW registry host (cursor/github-copilot/opencode/rovo-dev) resolves
 * through this same path with ZERO launcher edits (their canonical HostKind
 * literal is their registry host_id; see host-id-namespace.ts
 * HOSTKIND_TO_REGISTRY_ID). Used by `parseHostKind` (team.yaml per-specialist
 * `host:`), which must REJECT an operator typo (e.g. "claudee") rather than
 * silently collapsing it onto a real host — `normalizeHostId` is deliberately
 * strict for exactly this reason (see its own doc comment).
 */
function resolveHostKindStrict(value: string): HostKind | null {
  const normalized = normalizeHostId(value);
  const registryKind = normalized ? registryIdToCanonicalHostKind(normalized) : null;
  return collapseAppVariant(registryKind);
}


/**
 * TOLERANT registry-bridge resolution: additionally rescues an unrecognized
 * `claude-*`/`codex-*`/`antigravity*` variant via `hostKindToRegistryId`'s
 * prefix-collapse (host-id-namespace.ts PREFIX_COLLAPSE, byte-aligned with
 * provider-detect.ts resolveAuthorHost()) plus a supplemental "pi" prefix check
 * this launcher has always applied (broader than the shared prefix table, which
 * intentionally excludes "pi"). Used ONLY by `paneHostKindForStartingHost`
 * (GUILD_ORCHESTRATOR_HOST/GUILD_HOST env-var resolution), which has always been
 * more forgiving than team.yaml parsing — NOT applied to `parseHostKind`.
 */
function resolveHostKindTolerant(value: string): HostKind | null {
  const strict = resolveHostKindStrict(value);
  if (strict) return strict;
  const registryId = hostKindToRegistryId(value);
  const registryKind = registryId ? registryIdToCanonicalHostKind(registryId) : null;
  const collapsed = collapseAppVariant(registryKind);
  if (collapsed) return collapsed;
  if (value.toLowerCase().startsWith("pi")) return "pi";
  return null;
}


function parseHostKind(value: string): HostKind | undefined {
  const v = stripQuotes(value).trim().toLowerCase();
  return resolveHostKindStrict(v) ?? undefined;
}


function paneHostKindForStartingHost(value: string | undefined): HostKind | null {
  const raw = (value ?? "").trim();
  if (!raw) return "claude";
  return resolveHostKindTolerant(raw);
}


export function resolveOrchestratorHostKind(env: NodeJS.ProcessEnv = process.env): HostKind | null {
  return paneHostKindForStartingHost(
    env["GUILD_ORCHESTRATOR_HOST"] ?? env["GUILD_HOST_ID"] ?? env["GUILD_HOST"]
  );
}


function parseFlowList(value: string): string[] {
  const t = value.trim();
  if (!t || t === "[]") return [];
  if (t.startsWith("[") && t.endsWith("]")) {
    return t
      .slice(1, -1)
      .split(",")
      .map((s) => stripQuotes(s.trim()))
      .filter(Boolean);
  }
  return [];
}


// ── tmux command composition ───────────────────────────────────────────────
//
// buildPrompt / paneCommand / shellQuote / composeTmuxCommands and the tmux
// probes (availability, session/window collision, current-session name) moved
// to src/domains/dispatch/index.ts (RE-4) and are reached through a single
// `tmux` TmuxTeamBackend instance in main(). slugFromTeamPath stays here — it
// is CLI-path parsing, not tmux behavior.

// slugFromTeamPath moved to src/domains/teams/compose/team-file.ts (C4) — imported above. It is
// the inverse of teamFilePath and tolerates the per-phase `<slug>.<phase>.yaml`
// basename. Kept out of this file so it is unit-testable without the launcher's
// hooks-heavy import chain (run-state's transitive .js imports break ts-jest).

// ── Manifest write ─────────────────────────────────────────────────────────

interface Manifest {
  run_id: string;
  backend: "tmux" | "cmux" | "in-process";
  mode: LaunchMode;
  session_name: string;
  // Non-null only in in-session mode: the window we created in the current
  // session. Null in new-session mode (the whole session is ours).
  window_name: string | null;
  created_at: string;
  orchestrator_host_kind: HostKind;
  orchestrator_pane_id: string;
  // CH-5: `host_kind` + `adapter_version` are additive optional per-pane fields
  // under the lenient-reader rule (no schema_version bump). Existing readers
  // ignore them; resume/telemetry read host_kind from here rather than
  // re-inferring the CLI brand.
  // D-CAP/FU09: `capability_scope` remains additive for unknown/project roles,
  // but canonical role omissions are materialized from source-owned defaults
  // before this manifest or any dispatch carrier is emitted.
  teammate_panes: Array<{
    specialist: string;
    task_id?: string;
    dispatch_key?: string;
    pane_id: string;
    host_kind: HostKind;
    adapter_version: string;
    capability_scope?: string[];
  }>;
  env: Record<string, string>;
  migration_observation_eligible?: boolean;
  migration_observation_blocker?: string;
}


export function buildManifest(opts: {
  runId: string;
  mode: LaunchMode;
  // Session name (new-session) or the resolved current session (in-session).
  sessionName: string;
  // Window name — only set in in-session mode.
  windowName: string | null;
  specialists: Specialist[];
  dryRun: boolean;
  realPaneIds: { orchestrator: string; teammates: Record<string, string> } | null;
  orchestratorHostKind?: HostKind;
  backend?: "tmux" | "cmux" | "in-process";
}): Manifest {
  const {
    runId,
    mode,
    sessionName,
    windowName,
    specialists,
    dryRun,
    realPaneIds,
    orchestratorHostKind = "claude",
    backend = "tmux",
  } = opts;
  const paneHosts = [
    orchestratorHostKind,
    ...specialists.map((s) => s.host_kind ?? orchestratorHostKind),
  ];
  // W4 D1: registry bridge — exact isClaudeCli() replaces `.includes("claude")` literal check.
  const hasClaudePane = paneHosts.some((h) => isClaudeCli(h));
  return {
    run_id: runId,
    backend,
    mode,
    session_name: sessionName,
    window_name: windowName,
    created_at: new Date().toISOString(),
    orchestrator_host_kind: orchestratorHostKind,
    orchestrator_pane_id: dryRun
      ? "(dry-run: not spawned)"
      : realPaneIds?.orchestrator ?? "(unknown)",
    teammate_panes: specialists.map((s) => ({
      specialist: s.name,
      task_id: s.taskId,
      dispatch_key: specialistDispatchKey(s),
      pane_id: dryRun
        ? "(dry-run: not spawned)"
        : realPaneIds?.teammates?.[specialistDispatchKey(s)] ?? "(unknown)",
      host_kind: s.host_kind ?? orchestratorHostKind,
      adapter_version: ADAPTER_VERSION,
      // D-CAP: capability_scope is additive+optional — undefined is omitted by JSON.stringify.
      capability_scope: s.capability_scope,
    })),
    env: {
      ...(hasClaudePane ? { CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: "1" } : {}),
      // GUILD_RUN_ID is exported into each pane at spawn time (see composeTmuxCommands)
      // so hooks inside the panes converge on this run-id.
      GUILD_RUN_ID: runId,
    },
  };
}


export function writeManifest(cwd: string, manifest: Manifest): string {
  const runId = manifest.run_id;
  const dir = path.join(durableGuildDir(cwd), "runs", runId, "agent-team");
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, "session.json");
  fs.writeFileSync(out, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  return out;
}


/**
 * Emit the authoritative `guild.task_assignment.v2` channel (ADR
 * `task-cell-runtime-contract.md` D6): ONE immutable assignment file — plus its
 * `guild.task_attempt.v1` companion — per TASK a specialist owns. Never keyed by
 * specialist name, never collapsed to a representative first task. A specialist
 * owning ≥2 tasks therefore lands ≥2 distinct files at distinct canonical run-tree
 * paths, none overwritten (P0.3 / adversarial test 1); each carries its own
 * instance id, context pointer, and handoff path.
 *
 * Fail-closed (D6) — a malformed assignment or an overwrite is a HARD dispatch
 * failure, NOT log-and-continue: `writeTaskCell` throws and the throw propagates
 * out of `main()` to a non-zero exit. This deliberately drops the v1 writer's
 * "warn and keep going" behavior for the v2 production path.
 */
/**
 * T6 F5: the ONE lane model-routing step, shared by every dispatch rung.
 *
 * Reads the rollout flags + the legacy `models.tiers` label ONCE, then plans
 * per dispatch attempt through the production function. The returned planner
 * STAMPS `s.modelProvenance` — which is what the backends consume
 * (`dispatchModelForSpecialist`) to spawn the lane at the selected model — so
 * the tmux rung (task cells) and the in-process rung both route identically
 * instead of only the tmux rung carrying provenance.
 *
 * At M0/M1 the plan returns the legacy selection and stamps no model: every
 * backend's command/descriptor stays byte-identical to today.
 */
export function makeLaneModelPlanner(
  cwd: string,
  runId: string,
  orchestratorHostKind: string,
  bindingRef: string,
  preview: boolean,
): (
  s: Specialist,
  logicalTaskId: string,
) => { outcome: ProductionDispatchModelOutcome; laneTier: "cheap" | "mid" | "powerful" } {
  const previewConfirmationSession = preview
    ? createPreviewConfirmationSession(cwd, runId)
    : undefined;
  let rawSettings: unknown;
  try {
    rawSettings = JSON.parse(
      fs.readFileSync(path.join(durableGuildDir(cwd), "settings.json"), "utf8"),
    );
  } catch {
    rawSettings = undefined;
  }
  const settingsObj = isPlainObject(rawSettings) ? (rawSettings as Record<string, unknown>) : {};
  const { flags: routingFlags } = readRoutingFlags(rawSettings);
  const modelsBlock = isPlainObject(settingsObj["models"])
    ? (settingsObj["models"] as Record<string, unknown>)
    : {};
  let previewStageEvolutionNoticeEmitted = false;
  // ── T8R F3: record this run's M0 inspection evidence ONCE, before any lane
  // plans a model. This is the production write that was missing: without it
  // `.guild/runs/<id>/inspection/` stays empty in every real run, so
  // `deriveResolveInputsFromM0Evidence` finds nothing and M2 can never reach a
  // v2 selection no matter how the flags are set.
  //
  // Inert at the ADR defaults — the recorder returns `recorded: false` and
  // writes nothing unless `model_routing.shadow` or `model_routing.enabled` is
  // on, so M0 dispatch stays byte-identical to legacy. An unverifiable binding
  // THROWS out of the binding-verified writer rather than dispatching on
  // unbound evidence; absence (no session context, no usable report) is
  // reported honestly and never fabricated.
  if (!preview) {
    const inspection = recordRunInspectionEvidence({
      root: cwd,
      binding: { run_id: runId, binding_ref: bindingRef },
      now: new Date().toISOString(),
    });
    if (inspection.recorded) {
      process.stdout.write(
        `[agent-team-launcher] M0 inspection evidence recorded for ${runId} → ${inspection.ref}\n`,
      );
    }
  }
  return (s, logicalTaskId) => {
    const hostKind = s.host_kind ?? orchestratorHostKind;
    // The legacy selection this lane would dispatch with today — the SAME
    // models.tiers unpack the legacy path uses. An unresolvable tier slot is
    // recorded honestly, never invented.
    const laneTier = s.tier ?? s.default_tier ?? "mid";
    const legacyResolved = resolveTierModel(modelsBlock["tiers"], laneTier, hostKind);
    const legacy = {
      model: legacyResolved.model ?? "unspecified",
      source: `tier_map:${laneTier}${legacyResolved.model ? "" : ":unresolved"}`,
    };
    const outcome = planProductionDispatchModel({
      cwd,
      runId,
      dispatchId: `${logicalTaskId}.att1`,
      binding: { binding_ref: bindingRef },
      legacy,
      settings: rawSettings,
      request: { purpose: "implementation" },
      preview,
      previewConfirmationSession,
    });
    // A pure preview cannot persist the M0 inspection + M1 comparison that a
    // fresh real run creates between lane plans. With both staged legs opted
    // in, a later real lane can therefore reach M2 (and §6 confirmation) even
    // while every preview lane honestly remains legacy against the unchanged
    // tree. Make that unresolved transition operator-visible once; exit 0 is
    // never presented as proof that the real run is confirmation-ready.
    if (
      preview &&
      !previewStageEvolutionNoticeEmitted &&
      routingFlags["model_routing.shadow"] === "on" &&
      routingFlags["model_routing.enabled"] === "on" &&
      outcome.selection.source === "legacy" &&
      /M[01] not evidenced/.test(outcome.selection.reason)
    ) {
      previewStageEvolutionNoticeEmitted = true;
      process.stdout.write(
        `[agent-team-launcher] BLOCKED PREVIEW: this pure preview cannot persist the fresh-run ` +
          `M0/M1 evidence that real dispatch creates between lanes; a later-lane M2 selection ` +
          `may therefore require §6 confirmation. Do not treat preview exit 0 as dispatch-ready.\n`,
      );
    }
    // The specialist dispatch contract carries the provenance on the real path
    // — this is the object every backend reads the selected model from.
    s.modelProvenance = outcome.provenance;
    if (outcome.shadowArtifacts.comparisonPath) {
      process.stdout.write(
        `[agent-team-launcher] M1 shadow comparison recorded for ${logicalTaskId} → ` +
          `${path.relative(cwd, outcome.shadowArtifacts.comparisonPath)}\n`,
      );
    }
    if (outcome.selection.source === "v2") {
      process.stdout.write(
        `[agent-team-launcher] M2 v2 selection for ${logicalTaskId}: ` +
          `${outcome.selection.model} (${outcome.selection.reason})\n`,
      );
    }
    // T7-M4 — §6 exact-key confirmation gate on the REAL dispatch path.
    // A v2 selection that DEGRADES and whose purpose policy requires
    // confirmation may not dispatch on an unanswered prompt. Guild never
    // auto-approves a degradation, and an approval recorded for a different
    // target / purpose / policy / catalog / fallback shape is a DIFFERENT key
    // and therefore no approval at all (the arbiter enforces that, exactly).
    // Inert at M0/M1: legacy selections degrade nothing, so nothing is claimed.
    if (!preview && outcome.confirmation.required && !outcome.confirmation.decided) {
      throw new Error(
        `confirmation_required: refusing to dispatch ${logicalTaskId} — ${outcome.confirmation.reason}`,
      );
    }
    if (outcome.confirmation.required) {
      process.stdout.write(
        `[agent-team-launcher] §6 confirmation prompt ${outcome.confirmation.prompt_id} for ` +
          `${logicalTaskId} ${preview ? "previewed" : `already decided "${outcome.confirmation.decision}"`}\n`,
      );
      if (preview && !outcome.confirmation.decided) {
        process.stdout.write(
          `[agent-team-launcher] BLOCKED PREVIEW: a real dispatch of ${logicalTaskId} will refuse ` +
            `until §6 prompt ${outcome.confirmation.prompt_id} receives a user decision.\n`,
        );
      }
    }
    return { outcome, laneTier };
  };
}


export function sha256Prefixed(content: string | Buffer): string {
  return `sha256:${createHash("sha256").update(content).digest("hex")}`;
}


function readRegularFile(file: string): Buffer | null {
  try {
    const stat = fs.lstatSync(file);
    return stat.isFile() && !stat.isSymbolicLink() ? fs.readFileSync(file) : null;
  } catch {
    return null;
  }
}


const compatibilityCatalogCache = new Map<string, CompatibilityCatalog>();


function compatibilityResolverMode(cwd: string): CapabilityResolverMode {
  try {
    return resolveSettings({ cwd }).config.capability.resolver_mode;
  } catch {
    // The shared default is observe. A settings read failure must not silently
    // turn an instrumented legacy read back into an unmeasured direct read.
    return "observe";
  }
}


function readSpecialistTemplateCompatibility(
  cwd: string,
  runId: string,
  bindingRef: string,
  logicalTaskId: string,
  specialist: TaskCellLaunchLane,
  runtimeRoot: string,
): { readonly bytes: Buffer; readonly receiptRecordedAt: string } | null {
  const mode = compatibilityResolverMode(cwd);
  if (mode === "project-local" || mode === "strict") return null;

  let catalog = compatibilityCatalogCache.get(runtimeRoot);
  if (!catalog) {
    catalog = buildCompatibilityCatalog({
      pluginRoot: runtimeRoot,
      deprecation: "deprecated",
      deprecatedBy: "cap-loc-D03",
    });
    compatibilityCatalogCache.set(runtimeRoot, catalog);
  }
  const entry = catalog.entries.find(
    (candidate) => candidate.kind === "shipped_template" && candidate.id === specialist.name,
  );
  if (!entry) return null;

  const loaded = readCompatibilityAsset({
    pluginRoot: runtimeRoot,
    projectRoot: cwd,
    entry,
    mode,
    intent: "dispatch",
    synthetic: false,
    specialistId: specialist.name,
    runId,
    bindingRef,
    operationId: `task-cell-identity-${safeSegment(logicalTaskId)}-${safeSegment(specialist.name)}`,
  });
  if (loaded.status !== "loaded") {
    throw new Error(
      `compatibility_read_refused: ${specialist.name}/${logicalTaskId} — ${loaded.detail}`,
    );
  }
  return { bytes: loaded.bytes, receiptRecordedAt: loaded.receipt_recorded_at };
}


function specialistIdentity(
  cwd: string,
  runId: string,
  bindingRef: string,
  logicalTaskId: string,
  specialist: TaskCellLaunchLane,
): {
  typeId: string;
  typeVersion: string;
  typeHash: string;
  profileId: string;
  profileHash: string;
  compatibilityRecordedAt: string | null;
} {
  const ref = specialist.definition_ref;
  const refTypeHash = ref?.specialist_type_hash ?? null;
  const refProfileHash = ref?.specialist_profile_hash ?? null;
  const refIsComplete = refTypeHash !== null && refProfileHash !== null;

  const runtimeRoot = resolvePluginRoot(__dirname, process.env);

  // PCL-FU-20: the shipped-template compatibility read is LOAD-BEARING and must
  // run BEFORE the complete-ref shortcut. Pre-fix, a lane whose committed
  // definition ref already carried both identity hashes returned here without
  // ever touching the catalog, so the FU19 observation window recorded nothing
  // for exactly the dispatch path it exists to observe — and a divergent
  // committed ref was never contradicted by the bytes on disk.
  //
  // The read itself is unchanged and stays self-gating: it returns null in
  // `project-local` / `strict`, and null for a role with no matching shipped
  // catalog template. Those cases keep the original shortcut semantics.
  const templateRead = readSpecialistTemplateCompatibility(
    cwd,
    runId,
    bindingRef,
    logicalTaskId,
    specialist,
    runtimeRoot,
  );

  if (refIsComplete && templateRead === null) {
    return {
      typeId: specialist.name,
      typeVersion: "1",
      typeHash: refTypeHash,
      profileId: specialist.name,
      profileHash: refProfileHash,
      compatibilityRecordedAt: null,
    };
  }

  const definitionRoot = specialist.definition_source === "project" ? cwd : runtimeRoot;
  const definitionPath = specialist.definition
    ? path.resolve(definitionRoot, specialist.definition)
    : null;
  const definitionBytes = definitionPath ? readRegularFile(definitionPath) : null;
  const templateBytes = templateRead?.bytes ?? null;
  const templateFm = templateBytes ? parseFrontmatter(templateBytes.toString("utf8")) : null;
  const projectedType = templateFm
    ? specialistTypeFromTemplateFrontmatter(templateFm)
    : null;
  const pinnedSkillIds = (ref?.skills ?? []).map((skill) => skill.id);
  const {
    type: inlineType,
    typeHash,
    profile,
    profileHash,
  } = inlineSpecialistIdentity(specialist, definitionBytes, pinnedSkillIds, projectedType);

  // PCL-FU-20: when the lane carries a complete committed ref AND the shipped
  // template was really read, the identity derived from those bytes is the
  // authority. Fail CLOSED on any disagreement — this runs before TaskCell
  // assignment, so a divergent ref never reaches a cell.
  if (refIsComplete) {
    if (inlineType.type_id !== specialist.name || profile.profile_id !== specialist.name) {
      throw new Error(
        `compatibility_read_refused: ${specialist.name}/${logicalTaskId} — ` +
          `identity read from the shipped template resolves to ` +
          `type_id=${inlineType.type_id} profile_id=${profile.profile_id}, ` +
          `which does not match the lane name`,
      );
    }
    if (typeHash !== refTypeHash || profileHash !== refProfileHash) {
      throw new Error(
        `compatibility_read_refused: ${specialist.name}/${logicalTaskId} — ` +
          `identity derived from the bytes actually read diverges from the ` +
          `committed definition ref (type_hash read=${typeHash} ref=${refTypeHash}; ` +
          `profile_hash read=${profileHash} ref=${refProfileHash})`,
      );
    }
  }

  return {
    typeId: inlineType.type_id,
    typeVersion: inlineType.version,
    typeHash,
    profileId: profile.profile_id,
    profileHash,
    compatibilityRecordedAt: templateRead?.receiptRecordedAt ?? null,
  };
}


function contextBundleHash(cwd: string, relativePath: string, dryRun: boolean): string {
  const bytes = readRegularFile(path.resolve(cwd, relativePath));
  if (bytes) return sha256Prefixed(bytes);
  if (dryRun) return sha256Prefixed(`dry-run-missing-context:${relativePath}`);
  throw new Error(`missing regular TaskCell context bundle: ${relativePath}`);
}


function hostCapabilitiesHash(cwd: string, runId: string, hostId: string, dryRun: boolean): string {
  const manifest = readRegularFile(hostCapabilityCacheFile(cwd, hostId));
  if (manifest) return sha256Prefixed(manifest);
  const captured = captureHostCapabilitySnapshot({ host: hostId, runId });
  if (captured.disposition === "succeeded" && captured.snapshot) {
    return captured.snapshot.snapshot_hash;
  }
  if (dryRun) return sha256Prefixed(`dry-run-host-capabilities:${hostId}`);
  throw new Error(`no capability manifest or registry snapshot for selected host: ${hostId}`);
}


/**
 * Resolved policy for the cap, or null when policy cannot be read.
 *
 * A null resolves to the BUILT-IN default (4), never to unbounded: a project
 * whose config file is missing or malformed gets the conservative cap, not a
 * free pass.
 */
function readPolicyForRun(cwd: string): Record<string, unknown> | null {
  try {
    return resolvePolicy({ cwd }).policy;
  } catch {
    return null;
  }
}


/**
 * Exported so a fixture can drive the EXACT function every launcher path calls
 * before it spawns anything — the binding block and the run-scoped admission
 * below are only meaningful if they are proven on this code, not on a copy.
 */
export function emitTaskCellsV2(
  cwd: string,
  runId: string,
  slug: string,
  specialists: readonly TaskCellLaunchLane[],
  phaseId: string,
  substrate: TaskCellSubstrate,
  bindingRef: string | null,
  dryRun: boolean,
): number {
  // §5 + D6: the v2 channel is HARD fail-closed — a run with no verifiable
  // binding cannot dispatch. Throw (propagates to a non-zero exit).
  if (bindingRef === null) {
    throw new Error(
      `binding_rejected: refusing to emit guild.task_assignment.v2 cells for ` +
        `${runId} — no minted run binding is resolvable (session_context §5)`,
    );
  }
  // Fix B (run-identity-and-dispatch): a DRY preflight persists NOTHING. The
  // records this function writes are immutable attempt-1 files whose overwrite
  // guard fails closed — a dry run that wrote them poisoned the run id for the
  // next real launch. Pre-fix, this flag only relaxed hash computation while
  // the writes below still ran unconditionally.
  if (dryRun) return 0;
  // KTD22: the run's session binding is AUTHORITATIVE for assignment host and
  // model ids when it exists. Host detection and config are not: an initiative
  // that continues on another host must not inherit yesterday's provider.
  const runDir = createGuildStorage(cwd, { activeRoot: cwd, profile: "standalone" }).project!.runRecord(runId);
  // NO FALLBACK. Round 1 fell back to host detection when the run carried no
  // binding, which is the "unknown host quietly becomes Claude" path KTD22
  // exists to close — the absence of a binding is exactly the case where nobody
  // established which host this run is on.
  const sessionBinding = readSessionBinding(runDir);
  if (sessionBinding === null) {
    throw new Error(
      `binding_blocked: run ${runId} carries no guild.session_binding.v1 — ` +
        `refusing to emit guild.task_assignment.v2 cells. Assignment host and ` +
        `model ids are copied from the run binding; bind the run first (KTD22).`,
    );
  }
  // KTD28: the bound host family's rung plan decides whether an isolated worker
  // may exist at all. Every lost rung is recorded before anything else happens;
  // a family that cannot spawn or cannot project tools refuses here, so no pane
  // or process is ever launched with isolation it does not have.
  // The run may resume on another surface of the same family: the stricter plan wins.
  // CODEX_HOME alone is a config location this launcher also exports for codex lanes,
  // so it never names the session; every other host signal still does.
  const here = detectSession({ ...process.env, CODEX_HOME: undefined });
  const sameFamily = (familyForHostId(here.host_family) ?? here.host_family) === (familyForHostId(sessionBinding.host_family) ?? sessionBinding.host_family);
  const rungPlan = [sessionBinding, ...(sameFamily ? [here] : [])]
    .map((s) => rungPlanForFamily(rungKeyForSession(s), { verify_check_available: false }))
    .reduce((a, b) => (b.losses.length > a.losses.length ? b : a));
  const lossesWritten = recordRungLosses({ runDir, run_id: runId, plan: rungPlan });
  // A loss that did not reach the log is not recorded, whatever the plan says.
  if (lossesWritten !== rungPlan.losses.length) {
    throw new Error(
      `isolated_spawn_refused: recorded: false — ${rungPlan.losses.length - lossesWritten} of ` +
        `${rungPlan.losses.length} rung losses for host family ${sessionBinding.host_family} could not be ` +
        `written to the run's event log; no isolated worker runs on unrecorded losses (KTD28).`,
    );
  }
  // An unknown host has no row at all; it is refused below with the more specific
  // binding_blocked reason (KTD22), so this refusal covers the known families.
  if (rungPlan.spawn === "lead_only" && rungPlan.family !== null) {
    throw new Error(
      `isolated_spawn_refused: host family ${sessionBinding.host_family} has no verified ` +
        `${rungPlan.losses.filter((l) => l.rung === "spawn" || l.rung === "tool_projection").map((l) => l.rung).join(" + ")} rung — ` +
        `run the lanes lead_only in the parent session (KTD28). recorded: true — the loss is on the run's event log.`,
    );
  }
  // SessionStart only notes a refused rebind; dispatch is where it must hold.
  // A known host other than the bound one never dispatches under the old binding.
  if (!isUnknownHost(here) && !sameFamily) {
    throw new Error(
      `binding_blocked: run ${runId} is bound to host family ${sessionBinding.host_family}; ` +
        `this session is ${here.host_family}. Continue as a new run on this host: guild resume --new-run`,
    );
  }
  const rungLosses = rungLossesAsRecordedLosses(rungPlan);
  // R46: THE admission entry, the same one `spawnInstance` uses. Each lane's slot
  // is CLAIMED here — the claim is the lane's own `attempt.json`, which the cell
  // records below complete — so two interleaved launcher passes over one run
  // cannot both be admitted. Round 3 found this path still calling an
  // observe-only check while the claim existed only on the runtime.
  const admission = reserveInstanceBatch({
    cwd,
    run_id: runId,
    max: resolveMaxInstances(readPolicyForRun(cwd)),
    lanes: specialists.map((s) => ({ logical_task_id: s.taskId, attempt: 1 })),
  });
  if (reserveRefused(admission)) {
    throw new Error(`${admission.failure}: ${admission.reason}`);
  }
  const claimed = admission.reservations;
  /** Hand every still-unconsumed claim back; a failed emit leaves no slot held. */
  const releaseClaims = (): void => {
    for (const claim of claimed) claim.release();
  };
  let written = 0;
  // Resolved decision 2: the launcher reuses the parent orchestrator as lead, so
  // every cell carries a `lead_binding_id` (no distinct Team Lead instance minted).
  const leadBindingId = `lead-binding-${safeSegment(slug)}`;
  try {
  for (const s of specialists) {
    const tier = s.tier ?? s.default_tier ?? "mid";
    const bound = resolveAssignmentBinding({ runDir, tier });
    if (!bound.ok) {
      throw new Error(
        `binding_blocked: refusing to emit guild.task_assignment.v2 for ` +
          `${s.name}/${s.taskId} — ${(bound as { reason: string }).reason}`,
      );
    }
    const hostId = bound.host_id;
    const boundModelId = bound.model_id;
    const logicalTaskId = s.taskId;
    const identity = specialistIdentity(cwd, runId, bindingRef, logicalTaskId, s);
    const compatibilityRecordedAtMillis = identity.compatibilityRecordedAt === null
      ? Number.NEGATIVE_INFINITY
      : Date.parse(identity.compatibilityRecordedAt);
    if (identity.compatibilityRecordedAt !== null && !Number.isFinite(compatibilityRecordedAtMillis)) {
      throw new Error(`compatibility_read_refused: ${s.name}/${logicalTaskId} — receipt time is invalid`);
    }
    // The compatibility read occurs before TaskCell construction. Preserve that
    // causal order even when both operations fall in the same wall-clock
    // millisecond, so later evidence can prove the asset was available before
    // assignment rather than merely before acceptance.
    const assignmentWrittenAt = new Date(Math.max(Date.now(), compatibilityRecordedAtMillis + 1)).toISOString();
    const tools = s.capability_scope ?? [];
    // Fresh, per-TASK context pointer — never shared across a specialist's tasks (D3).
    const contextRef = path.join(GUILD_DIR_NAME, "context", runId, `${s.name}-${logicalTaskId}.md`);
    const cell = buildTaskCell({
        runId,
        logicalTaskId,
        taskRunId: `${logicalTaskId}.tr1`,
        attempt: 1,
        attemptId: `${logicalTaskId}.att1`,
        instanceId: s.task_cell_instance_id,
        cellId: `cell-${logicalTaskId}`,
        goalId: `goal-${safeSegment(slug)}`,
        phaseId,
        stepId: logicalTaskId,
        teamId: safeSegment(slug),
        workerRole: s.name,
        specialistTypeId: identity.typeId,
        specialistTypeVersion: identity.typeVersion,
        specialistTypeHash: identity.typeHash,
        specialistProfileId: identity.profileId,
        specialistProfileHash: identity.profileHash,
        contextBundleId: contextRef,
        contextBundleHash: contextBundleHash(cwd, contextRef, dryRun),
        hostId,
        adapterId: `${hostId}@${ADAPTER_VERSION}`,
        hostCapabilitiesHash: hostCapabilitiesHash(cwd, runId, hostId, dryRun),
        substrate,
        modelTier: tier,
        // The binding's id wins when the run is bound; lane provenance is the
        // pre-binding fallback, never an override of the run's own snapshot.
        modelId: boundModelId ?? s.modelProvenance?.selected_model ?? null,
        // objective must be non-empty (D6 fail-closed); fall back for a degenerate
        // team file rather than dropping the lane silently.
        objective: s.scope && s.scope.length > 0 ? s.scope : `implement ${logicalTaskId}`,
        nonGoals: [],
        scopePaths: [],
        outputSchema: "guild.handoff_receipt.v1",
        acceptanceTests: [],
        dependencies: (s.dependsOn ?? []).map((d) => ({
          logical_task_id: d,
          accepted_artifact_ref: null,
        })),
        projection: { tools, permissions: [], recorded_losses: [...rungLosses] },
        autonomyPolicy: "supervised",
        budgets: { tokens: null, wall_clock_ms: null, cost_usd: null },
        deadline: null,
        leadBindingId,
        now: () => assignmentWrittenAt,
    });
    writeTaskCell(cwd, cell, { binding_ref: bindingRef });
    written += 1;
  }
  } catch (error) {
    // A refused or malformed lane aborts the whole emit, so no claim may survive
    // it. Release is placeholder-only: lanes whose real attempt record already
    // landed keep their slot, exactly as a live attempt should.
    releaseClaims();
    throw error;
  }
  return written;
}


/**
 * Settle immutable cmux TaskCell attempts after a launch failure.
 *
 * The backend returns only rollback survivors in `unconfirmedPaneIds`. Those
 * exact instances remain non-terminal and orphaned for the reaper. Every other
 * written attempt is sealed `failed`; no launch failure may strand a normal
 * attempt in an unexplained open state.
 */
export function settleFailedCmuxTaskCells(input: {
  cwd: string;
  runId: string;
  lanes: readonly TaskCellLaunchLane[];
  unconfirmedPaneIds: Readonly<Record<string, string>>;
  reason: string;
  now?: () => string;
}): { failed: number; orphaned: number; errors: string[] } {
  const now = input.now ?? (() => new Date().toISOString());
  let failed = 0;
  let orphaned = 0;
  const errors: string[] = [];
  const binding = launchBindingEnvelope(input.cwd, input.runId);
  for (const lane of input.lanes) {
    const logicalTaskId = lane.taskId ?? lane.name;
    const instanceId = lane.task_cell_instance_id;
    if (!instanceId) {
      errors.push(`${logicalTaskId}: missing task_cell_instance_id`);
      continue;
    }
    const ids: TaskCellInstanceIds = {
      run_id: input.runId,
      logical_task_id: logicalTaskId,
      attempt: 1,
      instance_id: instanceId,
    };
    try {
      if (input.unconfirmedPaneIds[specialistDispatchKey(lane)]) {
        markAttemptOrphaned(input.cwd, ids, binding);
        orphaned += 1;
      } else {
        sealTerminalAttempt({
          cwd: input.cwd,
          ids,
          terminal_state: "failed",
          reason: input.reason,
          now,
          binding,
        });
        failed += 1;
      }
    } catch (error) {
      errors.push(`${logicalTaskId}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { failed, orphaned, errors };
}


// ── L1 tmux launch ownership, settlement and carriers (BR-04) ────────────────

/** A TaskCell lane this invocation emitted: the only ids it may seal or park. */
export interface OwnedTmuxLane {
  ids: TaskCellInstanceIds;
  lane: TaskCellLaunchLane;
}


/** This invocation's lanes whose attempt-1 record names exactly the emitted instance. */
export function ownedTmuxLanes(cwd: string, runId: string, lanes: readonly TaskCellLaunchLane[]): OwnedTmuxLane[] {
  const owned: OwnedTmuxLane[] = [];
  for (const lane of lanes) {
    const instanceId = lane.task_cell_instance_id;
    const logicalTaskId = lane.taskId;
    if (!instanceId || !logicalTaskId) continue;
    const ids: TaskCellInstanceIds = { run_id: runId, logical_task_id: logicalTaskId, attempt: 1, instance_id: instanceId };
    if (readAttemptForInstance(cwd, ids)?.instance_id === instanceId) owned.push({ ids, lane });
  }
  return owned;
}


export interface TmuxSettlement { failed: number; orphaned: number; errors: string[] }


/** Seal or park each owned lane; already-terminal attempts are never touched. */
export function settleOwnedTmuxLanes(
  cwd: string,
  runId: string,
  owned: readonly OwnedTmuxLane[],
  decide: (o: OwnedTmuxLane) => "seal_failed" | "orphan",
  reason: string,
  now: () => string = () => new Date().toISOString(),
): TmuxSettlement {
  const binding = launchBindingEnvelope(cwd, runId);
  const out: TmuxSettlement = { failed: 0, orphaned: 0, errors: [] };
  for (const o of owned) {
    try {
      if (readAttemptForInstance(cwd, o.ids)?.terminal_state) continue;
      if (decide(o) === "seal_failed") {
        sealTerminalAttempt({ cwd, ids: o.ids, terminal_state: "failed", reason, now, binding });
        out.failed++;
      } else {
        markAttemptOrphaned(cwd, o.ids, binding);
        out.orphaned++;
      }
    } catch (error) {
      out.errors.push(`${o.ids.logical_task_id}/${o.ids.instance_id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return out;
}


/**
 * A pane may be torn down only when every carrier in the run that names it (same
 * pane id under the same creating server) is one of its listed shared members and
 * all of them agree. An unlisted, unparseable or disagreeing claimant defers.
 */
export function runCarriersAgreeOnPane(cwd: string, runId: string, c: PaneIdentityCarrierV1): { ok: true } | { ok: false; reason: string } {
  const memberKey = (x: { logical_task_id: string; attempt: number; instance_id: string }) => `${x.logical_task_id}/${x.attempt}/${x.instance_id}`;
  const members = new Set(c.shared_members.map(memberKey));
  for (const cell of findRunTaskCells(cwd, runId)) {
    const read = readPaneIdentityCarrier(cwd, cell.ids);
    let names: boolean;
    if (read.ok) {
      names = read.carrier.pane.pane_id === c.pane.pane_id &&
        read.carrier.creating_command.server_pid === c.creating_command.server_pid &&
        read.carrier.creating_command.server_process_start === c.creating_command.server_process_start;
    } else if (read.reason === "identity_metadata_missing") {
      continue;
    } else {
      // A carrier exists but does not validate: if it names this pane, defer.
      let raw: { pane?: { pane_id?: unknown } } | null = null;
      try { raw = JSON.parse(fs.readFileSync(paneIdentityCarrierPath(cwd, cell.ids), "utf8")); } catch { raw = null; }
      names = raw === null || raw?.pane?.pane_id === c.pane.pane_id;
    }
    if (names && !members.has(memberKey(cell.ids))) {
      return { ok: false, reason: `carrier of ${cell.ids.instance_id} names pane ${c.pane.pane_id} but is not a listed shared member` };
    }
  }
  return sharedPeersAgree(cwd, c);
}


/**
 * What --reap may do with one parked tmux orphan, from its own carrier only.
 * sealable needs a verified, confirmed identity-bound teardown; a shared pane
 * with a member still live (neither terminal nor orphaned) defers untouched.
 */
export function reapTmuxOrphanByCarrier(
  cwd: string,
  ids: TaskCellInstanceIds,
  teardown: typeof terminateBoundPane = terminateBoundPane,
): { kind: "sealable" | "orphan" | "degraded" | "defer"; detail: string } {
  const read = readPaneIdentityCarrier(cwd, ids);
  if (!read.ok) return { kind: "orphan", detail: read.reason };
  const peers = runCarriersAgreeOnPane(cwd, ids.run_id, read.carrier);
  if (!peers.ok) return { kind: "orphan", detail: peers.reason };
  for (const m of read.carrier.shared_members) {
    if (m.instance_id === ids.instance_id) continue;
    const a = readAttemptForInstance(cwd, { run_id: ids.run_id, logical_task_id: m.logical_task_id, attempt: m.attempt, instance_id: m.instance_id });
    if (!a || (a.terminal_state === null && !a.orphaned)) return { kind: "defer", detail: `shared pane member ${m.instance_id} is still live` };
  }
  const out = teardown(read.carrier.pane.pane_id, boundIdentityOf(read.carrier));
  if (out.ok && out.confirmed && out.identity_check === "verified") return { kind: "sealable", detail: "identity-bound teardown confirmed" };
  if (out.degraded) return { kind: "degraded", detail: out.error ?? "tmux unavailable" };
  return { kind: "orphan", detail: `${out.identity_check}: ${out.error ?? "not confirmed"}` };
}


/** "no-pane" only for typed pre-action proof (substrate_spawned false); launched or unknown stays "launch". */
export function reportTmuxSettlement(s: TmuxSettlement, stage: "no-pane" | "launch" = "launch"): void {
  process.stderr.write(
    `[agent-team-launcher] tmux ${stage} failure lifecycle: ${s.failed} failed, ${s.orphaned} orphaned` +
      `${s.errors.length ? `; errors: ${s.errors.join("; ")}` : ""}\n`,
  );
}


/** The approved r1 carrier for each owned lane whose pane the creating server reported. */
function carriersFromCapture(
  owned: readonly OwnedTmuxLane[],
  launchId: string,
  capture: TmuxSpawnCapture | null,
): { carriers: PaneIdentityCarrierV1[]; missing: OwnedTmuxLane[] } {
  const carriers: PaneIdentityCarrierV1[] = [];
  const missing: OwnedTmuxLane[] = [];
  const createdAt = new Date().toISOString();
  for (const o of owned) {
    const key = specialistDispatchKey(o.lane);
    const pane = capture?.creating ? capture.panes.find((p) => p.title === key) : undefined;
    if (!capture?.creating || !pane) {
      missing.push(o);
      continue;
    }
    carriers.push({
      schema_version: PANE_IDENTITY_SCHEMA,
      ...o.ids,
      launch_id: launchId,
      created_at: createdAt,
      creating_command: capture.creating,
      pane,
      shared_members: owned
        .filter((m) => specialistDispatchKey(m.lane) === key)
        .map((m) => ({ ...m.ids, dispatch_key: key, specialist: m.lane.name }))
        .map(({ logical_task_id, attempt, instance_id, dispatch_key, specialist }) => ({ logical_task_id, attempt, instance_id, dispatch_key, specialist })),
    });
  }
  return { carriers, missing };
}


/** Write and verify every owned lane's carrier; any fault means the launch was not observed. */
export function recordTmuxLaunchCarriers(input: {
  cwd: string;
  runId: string;
  owned: readonly OwnedTmuxLane[];
  launchId: string;
  capture: TmuxSpawnCapture | null;
}): { ok: boolean; faults: string[] } {
  const faults: string[] = [];
  if (input.capture?.error) faults.push(`capture: ${input.capture.error}`);
  const { carriers, missing } = carriersFromCapture(input.owned, input.launchId, input.capture);
  for (const m of missing) faults.push(`${m.ids.instance_id}: pane not captured from the creating server`);
  for (const c of carriers) {
    try {
      writePaneIdentityCarrier(input.cwd, c);
    } catch (error) {
      faults.push(`${c.instance_id}: carrier not recorded (${error instanceof Error ? error.message : String(error)})`);
    }
  }
  for (const c of carriers) {
    const read = readPaneIdentityCarrier(input.cwd, c);
    if (!read.ok) {
      faults.push(`${c.instance_id}: ${read.reason}`);
      continue;
    }
    if (JSON.stringify(read.carrier) !== JSON.stringify(c)) faults.push(`${c.instance_id}: carrier on disk differs from this launch`);
    const peers = sharedPeersAgree(input.cwd, read.carrier);
    if (!peers.ok) faults.push(`${c.instance_id}: ${peers.reason}`);
  }
  return { ok: faults.length === 0, faults };
}


/**
 * A failed tmux launch: seal only on proof. Known pre-action (substrate_spawned
 * false) seals the owned lanes failed. Otherwise a confirmed, identity-verified
 * cleanup of the captured target seals the lanes whose pane it captured, and every
 * other owned lane is parked orphaned (with its carrier recorded when captured).
 */
export function settleFailedTmuxLaunch(input: {
  cwd: string;
  runId: string;
  owned: readonly OwnedTmuxLane[];
  launchId: string;
  capture: TmuxSpawnCapture | null;
  preAction: boolean;
  reason: string;
}): void {
  if (input.owned.length === 0) return;
  if (input.preAction) {
    reportTmuxSettlement(settleOwnedTmuxLanes(input.cwd, input.runId, input.owned, () => "seal_failed", input.reason), "no-pane");
    return;
  }
  const { carriers } = carriersFromCapture(input.owned, input.launchId, input.capture);
  const captured = new Set(carriers.map((c) => c.instance_id));
  const confirmedGone = input.capture?.cleanup?.confirmed_gone === true && input.capture.cleanup.identity_check === "verified";
  if (!confirmedGone) {
    for (const c of carriers) {
      try { writePaneIdentityCarrier(input.cwd, c); } catch { /* an existing or unwritable carrier stays as it is; the lane is parked below */ }
    }
  }
  reportTmuxSettlement(settleOwnedTmuxLanes(
    input.cwd, input.runId, input.owned,
    (o) => (confirmedGone && captured.has(o.ids.instance_id) ? "seal_failed" : "orphan"),
    input.reason,
  ));
}


/**
 * Collapse anything outside the safe path-segment class ([A-Za-z0-9_.-]) so a
 * canonical run-tree segment is never silently rejected by `taskCellPaths`. Plan
 * task-ids and specialist names are already slug-safe; this is defensive.
 */
export function safeSegment(s: string): string {
  return s.replace(/[^A-Za-z0-9_.-]/g, "_");
}


export function writeLaunchTeamResult(
  cwd: string,
  runId: string,
  teamPath: string,
  lanes: readonly TaskCellLaunchLane[],
): string {
  return writeTeamResult(cwd, runId, buildLaunchTeamResult(runId, teamPath, lanes));
}


export function buildLaunchTeamResult(
  runId: string,
  teamPath: string,
  lanes: readonly TaskCellLaunchLane[],
): ReturnType<typeof buildStationTaskCellResult> {
  const station = phaseFromTeamPath(teamPath) ?? "build";
  const planRef = path.join(GUILD_DIR_NAME, "runs", runId, "team-plan", `${station}.json`);
  return buildStationTaskCellResult(station, planRef, lanes);
}


/**
 * Resolve the run's minted binding nonce for descriptor writes (T3 F3, §5).
 *
 *  1. The orchestrator-exported hook envelope (GUILD_RUN_ID +
 *     GUILD_RUN_BINDING_REF), accepted ONLY when it names this exact run.
 *  2. The explicitly-addressed run's own minted record (schema-validated on
 *     load — a malformed record loads as null and is refused, F1).
 *  3. When THIS launcher minted a fresh standalone run-id (no --run-id), it is
 *     the run-starting actor: mint the binding before any write (F2).
 *
 * Returns null when a caller-supplied run has no verifiable binding — the
 * descriptor writers then fail closed (`binding_rejected`), never fail open.
 */
export function resolveLaunchBindingRef(cwd: string, runId: string): string | null {
  const envelope = readHookBindingEnvelope(process.env);
  if (envelope && envelope.run_id === runId) return envelope.binding_ref;
  const record = loadRunBinding({ root: cwd, run_id: runId });
  if (record) return record.binding_ref;
  return null;
}


/**
 * The explicit envelope for the orphan/seal writers. Undefined when no binding
 * resolves, so the writers refuse (binding_absent) instead of guessing one.
 */
export function launchBindingEnvelope(cwd: string, runId: string): { binding_ref: string } | undefined {
  const ref = resolveLaunchBindingRef(cwd, runId);
  return ref === null ? undefined : { binding_ref: ref };
}


export function reportOrphanParkFailure(where: string, ids: TaskCellInstanceIds, error: unknown): void {
  process.stderr.write(
    `[agent-team-launcher] ${where}: could not park ${ids.logical_task_id}/${ids.instance_id} orphaned: ` +
      `${error instanceof Error ? error.message : String(error)}\n`,
  );
}


/**
 * W1/W2: consume the lifecycle-owned identity. The launcher is a dispatch
 * consumer, never a run-starting actor: an explicit caller id wins, otherwise
 * GUILD_RUN_ID, else the newest active open run in the run view (no pointer
 * file is read). Both paths are strict and binding-backed before any dispatch
 * state can be created.
 */
export function resolveLifecycleRunId(cwd: string, callerRunId: string | null): string {
  let source = "--run-id";
  let candidate = callerRunId;
  if (!candidate) {
    const current = resolveCurrentRun(cwd, { runView: true });
    if (current === null) {
      throw new Error("lifecycle run id required: pass --run-id or start the Guild lifecycle (no active run found)");
    }
    source = current.source === "env" ? "GUILD_RUN_ID" : "the run view";
    candidate = current.run_id;
  }
  assertCanonicalRunId(candidate);
  if (!loadRunBinding({ root: cwd, run_id: candidate })) {
    throw new Error(
      `binding_rejected: lifecycle run id ${candidate} from ${source} has no minted run binding`,
    );
  }
  return candidate;
}


// ── Cross-host routing inputs (CH-1) ─────────────────────────────────────────
//
// Best-effort load of the guild.host_capability.v1 manifests the CR-1 router
// reads. Absent dir / unreadable files ⇒ empty list (single-host behavior).

export function loadHostManifests(cwd: string): RoutableHost[] {
  const dir = hostCapabilityCacheDir(cwd);
  let ids: string[];
  try {
    ids = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const out: RoutableHost[] = [];
  for (const id of ids) {
    try {
      const raw = fs.readFileSync(path.join(dir, id, "capability.json"), "utf8");
      const m = JSON.parse(raw) as RoutableHost;
      if (m && typeof m.host_id === "string") out.push(m);
    } catch {
      // skip a missing/unreadable manifest — the router excludes absent hosts.
    }
  }
  return out;
}


// ── defaults.cross_host config reader ─────────────────────────────────────────
//
// SECURITY: stores address/port/user only — NO secrets, NO passwords.
// Auth via ssh keys/agent. This mirrors read-guild-config.ts DefaultsBlock.cross_host.

interface CrossHostEndpointCfg {
  address: string;
  port?: number;
  user?: string;
  /** Remote login shell — wraps the spawn cmd so off-PATH brands (codex) resolve. */
  login_shell?: string;
}

interface CrossHostConfig {
  enabled: boolean;
  hosts: Record<string, CrossHostEndpointCfg>;
  /**
   * R-015: CR-3 level-4 Claude-only fallback (v2-cross-host-orchestration ADR CR-3).
   * Default true — matches host-router.ts RouteOptions.fallbackToClaude default.
   */
  fallback_to_claude: boolean;
  /**
   * R-018: Host capability manifest freshness TTL in seconds (ADR CR-5).
   * Default 3600 — matches host-router.ts DEFAULT_TTL_S.
   */
  capability_manifest_ttl_s: number;
}


/**
 * Read defaults.cross_host (+ defaults.capability_manifest_ttl_s) via the settings resolver.
 * Graceful on missing/parse errors — returns the built-in defaults.
 *
 * Inherits from workspace settings when the project is a child of a workspace
 * (the resolver's 5-layer chain applies). A child without its own cross_host config
 * will receive the workspace value via inheritance.
 *
 * Value guards (restores the old direct-reader's strict checks):
 *   - enabled: must be EXACTLY boolean true to activate cross-host; any other
 *     truthy value (string "yes", number 1, etc.) is treated as false.
 *     This matches the old `ch.enabled === true` guard.
 *   - hosts: must be a plain object; any non-object value falls back to {}.
 *     This matches the old `typeof ch.hosts === "object" && ch.hosts !== null` guard.
 *   - fallback_to_claude (R-015): bool; defaults to true (preserves CR-3 behavior).
 *   - capability_manifest_ttl_s (R-018): positive number; defaults to 3600 (1 hour, CR-5).
 */
export function loadCrossHostConfig(cwd: string): CrossHostConfig {
  try {
    const { config } = resolveSettings({ cwd });
    const ch = config.defaults.cross_host;
    // R-018: capability_manifest_ttl_s lives under defaults.*, not under cross_host.
    const rawTtl = config.defaults.capability_manifest_ttl_s;
    return {
      enabled: ch?.enabled === true,
      hosts: isPlainObject(ch?.hosts)
        ? (ch.hosts as Record<string, CrossHostEndpointCfg>)
        : {},
      // R-015: fallback_to_claude — must be EXACTLY false to disable; default true.
      fallback_to_claude: ch?.["fallback_to_claude"] === false ? false : true,
      // R-018: manifest TTL — must be a positive number; default 3600.
      capability_manifest_ttl_s:
        typeof rawTtl === "number" && rawTtl > 0 ? rawTtl : 3600,
    };
  } catch {
    return { enabled: false, hosts: {}, fallback_to_claude: true, capability_manifest_ttl_s: 3600 };
  }
}


// `defaults.cross_host.enabled` is the canonical settings.json key.
// GUILD_CROSS_HOST_ENABLED env mirrors it with higher precedence when explicitly set.
export function crossHostEnabled(env: NodeJS.ProcessEnv, cwd: string): boolean {
  const v = (env["GUILD_CROSS_HOST_ENABLED"] ?? "").trim().toLowerCase();
  // Explicit env wins in both directions (set to 1 or 0).
  if (v === "1" || v === "true" || v === "yes" || v === "on") return true;
  if (v === "0" || v === "false" || v === "no" || v === "off") return false;
  // Env not set → fall through to settings.json defaults.cross_host.enabled.
  return loadCrossHostConfig(cwd).enabled;
}


// ── R-009: statusline env gate ────────────────────────────────────────────────
//
// Reads `statusline` from the resolved settings and exports GUILD_STATUSLINE=1
// into the launcher's process env so paneCommand() (team-backend.ts) propagates
// it into every specialist pane. Only acts when the env var is not already set;
// a pre-existing GUILD_STATUSLINE=1 (user-exported in shell before starting
// Claude Code) is preserved as-is. Failure to read settings is non-fatal.
export function applyStatuslineEnv(cwd: string): void {
  if (process.env["GUILD_STATUSLINE"] === "1") return;
  try {
    const { config } = resolveSettings({ cwd });
    // R-009: config.statusline is wired in ResolvedConfig + DEFAULTS by tooling-engineer.
    if (config.statusline === true) {
      process.env["GUILD_STATUSLINE"] = "1";
    }
  } catch {
    // Non-fatal: missing settings.json or resolver error → leave env unset.
  }
}


// ── D5 dispatch ladder ─────────────────────────────────────────────────────
//
// The ladder itself (D5, v2x-command-surface-dispatch-and-internalization.md) is
// NOT decided here. MH-04 moved it behind `selectExecutionSubstrate` in the
// versioned execution port, because a generic launcher may not own substrate,
// lifecycle, or gate policy (runtime-boundary contract BR-04 / MHRC-MOD-003).
//
// What stays here is the launcher's legitimate half: reading host FACTS
// (`$TMUX`, tmux availability, the host's independent-agent signal) and printing
// whatever the port decided. The facts are read LAZILY, through the probe below,
// so the port performs exactly the probes the shipped ladder performed — an
// explicit `--agent-mode` pin still spawns no `tmux -V` subprocess.

export type AgentModeExplicit = "team" | "agent" | "subagent" | "auto";

export interface ResolvedMode {
  mode: ExecutionDispatchMode;
  reason: string;
  /**
   * W4: the transport the selection named ("cmux" | "tmux" | "in-process" |
   * null). Carried so the launcher can hand a cmux-selected team back to the
   * lead (visible cmux surfaces) instead of disguising it as a tmux launch.
   */
  transport: string | null;
}


/**
 * Returns true when the host signals it supports independent (non-tmux) agents.
 * Signaled via GUILD_INDEPENDENT_AGENTS_SUPPORTED env var. When absent, falls
 * back to GUILD_HOST: claude|auto is assumed to support them; codex currently
 * does not. This env probe is intentionally cheap — no subprocess spawn.
 */
function hostSupportsIndependentAgents(): boolean {
  const explicit = process.env["GUILD_INDEPENDENT_AGENTS_SUPPORTED"];
  if (explicit !== undefined) {
    const s = explicit.trim().toLowerCase();
    return !(s === "0" || s === "false" || s === "no" || s === "off");
  }
  // Default: assume claude (the expected host) supports independent agents.
  // W4 D1: registry bridge — exact isClaudeCli() replaces `=== "claude"` literal.
  // "auto" still maps to true (unset host defaults to Claude behavior).
  const host = (process.env["GUILD_HOST"] ?? "auto").toLowerCase();
  return isClaudeCli(host as HostKind) || host === "auto";
}


/**
 * The launcher's host-fact probe. Every member is a FACT read, not a decision:
 * am I inside a multiplexer, is one installed, does this host signal independent
 * agents. The port calls only the ones its ladder needs.
 */
export const executionCapabilityProbe: ExecutionCapabilityProbe = {
  // W4: the cmux workspace fact — rung 0 of `team` in the ladder, checked
  // before any tmux probe. A cheap env read, no subprocess.
  insideCmuxWorkspace: () => (process.env["CMUX_WORKSPACE_ID"] ?? "").trim().length > 0,
  insideMultiplexer: () => !!process.env["TMUX"],
  multiplexerAvailable: () => probeTmuxAvailable(),
  independentAgents: () => hostSupportsIndependentAgents(),
};


// ── MH-04 transport wiring — the launcher's ONLY substrate construction site ──
//
// BF-2: no dispatch path below constructs or drives a backend. Each rung asks
// this seam for the bounded transport PORT its substrate is behind, hands it to
// the versioned runtime, resolves it through `transportFor()`, and executes
// through the resolved port. The functions here exist solely to inject a shipped
// substrate into a bounded adapter — they perform no dispatch themselves.

/** The in-process (Agent-tool) substrate, behind the versioned dispatch port. */
export function inProcessTransportPort(): ExecutionTransportPort {
  return new TeamDispatchExecutionTransport({
    transport_id: "in-process",
    backend: new InProcessTeamBackend(),
    supports_definition_injection: true,
  });
}
