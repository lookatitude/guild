/**
 * Assignment authority at the CLI dispatcher seam (admitCommand in
 * src/runtime/cli/guild.ts). `guild tool` and `guild knowledge` are the real
 * rows from commands.json, and the knowledge command itself is driven with what
 * the seam admitted. A worker is admitted only with a live assignment in an open
 * run, a tool only when the assignment's projection lists it; what it records
 * becomes a claim in its outbox. A session caller with a token records into
 * its run directly.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { recordRetrievalForCaller, recordToolRunClaim } from "../../src/domains/dispatch";
import { createRealEnv, createRunLifecycle, ensureSessionRun } from "../../src/domains/lifecycle";
import { COMMANDS, admitCommand, type CommandRow } from "../../src/runtime/cli/guild";
import { knowledgeMain } from "../../src/runtime/cli/knowledge";
import { markLayout, RELEASED } from "../fixtures/layout-3-capabilities";
import { LANE_RUN, runControllerLane } from "./support/controller-lane";

const KNOWLEDGE = COMMANDS["knowledge"] as CommandRow;
const TOOL = COMMANDS["tool"] as CommandRow;
const SESSION_ONLY: CommandRow = { script: "runtime/scripts/session-only.js", authority: ["session"] };
const WORKER = { GUILD_TASK_CELL_INSTANCE_ID: "instance-1" };
const stubPreflight = (c: any): void => {
  c.preflight = () => ({ ok: true });
};

describe("assignment authority at the dispatcher seam", () => {
  test("a live assignment admits a listed tool and knowledge, refuses an unlisted tool and a session-only row, and is refused once its attempt ended", async () => {
    const seen: Record<string, unknown> = {};
    let assignment = "";
    const run = await runControllerLane({
      lead: "accepted",
      controllerHook: stubPreflight,
      port: {
        onAssignment: (abs) => {
          assignment = abs;
          const live = (row: CommandRow, args: string[]) => admitCommand(row, [...args, "--assignment", abs], WORKER, "/");
          seen["knowledge"] = live(KNOWLEDGE, ["query", "how"]);
          seen["tool_listed"] = live(TOOL, ["run", "read"]);
          seen["tool_unlisted"] = live(TOOL, ["run", "deploy"]);
          seen["tool_flag_first"] = admitCommand(TOOL, ["--assignment", abs, "run", "read"], WORKER, "/");
          seen["tool_list"] = live(TOOL, ["list"]);
          seen["session_only"] = live(SESSION_ONLY, []);
          seen["no_assignment"] = admitCommand(KNOWLEDGE, ["query", "how"], WORKER, "/");
          seen["retrieval"] = recordRetrievalForCaller({ GUILD_ASSIGNMENT_PATH: abs }, { query: "how", results: ["wiki/a.md"] }, () => "2026-10-26T13:00:00.000Z");
          seen["tool_claim"] = recordToolRunClaim(abs, "read", { exit: 0 }, () => "2026-10-26T13:00:00.000Z");
        },
      },
    });
    expect(seen["knowledge"]).toEqual({ ok: true, args: ["query", "how", "--assignment", assignment], env: { GUILD_ASSIGNMENT_PATH: assignment } });
    expect(seen["tool_listed"]).toMatchObject({ ok: true, env: { GUILD_ASSIGNMENT_PATH: assignment } });
    expect(seen["tool_unlisted"]).toEqual({ ok: false, reason: "assignment refused (tool_not_listed: deploy)" });
    expect(seen["tool_flag_first"]).toMatchObject({ ok: true, env: { GUILD_ASSIGNMENT_PATH: assignment } });
    expect(seen["tool_list"]).toMatchObject({ ok: true });
    expect((seen["session_only"] as { ok: boolean }).ok).toBe(false);
    expect((seen["no_assignment"] as { reason: string }).reason).toContain("needs a live assignment");
    expect(seen["retrieval"]).toMatchObject({ ok: true, via: "assignment_claim" });
    expect(seen["tool_claim"]).toMatchObject({ ok: true, via: "assignment_claim" });

    // The controller published both claims before it settled.
    const ledger = fs.readFileSync(path.join(run.root, ".guild", "runs", LANE_RUN, "ledger", "claims.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    expect(ledger.map((c) => c.kind).sort()).toEqual(["ack", "retrieval", "tool_run"]);

    // The attempt has ended: the same assignment no longer admits anything, and writes no claim.
    expect(admitCommand(KNOWLEDGE, ["query", "how", "--assignment", assignment], WORKER, "/")).toEqual({ ok: false, reason: "assignment refused (assignment_ended)" });
    expect(recordToolRunClaim(assignment, "read", { exit: 0 })).toEqual({ ok: false, reason: "assignment_ended" });
  }, 120_000);

  test("a stack supervisor row keeps the worker predicate alone", () => {
    expect(admitCommand({ script: "s.js", authority: ["assignment"], assignment_kind: "stack" }, [], WORKER, "/")).toEqual({ ok: true, args: [], env: {} });
  });
});

describe("a session caller records into its run", () => {
  let root = "";
  let stateHome = "";
  const savedState = process.env["GUILD_STATE_HOME"];
  const savedCache = process.env["GUILD_CACHE_HOME"];
  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-cli-seam-")));
    fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
    fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nkind: project\n");
    stateHome = fs.mkdtempSync(path.join(os.tmpdir(), "guild-cli-seam-state-"));
    process.env["GUILD_STATE_HOME"] = stateHome;
    process.env["GUILD_CACHE_HOME"] = path.join(stateHome, "cache");
  });
  afterEach(() => {
    if (savedState === undefined) delete process.env["GUILD_STATE_HOME"];
    else process.env["GUILD_STATE_HOME"] = savedState;
    if (savedCache === undefined) delete process.env["GUILD_CACHE_HOME"];
    else process.env["GUILD_CACHE_HOME"] = savedCache;
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(stateHome, { recursive: true, force: true });
  });

  test("the token admits knowledge, hands the run to the command, and the retrieval lands in the run's ledger", () => {
    const r = ensureSessionRun({
      root, host_id: "claude", session_key: "seam", env: {},
      start: (reserved) => {
        createRunLifecycle({ ...createRealEnv(root, (requested) => ({ requested, resolved: "unknown" as never })), reservedStart: reserved }).startRun({
          command: "/guild:session", arguments: {}, cwd: root, root, target_kind: "existing_guild_project", workspace: { is_workspace: false, root },
          project: "seam", host_requested: "auto", model_tier_policy: "n/a", ignore_policy: "n/a", scan_policy: "n/a", initiative: null, run_class: "lightweight",
        });
      },
    } as never) as { status: string; run_id: string; token: string };
    expect(r.status).toBe("ready");
    const admitted = admitCommand(KNOWLEDGE, ["query", "how", "--session", r.token], {}, root);
    if (admitted.ok === false) throw new Error(admitted.reason);
    expect(admitted.args).toEqual(["query", "how"]);
    expect(admitted.env["GUILD_RUN_ID"]).toBe(r.run_id);
    expect(admitted.env["GUILD_RUN_ROOT"]).toBe(root);
    // The command runs with exactly what the seam admitted: its query lands in the session's run.
    markLayout(root, 3);
    fs.mkdirSync(path.join(root, ".guild", "wiki", "decisions"), { recursive: true });
    fs.writeFileSync(path.join(root, ".guild", "wiki", "decisions", "publish.md"), "---\ntitle: Publish\n---\n\n# Publish\n\nThis is how we publish a release.\n");
    let out = "";
    const code = knowledgeMain([...admitted.args, "--cwd", root], { env: admitted.env, activation: RELEASED, ensureLayout: () => {}, stdout: (t) => (out += t), stderr: () => {} });
    expect(code).toBe(0);
    expect((JSON.parse(out) as { hits: { path: string }[] }).hits.map((h) => h.path)).toEqual(["decisions/publish.md"]);
    const rows = fs.readFileSync(path.join(root, ".guild", "runs", r.run_id, "ledger", "retrieval.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ run_id: r.run_id, task_id: null, worker: null, query: "how", results: ["decisions/publish.md"] });
    expect(recordRetrievalForCaller({}, { query: "how", results: [] })).toEqual({ ok: false, reason: "no_authority" });
  });
});
