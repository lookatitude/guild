/**
 * retrieval-spool.test.ts — a binding plus an envelope becomes exactly one
 * attributed ledger record in the run the call started in, whoever finishes it
 * and wherever a previous finisher died.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createRunLifecycle, type RunLifecycleEnv, type StartRunOpts } from "../../lifecycle";
import { withStableLock } from "../../state";
import { createGuildStorage, type GuildStorage } from "../../state";
import { contentDigest, readRetrievalLedger } from "./retrieval-ledger";
import {
  allocateRetrievalId,
  finalizeRetrieval,
  finalizeRetrievalLocked,
  finalizeRunClaims,
  isAcceptableRetrievalEvidence,
  retrievalSpoolDir,
  retrievalSpoolStatus,
  sweepRetrievalSpool,
  writeCallBinding,
  writeRetrievalEnvelope,
} from "./retrieval-spool";

class Killed extends Error {}
const kill = (): never => {
  throw new Killed("simulated kill");
};

const RUN_A = "run-20261204-100000-alpha";
const RUN_B = "run-20261204-110000-bravo";

let base: string;
let root: string;
let storage: GuildStorage;
const savedCache = process.env["GUILD_CACHE_HOME"];

beforeEach(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-spool-")));
  root = path.join(base, "proj");
  fs.mkdirSync(path.join(root, ".git"), { recursive: true });
  fs.mkdirSync(path.join(root, ".guild", "runs", RUN_A), { recursive: true });
  fs.mkdirSync(path.join(root, ".guild", "runs", RUN_B), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "schema_version: guild.root.v1\nlevel: project\n");
  process.env["GUILD_CACHE_HOME"] = path.join(base, "cache");
  storage = createGuildStorage(root, { activeRoot: root });
});

afterEach(() => {
  if (savedCache === undefined) delete process.env["GUILD_CACHE_HOME"];
  else process.env["GUILD_CACHE_HOME"] = savedCache;
  fs.rmSync(base, { recursive: true, force: true });
});

const runDir = (run: string): string => path.join(root, ".guild", "runs", run);
const records = (run: string) => readRetrievalLedger(runDir(run)).records;
const spoolFiles = (): string[] =>
  ["bindings", "envelopes", "claims"].flatMap((k) => {
    const d = path.join(retrievalSpoolDir(storage), k);
    return fs.existsSync(d) ? fs.readdirSync(d).map((n) => `${k}/${n}`) : [];
  });

const ITEMS = [
  { ref: "wiki:decisions/a.md", content_sha256: contentDigest("alpha body") },
  { ref: "wiki:patterns/b.md", content_sha256: contentDigest("beta body") },
];

/** The pre-tool handler's half and the server's half of one call. */
function call(run: string, opts: { worker?: string; task?: string; session?: string; query?: string; preview?: boolean } = {}): string {
  const id = allocateRetrievalId();
  writeCallBinding(storage, { retrieval_id: id, root, run_id: run, task_id: opts.task ?? "lt-1", worker_id: opts.worker ?? "w-1", session_id: opts.session ?? "s-1" });
  writeRetrievalEnvelope({ storage, retrieval_id: id, query: opts.query ?? "how do we publish", items: ITEMS, sources: [{ kind: "local_snapshot", snapshot_key: "k" }], mode: "knowledge_query", capture_preview: opts.preview === true });
  return id;
}

const locked = <T>(run: string, fn: () => T): T => withStableLock(runDir(run), fn);

describe("one record per retrieval id", () => {
  it("two handlers given the same retrieval id produce one ledger record", () => {
    const id = call(RUN_A);
    const first = finalizeRetrievalLocked(storage, id);
    const second = finalizeRetrievalLocked(storage, id);
    expect(first.status).toBe("written");
    expect(second.status).toBe("incomplete");
    expect(records(RUN_A).map((r) => r.query_id)).toEqual([id]);
    expect(spoolFiles()).toEqual([]);
  });

  it("two handlers racing on the same id, the first killed after its claim: one record", () => {
    const id = call(RUN_A);
    expect(() => locked(RUN_A, () => finalizeRetrieval(storage, id, { faults: { afterClaim: kill } }))).toThrow(Killed);
    expect(locked(RUN_A, () => finalizeRetrieval(storage, id)).status).toBe("written");
    expect(records(RUN_A)).toHaveLength(1);
  });

  it("a handler killed after the claim and one killed after the write each leave a state the sweep finishes with one record", () => {
    const afterClaim = call(RUN_A);
    const afterWrite = call(RUN_A);
    expect(() => locked(RUN_A, () => finalizeRetrieval(storage, afterClaim, { faults: { afterClaim: kill } }))).toThrow(Killed);
    expect(() => locked(RUN_A, () => finalizeRetrieval(storage, afterWrite, { faults: { afterLedgerWrite: kill } }))).toThrow(Killed);
    expect(records(RUN_A).map((r) => r.query_id)).toEqual([afterWrite]);

    const swept = sweepRetrievalSpool(storage);
    expect(swept.finalized.map((f) => f.status)).toEqual(["written", "written"]);
    expect(records(RUN_A).map((r) => r.query_id).sort()).toEqual([afterClaim, afterWrite].sort());
    expect(spoolFiles()).toEqual([]);
    // A third pass finds nothing to do and writes nothing.
    expect(sweepRetrievalSpool(storage).finalized).toEqual([]);
    expect(records(RUN_A)).toHaveLength(2);
  });

  it("a handler killed after the sidecars, before cleanup: the next one only cleans up", () => {
    const id = call(RUN_A);
    expect(() => locked(RUN_A, () => finalizeRetrieval(storage, id, { faults: { afterSidecars: kill } }))).toThrow(Killed);
    expect(finalizeRetrievalLocked(storage, id).status).toBe("written");
    expect(records(RUN_A)).toHaveLength(1);
    expect(spoolFiles()).toEqual([]);
  });

  it("the ledger's record count and corruption check are unchanged by sources sidecars", () => {
    const id = call(RUN_A);
    finalizeRetrievalLocked(storage, id);
    const ledger = readRetrievalLedger(runDir(RUN_A));
    expect(fs.existsSync(path.join(runDir(RUN_A), "knowledge", "retrieval-sources", `${id}.json`))).toBe(true);
    expect(fs.existsSync(path.join(runDir(RUN_A), "knowledge", "retrieval-attribution", `${id}.json`))).toBe(true);
    expect(ledger.records).toHaveLength(1);
    expect(ledger.losses).toEqual([]);
    expect(ledger.groups[0]?.metrics.query_count.value).toBe(1);
    expect(ledger.groups[0]?.metrics.query_count.coverage.state).toBe("complete");
    // The sidecar folders hold JSON but are not record folders: removing them changes nothing.
    fs.rmSync(path.join(runDir(RUN_A), "knowledge", "retrieval-sources"), { recursive: true });
    fs.rmSync(path.join(runDir(RUN_A), "knowledge", "retrieval-attribution"), { recursive: true });
    expect(readRetrievalLedger(runDir(RUN_A))).toEqual(ledger);
  });
});

describe("the one retrieval spool (the lifecycle spool from the authority channel folded in)", () => {
  it("finishing one run's entries moves them once and leaves another run's entry in the spool", () => {
    const mine = call(RUN_A);
    const theirs = call(RUN_B);
    expect(locked(RUN_A, () => finalizeRunClaims(storage, root, RUN_A)).map((r) => r.status)).toEqual(["written"]);
    expect(records(RUN_A).map((r) => r.query_id)).toEqual([mine]);
    expect(records(RUN_B)).toEqual([]);
    expect(locked(RUN_A, () => finalizeRunClaims(storage, root, RUN_A))).toEqual([]);
    expect(records(RUN_A)).toHaveLength(1);
    expect(spoolFiles().filter((f) => f.includes(theirs))).toHaveLength(2);
  });
});

describe("the run the query started in", () => {
  it("a session that moves to the next run between the query and the recovery of its claim: the record goes to the first run", () => {
    const sentinel = path.join(root, ".guild", "runs", "current-run-id");
    fs.writeFileSync(sentinel, RUN_A);
    const id = call(RUN_A);
    expect(() => locked(RUN_A, () => finalizeRetrieval(storage, id, { faults: { afterClaim: kill } }))).toThrow(Killed);
    fs.writeFileSync(sentinel, RUN_B);
    sweepRetrievalSpool(storage);
    expect(records(RUN_A).map((r) => r.query_id)).toEqual([id]);
    expect(fs.existsSync(path.join(runDir(RUN_B), "knowledge"))).toBe(false);
    const attribution = JSON.parse(fs.readFileSync(path.join(runDir(RUN_A), "knowledge", "retrieval-attribution", `${id}.json`), "utf8"));
    expect(attribution).toMatchObject({ run_id: RUN_A, task_id: "lt-1", worker_id: "w-1" });
  });

  it("a claim found after its run closed is reported as lost evidence and written nowhere", () => {
    const id = call(RUN_A);
    expect(() => locked(RUN_A, () => finalizeRetrieval(storage, id, { faults: { afterClaim: kill } }))).toThrow(Killed);
    fs.writeFileSync(path.join(runDir(RUN_A), "provenance.json"), "{}");
    expect(retrievalSpoolStatus(storage).lost_evidence.map((e) => e.retrieval_id)).toEqual([id]);
    expect(finalizeRetrievalLocked(storage, id).status).toBe("lost_evidence");
    const swept = sweepRetrievalSpool(storage);
    expect(swept.lost_evidence.map((e) => e.retrieval_id)).toEqual([id]);
    expect(fs.existsSync(path.join(runDir(RUN_A), "knowledge"))).toBe(false);
    expect(fs.existsSync(path.join(runDir(RUN_B), "knowledge"))).toBe(false);
    expect(spoolFiles()).toEqual([]);
  });

  it("a handler killed after reading the binding, before the claim, and one killed after the claim, before the write: one attributed record each", () => {
    const beforeClaim = call(RUN_A, { worker: "w-early", task: "lt-early" });
    const beforeWrite = call(RUN_A, { worker: "w-late", task: "lt-late" });
    expect(() => locked(RUN_A, () => finalizeRetrieval(storage, beforeClaim, { faults: { afterBindingRead: kill } }))).toThrow(Killed);
    expect(fs.existsSync(path.join(retrievalSpoolDir(storage, "claims"), `${beforeClaim}.json`))).toBe(false);
    expect(() => locked(RUN_A, () => finalizeRetrieval(storage, beforeWrite, { faults: { afterClaim: kill } }))).toThrow(Killed);
    expect(records(RUN_A)).toHaveLength(0);
    sweepRetrievalSpool(storage);
    const byId = new Map(records(RUN_A).map((r) => [r.query_id, r]));
    expect([...byId.keys()].sort()).toEqual([beforeClaim, beforeWrite].sort());
    expect(byId.get(beforeClaim)?.task_id).toBe("lt-early");
    expect(byId.get(beforeWrite)?.task_id).toBe("lt-late");
    for (const [id, worker] of [[beforeClaim, "w-early"], [beforeWrite, "w-late"]] as const) {
      expect(isAcceptableRetrievalEvidence(runDir(RUN_A), id)).toBe(true);
      const a = JSON.parse(fs.readFileSync(path.join(runDir(RUN_A), "knowledge", "retrieval-attribution", `${id}.json`), "utf8"));
      expect(a.worker_id).toBe(worker);
    }
  });

  it("a query containing a secret, with previews disabled, leaves no query text in an envelope that is then abandoned", () => {
    const secret = "AKIAIOSFODNN7EXAMPLE";
    const query = `deploy key ${secret} for the staging bucket`;
    const id = writeRetrievalEnvelope({ storage, retrieval_id: null, query, items: ITEMS, sources: [], mode: "knowledge_query" });
    const text = fs.readFileSync(path.join(retrievalSpoolDir(storage, "envelopes"), `${id}.json`), "utf8");
    expect(text).not.toContain(secret);
    expect(text).not.toContain("staging bucket");
    expect(text).not.toContain("alpha body");
    const env = JSON.parse(text);
    expect(env.attributed).toBe(false);
    expect(env.evidence.query.preview).toBeNull();
    expect(env.evidence.query.sha256).toMatch(/^sha256:[a-f0-9]{64}$/);
    // Abandoned: no binding ever names it. Reported, then swept after a day.
    expect(retrievalSpoolStatus(storage).unattributed.map((e) => e.retrieval_id)).toEqual([id]);
    expect(sweepRetrievalSpool(storage).removed_unattributed).toEqual([]);
    expect(sweepRetrievalSpool(storage, { now: Date.now() + 25 * 3600_000 }).removed_unattributed).toEqual([id]);
    expect(spoolFiles()).toEqual([]);
  });

  it("with a preview enabled, the preview is scrubbed", () => {
    const id = call(RUN_A, { query: "rotate AKIAIOSFODNN7EXAMPLE today", preview: true });
    const text = fs.readFileSync(path.join(retrievalSpoolDir(storage, "envelopes"), `${id}.json`), "utf8");
    expect(text).not.toContain("AKIAIOSFODNN7EXAMPLE");
  });
});

describe("the sweep and the close", () => {
  it("with the post-tool event never delivered, the sweep joins a binding and its envelope and writes one attributed record", () => {
    const id = call(RUN_A, { worker: "w-9" });
    expect(retrievalSpoolStatus(storage).pending.map((e) => e.retrieval_id)).toEqual([id]);
    const swept = sweepRetrievalSpool(storage);
    expect(swept.finalized).toEqual([{ retrieval_id: id, status: "written", run_id: RUN_A }]);
    expect(records(RUN_A)).toHaveLength(1);
    expect(isAcceptableRetrievalEvidence(runDir(RUN_A), id)).toBe(true);
  });

  it("a binding whose call is still running is left for later", () => {
    const id = allocateRetrievalId();
    writeCallBinding(storage, { retrieval_id: id, root, run_id: RUN_A });
    expect(sweepRetrievalSpool(storage).finalized).toEqual([]);
    expect(spoolFiles()).toEqual([`bindings/${id}.json`]);
  });

  it("a run closes with a binding whose call never returned: the binding is removed and no record is written", () => {
    const id = allocateRetrievalId();
    writeCallBinding(storage, { retrieval_id: id, root, run_id: RUN_A });
    const out = locked(RUN_A, () => finalizeRunClaims(storage, root, RUN_A));
    expect(out.map((r) => r.status)).toEqual(["incomplete"]);
    expect(spoolFiles()).toEqual([]);
    expect(fs.existsSync(path.join(runDir(RUN_A), "knowledge"))).toBe(false);
  });

  it("a run closed with an outstanding claim finishes the claim inside the close without deadlock", () => {
    // closeRun's lifecycle files live in memory; its lock and the run's ledger are real.
    const mem = new Map<string, string>();
    const order: string[] = [];
    const env: RunLifecycleEnv = {
      now: () => "2026-12-04T12:00:00Z",
      fs: {
        mkdirp: () => {},
        writeFile: (p, c) => {
          if (p.endsWith("provenance.json")) order.push("close-record");
          mem.set(p, c);
        },
        readFile: (p) => mem.get(p) ?? null,
        exists: (p) => mem.has(p),
        removeTree: () => {},
      },
      withRunBindingExclusion: <T>(_r: string, runId: string, fn: () => T): T => withStableLock(runDir(runId), fn),
      finishRetrievalClaims: (_r, runId) => {
        order.push("claims");
        finalizeRunClaims(storage, root, runId);
      },
      resolveHost: (requested) => ({ requested, resolved: "claude" }),
    };
    (env as RunLifecycleEnv & { __rootHint?: string }).__rootHint = root;
    const lc = createRunLifecycle(env);
    const opts = {
      command: "/guild:plan", arguments: {}, cwd: root, root, target_kind: "regular_project",
      workspace: { is_workspace: false, root }, project: "p", host_requested: "auto",
      model_tier_policy: "default", ignore_policy: "default", scan_policy: "default", initiative: null,
    } as unknown as StartRunOpts;
    const run = lc.startRun(opts);
    fs.mkdirSync(runDir(run), { recursive: true });
    const id = call(run);
    const noReturn = allocateRetrievalId();
    writeCallBinding(storage, { retrieval_id: noReturn, root, run_id: run });
    const elsewhere = call(RUN_B);
    expect(() => withStableLock(runDir(run), () => finalizeRetrieval(storage, id, { faults: { afterClaim: kill } }))).toThrow(Killed);

    const bindingKey = [...mem.keys()].find((k) => k.includes(run) && /binding/.test(path.basename(k)) && k.endsWith(".json"));
    const bindingRef = bindingKey ? (JSON.parse(mem.get(bindingKey)!) as { binding_ref: string }).binding_ref : "";
    lc.closeRun(run, { status: "closed", binding_ref: bindingRef });

    expect(order).toEqual(["claims", "close-record"]);
    expect(records(run).map((r) => r.query_id)).toEqual([id]);
    expect(spoolFiles().some((f) => f.includes(noReturn))).toBe(false);
    // Another run's call is not this close's business.
    expect(spoolFiles().some((f) => f.includes(elsewhere))).toBe(true);
    expect(records(RUN_B)).toHaveLength(0);
  });
});

describe("attribution", () => {
  it("two sessions whose hosts reuse the same call id get distinct retrieval ids and separate records", () => {
    const hostCallId = "toolu_01SAME";
    const a = call(RUN_A, { session: "sess-a" });
    const b = call(RUN_B, { session: "sess-b" });
    expect(a).not.toBe(b);
    expect(a).not.toContain(hostCallId);
    sweepRetrievalSpool(storage);
    expect(records(RUN_A).map((r) => r.query_id)).toEqual([a]);
    expect(records(RUN_B).map((r) => r.query_id)).toEqual([b]);
  });

  it("no input patch: the server allocates its own id, the record is unattributed and not accepted as evidence", () => {
    const id = writeRetrievalEnvelope({ storage, retrieval_id: null, query: "q", items: ITEMS, sources: [], mode: "knowledge_query" });
    const swept = sweepRetrievalSpool(storage);
    expect(swept.unattributed.map((e) => e.retrieval_id)).toEqual([id]);
    expect(swept.finalized).toEqual([]);
    expect(records(RUN_A)).toHaveLength(0);
    expect(isAcceptableRetrievalEvidence(runDir(RUN_A), id)).toBe(false);
  });

  it("with the input patch applied, the record is attributed even when the post-tool event never arrives", () => {
    const id = call(RUN_A, { worker: "w-patched" });
    sweepRetrievalSpool(storage);
    expect(isAcceptableRetrievalEvidence(runDir(RUN_A), id)).toBe(true);
  });
});
