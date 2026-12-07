/**
 * Running a project tool: `guild tool run`, `guild tool mcp` (the MCP broker),
 * `guild tool dry-run` and `guild tool approve`.
 *
 * Every call passes the same gates, in this order, and the first refusal wins:
 *   1. layout 3 activation for the root;
 *   2. the tool resolves (project, then workspace scope: workspace);
 *   3. the host's PreToolUse deny is verified (config: toolHostGate);
 *   4. authority: the session, or a worker's live assignment listing the tool;
 *   5. the approval pin matches the digest of the whole execution manifest;
 *   6. arguments match the declared schema (command tools);
 *   7. confinement: a sandbox provider, or the approval's unconfined line.
 * Only then does the command start, inside the sandbox.
 */

import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { toolHostGate } from "../../config";
import {
  approvalDigest,
  approvalSummary,
  buildExecutionManifest,
  HOST_SANDBOX_LAUNCHERS,
  planConfinement,
  PROPOSED_TOOL_PREFIX,
  readToolManifest,
  SANDBOX_PROVIDERS,
  selectSandboxProvider,
  TOOL_NAME_RE,
  validateToolArgs,
  verifyToolApproval,
  writeToolApproval,
  type ConfinementSpec,
  type HostSandboxLauncher,
  type SandboxProvider,
  type ToolApproval,
  type ToolExecutionManifest,
  type ToolManifest,
} from "../../security";
import { createGuildStorage, discoverGuild, layout3Active, layout3InactiveReason, LAYOUT_3_ACTIVATION, type LayoutActivation } from "../../state";
import { findCapability, toolDirOf } from "../../teams";
import { admitToolRun, isWorkerEnv } from "./tool-admission";
import { GUILD_DIR_NAME } from "../../state";
import { processEnv } from "../../state";

export type ToolRefusalStage =
  | "inactive"
  | "not_found"
  | "host"
  | "authority"
  | "approval"
  | "kind"
  | "arguments"
  | "confinement";

export interface ToolRefusal {
  ok: false;
  stage: ToolRefusalStage;
  reason: string;
}

export interface ToolGateOptions {
  cwd: string;
  name: string;
  env?: NodeJS.ProcessEnv;
  activation?: LayoutActivation;
  /** Platform providers to try after the host's own (tests narrow this). */
  providers?: readonly SandboxProvider[];
  launchers?: readonly HostSandboxLauncher[];
  platform?: string;
}

export interface PreparedLaunch {
  ok: true;
  root: string;
  manifest: ToolManifest;
  exec: ToolExecutionManifest;
  digest: string;
  confinement: string;
  argv: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
}

const refuse = (stage: ToolRefusalStage, reason: string): ToolRefusal => ({ ok: false, stage, reason });

/** Resolve a declared path against the project root; absolute paths stay as written. */
function declared(root: string, p: string): string {
  return path.isAbsolute(p) ? p : path.resolve(root, p);
}

function childEnv(root: string, name: string, scratch: string, manifest: ToolManifest, parent: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    PATH: parent["PATH"] ?? "/usr/bin:/bin",
    HOME: scratch,
    TMPDIR: scratch,
    LANG: parent["LANG"] ?? "C.UTF-8",
    GUILD_TOOL_NAME: name,
    GUILD_PROJECT_ROOT: root,
  };
  for (const k of manifest.env) if (parent[k] !== undefined) env[k] = parent[k];
  return env;
}

function confinementFor(
  root: string,
  toolDir: string,
  manifest: ToolManifest,
  exec: ToolExecutionManifest,
  approval: Pick<ToolApproval, "unconfined"> | null,
  hostId: string | null,
  opts: ToolGateOptions,
  extraArgs: readonly string[],
): { ok: true; argv: string[]; label: string; scratch: string } | ToolRefusal {
  const provider = selectSandboxProvider(hostId, opts.providers ?? SANDBOX_PROVIDERS, opts.launchers ?? HOST_SANDBOX_LAUNCHERS);
  const plan = planConfinement(provider, approval, opts.platform ?? process.platform);
  if (plan.mode === "refused") return refuse("confinement", plan.reason);
  const scratch = createGuildStorage(root, { activeRoot: root, profile: "standalone" }).temporary(undefined, "tools", manifest.name);
  fs.mkdirSync(scratch, { recursive: true });
  const argv = [exec.interpreter.path, path.join(toolDir, manifest.command), ...manifest.args, ...extraArgs];
  if (plan.mode === "unconfined") return { ok: true, argv, label: "unconfined", scratch };
  const spec: ConfinementSpec = {
    argv,
    cwd: root,
    readPaths: [toolDir, ...manifest.read_paths.map((p) => declared(root, p))],
    writePaths: [scratch, ...manifest.write_paths.map((p) => declared(root, p))],
    network: manifest.network,
  };
  return { ok: true, argv: plan.provider.wrap(spec).argv, label: plan.provider.id, scratch };
}

/** Gates 1-5 and 7 for an approved tool; the caller checks kind and arguments. */
export function prepareToolLaunch(opts: ToolGateOptions, expectKind: ToolManifest["kind"]): PreparedLaunch | ToolRefusal {
  const env = opts.env ?? processEnv();
  const root = discoverGuild(opts.cwd).activeRoot;
  const activation = opts.activation ?? LAYOUT_3_ACTIVATION;
  if (!layout3Active(root, activation)) return refuse("inactive", layout3InactiveReason(root, activation));
  if (!TOOL_NAME_RE.test(opts.name)) return refuse("not_found", `not a tool name: ${opts.name}`);
  const entry = findCapability(root, "tool", opts.name);
  if (entry === null) return refuse("not_found", `no approved-or-pending tool named ${opts.name} in this project or its workspace`);
  const host = toolHostGate(env);
  if (!host.ok) return refuse("host", host.reason);
  const admitted = admitToolRun({ root, env, tool: opts.name });
  if (!admitted.ok) return refuse("authority", admitted.reason);
  const toolDir = toolDirOf(entry);
  const verdict = verifyToolApproval(toolDir, env);
  if (!verdict.ok) return refuse("approval", verdict.reason);
  if (verdict.manifest.kind !== expectKind) {
    return refuse("kind", `${opts.name} is a ${verdict.manifest.kind} tool; use \`guild tool ${verdict.manifest.kind === "mcp" ? "mcp" : "run"} ${opts.name}\``);
  }
  const c = confinementFor(root, toolDir, verdict.manifest, verdict.exec, verdict.approval, host.host, opts, []);
  if (!c.ok) return c;
  return {
    ok: true,
    root,
    manifest: verdict.manifest,
    exec: verdict.exec,
    digest: verdict.digest,
    confinement: c.label,
    argv: c.argv,
    cwd: root,
    env: childEnv(root, opts.name, c.scratch, verdict.manifest, env),
    timeoutMs: verdict.manifest.timeout * 1000,
  };
}

export type ToolRunResult =
  | { ok: true; exitCode: number; stdout: string; stderr: string; confinement: string; digest: string; timedOut: boolean }
  | ToolRefusal;

/** `guild tool run <name>`: arguments go to the tool as JSON on stdin. */
export function runProjectTool(opts: ToolGateOptions & { args?: unknown }): ToolRunResult {
  const launch = prepareToolLaunch(opts, "command");
  if (!launch.ok) return launch;
  const args = validateToolArgs(launch.manifest.args_schema, opts.args);
  if (!args.ok) return refuse("arguments", args.reason);
  return execute(launch, JSON.stringify(args.args));
}

function execute(launch: Pick<PreparedLaunch, "argv" | "cwd" | "env" | "timeoutMs" | "confinement" | "digest">, stdin: string): ToolRunResult {
  const [cmd, ...rest] = launch.argv;
  const r = spawnSync(cmd as string, rest, {
    cwd: launch.cwd,
    env: launch.env,
    input: stdin,
    encoding: "utf8",
    timeout: launch.timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
  });
  const timedOut = (r.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT";
  return {
    ok: true,
    exitCode: r.status ?? 1,
    stdout: r.stdout ?? "",
    stderr: (r.stderr ?? "") + (r.error && !timedOut ? `\n${r.error.message}` : ""),
    confinement: launch.confinement,
    digest: launch.digest,
    timedOut,
  };
}

/**
 * `guild tool mcp <name>`: the only way an mcp tool starts. The host config entry
 * runs this broker; it checks the approval over the server's execution manifest
 * and starts the server inside the tool sandbox with the broker's stdio.
 */
export function launchMcpTool(opts: ToolGateOptions): { ok: true; child: ChildProcess; confinement: string; digest: string } | ToolRefusal {
  const launch = prepareToolLaunch(opts, "mcp");
  if (!launch.ok) return launch;
  const [cmd, ...rest] = launch.argv;
  const child = spawn(cmd as string, rest, { cwd: launch.cwd, env: launch.env, stdio: "inherit" });
  return { ok: true, child, confinement: launch.confinement, digest: launch.digest };
}

/**
 * `guild tool dry-run proposed-<name>`: run a draft before approval. A draft is
 * unapproved code, so it runs only inside a sandbox provider (never unconfined)
 * and only on a verified host.
 */
export function dryRunProposedTool(opts: ToolGateOptions & { args?: unknown }): ToolRunResult {
  const env = opts.env ?? processEnv();
  const root = discoverGuild(opts.cwd).activeRoot;
  const activation = opts.activation ?? LAYOUT_3_ACTIVATION;
  if (!layout3Active(root, activation)) return refuse("inactive", layout3InactiveReason(root, activation));
  if (isWorkerEnv(env)) return refuse("authority", "a worker does not dry-run drafts; the session that drafted the tool does");
  const host = toolHostGate(env);
  if (!host.ok) return refuse("host", host.reason);
  const toolDir = proposedDir(root, opts.name);
  if (!fs.existsSync(toolDir)) return refuse("not_found", `no draft at ${GUILD_DIR_NAME}/tools/${PROPOSED_TOOL_PREFIX}${opts.name}`);
  let manifest: ToolManifest;
  let exec: ToolExecutionManifest;
  try {
    manifest = readToolManifest(toolDir);
    exec = buildExecutionManifest(toolDir, manifest, env);
  } catch (err) {
    return refuse("approval", err instanceof Error ? err.message : String(err));
  }
  if (manifest.kind !== "command") return refuse("kind", "only command tools dry-run; an mcp draft is checked at approval");
  const args = validateToolArgs(manifest.args_schema, opts.args);
  if (!args.ok) return refuse("arguments", args.reason);
  // `null` approval: no unconfined line can exist for a draft.
  const c = confinementFor(root, toolDir, manifest, exec, null, host.host, opts, []);
  if (!c.ok) return c;
  return execute(
    { argv: c.argv, cwd: root, env: childEnv(root, manifest.name, c.scratch, manifest, env), timeoutMs: manifest.timeout * 1000, confinement: c.label, digest: approvalDigest(exec) },
    JSON.stringify(args.args),
  );
}

function proposedDir(root: string, name: string): string {
  return createGuildStorage(root, { activeRoot: root, profile: "standalone" }).definition("tools", `${PROPOSED_TOOL_PREFIX}${name}`);
}

function liveDir(root: string, name: string): string {
  return createGuildStorage(root, { activeRoot: root, profile: "standalone" }).definition("tools", name);
}

export type ApproveResult =
  | { ok: true; tool: string; digest: string; registered: boolean; unconfined: readonly string[]; summary: string[] }
  | { ok: false; reason: string; summary?: string[] };

/**
 * Approve a tool: show the approver the exact command and declared paths (and,
 * where no sandbox exists, the unconfined line as its own line), pin the digest
 * on their yes, and register a draft by moving it into place. A person's step:
 * a worker is refused, and the CLI also requires a terminal.
 */
export function approveTool(opts: {
  cwd: string;
  name: string;
  approver: string;
  confirm: (summary: readonly string[]) => boolean;
  env?: NodeJS.ProcessEnv;
  activation?: LayoutActivation;
  providers?: readonly SandboxProvider[];
  launchers?: readonly HostSandboxLauncher[];
  platform?: string;
  now?: () => string;
}): ApproveResult {
  const env = opts.env ?? processEnv();
  const root = discoverGuild(opts.cwd).activeRoot;
  const activation = opts.activation ?? LAYOUT_3_ACTIVATION;
  if (!layout3Active(root, activation)) return { ok: false, reason: layout3InactiveReason(root, activation) };
  if (isWorkerEnv(env)) return { ok: false, reason: "a worker cannot approve a tool; approval is a person's step" };
  const name = opts.name.startsWith(PROPOSED_TOOL_PREFIX) ? opts.name.slice(PROPOSED_TOOL_PREFIX.length) : opts.name;
  if (!TOOL_NAME_RE.test(name)) return { ok: false, reason: `not a tool name: ${name}` };
  const draft = proposedDir(root, name);
  const live = liveDir(root, name);
  const fromDraft = fs.existsSync(draft);
  if (fromDraft && fs.existsSync(live)) return { ok: false, reason: `both ${PROPOSED_TOOL_PREFIX}${name} and ${name} exist; remove one first` };
  const toolDir = fromDraft ? draft : live;
  if (!fs.existsSync(toolDir)) return { ok: false, reason: `no tool ${name} (or draft) in this project` };
  let exec: ToolExecutionManifest;
  try {
    exec = buildExecutionManifest(toolDir, readToolManifest(toolDir), env);
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
  const platform = opts.platform ?? process.platform;
  const provider = selectSandboxProvider(null, opts.providers ?? SANDBOX_PROVIDERS, opts.launchers ?? HOST_SANDBOX_LAUNCHERS);
  const unconfinedHere = provider === null;
  const summary = approvalSummary(exec, unconfinedHere);
  if (!opts.confirm(summary)) return { ok: false, reason: "not approved", summary };
  const digest = approvalDigest(exec);
  writeToolApproval(toolDir, { tool: name, digest, approver: opts.approver, unconfined: unconfinedHere ? [platform] : [], now: opts.now });
  if (fromDraft) fs.renameSync(draft, live);
  return { ok: true, tool: name, digest, registered: fromDraft, unconfined: unconfinedHere ? [platform] : [], summary };
}
