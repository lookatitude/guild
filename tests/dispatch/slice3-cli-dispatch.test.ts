/**
 * src/domains/dispatch/backends/slice3-cli-dispatch.test.ts
 *
 * The 3.4.0 CLI hosts are dispatch hosts like cursor/opencode: a HostKind, the
 * generic WrappedCliPaneAdapter with each host's own headless argv, a guild-run
 * wrapper plan, a host adapter, and a tmux pane through the real launcher.
 * Devin Desktop is an app: no HostKind, no pane, dispatch_selectable false.
 */

// Loading src/adapters provides the kernel rung-env port planWrapperInvocation reads.
import "../../src/adapters";
import { describe, it, expect, afterAll } from "bun:test";
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { planWrapperInvocation } from "../../src/domains/dispatch";
import { WrappedCliPaneAdapter, buildAdapters } from "../../src/domains/dispatch";
import { HOST_REGISTRY_ROWS } from "../../src/domains/config";
import { registryIdToCanonicalHostKind, hostKindToRegistryId } from "../../src/domains/config";
import { createHostAdapter } from "../../src/adapters/core/host-adapter-factory";
import { headlessPromptArgs, hasHeadlessArgv } from "../../src/domains/dispatch";
import type { HostKind } from "../../src/domains/config";
import { mintRunBinding } from "../../src/domains/lifecycle";
import { createExactClaudePluginFixture } from "../fixtures/exact-claude-plugin-fixture";

/** host id -> [bin, headless argv before/around the prompt] from each host's docs. */
const CLI_HOSTS: Record<string, { bin: string; argv: string[] }> = {
  "gemini-cli": { bin: "gemini", argv: ["-p", "hello world"] },
  "qwen-code": { bin: "qwen", argv: ["-p", "hello world"] },
  goose: { bin: "goose", argv: ["run", "-t", "hello world"] },
  cline: { bin: "cline", argv: ["hello world"] },
  "factory-droid": { bin: "droid", argv: ["exec", "hello world"] },
  amp: { bin: "amp", argv: ["-x", "hello world"] },
  aider: { bin: "aider", argv: ["--message", "hello world"] },
};
const IDS = Object.keys(CLI_HOSTS);

describe("3.4.0 CLI hosts — registry rows are dispatch CLI rows", () => {
  for (const id of IDS) {
    it(`${id}: surface cli, self-bound, dispatch_selectable, bin ${CLI_HOSTS[id].bin}`, () => {
      const row = HOST_REGISTRY_ROWS[id as keyof typeof HOST_REGISTRY_ROWS];
      expect(row.surface_kind).toBe("cli");
      expect(row.adapter_binding).toBe("self");
      expect(row.dispatch_selectable).toBe(true);
      expect(row.detection.bin).toBe(CLI_HOSTS[id].bin);
      expect(row.capabilities.surface_kind).toBe("cli");
    });
    it(`${id}: HostKind round-trips through the id namespace`, () => {
      expect(registryIdToCanonicalHostKind(id)).toBe(id as HostKind);
      expect(hostKindToRegistryId(id)).toBe(id);
    });
  }

  it("devin-desktop is an app: no HostKind, not dispatchable, no pane adapter", () => {
    const row = HOST_REGISTRY_ROWS["devin-desktop"];
    expect(row.surface_kind).toBe("app");
    expect(row.dispatch_selectable).toBe(false);
    expect(registryIdToCanonicalHostKind("devin-desktop")).toBeNull();
    expect(Object.keys(buildAdapters())).not.toContain("devin-desktop");
  });

  it("a raw legacy `gemini` string is still the dropped host, not gemini-cli", () => {
    expect(hostKindToRegistryId("gemini")).toBeNull();
  });
});

describe("3.4.0 CLI hosts — guild-run wrapper plan()", () => {
  /** The context file each host reads by itself (Aider reads none, so it gets `--read`). */
  const CONTEXT_FILE: Record<string, string> = {
    "gemini-cli": "GEMINI.md", "qwen-code": "QWEN.md", goose: "AGENTS.md", cline: "AGENTS.md",
    "factory-droid": "AGENTS.md", amp: "AGENTS.md", aider: "AGENTS.md",
  };
  for (const id of IDS) {
    it(`${id}: spawns ${CLI_HOSTS[id].bin} with its headless argv and writes ${CONTEXT_FILE[id]}`, () => {
      const plan = planWrapperInvocation({
        host: id, prompt: "hello world", cwd: "/tmp", bootstrap: "guild context",
      } as never) as { command: string; args: string[]; bootstrap: { via: string; files: Array<{ path: string }> } };
      expect(plan.command).toBe(CLI_HOSTS[id].bin);
      const readArgs = id === "aider" ? ["--read", "AGENTS.md"] : [];
      expect(plan.args).toEqual([...readArgs, ...CLI_HOSTS[id].argv]);
      expect(plan.bootstrap.via).toBe("instruction_file");
      expect(plan.bootstrap.files.map((f) => f.path)).toEqual([CONTEXT_FILE[id]]);
    });
  }

  it("without a bootstrap, aider gets no --read", () => {
    const plan = planWrapperInvocation({ host: "aider", prompt: "hello world", cwd: "/tmp" } as never) as { args: string[] };
    expect(plan.args).toEqual(CLI_HOSTS.aider.argv);
  });

  it("the slice 1/2 hosts keep their argv", () => {
    const args = (h: string) => (planWrapperInvocation({ host: h, prompt: "hello world", cwd: "/tmp" } as never) as { args: string[] }).args;
    expect(args("opencode")).toEqual(["run", "hello world"]);
    expect(args("cursor")).toEqual(["-p", "hello world"]);
    expect(args("github-copilot")).toEqual(["copilot", "-p", "hello world"]);
    expect(args("rovo-dev")).toEqual(["rovodev", "-p", "hello world"]);
  });
});

describe("3.4.0 CLI hosts — pane adapter launch argv", () => {
  const adapters = buildAdapters({ run: () => ({ status: 0, stdout: "1.0.0", stderr: "" }) as never });
  for (const id of IDS) {
    it(`${id}: buildAdapters serves a WrappedCliPaneAdapter whose command runs the headless argv`, () => {
      const adapter = adapters[id as HostKind];
      expect(adapter).toBeInstanceOf(WrappedCliPaneAdapter);
      expect(adapter!.preflight().ok).toBe(true);
      const cmd = adapter!.command({
        name: "x", scope: "s", runId: "r1", slug: "demo", prompt: "hello world", hostKind: id as HostKind,
      } as never);
      const quoted = headlessPromptArgs(id, "hello world", (s) => `'${s}'`).join(" ");
      expect(cmd).toContain(`${CLI_HOSTS[id].bin} ${quoted}; exec $SHELL`);
      expect(cmd).toContain("export GUILD_RUN_ID=r1;");
    });
  }

  it("preflight fails closed when the binary is missing", () => {
    const missing = buildAdapters({ run: () => ({ status: 127, stdout: "", stderr: "" }) as never });
    for (const id of IDS) expect(missing[id as HostKind]!.preflight().ok).toBe(false);
  });
});

describe("3.4.0 CLI hosts — host adapter dispatch", () => {
  for (const id of IDS) {
    it(`${id}: plain-process dispatch uses the headless argv`, () => {
      expect(hasHeadlessArgv(id)).toBe(true);
      const r = createHostAdapter(id).dispatch({ taskRun: { prompt: "hello world" } } as never);
      expect(r.status).toBe("ok");
      const payload = r.value as { dispatch_kind: string; command: string; args: string[] };
      expect(payload.dispatch_kind).toBe("plain_process");
      expect(payload.command).toBe(CLI_HOSTS[id].bin);
      expect(payload.args).toEqual(CLI_HOSTS[id].argv);
    });
  }
});

// ── tmux backend chain: team.yaml host:<id> -> the REAL launcher CLI -> a pane
// command from the generic adapter (dry-run, no tmux, no manifest write).
const PLUGIN_ROOT = createExactClaudePluginFixture();
afterAll(() => fs.rmSync(PLUGIN_ROOT, { recursive: true, force: true }));

describe("3.4.0 CLI hosts — tmux backend chain through the real launcher", () => {
  it("dry-run prints one pane per host with its headless argv and host_kind", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "slice3-tmux-"));
    try {
      const teamDir = path.join(tmpDir, ".guild", "team");
      fs.mkdirSync(teamDir, { recursive: true });
      const teamPath = path.join(teamDir, "test-slug.yaml");
      const lanes = IDS.map((id) =>
        `  - name: ${id}-lane\n    scope: "Lane dispatched to a ${id} pane."\n    depends-on: [architect]\n    host: ${id}\n`).join("");
      fs.writeFileSync(teamPath,
        "spec: .guild/spec/test-slug.md\nbackend: agent-team\nallow_larger: true\nuser_approved_agent_team: true\nspecialists:\n" +
        "  - name: architect\n    scope: \"System boundaries.\"\n    depends-on: []\n" + lanes);
      const runId = "run-20261205-120000-slice3-tmux-chain";
      mintRunBinding({ root: tmpDir, run_id: runId });
      const env: Record<string, string> = {};
      for (const [k, v] of Object.entries(process.env)) if (v !== undefined && k !== "TMUX") env[k] = v;
      env.GUILD_PLUGIN_ROOT = PLUGIN_ROOT;
      env.GUILD_DISPATCH_APPROVAL_OVERRIDE =
        "host-reachability fixture: no team-plan trail; approval verification is pinned separately";
      const script = path.join(PLUGIN_ROOT, "src", "runtime", "cli", "agent-team-launcher.ts");
      const result = spawnSync(
        "npx",
        ["tsx", script, "--team", teamPath, "--session-name", "guild-slice3", "--cwd", tmpDir, "--run-id", runId, "--dry-run"],
        { encoding: "utf8", env, timeout: 120_000 },
      );
      expect(result.stderr ?? "").not.toMatch(/Unknown host|no PaneAdapter/i);
      expect(result.status).toBe(0);
      const stdout = result.stdout ?? "";
      for (const id of IDS) {
        const quoted = headlessPromptArgs(id, "PROMPT", () => "").filter(Boolean).join(" ");
        expect(stdout).toContain(`${CLI_HOSTS[id].bin}${quoted ? " " + quoted : ""} '`);
      }
      const marker = "[agent-team-launcher] session manifest preview (not written):\n";
      const start = stdout.indexOf(marker);
      const end = stdout.indexOf("\n[agent-team-launcher] dry-run complete — no state written.", start + marker.length);
      const manifest = JSON.parse(stdout.slice(start + marker.length, end));
      const hostKinds = manifest.teammate_panes.map((p: { host_kind: string }) => p.host_kind);
      for (const id of IDS) expect(hostKinds).toContain(id);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 180_000);
});

// ── Dispatch evidence: guild-run against a local scripted model (no account). ──
describe("3.4.0 CLI hosts — committed dispatch proofs", () => {
  const PLUGIN = path.resolve(__dirname, "..", "..");
  const read = (id: string) => JSON.parse(fs.readFileSync(
    path.join(PLUGIN, "evidence/host-proofs", id, "2026-12-05-darwin-arm64-dispatch.json"), "utf8"));
  for (const id of ["gemini-cli", "qwen-code", "goose", "cline", "aider"]) {
    it(`${id}: live — the host answered and its context file reached the model`, () => {
      const p = read(id);
      expect(p.level).toBe("live");
      expect(p.spawned.command).toBe(CLI_HOSTS[id].bin);
      expect(p.spawned.args.slice(-CLI_HOSTS[id].argv.length).slice(0, -1)).toEqual(CLI_HOSTS[id].argv.slice(0, -1));
      expect(p.results.guild_run_exit).toBe(0);
      expect(p.results.token_in_host_stdout).toBe(true);
      expect(p.results.bootstrap_marker_reached_model).toBe(true);
    });
  }
  for (const id of ["factory-droid", "amp"]) {
    it(`${id}: argv only — the host was reached and stopped at its login`, () => {
      const p = read(id);
      expect(p.level).toBe("argv");
      expect(p.spawned.command).toBe(CLI_HOSTS[id].bin);
      expect(p.results.turn_completed).toBe(false);
    });
  }
});
