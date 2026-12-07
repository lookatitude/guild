/**
 * src/domains/lifecycle/runs/record/run-provenance.ts — run path helpers and the
 * U6 run-provenance snapshots (resolved settings, plugin config), split from
 * run-lifecycle.ts.
 */
import * as crypto from "crypto";
import * as fsNode from "fs";
import * as path from "path";
import { checkContained, isRefused, isWithin } from "../../../kernel";
import { resolveSettings } from "../../../config";
import { GUILD_DIR_NAME } from "../../../state";
import type { ResolvedSettingsSnapshot } from "./runstart-preflight";
import { scrubbedWrite, type ScrubbedWriteResult, type ScrubSurface } from "../../../security";
import { durableGuildDir } from "../../../state";
import {
  presentOnDisk,
  RESOLVED_SETTINGS_DIGEST_FILE,
  resolvedSettingsDigestRecord,
  verifyResolvedSettingsDigest,
} from "../../../state";
import type { RunLifecycleEnv, StartRunOpts } from "./run-lifecycle";

// ── Path helpers (all relative to the run's .guild/ base = opts.root) ─────────

export function runDir(root: string, runId: string): string {
  return path.join(durableGuildDir(root), "runs", runId);
}
export function runYamlPath(root: string, runId: string): string {
  return path.join(runDir(root, runId), "run.yaml");
}
export function provenancePath(root: string, runId: string): string {
  return path.join(runDir(root, runId), "provenance.json");
}
export function logsDir(root: string, runId: string): string {
  return path.join(runDir(root, runId), "logs");
}
export function resolvedSettingsPath(root: string, runId: string): string {
  return path.join(runDir(root, runId), "resolved-settings.json");
}
export function resolvedSettingsDigestPath(root: string, runId: string): string {
  return path.join(runDir(root, runId), RESOLVED_SETTINGS_DIGEST_FILE);
}
export function pluginConfigSnapshotPath(root: string, runId: string): string {
  return path.join(runDir(root, runId), "plugin-config-snapshot.json");
}
export function capabilityRunStartSnapshotPath(root: string, runId: string): string {
  return path.join(runDir(root, runId), "capability", "run-start-snapshot.json");
}
/** Trace log_ref recorded into provenance — a POSIX-style .guild-relative pointer. */
export function logRefFor(runId: string): string {
  return `${GUILD_DIR_NAME}/runs/${runId}/logs/v1.4-events.jsonl`;
}

// ── U6 — Run-provenance helpers ───────────────────────────────────────────────

/**
 * Validate that a runId is safe to use as a single directory-name component
 * inside .guild/runs/. Mirrors the identical check in promote-upstream.ts
 * (validateRunId) — any change here should be reflected there and vice versa.
 *
 * Rejects: empty/whitespace, NUL byte, absolute path prefix, path separators
 * (/ or \), lone ".", ".." prefix, or any occurrence of "..".
 *
 * Returns true iff the runId is safe.
 */
export function validateRunId(runId: string): boolean {
  if (!runId || !runId.trim()) return false;
  if (runId.includes("\x00")) return false;
  if (runId.startsWith("/") || runId.startsWith("\\")) return false;
  if (runId.includes("/") || runId.includes("\\")) return false;
  if (runId === ".") return false;
  if (runId === ".." || runId.startsWith("..")) return false;
  if (runId.includes("..")) return false;
  return true;
}

/**
 * Assert that `target` is a strict subdirectory of `base`.
 *
 * MIGRATED to the shared path-containment primitive, and this one was a real
 * defect rather than a tidy-up. The version here was PURELY LEXICAL —
 * `path.resolve` plus `startsWith(base + path.sep)` — which is string algebra and
 * knows nothing about symlinks: a symlinked `.guild/runs` walked straight through
 * it while it reported success, guarding a `mkdirSync` + write. That is exactly the
 * defect the resolver lane rated CRITICAL, sitting in a tenth home nobody had swept.
 *
 * It was found by the rail's `lexical-guard` signal, which exists precisely for
 * this: the climb and bounded-write signals find code someone has ALREADY fixed
 * once (reaching for `realpath` means they already knew). A purely lexical guard is
 * the state BEFORE anyone knows.
 *
 * `policy: "physical"` matches this file's contract: a run tree whose realpath is
 * load-bearing provenance must be physically real.
 */
function assertContained(target: string, cwd: string, label: string): void {
  // THE ROOT IS THE PROJECT ROOT, NOT THE RUNS BASE — and the difference is the
  // whole of task #33.
  //
  // Passing `runsBase` made `.guild/runs` the primitive's ROOT, and the primitive
  // permits its own root to be a symlink (it is resolved separately, so its
  // link-ness is already accounted for). So `.guild/runs -> /elsewhere` was
  // ACCEPTED here while `station-signals.ts` and `promote-upstream.ts` refused the
  // identical shape. Two peer writers into one run tree, two strictnesses.
  //
  // THE DECISION, AND THE EVIDENCE FOR IT. `station-signals.ts` has refused a
  // symlinked `.guild`, `.guild/runs`, run root and kind dir since before any of
  // this migration, deliberately and with its reason written down: a bare
  // `mkdirSync(runsContainer, {recursive:true})` follows the link and "makes the
  // external target the authoritative realpath". Run records are provenance, and
  // provenance whose location is redirectable is not provenance.
  //
  // `run-lifecycle.ts` and `promote-upstream.ts` were both purely LEXICAL before
  // migration — blind to symlinks, neither permitting nor refusing. So the
  // permissive reading here was never a contract this file kept; it was an artifact
  // of the root I chose while migrating it. One writer thought about this and
  // refused; two were blind. The considered answer wins.
  const r = checkContained(cwd, target, { policy: "physical" });
  if (isRefused(r)) {
    throw new Error(
      `[run-lifecycle] ${label}: resolved path "${path.resolve(target)}" escapes the ` +
        `project root "${path.resolve(cwd)}" [${r.code}] — ${r.detail}`
    );
  }
  // The original also required a STRICT subdirectory of the RUNS BASE — which is
  // now a different path from the containment root, so it is spelled explicitly.
  // Containment permits equality; this rule does not.
  const runsBase = path.resolve(durableGuildDir(cwd), "runs");
  const resolvedTarget = path.resolve(target);
  if (resolvedTarget === runsBase || !isWithin(resolvedTarget, runsBase)) {
    throw new Error(
      `[run-lifecycle] ${label}: resolved path "${resolvedTarget}" is not a strict ` +
        `subdirectory of the runs base "${runsBase}"`
    );
  }
}

/**
 * Minimal fs surface accepted by writeResolvedSettingsSnapshot and
 * readResolvedSettingsSnapshot. Callers may pass the RunLifecycleEnv.fs seam
 * (in-memory for tests) or omit it to use the real node fs.
 *
 * NOTE: mirrors the `scrubbedWriteDurable?` on RunLifecycleEnv.fs so that
 * startRun can pass `env.fs` directly — createRealEnv wires that field, which
 * means the resolved-settings.json write is scrubbed on the REAL start-run path.
 */
export interface ProvenanceFsSeam {
  writeFile(absPath: string, contents: string): void;
  readFile(absPath: string): string | null;
  /**
   * HK-06: scrub-then-write for provenance-class files (resolved-settings.json).
   * When present, `writeResolvedSettingsSnapshot` uses this INSTEAD of `writeFile`.
   * Fail-CLOSED: on scrub failure the file MUST NOT land on disk.
   * Signature mirrors RunLifecycleEnv.fs.scrubbedWriteDurable so startRun can
   * pass env.fs directly (createRealEnv already wires this field).
   * Tests inject a fake; real seam wires the real `scrubbedWrite`.
   */
  scrubbedWriteDurable?(
    outPath: string,
    contents: string,
    surface: ScrubSurface,
    runDir: string,
    runId: string,
  ): ScrubbedWriteResult;
}

/** Real-fs implementation of ProvenanceFsSeam (used when no seam is injected). */
function realProvenanceFsSeam(): ProvenanceFsSeam {
  return {
    writeFile(absPath: string, contents: string): void {
      fsNode.mkdirSync(path.dirname(absPath), { recursive: true });
      fsNode.writeFileSync(absPath, contents, "utf8");
    },
    readFile(absPath: string): string | null {
      try {
        return fsNode.readFileSync(absPath, "utf8");
      } catch {
        return null;
      }
    },
    // HK-06: real scrubbed write wired for resolved-settings.json (fail-CLOSED).
    scrubbedWriteDurable(outPath: string, contents: string, surface: ScrubSurface, runDir: string, runId: string): ScrubbedWriteResult {
      return scrubbedWrite(outPath, contents, { surface, runDir, runId });
    },
  };
}

/**
 * Options for writeResolvedSettingsSnapshot.
 * `cwd` is the project/workspace root (the .guild/ write base).
 * `fs`  is an optional injected fs seam; defaults to real node fs.
 * `resolvedAtRef` is the ref to stamp into resolved_at_ref; defaults to the
 *   runId — this keeps the function deterministic and Date.now-free.
 */
export interface WriteSnapshotOpts {
  cwd: string;
  fs?: ProvenanceFsSeam;
  resolvedAtRef?: string;
}

/**
 * Persist the ResolvedSettingsSnapshot to .guild/runs/<runId>/resolved-settings.json.
 *
 * - Sets resolved_at_ref to the passed `resolvedAtRef` (or the runId when omitted).
 * - Does NOT mutate the input snapshot.
 * - Returns the absolute path written.
 *
 * U6 contract: the orchestrator calls runStartPreflight (U3) to get the snapshot,
 * then passes result.snapshot to startRun (or calls writeResolvedSettingsSnapshot
 * directly). The resolvedAtRef is stamped here so U3 stays Date.now-free.
 */
export function writeResolvedSettingsSnapshot(
  runId: string,
  snapshot: ResolvedSettingsSnapshot,
  opts: WriteSnapshotOpts
): string {
  if (!validateRunId(runId)) {
    throw new Error(
      `[run-lifecycle] writeResolvedSettingsSnapshot: invalid runId ${JSON.stringify(runId)} — ` +
        `must be a non-empty single path component with no separators, no "..", not ".", not absolute`
    );
  }
  const { cwd, fs: fsSeam, resolvedAtRef } = opts;
  const fs = fsSeam ?? realProvenanceFsSeam();
  const outPath = resolvedSettingsPath(cwd, runId);

  // Containment assertion: outPath must be a strict subdir of .guild/runs/.
  // Catches any edge case that slips past validateRunId on unusual platforms.
  const runsBase = path.resolve(durableGuildDir(cwd), "runs");
  assertContained(outPath, cwd, "writeResolvedSettingsSnapshot");

  // Build the on-disk record — resolved_at_ref is set here, not in U3.
  // We shallow-spread to avoid mutating the caller's snapshot.
  // resolved_at_ref is declared `null` in the pre-write interface (U3 contract:
  // the field is null until U6 fills it in). We override it on write via a cast;
  // the JSON on disk has the real string value.
  const onDisk = {
    ...snapshot,
    resolved_at_ref: (resolvedAtRef ?? runId) as unknown as null,
  } satisfies ResolvedSettingsSnapshot;

  const serialized = JSON.stringify(onDisk, null, 2) + "\n";
  // HK-06: route resolved-settings.json through scrubbedWrite.
  // Uses scrubbedWriteDurable (same seam as RunLifecycleEnv.fs + createRealEnv),
  // so the real start-run path IS scrubbed — not just injected-seam tests.
  if (fs.scrubbedWriteDurable) {
    const runDir = path.join(durableGuildDir(cwd), "runs", runId);
    const result = fs.scrubbedWriteDurable(outPath, serialized, "config", runDir, runId);
    if (result.blocked) {
      process.stderr.write(
        `[run-lifecycle] WARN: resolved-settings.json write BLOCKED by secret scrub ` +
          `(fail-CLOSED) for run ${runId}. Security event emitted.\n`,
      );
    }
  } else {
    fs.writeFile(outPath, serialized);
  }
  // #146: bind the WHOLE file. Hash the bytes that landed (the scrubber may have
  // rewritten them), so readers verify exactly what they will parse. A blocked
  // write left no snapshot, so there is nothing to bind.
  const landed = fs.readFile(outPath);
  if (landed !== null) {
    fs.writeFile(resolvedSettingsDigestPath(cwd, runId), resolvedSettingsDigestRecord(landed));
  } else if (presentOnDisk(outPath)) {
    // A snapshot that landed but cannot be read back would stay unbound and
    // later read as a legacy run. Refuse to start the run instead.
    throw new ResolvedSettingsIntegrityError(runId);
  }
  return outPath;
}

/**
 * #146: thrown when a run's `resolved-settings.json` no longer matches the
 * digest recorded at run start. The snapshot is not authority for anything.
 */
export class ResolvedSettingsIntegrityError extends Error {
  constructor(readonly runId: string) {
    super(
      `[run-lifecycle] resolved-settings.json for run ${runId} does not match the ` +
        `digest recorded at run start (${RESOLVED_SETTINGS_DIGEST_FILE}); refusing to use it`,
    );
    this.name = "ResolvedSettingsIntegrityError";
  }
}

function hashOptionalFile(env: RunLifecycleEnv, file: string): string | null {
  const raw = env.fs.readFile(file);
  return raw === null ? null : crypto.createHash("sha256").update(raw).digest("hex");
}

function derivePluginIdentity(start: StartRunOpts, env: RunLifecycleEnv): {
  version: string;
  ref: string;
  commandSurfaceVersion: string | null;
} {
  const pluginManifestPath = path.join(start.root, ".claude-plugin", "plugin.json");
  const pluginManifest = env.fs.readFile(pluginManifestPath);
  let manifestVersion: string | null = null;
  if (pluginManifest !== null) {
    try {
      const parsed = JSON.parse(pluginManifest) as Record<string, unknown>;
      manifestVersion = typeof parsed["version"] === "string" ? parsed["version"] : null;
    } catch {
      // A malformed manifest must not make run start fail; the immutable hash
      // remains useful while the version truthfully degrades to unknown.
    }
  }
  const manifestHash = pluginManifest === null
    ? null
    : crypto.createHash("sha256").update(pluginManifest).digest("hex");
  const commandSurfaceHash = hashOptionalFile(env, path.join(start.root, "command-src", "command-registry.json"));
  return {
    version: start.plugin_identity?.version ?? manifestVersion ?? "unknown",
    ref: start.plugin_identity?.ref ?? (manifestHash ? `sha256:${manifestHash}` : "unknown"),
    commandSurfaceVersion: start.plugin_identity?.command_surface_version ??
      (commandSurfaceHash ? `sha256:${commandSurfaceHash}` : null),
  };
}

/**
 * Freeze the analysis-facing plugin/config identity alongside resolved settings.
 * The record intentionally contains only the closed-key resolved snapshot,
 * hashes, and capability categories; it is scrubbed through the same fail-closed
 * config surface as resolved-settings.json.
 */
export function writePluginConfigSnapshot(
  runId: string,
  snapshot: ResolvedSettingsSnapshot,
  start: StartRunOpts,
  env: RunLifecycleEnv,
): string {
  if (!validateRunId(runId)) {
    throw new Error(`[run-lifecycle] writePluginConfigSnapshot: invalid runId ${JSON.stringify(runId)}`);
  }
  const outPath = pluginConfigSnapshotPath(start.root, runId);
  assertContained(outPath, start.root, "writePluginConfigSnapshot");
  // Frozen at run start: once run.yaml or the snapshot exists, a later call
  // (changed settings, a new secret) must never replace or backfill it. A
  // scrub-blocked start stays snapshot-less rather than gaining a post-start one.
  if (env.fs.exists(outPath) || env.fs.exists(runYamlPath(start.root, runId))) {
    throw new Error(
      `[run-lifecycle] writePluginConfigSnapshot: the plugin config snapshot for ${runId} is frozen at run start; refusing to write it again`,
    );
  }
  const host = env.resolveHost(start.host_requested);
  const identity = start.session_identity ?? {};
  const pluginIdentity = derivePluginIdentity(start, env);
  const record = {
    schema_version: "guild.plugin_config_snapshot.v1",
    run_id: runId,
    captured_at: env.now(),
    effective: snapshot.effective,
    config_source_layers: snapshot.source_chain,
    plugin: {
      version: pluginIdentity.version,
      ref: pluginIdentity.ref,
    },
    host_adapter: {
      requested: host.requested,
      resolved: host.resolved,
      capabilities_ref: host.capabilities_ref ?? null,
    },
    registry_hashes: {
      skills: hashOptionalFile(env, path.join(durableGuildDir(start.root), "skills", "registry.yaml")),
      agents: hashOptionalFile(env, path.join(durableGuildDir(start.root), "agents", "registry.yaml")),
    },
    command_surface_version: pluginIdentity.commandSurfaceVersion,
    redaction_policy: "scrubbed-config-v1",
    environment_capabilities: {
      dispatch: snapshot.dispatch,
      execution_target: identity.execution_target ?? null,
      native_adapter: identity.native_adapter
        ? {
            family: identity.native_adapter.family,
            surface: identity.native_adapter.surface,
            adapter_id: identity.native_adapter.adapter_id,
            adapter_version: identity.native_adapter.adapter_version,
          }
        : null,
      handshake: identity.handshake
        ? { family: identity.handshake.family, surface: identity.handshake.surface ?? null }
        : null,
      active_model: identity.active_model ?? null,
    },
  };
  const serialized = JSON.stringify(record, null, 2) + "\n";
  if (env.fs.scrubbedWriteDurable) {
    const result = env.fs.scrubbedWriteDurable(
      outPath,
      serialized,
      "config",
      runDir(start.root, runId),
      runId,
    );
    if (result.blocked) {
      process.stderr.write(
        `[run-lifecycle] WARN: plugin-config-snapshot.json write BLOCKED by secret scrub ` +
          `(fail-CLOSED) for run ${runId}. Analysis eligibility will remain false.\n`,
      );
    }
  } else {
    env.fs.writeFile(outPath, serialized);
  }
  return outPath;
}

/**
 * Read back the ResolvedSettingsSnapshot for a run. Returns null when the file
 * does not exist or is not valid JSON (default-safe — mid-run consumers degrade
 * gracefully rather than crashing on missing provenance).
 *
 * #146: THROWS `ResolvedSettingsIntegrityError` when the run-start digest
 * sidecar exists and does not match the bytes read. A run with no sidecar
 * (started before #146) reads as before.
 *
 * AC-10 consumer contract: phase skills call this when CONTINUING a run so
 * mid-run config edits don't silently change behavior. The snapshot was locked
 * in at startRun; this read-back restores it.
 */
export function readResolvedSettingsSnapshot(
  runId: string,
  opts: { cwd: string; fs?: ProvenanceFsSeam }
): ResolvedSettingsSnapshot | null {
  if (!validateRunId(runId)) return null;
  const { cwd, fs: fsSeam } = opts;
  const fs = fsSeam ?? realProvenanceFsSeam();
  const filePath = resolvedSettingsPath(cwd, runId);

  // Containment assertion: filePath must be a strict subdir of .guild/runs/.
  // Return null rather than throwing — read callers degrade gracefully.
  const runsBase = path.resolve(durableGuildDir(cwd), "runs");
  try {
    assertContained(filePath, cwd, "readResolvedSettingsSnapshot");
  } catch {
    return null;
  }

  // #146: the seam maps every read error to null. Only a file that is really
  // gone (ENOENT) may read as "no snapshot" / "no sidecar"; an unreadable one is
  // an unverifiable binding and fails closed.
  const sidecarPath = resolvedSettingsDigestPath(cwd, runId);
  const sidecarRead = fs.readFile(sidecarPath);
  const sidecar = sidecarRead ?? (presentOnDisk(sidecarPath) ? "" : null);
  const raw = fs.readFile(filePath);
  if (raw === null) {
    if (sidecar !== null || presentOnDisk(filePath)) throw new ResolvedSettingsIntegrityError(runId);
    return null;
  }
  if (verifyResolvedSettingsDigest(raw, sidecar) === "mismatch") {
    throw new ResolvedSettingsIntegrityError(runId);
  }
  try {
    return JSON.parse(raw) as ResolvedSettingsSnapshot;
  } catch {
    return null;
  }
}

// ── SC-D workspace-knowledge config reader (B1 §3 schema delta) ──────────────

export interface WorkspaceKnowledgeConfig {
  /** Existing key — "no monolithic root code wiki". Default false when absent. */
  root_wiki: boolean;
  /** NEW (SC-D) — "root MAY hold durable cross-project knowledge". Default true. */
  workspace_knowledge: boolean;
  /** NEW (OQ2 rollback) — workspace-learn fan-out posture. Default "auto". */
  learn_fanout: "auto" | "plan-only";
}

const WORKSPACE_KNOWLEDGE_DEFAULTS: WorkspaceKnowledgeConfig = {
  root_wiki: false,
  workspace_knowledge: true,
  learn_fanout: "auto",
};

/**
 * Read the three workspace-knowledge keys from <root>/.guild/workspace.json.
 * Lenient + default-safe-when-absent: a missing file, missing keys, or a
 * malformed value all resolve to the documented defaults without throwing.
 */
export function readWorkspaceKnowledgeConfig(root: string): WorkspaceKnowledgeConfig {
  let parsed: Record<string, unknown> = {};
  try {
    const raw = fsNode.readFileSync(path.join(durableGuildDir(root), "workspace.json"), "utf8");
    const obj = JSON.parse(raw);
    if (obj && typeof obj === "object") parsed = obj as Record<string, unknown>;
  } catch {
    return { ...WORKSPACE_KNOWLEDGE_DEFAULTS };
  }
  const rootWiki =
    typeof parsed["root_wiki"] === "boolean"
      ? (parsed["root_wiki"] as boolean)
      : WORKSPACE_KNOWLEDGE_DEFAULTS.root_wiki;
  const wsKnowledge =
    typeof parsed["workspace_knowledge"] === "boolean"
      ? (parsed["workspace_knowledge"] as boolean)
      : WORKSPACE_KNOWLEDGE_DEFAULTS.workspace_knowledge;
  const fanoutRaw = parsed["learn_fanout"];
  const learnFanout: "auto" | "plan-only" =
    fanoutRaw === "auto" || fanoutRaw === "plan-only"
      ? fanoutRaw
      : WORKSPACE_KNOWLEDGE_DEFAULTS.learn_fanout;
  return { root_wiki: rootWiki, workspace_knowledge: wsKnowledge, learn_fanout: learnFanout };
}

/**
 * Read `record_status_runs` (OQ6 rollback switch) via the settings resolver.
 * Default true when absent. When false, /guild:status reverts to pure-read
 * (no run written) — B3 owns that wiring; this reader only surfaces the key.
 *
 * Inherits from workspace settings when the project is a child of a workspace
 * (the resolver's 5-layer chain applies). A child without its own
 * record_status_runs will receive the workspace value, or the built-in default
 * (true) when absent from all layers.
 */
export function readRecordStatusRuns(root: string): boolean {
  try {
    const { config } = resolveSettings({ cwd: root });
    return config.record_status_runs;
  } catch {
    return true;
  }
}
