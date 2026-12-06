/**
 * runs/_failed-start/ holds quarantined session starts and runs/_archive/ holds
 * archived runs: both are containers, never runs. trace_list_runs omits the
 * quarantined starts and lists each archived run by its id.
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const SERVER = path.resolve(__dirname, "../../../../../runtime/guild-mcp.js");
let root = "";

beforeAll(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-failed-start-trace-")));
  const runs = path.join(root, ".guild", "runs");
  const event = JSON.stringify({ ts: "2026-12-01T00:00:00.000Z", event: "PostToolUse", tool: "Bash", specialist: "", payload_digest: "", ok: true, ms: 1 }) + "\n";
  for (const dir of ["run-live", path.join("_failed-start", "run-partial"), path.join("_archive", "run-old")]) {
    fs.mkdirSync(path.join(runs, dir), { recursive: true });
    fs.writeFileSync(path.join(runs, dir, "events.ndjson"), event);
  }
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe("trace_list_runs and the run containers", () => {
  it("lists the live and archived runs and omits the failed-start folder", async () => {
    const client = new Client({ name: "failed-start-test", version: "0.0.1" }, { capabilities: {} });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [SERVER, "trace"], env: { ...(process.env as Record<string, string>), GUILD_TELEMETRY_CWD: root } }));
    try {
      const res = (await client.callTool({ name: "trace_list_runs", arguments: {} })) as { content: { type: string; text: string }[] };
      const payload = JSON.parse(res.content.filter((c) => c.type === "text").map((c) => c.text).join("\n")) as { runs: { run_id: string }[] };
      expect(payload.runs.map((r) => r.run_id)).toEqual(["run-live", "run-old"]);
    } finally {
      await client.close();
    }
  }, 30_000);
});

describe("an archived run reads the same as it did live", () => {
  it("trace_summary, trace_query, trace_cost_rollup and trace_list_runs return the same results before and after the move", async () => {
    const runs = path.join(root, ".guild", "runs");
    const id = "run-20261201-000000-moved";
    fs.mkdirSync(path.join(runs, id), { recursive: true });
    const lines = [
      { ts: "2026-12-01T00:00:01.000Z", event: "PostToolUse", tool: "Bash", specialist: "dev", payload_digest: "", ok: true, ms: 5 },
      { ts: "2026-12-01T00:00:02.000Z", event: "PostToolUse", tool: "Edit", specialist: "dev", payload_digest: "", ok: false, ms: 7 },
    ];
    fs.writeFileSync(path.join(runs, id, "events.ndjson"), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
    const client = new Client({ name: "archive-test", version: "0.0.1" }, { capabilities: {} });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [SERVER, "trace"], env: { ...(process.env as Record<string, string>), GUILD_TELEMETRY_CWD: root } }));
    const read = async () => {
      const text = async (name: string, args: Record<string, unknown>) =>
        ((await client.callTool({ name, arguments: args })) as { content: { type: string; text: string }[] }).content.map((c) => c.text).join("\n");
      return {
        summary: await text("trace_summary", { run_id: id }),
        query: await text("trace_query", { run_id: id }),
        cost: await text("trace_cost_rollup", { run_id: id }),
        listed: (JSON.parse(await text("trace_list_runs", {})) as { runs: { run_id: string }[] }).runs.find((r) => r.run_id === id),
      };
    };
    try {
      const before = await read();
      expect(before.query).toContain("Edit");
      fs.renameSync(path.join(runs, id), path.join(runs, "_archive", id));
      // Only the effective state follows the move; every recorded fact reads the same.
      const after = await read();
      expect((after.listed as { effective_state?: string } | undefined)?.effective_state).toBe("archived");
      const withoutState = (r: typeof before) => ({ ...r, listed: { ...r.listed, effective_state: undefined } });
      expect(withoutState(after)).toEqual(withoutState(before));
    } finally {
      await client.close();
    }
  }, 30_000);
});
