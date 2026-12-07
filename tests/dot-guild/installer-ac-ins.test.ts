/**
 * tests/dot-guild/installer-ac-ins.test.ts
 *
 * verified-multi-host-support L7 (wave-4b) — the durable AC-INS regression suite for
 * the rewritten `plugin/install.sh` (L4). It turns L4's manual dry-run transcripts into
 * permanent tests against the exit-code / build-once / consent / refusal CONTRACT
 * (L4 handoff "interface contract"):
 *
 *   exit 0  install or dry-run completed
 *   exit 2  unknown / unsupported host id
 *   exit 3  consent required — a >1-host write with neither --yes nor a TTY
 *   exit 4  app/connector surface refused
 *
 * Everything is driven through `install.sh --dry-run` — NEVER a real install. spawnSync
 * gives the child a non-TTY stdin (a pipe, no data), which is exactly the CI condition
 * the consent gate must fail closed on; interactive y/N is L4's pty concern, not this
 * suite's. "Build once" is asserted by counting the core's `render:` lines in the
 * dry-run output: exactly 1 for any installable set, 0 whenever the run is
 * refused or gated before render.
 *
 * install.sh is a thin bootstrap over the compiled core (installer/dist/guild-installer.js).
 * Every run uses an isolated HOME, config and app roots, and a PATH of fake host CLIs,
 * so detection never reads the machine's real hosts.
 */

import { describe, it, expect, afterAll } from "bun:test";
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import { makeSandbox, readCalls, removeSandbox } from "../../src/runtime/installer/fixtures/fake-hosts";

const PLUGIN_ROOT = path.resolve(__dirname, "../..");
const INSTALL_SH = path.join(PLUGIN_ROOT, "install.sh");
const SANDBOX = makeSandbox();
afterAll(() => removeSandbox(SANDBOX));

function renders(stdout: string): number {
  return (stdout.match(/^\[guild\] render: /gm) ?? []).length;
}

interface Run {
  status: number;
  stdout: string;
  stderr: string;
  /** Times the build-once render step ran (`[guild] render: …` lines). */
  renderCount: number;
}

/**
 * Run install.sh --dry-run with a NON-TTY stdin (spawnSync pipes stdin with no data),
 * which is the exact non-interactive CI condition the consent gate keys on. `cwd`
 * defaults to the plugin root; a caller passes a temp dir to prove the absolute-path /
 * cwd-independence contract. `--dry-run` is always injected — no real install ever runs.
 */
function runInstaller(args: string[], cwd: string = PLUGIN_ROOT): Run {
  const res = spawnSync("bash", [INSTALL_SH, "--dry-run", ...args], {
    cwd,
    encoding: "utf8",
    // Explicit non-TTY stdin: a pipe with no data. `[ -t 0 ]` is false in the script.
    stdio: ["pipe", "pipe", "pipe"],
    input: "",
    env: SANDBOX.env,
    maxBuffer: 20 * 1024 * 1024,
    timeout: 120_000,
  });
  const stdout = res.stdout ?? "";
  const renderCount = renders(stdout);
  return { status: res.status ?? -1, stdout, stderr: res.stderr ?? "", renderCount };
}

const INSTALLABLE_IDS = [
  "claude-code-cli",
  "claude-code-desktop",
  "codex-cli",
  "pi-cli",
  "antigravity-cli",
  "agents-file",
  "cursor",
  "github-copilot",
  "opencode",
  "rovo-dev",
  "kiro",
  "qoder",
  "trae",
];

const REFUSE_IDS = ["claude-code-app", "claude-code-web", "codex-app", "claude-ai-connector"];

// Trae's and Rovo Dev's MCP files are edited in place, so even a single-host run asks.
const SINGLE_HOST_ARGS = (id: string) => (id === "trae" || id === "rovo-dev" ? ["--yes", "--host", id] : ["--host", id]);

describe("install.sh AC-INS contract (dry-run only)", () => {
  it("the installer script exists at the plugin repo root", () => {
    expect(fs.existsSync(INSTALL_SH)).toBe(true);
  });

  // ── AC-INS-1 — every installable id dry-runs to exit 0 with exactly one render ──
  describe("AC-INS-1 — --host <id> exits 0 and renders once for every installable/file/IDE id", () => {
    for (const id of INSTALLABLE_IDS) {
      it(`--host ${id} → exit 0, render-count 1`, () => {
        const run = runInstaller(SINGLE_HOST_ARGS(id));
        expect(run.status).toBe(0);
        expect(run.renderCount).toBe(1); // build-once
        expect(run.stdout).toContain(`result: ${id} PASS dry-run`);
      });
    }

    it("run by ABSOLUTE path from a DIFFERENT cwd → exit 0, no `.//`, absolute dist path (L4 cwd-bug fix)", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guild-installer-cwd-"));
      try {
        const run = runInstaller(["--host", "claude-code-cli"], tmp);
        expect(run.status).toBe(0);
        // The cwd bug produced `.//Users/.../dist` — assert it never reappears.
        expect(run.stdout).not.toContain(".//");
        // From a foreign cwd the render resolves to the plugin's own absolute dist tree.
        expect(run.stdout).toContain(`${PLUGIN_ROOT}/dist/claude-code`);
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  // ── AC-INS-2 — multi-select dispatches all, renders once, de-dupes ─────────────
  describe("AC-INS-2 — --hosts a,b,c multi-select builds once and dispatches all", () => {
    it("--yes --hosts cursor,pi-cli,trae → exit 0, render-count 1, all three dispatched", () => {
      const run = runInstaller(["--yes", "--hosts", "cursor,pi-cli,trae"]);
      expect(run.status).toBe(0);
      expect(run.renderCount).toBe(1); // build-once across the whole set
      expect(run.stdout).toContain("Cursor (cursor)");
      expect(run.stdout).toContain("Pi CLI (pi-cli)");
      expect(run.stdout).toContain("Trae (trae)");
      // A dry run calls no host command and writes no receipt.
      const writes = readCalls(SANDBOX.log).filter((c) => !(c.bin === "acli" && c.args[0] === "rovodev"));
      expect(writes).toEqual([]);
      expect(fs.existsSync(path.join(SANDBOX.home, ".guild"))).toBe(false);
    });

    it("de-dupes a repeated id — --hosts cursor,cursor,pi-cli resolves to 2 hosts, one render", () => {
      const run = runInstaller(["--yes", "--hosts", "cursor,cursor,pi-cli"]);
      expect(run.status).toBe(0);
      expect(run.renderCount).toBe(1);
      expect(run.stdout).toMatch(/Selected 2 hosts:/); // not 3
    });
  });

  // ── AC-INS-3 — consent gate: negative control + paired positive ────────────────
  describe("AC-INS-3 — non-interactive multi-host write requires consent (SEC-M1)", () => {
    it("NEGATIVE control: >1-host write, no --yes, non-TTY → exit 3 and NOTHING rendered/written", () => {
      const distBefore = fs.existsSync(path.join(PLUGIN_ROOT, "dist"))
        ? fs.statSync(path.join(PLUGIN_ROOT, "dist")).mtimeMs
        : null;

      const run = runInstaller(["--hosts", "claude-code-cli,codex-cli"]);
      expect(run.status).toBe(3);
      // Gated BEFORE render — build-once never even scheduled.
      expect(run.renderCount).toBe(0);
      expect(run.stdout).not.toContain("would run:");
      expect(run.stderr).toMatch(/Refusing to write Guild Stack payload to 2 hosts without consent/);

      // fs/dist untouched — the gate aborts before any package generation.
      const distAfter = fs.existsSync(path.join(PLUGIN_ROOT, "dist"))
        ? fs.statSync(path.join(PLUGIN_ROOT, "dist")).mtimeMs
        : null;
      expect(distAfter).toBe(distBefore);
    });

    it("POSITIVE control: the same set with --yes → exit 0, render-count 1", () => {
      const run = runInstaller(["--yes", "--hosts", "claude-code-cli,codex-cli"]);
      expect(run.status).toBe(0);
      expect(run.renderCount).toBe(1);
    });

    it("a SINGLE host is NEVER gated — no --yes, non-TTY → exit 0", () => {
      const run = runInstaller(["--host", "claude-code-cli"]);
      expect(run.status).toBe(0);
      expect(run.renderCount).toBe(1);
    });

    it("auto-detect of >1 host is gated too — isolated PATH with two fake host bins → exit 3", () => {
      const sb = makeSandbox({ fakes: ["claude", "codex"] });
      try {
        const run = (extra: string[]) =>
          spawnSync("bash", [INSTALL_SH, "--dry-run", ...extra], {
            cwd: sb.project,
            encoding: "utf8",
            stdio: ["pipe", "pipe", "pipe"],
            input: "",
            env: sb.env,
            maxBuffer: 20 * 1024 * 1024,
            timeout: 120_000,
          });
        // Bare auto-detect (no --host/--hosts): PATH probe finds claude + codex → 2 hosts.
        const gated = run([]);
        expect(gated.status).toBe(3);
        expect(renders(gated.stdout ?? "")).toBe(0);
        expect(gated.stdout ?? "").toMatch(/Auto-detected 2 supported hosts/);

        // DISCRIMINATING: the same detection with --yes proceeds to a single render.
        const consented = run(["--yes"]);
        expect(consented.status).toBe(0);
        expect(renders(consented.stdout ?? "")).toBe(1);
      } finally {
        removeSandbox(sb);
      }
    });
  });

  // ── AC-INS-5 — app/connector refusal (fail-closed, no partial write) ───────────
  describe("AC-INS-5 — app/connector surfaces are refused with exit 4 and no render", () => {
    for (const id of REFUSE_IDS) {
      it(`--host ${id} → exit 4, render-count 0, refusal on stderr`, () => {
        const run = runInstaller(["--host", id]);
        expect(run.status).toBe(4);
        expect(run.renderCount).toBe(0);
        expect(run.stderr).toMatch(/app\/connector surface/);
      });
    }

    it("a MIXED installable+refuse set is refused as a whole — exit 4, no partial render", () => {
      const run = runInstaller(["--yes", "--hosts", "claude-code-cli,codex-app"]);
      expect(run.status).toBe(4);
      expect(run.renderCount).toBe(0); // fail-closed before build-once
    });
  });

  // ── Error paths — unknown / unsupported ids ────────────────────────────────────
  describe("error paths — unknown ids exit 2 with no render", () => {
    it("--host frobnicate → exit 2", () => {
      const run = runInstaller(["--host", "frobnicate"]);
      expect(run.status).toBe(2);
      expect(run.renderCount).toBe(0);
    });

    it("--hosts cursor,frobnicate → exit 2, no partial render (validated up front)", () => {
      const run = runInstaller(["--hosts", "cursor,frobnicate"]);
      expect(run.status).toBe(2);
      expect(run.renderCount).toBe(0);
    });
  });
});
