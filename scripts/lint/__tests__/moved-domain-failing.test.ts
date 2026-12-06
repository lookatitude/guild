/**
 * Report-only source rules fail inside a moved domain (3.4.0 Source move): an
 * upward import from kernel fails the run, the same import from a domain that has
 * not moved yet is only reported.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const SCRIPTS = path.resolve(__dirname, "..", "..");
const roots: string[] = [];

function tree(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guild-moved-"));
  roots.push(root);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  }
  return root;
}

function lint(root: string, check: string): { status: number | null; stdout: string } {
  const r = spawnSync("npx", ["tsx", path.join(SCRIPTS, "lint", "layout-laws.ts"), `--root=${root}`, `--check=${check}`], {
    cwd: SCRIPTS,
    encoding: "utf8",
  });
  return { status: r.status, stdout: r.stdout };
}

afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

describe("moved-domain failing mode", () => {
  test("an upward import from kernel fails the run", () => {
    const root = tree({
      "src/domains/kernel/a.ts": 'import { b } from "../state";\nexport const a = b;\n',
      "src/domains/state/index.ts": "export const b = 1;\n",
    });
    const r = lint(root, "domain-import-direction");
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("FAIL  domain-import-direction");
  });

  test("the same import from a domain not yet moved is reported, not failed", () => {
    const root = tree({
      "src/domains/teams/a.ts": 'import { b } from "../review";\nexport const a = b;\n',
      "src/domains/review/index.ts": "export const b = 1;\n",
    });
    const r = lint(root, "domain-import-direction");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("REPORT  domain-import-direction");
  });

  test("export * in the kernel index and process.env in kernel fail the run", () => {
    const root = tree({
      "src/domains/kernel/index.ts": 'export * from "./a";\n',
      "src/domains/kernel/a.ts": "export const a = process.env.X;\n",
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
  });
});
