/**
 * The retrieval spool move: the post-tool handler's writer of a run directory.
 * Entries naming the run move into its retrieval ledger through the run-write
 * helper and leave the spool; a repeated move appends nothing; another run's
 * entry stays; a closed run or a wrong binding is refused and nothing moves.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { moveSpooledRetrievals, retrievalSpoolDir, spoolRetrieval } from "./retrieval-spool";
import { mintRunBinding } from "./run-binding";
import { RunClosedError } from "./run-write";
import { BindingRejectedError } from "./run-binding";

const RUN = "run-20261204-000000-spool";
let root = "";
let stateHome = "";
let ref = "";
const savedState = process.env["GUILD_STATE_HOME"];
beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-spool-")));
  fs.mkdirSync(path.join(root, ".guild", "runs", RUN), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nkind: project\n");
  stateHome = fs.mkdtempSync(path.join(os.tmpdir(), "guild-spool-state-"));
  process.env["GUILD_STATE_HOME"] = stateHome;
  ref = mintRunBinding({ root, run_id: RUN }).binding_ref;
});
afterEach(() => {
  if (savedState === undefined) delete process.env["GUILD_STATE_HOME"];
  else process.env["GUILD_STATE_HOME"] = savedState;
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(stateHome, { recursive: true, force: true });
});

const entry = (call_id: string, run_id = RUN) => ({ call_id, run_id, task_id: "T1", worker: "backend", at: "2026-12-04T00:00:00.000Z", query: "q", results: ["wiki/a.md"] });
const ledger = (): Record<string, unknown>[] => {
  const p = path.join(root, ".guild", "runs", RUN, "ledger", "retrieval.jsonl");
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
};

describe("retrieval spool move", () => {
  test("moves this call's entry into the run's ledger, once, and leaves another run's entry", () => {
    expect(spoolRetrieval(root, entry("call-1")).ok).toBe(true);
    expect(spoolRetrieval(root, entry("call-1")).ok).toBe(true);
    expect(spoolRetrieval(root, entry("call-1", "run-20261204-000000-other")).ok).toBe(false);
    spoolRetrieval(root, entry("call-2", "run-20261204-000000-other"));
    expect(moveSpooledRetrievals({ root, run_id: RUN, binding_ref: ref }, { callId: "call-1" })).toBe(1);
    expect(ledger()).toHaveLength(1);
    expect(ledger()[0]).toMatchObject({ run_id: RUN, task_id: "T1", worker: "backend", query: "q" });
    expect(fs.readdirSync(retrievalSpoolDir(root))).toHaveLength(1);
    expect(moveSpooledRetrievals({ root, run_id: RUN, binding_ref: ref })).toBe(0);
    expect(ledger()).toHaveLength(1);
  });

  test("a repeated move after an interrupted one appends nothing", () => {
    const p = spoolRetrieval(root, entry("call-3")).path;
    const kept = fs.readFileSync(p);
    moveSpooledRetrievals({ root, run_id: RUN, binding_ref: ref });
    fs.writeFileSync(p, kept);
    moveSpooledRetrievals({ root, run_id: RUN, binding_ref: ref });
    expect(ledger()).toHaveLength(1);
    expect(fs.existsSync(p)).toBe(false);
  });

  test("a wrong binding or a closed run is refused and the entry stays", () => {
    const p = spoolRetrieval(root, entry("call-4")).path;
    expect(() => moveSpooledRetrievals({ root, run_id: RUN, binding_ref: `rb-${"0".repeat(32)}` })).toThrow(BindingRejectedError);
    fs.writeFileSync(path.join(root, ".guild", "runs", RUN, "provenance.json"), "{}");
    expect(() => moveSpooledRetrievals({ root, run_id: RUN, binding_ref: ref })).toThrow(RunClosedError);
    expect(fs.existsSync(p)).toBe(true);
    expect(ledger()).toHaveLength(0);
  });
});
