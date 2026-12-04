/**
 * runs/_failed-start/ holds quarantined session starts and runs/_archive/ holds
 * rotated runs: both are containers, and trace_list_runs never lists them.
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const SERVER = path.resolve(__dirname, "../../../runtime/guild-mcp.js");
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
  it("lists the run and omits the failed-start and archive folders", async () => {
    const client = new Client({ name: "failed-start-test", version: "0.0.1" }, { capabilities: {} });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [SERVER, "trace"], env: { ...(process.env as Record<string, string>), GUILD_TELEMETRY_CWD: root } }));
    try {
      const res = (await client.callTool({ name: "trace_list_runs", arguments: {} })) as { content: { type: string; text: string }[] };
      const payload = JSON.parse(res.content.filter((c) => c.type === "text").map((c) => c.text).join("\n")) as { runs: { run_id: string }[] };
      expect(payload.runs.map((r) => r.run_id)).toEqual(["run-live"]);
    } finally {
      await client.close();
    }
  }, 30_000);
});
