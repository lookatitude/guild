import { describe, it, expect } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";

import { PLUGIN_ROOT } from "../../src/domains/distribution";
import { INSTALLER_HOST_EXPECTATIONS } from "../../src/domains/distribution";
import {
  verifyInstallerFixtureExecutions,
  verifyInstallerLiveIsolatedExecutions,
  verifyInstallerDryRunOutput,
  verifyInstallerDryRuns,
  verifyInstallerHostExecutionLog,
  verifyNoPackageRunnerCalls,
  dryRunHostView,
} from "./verify-installer";

describe("verify installer dry-runs", () => {
  it("passes for every supported install.sh host without requiring host binaries", () => {
    const result = verifyInstallerDryRuns({ root: PLUGIN_ROOT, pathEnv: "/usr/bin:/bin" });
    // errors first: a red CI log then names the cause, not just `ok`.
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.checks).toEqual(
      INSTALLER_HOST_EXPECTATIONS.map((entry) => `${entry.host}:install.sh --dry-run`)
    );
  });

  it("executes every supported install.sh host against isolated fake host binaries", () => {
    const result = verifyInstallerFixtureExecutions({ root: PLUGIN_ROOT });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.checks).toEqual(
      INSTALLER_HOST_EXPECTATIONS.map((entry) => `${entry.host}:install.sh fixture execution`)
    );
    // Runs every host's install.sh for real (21 hosts, about 170 s locally and twice that on CI).
  }, 600_000);

  it("executes the live-isolated installer rail against PATH host binaries without dry-run", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guild-installer-live-test-"));
    try {
      const fakeBin = path.join(tmp, "bin");
      fs.mkdirSync(fakeBin, { recursive: true });
      for (const binary of ["claude", "codex", "pi", "agy", "copilot", "gemini", "droid", "qwen", "amp", "goose", "aider"]) {
        const abs = path.join(fakeBin, binary);
        // The installer's verify step reads `plugin list` (or `extensions list`, on stderr) for the plugin id.
        fs.writeFileSync(abs, '#!/usr/bin/env bash\n[ "$1 $2" = "plugin list" ] && echo "guild@guild"\n[ "$1 $2" = "extensions list" ] && echo "guild (fake)" >&2\nexit 0\n');
        fs.chmodSync(abs, 0o755);
      }

      const result = verifyInstallerLiveIsolatedExecutions({
        root: PLUGIN_ROOT,
        pathEnv: `${fakeBin}${path.delimiter}${process.env.PATH ?? "/usr/bin:/bin"}`,
      });
      expect(result.ok).toBe(true);
      expect(result.errors).toEqual([]);
      expect(result.checks).toEqual(
        INSTALLER_HOST_EXPECTATIONS.map((entry) => `${entry.host}:install.sh live isolated execution`)
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 300_000);

  it("CONTROL: a host's view of a multi-host dry run excludes other hosts' sections and the plan table", () => {
    const out = [
      "[guild] render: /r (channel stable, ref main) -> /r/dist (dry-run: rendered to a temporary folder)",
      "[guild] plan:",
      "  pi-cli | user | pi install | /r/dist/pi/guild-install-receipt.json | none | documented",
      "[guild] ",
      "[guild] Pi CLI (pi-cli) — dry-run",
      "[guild] would run: pi install /r/dist/pi",
      "[guild] Cursor (cursor) — dry-run",
      "[guild] would prepare: /r/dist/cursor",
      "[guild] result: pi-cli PASS dry-run: planned",
      "[guild] result: cursor PASS dry-run: planned",
    ].join("\n");
    const pi = dryRunHostView(out, "pi-cli");
    expect(pi).toContain("would run: pi install /r/dist/pi");
    expect(pi).toContain("[guild] render: /r");
    expect(pi).toContain("result: pi-cli PASS dry-run");
    expect(pi).not.toContain("would prepare: /r/dist/cursor");
    expect(pi).not.toContain("guild-install-receipt.json");
    expect(dryRunHostView(out, "cursor")).not.toContain("would run: pi install");
  });

  it("CONTROL: a call to npx, tsx or npm is an error — the installer runs compiled code only", () => {
    expect(verifyNoPackageRunnerCalls("pi-cli", ["pi\tinstall /x/dist/pi"])).toEqual([]);
    expect(verifyNoPackageRunnerCalls("pi-cli", ["npx\ttsx scripts/build-host-packages.ts"])).toEqual([
      "pi-cli: installer called a package runner: npx tsx scripts/build-host-packages.ts",
    ]);
  });

  it("CONTROL: fails when a required host command snippet is absent", () => {
    const errors = verifyInstallerDryRunOutput(
      "pi-cli",
      "[guild] Pi CLI (pi-cli) — dry-run\n",
      { root: "/r", home: "/h" }
    );
    expect(errors.join("\n")).toContain("pi-cli: missing dry-run output snippet: would run: pi install <root>/dist/pi");
  });

  it("CONTROL: fails if dry-run emits a real timestamp or performs a write", () => {
    const tokens = { root: "/r", home: "/h" };
    const good = INSTALLER_HOST_EXPECTATIONS.find((entry) => entry.host === "agents-file")!
      .snippets.map((s) => s.split("<root>").join("/r"))
      .join("\n");
    expect(verifyInstallerDryRunOutput("agents-file", good, tokens)).toEqual([]);
    expect(verifyInstallerDryRunOutput("agents-file", `${good}\ninstalled_at 2026-06-23T12:00:00Z\n`, tokens)).toContain(
      "agents-file: dry-run emitted a real timestamp"
    );
    expect(verifyInstallerDryRunOutput("agents-file", `${good}\n[guild] running: pi install /r/dist/pi\n`, tokens)).toContain(
      "agents-file: dry-run performed a write"
    );
  });

  it("CONTROL: fails when fixture execution misses or adds a host command", () => {
    const tokens = { root: "/r", home: "/h" };
    const missing = verifyInstallerHostExecutionLog("claude-code-cli", [
      "claude\tplugin validate /r/dist/claude-code",
      "claude\tplugin marketplace add /r/dist/claude-code",
    ], tokens);
    expect(missing.join("\n")).toContain(
      "claude-code-cli: missing executed host call: claude\tplugin marketplace update guild"
    );

    const unexpected = verifyInstallerHostExecutionLog("pi-cli", [
      "pi\tinstall /r/dist/pi",
      "pi\tdelete-everything",
    ], tokens);
    expect(unexpected).toContain("pi-cli: unexpected executed host call: pi\tdelete-everything");
  });

  it("CLI exits nonzero for a missing installer script", () => {
    const missingInstaller = path.join(os.tmpdir(), `guild-missing-install-${Date.now()}.sh`);
    const res = spawnSync(
      path.join(__dirname, "../node_modules/.bin/tsx"),
      ["verify-installer.ts", "--root", PLUGIN_ROOT, "--install-script", missingInstaller],
      {
        cwd: path.join(__dirname),
        encoding: "utf8",
        env: { ...process.env, npm_config_cache: path.join(os.tmpdir(), "guild-npm-cache") },
      }
    );
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("verify-installer: FAIL");
    expect(res.stderr).toContain("missing installer script");
  });

  it("CLI rejects mutually exclusive installer execution modes", () => {
    const res = spawnSync(
      path.join(__dirname, "../node_modules/.bin/tsx"),
      ["verify-installer.ts", "--root", PLUGIN_ROOT, "--execute-fixtures", "--execute-live-isolated"],
      {
        cwd: path.join(__dirname),
        encoding: "utf8",
        env: { ...process.env, npm_config_cache: path.join(os.tmpdir(), "guild-npm-cache") },
      }
    );
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("--execute-fixtures and --execute-live-isolated are mutually exclusive");
  });
});
