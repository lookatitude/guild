/**
 * `/guild:wiki lint` keeps one program behind every entry: the compiled script the
 * wiki skill spawns, the `guild` CLI entry, the CLI source, and the old script path
 * scripts/wiki-lint-checks.ts (kept for one release).
 */
import { afterAll, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(__dirname, "..", "..", "..");
const repo = fs.mkdtempSync(path.join(os.tmpdir(), "guild-wiki-lint-entry-"));
fs.mkdirSync(path.join(repo, ".guild", "wiki", "context"), { recursive: true });
fs.writeFileSync(path.join(repo, ".guild", "wiki", "context", "ungraded.md"), "---\ntitle: entry\n---\nbody\n");
afterAll(() => fs.rmSync(repo, { recursive: true, force: true }));

const ENTRIES: Array<[string, string, string[]]> = [
  ["compiled script", process.execPath, [path.join(ROOT, "runtime", "scripts", "wiki-lint-checks.js")]],
  ["guild CLI entry", process.execPath, [path.join(ROOT, "runtime", "guild.js"), "wiki-lint-checks"]],
  ["CLI source", "bun", [path.join(ROOT, "src", "runtime", "cli", "wiki-lint-checks.ts")]],
  ["old script path", "bun", [path.join(ROOT, "scripts", "wiki-lint-checks.ts")]],
];

describe("wiki lint entry points", () => {
  for (const [label, cmd, args] of ENTRIES) {
    test(`${label} lints the wiki`, () => {
      const r = spawnSync(cmd, [...args, "--root", repo, "--json"], { cwd: ROOT, encoding: "utf8", timeout: 60000 });
      expect(r.status).toBe(2);
      const out = JSON.parse(r.stdout) as { findings: Array<{ check: string; file: string }> };
      expect(out.findings.map((f) => f.check)).toEqual(["missing-importance"]);
      expect(out.findings[0]?.file).toContain("ungraded.md");
    }, 60000);
  }
});
