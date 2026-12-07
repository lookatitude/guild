/**
 * K05 recall telemetry: the query fingerprint is an HMAC keyed by a per-root
 * secret on the platform state root, and query text stays out of trace events
 * unless the caller opts in with `retrieval.capture_preview`.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";

import { recall } from "./recall";
import { readRetrievalLedger } from "./retrieval-ledger";
import { createGuildStorage } from "../../state";

const QUERY = "quokka deploy pin 4821";
const dirs: string[] = [];
let prevState: string | undefined;

beforeEach(() => {
  prevState = process.env["GUILD_STATE_HOME"];
  process.env["GUILD_STATE_HOME"] = tmp("k05-state-");
});
afterEach(() => {
  if (prevState === undefined) delete process.env["GUILD_STATE_HOME"];
  else process.env["GUILD_STATE_HOME"] = prevState;
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function tmp(prefix: string): string {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  dirs.push(d);
  return d;
}

function root(): string {
  const r = tmp("k05-root-");
  fs.mkdirSync(path.join(r, ".guild", "wiki", "decisions"), { recursive: true });
  fs.writeFileSync(path.join(r, ".guild", "wiki", "decisions", "q.md"), "---\ntype: decision\n---\n# quokka deploy\ndeploy the quokka\n");
  return r;
}

let runSeq = 0;
function runRecall(r: string, retrieval?: { capture_preview?: boolean }) {
  const runId = `run-k05-${++runSeq}`;
  const runDir = path.join(r, ".guild", "runs", runId);
  const res = recall(QUERY, { cwd: r, runDir, runId, _kgDisabled: true, ...(retrieval ? { retrieval } : {}) });
  const events = fs.readFileSync(path.join(runDir, "logs", "v1.4-events.jsonl"), "utf8")
    .split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Record<string, unknown>);
  const decision = events.find((e) => e["schema_version"] === "guild.trace.recall_decision.v1")!;
  const recallEv = events.find((e) => e["schema_version"] === "guild.trace.recall.v1")!;
  const analysis = events.filter((e) => e["schema_version"] === "guild.trace.analysis.v2");
  const ledger = readRetrievalLedger(runDir).records[0]!;
  return { res, runDir, decision, recallEv, analysis, ledger };
}

const bare = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

function eventBytes(runDir: string): string {
  return fs.readFileSync(path.join(runDir, "logs", "v1.4-events.jsonl"), "utf8");
}

describe("K05 · keyed recall query hash", () => {
  test("the same scrubbed query under two root keys hashes differently and never to the bare sha256", () => {
    const a = runRecall(root());
    const b = runRecall(root());
    expect(a.res.chunks.length).toBeGreaterThan(0);
    const ha = a.decision["query_hash"] as string;
    const hb = b.decision["query_hash"] as string;
    expect(ha).toMatch(/^[0-9a-f]{16}$/);
    expect(hb).toMatch(/^[0-9a-f]{16}$/);
    expect(ha).not.toBe(hb);
    expect(ha).not.toBe(bare(QUERY).slice(0, 16));
    for (const e of a.analysis) expect(e["prompt_hash"]).toBe(ha);
    expect(a.ledger.query.sha256).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(a.ledger.query.sha256).not.toBe(`sha256:${bare(QUERY)}`);
    expect(a.ledger.query.sha256).not.toBe(b.ledger.query.sha256);
  });

  test("the key is generated once on the platform state root, never under .guild/, and drives the digest", () => {
    const r = root();
    const a = runRecall(r);
    const keyFile = createGuildStorage(r).runtime("telemetry", "recall-query-hmac.key");
    expect(keyFile.startsWith(process.env["GUILD_STATE_HOME"]!)).toBe(true);
    expect(fs.statSync(keyFile).mode & 0o077).toBe(0);
    const key = Buffer.from(fs.readFileSync(keyFile, "utf8").trim(), "hex");
    expect(key.length).toBe(32);
    const mac = crypto.createHmac("sha256", key).update(QUERY).digest("hex");
    expect(a.decision["query_hash"]).toBe(mac.slice(0, 16));
    expect(a.ledger.query.sha256).toBe(`sha256:${mac}`);
    const again = runRecall(r);
    expect(again.decision["query_hash"]).toBe(a.decision["query_hash"]);
    expect(fs.readFileSync(keyFile, "utf8").trim()).toBe(key.toString("hex"));
  });

  test("an unusable state root only breaks correlation: recall still returns chunks and a keyed hash", () => {
    const blocker = path.join(tmp("k05-blocked-"), "not-a-dir");
    fs.writeFileSync(blocker, "x");
    process.env["GUILD_STATE_HOME"] = blocker;
    const a = runRecall(root());
    expect(a.res.chunks.length).toBeGreaterThan(0);
    expect(a.decision["query_hash"]).toMatch(/^[0-9a-f]{16}$/);
    expect(a.decision["query_hash"]).not.toBe(bare(QUERY).slice(0, 16));
  });
});

describe("K05 · key file hardening", () => {
  const keyFileOf = (r: string) => createGuildStorage(r).runtime("telemetry", "recall-query-hmac.key");
  const mac = (key: Buffer) => crypto.createHmac("sha256", key).update(QUERY).digest("hex").slice(0, 16);
  const plant = (r: string, hex: string, mode: number) => {
    const f = keyFileOf(r);
    fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
    fs.writeFileSync(f, hex + "\n", { mode });
    fs.chmodSync(f, mode);
    return f;
  };

  test("a state root that resolves inside the repo never receives the key", () => {
    const r = root();
    fs.mkdirSync(path.join(r, ".guild", "state"));
    const link = path.join(tmp("k05-link-"), "state");
    fs.symlinkSync(path.join(r, ".guild", "state"), link);
    process.env["GUILD_STATE_HOME"] = link;
    const a = runRecall(r);
    expect(a.res.chunks.length).toBeGreaterThan(0);
    expect(a.decision["query_hash"]).not.toBe(bare(QUERY).slice(0, 16));
    const found = (fs.readdirSync(r, { recursive: true }) as string[]).filter((p) => p.endsWith(".key"));
    expect(found).toEqual([]);
  });

  test("a state root under a repo dir named ..state is still inside the repo", () => {
    const r = root();
    process.env["GUILD_STATE_HOME"] = path.join(r, "..state");
    const a = runRecall(r);
    expect(a.res.chunks.length).toBeGreaterThan(0);
    const found = (fs.readdirSync(r, { recursive: true }) as string[]).filter((p) => p.endsWith(".key"));
    expect(found).toEqual([]);
  });

  test.if(process.platform === "darwin")("a key carrying a macOS ACL is not used", () => {
    const r = root();
    const exposed = crypto.randomBytes(32);
    const f = plant(r, exposed.toString("hex"), 0o600);
    expect(spawnSync("/bin/chmod", ["+a", "everyone allow read", f]).status).toBe(0);
    const a = runRecall(r);
    expect(a.res.chunks.length).toBeGreaterThan(0);
    expect(a.decision["query_hash"]).not.toBe(mac(exposed));
  });

  test("a FIFO at the key path does not hang recall", () => {
    const r = root();
    const f = keyFileOf(r);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    expect(spawnSync("mkfifo", [f]).status).toBe(0);
    const a = runRecall(r);
    expect(a.res.chunks.length).toBeGreaterThan(0);
    expect(a.decision["query_hash"]).toMatch(/^[0-9a-f]{16}$/);
  });

  test("a key readable by others is not used and is replaced by a private one", () => {
    const r = root();
    const exposed = crypto.randomBytes(32);
    const f = plant(r, exposed.toString("hex"), 0o644);
    const a = runRecall(r);
    expect(a.decision["query_hash"]).not.toBe(mac(exposed));
    expect(fs.statSync(f).mode & 0o077).toBe(0);
    expect(fs.readFileSync(f, "utf8").trim()).not.toBe(exposed.toString("hex"));
  });

  test("a cached key that becomes readable by others stops being used", () => {
    const r = root();
    runRecall(r);
    const f = keyFileOf(r);
    const old = Buffer.from(fs.readFileSync(f, "utf8").trim(), "hex");
    fs.chmodSync(f, 0o644);
    expect(runRecall(r).decision["query_hash"]).not.toBe(mac(old));
    expect(fs.statSync(f).mode & 0o077).toBe(0);
  });

  test("a state directory writable by others gets no persisted key", () => {
    const r = root();
    const state = process.env["GUILD_STATE_HOME"]!;
    fs.chmodSync(state, 0o777);
    try {
      const a = runRecall(r);
      expect(a.res.chunks.length).toBeGreaterThan(0);
      expect(fs.existsSync(keyFileOf(r))).toBe(false);
    } finally {
      fs.chmodSync(state, 0o700);
    }
  });

  test("replacing the key file rotates the key in a running process", () => {
    const r = root();
    runRecall(r);
    const f = keyFileOf(r);
    fs.rmSync(f);
    const fresh = crypto.randomBytes(32);
    plant(r, fresh.toString("hex"), 0o600);
    expect(runRecall(r).decision["query_hash"]).toBe(mac(fresh));
  });
});

describe("K05 · no query plaintext in trace events by default", () => {
  test("recall and recall_decision events carry no query text unless capture_preview is set", () => {
    const off = runRecall(root());
    expect(off.decision["query_preview"]).toBe("");
    expect(off.recallEv["query"]).toBe("<omitted>");
    const bytes = eventBytes(off.runDir);
    for (const s of ["4821", "quokka deploy pin"]) expect(bytes).not.toContain(s);

    const on = runRecall(root(), { capture_preview: true });
    expect(on.decision["query_preview"]).toBe(QUERY);
    expect(on.recallEv["query"]).toBe(QUERY);
  });
});
