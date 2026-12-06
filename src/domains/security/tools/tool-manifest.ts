/**
 * Project tool manifest: `.guild/tools/<name>/tool.yaml`.
 *
 * A tool is code that runs, so its manifest is closed: an unknown key, a script
 * outside the tool folder or a path with no declaration is refused, never guessed.
 *
 *   name, kind (command | mcp), description, scope (project | workspace),
 *   interpreter, command (script inside the tool folder), args (fixed),
 *   args_schema (command tools), env (variable names, mcp tools),
 *   dependencies[], read_paths[], write_paths[], network (none | allow), timeout
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { parseYaml } from "../../state";

export const TOOL_MANIFEST_FILE = "tool.yaml";
export const TOOL_APPROVAL_FILE = "approval.json";
/** A draft tool lives in `proposed-<name>/` until it is approved and moved. */
export const PROPOSED_TOOL_PREFIX = "proposed-";
/** Tool names: lowercase, digits and hyphens, so they fit MCP and file names. */
export const TOOL_NAME_RE = /^[a-z][a-z0-9-]{0,47}$/;

export type ToolKind = "command" | "mcp";
export type ToolNetwork = "none" | "allow";
export type ToolScope = "project" | "workspace";

export interface ArgSchemaProperty {
  type: "string" | "number" | "integer" | "boolean";
  description?: string;
  enum?: readonly (string | number)[];
}

export interface ToolArgsSchema {
  type: "object";
  properties: Readonly<Record<string, ArgSchemaProperty>>;
  required: readonly string[];
}

export interface ToolManifest {
  name: string;
  kind: ToolKind;
  description: string;
  scope: ToolScope;
  interpreter: string;
  command: string;
  args: readonly string[];
  args_schema: ToolArgsSchema;
  env: readonly string[];
  dependencies: readonly string[];
  read_paths: readonly string[];
  write_paths: readonly string[];
  network: ToolNetwork;
  /** Seconds. */
  timeout: number;
}

const KEYS = new Set([
  "name", "kind", "description", "scope", "interpreter", "command", "args", "args_schema",
  "env", "dependencies", "read_paths", "write_paths", "network", "timeout",
]);
const ENV_NAME_RE = /^[A-Z_][A-Z0-9_]*$/;
const EMPTY_SCHEMA: ToolArgsSchema = Object.freeze({ type: "object", properties: Object.freeze({}), required: Object.freeze([]) });

export class ToolManifestError extends Error {}

function fail(msg: string): never {
  throw new ToolManifestError(`tool.yaml: ${msg}`);
}

function stringList(v: unknown, key: string): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || x.length === 0)) fail(`${key} must be a list of non-empty strings`);
  return [...(v as string[])];
}

/** A path inside the tool folder: relative, no `..`, no absolute. */
function insideToolDir(rel: string, key: string): string {
  const norm = path.posix.normalize(rel.replace(/\\/g, "/"));
  if (path.isAbsolute(rel) || norm.startsWith("../") || norm === ".." || norm === ".") fail(`${key} must be a file inside the tool folder: ${rel}`);
  return norm;
}

function parseArgsSchema(v: unknown): ToolArgsSchema {
  if (v === undefined || v === null) return EMPTY_SCHEMA;
  if (typeof v !== "object" || Array.isArray(v)) fail("args_schema must be an object");
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!["type", "properties", "required"].includes(k)) fail(`args_schema has unknown key ${k}`);
  if (o["type"] !== undefined && o["type"] !== "object") fail("args_schema.type must be object");
  const props: Record<string, ArgSchemaProperty> = {};
  const rawProps = o["properties"] ?? {};
  if (typeof rawProps !== "object" || rawProps === null || Array.isArray(rawProps)) fail("args_schema.properties must be an object");
  for (const [name, spec] of Object.entries(rawProps as Record<string, unknown>)) {
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) fail(`args_schema property name ${name} is not a lower_snake identifier`);
    if (typeof spec !== "object" || spec === null || Array.isArray(spec)) fail(`args_schema.properties.${name} must be an object`);
    const s = spec as Record<string, unknown>;
    for (const k of Object.keys(s)) if (!["type", "description", "enum"].includes(k)) fail(`args_schema.properties.${name} has unknown key ${k}`);
    const type = s["type"];
    if (type !== "string" && type !== "number" && type !== "integer" && type !== "boolean") fail(`args_schema.properties.${name}.type must be string, number, integer or boolean`);
    const prop: ArgSchemaProperty = { type };
    if (s["description"] !== undefined) {
      if (typeof s["description"] !== "string") fail(`args_schema.properties.${name}.description must be a string`);
      prop.description = s["description"];
    }
    if (s["enum"] !== undefined) {
      if (!Array.isArray(s["enum"]) || s["enum"].length === 0 || s["enum"].some((e) => typeof e !== "string" && typeof e !== "number")) {
        fail(`args_schema.properties.${name}.enum must be a non-empty list of strings or numbers`);
      }
      prop.enum = [...(s["enum"] as (string | number)[])];
    }
    props[name] = prop;
  }
  const required = stringList(o["required"], "args_schema.required");
  for (const r of required) if (!Object.prototype.hasOwnProperty.call(props, r)) fail(`args_schema.required names ${r}, which has no property`);
  return { type: "object", properties: props, required };
}

/** Validate a parsed tool.yaml document. `dirName` is the folder it lives in. */
export function validateToolManifest(doc: unknown, dirName: string): ToolManifest {
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) fail("must be a mapping");
  const o = doc as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!KEYS.has(k)) fail(`unknown key ${k}`);
  const name = o["name"];
  if (typeof name !== "string" || !TOOL_NAME_RE.test(name)) fail("name must match [a-z][a-z0-9-]*");
  const expected = dirName.startsWith(PROPOSED_TOOL_PREFIX) ? dirName.slice(PROPOSED_TOOL_PREFIX.length) : dirName;
  if (name !== expected) fail(`name ${name} does not match its folder ${dirName}`);
  const kind = o["kind"];
  if (kind !== "command" && kind !== "mcp") fail("kind must be command or mcp");
  const description = o["description"];
  if (typeof description !== "string" || description.trim().length === 0) fail("description is required");
  const scope = o["scope"] ?? "project";
  if (scope !== "project" && scope !== "workspace") fail("scope must be project or workspace");
  const interpreter = o["interpreter"];
  if (typeof interpreter !== "string" || interpreter.length === 0 || /\s/.test(interpreter)) fail("interpreter is required (a program name or absolute path)");
  if (typeof o["command"] !== "string") fail("command is required");
  const command = insideToolDir(o["command"], "command");
  const args = stringList(o["args"], "args");
  const env = stringList(o["env"], "env");
  for (const e of env) if (!ENV_NAME_RE.test(e)) fail(`env names a variable, not a value: ${e}`);
  if (kind === "command" && env.length > 0) fail("env is for mcp tools; a command tool takes arguments");
  const dependencies = stringList(o["dependencies"], "dependencies").map((d) => insideToolDir(d, "dependencies"));
  const network = o["network"] ?? "none";
  if (network !== "none" && network !== "allow") fail("network must be none or allow");
  const timeout = o["timeout"] ?? 30;
  if (typeof timeout !== "number" || !Number.isInteger(timeout) || timeout < 1 || timeout > 3600) fail("timeout is whole seconds, 1 to 3600");
  return {
    name,
    kind,
    description: description.trim(),
    scope,
    interpreter,
    command,
    args,
    args_schema: parseArgsSchema(o["args_schema"]),
    env,
    dependencies,
    read_paths: stringList(o["read_paths"], "read_paths"),
    write_paths: stringList(o["write_paths"], "write_paths"),
    network,
    timeout,
  };
}

/** Read and validate `<toolDir>/tool.yaml`. Throws ToolManifestError. */
export function readToolManifest(toolDir: string): ToolManifest {
  const file = path.join(toolDir, TOOL_MANIFEST_FILE);
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    fail(`missing at ${file}`);
  }
  let doc: unknown;
  try {
    doc = parseYaml(text);
  } catch (err) {
    fail(`not valid YAML (${err instanceof Error ? err.message : String(err)})`);
  }
  return validateToolManifest(doc, path.basename(toolDir));
}

export type ArgsVerdict = { ok: true; args: Record<string, unknown> } | { ok: false; reason: string };

/** Check call arguments against the manifest's schema. Unknown keys are refused. */
export function validateToolArgs(schema: ToolArgsSchema, input: unknown): ArgsVerdict {
  const args = input === undefined || input === null ? {} : input;
  if (typeof args !== "object" || Array.isArray(args)) return { ok: false, reason: "arguments must be an object" };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args as Record<string, unknown>)) {
    const spec = schema.properties[k];
    if (spec === undefined) return { ok: false, reason: `unknown argument ${k}` };
    const typeOk =
      spec.type === "string" ? typeof v === "string"
      : spec.type === "boolean" ? typeof v === "boolean"
      : spec.type === "integer" ? typeof v === "number" && Number.isInteger(v)
      : typeof v === "number" && Number.isFinite(v);
    if (!typeOk) return { ok: false, reason: `argument ${k} must be ${spec.type}` };
    if (spec.enum !== undefined && !spec.enum.includes(v as string | number)) return { ok: false, reason: `argument ${k} must be one of ${spec.enum.join(", ")}` };
    out[k] = v;
  }
  for (const r of schema.required) if (!(r in out)) return { ok: false, reason: `missing argument ${r}` };
  return { ok: true, args: out };
}
