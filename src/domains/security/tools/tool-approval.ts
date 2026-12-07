/**
 * Project tool approval: one digest over the whole execution manifest.
 *
 * The digest covers the command, fixed arguments, argument schema, environment
 * variable names, the interpreter's resolved path and version, the bytes of the
 * script and of every declared dependency, the declared paths, the network
 * policy and the timeout. Any change to any of them voids the approval: the tool
 * is refused until a person approves it again.
 *
 * `approval.json` is written only by `guild tool approve`, which needs a person
 * at a terminal. The PreToolUse guard refuses a model write to it (tool-guard.ts).
 */

import { spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { canonicalYaml, sha256Hex } from "../../kernel";
import { processEnv } from "../../state";
import {
  readToolManifest,
  TOOL_APPROVAL_FILE,
  ToolManifestError,
  type ToolArgsSchema,
  type ToolManifest,
} from "./tool-manifest";

export const TOOL_APPROVAL_SCHEMA = "guild.tool_approval.v1" as const;
export const TOOL_EXECUTION_SCHEMA = "guild.tool_execution_manifest.v1" as const;
/** The line an approver sees, and must accept separately, to run with no sandbox. */
export const UNCONFINED_LINE = "runs unconfined on this platform";

export interface FileDigest {
  path: string;
  sha256: string;
}

export interface ToolExecutionManifest {
  schema_version: typeof TOOL_EXECUTION_SCHEMA;
  name: string;
  kind: ToolManifest["kind"];
  interpreter: { path: string; version: string };
  command: FileDigest;
  args: readonly string[];
  args_schema: ToolArgsSchema;
  env: readonly string[];
  dependencies: readonly FileDigest[];
  read_paths: readonly string[];
  write_paths: readonly string[];
  network: ToolManifest["network"];
  timeout: number;
}

export interface ToolApproval {
  schema_version: typeof TOOL_APPROVAL_SCHEMA;
  tool: string;
  digest: string;
  approver: string;
  approved_at: string;
  /** Platforms (process.platform values) on which the approver accepted UNCONFINED_LINE. */
  unconfined: readonly string[];
}

export class ToolApprovalError extends Error {}

function sha256File(file: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

/** Resolve an interpreter name on PATH (or an absolute path) to its real file. */
export function resolveInterpreter(name: string, env: NodeJS.ProcessEnv = processEnv()): string | null {
  const candidates = path.isAbsolute(name)
    ? [name]
    : (env["PATH"] ?? "").split(path.delimiter).filter(Boolean).map((dir) => path.join(dir, name));
  for (const c of candidates) {
    try {
      const st = fs.statSync(c);
      if (st.isFile() && (st.mode & 0o111) !== 0) return fs.realpathSync(c);
    } catch {
      /* next */
    }
  }
  return null;
}

const versionCache = new Map<string, string>();

/**
 * The interpreter's version: the first line `--version` prints, or, for a
 * program with no such flag, the sha256 of its bytes. Cached by file identity.
 */
export function interpreterVersion(realPath: string): string {
  const st = fs.statSync(realPath);
  const key = `${realPath}\0${st.size}\0${st.mtimeMs}\0${st.ino}`;
  const hit = versionCache.get(key);
  if (hit !== undefined) return hit;
  const r = spawnSync(realPath, ["--version"], { encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "pipe"] });
  const first = `${r.stdout ?? ""}\n${r.stderr ?? ""}`.split("\n").map((l) => l.trim()).find((l) => l.length > 0);
  const version = r.status === 0 && first !== undefined ? first : `sha256:${sha256File(realPath)}`;
  versionCache.set(key, version);
  return version;
}

/** Build the execution manifest the approval digest covers. Throws ToolApprovalError. */
export function buildExecutionManifest(
  toolDir: string,
  manifest: ToolManifest,
  env: NodeJS.ProcessEnv = processEnv(),
): ToolExecutionManifest {
  const interp = resolveInterpreter(manifest.interpreter, env);
  if (interp === null) throw new ToolApprovalError(`interpreter ${manifest.interpreter} is not installed or not executable`);
  const digestOf = (rel: string, what: string): FileDigest => {
    const abs = path.join(toolDir, rel);
    let real: string;
    try {
      real = fs.realpathSync(abs);
    } catch {
      throw new ToolApprovalError(`${what} ${rel} is missing from the tool folder`);
    }
    // A symlink out of the tool folder would let unpinned bytes run.
    const realDir = fs.realpathSync(toolDir);
    if (real !== realDir && !real.startsWith(realDir + path.sep)) throw new ToolApprovalError(`${what} ${rel} resolves outside the tool folder`);
    return { path: rel, sha256: sha256File(real) };
  };
  return {
    schema_version: TOOL_EXECUTION_SCHEMA,
    name: manifest.name,
    kind: manifest.kind,
    interpreter: { path: interp, version: interpreterVersion(interp) },
    command: digestOf(manifest.command, "command"),
    args: [...manifest.args],
    args_schema: manifest.args_schema,
    env: [...manifest.env].sort(),
    dependencies: [...manifest.dependencies].sort().map((d) => digestOf(d, "dependency")),
    read_paths: [...manifest.read_paths],
    write_paths: [...manifest.write_paths],
    network: manifest.network,
    timeout: manifest.timeout,
  };
}

/** The approval digest: sha256 over the canonical form of the execution manifest. */
export function approvalDigest(exec: ToolExecutionManifest): string {
  return sha256Hex(canonicalYaml(JSON.parse(JSON.stringify(exec)) as unknown));
}

/** What the approver is shown: the exact command, every declared path, the network policy. */
export function approvalSummary(exec: ToolExecutionManifest, unconfinedHere: boolean): string[] {
  const lines = [
    `tool:        ${exec.name} (${exec.kind})`,
    `command:     ${[exec.interpreter.path, exec.command.path, ...exec.args].join(" ")}`,
    `interpreter: ${exec.interpreter.version}`,
    `script:      ${exec.command.path} sha256 ${exec.command.sha256}`,
    ...exec.dependencies.map((d) => `dependency:  ${d.path} sha256 ${d.sha256}`),
    `reads:       ${exec.read_paths.length > 0 ? exec.read_paths.join(", ") : "(nothing outside the tool folder)"}`,
    `writes:      ${exec.write_paths.length > 0 ? exec.write_paths.join(", ") : "(nothing)"}`,
    `network:     ${exec.network}`,
    `timeout:     ${exec.timeout}s`,
  ];
  if (exec.env.length > 0) lines.push(`env names:   ${exec.env.join(", ")}`);
  if (unconfinedHere) lines.push(`UNCONFINED:  ${UNCONFINED_LINE} (${process.platform}); no sandbox provider exists here`);
  return lines;
}

export function approvalPath(toolDir: string): string {
  return path.join(toolDir, TOOL_APPROVAL_FILE);
}

function validateApproval(doc: unknown): ToolApproval | null {
  if (typeof doc !== "object" || doc === null) return null;
  const d = doc as Record<string, unknown>;
  if (d["schema_version"] !== TOOL_APPROVAL_SCHEMA) return null;
  if (typeof d["tool"] !== "string" || typeof d["approver"] !== "string" || typeof d["approved_at"] !== "string") return null;
  if (typeof d["digest"] !== "string" || !/^[0-9a-f]{64}$/.test(d["digest"])) return null;
  const unconfined = d["unconfined"] ?? [];
  if (!Array.isArray(unconfined) || unconfined.some((p) => typeof p !== "string")) return null;
  return {
    schema_version: TOOL_APPROVAL_SCHEMA,
    tool: d["tool"],
    digest: d["digest"],
    approver: d["approver"],
    approved_at: d["approved_at"],
    unconfined: unconfined as string[],
  };
}

export function readToolApproval(toolDir: string): ToolApproval | null {
  try {
    return validateApproval(JSON.parse(fs.readFileSync(approvalPath(toolDir), "utf8")));
  } catch {
    return null;
  }
}

export type ApprovalFailure = "manifest_invalid" | "execution_unresolvable" | "no_approval" | "digest_mismatch";

export type ApprovalVerdict =
  | { ok: true; manifest: ToolManifest; exec: ToolExecutionManifest; digest: string; approval: ToolApproval }
  | { ok: false; code: ApprovalFailure; reason: string; digest?: string };

/** Recompute the digest and compare it with the approval pin. Never throws. */
export function verifyToolApproval(toolDir: string, env: NodeJS.ProcessEnv = processEnv()): ApprovalVerdict {
  let manifest: ToolManifest;
  try {
    manifest = readToolManifest(toolDir);
  } catch (err) {
    return { ok: false, code: "manifest_invalid", reason: err instanceof ToolManifestError ? err.message : String(err) };
  }
  let exec: ToolExecutionManifest;
  try {
    exec = buildExecutionManifest(toolDir, manifest, env);
  } catch (err) {
    return { ok: false, code: "execution_unresolvable", reason: err instanceof Error ? err.message : String(err) };
  }
  const digest = approvalDigest(exec);
  const approval = readToolApproval(toolDir);
  if (approval === null || approval.tool !== manifest.name) {
    return { ok: false, code: "no_approval", digest, reason: `tool ${manifest.name} has no approval pin; a person must run \`guild tool approve ${manifest.name}\`` };
  }
  if (approval.digest !== digest) {
    return {
      ok: false,
      code: "digest_mismatch",
      digest,
      reason: `tool ${manifest.name} changed since it was approved (pinned ${approval.digest.slice(0, 12)}, now ${digest.slice(0, 12)}); its approval is void until a person approves it again`,
    };
  }
  return { ok: true, manifest, exec, digest, approval };
}

/** Write the approval pin. Only the approve command calls this. */
export function writeToolApproval(
  toolDir: string,
  input: { tool: string; digest: string; approver: string; unconfined: readonly string[]; now?: () => string },
): ToolApproval {
  if (input.approver.trim().length === 0) throw new ToolApprovalError("an approval names its approver");
  const approval: ToolApproval = {
    schema_version: TOOL_APPROVAL_SCHEMA,
    tool: input.tool,
    digest: input.digest,
    approver: input.approver.trim(),
    approved_at: (input.now ?? (() => new Date().toISOString()))(),
    unconfined: [...new Set(input.unconfined)].sort(),
  };
  const file = approvalPath(toolDir);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(approval, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, file);
  return approval;
}
