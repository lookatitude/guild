import { describe, it, expect, mock, spyOn, jest } from "bun:test";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import * as fsNamespace from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { captureMigrationRunBaseline, createMigrationBoundary, createMigrationObservation, profileBaselineFromMigrationRunBaseline, recordMigrationSubstantiveTaskOperation, sealMigrationObservationRun, verifySubstantiveMigrationObservation, writeMigrationBoundary, writeMigrationObservation } from "./migration-evidence";
import { MIGRATION_RESTART_HISTORY_RELPATH, MIGRATION_TRANSITION_RELPATH, MIGRATION_WINDOW_RELPATH, evaluateMigrationAdvance, readMigrationWindow, recordMigrationRelease, recoverMigrationTransition, restartMigrationWindow, startMigrationWindow, validateMigrationRestartRecord, validateMigrationWindow, writeMigrationWindow } from "./migration-window";
import { readCompatibilityAsset } from "./compatibility-loader";
import { baselineBinding, emitCapabilityProfile, snapshotTreeHashes } from "../../../../scripts/lib/capability/profile-emit";
import { FEATURE_GATE_RELPATH, readFeatureGateRegistry } from "../../../../scripts/lib/capability/strangler-control";
import { appendReceipt, makeReceiptInput, scanReceiptJournal, sealReceiptRecord } from "../../telemetry";
import { CAPABILITY_RUN_START_SNAPSHOT_SCHEMA, capabilityRunStartIdentityHash } from "../../lifecycle";
import { closeRunBinding, loadRunBinding, mintRunBinding } from "../../lifecycle";
import { buildSessionContext, writeSessionContext } from "../../lifecycle";
import { buildTaskAssignmentV2, taskCellPaths } from "../../state";

let mockGhFailure = false;
let mockGhFailureMessage = "planted attestation refusal";
let mockGhSourceDigest = "";
// A copy taken BEFORE the mock: mock.module patches the live module namespace.
const actualChildProcess = { ...(require("node:child_process") as typeof import("node:child_process")) };
mock.module("node:child_process", () => {
  const actual = actualChildProcess;
  return {
    ...actual,
    execFileSync: mock((file: string, args: readonly string[], options: unknown) => {
      if (file !== "gh") return actual.execFileSync(file, args as string[], options as never);
      if (mockGhFailure) throw new Error(mockGhFailureMessage);
      if (args[0] === "api") return `HTTP/2.0 200 OK\ndate: Fri, 21 Aug 2026 09:00:00 GMT\n\n${JSON.stringify({ head_sha: mockGhSourceDigest, head_branch: "next", event: "push", status: "completed", conclusion: "success" })}`;
      const sourceIndex = args.indexOf("--source-digest");
      mockGhSourceDigest = sourceIndex >= 0 ? args[sourceIndex + 1] : "";
      return JSON.stringify([{ verificationResult: { statement: { predicateType: "https://slsa.dev/provenance/v1" } } }]);
    }),
  };
});

const git = (root: string, ...args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();

function boundaryFixture(version: string, pushedAt: number) {
  const root = mkdtempSync(join(tmpdir(), "guild-window-boundary-repo-"));
  const eventPath = join(root, "push.json");
  git(root, "init", "-q", "-b", "next");
  git(root, "config", "user.name", "Guild Test");
  git(root, "config", "user.email", "guild@example.invalid");
  mkdirSync(join(root, ".claude-plugin"), { recursive: true });
  mkdirSync(join(root, ".codex-plugin"), { recursive: true });
  mkdirSync(join(root, "hooks/dist"), { recursive: true });
  const claudeManifest = `${JSON.stringify({ name: "guild", version })}\n`;
  const codexManifest = `${JSON.stringify({ name: "guild", version, host: "codex" })}\n`;
  writeFileSync(join(root, ".claude-plugin/plugin.json"), claudeManifest);
  writeFileSync(join(root, ".codex-plugin/plugin.json"), codexManifest);
  writeFileSync(join(root, "payload.txt"), `${version}\n`);
  writeFileSync(join(root, "hooks/dist/pre-tool-use.js"), "// runtime producer\n");
  git(root, "add", ".claude-plugin/plugin.json", ".codex-plugin/plugin.json", "hooks/dist/pre-tool-use.js", "payload.txt");
  git(root, "commit", "-qm", version);
  const commit = git(root, "rev-parse", "HEAD");
  git(root, "update-ref", "refs/remotes/origin/next", commit);
  writeFileSync(eventPath, `${JSON.stringify({ ref: "refs/heads/next", after: commit, repository: { full_name: "lookatitude/guild", pushed_at: pushedAt }, head_commit: { id: commit, timestamp: new Date((pushedAt - 60) * 1000).toISOString() } })}\n`);
  const claudePackageRoot = join(root, "runtime-packages", "claude-code");
  const codexPackageRoot = join(root, "runtime-packages", "codex");
  const assetPath = "templates/specialists/researcher.md";
  mkdirSync(dirname(join(claudePackageRoot, assetPath)), { recursive: true });
  mkdirSync(join(claudePackageRoot, "hooks/dist"), { recursive: true });
  mkdirSync(join(claudePackageRoot, ".claude-plugin"), { recursive: true });
  mkdirSync(join(codexPackageRoot, ".codex-plugin"), { recursive: true });
  mkdirSync(join(codexPackageRoot, "hooks/dist"), { recursive: true });
  writeFileSync(join(claudePackageRoot, assetPath), "# researcher\n");
  writeFileSync(join(claudePackageRoot, "hooks/dist/pre-tool-use.js"), "// runtime producer\n");
  writeFileSync(join(claudePackageRoot, ".claude-plugin/plugin.json"), claudeManifest);
  writeFileSync(join(codexPackageRoot, ".codex-plugin/plugin.json"), codexManifest);
  writeFileSync(join(codexPackageRoot, "hooks/dist/pre-tool-use.js"), "// runtime producer\n");
  const boundary = createMigrationBoundary({ pluginRoot: root, claudePackageRoot, codexPackageRoot, eventPath, repository: "lookatitude/guild", runId: String(pushedAt), runAttempt: 1 });
  return { root, claudePackageRoot, codexPackageRoot, boundary, boundaryPath: writeMigrationBoundary(join(root, "boundaries"), boundary) };
}

function projectSourceCommit(projectRoot: string): string {
  if (!existsSync(join(projectRoot, ".git"))) {
    git(projectRoot, "init", "-q");
    git(projectRoot, "config", "user.name", "Guild Test");
    git(projectRoot, "config", "user.email", "guild@example.invalid");
    git(projectRoot, "commit", "--allow-empty", "-qm", "project evidence baseline");
    return git(projectRoot, "rev-parse", "HEAD");
  }
  return git(projectRoot, "rev-parse", "HEAD");
}

function writeRunState(
  projectRoot: string,
  runId: string,
  startedAt: string,
  status: "open" | "closed",
  closedAt?: string,
  options: { readonly touchedTasks?: readonly string[]; readonly manifestExtra?: string; readonly traceExtra?: readonly unknown[] } = {},
): void {
  const runRoot = join(projectRoot, ".guild", "runs", runId);
  const snapshotPath = join(runRoot, "capability", "run-start-snapshot.json");
  mkdirSync(dirname(snapshotPath), { recursive: true });
  if (!loadRunBinding({ root: projectRoot, run_id: runId })) {
    mintRunBinding({ root: projectRoot, run_id: runId });
  }
  if (!existsSync(snapshotPath)) {
    const hashes = snapshotTreeHashes(projectRoot);
    const boundRoot = baselineBinding(projectRoot);
    if (!hashes || !boundRoot) throw new Error("fixture could not capture run-start capability trees");
    writeFileSync(snapshotPath, `${JSON.stringify({
      schema_version: "guild.capability_run_start_snapshot.v1",
      run_id: runId,
      run_started_at: startedAt,
      captured_at: startedAt,
      ...hashes,
      bound_root: boundRoot,
      bound_run_id: runId,
    }, null, 2)}\n`);
  }
  const snapshotHash = createHash("sha256").update(readFileSync(snapshotPath)).digest("hex");
  writeFileSync(join(runRoot, "run.yaml"), `schema_version: guild.run.v1\nrun_id: ${runId}\ncwd: ${projectRoot}\nworkspace:\n  root: ${projectRoot}\nstarted_at: ${startedAt}\ncapability_start_snapshot_ref:\n  path: capability/run-start-snapshot.json\n  sha256: ${snapshotHash}\n${options.manifestExtra ?? ""}status: ${status}\n`);
  const journal = join(runRoot, "receipts", "journal.jsonl");
  const checkpoint = join(runRoot, "receipts", "checkpoint.json");
  const startOperation = `capability-start-snapshot:${runId}`;
  if (status === "open" && !scanReceiptJournal(journal).records.some((record) => record.operation_id === startOperation)) {
    const identity = capabilityRunStartIdentityHash(runId, startedAt, snapshotHash);
    const appended = appendReceipt({ journal, checkpoint }, makeReceiptInput({
      run_id: runId, operation_id: startOperation, correlation_id: startOperation,
      event_id: `${startOperation}:${snapshotHash.slice(0, 12)}`, causation_id: null, scenario_id: "PCL-09",
      event_name: "receipt.append", outcome_type: "guild.capability_outcome.v1", disposition: "succeeded",
      observation_state: "checked_clean", input_hash: identity, output_hash: `sha256:${snapshotHash}`,
      terminal: false, recorded_at: startedAt, observed_at: startedAt,
      versions: { host_id: "guild-lifecycle", host_version: "unknown", runtime_version: CAPABILITY_RUN_START_SNAPSHOT_SCHEMA, source_version: identity, contract_version: "guild.observability.v1" },
      affected_event_range: null,
    }));
    if (!appended.durable || appended.sequence !== 1) throw new Error("fixture could not append lifecycle start receipt");
  }
  if (status === "closed") {
    if (!closedAt) throw new Error("fixture close requires closedAt");
    const event = { schema_version: "guild.trace_event.v1", event_id: `evt-${runId}`, event_name: "run_closed", run_id: runId, at: closedAt };
    mkdirSync(join(runRoot, "logs"), { recursive: true });
    writeFileSync(join(runRoot, "logs", "v1.4-events.jsonl"), `${[...(options.traceExtra ?? []), event].map((entry) => JSON.stringify(entry)).join("\n")}\n`);
    writeFileSync(join(runRoot, "provenance.json"), `${JSON.stringify({
      schema_version: "guild.provenance.v1",
      run_id: runId,
      started_at: startedAt,
      closed_at: closedAt,
      status: "closed",
      terminal_trace_event: { event_id: `evt-${runId}`, event_name: "run_closed", at: closedAt, log_ref: `.guild/runs/${runId}/logs/v1.4-events.jsonl` },
      touched: { tasks: [...(options.touchedTasks ?? [])], agents: [], skills: [], decisions: [], features: [], files: [], runs: [] },
      artifacts: { capability_profile: `.guild/runs/${runId}/capability/profile.json` },
    }, null, 2)}\n`);
    closeRunBinding({ root: projectRoot, run_id: runId });
  }
}

type TaskCellFixtureVariant = "done" | "blocked-handoff" | "duplicate-handoff" | "noncanonical-receipt" | "early-termination" | "early-authorization" | "foreign-specialist" | "stale-receipt" | "private-path" | "pii" | "reaped" | "orphaned-unreaped";

function writeAcceptedTaskCell(projectRoot: string, runId: string, taskId: string, specialistId: string, completedAt: string, pointerReceipt = true, variant: TaskCellFixtureVariant = "done"): void {
  const instanceId = `${taskId}.a1.i-fixture`;
  const paths = taskCellPaths({ run_id: runId, logical_task_id: taskId, attempt: 1, instance_id: instanceId });
  const assignment = buildTaskAssignmentV2({
    run_id: runId,
    cell_id: `cell-${taskId}`,
    goal_id: "goal-migration-observation",
    phase_id: "build",
    step_id: taskId,
    team_id: "migration-observation",
    logical_task_id: taskId,
    task_run_id: `${taskId}.tr1`,
    attempt: 1,
    attempt_id: `${taskId}.att1`,
    previous_attempt_id: null,
    retry_reason: null,
    instance_id: instanceId,
    team_lead_instance_id: null,
    lead_binding_id: "lead-binding-migration-observation",
    worker_role: specialistId,
    specialist_type_id: specialistId,
    specialist_type_version: "1",
    specialist_type_hash: "a".repeat(64),
    specialist_profile_id: specialistId,
    specialist_profile_hash: "b".repeat(64),
    context_bundle_id: `.guild/context/${runId}/${specialistId}-${taskId}.md`,
    context_bundle_hash: `sha256:${"c".repeat(64)}`,
    host_id: "claude-code-cli",
    adapter_id: "claude-code-cli@1",
    host_capabilities_hash: `sha256:${"d".repeat(64)}`,
    objective: variant === "private-path"
      ? `complete ${taskId} from /Users/alice/Projects/demo/src/input.ts`
      : variant === "pii"
        ? `contact alice@example.com about account acct_12345 for ${taskId}`
        : `complete ${taskId}`,
    non_goals: [],
    scope_paths: [],
    output_schema: "guild.handoff_receipt.v1",
    acceptance_tests: [],
    dependencies: [],
    projection: { tools: ["Read"], permissions: [], recorded_losses: [] },
    autonomy_policy: "supervised",
    budgets: { tokens: null, wall_clock_ms: null, cost_usd: null },
    deadline: null,
    written_at: completedAt,
  });
  const attempt = {
    schema_version: "guild.task_attempt.v1",
    run_id: runId,
    cell_id: assignment.cell_id,
    logical_task_id: taskId,
    task_run_id: assignment.task_run_id,
    attempt: 1,
    attempt_id: assignment.attempt_id,
    previous_attempt_id: null,
    retry_reason: null,
    instance_id: instanceId,
    created_at: completedAt,
    terminal_state: "terminated",
    terminal_reason: variant === "reaped" ? "reaper: pane already gone" : "accepted",
    terminated_at: variant === "early-termination" ? new Date(Date.parse(completedAt) - 1_000).toISOString() : completedAt,
    immutable: true,
    orphaned: variant === "reaped" || variant === "orphaned-unreaped",
    reap_attempts: variant === "reaped" ? 1 : 0,
  };
  const receiptSpecialist = variant === "foreign-specialist" ? "seo" : specialistId;
  const receiptGeneratedAt = variant === "stale-receipt"
    ? new Date(Date.parse(completedAt) - 1_000).toISOString()
    : completedAt;
  const handoffReceiptPath = paths.receipt_path;
  const envelope = {
    schema_version: "guild.handoff.v2",
    task_id: taskId,
    tier: "mid",
    status: variant === "blocked-handoff" ? "blocked" : "done",
    summary: variant === "private-path" ? `completed /Users/alice/Projects/demo/src/output.ts for ${taskId}` : `completed ${taskId}`,
    artifacts: [],
    issues: [],
  };
  const handoffReceipt = [
    "---",
    "schema_version: guild.handoff_receipt.v1",
    "ids:",
    "  initiative_id: null",
    `  run_id: ${runId}`,
    `  task_id: ${taskId}`,
    `  task_run_id: ${assignment.task_run_id}`,
    `specialist: ${receiptSpecialist}`,
    "host:",
    `  selected: ${assignment.host_id}`,
    "  degraded: false",
    "  native_ref: null",
    "  independence: strong",
    "scope:",
    `  objective: ${JSON.stringify(assignment.objective)}`,
    `  in_scope: ${JSON.stringify(assignment.scope_paths)}`,
    "  out_of_scope_touched: []",
    `status: ${variant === "blocked-handoff" ? "blocked" : "completed"}`,
    "changed_files: []",
    "evidence: []",
    "assumptions: []",
    "open_risks: []",
    "followups: []",
    `produced_at: ${receiptGeneratedAt}`,
    "---",
    "",
    ...(variant === "noncanonical-receipt" ? [] : [
      "## changed_files", "- none", "",
      "## opens_for", "- lead", "",
      "## assumptions", "- none", "",
      "## evidence", "- accepted fixture", "",
      "## followups", "- none", "",
    ]),
    "```guild.handoff.v2",
    JSON.stringify(envelope),
    "```",
    ...(variant === "duplicate-handoff" ? ["", "```guild.handoff.v2", JSON.stringify({ ...envelope, status: "blocked", summary: `conflicting ${taskId}` }), "```"] : []),
    "",
  ].join("\n");
  const receiptId = `handoff-sha256:${createHash("sha256").update(handoffReceipt).digest("hex")}`;
  const handoff = pointerReceipt ? {
    receipt_id: receiptId,
    receipt_path: handoffReceiptPath,
    schema_valid: true,
    claimed_changed_files: [],
    acceptance_tests_passed: [],
    submitted_at: completedAt,
  } : {
    schema_version: "guild.handoff_receipt.v1",
    run_id: runId,
    task_id: taskId,
    instance_id: instanceId,
    worker_role: specialistId,
    status: "done",
    changed_files: [],
    opens_for: {},
    assumptions: [],
    evidence: ["production-shaped accepted task cell"],
    followups: [],
  };
  const validation = {
    schema_version: "guild.handoff_validation.v1",
    validation_result_id: `validation-${assignment.attempt_id}`,
    run_id: runId,
    cell_id: assignment.cell_id,
    logical_task_id: taskId,
    task_run_id: assignment.task_run_id,
    attempt: 1,
    instance_id: instanceId,
    assignment_id: `${assignment.task_run_id}:1:${instanceId}`,
    receipt_id: receiptId,
    schema_valid: true,
    scope_valid: true,
    tests_passed: true,
    out_of_scope_files: [],
    failed_acceptance_tests: [],
    result: "passed",
    reason: null,
    validated_at: completedAt,
  };
  const acceptance = {
    schema_version: "guild.handoff_acceptance.v1",
    run_id: runId,
    cell_id: assignment.cell_id,
    logical_task_id: taskId,
    task_run_id: assignment.task_run_id,
    attempt: 1,
    instance_id: instanceId,
    assignment_id: `${assignment.task_run_id}:1:${instanceId}`,
    receipt_id: receiptId,
    validation_result_id: validation.validation_result_id,
    acceptance_policy_version: "1.0.0",
    authorities_required: ["deterministic_floor", "team_lead"],
    authorities_observed: [
      { authority: "deterministic_floor", decision: "accepted", at: completedAt, reason: null },
      { authority: "team_lead", decision: "accepted", at: completedAt, reason: null },
    ],
    reviewer_cell_id: null,
    downstream_release_at: completedAt,
    termination_authorized_at: variant === "early-authorization" ? new Date(Date.parse(completedAt) - 1_000).toISOString() : completedAt,
  };
  if (pointerReceipt) {
    const receiptTarget = join(projectRoot, handoffReceiptPath);
    mkdirSync(dirname(receiptTarget), { recursive: true });
    writeFileSync(receiptTarget, handoffReceipt);
  }
  for (const [relativePath, value] of [[paths.assignment_path, assignment], [paths.handoff_path, handoff], [paths.validation_path, validation], [paths.attempt_path, attempt], [paths.acceptance_path, acceptance]] as const) {
    const target = join(projectRoot, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`);
  }
}

function observationFixture(projectRoot: string, fixture: ReturnType<typeof boundaryFixture>, runId: string, synthetic = false, mode: "observe" | "shadow" = "observe", generatedAt?: string, sourceCommit: string | null = projectSourceCommit(projectRoot), tamperRuntimeBinding?: "host" | "tree", timing: { baselineAt?: string; receiptAt?: string; taskCompletedAt?: string; closeAt?: string; removeBaseline?: boolean; removeBaselineReceipt?: boolean; leaveRunOpen?: boolean; omitTerminalSeal?: boolean; omitProvenance?: boolean; omitTerminalTrace?: boolean; tamperTerminalTrace?: boolean; corruptProfileAfterSeal?: boolean; mutateAfterProfile?: boolean; mutateAfterSeal?: boolean; tamperSessionAfterSeal?: boolean; unresolvedIdentity?: boolean; compatibilityOnly?: boolean; omitSubstantiveOperation?: boolean; corruptCheckpointBeforeSubstantive?: boolean; detachedCompatibility?: boolean; taskCellChain?: "missing-handoff" | "missing-receipt" | "failed-validation" | "direct-handoff" | "blocked-handoff" | "duplicate-handoff" | "noncanonical-receipt" | "early-termination" | "early-authorization" | "foreign-specialist" | "stale-receipt" | "reaped" | "orphaned-unreaped"; taskPrivatePath?: boolean; taskPii?: boolean; plantedCredential?: boolean; plantedEntropy?: boolean; noisyTrace?: boolean } = {}) {
  const pluginRoot = fixture.claudePackageRoot;
  const assetPath = "templates/specialists/researcher.md";
  const assetBytes = Buffer.from("# researcher\n");
  const profileAt = generatedAt ?? fixture.boundary.merged_at;
  const receiptAt = timing.receiptAt ?? new Date(Date.parse(profileAt) - 1_000).toISOString();
  const baselineAt = timing.baselineAt ?? new Date(Date.parse(profileAt) - 2_000).toISOString();
  const runStartedAt = new Date(Date.parse(baselineAt) - 1_000).toISOString();
  const taskId = `task-${runId}`;
  const manifestExtra = `${timing.plantedCredential ? "operator_note: api_key=sk-abcdefghijklmnop\n" : ""}${timing.plantedEntropy ? `arbitrary_entropy: ${"f".repeat(64)}\n` : ""}`;
  writeRunState(projectRoot, runId, runStartedAt, "open", undefined, { manifestExtra });
  const binding = loadRunBinding({ root: projectRoot, run_id: runId })!;
  writeSessionContext(projectRoot, buildSessionContext({
    run_id: runId,
    started_at: runStartedAt,
    native_adapter: timing.unresolvedIdentity ? null : {
      family: "claude",
      surface: "cli",
      adapter_id: "claude-code-cli",
      adapter_version: fixture.boundary.release,
      evidence: "test-owned native adapter identity",
    },
    run_binding: { binding_ref: binding.binding_ref, state: "open" },
  }));
  jest.useFakeTimers({ now: new Date(baselineAt) });
  let baseline;
  try { baseline = captureMigrationRunBaseline({ projectRoot, runId }); }
  finally { jest.useRealTimers(); }
  if (timing.removeBaselineReceipt) {
    rmSync(join(projectRoot, ".guild", "runs", runId, "receipts", "journal.jsonl"), { force: true });
    rmSync(join(projectRoot, ".guild", "runs", runId, "receipts", "checkpoint.json"), { force: true });
  }
  jest.useFakeTimers({ now: new Date(receiptAt) });
  let loaded;
  try {
    loaded = readCompatibilityAsset({
      pluginRoot, runtimeHost: "claude-code-cli", projectRoot,
      entry: { kind: "shipped_template", id: "researcher", path: assetPath, content_hash: createHash("sha256").update(assetBytes).digest("hex"), deprecation: "deprecated", deprecated_by: "cap-loc-D03" },
      mode, intent: mode === "shadow" ? "shadow_compare" : "dispatch", synthetic, specialistId: "researcher", runId,
      bindingRef: binding.binding_ref,
      operationId: timing.detachedCompatibility ? `task-cell-identity-other-task-researcher` : `task-cell-identity-${taskId}-researcher`,
    });
  } finally { jest.useRealTimers(); }
  expect(loaded.status).toBe("loaded");
  if (tamperRuntimeBinding) {
    const journalPath = join(projectRoot, ".guild", "runs", runId, "receipts", "journal.jsonl");
    const records = readFileSync(journalPath, "utf8").trim().split("\n").map((line) => JSON.parse(line));
    const recordIndex = records.findIndex((entry) => String(entry.operation_id).startsWith("compatibility-read:"));
    expect(recordIndex).toBeGreaterThanOrEqual(0);
    const record = records[recordIndex];
    record.versions[tamperRuntimeBinding === "host" ? "host_id" : "source_version"] = tamperRuntimeBinding === "host" ? "codex-cli" : `sha256:${"0".repeat(64)}`;
    const { record_hash: _recordHash, schema_version: _schemaVersion, ...body } = record;
    records[recordIndex] = sealReceiptRecord(body);
    writeFileSync(journalPath, `${records.map((entry) => JSON.stringify(entry)).join("\n")}\n`);
  }
  const emitted = emitCapabilityProfile({
    projectRoot, runId, projectId: "fx-project", generatedAt: profileAt, sourceCommit, resolverMode: mode,
    facts: { domains: [], boundaries: [], repeated_methods: [], coverage: { covered: [], uncovered: [], unmatched_roles: [] }, candidates: [] },
    baselineHashes: profileBaselineFromMigrationRunBaseline(baseline),
  });
  expect(emitted.status).toBe("emitted");
  if (timing.mutateAfterProfile) {
    mkdirSync(join(projectRoot, ".guild", "agents"), { recursive: true });
    writeFileSync(join(projectRoot, ".guild", "agents", `${runId}.late.md`), "late mutation\n");
  }
  if (!timing.leaveRunOpen && !timing.omitTerminalSeal) {
    const closedAt = timing.closeAt ?? new Date(Date.parse(profileAt) + 1_000).toISOString();
    const fixtureVariant: TaskCellFixtureVariant = timing.taskPrivatePath
      ? "private-path"
      : timing.taskPii
        ? "pii"
      : (["blocked-handoff", "duplicate-handoff", "noncanonical-receipt", "early-termination", "early-authorization", "foreign-specialist", "stale-receipt", "reaped", "orphaned-unreaped"] as const).includes(timing.taskCellChain as never)
        ? timing.taskCellChain as TaskCellFixtureVariant
        : "done";
    if (!timing.compatibilityOnly) writeAcceptedTaskCell(projectRoot, runId, taskId, "researcher", timing.taskCompletedAt ?? profileAt, timing.taskCellChain !== "direct-handoff", fixtureVariant);
    if (timing.taskCellChain === "missing-handoff") {
      const paths = taskCellPaths({ run_id: runId, logical_task_id: taskId, attempt: 1, instance_id: `${taskId}.a1.i-fixture` });
      rmSync(join(projectRoot, paths.handoff_path), { force: true });
    }
    if (timing.taskCellChain === "missing-receipt") {
      const paths = taskCellPaths({ run_id: runId, logical_task_id: taskId, attempt: 1, instance_id: `${taskId}.a1.i-fixture` });
      rmSync(join(projectRoot, paths.receipt_path), { force: true });
    }
    if (timing.taskCellChain === "failed-validation") {
      const paths = taskCellPaths({ run_id: runId, logical_task_id: taskId, attempt: 1, instance_id: `${taskId}.a1.i-fixture` });
      const validationPath = join(projectRoot, paths.validation_path);
      const validation = JSON.parse(readFileSync(validationPath, "utf8"));
      validation.result = "failed";
      validation.tests_passed = false;
      validation.failed_acceptance_tests = ["planted failure"];
      validation.reason = "planted failure";
      writeFileSync(validationPath, `${JSON.stringify(validation, null, 2)}\n`);
    }
    if (!timing.compatibilityOnly && !timing.omitSubstantiveOperation) {
      const taskCompletedAt = timing.taskCompletedAt ?? profileAt;
      const recordedAt = new Date(Math.max(Date.parse(profileAt), Date.parse(taskCompletedAt)) + 1).toISOString();
      if (timing.corruptCheckpointBeforeSubstantive) {
        writeFileSync(join(projectRoot, ".guild", "runs", runId, "receipts", "checkpoint.json"), "{}\n");
      }
      jest.useFakeTimers({ now: new Date(recordedAt) });
      try { recordMigrationSubstantiveTaskOperation({ projectRoot, runId, taskId }); }
      finally { jest.useRealTimers(); }
    }
    writeRunState(projectRoot, runId, runStartedAt, "closed", closedAt, {
      manifestExtra,
      touchedTasks: [taskId],
      traceExtra: timing.noisyTrace ? [{
        schema_version: "guild.trace.analysis.v2",
        event_class: "tool_call_finished",
        run_id: runId,
        result_excerpt_redacted: `normal receipt hash ${"f".repeat(64)} must not enter the public close projection`,
      }] : [],
    });
    if (timing.omitProvenance) rmSync(join(projectRoot, ".guild", "runs", runId, "provenance.json"), { force: true });
    const terminalLog = join(projectRoot, ".guild", "runs", runId, "logs", "v1.4-events.jsonl");
    if (timing.omitTerminalTrace) rmSync(terminalLog, { force: true });
    if (timing.tamperTerminalTrace) writeFileSync(terminalLog, `${JSON.stringify({ schema_version: "guild.trace_event.v1", event_id: `evt-${runId}`, event_name: "run_closed", run_id: runId, at: new Date(Date.parse(closedAt) + 1_000).toISOString() })}\n`);
    jest.useFakeTimers({ now: new Date(Math.max(Date.parse(profileAt), Date.parse(closedAt)) + 1_000) });
    try { sealMigrationObservationRun({ projectRoot, runId }); }
    finally { jest.useRealTimers(); }
  }
  if (timing.mutateAfterSeal) {
    mkdirSync(join(projectRoot, ".guild", "agents"), { recursive: true });
    writeFileSync(join(projectRoot, ".guild", "agents", `${runId}.after-seal.md`), "post-seal mutation\n");
  }
  if (timing.tamperSessionAfterSeal) {
    const sessionPath = join(projectRoot, ".guild", "runs", runId, "session-context.json");
    const session = JSON.parse(readFileSync(sessionPath, "utf8"));
    session.host.adapter_id = "forged-after-close";
    writeFileSync(sessionPath, `${JSON.stringify(session, null, 2)}\n`);
  }
  if (!timing.leaveRunOpen && timing.omitTerminalSeal) writeRunState(projectRoot, runId, runStartedAt, "closed", new Date(Date.parse(profileAt) + 1_000).toISOString(), {
    manifestExtra,
    touchedTasks: [`task-${runId}`],
  });
  if (timing.corruptProfileAfterSeal) writeFileSync(join(projectRoot, ".guild", "runs", runId, "capability", "profile.json"), "{broken\n");
  if (timing.removeBaseline) rmSync(join(projectRoot, ".guild", "runs", runId, "capability", "run-start-baseline.json"));
  const observation = createMigrationObservation({ pluginRoot, runtimeHost: "claude-code-cli", projectRoot, boundaryPath: fixture.boundaryPath, projectId: "fx-project", mode, runIds: [runId] });
  const observationPath = writeMigrationObservation(join(fixture.root, "observations", runId), observation);
  return { observation, observationPath };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function asLegacyObservation(observation: ReturnType<typeof observationFixture>["observation"]) {
  const body = {
    ...observation,
    schema_version: "guild.capability_migration_observation.v1",
    runs: observation.runs.map(({ run_manifest: _runManifest, provenance: _provenance, source_provenance_sha256: _sourceProvenanceSha256, source_session_context_sha256: _sourceSessionContextSha256, terminal_trace_log: _terminalTraceLog, start_snapshot: _startSnapshot, baseline: _baseline, session_context: _sessionContext, substantive_operations: _substantiveOperations, substantive_evidence: _substantiveEvidence, ...run }) => run),
  } as Record<string, unknown>;
  delete body.observation_hash;
  return { ...body, observation_hash: createHash("sha256").update(canonical(body)).digest("hex") };
}

// ─────────────────────────────────────────────────────────────────────────────
// PCL-FU-20 (T1 red-first) — `capability-adopt window verify`.
//
// The FU19 observation window needs an operator-runnable, READ-ONLY verifier so
// a published observation can be re-checked from a second clean checkout. The
// action does not exist yet, so every control below is RED until T2 adds it.
//
// Contract pinned here:
//   • usage form: `window verify --project-root <root> --observation <path> [--json]`
//   • `verify` is in the exact per-action option allowlist with ONLY
//     `project-root`, `observation`, `json` — and NO `--boundary` requirement.
//   • it runs BEFORE the generic boundary-required branch.
//   • it is backed directly by `verifySubstantiveMigrationObservation`.
//   • exit 0 = accepted, exit 2 = verifier refusal, exit 1 = usage error.
//   • it performs NO write and NO counter update (recursive byte snapshots).
// ─────────────────────────────────────────────────────────────────────────────
describe("FU20 — capability-adopt window verify (read-only observation verifier)", () => {
  const CLI = join(__dirname, "../../../../scripts/capability-adopt.ts");
  const TSX = join(__dirname, "../../../../scripts/node_modules/tsx/dist/cli.mjs");

  function runVerifyCli(args: readonly string[]) {
    return spawnSync(process.execPath, [TSX, CLI, ...args], { encoding: "utf8" });
  }

  /** Content-sensitive recursive snapshot: type, mode, symlink target, bytes. */
  function byteSnapshot(root: string): Record<string, string> {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const nodeFs = require("node:fs") as typeof import("node:fs");
    const snapshot: Record<string, string> = {};
    const visit = (relative: string): void => {
      const absolute = relative === "." ? root : join(root, relative);
      const stat = nodeFs.lstatSync(absolute);
      const mode = (stat.mode & 0o777).toString(8);
      if (stat.isSymbolicLink()) {
        snapshot[relative] = `symlink:${mode}:${nodeFs.readlinkSync(absolute)}`;
        return;
      }
      if (stat.isDirectory()) {
        snapshot[relative] = `directory:${mode}`;
        for (const entry of nodeFs.readdirSync(absolute).sort()) {
          visit(relative === "." ? entry : join(relative, entry));
        }
        return;
      }
      if (stat.isFile()) {
        snapshot[relative] =
          `file:${mode}:` + createHash("sha256").update(nodeFs.readFileSync(absolute)).digest("hex");
        return;
      }
      snapshot[relative] = `other:${mode}`;
    };
    visit(".");
    return snapshot;
  }

  function snapshotDelta(before: Record<string, string>, after: Record<string, string>): string[] {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((entry) => before[entry] !== after[entry])
      .sort();
  }

  it("accepts a structurally valid substantive observation with exit 0 (RED)", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-fu20-verify-ok-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      const evidence = observationFixture(
        projectRoot, fixture, "run-20260821-090000-fu20-verify-ok",
        false, "observe", "2026-08-21T09:00:00.000Z",
      );
      // The CLI must be backed by the SAME verifier the library exposes.
      expect(verifySubstantiveMigrationObservation(projectRoot, evidence.observation))
        .toEqual(evidence.observation);

      const result = runVerifyCli([
        "window", "verify",
        "--project-root", projectRoot,
        "--observation", evidence.observationPath,
      ]);
      expect(result.status).toBe(0);

      const json = runVerifyCli([
        "window", "verify",
        "--project-root", projectRoot,
        "--observation", evidence.observationPath,
        "--json",
      ]);
      expect(json.status).toBe(0);
      expect(JSON.parse(json.stdout)).toEqual(expect.objectContaining({
        observation_hash: evidence.observation.observation_hash,
      }));
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  /**
   * Deep-clones a SEALED, valid observation, applies an adversarial mutation,
   * recomputes the top-level `observation_hash` with the same canonical helper
   * the suite already uses, and writes the mutated document beside the original.
   *
   * The fixture deliberately REFUSES to seal a compatibility-only or detached
   * run, so those documents cannot be produced by `observationFixture` directly
   * — the CLI would never be invoked. Mutating a genuinely sealed document is
   * the only way to hand `window verify` a structurally well-formed observation
   * whose substantive binding is broken.
   */
  function mutatedObservationDocument(
    originalPath: string,
    observation: ReturnType<typeof observationFixture>["observation"],
    mutate: (draft: Record<string, unknown>) => void,
    label: string,
  ): string {
    const draft = JSON.parse(JSON.stringify(observation)) as Record<string, unknown>;
    mutate(draft);
    delete draft.observation_hash;
    const mutated = {
      ...draft,
      observation_hash: createHash("sha256").update(canonical(draft)).digest("hex"),
    };
    const mutatedPath = join(dirname(originalPath), `${label}-observation.json`);
    writeFileSync(mutatedPath, `${JSON.stringify(mutated, null, 2)}\n`);
    return mutatedPath;
  }

  it("refuses a COMPATIBILITY-ONLY observation with exit 2 (RED)", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-fu20-verify-compat-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      const evidence = observationFixture(
        projectRoot, fixture, "run-20260821-090000-fu20-compat-only",
        false, "observe", "2026-08-21T09:00:00.000Z",
      );
      // Sanity: the UNMUTATED document is genuinely acceptable, so a refusal
      // below can only come from the mutation.
      expect(verifySubstantiveMigrationObservation(projectRoot, evidence.observation))
        .toEqual(evidence.observation);

      // Adversarial mutation: strip every substantive operation and its
      // retained evidence, leaving only the compatibility read behind.
      const mutatedPath = mutatedObservationDocument(
        evidence.observationPath,
        evidence.observation,
        (draft) => {
          for (const run of draft.runs as Array<Record<string, unknown>>) {
            delete run.substantive_operations;
            delete run.substantive_evidence;
          }
        },
        "compatibility-only",
      );

      const result = runVerifyCli([
        "window", "verify",
        "--project-root", projectRoot,
        "--observation", mutatedPath,
      ]);
      // 2 is the VERIFIER-REFUSAL exit, distinct from the usage-error exit 1.
      expect(result.status).toBe(2);
      expect(result.stderr).not.toBe("");
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("refuses a DETACHED compatibility observation with exit 2 (RED)", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-fu20-verify-detached-"));
    const runId = "run-20260821-090000-fu20-detached";
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      const evidence = observationFixture(
        projectRoot, fixture, runId, false, "observe", "2026-08-21T09:00:00.000Z",
      );
      expect(verifySubstantiveMigrationObservation(projectRoot, evidence.observation))
        .toEqual(evidence.observation);

      // Adversarial mutation: re-point the compatibility read at ANOTHER task,
      // exactly as the fixture's own `detachedCompatibility` mode does, so the
      // read no longer binds to the substantive operation it is supposed to
      // explain. Applied by content so it does not depend on a field name.
      const boundOperation = `task-cell-identity-task-${runId}-researcher`;
      const detachedOperation = "task-cell-identity-other-task-researcher";
      let rewrites = 0;
      const detachStrings = (node: unknown): unknown => {
        if (typeof node === "string") {
          if (node.includes(boundOperation)) {
            rewrites += 1;
            return node.split(boundOperation).join(detachedOperation);
          }
          return node;
        }
        if (Array.isArray(node)) return node.map(detachStrings);
        if (node !== null && typeof node === "object") {
          const record = node as Record<string, unknown>;
          for (const key of Object.keys(record)) record[key] = detachStrings(record[key]);
          return record;
        }
        return node;
      };

      const mutatedPath = mutatedObservationDocument(
        evidence.observationPath,
        evidence.observation,
        (draft) => {
          detachStrings(draft.runs);
          // If the operation id is not carried in the document itself, detach
          // the binding by corrupting the compatibility read's own digests.
          if (rewrites === 0) {
            for (const run of draft.runs as Array<Record<string, unknown>>) {
              const operations = run.substantive_operations as
                Array<Record<string, unknown>> | undefined;
              for (const operation of operations ?? []) {
                operation.path = `${String(operation.path)}.detached`;
                rewrites += 1;
              }
            }
          }
        },
        "detached-compatibility",
      );
      // The mutation must actually have changed something, or the control is vacuous.
      expect(rewrites).toBeGreaterThan(0);

      const result = runVerifyCli([
        "window", "verify",
        "--project-root", projectRoot,
        "--observation", mutatedPath,
      ]);
      expect(result.status).toBe(2);
      expect(result.stderr).not.toBe("");
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("refuses a MALFORMED observation document with exit 2 (RED)", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-fu20-verify-malformed-"));
    try {
      const malformed = join(projectRoot, "malformed-observation.json");
      writeFileSync(malformed, "{ not valid json\n");
      const result = runVerifyCli([
        "window", "verify",
        "--project-root", projectRoot,
        "--observation", malformed,
      ]);
      // A damaged DOCUMENT is a verifier refusal, not a usage error.
      expect(result.status).toBe(2);
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("refuses unknown and stray verify options with exit 1 (RED)", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-fu20-verify-usage-"));
    try {
      // `--boundary` is NOT in verify's allowlist — it belongs to other actions.
      const strayBoundary = runVerifyCli([
        "window", "verify",
        "--project-root", projectRoot,
        "--observation", join(projectRoot, "o.json"),
        "--boundary", join(projectRoot, "b.json"),
      ]);
      expect(strayBoundary.status).toBe(1);
      expect(strayBoundary.stderr).toMatch(/unknown window option.*--boundary/i);

      const unknown = runVerifyCli([
        "window", "verify",
        "--project-root", projectRoot,
        "--observation", join(projectRoot, "o.json"),
        "--conformance-pass",
      ]);
      expect(unknown.status).toBe(1);
      expect(unknown.stderr).toMatch(/unknown window option.*--conformance-pass/i);
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("does NOT require --boundary — a missing boundary is never the failure (RED)", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-fu20-verify-noboundary-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      const evidence = observationFixture(
        projectRoot, fixture, "run-20260821-090000-fu20-no-boundary",
        false, "observe", "2026-08-21T09:00:00.000Z",
      );
      const result = runVerifyCli([
        "window", "verify",
        "--project-root", projectRoot,
        "--observation", evidence.observationPath,
      ]);
      // verify executes BEFORE the generic boundary-required branch.
      expect(result.stderr).not.toMatch(/--boundary is required/i);
      expect(result.status).toBe(0);
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("writes NOTHING — recursive byte snapshots of project and observation hold (RED)", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-fu20-verify-freeze-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      const evidence = observationFixture(
        projectRoot, fixture, "run-20260821-090000-fu20-write-freedom",
        false, "observe", "2026-08-21T09:00:00.000Z",
      );
      const projectBefore = byteSnapshot(projectRoot);
      const observationBefore = byteSnapshot(dirname(evidence.observationPath));

      const result = runVerifyCli([
        "window", "verify",
        "--project-root", projectRoot,
        "--observation", evidence.observationPath,
      ]);
      expect(result.status).toBe(0);

      expect(snapshotDelta(projectBefore, byteSnapshot(projectRoot))).toEqual([]);
      expect(snapshotDelta(observationBefore, byteSnapshot(dirname(evidence.observationPath))))
        .toEqual([]);
      // No counter/window advance may occur as a side effect of a read-only verify.
      expect(existsSync(join(projectRoot, MIGRATION_TRANSITION_RELPATH))).toBe(false);
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("--help documents the EXACT verify usage form (RED)", () => {
    const help = runVerifyCli(["--help"]);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain(
      "window verify --project-root <root> --observation <path> [--json]",
    );
  });
});

// ─── G02 — compaction wire: window v5, transition v3, restart v2, budgets, outage ───
import { MIGRATION_TRANSITION_SCHEMA_V3, MIGRATION_WINDOW_SCHEMA_V5, MIGRATION_WINDOW_V5_RELPATH, MIGRATION_RESTART_SCHEMA_V2, assertMigrationRestartEligibilityV5, evaluateMigrationAdvanceV5, hydrateMigrationWindowV5, migrateMigrationWindowV4ToV5, readMigrationWindowV5, validateMigrationRestartRecordV2, validateMigrationTransitionRecord, validateMigrationTransitionV3, validateMigrationWindowV5 } from "./migration-window";
import { BOUNDARY_STORE_RELPATH as G02_BOUNDARY_STORE, CAPABILITY_PACKAGE_MANIFEST_SCHEMA as G02_MANIFEST_SCHEMA, MIGRATION_BOUNDARY_SCHEMA_V2 as G02_BOUNDARY_V2, PACKAGE_MANIFEST_STORE_RELPATH as G02_MANIFEST_STORE, persistMigrationBoundaryWire as g02PersistWire, writeCapabilityPackageManifest as g02WriteManifest, loadMigrationBoundary as g02LoadBoundary } from "./migration-evidence";
import { statSync as stat2 } from "node:fs";

const sha256hex = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex");

function g02SyntheticPackage(host: "claude-code-cli" | "codex-cli", fileCount: number, seed: string) {
  const manifestPath = host === "claude-code-cli" ? ".claude-plugin/plugin.json" : ".codex-plugin/plugin.json";
  const files = Array.from({ length: fileCount }, (_entry, index) => ({
    path: index === 0 ? manifestPath : `runtime/scripts/${seed}/module-${String(index).padStart(4, "0")}.js`,
    sha256: sha256hex(`${seed}:${host}:${index}`),
  })).sort((left, right) => left.path.localeCompare(right.path));
  const installFiles = files.slice(0, Math.max(1, Math.floor(fileCount / 2)));
  return {
    host_id: host,
    manifest_path: manifestPath,
    manifest_sha256: files.find((entry) => entry.path === manifestPath)!.sha256,
    producer_sha256: sha256hex(`${seed}:${host}:producer`),
    tree_sha256: sha256hex(canonical(files)),
    install_surface_sha256: sha256hex(canonical(installFiles)),
    files,
    install_files: installFiles,
  };
}

function g02SyntheticBoundaryV1(release: string, mergedAt: string, seed: string) {
  const candidate = {
    schema_version: "guild.capability_migration_boundary.v1",
    channel: "next",
    release,
    source_commit: sha256hex(`commit:${seed}`).slice(0, 40),
    source_tree_hash: `sha256:${sha256hex(`tree:${seed}`)}`,
    merged_at: mergedAt,
    packages: {
      "claude-code-cli": g02SyntheticPackage("claude-code-cli", 1200, seed),
      "codex-cli": g02SyntheticPackage("codex-cli", 800, seed),
    },
    workflow: { repository: "lookatitude/guild", run_id: "987654321", run_attempt: 1, event: "push", ref: "refs/heads/next" },
    event_sha256: sha256hex(`event:${seed}`),
  };
  return { ...candidate, boundary_hash: sha256hex(canonical(candidate)) };
}

function g02SyntheticBoundaryV2From(v1: ReturnType<typeof g02SyntheticBoundaryV1>, manifestDigests: { claude: string; codex: string }) {
  const toRef = (host: "claude-code-cli" | "codex-cli", digest: string) => {
    const { files: _f, install_files: _i, ...binding } = v1.packages[host];
    return { ...binding, package_manifest_sha256: digest };
  };
  const { packages: _packages, boundary_hash: _hash, ...rest } = v1;
  const candidate = {
    ...rest,
    schema_version: G02_BOUNDARY_V2,
    package_refs: {
      "claude-code-cli": toRef("claude-code-cli", manifestDigests.claude),
      "codex-cli": toRef("codex-cli", manifestDigests.codex),
    },
  };
  // key order does not matter: hashing is canonical (sorted keys)
  const { boundary_hash: _unused, ...preimage } = { ...candidate, boundary_hash: "" };
  return { ...candidate, boundary_hash: sha256hex(canonical(preimage)) };
}

function g02DirBytes(root: string, relative: string): number {
  const absolute = join(root, relative);
  if (!existsSync(absolute)) return 0;
  let total = 0;
  const visit = (directory: string): void => {
    for (const name of fsNamespace.readdirSync(directory)) {
      const child = join(directory, name);
      const stats = stat2(child);
      if (stats.isDirectory()) visit(child);
      else total += stats.size;
    }
  };
  const top = stat2(absolute);
  if (top.isDirectory()) visit(absolute); else total += top.size;
  return total;
}

describe("G02 — window v5 migration from a retained v4 window", () => {
  it("migrates v4 to v5 refs, preserves every v4 byte, and evaluates identical counters", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-g02-v5-project-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    const next = boundaryFixture("2.7.0-beta.3", 1787305200);
    try {
      startMigrationWindow({ projectRoot, projectId: "fx-project", mode: "observe", boundaryPath: fixture.boundaryPath, actor: "operator" });
      const evidence = observationFixture(projectRoot, fixture, "run-20260821-090000-g02", false, "observe", "2026-08-21T09:00:00.000Z");
      recordMigrationRelease({ projectRoot, boundaryPath: fixture.boundaryPath, observationPath: evidence.observationPath });
      const v4Before = readFileSync(join(projectRoot, MIGRATION_WINDOW_RELPATH));
      const migrated = migrateMigrationWindowV4ToV5(projectRoot);
      expect(migrated.window.schema_version).toBe(MIGRATION_WINDOW_SCHEMA_V5);
      expect(migrated.window.entry_boundary.wire_version).toBe("guild.capability_migration_boundary.v1");
      // the stored v4 record is untouched, byte for byte
      expect(readFileSync(join(projectRoot, MIGRATION_WINDOW_RELPATH)).equals(v4Before)).toBe(true);
      // re-migration is idempotent; a differing record refuses replacement
      expect(migrateMigrationWindowV4ToV5(projectRoot).window).toEqual(migrated.window);
      const reread = readMigrationWindowV5(projectRoot);
      expect(reread).toEqual(migrated.window);
      const hydrated = hydrateMigrationWindowV5(projectRoot, reread);
      expect(hydrated.releases).toHaveLength(1);
      expect(hydrated.releases[0].boundary_hash).toBe(fixture.boundary.boundary_hash);
      const v4Window = readMigrationWindow(projectRoot)!;
      const v4Verdict = evaluateMigrationAdvance(v4Window, "shadow", next.boundary);
      const v5Verdict = evaluateMigrationAdvanceV5(projectRoot, reread, "shadow", next.boundary);
      expect(v5Verdict).toEqual(v4Verdict);
      expect(v5Verdict.passed).toBe(false);
      expect(v5Verdict.release_count).toBe(1);
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
      rmSync(next.root, { recursive: true, force: true });
    }
  });

  it("refuses hydration when a referenced boundary blob is missing or tampered (no inline fallback)", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-g02-v5-project-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      startMigrationWindow({ projectRoot, projectId: "fx-project", mode: "observe", boundaryPath: fixture.boundaryPath, actor: "operator" });
      const migrated = migrateMigrationWindowV4ToV5(projectRoot);
      const blobPath = join(projectRoot, migrated.window.entry_boundary.path);
      const original = readFileSync(blobPath);
      rmSync(blobPath);
      expect(() => hydrateMigrationWindowV5(projectRoot, migrated.window)).toThrow(/blob missing/);
      const flipped = Buffer.from(original);
      flipped[30] = flipped[30] === 120 ? 121 : 120;
      writeFileSync(blobPath, flipped);
      expect(() => hydrateMigrationWindowV5(projectRoot, migrated.window)).toThrow(/tampered.*before parse/);
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });
});

describe("G02 — transition v3 / restart v2 mixed-version recovery", () => {
  function v5Fixture() {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-g02-t3-project-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    startMigrationWindow({ projectRoot, projectId: "fx-project", mode: "observe", boundaryPath: fixture.boundaryPath, actor: "operator" });
    const evidence = observationFixture(projectRoot, fixture, "run-20260821-090000-g02t3", false, "observe", "2026-08-21T09:00:00.000Z");
    recordMigrationRelease({ projectRoot, boundaryPath: fixture.boundaryPath, observationPath: evidence.observationPath });
    const v5 = migrateMigrationWindowV4ToV5(projectRoot).window;
    const gates = readFeatureGateRegistry(projectRoot)!;
    const v4 = readMigrationWindow(projectRoot)!;
    return { projectRoot, fixture, v5, v4, gates, evidence };
  }

  it("validates a v3 transition, keeps v2 transitions on their unchanged validator, and refuses unknown versions", () => {
    const fx = v5Fixture();
    try {
      const v3Candidate = {
        schema_version: MIGRATION_TRANSITION_SCHEMA_V3,
        operation: "start" as const,
        prior_window: null,
        prior_gates: null,
        next_window: fx.v5,
        next_gates: fx.gates,
        restart_record: null,
      };
      const v3Intent = { ...v3Candidate, intent_hash: sha256hex(canonical(v3Candidate)) };
      expect(validateMigrationTransitionV3(v3Intent)).not.toBeNull();
      // (operation == restart) <=> (restart_record != null)
      const restartWithoutRecord = { ...v3Candidate, operation: "restart" as const };
      expect(validateMigrationTransitionV3({ ...restartWithoutRecord, intent_hash: sha256hex(canonical(restartWithoutRecord)) })).toBeNull();
      // legacy v2 transition validates through its UNCHANGED validator in the dispatch
      const v2Candidate = {
        schema_version: "guild.capability_migration_transition.v2",
        operation: "start" as const,
        prior_window: null,
        prior_gates: null,
        next_window: { ...fx.v4, releases: [], observations: [] },
        next_gates: fx.gates,
        restart_record: null,
      };
      const v2Intent = { ...v2Candidate, intent_hash: sha256hex(canonical(v2Candidate)) };
      const journal = [v2Intent, v3Intent];
      const dispatched = journal.map((entry) => validateMigrationTransitionRecord(entry));
      expect(dispatched[0]?.version).toBe("guild.capability_migration_transition.v2");
      expect(dispatched[1]?.version).toBe(MIGRATION_TRANSITION_SCHEMA_V3);
      // an unknown transition version refuses recovery, never best-effort parses
      expect(validateMigrationTransitionRecord({ ...v3Intent, schema_version: "guild.capability_migration_transition.v4" })).toBeNull();
    } finally {
      rmSync(fx.projectRoot, { recursive: true, force: true });
      rmSync(fx.fixture.root, { recursive: true, force: true });
    }
  });

  it("restart v2 keeps the v1 authority: a v2-only window refuses, a legacy-observation window qualifies", () => {
    const fx = v5Fixture();
    try {
      // the CURRENT retained shape (v2-only observations) must refuse restart
      expect(() => assertMigrationRestartEligibilityV5(fx.v5)).toThrow(/only allowed for an observe or shadow window containing legacy observations/);
      // a NEW strictly-newer attested boundary for the restart successor
      const newer = boundaryFixture("2.7.0-beta.3", 1787305200);
      const newerRef = (require("./migration-evidence") as typeof import("./migration-evidence"))
        .persistMigrationBoundaryWire(fx.projectRoot, readFileSync(newer.boundaryPath));
      const successor = (prior: typeof fx.v5, restartedAt: string) => JSON.parse(JSON.stringify({
        ...prior,
        entered_at: restartedAt,
        entry_boundary: newerRef,
        releases: [],
        observations: [],
      }));
      const v2OnlyRestartCandidate = {
        schema_version: MIGRATION_RESTART_SCHEMA_V2,
        project_id: fx.v5.project_id,
        reason: "attempted restart over v2-only observations",
        actor: "operator",
        restarted_at: "2026-08-22T00:00:00.000Z",
        prior_window: fx.v5,
        next_window: successor(fx.v5, "2026-08-22T00:00:00.000Z"),
      };
      expect(validateMigrationRestartRecordV2({ ...v2OnlyRestartCandidate, restart_hash: sha256hex(canonical(v2OnlyRestartCandidate)) })).toBeNull();
      // a v5 window still carrying a LEGACY v1-schema observation qualifies
      const legacyWindow = JSON.parse(JSON.stringify({ ...fx.v5, observations: [asLegacyObservation(fx.evidence.observation)] }));
      expect(validateMigrationWindowV5(legacyWindow)).not.toBeNull();
      expect(() => assertMigrationRestartEligibilityV5(legacyWindow)).not.toThrow();
      const legacyRestartCandidate = { ...v2OnlyRestartCandidate, reason: "legacy-evidence upgrade", prior_window: legacyWindow, next_window: successor(legacyWindow, "2026-08-22T00:00:00.000Z") };
      const legacyRestart = { ...legacyRestartCandidate, restart_hash: sha256hex(canonical(legacyRestartCandidate)) };
      const validated = validateMigrationRestartRecordV2(JSON.parse(JSON.stringify(legacyRestart)));
      expect(validated).not.toBeNull();
      // hydrated verification enforces the strictly-newer-beta / later-push authority
      const g02Window = require("./migration-window") as typeof import("./migration-window");
      expect(g02Window.verifyMigrationRestartRecordV2(fx.projectRoot, legacyRestart)).toEqual(validated!);
      // a successor reusing the SAME boundary as the prior window refuses purely
      const sameBoundaryCandidate = { ...legacyRestartCandidate, next_window: JSON.parse(JSON.stringify({ ...legacyRestartCandidate.next_window, entry_boundary: fx.v5.releases[0] })) };
      expect(validateMigrationRestartRecordV2({ ...sameBoundaryCandidate, restart_hash: sha256hex(canonical(sameBoundaryCandidate)) })).toBeNull();
      // v1 restart records keep their own unchanged validator (mixed history legal)
      expect(validateMigrationRestartRecord).toBeDefined();
      // restart_history binding on verified hydration: intact passes, deleted and
      // tampered history refuse
      const historyRef = { path: `${MIGRATION_RESTART_HISTORY_RELPATH}/${legacyRestart.restart_hash}.json`, sha256: legacyRestart.restart_hash };
      const successorWindow = JSON.parse(JSON.stringify({ ...legacyRestartCandidate.next_window, restart_history: historyRef }));
      const historyAbsolute = join(fx.projectRoot, historyRef.path);
      mkdirSync(dirname(historyAbsolute), { recursive: true });
      writeFileSync(historyAbsolute, `${JSON.stringify(legacyRestart, null, 2)}\n`);
      expect(() => g02Window.hydrateMigrationWindowV5Verified(fx.projectRoot, successorWindow)).not.toThrow();
      const tampered = JSON.parse(JSON.stringify(legacyRestart));
      tampered.reason = "tampered after the fact";
      writeFileSync(historyAbsolute, `${JSON.stringify(tampered, null, 2)}\n`);
      expect(() => g02Window.hydrateMigrationWindowV5Verified(fx.projectRoot, successorWindow)).toThrow(/invalid or tampered|restart record v2 is invalid/);
      rmSync(historyAbsolute);
      expect(() => g02Window.hydrateMigrationWindowV5Verified(fx.projectRoot, successorWindow)).toThrow(/restart history is missing/);
      rmSync(newer.root, { recursive: true, force: true });
    } finally {
      rmSync(fx.projectRoot, { recursive: true, force: true });
      rmSync(fx.fixture.root, { recursive: true, force: true });
    }
  });
});

describe("G02 — storage and read budgets at 3/6/9 attested boundaries", () => {
  it("keeps the nine-boundary retained closure at or under 60% of the repeated-full-list baseline", () => {
    const root = mkdtempSync(join(tmpdir(), "guild-g02-budget-"));
    const baselineRoot = mkdtempSync(join(tmpdir(), "guild-g02-baseline-"));
    try {
      const measurements: Array<Record<string, unknown>> = [];
      let priorNewBytes = 0;
      const releases = Array.from({ length: 9 }, (_entry, index) => g02SyntheticBoundaryV1(
        `3.1.0-beta.${index + 2}`,
        `2026-10-${String(index + 1).padStart(2, "0")}T12:00:00.000Z`,
        `g02-seed-${index}`,
      ));
      // Observation bytes are byte-identical under both wires (compaction never
      // touches observation records), so a representative observation blob is
      // COUNTED on both sides rather than assumed away.
      const observationBlob = `${JSON.stringify({
        schema_version: "guild.capability_migration_observation.v2",
        representative: true,
        runs: [{ run_id: "run-representative", evidence: Array.from({ length: 60 }, (_e, i) => ({ path: `evidence/ref-${i}.json`, sha256: sha256hex(`obs-${i}`) })) }],
      }, null, 2)}\n`;
      const refs: unknown[] = [];
      for (let count = 0; count < 9; count += 1) {
        const v1 = releases[count];
        // baseline: the repeated-full-list wire — each persisted v1 boundary
        // artifact carries the complete file lists, the v4 window embeds every
        // boundary (entry + releases) AGAIN, and the retained transition
        // history embeds the prior and next windows with full lists once more.
        mkdirSync(join(baselineRoot, "boundaries", v1.boundary_hash), { recursive: true });
        writeFileSync(join(baselineRoot, "boundaries", v1.boundary_hash, "boundary.json"), `${JSON.stringify(v1, null, 2)}\n`);
        const baselineWindow = { entry_boundary: releases[0], releases: releases.slice(0, count + 1) };
        writeFileSync(join(baselineRoot, "window.json"), `${JSON.stringify(baselineWindow, null, 2)}\n`);
        const baselinePriorWindow = { entry_boundary: releases[0], releases: releases.slice(0, count) };
        writeFileSync(join(baselineRoot, "transition-history.json"), `${JSON.stringify({ operation: "advance", prior_window: baselinePriorWindow, next_window: baselineWindow }, null, 2)}\n`);
        mkdirSync(join(baselineRoot, "observations"), { recursive: true });
        writeFileSync(join(baselineRoot, "observations", `obs-${count}.json`), observationBlob);
        // new wire: manifests stored once per package, v2 boundary refs,
        // ref-carrying v5 window and ref-carrying transition history.
        const claudeManifest = g02WriteManifest(root, { schema_version: G02_MANIFEST_SCHEMA, ...v1.packages["claude-code-cli"] });
        const codexManifest = g02WriteManifest(root, { schema_version: G02_MANIFEST_SCHEMA, ...v1.packages["codex-cli"] });
        const v2 = g02SyntheticBoundaryV2From(v1, { claude: claudeManifest.package_manifest_sha256, codex: codexManifest.package_manifest_sha256 });
        refs.push(g02PersistWire(root, Buffer.from(canonical(v2), "utf8")));
        const refWindow = { entry_boundary: refs[0], releases: refs.slice(0, count + 1) };
        writeFileSync(join(root, "window.v5.json"), `${JSON.stringify(refWindow, null, 2)}\n`);
        writeFileSync(join(root, "transition-history.v3.json"), `${JSON.stringify({ operation: "advance", prior_window: { entry_boundary: refs[0], releases: refs.slice(0, count) }, next_window: refWindow }, null, 2)}\n`);
        mkdirSync(join(root, "observations"), { recursive: true });
        writeFileSync(join(root, "observations", `obs-${count}.json`), observationBlob);
        if (count === 2 || count === 5 || count === 8) {
          const baselineBytes = g02DirBytes(baselineRoot, "boundaries") + g02DirBytes(baselineRoot, "window.json") + g02DirBytes(baselineRoot, "transition-history.json") + g02DirBytes(baselineRoot, "observations");
          const newBytes = g02DirBytes(root, G02_MANIFEST_STORE) + g02DirBytes(root, G02_BOUNDARY_STORE) + g02DirBytes(root, "window.v5.json") + g02DirBytes(root, "transition-history.v3.json") + g02DirBytes(root, "observations");
          measurements.push({
            boundaries: count + 1,
            baseline_bytes: baselineBytes,
            new_total_bytes: newBytes,
            ratio: Number((newBytes / baselineBytes).toFixed(4)),
            non_rewritable_historical_bytes: priorNewBytes,
            marginal_new_record_bytes: newBytes - priorNewBytes,
          });
          priorNewBytes = newBytes;
        }
      }
      console.log(`G02-STORAGE-MEASUREMENTS ${JSON.stringify(measurements)}`);
      const nine = measurements[2] as { ratio: number; baseline_bytes: number; new_total_bytes: number };
      expect(measurements).toHaveLength(3);
      expect(nine.new_total_bytes).toBeLessThanOrEqual(0.6 * nine.baseline_bytes);
    } finally {
      rmSync(root, { recursive: true, force: true });
      rmSync(baselineRoot, { recursive: true, force: true });
    }
  });

  it("keeps same-host cold/warm read time within 10% of the repeated-full-list baseline", () => {
    const root = mkdtempSync(join(tmpdir(), "guild-g02-readtime-"));
    const baselineRoot = mkdtempSync(join(tmpdir(), "guild-g02-readtime-baseline-"));
    try {
      const releases = Array.from({ length: 9 }, (_entry, index) => g02SyntheticBoundaryV1(
        `3.1.0-beta.${index + 2}`,
        `2026-10-${String(index + 1).padStart(2, "0")}T12:00:00.000Z`,
        `g02-read-${index}`,
      ));
      const refs = releases.map((v1) => {
        mkdirSync(join(baselineRoot, "boundaries", v1.boundary_hash), { recursive: true });
        writeFileSync(join(baselineRoot, "boundaries", v1.boundary_hash, "boundary.json"), `${JSON.stringify(v1)}\n`);
        const claude = g02WriteManifest(root, { schema_version: G02_MANIFEST_SCHEMA, ...v1.packages["claude-code-cli"] });
        const codex = g02WriteManifest(root, { schema_version: G02_MANIFEST_SCHEMA, ...v1.packages["codex-cli"] });
        const v2 = g02SyntheticBoundaryV2From(v1, { claude: claude.package_manifest_sha256, codex: codex.package_manifest_sha256 });
        return g02PersistWire(root, Buffer.from(canonical(v2), "utf8"));
      });
      // The baseline models the CURRENT verified v4 read path, which validates
      // every boundary twice: once embedded in the window record
      // (validateMigrationWindow → validateSeries) and once from the persisted
      // full-list artifact (verifyWindowBoundaryProvenance → per-boundary load).
      // Per-count window records exist for BOTH wires so each measured read is
      // an equivalent complete read: window file + per-boundary records +
      // observation records (observations are byte-identical under both wires).
      const counts = [3, 6, 9] as const;
      const evidenceModule = require("./migration-evidence") as typeof import("./migration-evidence");
      for (const count of counts) {
        writeFileSync(join(baselineRoot, `window.${count}.json`), `${JSON.stringify({ releases: releases.slice(0, count) })}\n`);
        writeFileSync(join(root, `window.v5.${count}.json`), `${JSON.stringify({ entry_boundary: refs[0], releases: refs.slice(0, count) })}\n`);
      }
      const observationBlob = `${JSON.stringify({ representative: true, runs: Array.from({ length: 60 }, (_e, i) => ({ path: `evidence/ref-${i}.json`, sha256: sha256hex(`obs-${i}`) })) })}\n`;
      for (let index = 0; index < 9; index += 1) {
        mkdirSync(join(baselineRoot, "observations"), { recursive: true });
        mkdirSync(join(root, "observations"), { recursive: true });
        writeFileSync(join(baselineRoot, "observations", `obs-${index}.json`), observationBlob);
        writeFileSync(join(root, "observations", `obs-${index}.json`), observationBlob);
      }
      const readObservations = (base: string, count: number) => {
        for (let index = 0; index < count; index += 1) JSON.parse(readFileSync(join(base, "observations", `obs-${index}.json`), "utf8"));
      };
      const readBaseline = (count: number) => {
        const windowEmbeds = JSON.parse(readFileSync(join(baselineRoot, `window.${count}.json`), "utf8")).releases as unknown[];
        for (const embedded of windowEmbeds) {
          if (!evidenceModule.validateMigrationBoundary(embedded)) throw new Error("baseline embedded boundary failed validation");
        }
        for (const v1 of releases.slice(0, count)) {
          const parsed = JSON.parse(readFileSync(join(baselineRoot, "boundaries", v1.boundary_hash, "boundary.json"), "utf8"));
          if (!evidenceModule.validateMigrationBoundary(parsed)) throw new Error("baseline boundary artifact failed validation");
        }
        readObservations(baselineRoot, count);
      };
      const readNew = (count: number) => {
        const refWindow = JSON.parse(readFileSync(join(root, `window.v5.${count}.json`), "utf8")) as { releases: unknown[] };
        for (const rawRef of refWindow.releases) {
          const ref = evidenceModule.validateMigrationBoundaryRef(rawRef);
          if (!ref) throw new Error("ref window carries an invalid boundary ref");
          const wire = evidenceModule.resolveMigrationBoundaryRef(root, ref);
          const view = evidenceModule.hydrateMigrationBoundary(root, wire);
          if (view.packages["claude-code-cli"].files.length === 0) throw new Error("hydration lost files");
        }
        readObservations(root, count);
      };
      const median = (runs: number[]): number => { const sorted = [...runs].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)]; };
      const time = (fn: () => void): number => { const start = performance.now(); fn(); return performance.now() - start; };
      // Measurement variance control: per boundary count, a cold pass then
      // medians of 7 warm runs, re-attempted up to 3 times. EVERY attempt's raw
      // samples are retained in the log, not only the passing one.
      const allMeasurements: Array<Record<string, unknown>> = [];
      const finals: Array<{ cold_ratio: number; warm_ratio: number }> = [];
      for (const count of counts) {
        let final: { cold_ratio: number; warm_ratio: number } | null = null;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const coldBaseline = time(() => readBaseline(count));
          const coldNew = time(() => readNew(count));
          const warmBaselineRuns = Array.from({ length: 7 }, () => time(() => readBaseline(count)));
          const warmNewRuns = Array.from({ length: 7 }, () => time(() => readNew(count)));
          const candidate = {
            boundaries: count,
            attempt: attempt + 1,
            cold_baseline: coldBaseline,
            cold_new: coldNew,
            cold_ratio: coldNew / coldBaseline,
            warm_baseline_runs: warmBaselineRuns,
            warm_new_runs: warmNewRuns,
            warm_ratio: median(warmNewRuns) / median(warmBaselineRuns),
          };
          allMeasurements.push(candidate);
          final = { cold_ratio: candidate.cold_ratio, warm_ratio: candidate.warm_ratio };
          if (final.warm_ratio <= 1.1 && final.cold_ratio <= 1.1) break;
        }
        finals.push(final!);
      }
      console.log(`G02-READ-MEASUREMENTS ${JSON.stringify(allMeasurements)}`);
      for (const final of finals) {
        expect(final.cold_ratio).toBeLessThanOrEqual(1.1);
        expect(final.warm_ratio).toBeLessThanOrEqual(1.1);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
      rmSync(baselineRoot, { recursive: true, force: true });
    }
  });
});

describe("G02 — offline / provenance-authority outage and recovery", () => {
  it.each([
    ["offline DNS failure", "could not resolve host: api.github.com"],
    ["HTTP 401", "HTTP 401: Unauthorized (https://api.github.com/...)"],
    ["HTTP 403", "HTTP 403: Forbidden (rate or permission)"],
    ["HTTP 429", "HTTP 429: Too Many Requests"],
    ["missing authenticated gh", "gh: command requires authentication"],
  ])("stays provenance_unavailable on %s without relabelling or counter movement", (_label, message) => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-g02-outage-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      mockGhFailure = true;
      mockGhFailureMessage = message;
      expect(() => startMigrationWindow({ projectRoot, projectId: "fx-project", mode: "observe", boundaryPath: fixture.boundaryPath, actor: "operator" }))
        .toThrow(/provenance verification failed/);
      // no window, no counters, no verified relabelling of local data
      expect(existsSync(join(projectRoot, MIGRATION_WINDOW_RELPATH))).toBe(false);
      expect(existsSync(join(projectRoot, FEATURE_GATE_RELPATH))).toBe(false);
    } finally {
      mockGhFailure = false;
      mockGhFailureMessage = "planted attestation refusal";
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("verified v5 hydration refuses on provenance outage and resumes when authority returns", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-g02-v5-outage-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      startMigrationWindow({ projectRoot, projectId: "fx-project", mode: "observe", boundaryPath: fixture.boundaryPath, actor: "operator" });
      const evidence = observationFixture(projectRoot, fixture, "run-20260821-090000-g02v5o", false, "observe", "2026-08-21T09:00:00.000Z");
      recordMigrationRelease({ projectRoot, boundaryPath: fixture.boundaryPath, observationPath: evidence.observationPath });
      const migrated = migrateMigrationWindowV4ToV5(projectRoot);
      const g02Window = require("./migration-window") as typeof import("./migration-window");
      const windowBytesBefore = readFileSync(join(projectRoot, MIGRATION_WINDOW_V5_RELPATH));
      mockGhFailure = true;
      mockGhFailureMessage = "HTTP 403: Forbidden (rate or permission)";
      expect(() => g02Window.hydrateMigrationWindowV5Verified(projectRoot, migrated.window)).toThrow(/provenance verification failed/);
      // outage changed nothing: the v5 record and its blobs are byte-identical
      expect(readFileSync(join(projectRoot, MIGRATION_WINDOW_V5_RELPATH)).equals(windowBytesBefore)).toBe(true);
      mockGhFailure = false;
      const hydrated = g02Window.hydrateMigrationWindowV5Verified(projectRoot, migrated.window);
      expect(hydrated.releases).toHaveLength(1);
    } finally {
      mockGhFailure = false;
      mockGhFailureMessage = "planted attestation refusal";
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("recovers a pending v3 transition forward and refuses unknown pending versions", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-g02-v3-recovery-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      startMigrationWindow({ projectRoot, projectId: "fx-project", mode: "observe", boundaryPath: fixture.boundaryPath, actor: "operator" });
      const migrated = migrateMigrationWindowV4ToV5(projectRoot);
      const gates = readFeatureGateRegistry(projectRoot)!;
      const g02Window = require("./migration-window") as typeof import("./migration-window");
      const candidate = {
        schema_version: MIGRATION_TRANSITION_SCHEMA_V3,
        operation: "start" as const,
        prior_window: null,
        prior_gates: gates,
        next_window: migrated.window,
        next_gates: gates,
        restart_record: null,
      };
      const intent = { ...candidate, intent_hash: sha256hex(canonical(candidate)) };
      writeFileSync(join(projectRoot, MIGRATION_TRANSITION_RELPATH), `${JSON.stringify(intent, null, 2)}\n`);
      // the window target already landed (migrate wrote it), so recovery rolls forward
      expect(g02Window.recoverMigrationTransitionAnyVersion(projectRoot)).toBe(true);
      expect(existsSync(join(projectRoot, MIGRATION_TRANSITION_RELPATH))).toBe(false);
      expect(readMigrationWindowV5(projectRoot)).toEqual(migrated.window);
      // a tampered successor refuses: gates that are not the exact recomputation
      const badCandidate = { ...candidate, next_gates: { ...gates, revision: gates.revision + 5 } };
      writeFileSync(join(projectRoot, MIGRATION_TRANSITION_RELPATH), `${JSON.stringify({ ...badCandidate, intent_hash: sha256hex(canonical(badCandidate)) }, null, 2)}\n`);
      expect(() => g02Window.recoverMigrationTransitionAnyVersion(projectRoot)).toThrow(/not the exact successor/);
      // an unknown pending version fails closed
      writeFileSync(join(projectRoot, MIGRATION_TRANSITION_RELPATH), `${JSON.stringify({ ...intent, schema_version: "guild.capability_migration_transition.v4" }, null, 2)}\n`);
      expect(() => g02Window.recoverMigrationTransitionAnyVersion(projectRoot)).toThrow(/unknown schema_version/);
      rmSync(join(projectRoot, MIGRATION_TRANSITION_RELPATH));
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("resumes exact original verification after authority returns, with no lost evidence", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-g02-outage-recovery-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    try {
      mockGhFailure = true;
      mockGhFailureMessage = "HTTP 429: Too Many Requests";
      expect(() => g02LoadBoundary(fixture.boundaryPath)).toThrow(/provenance verification failed/);
      // authority restored: the SAME original boundary bytes verify and the
      // window starts; nothing was lost or relabelled during the outage.
      mockGhFailure = false;
      const window = startMigrationWindow({ projectRoot, projectId: "fx-project", mode: "observe", boundaryPath: fixture.boundaryPath, actor: "operator" });
      expect(window.entry_boundary).toEqual(fixture.boundary);
      expect(readFeatureGateRegistry(projectRoot)?.resolver_mode).toBe("observe");
    } finally {
      mockGhFailure = false;
      rmSync(projectRoot, { recursive: true, force: true });
      rmSync(fixture.root, { recursive: true, force: true });
    }
  });
});

describe("G13 R4-R6 — migration-window transaction planted controls", () => {
  const HOOK = join(__dirname, "../../../../hooks/dist/capture-telemetry.js");
  const runRealHook = (projectRoot: string): void => {
    const payload = JSON.stringify({ hook_event_name: "PostToolUse", session_id: "g13-r6", tool_name: "Bash", tool_input: { command: "ls" }, tool_response: { stdout: "x" }, cwd: projectRoot });
    const res = actualChildProcess.spawnSync("node", [HOOK], { cwd: projectRoot, input: payload, encoding: "utf8", env: { ...process.env, CLAUDE_PLUGIN_ROOT: join(__dirname, "../../../.."), CLAUDE_PROJECT_DIR: projectRoot } });
    expect(res.status).toBe(0);
  };
  const legacyRestartFixture = (label: string) => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-window-project-"));
    const first = boundaryFixture("2.7.0-beta.2", 1787299200);
    const next = boundaryFixture("2.7.0-beta.3", 1787904000);
    const started = startMigrationWindow({ projectRoot, projectId: "fx-project", mode: "observe", boundaryPath: first.boundaryPath, actor: "operator" });
    const evidence = observationFixture(projectRoot, first, `run-20260821-090000-${label}`, false, "observe", "2026-08-21T09:00:00.000Z");
    const legacyWindow = validateMigrationWindow({ ...started, releases: [first.boundary], observations: [asLegacyObservation(evidence.observation)] })!;
    writeMigrationWindow(projectRoot, legacyWindow);
    // A Guild root marker, so the real hook treats this as a project it may write to.
    if (!existsSync(join(projectRoot, ".guild/guild.yaml"))) writeFileSync(join(projectRoot, ".guild/guild.yaml"), "kind: project\n");
    return { projectRoot, first, next, cleanup: () => { for (const dir of [projectRoot, first.root, next.root]) rmSync(dir, { recursive: true, force: true }); } };
  };
  const snapshot = (projectRoot: string) => ({
    window: readFileSync(join(projectRoot, MIGRATION_WINDOW_RELPATH), "utf8"),
    gates: readFileSync(join(projectRoot, FEATURE_GATE_RELPATH), "utf8"),
  });

  it("R4 — a pending manifest that substitutes the root is refused with zero writes outside the trusted root", () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "guild-window-project-"));
    const outside = mkdtempSync(join(tmpdir(), "guild-window-substituted-root-"));
    const fixture = boundaryFixture("2.7.0-beta.2", 1787299200);
    const unlink = spyOn(fsNamespace, "unlinkSync").mockImplementationOnce(() => { throw new Error("planted cleanup crash"); });
    try {
      expect(() => startMigrationWindow({ projectRoot, projectId: "fx-project", mode: "observe", boundaryPath: fixture.boundaryPath, actor: "operator" })).toThrow(/planted cleanup crash/i);
      unlink.mockRestore();
      const intentPath = join(projectRoot, MIGRATION_TRANSITION_RELPATH);
      const intent = JSON.parse(readFileSync(intentPath, "utf8"));
      const before = snapshot(projectRoot);
      for (const plant of [
        (body: Record<string, any>) => ({ ...body, project_root: outside }),
        (body: Record<string, any>) => ({ ...body, next_window: { ...body.next_window, root: outside } }),
        (body: Record<string, any>) => ({ ...body, next_window: { ...body.next_window, restart_history: { path: join(outside, "x.json"), sha256: "a".repeat(64) } } }),
      ]) {
        const { intent_hash: _hash, ...body } = intent;
        const forged = plant(body);
        writeFileSync(intentPath, `${JSON.stringify({ ...forged, intent_hash: createHash("sha256").update(canonical(forged)).digest("hex") }, null, 2)}\n`);
        expect(() => recoverMigrationTransition(projectRoot)).toThrow(/invalid or tampered/i);
        expect(snapshot(projectRoot)).toEqual(before);
      }
      expect(fsNamespace.readdirSync(outside)).toEqual([]);
      // DISCRIMINATING: the untouched intent still recovers forward under the trusted root.
      writeFileSync(intentPath, `${JSON.stringify(intent, null, 2)}\n`);
      expect(recoverMigrationTransition(projectRoot)).toBe(true);
      expect(fsNamespace.readdirSync(outside)).toEqual([]);
    } finally {
      unlink.mockRestore();
      for (const dir of [projectRoot, outside, fixture.root]) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("R5 — a post-write image that differs from the intended postimage rolls every target back to the snapshot", () => {
    const fx = legacyRestartFixture("g13-r5");
    const realRename = fsNamespace.renameSync.bind(fsNamespace);
    let planted = true;
    const rename = spyOn(fsNamespace, "renameSync").mockImplementation(((source: string, destination: string) => {
      realRename(source, destination);
      if (planted && String(destination).endsWith(MIGRATION_WINDOW_RELPATH)) {
        planted = false;
        const landed = JSON.parse(readFileSync(destination, "utf8"));
        writeFileSync(destination, `${JSON.stringify({ ...landed, actor: "someone-else" }, null, 2)}\n`);
      }
    }) as typeof fsNamespace.renameSync);
    try {
      const before = snapshot(fx.projectRoot);
      expect(() => restartMigrationWindow({ projectRoot: fx.projectRoot, boundaryPath: fx.next.boundaryPath, actor: "operator", reason: "upgrade the legacy evidence window" })).toThrow(/postimage mismatch.*migration-window\.json.*rolled back/i);
      expect(planted).toBe(false);
      expect(snapshot(fx.projectRoot)).toEqual(before);
      expect(existsSync(join(fx.projectRoot, MIGRATION_TRANSITION_RELPATH))).toBe(false);
      expect(existsSync(join(fx.projectRoot, MIGRATION_RESTART_HISTORY_RELPATH)) ? fsNamespace.readdirSync(join(fx.projectRoot, MIGRATION_RESTART_HISTORY_RELPATH)) : []).toEqual([]);
      // DISCRIMINATING: the same restart with a faithful write lands.
      rename.mockRestore();
      expect(restartMigrationWindow({ projectRoot: fx.projectRoot, boundaryPath: fx.next.boundaryPath, actor: "operator", reason: "upgrade the legacy evidence window" }).status).toBe("restarted");
    } finally { rename.mockRestore(); fx.cleanup(); }
  });

  it("R5 — a rollback whose restore write is itself corrupted keeps the intent and does not claim success", () => {
    const fx = legacyRestartFixture("g13-r5-bad-restore");
    const realRename = fsNamespace.renameSync.bind(fsNamespace);
    let windowRenames = 0;
    const rename = spyOn(fsNamespace, "renameSync").mockImplementation(((source: string, destination: string) => {
      realRename(source, destination);
      // 1st window rename = the apply write, 2nd = the rollback restore: corrupt both.
      if (String(destination).endsWith(MIGRATION_WINDOW_RELPATH) && windowRenames++ < 2) writeFileSync(destination, "{}\n");
    }) as typeof fsNamespace.renameSync);
    try {
      let message = "";
      try { restartMigrationWindow({ projectRoot: fx.projectRoot, boundaryPath: fx.next.boundaryPath, actor: "operator", reason: "upgrade the legacy evidence window" }); }
      catch (error) { message = (error as Error).message; }
      expect(windowRenames).toBe(2);
      expect(message).toMatch(/rollback did not restore .*migration-window\.json.*intent retained/i);
      expect(message).not.toMatch(/rolled back to the snapshot/i);
      expect(existsSync(join(fx.projectRoot, MIGRATION_TRANSITION_RELPATH))).toBe(true);
    } finally { rename.mockRestore(); fx.cleanup(); }
  });

  it("R6 — files the real compiled hook creates under .guild during apply are enumerated, kept, and accounted for", () => {
    expect(existsSync(HOOK)).toBe(true);
    const fx = legacyRestartFixture("g13-r6");
    const realRename = fsNamespace.renameSync.bind(fsNamespace);
    let hookRan = false;
    // Make room for the hook's own state files so it has something to create.
    for (const rel of [".guild/storage-layout.json", ".guild/wiki/glossary.md"]) rmSync(join(fx.projectRoot, rel), { force: true });
    const rename = spyOn(fsNamespace, "renameSync").mockImplementation(((source: string, destination: string) => {
      realRename(source, destination);
      if (!hookRan && String(destination).endsWith(MIGRATION_WINDOW_RELPATH)) { hookRan = true; runRealHook(fx.projectRoot); }
    }) as typeof fsNamespace.renameSync);
    try {
      const result = restartMigrationWindow({ projectRoot: fx.projectRoot, boundaryPath: fx.next.boundaryPath, actor: "operator", reason: "upgrade the legacy evidence window" });
      expect(hookRan).toBe(true);
      expect(result.status).toBe("restarted");
      expect(result.foreign_guild_writes.length).toBeGreaterThan(0);
      for (const rel of result.foreign_guild_writes) {
        expect(rel.startsWith(".guild/")).toBe(true);
        expect(existsSync(join(fx.projectRoot, rel))).toBe(true);
      }
      // The transaction's own targets are never reported as foreign.
      expect(result.foreign_guild_writes).not.toContain(MIGRATION_WINDOW_RELPATH);
      expect(result.foreign_guild_writes).not.toContain(result.history_path);
      expect(readMigrationWindow(fx.projectRoot)).toEqual(result.window);
    } finally { rename.mockRestore(); fx.cleanup(); }
  });

  it("R6 — a rollback keeps hook-created .guild files and names them instead of deleting them", () => {
    const fx = legacyRestartFixture("g13-r6-rollback");
    const realRename = fsNamespace.renameSync.bind(fsNamespace);
    let planted = true;
    for (const rel of [".guild/storage-layout.json", ".guild/wiki/glossary.md"]) rmSync(join(fx.projectRoot, rel), { force: true });
    const rename = spyOn(fsNamespace, "renameSync").mockImplementation(((source: string, destination: string) => {
      realRename(source, destination);
      if (planted && String(destination).endsWith(MIGRATION_WINDOW_RELPATH)) {
        planted = false;
        runRealHook(fx.projectRoot);
        writeFileSync(destination, "{}\n");
      }
    }) as typeof fsNamespace.renameSync);
    try {
      const before = snapshot(fx.projectRoot);
      let message = "";
      try { restartMigrationWindow({ projectRoot: fx.projectRoot, boundaryPath: fx.next.boundaryPath, actor: "operator", reason: "upgrade the legacy evidence window" }); }
      catch (error) { message = (error as Error).message; }
      expect(message).toMatch(/rolled back/i);
      expect(snapshot(fx.projectRoot)).toEqual(before);
      const kept = /foreign \.guild writes kept: (.+)$/.exec(message)?.[1].split(", ") ?? [];
      expect(kept.length).toBeGreaterThan(0);
      for (const rel of kept) expect(existsSync(join(fx.projectRoot, rel))).toBe(true);
    } finally { rename.mockRestore(); fx.cleanup(); }
  });
});
