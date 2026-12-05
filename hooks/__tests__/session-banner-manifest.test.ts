import { afterEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { pluginManifestPath } from "../session-banner";

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

function root(manifestDir: string | null): string {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), "guild-banner-"));
  roots.push(r);
  if (manifestDir !== null) {
    fs.mkdirSync(path.join(r, manifestDir), { recursive: true });
    fs.writeFileSync(path.join(r, manifestDir, "plugin.json"), '{"version":"0.0.0"}');
  }
  return r;
}

describe("session banner plugin manifest", () => {
  it("reads the Claude manifest", () => {
    const r = root(".claude-plugin");
    expect(pluginManifestPath(r)).toBe(path.join(r, ".claude-plugin", "plugin.json"));
  });

  it("reads the Codex package manifest, so a Codex session does not report a broken install", () => {
    const r = root(".codex-plugin");
    expect(pluginManifestPath(r)).toBe(path.join(r, ".codex-plugin", "plugin.json"));
  });

  it("reads the root manifest of a Pi, OpenCode or Cursor package", () => {
    for (const host of ["pi", "opencode", "cursor"]) {
      const r = root(null);
      fs.writeFileSync(path.join(r, `${host}-manifest.json`), '{"version":"0.0.0"}');
      expect(pluginManifestPath(r)).toBe(path.join(r, `${host}-manifest.json`));
    }
  });

  it("names the Claude manifest when neither exists", () => {
    const r = root(null);
    expect(pluginManifestPath(r)).toBe(path.join(r, ".claude-plugin", "plugin.json"));
  });
});

describe("session banner plugin manifest, Antigravity package", () => {
  it("reads the root plugin.json the Antigravity package carries", () => {
    const r = root("");
    expect(pluginManifestPath(r)).toBe(path.join(r, "plugin.json"));
  });
});

describe("session banner plugin manifest, 3.4.0 slice 3 packages", () => {
  it("reads the Factory plugin manifest", () => {
    const r = root(".factory-plugin");
    expect(pluginManifestPath(r)).toBe(path.join(r, ".factory-plugin", "plugin.json"));
  });

  it("reads the Gemini and Qwen extension manifests", () => {
    for (const file of ["gemini-extension.json", "qwen-extension.json"]) {
      const r = root(null);
      fs.writeFileSync(path.join(r, file), '{"version":"0.0.0"}');
      expect(pluginManifestPath(r)).toBe(path.join(r, file));
    }
  });

  it("reads the root manifest of a Cline, Amp or Devin package", () => {
    for (const host of ["cline", "amp", "devin"]) {
      const r = root(null);
      fs.writeFileSync(path.join(r, `${host}-manifest.json`), '{"version":"0.0.0"}');
      expect(pluginManifestPath(r)).toBe(path.join(r, `${host}-manifest.json`));
    }
  });
});
