#!/usr/bin/env node
/**
 * guild — the one command-line entry (3.4.0 Guild CLI).
 *
 *   guild --help                 list every command
 *   guild <command> [args...]    run a command
 *   guild <command> --help       that command's own usage
 *
 * Every command is a row of `commands.json`. A command's code is the compiled
 * file the row names, which also still works when run directly: the old
 * `node runtime/scripts/<id>.js` path and `guild <id>` are the same program.
 *
 * TRAP: under Node the command runs in THIS process as the main module. Bun
 * cannot run a second file as main, so under Bun it is one child process with
 * this process's stdio and exit code.
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import commandTable from "./commands.json";
import { resolveAssignmentAuthority } from "../../domains/dispatch";
import { isWorkerProcess, resolveTokenAuthority } from "../../domains/lifecycle";
import { resolveGuildRoot } from "../../domains/state";
import { RUNTIME_USAGE } from "../../../scripts/runtime-usage";

export const AUTHORITIES = Object.freeze(["session", "assignment", "operator", "none", "bootstrap"] as const);
export type Authority = (typeof AUTHORITIES)[number];

export interface CommandRow {
  /** The compiled file, relative to the plugin root. */
  script: string;
  authority: readonly Authority[];
  /** Per first argument, the authorities that verb accepts instead. The command reads its own --session. */
  verbs?: Readonly<Record<string, readonly Authority[]>>;
  /** Argument synopsis. Absent for a runtime script, whose synopsis is in the usage table. */
  usage?: string;
  /**
   * What assignment authority means for this command. "taskcell" (the default):
   * the worker presents --assignment <path> to a live TaskCell assignment in an
   * open run. "stack": a Guild Stack supervisor, admitted by the worker
   * predicate alone, as before.
   */
  assignment_kind?: "taskcell" | "stack";
  /** For a tool-running verb: the argument index naming the tool, which the assignment's specialist must list. */
  tool_arg?: number;
  /** First arguments whose command reads --session itself (the session moves), though the row has no verbs. */
  token_verbs?: readonly string[];
}

const TABLE = commandTable as unknown as { aliases: Record<string, string>; commands: Record<string, CommandRow> };

export const COMMANDS: Readonly<Record<string, CommandRow>> = Object.freeze(TABLE.commands);
export const ALIASES: Readonly<Record<string, string>> = Object.freeze(TABLE.aliases);

export function usageOf(name: string): string {
  const row = COMMANDS[name];
  return row?.usage ?? RUNTIME_USAGE[name] ?? "";
}

/** `guild --help`: every command with its synopsis, one block per command. */
export function helpText(): string {
  const lines = ["usage: guild <command> [args...]", "       guild <command> --help", "", "commands:"];
  for (const name of Object.keys(COMMANDS).sort()) {
    const [first, ...rest] = usageOf(name).split("\n");
    lines.push(`  ${name} ${first ?? ""}`.trimEnd());
    for (const more of rest) lines.push(`  ${" ".repeat(name.length)} ${more.trim()}`);
  }
  const aliases = Object.entries(ALIASES).sort(([a], [b]) => (a < b ? -1 : 1));
  if (aliases.length > 0) {
    lines.push("", "aliases:");
    for (const [alias, target] of aliases) lines.push(`  ${alias} -> ${target}`);
  }
  return `${lines.join("\n")}\n`;
}

/** The command a typed name means, or null. */
export function resolveCommand(name: string): string | null {
  if (Object.prototype.hasOwnProperty.call(COMMANDS, name)) return name;
  const target = ALIASES[name];
  return target !== undefined && Object.prototype.hasOwnProperty.call(COMMANDS, target) ? target : null;
}

/** Names close to a mistyped one, for the error message. */
export function suggestions(name: string): string[] {
  const all = [...Object.keys(COMMANDS), ...Object.keys(ALIASES)];
  return all.filter((c) => c.includes(name) || name.includes(c) || c.startsWith(name.slice(0, 3))).sort().slice(0, 5);
}

function pluginRoot(): string {
  // runtime/guild.js compiled, src/runtime/cli/guild.ts from source.
  let dir = __dirname;
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(dir, ".claude-plugin", "plugin.json")) || fs.existsSync(path.join(dir, "guild.inventory.json"))) return dir;
    dir = path.dirname(dir);
  }
  return path.resolve(__dirname, "..");
}

/**
 * Variables a host sets in the shell of a session's tool call. A command that
 * accepts only operator authority is refused there unless a token is given.
 */
export const HOST_SESSION_SHELL_VARS = Object.freeze(["CLAUDECODE"] as const);

export type Admission =
  | { readonly ok: true; readonly args: readonly string[]; readonly env: Readonly<Record<string, string>> }
  | { readonly ok: false; readonly reason: string };

function takeFlag(args: readonly string[], name: string): { value: string | undefined; rest: string[] } {
  const rest: string[] = [];
  let value: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    if (a === `--${name}`) {
      value = args[i + 1] ?? "";
      i += 1;
    } else if (a.startsWith(`--${name}=`)) value = a.slice(name.length + 3);
    else rest.push(a);
  }
  return { value, rest };
}

/**
 * Decide whether a command may run with what the caller presents. A session
 * token is verified here; for a command that does not read --session itself,
 * the token is removed from its arguments and the session run's binding is
 * handed to it as GUILD_RUN_ID / GUILD_RUN_BINDING_REF / GUILD_RUN_ROOT. The token itself is
 * never passed on.
 */
export function admitCommand(row: CommandRow, args: readonly string[], env: NodeJS.ProcessEnv, cwd: string): Admission {
  if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) return { ok: true, args, env: {} };
  const accepted = (args[0] !== undefined ? row.verbs?.[args[0]] : undefined) ?? row.authority;
  const ownsToken = row.verbs !== undefined || (args[0] !== undefined && (row.token_verbs ?? []).includes(args[0]));
  const { value: token, rest } = takeFlag(args, "session");
  const passArgs = ownsToken ? args : rest;
  if (token !== undefined) {
    const root = resolveGuildRoot(takeFlag(args, "cwd").value ?? env["GUILD_CWD"] ?? cwd);
    const auth = resolveTokenAuthority(root, token, { env });
    if (auth.ok === false) return { ok: false, reason: `session token refused (${auth.reason})` };
    if (!accepted.some((a) => a === "session" || a === "operator" || a === "none" || a === "bootstrap")) {
      return { ok: false, reason: `this command does not accept a session token (accepts: ${accepted.join(", ")})` };
    }
    return { ok: true, args: passArgs, env: ownsToken ? {} : { GUILD_RUN_ID: auth.run_id, GUILD_RUN_BINDING_REF: auth.binding_ref, GUILD_RUN_ROOT: root } };
  }
  if (accepted.includes("none") || accepted.includes("bootstrap")) return { ok: true, args, env: {} };
  if (accepted.includes("assignment") && isWorkerProcess(env)) {
    if (row.assignment_kind === "stack") return { ok: true, args, env: {} };
    const { value: assignment, rest: positional } = takeFlag(args, "assignment");
    if (assignment === undefined || assignment === "") return { ok: false, reason: "needs a live assignment; pass --assignment <path to assignment.json>" };
    const tool = row.tool_arg !== undefined ? positional[row.tool_arg] : undefined;
    const auth = resolveAssignmentAuthority(assignment, tool !== undefined ? { tool } : {});
    if (auth.ok === false) return { ok: false, reason: `assignment refused (${auth.reason})` };
    return { ok: true, args, env: { GUILD_ASSIGNMENT_PATH: auth.assignment_path } };
  }
  const inSessionShell = HOST_SESSION_SHELL_VARS.some((k) => (env[k] ?? "") !== "");
  if (accepted.includes("operator") && !inSessionShell && !isWorkerProcess(env)) return { ok: true, args, env: {} };
  return { ok: false, reason: `needs ${accepted.join(" or ")} authority; pass --session <token> from this session's intake block` };
}

/** Run a command. Returns an exit code, or null when the command took over this process. */
export function runCommand(name: string, args: readonly string[]): number | null {
  const row = COMMANDS[name] as CommandRow;
  const file = path.join(pluginRoot(), row.script);
  if (!fs.existsSync(file)) {
    process.stderr.write(`guild: ${name} is not installed (missing ${row.script}). Re-install Guild.\n`);
    return 1;
  }
  if (typeof (process.versions as Record<string, string | undefined>)["bun"] === "string") {
    const r = spawnSync(process.execPath, [file, ...args], { stdio: "inherit" });
    return r.status ?? 1;
  }
  // Node: become the command. Its own entry guards see it as the main module.
  process.argv = [process.argv[0] as string, file, ...args];
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const Module = require("node:module") as { _load(request: string, parent: null, isMain: boolean): unknown };
  Module._load(file, null, true);
  return null;
}

export function main(argv: readonly string[]): number | null {
  const [first, ...rest] = argv;
  if (first === undefined || first === "--help" || first === "-h" || first === "help") {
    process.stdout.write(helpText());
    return first === undefined ? 2 : 0;
  }
  const name = resolveCommand(first);
  if (name === null) {
    const near = suggestions(first);
    process.stderr.write(`guild: unknown command '${first}'.${near.length > 0 ? ` Did you mean: ${near.join(", ")}?` : ""} Run 'guild --help' for the list.\n`);
    return 2;
  }
  const admitted = admitCommand(COMMANDS[name] as CommandRow, rest, process.env, process.cwd());
  if (admitted.ok === false) {
    process.stderr.write(`guild: ${name} refused: ${admitted.reason}\n`);
    return 3;
  }
  for (const [k, v] of Object.entries(admitted.env)) process.env[k] = v;
  return runCommand(name, admitted.args);
}

if (require.main === module && /^guild\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  const code = main(process.argv.slice(2));
  if (code !== null) process.exitCode = code;
}
