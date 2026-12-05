/**
 * Layout 3 capabilities fixture: a workspace root with one child project, both
 * marked layout 3. Built programmatically because `.guild/` trees below the repo
 * root are gitignored.
 *
 *   <base>/ws/                      workspace root (workspace.json, layout 3)
 *     .guild/agents/shared-reviewer.md   scope: workspace (inherited)
 *     .guild/agents/ws-only.md           no scope (project default, not inherited)
 *     .guild/skills/shared-skill/        scope: workspace
 *   <base>/ws/app/                  child project (layout 3)
 *     .guild/agents/builder.md           tools: [echo-args]
 *     .guild/agents/plain.md             no scope, no tools (read-time defaults)
 *     .guild/skills/local-skill/
 *
 * Tools are added per test with writeTool(); nothing is approved by default.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import type { LayoutActivation } from "../../src/domains/state";

/** The released build, as the Layout 3 release will set it. */
export const RELEASED: LayoutActivation = Object.freeze({ layout: 3, released: true });

/** A build before the Layout 3 release, for tests of the inactive path. */
export const UNRELEASED: LayoutActivation = Object.freeze({ layout: 3, released: false });

/** A session on a host whose PreToolUse deny pair is verified. */
export const CLAUDE_ENV: NodeJS.ProcessEnv = Object.freeze({ CLAUDECODE: "1", PATH: process.env["PATH"] ?? "/usr/bin:/bin" });

export interface Layout3Fixture {
  base: string;
  workspace: string;
  project: string;
  cleanup(): void;
}

function write(file: string, body: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body, "utf8");
}

export function markLayout(root: string, version: number): void {
  write(path.join(root, ".guild", "storage-layout.json"), JSON.stringify({ storage_layout_version: version }) + "\n");
}

export function agentDoc(name: string, extra: string): string {
  return `---\nname: ${name}\ndescription: ${name} fixture specialist\n${extra}---\n\n# ${name}\n\nFixture body.\n`;
}

export function buildLayout3Fixture(opts: { layout?: number } = {}): Layout3Fixture {
  const layout = opts.layout ?? 3;
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-l3-")));
  const workspace = path.join(base, "ws");
  const project = path.join(workspace, "app");
  for (const root of [workspace, project]) {
    fs.mkdirSync(path.join(root, ".git"), { recursive: true });
    write(path.join(root, ".guild", "guild.yaml"), `schema_version: guild.root.v1\nlevel: ${root === workspace ? "workspace" : "project"}\n`);
    markLayout(root, layout);
  }
  write(
    path.join(workspace, ".guild", "workspace.json"),
    JSON.stringify({ schema_version: "guild.workspace.v1", is_workspace: true, sub_guilds: [{ name: "app", path: "app", kind: "sub-guild" }] }, null, 2) + "\n",
  );
  write(path.join(workspace, ".guild", "agents", "shared-reviewer.md"), agentDoc("shared-reviewer", "scope: workspace\n"));
  write(path.join(workspace, ".guild", "agents", "ws-only.md"), agentDoc("ws-only", ""));
  write(path.join(workspace, ".guild", "skills", "shared-skill", "SKILL.md"), `---\nname: shared-skill\ndescription: shared fixture skill\nscope: workspace\n---\n\nShared.\n`);
  write(path.join(project, ".guild", "agents", "builder.md"), agentDoc("builder", "tools: [echo-args]\n"));
  write(path.join(project, ".guild", "agents", "plain.md"), agentDoc("plain", ""));
  write(path.join(project, ".guild", "skills", "local-skill", "SKILL.md"), `---\nname: local-skill\ndescription: local fixture skill\n---\n\nLocal.\n`);
  return { base, workspace, project, cleanup: () => fs.rmSync(base, { recursive: true, force: true }) };
}

export interface ToolSpec {
  name: string;
  kind?: "command" | "mcp";
  script: string;
  /** Extra tool.yaml lines (already indented as top-level keys). */
  yaml?: string;
  /** Extra files in the tool folder. */
  files?: Record<string, string>;
  /** Write it as a draft (proposed-<name>). */
  proposed?: boolean;
  /** Where: the project (default) or the workspace. */
  root: string;
}

/** Write a tool folder; returns its path. The interpreter is the running node. */
export function writeTool(spec: ToolSpec): string {
  const dir = path.join(spec.root, ".guild", "tools", `${spec.proposed ? "proposed-" : ""}${spec.name}`);
  write(path.join(dir, "run.js"), spec.script);
  for (const [rel, body] of Object.entries(spec.files ?? {})) write(path.join(dir, rel), body);
  write(
    path.join(dir, "tool.yaml"),
    [
      `name: ${spec.name}`,
      `kind: ${spec.kind ?? "command"}`,
      `description: ${spec.name} fixture tool`,
      `interpreter: ${process.execPath}`,
      `command: run.js`,
      spec.yaml ?? "",
    ].join("\n") + "\n",
  );
  return dir;
}

/** A command tool that echoes its JSON arguments. */
export const ECHO_SCRIPT = `let s="";process.stdin.on("data",(d)=>s+=d);process.stdin.on("end",()=>{process.stdout.write("got:"+s)});\n`;

/**
 * A probe: tries the reads, writes and the TCP connect (`net`: "host:port") its
 * arguments name, and prints one JSON line of what worked.
 */
export const PROBE_SCRIPT = `
const fs=require("fs");const net=require("net");
let s="";process.stdin.on("data",(d)=>s+=d);process.stdin.on("end",()=>{
  const a=JSON.parse(s||"{}");const out={};
  const tryRead=(p)=>{try{fs.readFileSync(p,"utf8");return true}catch{return false}};
  const tryWrite=(p)=>{try{fs.writeFileSync(p,"x");return true}catch{return false}};
  for(const k of ["inside_read","outside_read"]) if(a[k]) out[k]=tryRead(a[k]);
  for(const k of ["inside_write","outside_write"]) if(a[k]) out[k]=tryWrite(a[k]);
  if(!a.net){process.stdout.write(JSON.stringify(out));return;}
  const [host,port]=String(a.net).split(":");const sock=net.connect({host,port:Number(port)});
  const done=(ok)=>{out.net=ok;sock.destroy();process.stdout.write(JSON.stringify(out));};
  sock.setTimeout(3000,()=>done(false));sock.on("connect",()=>done(true));sock.on("error",()=>done(false));
});
`;
