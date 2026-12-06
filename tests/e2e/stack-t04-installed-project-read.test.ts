/**
 * T04 installed runtime: the compiled `runtime/scripts/stack-operations.js`, copied outside the
 * checkout and run with plain `node`, serves the complete project read (AT28-AT30 surface):
 * negotiated C9 metric series, paged drilldown with a cursor that survives a new process,
 * stale-snapshot refusal and un-negotiated refusal. Proves the bundle, not the source module.
 * The A02 differential (vendored v2 read schemas equal the frozen contract) is mandatory when
 * T04_REQUIRE_A02=1.
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

const PLUGIN = path.resolve(__dirname, "../..");
const PACKAGE_PATHS = [".claude-plugin/plugin.json", "guild.inventory.json", "runtime/scripts/stack-operations.js"];
const A02_ROOT = process.env["A02_CONTRACT_ROOT"] ?? path.resolve(PLUGIN, "../contracts/guild-stack/v2");
const A02_PRESENT = fs.existsSync(path.join(A02_ROOT, "schemas", "metric-series.schema.json"));
const REQUIRE = process.env["T04_REQUIRE_A02"] === "1";
const V2 = ["guild.stack.read-request.v2", "guild.stack.metric-series.v2", "guild.stack.metric-drilldown.v2"];
const COMPLETE = { eligible: 1, covered: 1, excluded: 0, missing: 0, state: "complete", reason: null, exclusion_reasons: [] };
const H = `sha256:${"a".repeat(64)}`;

let home = "", root = "", install = "", state = "", session: any = null, source = "";
function call(request: unknown): any {
  const r = spawnSync("node", [path.join(install, "runtime/scripts/stack-operations.js"), "--cwd", root], {
    input: JSON.stringify(request), encoding: "utf8", cwd: home,
    env: { PATH: process.env.PATH ?? "", HOME: home, GUILD_STATE_HOME: state },
  });
  return JSON.parse(r.stdout.trim().split("\n").pop()!);
}
function ev(run: string, n: number, output: number): unknown {
  return {
    schema_version: "guild.trace.analysis.v3", event_id: `record-${String(n).padStart(3, "0")}`, sequence: n, event_class: "request_completed",
    at: new Date(Date.parse("2026-10-26T00:00:00Z") + n * 1000).toISOString(),
    lineage: { source_id: source, run_id: run, execution_id: "exec-1", host_session_id: "host-session-1", initiative_id: null, goal_id: null, logical_task_id: null, attempt_id: null, agent_instance_id: null, request_id: `req-${n}` },
    operation_id: null, component_invocation_id: null, actor_id: "agent-1", pins: { assignment: H, definition: H, configuration: H, workflow: H, policy: H }, requested_model: "requested-model",
    observed_identity: { provider: "provider", model: "observed-model", status: "observed", reason: null },
    usage: {
      granularity: "leaf_request", observation_id: `obs-${n}`, revision: 1, final: true, accounting_identity: `req-${n}`, parent_accounting_identity: null, inclusion: "leaf_exclusive",
      input_inclusive: 1, output, cache_read_subset: 0, cache_write_subset: 0, total: 1 + output, cost_usd: null, cost_basis: "unavailable", currency: "USD", pricing_version: null,
      usage_semantics: "inclusive_input_cache_subset.v1", coverage: COMPLETE, native_baseline_usd: null, native_cumulative_usd: null,
    },
    payload_ref: null, prompt_hash: null, redaction_version: "guild.trace-scrub.v1", capture: COMPLETE, interval: null,
  };
}
function writeRun(run: string, events: unknown[]): void {
  const p = path.join(root, ".guild", "runs", run, "trace.jsonl");
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, events.map((e) => JSON.stringify(e)).join("\n") + "\n");
}
function runsTree(): Record<string, string> {
  const out: Record<string, string> = {}, base = path.join(root, ".guild", "runs");
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out[path.relative(base, p)] = createHash("sha256").update(fs.readFileSync(p)).digest("hex"); } };
  walk(base);
  return out;
}
const query = (extra: Record<string, unknown> = {}) => call({
  action: "project_query", request_id: "q-1", session_id: session.session_id, source_ids: [source],
  operation: "metric_series", metric_id: "M07.output_tokens", accept: V2, ...extra,
});

beforeAll(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-t04-installed-")));
  root = path.join(home, "project"); install = path.join(home, "install", "guild"); state = path.join(home, "private-state");
  for (const rel of PACKAGE_PATHS) { const t = path.join(install, rel); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(path.join(PLUGIN, rel), t); }
  const put = (rel: string, body: string) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); };
  fs.mkdirSync(path.join(root, ".git"), { recursive: true });
  put(".guild/guild.yaml", "schema_version: guild.root.v1\nkind: project\n");
  put(".guild/storage-layout.json", JSON.stringify({ storage_layout_version: 2 }) + "\n");
  put(".guild/config/project.json", JSON.stringify({ advisorRounds: 2, tiers: { default: "mid" } }) + "\n");
  session = call({ action: "bind" });
  source = session.root.source_id;
  // AT28 shape: 501 records, output only on record 501.
  writeRun("run-1", Array.from({ length: 501 }, (_, i) => ev("run-1", i + 1, i === 500 ? 7 : 0)));
});
afterAll(() => { if (home) fs.rmSync(home, { recursive: true, force: true }); });

describe("T04 · installed complete project read", () => {
  it("the installed bundle is the compiled entry, not the source module", () => {
    const bundle = fs.readFileSync(path.join(install, "runtime/scripts/stack-operations.js"), "utf8");
    expect(bundle).toContain("projectReadScope");
    expect(bundle).not.toMatch(/require\(["'][^"']*project-read-v2/);
  });

  it("negotiates the v2 read versions on the same entry", () => {
    const n = call({ action: "negotiate", request_id: "n-1", client_supported: V2 });
    expect(n.status).toBe("compatible");
    for (const v of V2) expect(n.server_supported).toContain(v);
  });

  it("serves a complete C9 series over every record (AT28) and leaves the source untouched", () => {
    const before = runsTree();
    const req = query();
    expect(req.schema_version).toBe("guild.stack.read-request.v2");
    expect(req.query.snapshot.source_ids).toEqual([source]);
    const s = call({ action: "metric_series", request: req, accept: V2 });
    expect(s.schema_version).toBe("guild.stack.metric-series.v2");
    const all = s.points.find((p: any) => p.key === "all");
    expect(all).toMatchObject({ value: 7, exact_total: 7, coverage: { eligible: 501, covered: 501, state: "complete" } });
    expect(runsTree()).toEqual(before);
  });

  it("pages drilldown across processes with the persisted cursor key (AT29)", () => {
    const req = query({ operation: "metric_drilldown", limit: 200 });
    const p1 = call({ action: "metric_drilldown", request: req, accept: V2 });
    expect(p1.schema_version).toBe("guild.stack.metric-drilldown.v2");
    expect(p1.records.length).toBe(200);
    expect(typeof p1.next_cursor).toBe("string");
    const p2 = call({ action: "metric_drilldown", request: { ...req, cursor: p1.next_cursor }, accept: V2 });
    expect(p2.records.length).toBe(200);
    expect(p2.records[0]).not.toEqual(p1.records[0]);
    const forged = call({ action: "metric_drilldown", request: { ...req, cursor: p1.next_cursor.slice(0, -2) + "AA" }, accept: V2 });
    expect(forged).toMatchObject({ schema_version: "guild.stack.refusal.v2", code: "invalid_request" });
  });

  it("refuses un-negotiated versions, unknown fields and foreign sources", () => {
    const req = query();
    expect(call({ action: "metric_series", request: req, accept: ["guild.stack.metric-series.v1"] })).toMatchObject({ schema_version: "guild.stack.refusal.v2", code: "unsupported_schema" });
    expect(call({ action: "metric_series", request: req })).toMatchObject({ schema_version: "guild.stack.refusal.v2", code: "invalid_request" });
    expect(call({ action: "metric_series", request: req, accept: V2, extra: 1 })).toMatchObject({ code: "invalid_request" });
    expect(query({ source_ids: ["not-bound"] })).toMatchObject({ schema_version: "guild.stack.refusal.v2", request_id: "q-1", code: "authority_conflict" });
    expect(query({ session_id: "bad/id" })).toMatchObject({ schema_version: "guild.stack.refusal.v2", code: "invalid_request" });
    expect(query({ source_ids: ["bad/id"] })).toMatchObject({ schema_version: "guild.stack.refusal.v2", code: "invalid_request" });
    expect(query({ session_id: "no-such-session" })).toMatchObject({ schema_version: "guild.stack.refusal.v2", code: "authority_conflict" });
  });

  it("a source change between pages is a stale refusal, never a mixed page (AT29)", () => {
    const req = query({ operation: "metric_drilldown", limit: 200 });
    const p1 = call({ action: "metric_drilldown", request: req, accept: V2 });
    writeRun("run-2", [ev("run-2", 1, 3)]);
    try {
      expect(call({ action: "metric_series", request: { ...req, operation: "metric_series", result_schema_id: "https://guildstack.dev/contracts/guild-stack/v2/metric-series.schema.json" }, accept: V2 }))
        .toMatchObject({ schema_version: "guild.stack.refusal.v2", code: "stale_source", retryable: true });
      expect(call({ action: "metric_drilldown", request: { ...req, cursor: p1.next_cursor }, accept: V2 }))
        .toMatchObject({ schema_version: "guild.stack.refusal.v2", code: "stale_cursor", retryable: true });
    } finally { fs.rmSync(path.join(root, ".guild", "runs", "run-2"), { recursive: true, force: true }); }
  });

  it("a record appended after the request's as_of refuses a later page as stale_cursor", () => {
    const req = query({ operation: "metric_drilldown", limit: 200 });
    const p1 = call({ action: "metric_drilldown", request: req, accept: V2 });
    const late = ev("run-3", 1, 1) as any;
    late.at = new Date(Date.parse(req.query.snapshot.as_of) + 60_000).toISOString();
    writeRun("run-3", [late]);
    try {
      expect(call({ action: "metric_drilldown", request: { ...req, cursor: p1.next_cursor }, accept: V2 })).toMatchObject({ code: "stale_cursor", retryable: true });
      expect(call({ action: "metric_drilldown", request: req, accept: V2 })).toMatchObject({ code: "stale_source", retryable: true });
    } finally { fs.rmSync(path.join(root, ".guild", "runs", "run-3"), { recursive: true, force: true }); }
  });

  it("vendored v2 read schemas equal the frozen A02 contract (mandatory when T04_REQUIRE_A02=1)", () => {
    if (!A02_PRESENT) { expect(REQUIRE).toBe(false); return; }
    const vendored = JSON.parse(fs.readFileSync(path.join(PLUGIN, "src/domains/lifecycle/stack/stack-contracts.v2.generated.json"), "utf8")).schemas;
    for (const name of ["common", "read-request", "metric-series", "metric-drilldown", "refusal"]) {
      const frozen = JSON.parse(fs.readFileSync(path.join(A02_ROOT, "schemas", `${name}.schema.json`), "utf8"));
      expect(vendored[`${name}.schema.json`]).toEqual(frozen);
    }
  });
});
