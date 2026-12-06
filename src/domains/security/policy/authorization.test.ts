import { describe, expect, it } from "bun:test";
import { RESOURCE_CLASSES } from "../../state";
import {
  ACTOR_KINDS,
  AUTHORIZATION_SWITCHES,
  AUTHORIZATION_TABLE,
  OPERATIONS,
  authorize,
  resolveActor,
} from "./authorization";

const ok = () => null;

describe("authorization table", () => {
  it("has exactly one cell for every actor, resource class and operation", () => {
    const keys = AUTHORIZATION_TABLE.map((r) => `${r.actor}|${r.resource}|${r.operation}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(ACTOR_KINDS.length * RESOURCE_CLASSES.length * OPERATIONS.length);
  });

  it("follows the security matrix for writes", () => {
    expect(authorize({ actor: "lane", resource: "wiki", operation: "write" }).decision).toBe("deny");
    expect(authorize({ actor: "machinery", resource: "wiki", operation: "write" }).decision).toBe("deny");
    expect(authorize({ actor: "lead", resource: "knowledge", operation: "write" }).decision).toBe("allow");
    expect(authorize({ actor: "lane", resource: "knowledge", operation: "write" }).decision).toBe("allow");
    expect(authorize({ actor: "lead", resource: "config", operation: "write" }).decision).toBe("ask");
    expect(authorize({ actor: "lane", resource: "config", operation: "write" }).decision).toBe("deny");
    expect(authorize({ actor: "lane", resource: "definitions", operation: "write" }).decision).toBe("deny");
    expect(authorize({ actor: "machinery", resource: "run_record", operation: "write" }).decision).toBe("deny");
  });

  describe("run record and run artifacts", () => {
    it("machinery agents read the run record and never write it", () => {
      expect(authorize({ actor: "machinery", resource: "run_record", operation: "read" }).decision).toBe("allow");
      const w = authorize({ actor: "machinery", resource: "run_record", operation: "write", predicates: { context_manager_path: ok } });
      expect(w).toMatchObject({ decision: "deny", row: "machinery.run_record.write" });
    });

    it("machinery agents write run artifacts only under context-manager's declared paths", () => {
      const inside = authorize({ actor: "machinery", resource: "run_artifact", operation: "write", predicates: { context_manager_path: ok } });
      expect(inside).toMatchObject({ decision: "allow", row: "machinery.run_artifact.write" });
      const outside = authorize({
        actor: "machinery",
        resource: "run_artifact",
        operation: "write",
        predicates: { context_manager_path: () => "not a context-manager write root" },
      });
      expect(outside).toEqual({ decision: "deny", row: "machinery.run_artifact.write", reason: "not a context-manager write root" });
      expect(authorize({ actor: "machinery", resource: "run_artifact", operation: "write" }).decision).toBe("deny");
    });

    it("the lead and lanes keep their own-run and own-lane limits on both classes", () => {
      for (const resource of ["run_record", "run_artifact"] as const) {
        expect(authorize({ actor: "lead", resource, operation: "write", predicates: { own_run: ok } }).decision).toBe("allow");
        expect(authorize({ actor: "lead", resource, operation: "write", predicates: { own_run: () => "another run" } }).decision).toBe("deny");
        expect(authorize({ actor: "lane", resource, operation: "write", predicates: { own_lane_files: ok } }).decision).toBe("allow");
        expect(authorize({ actor: "lane", resource, operation: "write", predicates: { own_lane_files: () => "another lane" } }).decision).toBe("deny");
      }
    });
  });

  it("allows a predicate cell only when every predicate holds", () => {
    expect(authorize({ actor: "lane", resource: "run_record", operation: "write", predicates: { own_lane_files: ok } }).decision).toBe("allow");
    const other = authorize({ actor: "lane", resource: "run_record", operation: "write", predicates: { own_lane_files: () => "not this lane's file" } });
    expect(other).toEqual({ decision: "deny", row: "lane.run_record.write", reason: "not this lane's file" });
  });

  it("denies when a predicate the cell names was not supplied", () => {
    const d = authorize({ actor: "lead", resource: "run_record", operation: "write" });
    expect(d.decision).toBe("deny");
    expect(d.reason).toContain("own_run could not be checked");
  });

  it("ships the lead's direct wiki-write deny switched on, naming the journaled write", () => {
    expect(AUTHORIZATION_SWITCHES.lead_wiki_direct_write_deny).toBe(true);
    const on = authorize({ actor: "lead", resource: "wiki", operation: "write" });
    expect(on.decision).toBe("deny");
    expect(on.reason).toContain("wiki-write");
    expect(on.reason).toContain("commitWikiPage");
    const off = authorize({ actor: "lead", resource: "wiki", operation: "write", switches: { lead_wiki_direct_write_deny: false } });
    expect(off).toEqual({ decision: "allow", row: "lead.wiki.write", reason: "lead_wiki_direct_write_deny is switched off" });
  });

  describe("project tools", () => {
    it("denies approving a tool for every actor, with the call's detail", () => {
      for (const actor of ACTOR_KINDS) {
        expect(authorize({ actor, resource: "project_tool", operation: "approve", detail: "x" })).toEqual({
          decision: "deny",
          row: `${actor}.project_tool.approve`,
          reason: "x",
        });
      }
    });

    it("lets the lead run a tool whose pin matches", () => {
      expect(authorize({ actor: "lead", resource: "project_tool", operation: "call", predicates: { approval_pin_matches: ok } }).decision).toBe("allow");
      expect(authorize({ actor: "lead", resource: "project_tool", operation: "call", predicates: { approval_pin_matches: () => "stale pin" } }).reason).toBe("stale pin");
    });

    it("lets a lane run only pinned tools its definition lists", () => {
      const pinned = { approval_pin_matches: ok };
      expect(authorize({ actor: "lane", resource: "project_tool", operation: "call", predicates: pinned }).decision).toBe("deny");
      expect(authorize({ actor: "lane", resource: "project_tool", operation: "call", predicates: { ...pinned, definition_lists_tool: () => "not listed" } }).reason).toBe("not listed");
      expect(authorize({ actor: "lane", resource: "project_tool", operation: "call", predicates: { ...pinned, definition_lists_tool: ok } }).decision).toBe("allow");
    });

    it("lets a machinery agent run none", () => {
      expect(authorize({ actor: "machinery", resource: "project_tool", operation: "call", predicates: { approval_pin_matches: ok, definition_lists_tool: ok } }).decision).toBe("deny");
    });
  });
});

describe("resolveActor", () => {
  it("takes the grant first on a logical run", () => {
    const env = { GUILD_TASK_ID: "t1" };
    expect(resolveActor({ env, grant: { kind: "writer", run_id: "r" } })).toMatchObject({ kind: "lead", source: "writer_grant", run_id: "r" });
    expect(resolveActor({ env: {}, grant: { kind: "attempt", run_id: "r", execution_id: "e" } })).toMatchObject({ kind: "lane", source: "attempt_grant", lane_id: "e" });
  });

  it("names a machinery agent from the host's agent type", () => {
    expect(resolveActor({ env: {}, agent_type: "guild:context-manager" }).kind).toBe("machinery");
    expect(resolveActor({ env: {}, agent_type: "general-purpose" }).kind).toBe("lead");
  });

  it("falls back to the worker variables for lanes, then the session for the lead", () => {
    expect(resolveActor({ env: { GUILD_RUN_ID: "r", GUILD_LANE_ID: "l" } })).toMatchObject({ kind: "lane", source: "lane_env", run_id: "r", lane_id: "l" });
    expect(resolveActor({ env: {}, session: { ok: true, run_id: "r" } })).toMatchObject({ kind: "lead", source: "session", run_id: "r" });
    expect(resolveActor({ env: {}, session: { ok: false } })).toMatchObject({ kind: "lead", source: "no_session" });
  });
});
