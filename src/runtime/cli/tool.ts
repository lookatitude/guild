#!/usr/bin/env node
/**
 * guild tool — project tools (3.4.0 Capabilities).
 *
 *   guild tool run <name> [--args <json>]       run an approved command tool
 *   guild tool mcp <name>                       broker: start an approved mcp tool
 *   guild tool dry-run <name> [--args <json>]   run a draft, sandboxed only
 *   guild tool approve <name> --approver <who>  a person pins the digest
 *   guild tool list                             tools visible here, with pin state
 *   guild tool verify <name>                    exit 0 when the pin matches
 *
 * Exit codes: the tool's own for run/mcp, 3 refused, 2 usage.
 */

import * as fs from "node:fs";

import { ensureStorageLayout } from "../../domains/state";
import { approveTool, dryRunProposedTool, launchMcpTool, recordToolRunClaim, runProjectTool, type ToolRefusal } from "../../domains/dispatch";
import { verifyToolApproval } from "../../domains/security";
import { layout3Active, layout3InactiveReason, LAYOUT_3_ACTIVATION, type LayoutActivation } from "../../domains/state";
import { resolveCapabilities, toolDirOf } from "../../domains/teams";
import { GUILD_DIR_NAME } from "../../domains/state";

export interface ToolCliDeps {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  activation?: LayoutActivation;
  stdout?: (s: string) => void;
  stderr?: (s: string) => void;
  /** True when a person is at the terminal. */
  isTty?: boolean;
  /** One line typed by that person. */
  readLine?: () => string;
  /**
   * The layout bootstrap (KTD23): upgrades on the write verb, detects on the
   * rest, and throws on a future layout. Tests on a layout 3 fixture pass a no-op
   * until the Layout 3 release raises the build's own layout.
   */
  ensureLayout?: (cwd: string, opts: { detectOnly: boolean }) => void;
}

const USAGE =
  "usage: guild tool run <name> [--args <json>] | mcp <name> | dry-run <name> [--args <json>] | approve <name> --approver <who> | list | verify <name>   [--cwd <dir>]\n";

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
}

function readTtyLine(): string {
  const buf = Buffer.alloc(1);
  let line = "";
  for (;;) {
    let n = 0;
    try {
      n = fs.readSync(0, buf, 0, 1, null);
    } catch {
      break;
    }
    if (n === 0) break;
    const ch = buf.toString("utf8");
    if (ch === "\n") break;
    line += ch;
  }
  return line.replace(/\r$/, "");
}

function refused(r: ToolRefusal, err: (s: string) => void): number {
  err(`guild tool: refused (${r.stage}): ${r.reason}\n`);
  return 3;
}

/** Returns the exit code, or a promise of it for the long-lived broker. */
export function toolMain(argv: readonly string[], deps: ToolCliDeps = {}): number | Promise<number> {
  const out = deps.stdout ?? ((s: string) => void process.stdout.write(s));
  const err = deps.stderr ?? ((s: string) => void process.stderr.write(s));
  const args = [...argv];
  const cwd = flag(args, "--cwd") ?? deps.cwd ?? process.cwd();
  const rawArgs = flag(args, "--args");
  const approver = flag(args, "--approver");
  // A worker's live assignment; the dispatcher has already admitted it.
  flag(args, "--assignment");
  const [verb, name] = args;
  const env = deps.env ?? process.env;
  const activation = deps.activation ?? LAYOUT_3_ACTIVATION;
  if (verb === undefined || verb === "help" || verb === "--help") {
    out(USAGE);
    return verb === undefined ? 2 : 0;
  }
  try {
    (deps.ensureLayout ?? ((dir, o) => void ensureStorageLayout(dir, o)))(cwd, { detectOnly: verb !== "approve" });
  } catch (e) {
    err(`guild tool: ${e instanceof Error ? e.message : String(e)}\n`);
    return 3;
  }
  let callArgs: unknown = {};
  if (rawArgs !== undefined) {
    try {
      callArgs = JSON.parse(rawArgs);
    } catch {
      err("guild tool: --args is not JSON\n");
      return 2;
    }
  }
  switch (verb) {
    case "run":
    case "dry-run": {
      if (!name) return (err(USAGE), 2);
      const r = verb === "run"
        ? runProjectTool({ cwd, name, env, activation, args: callArgs })
        : dryRunProposedTool({ cwd, name, env, activation, args: callArgs });
      if (!r.ok) return refused(r, err);
      out(r.stdout);
      if (r.stderr) err(r.stderr);
      if (r.timedOut) err(`guild tool: ${name} timed out\n`);
      const code = r.timedOut ? 124 : r.exitCode;
      const assignment = env["GUILD_ASSIGNMENT_PATH"];
      if (verb === "run" && assignment !== undefined && assignment !== "") {
        // A worker writes no run record: its tool run is a claim the controller publishes.
        const claim = recordToolRunClaim(assignment, name, { exit: code });
        if (!claim.ok) err(`guild tool: run not recorded (${claim.reason})\n`);
      }
      return code;
    }
    case "mcp": {
      if (!name) return (err(USAGE), 2);
      const r = launchMcpTool({ cwd, name, env, activation });
      if (!r.ok) return refused(r, err);
      err(`[guild tool mcp] ${name} started (${r.confinement}, approval ${r.digest.slice(0, 12)})\n`);
      const forward = (sig: NodeJS.Signals): void => void r.child.kill(sig);
      process.on("SIGTERM", forward);
      process.on("SIGINT", forward);
      return new Promise<number>((resolve) => r.child.on("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0))));
    }
    case "approve": {
      if (!name || !approver) return (err("usage: guild tool approve <name> --approver <who>\n"), 2);
      const tty = deps.isTty ?? (process.stdin.isTTY === true);
      if (!tty) {
        err("guild tool: approve needs a person at a terminal; run it from your own shell\n");
        return 3;
      }
      const readLine = deps.readLine ?? readTtyLine;
      const r = approveTool({
        cwd,
        name,
        approver,
        env,
        activation,
        confirm: (summary) => {
          err(`${summary.join("\n")}\n\nType the tool name to approve exactly this, anything else to stop: `);
          const expected = name.replace(/^proposed-/, "");
          return readLine().trim() === expected;
        },
      });
      if (!r.ok) {
        err(`guild tool: ${r.reason}\n`);
        return 3;
      }
      out(`approved ${r.tool} (${r.digest})${r.registered ? `; registered at ${GUILD_DIR_NAME}/tools/${r.tool}` : ""}${r.unconfined.length > 0 ? `; runs unconfined on ${r.unconfined.join(", ")}` : ""}\n`);
      return 0;
    }
    case "list":
    case "verify": {
      const root = resolveCapabilities(cwd).project_root;
      if (!layout3Active(root, activation)) {
        err(`guild tool: ${layout3InactiveReason(root, activation)}\n`);
        return 3;
      }
      const set = resolveCapabilities(root);
      if (verb === "list") {
        const tools = set.tools.map((t) => {
          const v = verifyToolApproval(toolDirOf(t), env);
          return { name: t.name, kind: t.tool_kind, home: t.home, description: t.description, approval: v.ok ? "pinned" : v.code };
        });
        out(JSON.stringify({ tools, warnings: set.warnings }, null, 2) + "\n");
        return 0;
      }
      const t = set.tools.find((x) => x.name === name);
      if (!t) return (err(`guild tool: no tool ${name ?? ""}\n`), 3);
      const v = verifyToolApproval(toolDirOf(t), env);
      if (v.ok) out(`${t.name}: pinned ${v.digest}\n`);
      else err(`${t.name}: ${v.reason}\n`);
      return v.ok ? 0 : 1;
    }
    default:
      err(USAGE);
      return 2;
  }
}

if (require.main === module && /^tool\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  const code = toolMain(process.argv.slice(2));
  if (typeof code === "number") process.exitCode = code;
  else void code.then((c) => (process.exitCode = c));
}
