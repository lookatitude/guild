/**
 * hooks/__tests__/pre-tool-use-authorization-gates.test.ts
 *
 * The one PreToolUse handler: verdicts merge deny over ask over allow, only the
 * winning verdict's effects run, and the authorization table's write rows hold a
 * machinery agent to context-manager's declared paths.
 *
 *   [x] context-manager writes run artifacts under its declared paths     → PASS
 *   [x] a machinery agent writes the run record                           → DENY
 *   [x] a machinery agent with no write contract writes a run artifact    → DENY
 *   [x] the lead writes the wiki directly (row switched off)              → PASS
 *   [x] an ask and a deny on one call                                     → DENY
 *   [x] two denies on one call: only the winner's security event is written
 *   [x] a lane writes its own handoff and a shared run file                → PASS
 *   [x] a lane writes another lane's handoff or lanes/<id>/adr/ file      → DENY
 *   [x] a lane with no bound task or lane id writes a non-shared file      → DENY
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import { recordIngestPause } from "../../src/domains/security";
import { admitLane } from "../../scripts/lib/host/__tests__/admit-lane";

const PLUGIN = path.resolve(__dirname, "..", "..");
const SCRIPT = path.join(PLUGIN, "hooks", "pre-tool-use.ts");
const RUN_ID = "run-20261204-000000-authz";

let tmp: string;
let repo: string;
let runDir: string;

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-authz-gates-")));
  repo = path.join(tmp, "repo");
  fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
  fs.mkdirSync(path.join(repo, ".guild", "wiki", "decisions"), { recursive: true });
  runDir = path.join(tmp, "run");
  fs.mkdirSync(path.join(runDir, "logs"), { recursive: true });
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

function runHook(
  payload: Record<string, unknown>,
  env: Record<string, string> = {},
): { decision?: string; reason?: string } {
  const r = spawnSync("npx", ["tsx", SCRIPT], {
    input: JSON.stringify({ hook_event_name: "PreToolUse", cwd: repo, ...payload }),
    encoding: "utf8",
    cwd: repo,
    env: {
      ...process.env,
      CLAUDE_PLUGIN_ROOT: PLUGIN,
      GUILD_CWD: repo,
      GUILD_RUN_DIR: runDir,
      GUILD_RUN_ID: RUN_ID,
      GUILD_TASK_ID: "",
      GUILD_LANE_ID: "",
      GUILD_TASK_CELL_INSTANCE_ID: "",
      GUILD_CAPABILITY_SCOPE: "",
      CMUX_WORKSPACE_ID: "",
      TMUX: "",
      ...env,
    },
    timeout: 60_000,
  });
  for (const line of (r.stdout ?? "").split("\n")) {
    if (!line.trim().startsWith("{")) continue;
    try {
      const h = JSON.parse(line).hookSpecificOutput;
      if (h) return { decision: h.permissionDecision, reason: h.permissionDecisionReason };
    } catch {
      /* not this line */
    }
  }
  return {};
}

const write = (rel: string, agentType?: string) => ({
  tool_name: "Write",
  tool_input: { file_path: path.join(repo, ".guild", rel), content: "x\n" },
  ...(agentType !== undefined ? { agent_type: agentType } : {}),
});

function securityEvents(): Array<{ event_type: string }> {
  const p = path.join(runDir, "logs", "security-events.jsonl");
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

describe("authorization table write rows", () => {
  it("lets context-manager write run artifacts under its declared paths", () => {
    expect(runHook(write(`runs/${RUN_ID}/capability/profile.json`, "guild:context-manager")).decision).toBeUndefined();
    expect(runHook(write(`context/${RUN_ID}/bundle.md`, "guild:context-manager")).decision).toBeUndefined();
  }, 120_000);

  it("denies a machinery agent's write to the run record", () => {
    const r = runHook(write(`runs/${RUN_ID}/run.yaml`, "guild:context-manager"));
    expect(r.decision).toBe("deny");
    expect(r.reason).toContain("machinery.run_record.write");
  }, 60_000);

  it("denies a run artifact write from a machinery agent with no write contract", () => {
    const r = runHook(write(`runs/${RUN_ID}/capability/profile.json`, "guild:developer"));
    expect(r.decision).toBe("deny");
    expect(r.reason).toContain("no write contract");
  }, 60_000);

  it("leaves the lead's direct wiki write open while its deny row is switched off", () => {
    expect(runHook(write("wiki/decisions/x.md")).decision).toBeUndefined();
  }, 60_000);
});

describe("merging verdicts", () => {
  it("a deny beats an ask on the same call", () => {
    const candidate = path.join(repo, ".guild", "knowledge", "candidates", "c.md");
    recordIngestPause(repo, { candidate_path: candidate, category: "decisions", pause_reason: "similarity", probe_patterns: [] });
    const asked = runHook({ tool_name: "Bash", tool_input: { command: "npx tsx ingest-similarity.ts --clear-pause" } });
    expect(asked.decision).toBe("ask");
    const both = runHook({
      tool_name: "Bash",
      tool_input: { command: "npx tsx ingest-similarity.ts --clear-pause && guild tool approve x --approver me" },
    });
    expect(both.decision).toBe("deny");
    expect(both.reason).toContain("Guild project tools");
  }, 120_000);

  it("runs only the winning deny's effects", () => {
    const r = runHook(
      { tool_name: "Bash", tool_input: { command: `cat .guild/runs/${RUN_ID}/binding.json > .guild/wiki/decisions/x.md` } },
      { GUILD_LANE_ID: "lane-a" },
    );
    expect(r.decision).toBe("deny");
    expect(r.reason).toContain("binding_path_refused");
    const types = securityEvents().map((e) => e.event_type);
    expect(types).toEqual(["capability_scope_violation"]);
  }, 60_000);
});

describe("per-lane ownership of run files", () => {
  const INSTANCE = "T1.a1.i-1";
  const LANE_T1 = { GUILD_TASK_ID: "T1", GUILD_LANE_ID: "lane-a", GUILD_TASK_CELL_INSTANCE_ID: INSTANCE };
  beforeEach(() => {
    admitLane(repo, RUN_ID, "T1", INSTANCE, ["Read", "Grep", "Glob", "Bash", "Write", "Edit", "MultiEdit"]);
  });

  it("lets a lane write its own handoff and a shared run file", () => {
    expect(runHook(write(`runs/${RUN_ID}/handoffs/backend-T1.md`), LANE_T1).decision).toBeUndefined();
    expect(runHook(write(`runs/${RUN_ID}/assumptions.md`), LANE_T1).decision).toBeUndefined();
    expect(runHook(write(`runs/${RUN_ID}/lanes/lane-a/adr/0001-cache.md`), LANE_T1).decision).toBeUndefined();
  }, 180_000);

  it("denies a lane's write to another lane's handoff", () => {
    const r = runHook(write(`runs/${RUN_ID}/handoffs/backend-T2.md`), LANE_T1);
    expect(r.decision).toBe("deny");
    expect(r.reason).toContain("lane.run_record.write");
    expect(r.reason).toContain("belongs to another writer");
    const adr = runHook(write(`runs/${RUN_ID}/lanes/lane-b/adr/0001-cache.md`), LANE_T1);
    expect(adr.decision).toBe("deny");
    expect(adr.reason).toContain("lane.run_record.write");
  }, 120_000);

  it("denies a lane with no bound task or lane id anything but the shared files", () => {
    const unbound = { GUILD_TASK_CELL_INSTANCE_ID: INSTANCE };
    const r = runHook(write(`runs/${RUN_ID}/handoffs/backend-T1.md`), unbound);
    expect(r.decision).toBe("deny");
    expect(r.reason).toContain("no bound task or lane id");
    expect(runHook(write(`runs/${RUN_ID}/assumptions.md`), unbound).decision).toBeUndefined();
  }, 120_000);
});
