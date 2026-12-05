/**
 * K05 / AT52: the guild-memory MCP `wiki_search` records retrievals through the
 * same ledger writer as CLI recall, and `recall --ledger` reads them back.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { callInProcess } from "./mcp";
import { readRetrievalLedger } from "../domains/knowledge";
import { startFixtureRun } from "../../tests/fixtures/started-run";

const ROOT = path.resolve(__dirname, "..", "..");
// The shipped reader: the compiled recall CLI under plain node.
const RECALL_CLI = path.join(ROOT, "runtime", "scripts", "recall.js");
const SECRET_QUERY = "deploy pin 4417";

let prevState: string | undefined;
let prevRun: string | undefined;

function project(): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-mcp-k05-")));
  fs.mkdirSync(path.join(root, ".guild", "wiki", "decisions"), { recursive: true });
  fs.writeFileSync(
    path.join(root, ".guild", "wiki", "decisions", "deploy-pin.md"),
    "---\ntype: decision\nconfidence: high\n---\n\n# Deploy pin\n\nRotate the deploy pin every release.\n",
  );
  fs.mkdirSync(path.join(root, ".guild", "runs"), { recursive: true });
  return root;
}

function payload(result: unknown): Record<string, unknown> {
  const content = (result as { content?: Array<{ text?: string }> }).content ?? [];
  return JSON.parse(content.map((c) => c.text ?? "").join("\n")) as Record<string, unknown>;
}

function search(args: Record<string, unknown>) {
  return callInProcess("wiki", "wiki_search", args).then(payload);
}

function allBytes(dir: string): string {
  if (!fs.existsSync(dir)) return "";
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => fs.readFileSync(path.join(d.parentPath, d.name), "utf8"))
    .join("\n");
}

beforeEach(() => {
  prevState = process.env["GUILD_STATE_HOME"];
  prevRun = process.env["GUILD_RUN_ID"];
  process.env["GUILD_STATE_HOME"] = fs.mkdtempSync(path.join(os.tmpdir(), "guild-mcp-k05-state-"));
  delete process.env["GUILD_RUN_ID"];
});

afterEach(() => {
  if (prevState === undefined) delete process.env["GUILD_STATE_HOME"];
  else process.env["GUILD_STATE_HOME"] = prevState;
  if (prevRun === undefined) delete process.env["GUILD_RUN_ID"];
  else process.env["GUILD_RUN_ID"] = prevRun;
});

describe("K05 MCP wiki_search retrieval ledger", () => {
  it("AT52 · explicit run_id: hit, miss and repeat hit become three keyed records with no query text", async () => {
    const root = project();
    const runDir = path.join(root, ".guild", "runs", "run-mcp");
    const first = await search({ query: SECRET_QUERY, cwd: root, run_id: "run-mcp" });
    const miss = await search({ query: "kubernetes ingress", cwd: root, run_id: "run-mcp" });
    await search({ query: SECRET_QUERY, cwd: root, run_id: "run-mcp" });

    expect((first["results"] as unknown[]).length).toBe(1);
    expect((first["retrieval"] as { status: string }).status).toBe("hit");
    expect((miss["retrieval"] as { status: string }).status).toBe("miss");

    const ledger = readRetrievalLedger(runDir);
    expect(ledger.state).toBe("available");
    expect(ledger.records.length).toBe(3);
    for (const r of ledger.records) {
      expect(r.entry_point).toBe("mcp_wiki_search");
      expect(r.mode).toBe("wiki_search");
      expect(r.query.preview).toBeNull();
      expect(r.generation.state).toBe("unbound");
    }
    const m = ledger.groups[0]!.metrics;
    expect(m.query_count.value).toBe(3);
    expect(m.retrieval_hit_ratio.numerator).toBe(2);
    expect(m.retrieval_hit_ratio.denominator).toBe(3);
    expect(m.retrieval_hit_ratio.coverage.state).toBe("complete");

    // #342: the query digest is keyed, never the bare sha256; the text never lands.
    const bytes = allBytes(runDir);
    const bare = crypto.createHash("sha256").update(SECRET_QUERY).digest("hex");
    expect(bytes).not.toContain(SECRET_QUERY);
    expect(bytes).not.toContain("4417");
    expect(bytes).not.toContain(bare);
    expect(bytes).not.toContain(bare.slice(0, 16));
  });

  it("with no run_id, binds to the newest active open run, never to a pointer file", async () => {
    const root = project();
    // A pointer file left by an earlier version, naming another existing run.
    fs.mkdirSync(path.join(root, ".guild", "runs", "run-other"));
    fs.writeFileSync(path.join(root, ".guild", "runs", "current-run-id"), "run-other\n");
    const none = await search({ query: SECRET_QUERY, cwd: root });
    expect(none["retrieval"]).toBeUndefined();
    expect(fs.existsSync(path.join(root, ".guild", "runs", "run-other", "retrieval"))).toBe(false);

    const active = startFixtureRun(root, { label: "bound" });
    const bound = await search({ query: SECRET_QUERY, cwd: root });
    expect((bound["retrieval"] as { query_id: string }).query_id).toMatch(/^q-/);
    expect(readRetrievalLedger(active.runDir).records.length).toBe(1);
    expect(readRetrievalLedger(path.join(root, ".guild", "runs", "run-other")).records.length).toBe(0);
  });

  it("refuses a symlinked run dir for explicit and env bindings", async () => {
    const root = project();
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "guild-mcp-k05-outside-"));
    fs.symlinkSync(outside, path.join(root, ".guild", "runs", "run-link"));
    expect((await search({ query: SECRET_QUERY, cwd: root, run_id: "run-link" }))["retrieval"]).toBeUndefined();
    expect((await search({ query: SECRET_QUERY, cwd: root }))["retrieval"]).toBeUndefined();
    const prevCwd = process.cwd();
    process.chdir(root);
    process.env["GUILD_RUN_ID"] = "run-link";
    try {
      expect((await search({ query: SECRET_QUERY, cwd: root }))["retrieval"]).toBeUndefined();
    } finally {
      process.chdir(prevCwd);
    }
    expect(fs.readdirSync(outside)).toEqual([]);
  });

  // Each ledger dir aliased to a sibling, to the run root, and to the dir above it.
  for (const alias of ["knowledge", "knowledge/retrieval", "knowledge/uses"]) {
    for (const target of ["sibling", "run-root", "parent"]) {
      it(`refuses a symlinked ${alias} dir pointing at the ${target}`, async () => {
        const root = project();
        const runDir = path.join(root, ".guild", "runs", "run-alias");
        const linkPath = path.join(runDir, alias);
        fs.mkdirSync(path.dirname(linkPath), { recursive: true });
        const dest = target === "sibling" ? path.join(runDir, "elsewhere") : target === "run-root" ? runDir : path.dirname(path.dirname(linkPath));
        if (target === "sibling") fs.mkdirSync(dest);
        fs.symlinkSync(dest, linkPath);
        const res = await search({ query: SECRET_QUERY, cwd: root, run_id: "run-alias" });
        expect((res["results"] as unknown[]).length).toBe(1);
        // A record lands only when its own dir is real: aliasing uses/ loses just the capture marker.
        if (alias !== "knowledge/uses") expect(res["retrieval"]).toBeUndefined();
        // Walk without following links: every ledger file sits in a real knowledge/{retrieval,uses}.
        const files: string[] = [];
        const walk = (d: string) => {
          for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, e.name);
            if (e.isDirectory()) walk(p);
            else if (e.isFile()) files.push(path.relative(runDir, p));
          }
        };
        walk(runDir);
        expect(files.filter((f) => !/^knowledge\/(retrieval|uses)\/[^/]+\.json$/.test(f))).toEqual([]);
        if (target === "sibling") expect(fs.readdirSync(dest)).toEqual([]);
      });
    }
  }

  it("the ledger refuses a run root that is a symlink", async () => {
    const root = project();
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "guild-mcp-k05-root-"));
    const linked = path.join(root, ".guild", "runs", "run-root-link");
    fs.symlinkSync(outside, linked);
    const { recall } = await import("../domains/knowledge");
    recall(SECRET_QUERY, { cwd: root, runDir: linked, runId: "run-root-link", _kgDisabled: true });
    const walk = (d: string): string[] => fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).map(String).filter((f) => f.endsWith(".json")) : [];
    expect(walk(path.join(outside, "knowledge"))).toEqual([]);
  });

  it("GUILD_RUN_ID binds only the launch project, never another root's run", async () => {
    const other = project();
    fs.mkdirSync(path.join(other, ".guild", "runs", "run-1"));
    process.env["GUILD_RUN_ID"] = "run-1";
    expect((await search({ query: SECRET_QUERY, cwd: other }))["retrieval"]).toBeUndefined();
    expect(fs.readdirSync(path.join(other, ".guild", "runs", "run-1"))).toEqual([]);
    const prevCwd = process.cwd();
    process.chdir(other);
    try {
      expect((await search({ query: SECRET_QUERY, cwd: other }))["retrieval"]).toBeDefined();
    } finally {
      process.chdir(prevCwd);
    }
    expect(readRetrievalLedger(path.join(other, ".guild", "runs", "run-1")).records.length).toBe(1);
  });

  it("no run bound: the search is unchanged and writes nothing", async () => {
    const root = project();
    const res = await search({ query: SECRET_QUERY, cwd: root });
    expect((res["results"] as unknown[]).length).toBe(1);
    expect(res["retrieval"]).toBeUndefined();
    expect(fs.readdirSync(path.join(root, ".guild", "runs"))).toEqual([]);
  });

  it("refuses a run_id that is not one directory name", async () => {
    const root = project();
    await expect(callInProcess("wiki", "wiki_search", { query: "x", cwd: root, run_id: "../escape" })).rejects.toThrow();
    expect(fs.existsSync(path.join(root, ".guild", "escape"))).toBe(false);
  });

  it("recall --ledger reads the MCP records back as M26, including an explicit use", async () => {
    const root = project();
    const hit = await search({ query: SECRET_QUERY, cwd: root, run_id: "run-read" });
    await search({ query: "kubernetes ingress", cwd: root, run_id: "run-read" });
    const qid = (hit["retrieval"] as { query_id: string }).query_id;
    const env = { ...process.env, GUILD_STATE_HOME: process.env["GUILD_STATE_HOME"]! };

    const use = spawnSync("node", [RECALL_CLI, "--cwd", root, "--run-id", "run-read", "--record-use", "--query-id", qid, "--result", "0", "--consumer-kind", "task", "--consumer-id", "t-1"], { encoding: "utf8", env });
    expect(use.status).toBe(0);

    const out = spawnSync("node", [RECALL_CLI, "--cwd", root, "--run-id", "run-read", "--ledger"], { encoding: "utf8", env });
    expect(out.status).toBe(0);
    const report = JSON.parse(out.stdout) as {
      run_id: string; state: string; record_count: number; use_count: number;
      groups: Array<{ metrics: Record<string, { value: number | null }> }>;
    };
    expect(report.run_id).toBe("run-read");
    expect(report.state).toBe("available");
    expect(report.record_count).toBe(2);
    expect(report.use_count).toBe(1);
    expect(report.groups[0]!.metrics["retrieval_hit_ratio"]!.value).toBe(0.5);
    expect(report.groups[0]!.metrics["retrieval_use_ratio"]!.value).toBe(0.5);
    expect(out.stdout).not.toContain("4417");

    const none = spawnSync("node", [RECALL_CLI, "--cwd", root, "--ledger"], { encoding: "utf8", env });
    expect(none.status).toBe(1);
  });
});
