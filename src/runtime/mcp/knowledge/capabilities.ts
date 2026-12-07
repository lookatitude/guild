/**
 * Capability reads and project tools on the Guild MCP server (3.4.0).
 *
 *   capability_list  the specialists, skills and tools visible from a project
 *   capability_get   one definition's text, so an agent can load a skill or a
 *                    specialist created in this same session
 *   tool_<name>      one per project command tool, with its args schema
 *
 * The capability tools are shipped, so the compile pins their descriptions.
 * Project tools do not exist at compile time: their pin is the approval digest,
 * checked at call time here (runProjectTool) and by the PreToolUse pin guard.
 * The tool list is re-read on every list request and on a short poll, so a tool
 * approved mid-session is callable in that session.
 */

import * as fs from "node:fs";
import { z, type McpServer, type RegisteredTool } from "../sdk";

import { runProjectTool } from "../../../domains/dispatch";
import { readToolApproval, type ToolArgsSchema, readToolManifest } from "../../../domains/security";
import { discoverGuild, layout3Active, layout3InactiveReason, LAYOUT_3_ACTIVATION, type LayoutActivation } from "../../../domains/state";
import { CAPABILITY_KINDS, findCapability, resolveCapabilities, toolDirOf, type CapabilityKind } from "../../../domains/teams";
import { GUILD_DIR_NAME } from "../../../domains/state";

/** MCP tool name prefix of a project tool. The pin guard keys on it. */
export const PROJECT_TOOL_PREFIX = "tool_";

export interface CapabilityServerOptions {
  activation?: LayoutActivation;
  /** The project whose tools are listed; null lists none (server launched outside a project). */
  projectRoot?: string | null;
  env?: NodeJS.ProcessEnv;
  /** Plugin root, so capability_list can show the machinery agents. */
  pluginRoot?: string;
  /** Resolve a tool call's `cwd` argument (the wiki server's own payload guard). */
  resolveCwd: (cwd?: string) => string;
  /** The server's `cwd` parameter text (flag-aware: REQUIRED under --no-cwd-fallback). */
  cwdDescription?: string;
}

type TextResult = { content: { type: "text"; text: string }[]; isError?: true };

const text = (value: unknown): TextResult => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });
const error = (message: string): TextResult => ({ content: [{ type: "text", text: message }], isError: true });

function zodShape(schema: ToolArgsSchema): Record<string, z.ZodTypeAny> {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const [name, spec] of Object.entries(schema.properties)) {
    let t: z.ZodTypeAny =
      spec.type === "string" ? z.string()
      : spec.type === "boolean" ? z.boolean()
      : spec.type === "integer" ? z.number().int()
      : z.number();
    if (spec.enum !== undefined && spec.enum.length > 0) {
      const lits = spec.enum.map((v) => z.literal(v));
      t = lits.length === 1 ? lits[0]! : z.union(lits as unknown as [z.ZodTypeAny, z.ZodTypeAny, ...z.ZodTypeAny[]]);
    }
    if (spec.description) t = t.describe(spec.description);
    shape[name] = schema.required.includes(name) ? t : t.optional();
  }
  return shape;
}

/** The project's command tools as MCP tool names -> tool folders. */
function projectCommandTools(root: string): Map<string, { name: string; dir: string; signature: string }> {
  const out = new Map<string, { name: string; dir: string; signature: string }>();
  for (const t of resolveCapabilities(root).tools) {
    if (t.tool_kind !== "command") continue;
    const dir = toolDirOf(t);
    let sig = "";
    try {
      sig = [fs.statSync(t.file).mtimeMs, readToolApproval(dir)?.digest ?? "none"].join(":");
    } catch {
      continue;
    }
    out.set(`${PROJECT_TOOL_PREFIX}${t.name.replace(/-/g, "_")}`, { name: t.name, dir, signature: sig });
  }
  return out;
}

export interface CapabilityRegistration {
  /** Re-read the project's tools; register new ones, drop removed ones. */
  sync(): void;
}

export function registerCapabilityTools(server: McpServer, opts: CapabilityServerOptions): CapabilityRegistration {
  const activation = opts.activation ?? LAYOUT_3_ACTIVATION;
  const env = opts.env ?? process.env;
  const cwdText = opts.cwdDescription ?? "Project root (defaults to the server's working directory)";

  const rootFor = (cwd?: string): { root: string } | { refused: string } => {
    let root: string;
    try {
      root = discoverGuild(opts.resolveCwd(cwd)).activeRoot;
    } catch (err) {
      return { refused: err instanceof Error ? err.message : String(err) };
    }
    if (!layout3Active(root, activation)) return { refused: layout3InactiveReason(root, activation) };
    return { root };
  };

  server.registerTool(
    "capability_list",
    {
      title: "List project capabilities",
      description:
        `List the specialists, skills and tools a project can use: its own ${GUILD_DIR_NAME}/ definitions, ` +
        "the workspace's shared ones (scope: workspace), and the plugin's machinery agents. " +
        "Each entry gives kind, name, home, scope and description; tools also say whether an approval pin exists.",
      inputSchema: {
        kind: z.enum(["agent", "skill", "tool"]).optional().describe("Only this kind"),
        cwd: z.string().optional().describe(cwdText),
      },
    },
    async ({ kind, cwd }) => {
      const r = rootFor(cwd);
      if ("refused" in r) return error(r.refused);
      const set = resolveCapabilities(r.root, { pluginRoot: opts.pluginRoot });
      const pick = (k: CapabilityKind) => (k === "agent" ? set.agents : k === "skill" ? set.skills : set.tools);
      const kinds = kind ? [kind as CapabilityKind] : CAPABILITY_KINDS;
      return text({
        project_root: set.project_root,
        workspace_root: set.workspace_root,
        capabilities: kinds.flatMap((k) =>
          pick(k).map((e) => ({
            kind: e.kind,
            name: e.name,
            home: e.home,
            scope: e.scope,
            description: e.description,
            ...(e.kind === "agent" ? { tools: e.tools, skills: e.skills } : {}),
            ...(e.kind === "tool" ? { tool_kind: e.tool_kind, approved: e.approved } : {}),
          })),
        ),
        warnings: set.warnings,
      });
    },
  );

  server.registerTool(
    "capability_get",
    {
      title: "Read one capability definition",
      description:
        "Return the definition of one specialist (its agent file), skill (its SKILL.md) or tool (its tool.yaml " +
        "and approval state; never the script). Use it to load a skill or specialist created in this session.",
      inputSchema: {
        kind: z.enum(["agent", "skill", "tool"]).describe("agent | skill | tool"),
        name: z.string().min(1).describe("The capability's name"),
        cwd: z.string().optional().describe(cwdText),
      },
    },
    async ({ kind, name, cwd }) => {
      const r = rootFor(cwd);
      if ("refused" in r) return error(r.refused);
      const entry = findCapability(r.root, kind as CapabilityKind, name, { pluginRoot: opts.pluginRoot });
      if (entry === null) return error(`no ${kind} named ${name}`);
      const body = fs.readFileSync(entry.file, "utf8");
      return text({
        kind: entry.kind,
        name: entry.name,
        home: entry.home,
        scope: entry.scope,
        file: entry.file,
        body,
        ...(entry.kind === "tool" ? { approved: readToolApproval(toolDirOf(entry)) !== null } : {}),
      });
    },
  );

  const registered = new Map<string, { tool: RegisteredTool; signature: string }>();
  const sync = (): void => {
    const root = opts.projectRoot;
    const want = root !== null && root !== undefined && layout3Active(root, activation) ? projectCommandTools(root) : new Map();
    for (const [mcpName, have] of registered) {
      const next = want.get(mcpName);
      if (next !== undefined && next.signature === have.signature) continue;
      have.tool.remove();
      registered.delete(mcpName);
    }
    for (const [mcpName, t] of want) {
      if (registered.has(mcpName)) continue;
      let manifest;
      try {
        manifest = readToolManifest(t.dir);
      } catch {
        continue;
      }
      const tool = server.registerTool(
        mcpName,
        {
          title: `Project tool ${t.name}`,
          description: `${manifest.description} (project tool; runs only with a matching approval pin, inside the tool sandbox)`,
          inputSchema: zodShape(manifest.args_schema),
        },
        async (args: Record<string, unknown>) => {
          const res = runProjectTool({ cwd: root as string, name: t.name, args, env, activation });
          if (!res.ok) return error(`refused (${res.stage}): ${res.reason}`);
          const body = res.stdout + (res.stderr ? `\n[stderr]\n${res.stderr}` : "");
          return res.exitCode === 0 && !res.timedOut ? text(body) : error(`exit ${res.timedOut ? "timeout" : res.exitCode}\n${body}`);
        },
      );
      registered.set(mcpName, { tool, signature: t.signature });
    }
  };
  sync();

  // Re-read before every listing, so a host that re-lists sees new approvals.
  const low = server.server as unknown as { _requestHandlers?: Map<string, (req: unknown, extra: unknown) => unknown> };
  const listHandler = low._requestHandlers?.get("tools/list");
  if (listHandler !== undefined && low._requestHandlers !== undefined) {
    low._requestHandlers.set("tools/list", (req, extra) => {
      sync();
      return listHandler(req, extra);
    });
  }
  return { sync };
}
