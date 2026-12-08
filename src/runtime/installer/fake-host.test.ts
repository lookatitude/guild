/**
 * The installer against fake hosts, end to end, through the shipped bootstrap
 * (install.sh on macOS/Linux, the compiled core directly plus install.ps1 on
 * Windows). Every run is sandboxed: HOME, config roots, app roots and PATH are
 * temp folders; no real host CLI and no real home directory is touched.
 *
 * Runs on the ubuntu, macos and windows CI runners (.github/workflows/installer.yml).
 */

import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { makeSandbox, readCalls, removeSandbox, SLICE3_FAKE_BINARIES, type HostCall, type Sandbox } from "./fixtures/fake-hosts";

const REPO = path.resolve(__dirname, "..", "..", "..");
const CORE = path.join(REPO, "installer", "dist", "guild-installer.js");
const WIN = process.platform === "win32";
const T = 120_000;
// The sandbox PATH holds only System32, so Windows PowerShell is named by its full path.
const POWERSHELL = path.join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");

let DIST = "";
const sandboxes: Sandbox[] = [];

beforeAll(() => {
  DIST = fs.mkdtempSync(path.join(os.tmpdir(), "guild-installer-dist-"));
  const r = spawnSync(process.execPath, [CORE, "--render-only", "--out", DIST], { encoding: "utf8", timeout: T });
  if (r.status !== 0) throw new Error(`render failed: ${r.stderr}`);
}, T);

afterAll(() => {
  fs.rmSync(DIST, { recursive: true, force: true });
  for (const s of sandboxes) removeSandbox(s);
});

function sandbox(opts?: Parameters<typeof makeSandbox>[0]): Sandbox {
  const s = makeSandbox(opts);
  sandboxes.push(s);
  return s;
}

interface Run {
  status: number;
  stdout: string;
  stderr: string;
}

function install(s: Sandbox, args: string[], extraEnv: Record<string, string> = {}, cwd = s.project): Run {
  const env = { ...s.env, ...extraEnv };
  const r = WIN
    ? spawnSync(process.execPath, [CORE, ...args], { cwd, env, encoding: "utf8", input: "", timeout: T })
    : spawnSync("/bin/bash", [path.join(REPO, "install.sh"), ...args], { cwd, env, encoding: "utf8", input: "", timeout: T });
  return { status: r.status ?? -1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function calls(s: Sandbox): HostCall[] {
  return readCalls(s.log).filter((c) => !(c.bin === "acli" && c.args[0] === "rovodev"));
}

function line(c: HostCall): string {
  return `${c.bin} ${c.args.join(" ")}`;
}

function results(out: string): Record<string, string> {
  const r: Record<string, string> = {};
  for (const m of out.matchAll(/^\[guild\] result: (\S+) (PASS|FAIL) (\S+)/gm)) r[m[1]] = `${m[2]} ${m[3].replace(/:$/, "")}`;
  return r;
}

function receipts(dir: string): Array<Record<string, unknown>> {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .map((n) => JSON.parse(fs.readFileSync(path.join(dir, n), "utf8")) as Record<string, unknown>);
}

/** Every file under a folder with its bytes. */
function snapshot(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (abs: string) => {
    if (!fs.existsSync(abs)) return;
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
      const p = path.join(abs, e.name);
      if (e.isDirectory()) walk(p);
      else out.set(p, fs.readFileSync(p).toString("base64"));
    }
  };
  walk(dir);
  return out;
}

const DIST_ARGS = () => ["--dist", DIST];

describe("installs into every detected host and reports pass or fail for each", () => {
  it("auto-detects all fake hosts, installs each, verifies, writes a v2 receipt per host, and never calls npx/tsx/npm", () => {
    const s = sandbox();
    fs.mkdirSync(path.join(s.home, ".trae"), { recursive: true });
    const r = install(s, ["--yes", ...DIST_ARGS()]);
    expect(r.stderr).not.toContain("FAIL");
    expect(r.status).toBe(0);
    const res = results(r.stdout);
    for (const h of ["claude-code-cli", "codex-cli", "github-copilot", "pi-cli", "antigravity-cli", "cursor", "opencode", "rovo-dev", "kiro", "qoder", "trae"]) {
      expect(res[h]).toBe("PASS installed");
      expect(r.stdout).toContain(`[guild] detected: ${h}:`);
    }
    // The plan table names every host before anything runs.
    expect(r.stdout.indexOf("[guild] plan:")).toBeLessThan(r.stdout.indexOf("running:"));

    const got = calls(s).map(line);
    const pkg = path.join(s.home, ".guild", "packages", "stable", "github-copilot");
    expect(got).toEqual([
      `claude plugin validate ${path.join(DIST, "claude-code")}`,
      `claude plugin marketplace add ${path.join(DIST, "claude-code")}`,
      "claude plugin marketplace update guild",
      "claude plugin install guild@guild",
      "claude plugin list",
      "codex plugin marketplace remove guild",
      `codex plugin marketplace add ${path.join(DIST, "codex-marketplace")}`,
      "codex plugin add guild@guild",
      "codex plugin list",
      "copilot plugin marketplace remove guild",
      `copilot plugin marketplace add ${pkg}`,
      "copilot plugin install guild@guild",
      "copilot plugin list",
      `pi install ${path.join(DIST, "pi")}`,
      `agy plugin validate ${path.join(DIST, "antigravity")}`,
      `agy plugin install ${path.join(DIST, "antigravity")}`,
      "agy plugin list",
    ]);
    expect(fs.existsSync(s.tripwire)).toBe(false);

    const recs = receipts(path.join(s.home, ".guild", "receipts"));
    expect(recs.map((x) => x["host"]).sort()).toEqual(
      ["antigravity-cli", "claude-code-cli", "codex-cli", "cursor", "github-copilot", "kiro", "opencode", "pi-cli", "qoder", "rovo-dev", "trae"],
    );
    for (const rec of recs) {
      expect(rec["schema_version"]).toBe("guild.install_receipt.v2");
      expect(rec["status"]).toBe("installed");
      expect(rec["scope"]).toBe("user");
    }
    const claude = recs.find((x) => x["host"] === "claude-code-cli")!;
    expect(claude["registrations"]).toContain("hook:PreToolUse");
    expect(claude["registrations"]).toContain("mcp:guild-knowledge");
    // Codex's package-local receipt lands in the plugin cache folder codex just wrote.
    const codex = recs.find((x) => x["host"] === "codex-cli")!;
    expect(codex["package_dir"]).toBe(path.join(s.home, ".codex", "plugins", "cache", "guild", "guild", "9.9.9"));
    const v1 = JSON.parse(fs.readFileSync(path.join(codex["package_dir"] as string, "guild-install-receipt.json"), "utf8"));
    // The Codex version recorded is the cache copy codex installed, not the checkout's manifest.
    expect(v1).toMatchObject({ schema_version: "guild.install_receipt.v1", host: "codex-cli", version: "9.9.9", channel: "stable", ref: "main" });
    expect(codex["version"]).toBe("9.9.9");
  }, T);

  it("packaged smoke per host: the MCP binary in every installed package folder starts under the runtime", () => {
    const s = sandbox();
    const r = install(s, ["--yes", "--hosts", "github-copilot,pi-cli,cursor", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    for (const rec of receipts(path.join(s.home, ".guild", "receipts"))) {
      const dir = rec["package_dir"] as string;
      const bin = path.join(dir, "runtime", "guild-mcp.js");
      expect(fs.existsSync(bin)).toBe(true);
      const smoke = spawnSync(process.execPath, [bin, "wiki"], { cwd: dir, input: "", encoding: "utf8", timeout: 30_000 });
      expect(smoke.stderr).toMatch(/\bready\b/);
    }
  }, T);

  it("a failing host does not stop the others; exit 5 and each host's state is reported", () => {
    const s = sandbox();
    const r = install(s, ["--yes", "--hosts", "claude-code-cli,codex-cli,github-copilot", ...DIST_ARGS()], { GUILD_FAKE_HOST_FAIL: "codex" });
    expect(r.status).toBe(5);
    const res = results(r.stdout);
    expect(res["claude-code-cli"]).toBe("PASS installed");
    expect(res["codex-cli"]).toBe("FAIL failed_left_for_retry");
    expect(res["github-copilot"]).toBe("PASS installed");
    const codex = receipts(path.join(s.home, ".guild", "receipts")).find((x) => x["host"] === "codex-cli")!;
    expect(codex["status"]).toBe("failed_left_for_retry");
  }, T);

  it("a copy that fails before any host command runs is rolled back", () => {
    const s = sandbox();
    // A file where the packages folder must go makes the copy fail.
    fs.mkdirSync(path.join(s.home, ".guild"), { recursive: true });
    fs.writeFileSync(path.join(s.home, ".guild", "packages"), "not a folder");
    const r = install(s, ["--host", "github-copilot", ...DIST_ARGS()]);
    expect(r.status).toBe(5);
    expect(results(r.stdout)["github-copilot"]).toBe("FAIL failed_rolled_back");
    expect(calls(s)).toEqual([]);
  }, T);

  it("a host found by its config folder with no CLI is reported as installed, CLI not on PATH, and fails", () => {
    const s = sandbox({ fakes: [] });
    fs.mkdirSync(path.join(s.home, ".codex"), { recursive: true });
    const r = install(s, DIST_ARGS());
    expect(r.stdout).toContain("codex-cli: installed, CLI not on PATH");
    expect(r.status).toBe(5);
    expect(results(r.stdout)["codex-cli"]).toBe("FAIL failed_left_for_retry");
  }, T);
});

describe("no shared file is edited on a host that has an add command or a hook folder", () => {
  it("plugin-command hosts leave every pre-existing host config file byte-identical", () => {
    const s = sandbox();
    const shared = {
      ".claude/settings.json": '{"theme":"dark"}\n',
      ".codex/config.toml": 'model = "x"\n',
      ".copilot/config.json": '{"banner":"never"}\n',
      ".copilot/mcp-config.json": '{"mcpServers":{}}\n',
      ".cursor/mcp.json": '{"mcpServers":{}}\n',
      ".pi/agent/mcp.json": "{}\n",
    };
    for (const [rel, body] of Object.entries(shared)) {
      fs.mkdirSync(path.dirname(path.join(s.home, rel)), { recursive: true });
      fs.writeFileSync(path.join(s.home, rel), body);
    }
    const before = snapshot(s.home);
    const r = install(s, ["--yes", "--hosts", "claude-code-cli,codex-cli,github-copilot,pi-cli,cursor", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    const after = snapshot(s.home);
    for (const [file, bytes] of before) expect(after.get(file)).toBe(bytes);
    expect(r.stdout).not.toContain("editing in place");
  }, T);
});

describe("in-place shared-config edit (Trae, project scope)", () => {
  it("needs consent even for one host; refused without it in a non-interactive run, nothing written", () => {
    const s = sandbox();
    const r = install(s, ["--project", "--host", "trae", ...DIST_ARGS()]);
    expect(r.status).toBe(3);
    expect(r.stderr).toContain("in place without consent");
    expect(fs.existsSync(path.join(s.project, ".trae"))).toBe(false);
    expect(fs.existsSync(path.join(s.home, ".guild"))).toBe(false);
  }, T);

  it("with consent writes the MCP keys, keeps the user's keys, and keeps the receipt inside the project", () => {
    const s = sandbox();
    fs.mkdirSync(path.join(s.project, ".trae"));
    fs.writeFileSync(path.join(s.project, ".trae", "mcp.json"), '{"mcpServers":{"mine":{"command":"x"}}}\n');
    const r = install(s, ["--yes", "--project", "--host", "trae", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("in-place edit (trae):");
    const cfg = JSON.parse(fs.readFileSync(path.join(s.project, ".trae", "mcp.json"), "utf8"));
    expect(Object.keys(cfg.mcpServers).sort()).toEqual(["guild-knowledge", "guild-telemetry", "mine"]);
    const recs = receipts(path.join(s.project, ".guild", "receipts"));
    expect(recs).toHaveLength(1);
    expect(recs[0]["scope"]).toBe("project");
    expect((recs[0]["entries"] as Array<{ kind: string }>).filter((e) => e.kind === "json-key")).toHaveLength(2);
    expect(receipts(path.join(s.home, ".guild", "receipts"))).toEqual([]);
  }, T);
});

describe("in-place shared-config edit (Rovo Dev, ~/.rovodev/mcp.json)", () => {
  it("writes both stdio MCP entries beside the user's, they start, and uninstall restores the user's file", () => {
    const s = sandbox();
    const file = path.join(s.home, ".rovodev", "mcp.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{"mcpServers":{"mine":{"command":"x","transport":"stdio"}}}\n');
    const r = install(s, ["--yes", "--host", "rovo-dev", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("in-place edit (rovo-dev):");
    const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(Object.keys(cfg.mcpServers).sort()).toEqual(["guild-knowledge", "guild-telemetry", "mine"]);
    const bin = path.join(DIST, "rovo-dev", "runtime", "guild-mcp.js");
    expect(cfg.mcpServers["guild-knowledge"]).toEqual({ command: "node", args: [bin, "wiki"], transport: "stdio" });
    expect(cfg.mcpServers["guild-telemetry"]).toEqual({ command: "node", args: [bin, "trace"], transport: "stdio" });
    const smoke = spawnSync(process.execPath, [bin, "wiki"], { cwd: s.project, input: "", encoding: "utf8", timeout: 30_000 });
    expect(smoke.stderr).toMatch(/\bready\b/);

    expect(install(s, ["--uninstall", "--yes"]).status).toBe(0);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({ mcpServers: { mine: { command: "x", transport: "stdio" } } });
    expect(receipts(path.join(s.home, ".guild", "receipts"))).toEqual([]);
  }, T);
});

describe("uninstall", () => {
  it("leaves no Guild entry: host plugin removed, package folder, shared keys, package receipt and receipts gone", () => {
    const s = sandbox();
    fs.mkdirSync(path.join(s.project, ".trae"));
    fs.writeFileSync(path.join(s.project, ".trae", "mcp.json"), '{"mcpServers":{"mine":{"command":"x"}}}\n');
    expect(install(s, ["--yes", "--host", "github-copilot", ...DIST_ARGS()]).status).toBe(0);
    expect(install(s, ["--yes", "--project", "--host", "trae", ...DIST_ARGS()]).status).toBe(0);
    fs.writeFileSync(s.log, "");

    const u1 = install(s, ["--uninstall"]);
    expect(u1.status).toBe(0);
    expect(calls(s).map(line)).toEqual(["copilot plugin uninstall guild@guild", "copilot plugin marketplace remove guild"]);
    expect(fs.existsSync(path.join(s.home, ".guild", "packages", "stable", "github-copilot"))).toBe(false);
    expect(receipts(path.join(s.home, ".guild", "receipts"))).toEqual([]);

    const u2 = install(s, ["--uninstall", "--project", "--yes"]);
    expect(u2.status).toBe(0);
    const cfg = JSON.parse(fs.readFileSync(path.join(s.project, ".trae", "mcp.json"), "utf8"));
    expect(cfg).toEqual({ mcpServers: { mine: { command: "x" } } });
    expect(fs.existsSync(path.join(s.home, ".guild", "packages", "stable", "trae"))).toBe(false);
    expect(receipts(path.join(s.project, ".guild", "receipts"))).toEqual([]);
  }, T);

  it("Pi and Antigravity: uninstall exits 0 and leaves no entry in either host's registry", () => {
    const s = sandbox();
    expect(install(s, ["--yes", "--hosts", "pi-cli,antigravity-cli", ...DIST_ARGS()]).status).toBe(0);
    const piSettings = path.join(s.home, ".pi", "agent", "settings.json");
    const agyManifest = path.join(s.home, ".gemini", "config", "import_manifest.json");
    expect(JSON.parse(fs.readFileSync(piSettings, "utf8")).packages).toEqual([path.join(DIST, "pi")]);
    expect(JSON.parse(fs.readFileSync(agyManifest, "utf8")).imports.map((p: { name: string }) => p.name)).toEqual(["guild"]);
    fs.writeFileSync(s.log, "");

    const u = install(s, ["--uninstall", "--yes"]);
    expect(u.stderr).not.toContain("no documented uninstall command");
    expect(u.status).toBe(0);
    expect(calls(s).map(line).sort()).toEqual([`pi remove ${path.join(DIST, "pi")}`, "agy plugin uninstall guild"].sort());
    expect(JSON.parse(fs.readFileSync(piSettings, "utf8")).packages).toEqual([]);
    expect(JSON.parse(fs.readFileSync(agyManifest, "utf8")).imports).toEqual([]);
    expect(receipts(path.join(s.home, ".guild", "receipts"))).toEqual([]);
    for (const dir of ["pi", "antigravity"]) expect(fs.existsSync(path.join(DIST, dir, "guild-install-receipt.json"))).toBe(false);
  }, T);

  it("Codex: the empty plugins/cache/guild folder codex keeps is removed; a non-empty one stays", () => {
    const s = sandbox();
    const cache = path.join(s.home, ".codex", "plugins", "cache");
    expect(install(s, ["--yes", "--host", "codex-cli", ...DIST_ARGS()]).status).toBe(0);
    expect(install(s, ["--uninstall", "--yes"]).status).toBe(0);
    expect(fs.existsSync(path.join(cache, "guild"))).toBe(false);
    expect(fs.existsSync(cache)).toBe(true);

    expect(install(s, ["--yes", "--host", "codex-cli", ...DIST_ARGS()]).status).toBe(0);
    fs.writeFileSync(path.join(cache, "guild", "mine.txt"), "keep\n");
    expect(install(s, ["--uninstall", "--yes"]).status).toBe(0);
    expect(fs.readdirSync(path.join(cache, "guild"))).toEqual(["mine.txt"]);
  }, T);

  it("removes no user-edited entry: an edited key and an edited package folder stay, with a warning and exit 5", () => {
    const s = sandbox();
    expect(install(s, ["--yes", "--project", "--host", "trae", ...DIST_ARGS()]).status).toBe(0);
    const file = path.join(s.project, ".trae", "mcp.json");
    const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
    cfg.mcpServers["guild-telemetry"].args.push("--verbose");
    fs.writeFileSync(file, JSON.stringify(cfg, null, 2));
    fs.writeFileSync(path.join(s.home, ".guild", "packages", "stable", "trae", "AGENTS.md"), "my notes\n");

    const u = install(s, ["--uninstall", "--project", "--yes"]);
    expect(u.status).toBe(5);
    expect(u.stderr).toContain("guild-telemetry was edited after Guild wrote it; left in place");
    expect(u.stderr).toContain("was changed after Guild wrote it; left in place");
    const now = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(now.mcpServers["guild-knowledge"]).toBeUndefined();
    expect(now.mcpServers["guild-telemetry"].args).toContain("--verbose");
    expect(fs.readFileSync(path.join(s.home, ".guild", "packages", "stable", "trae", "AGENTS.md"), "utf8")).toBe("my notes\n");
    const left = receipts(path.join(s.project, ".guild", "receipts"));
    expect(left).toHaveLength(1);
    expect(left[0]["status"]).toBe("failed_left_for_retry");
  }, T);
});

describe("hook registration files (OpenCode plugin, Cursor hooks.json)", () => {
  const ocPlugin = (s: Sandbox) => path.join(s.home, ".config", "opencode", "plugins", "guild.js");
  const cursorHooks = (s: Sandbox) => path.join(s.home, ".cursor", "hooks.json");

  it("writes a Guild-owned OpenCode plugin file that loads the shim from the package, and uninstall removes it", () => {
    const s = sandbox();
    expect(install(s, ["--yes", "--host", "opencode", ...DIST_ARGS()]).status).toBe(0);
    const pkg = path.join(s.home, ".guild", "packages", "stable", "opencode");
    const shim = path.join(pkg, "hooks", "dist", "opencode-plugin.js");
    expect(fs.readFileSync(ocPlugin(s), "utf8")).toContain(`require(${JSON.stringify(shim)})`);
    expect(fs.existsSync(shim)).toBe(true);
    expect(fs.existsSync(path.join(pkg, "hooks", "dist", "guild-hook-entry.js"))).toBe(true);
    const rec = receipts(path.join(s.home, ".guild", "receipts")).find((x) => x["host"] === "opencode")!;
    expect(rec["registrations"]).toEqual(["hook:guild-plugin"]);
    expect((rec["entries"] as Array<{ kind: string; target: string }>).some((e) => e.kind === "owned-file" && e.target === ocPlugin(s))).toBe(true);

    expect(install(s, ["--uninstall", "--host", "opencode"]).status).toBe(0);
    expect(fs.existsSync(ocPlugin(s))).toBe(false);
    expect(fs.existsSync(pkg)).toBe(false);
  }, T);

  it("refuses to replace an OpenCode plugin file Guild did not write", () => {
    const s = sandbox();
    fs.mkdirSync(path.dirname(ocPlugin(s)), { recursive: true });
    fs.writeFileSync(ocPlugin(s), "// mine\n");
    const r = install(s, ["--yes", "--host", "opencode", ...DIST_ARGS()]);
    expect(r.status).toBe(5);
    expect(r.stderr + r.stdout).toContain("exists and Guild did not write it");
    expect(fs.readFileSync(ocPlugin(s), "utf8")).toBe("// mine\n");
  }, T);

  it("writes Cursor's hooks.json when it is absent: every event runs the hook entry with --host cursor", () => {
    const s = sandbox();
    expect(install(s, ["--yes", "--host", "cursor", ...DIST_ARGS()]).status).toBe(0);
    const hooks = JSON.parse(fs.readFileSync(cursorHooks(s), "utf8")) as { version: number; hooks: Record<string, Array<{ command: string; failClosed?: boolean }>> };
    expect(hooks.version).toBe(1);
    expect(Object.keys(hooks.hooks).sort()).toEqual(["beforeSubmitPrompt", "postToolUse", "preCompact", "preToolUse", "sessionEnd", "sessionStart", "stop"]);
    const entry = path.join(s.home, ".guild", "packages", "stable", "cursor", "hooks", "dist", "guild-hook-entry.js");
    expect(hooks.hooks["preToolUse"]).toEqual([{ command: `node ${JSON.stringify(entry)} PreToolUse --host cursor`, failClosed: true }]);
    expect(fs.existsSync(entry)).toBe(true);
    expect(install(s, ["--uninstall", "--host", "cursor"]).status).toBe(0);
    expect(fs.existsSync(cursorHooks(s))).toBe(false);
  }, T);

  it("leaves a Cursor hooks.json Guild did not write byte-identical and prints the entries to merge", () => {
    const s = sandbox();
    fs.mkdirSync(path.dirname(cursorHooks(s)), { recursive: true });
    const mine = '{"version":1,"hooks":{"stop":[{"command":"say done"}]}}\n';
    fs.writeFileSync(cursorHooks(s), mine);
    const r = install(s, ["--yes", "--host", "cursor", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    expect(fs.readFileSync(cursorHooks(s), "utf8")).toBe(mine);
    expect(r.stdout).toContain("Guild did not write it, so Guild left it alone");
    expect(r.stdout).toContain("--host cursor");
  }, T);
});

describe("3.4.0 slice 3 hosts: Gemini CLI, Qwen Code, Factory Droid, Devin Desktop, Cline, Amp, Goose, Aider", () => {
  const HOSTS = ["gemini-cli", "devin-desktop", "factory-droid", "qwen-code", "cline", "amp", "goose", "aider"];
  const slice3 = (): Sandbox => {
    const s = sandbox({ fakes: [...SLICE3_FAKE_BINARIES] });
    // Devin Desktop has no CLI; it is found by its config folder.
    fs.mkdirSync(path.join(s.home, ".config", "devin"), { recursive: true });
    fs.writeFileSync(path.join(s.home, ".config", "devin", "config.json"), '{"theme":"dark"}\n');
    return s;
  };
  const pkg = (s: Sandbox, dir: string) => path.join(s.home, ".guild", "packages", "stable", dir);
  const devinConfig = (s: Sandbox) => path.join(s.home, ".config", "devin", "config.json");
  const clinePlugin = (s: Sandbox) => path.join(s.home, ".cline", "plugins", "guild.js");
  const ampPlugin = (s: Sandbox) => path.join(s.home, ".config", "amp", "plugins", "guild.js");
  const goosePlugin = (s: Sandbox) => path.join(s.home, ".agents", "plugins", "guild");

  it("auto-detects each host, installs through its own surface, verifies, and writes a v2 receipt per host", () => {
    const s = slice3();
    const r = install(s, ["--yes", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    const res = results(r.stdout);
    for (const h of HOSTS) {
      expect(res[h]).toBe("PASS installed");
      expect(r.stdout).toContain(`[guild] detected: ${h}:`);
    }
    // Host commands first: Gemini, Qwen and Droid install through their own add commands.
    expect(calls(s).map(line)).toEqual([
      "gemini extensions uninstall guild",
      `gemini extensions install ${pkg(s, "gemini")} --consent`,
      "gemini extensions list",
      "droid plugin marketplace remove guild",
      `droid plugin marketplace add ${path.join(pkg(s, "factory-droid"), "guild")}`,
      "droid plugin install guild@guild --scope user",
      "droid plugin list --scope user",
      "qwen extensions uninstall guild",
      `qwen extensions install ${pkg(s, "qwen")} --consent`,
      "qwen extensions list",
    ]);
    expect(fs.existsSync(s.tripwire)).toBe(false);

    // A Guild-owned file second: Cline and Amp plugin files load the shim from the package; Goose gets its own plugin folder.
    expect(fs.readFileSync(clinePlugin(s), "utf8")).toContain(`require(${JSON.stringify(path.join(pkg(s, "cline"), "hooks", "dist", "cline-plugin.js"))})`);
    expect(fs.readFileSync(ampPlugin(s), "utf8")).toContain(`require(${JSON.stringify(path.join(pkg(s, "amp"), "hooks", "dist", "amp-plugin.js"))})`);
    const gooseHooks = JSON.parse(fs.readFileSync(path.join(goosePlugin(s), "hooks", "hooks.json"), "utf8")) as { hooks: Record<string, unknown> };
    expect(Object.keys(gooseHooks.hooks).sort()).toEqual(["PostToolUse", "PreToolUse", "SessionEnd", "SessionStart", "Stop", "UserPromptSubmit"]);

    // In place only where neither exists: Devin's user hooks live in the hooks key of its config file.
    const devin = JSON.parse(fs.readFileSync(devinConfig(s), "utf8")) as { theme: string; hooks: Record<string, Array<{ hooks: Array<{ command: string }> }>> };
    expect(devin.theme).toBe("dark");
    const entry = path.join(pkg(s, "devin"), "hooks", "dist", "guild-hook-entry.js");
    expect(devin.hooks["PreToolUse"]![0]!.hooks[0]!.command).toBe(`node ${JSON.stringify(entry)} PreToolUse --host devin`);

    const recs = receipts(path.join(s.home, ".guild", "receipts"));
    expect(recs.map((x) => x["host"]).sort()).toEqual([...HOSTS].sort());
    for (const rec of recs) {
      expect(rec["schema_version"]).toBe("guild.install_receipt.v2");
      expect(rec["status"]).toBe("installed");
    }
    expect(r.stdout).toContain(`aider --read ${path.join(DIST, "agents", "AGENTS.md")}`);
  }, T);

  it("uninstall leaves no Guild entry and keeps the user's own Devin settings", () => {
    const s = slice3();
    expect(install(s, ["--yes", ...DIST_ARGS()]).status).toBe(0);
    const before = calls(s).length;
    const u = install(s, ["--uninstall", "--yes"]);
    expect(u.status).toBe(0);
    for (const h of HOSTS) expect(results(u.stdout)[h]).toBe("PASS uninstalled");
    expect(calls(s).slice(before).map(line)).toEqual([
      "droid plugin uninstall guild@guild --scope user",
      "droid plugin marketplace remove guild",
      "gemini extensions uninstall guild",
      "qwen extensions uninstall guild",
    ]);
    expect(JSON.parse(fs.readFileSync(devinConfig(s), "utf8"))).toEqual({ theme: "dark" });
    for (const f of [clinePlugin(s), ampPlugin(s), goosePlugin(s), pkg(s, "gemini"), pkg(s, "qwen"), pkg(s, "factory-droid"), pkg(s, "cline"), pkg(s, "amp"), pkg(s, "devin")]) {
      expect([f, fs.existsSync(f)]).toEqual([f, false]);
    }
    for (const host of ["gemini", "qwen"]) {
      const reg = JSON.parse(fs.readFileSync(path.join(s.home, `.${host}`, "extensions", "fake-registry.json"), "utf8")) as { extensions: string[] };
      expect(reg.extensions).toEqual([]);
    }
  }, T);

  it("Devin Desktop: hooks the user keeps in config.json are not replaced; project scope writes .devin/hooks.v1.json", () => {
    const s = slice3();
    const mine = '{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"say done"}]}]}}\n';
    fs.writeFileSync(devinConfig(s), mine);
    const r = install(s, ["--yes", "--host", "devin-desktop", ...DIST_ARGS()]);
    expect(r.status).toBe(5);
    expect(fs.readFileSync(devinConfig(s), "utf8")).toBe(mine);

    const p = install(s, ["--yes", "--project", "--host", "devin-desktop", ...DIST_ARGS()]);
    expect(p.status).toBe(0);
    // hooks.v1.json holds the event map at its top level.
    const projectHooks = JSON.parse(fs.readFileSync(path.join(s.project, ".devin", "hooks.v1.json"), "utf8")) as Record<string, Array<{ hooks: Array<{ command: string }> }>>;
    expect(projectHooks["PreToolUse"]![0]!.hooks[0]!.command).toContain("PreToolUse --host devin");
    expect(fs.readFileSync(devinConfig(s), "utf8")).toBe(mine);
    expect(install(s, ["--uninstall", "--project", "--host", "devin-desktop"]).status).toBe(0);
    expect(fs.existsSync(path.join(s.project, ".devin", "hooks.v1.json"))).toBe(false);
  }, T);

  it("refuses to replace a Cline or Amp plugin file Guild did not write", () => {
    const s = slice3();
    for (const f of [clinePlugin(s), ampPlugin(s)]) {
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, "// mine\n");
    }
    const r = install(s, ["--yes", "--hosts", "cline,amp", ...DIST_ARGS()]);
    expect(r.status).toBe(5);
    expect(r.stderr + r.stdout).toContain("exists and Guild did not write it");
    for (const f of [clinePlugin(s), ampPlugin(s)]) expect(fs.readFileSync(f, "utf8")).toBe("// mine\n");
  }, T);
});

describe("update cannot widen consent", () => {
  it("an unattended update that would add a registration stops before any host write", () => {
    const s = sandbox();
    expect(install(s, ["--host", "claude-code-cli", ...DIST_ARGS()]).status).toBe(0);
    const dir = path.join(s.home, ".guild", "receipts");
    const name = fs.readdirSync(dir)[0];
    const rec = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    rec.registrations = rec.registrations.filter((x: string) => x !== "hook:PreToolUse");
    fs.writeFileSync(path.join(dir, name), JSON.stringify(rec));
    const before = fs.readFileSync(path.join(dir, name), "utf8");
    fs.writeFileSync(s.log, "");

    const u = install(s, ["--update", ...DIST_ARGS()]);
    expect(u.status).toBe(3);
    expect(u.stderr).toContain("claude-code-cli: registration hook:PreToolUse");
    expect(u.stderr).toContain("an update never widens what was consented to");
    expect(calls(s)).toEqual([]);
    expect(fs.readFileSync(path.join(dir, name), "utf8")).toBe(before);

    const ok = install(s, ["--update", "--yes", ...DIST_ARGS()]);
    expect(ok.status).toBe(0);
    expect(JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")).registrations).toContain("hook:PreToolUse");
  }, T);

  it("an update inside the receipt runs unattended", () => {
    const s = sandbox();
    expect(install(s, ["--yes", "--hosts", "claude-code-cli,github-copilot", ...DIST_ARGS()]).status).toBe(0);
    fs.writeFileSync(s.log, "");
    const u = install(s, ["--update", ...DIST_ARGS()]);
    expect(u.status).toBe(0);
    expect(calls(s).map(line)).toContain("claude plugin install guild@guild");
    expect(calls(s).map(line)).toContain("copilot plugin install guild@guild");
  }, T);

  it("a version 1 receipt is migrated, and its unknown registration set needs consent", () => {
    const s = sandbox();
    const dir = path.join(s.home, ".guild", "receipts");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "claude-code-cli.json"),
      JSON.stringify({ schema_version: "guild.install_receipt.v1", host: "claude-code-cli", channel: "stable", ref: "main", commit: null, version: "3.3.0", installed_at: "x" }),
    );
    const u = install(s, ["--update", ...DIST_ARGS()]);
    expect(u.status).toBe(3);
    const migrated = receipts(dir);
    expect(migrated).toHaveLength(1);
    expect(migrated[0]).toMatchObject({ schema_version: "guild.install_receipt.v2", migrated_from: "guild.install_receipt.v1", method: "native plugin install, no direct writes", entries: [], registrations: null });
    expect(fs.existsSync(path.join(dir, "claude-code-cli.json"))).toBe(false);
  }, T);
});

describe("scope contract, refusal and the desktop Code tab", () => {
  it("a project install on a host that cannot do one is refused as a whole; nothing written", () => {
    const s = sandbox();
    const r = install(s, ["--yes", "--project", "--hosts", "claude-code-cli,codex-cli", ...DIST_ARGS()]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("codex-cli cannot install at project scope (supports: user)");
    expect(calls(s)).toEqual([]);
    expect(fs.existsSync(path.join(s.project, ".guild"))).toBe(false);
  }, T);

  it("a Claude project install passes --scope project and keeps its receipt in the project", () => {
    const s = sandbox();
    const r = install(s, ["--project", "--host", "claude-code-cli", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    expect(calls(s).map(line)).toContain("claude plugin install guild@guild --scope project");
    expect(receipts(path.join(s.project, ".guild", "receipts"))[0]["scope"]).toBe("project");
    expect(fs.existsSync(path.join(s.home, ".guild", "receipts"))).toBe(false);
  }, T);

  for (const id of ["claude-code-app", "claude-code-web", "codex-app", "claude-ai-connector"]) {
    it(`--host ${id} is refused with exit 4 before anything is rendered`, () => {
      const s = sandbox();
      const r = install(s, ["--host", id]);
      expect(r.status).toBe(4);
      expect(r.stdout).not.toContain("render:");
      expect(r.stderr).toMatch(/app\/connector surface/);
    }, T);
  }

  it("the desktop Code tab is supported: alone it installs through the claude CLI", () => {
    const s = sandbox();
    const r = install(s, ["--host", "claude-code-desktop", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    expect(calls(s).map(line)).toContain("claude plugin install guild@guild");
  }, T);

  it("auto-detect: the desktop app beside the claude CLI is covered by one install and needs no consent", () => {
    const s = sandbox({ fakes: ["claude"] });
    fs.mkdirSync(path.join(s.env["GUILD_INSTALLER_APP_ROOTS"], WIN ? "AnthropicClaude" : "Claude.app"), { recursive: true });
    const r = install(s, DIST_ARGS());
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("[guild] detected: claude-code-desktop:");
    expect(results(r.stdout)["claude-code-desktop"]).toBe("PASS installed");
    expect(calls(s).filter((c) => c.args[1] === "install")).toHaveLength(1);
  }, T);
});

describe("render once per channel group", () => {
  it("a real install renders once for a multi-host set; a consent refusal renders nothing", () => {
    const s = sandbox();
    const gated = install(s, ["--dry-run", "--hosts", "claude-code-cli,codex-cli"]);
    expect(gated.status).toBe(3);
    expect(gated.stdout).not.toContain("render:");
    const r = install(s, ["--dry-run", "--yes", "--hosts", "claude-code-cli,codex-cli,pi-cli"]);
    expect(r.status).toBe(0);
    expect(r.stdout.match(/^\[guild\] render: /gm)).toHaveLength(1);
  }, T);

  it("an update renders the stable and the beta receipt groups separately", () => {
    const s = sandbox();
    expect(install(s, ["--host", "claude-code-cli", ...DIST_ARGS()]).status).toBe(0);
    expect(install(s, ["--host", "github-copilot", "--channel", "beta", ...DIST_ARGS()]).status).toBe(0);
    const u = install(s, ["--update", "--dry-run", ...DIST_ARGS()]);
    expect(u.status).toBe(0);
    expect(u.stdout.match(/^\[guild\] render: /gm)).toHaveLength(2);
    expect(u.stdout).toContain("(channel stable)");
    expect(u.stdout).toContain("(channel beta)");
  }, T);
});

describe("runtime check before anything is written", () => {
  it.skipIf(WIN)("install.sh refuses without Bun or Node 22.13+, and writes nothing", () => {
    const s = sandbox();
    for (const n of ["node", "bun"]) fs.rmSync(path.join(s.bin, n), { force: true });
    const old = path.join(s.bin, "node");
    fs.writeFileSync(old, '#!/bin/sh\n[ "$1" = "-e" ] && exit 1\necho v20.11.0\n');
    fs.chmodSync(old, 0o755);
    const r = install(s, ["--host", "claude-code-cli"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("Guild needs Bun, or Node 22.13 or later");
    expect(calls(s)).toEqual([]);
    expect(fs.existsSync(path.join(s.home, ".guild"))).toBe(false);
  }, T);

  it.if(WIN)("install.ps1 runs the core and passes its exit code through", () => {
    const s = sandbox();
    const r = spawnSync(POWERSHELL, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(REPO, "install.ps1"), "--host", "codex-app"], {
      cwd: s.project,
      env: s.env,
      encoding: "utf8",
      timeout: T,
    });
    expect(r.status).toBe(4);
    const ok = spawnSync(POWERSHELL, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(REPO, "install.ps1"), "--host", "claude-code-cli", "--dist", DIST], {
      cwd: s.project,
      env: s.env,
      encoding: "utf8",
      timeout: T,
    });
    expect(ok.status).toBe(0);
    expect(calls(s).map(line)).toContain("claude plugin install guild@guild");
  }, T);
});

describe("Rovo Dev update over a 3.4.0 install that wrote mcpServers.guild-memory", () => {
  // Turn a fresh install into what 3.4.0 left behind: the wiki server under the old key,
  // in both the user's file and the receipt.
  function asOldInstall(s: Sandbox, file: string): string {
    const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
    cfg.mcpServers["guild-memory"] = cfg.mcpServers["guild-knowledge"];
    delete cfg.mcpServers["guild-knowledge"];
    fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n");
    const dir = path.join(s.home, ".guild", "receipts");
    const name = fs.readdirSync(dir).find((n) => n.endsWith(".json")) as string;
    const text = fs.readFileSync(path.join(dir, name), "utf8").replaceAll("guild-knowledge", "guild-memory");
    fs.writeFileSync(path.join(dir, name), text);
    return path.join(dir, name);
  }

  it("moves the server to guild-knowledge, drops the old key, and uninstall leaves only the user's entry", () => {
    const s = sandbox();
    const file = path.join(s.home, ".rovodev", "mcp.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{"mcpServers":{"mine":{"command":"x","transport":"stdio"}}}\n');
    expect(install(s, ["--yes", "--host", "rovo-dev", ...DIST_ARGS()]).status).toBe(0);
    asOldInstall(s, file);

    const r = install(s, ["--yes", "--host", "rovo-dev", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("removed retired key:");
    const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(Object.keys(cfg.mcpServers).sort()).toEqual(["guild-knowledge", "guild-telemetry", "mine"]);
    const recs = receipts(path.join(s.home, ".guild", "receipts"));
    expect(JSON.stringify(recs)).not.toContain("guild-memory");

    expect(install(s, ["--uninstall", "--yes"]).status).toBe(0);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({ mcpServers: { mine: { command: "x", transport: "stdio" } } });
  }, T);

  it("leaves an old key the user edited, keeps it in the receipt, and still installs the new key", () => {
    const s = sandbox();
    const file = path.join(s.home, ".rovodev", "mcp.json");
    expect(install(s, ["--yes", "--host", "rovo-dev", ...DIST_ARGS()]).status).toBe(0);
    asOldInstall(s, file);
    const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
    cfg.mcpServers["guild-memory"].args = ["edited"];
    fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n");

    const r = install(s, ["--yes", "--host", "rovo-dev", ...DIST_ARGS()]);
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).toContain("guild-memory was edited after Guild wrote it; left in place");
    const after = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(after.mcpServers["guild-memory"].args).toEqual(["edited"]);
    expect(Object.keys(after.mcpServers).sort()).toEqual(["guild-knowledge", "guild-memory", "guild-telemetry"]);
    const recs = receipts(path.join(s.home, ".guild", "receipts"));
    const targets = (recs[0]["entries"] as Array<{ target: string }>).map((e) => e.target);
    expect(targets.some((t) => t.endsWith("#mcpServers.guild-memory"))).toBe(true);
    expect(targets.some((t) => t.endsWith("#mcpServers.guild-knowledge"))).toBe(true);
  }, T);
});
