/**
 * The intake handler's knowledge block: the session-run UserPromptSubmit body,
 * driven in the hook kernel, follows the session block with the approved store
 * items that match the prompt. A proposed candidate never appears, and a root
 * where layout 3 is not active gets no block.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { createLocalStore } from "../../src/domains/knowledge";
import { buildKnowledgeFixture, RELEASED, type KnowledgeFixture } from "../../tests/fixtures/layout-3-knowledge";
import { runInKernel } from "../../src/runtime/hooks/hook-io";
import { sessionRunMain } from "../session-run";

const CLEARED = ["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID", "GUILD_CWD", "GUILD_RUN_ID"];
const saved: Record<string, string | undefined> = {};
let fx: KnowledgeFixture;

beforeEach(() => {
  for (const k of CLEARED) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  fx = buildKnowledgeFixture();
});
afterEach(() => {
  fx.cleanup();
  for (const k of CLEARED) if (saved[k] !== undefined) process.env[k] = saved[k];
});

const prompt = (text: string, activation = RELEASED) =>
  runInKernel(JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "sess-intake", cwd: fx.project, prompt: text }), () => sessionRunMain({ activation }));

describe("the intake handler's knowledge block", () => {
  it("injects approved matches after the session block, and never a candidate", async () => {
    createLocalStore({ root: fx.project, activation: RELEASED }).proposeSync({ title: "Sqlite vacuum candidate", body: "Run sqlite vacuum after every snapshot build." });
    const out = await prompt("why is the snapshot an immutable sqlite file");
    expect(out.exitCode).toBe(0);
    expect(out.stdout).toContain("<guild-session>");
    const block = /<guild-knowledge>\n([\s\S]*?)\n<\/guild-knowledge>/.exec(out.stdout);
    expect(block).not.toBeNull();
    expect(block![1]).toContain("Relevant knowledge:");
    expect(block![1]).toContain("- decisions/use-sqlite.md: Use SQLite");
    expect(block![1]).not.toContain("vacuum");
    expect(out.stdout.indexOf("<guild-session>")).toBeLessThan(out.stdout.indexOf("<guild-knowledge>"));
  });

  it("adds nothing when no approved item matches, or when layout 3 is not active", async () => {
    expect((await prompt("zebra quokka")).stdout).not.toContain("<guild-knowledge>");
    expect((await prompt("immutable sqlite snapshot", { layout: 3, released: false })).stdout).not.toContain("<guild-knowledge>");
  });
});
