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

  test("runtime, the top of the list, may import adapters", () => {
    const root = tree({
      "src/runtime/cli/a.ts": 'import { b } from "../../adapters";\nexport const a = b;\n',
      "src/adapters/index.ts": "export const b = 1;\n",
    });
    const r = lint(root, "domain-import-direction");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("PASS  domain-import-direction");
  });

  test("export * in the kernel index and process.env in kernel fail the run", () => {
    const root = tree({
      "src/domains/kernel/index.ts": 'export * from "./a";\n',
      "src/domains/kernel/a.ts": "export const a = process.env.X;\n",
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
  });

  test("an upward import from state fails the run", () => {
    const root = tree({
      "src/domains/state/a.ts": 'import { b } from "../security";\nexport const a = b;\n',
      "src/domains/security/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("a .guild path in kernel or state outside state/storage fails the run; inside state/storage it passes", () => {
    const kernel = tree({ "src/domains/kernel/a.ts": 'export const a = ".guild/runs";\n' });
    expect(lint(kernel, "guild-paths-from-storage-only").status).toBe(1);
    const migrations = tree({ "src/domains/state/migrations/a.ts": 'export const a = ".guild/runs";\n' });
    expect(lint(migrations, "guild-paths-from-storage-only").status).toBe(1);
    const storage = tree({ "src/domains/state/storage/a.ts": 'export const a = ".guild/runs";\n' });
    expect(lint(storage, "guild-paths-from-storage-only").status).toBe(0);
  });

  test("process.env in state fails the run outside state/io and passes inside it", () => {
    const storage = tree({ "src/domains/state/storage/a.ts": "export const a = process.env.X;\n" });
    expect(lint(storage, "entry-code-in-runtime-only").status).toBe(1);
    const io = tree({ "src/domains/state/io/a.ts": "export const a = process.env.X;\n" });
    expect(lint(io, "entry-code-in-runtime-only").status).toBe(0);
  });

  test("an upward import from security fails the run", () => {
    const root = tree({
      "src/domains/security/policy/a.ts": 'import { b } from "../../telemetry";\nexport const a = b;\n',
      "src/domains/telemetry/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in the security index, process.env and a .guild path in security fail the run", () => {
    const root = tree({
      "src/domains/security/index.ts": 'export * from "./scrub/a";\n',
      "src/domains/security/scrub/a.ts": "export const a = process.env.X;\n",
      "src/domains/security/policy/b.ts": 'export const b = ".guild/wiki";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("an upward import from telemetry fails the run", () => {
    const root = tree({
      "src/domains/telemetry/capture/a.ts": 'import { b } from "../../config";\nexport const a = b;\n',
      "src/domains/config/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in the telemetry index, process.env and a .guild path in telemetry fail the run", () => {
    const root = tree({
      "src/domains/telemetry/index.ts": 'export * from "./capture/a";\n',
      "src/domains/telemetry/capture/a.ts": "export const a = process.env.X;\n",
      "src/domains/telemetry/analysis/b.ts": 'export const b = ".guild/runs";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("an upward import from config fails the run", () => {
    const root = tree({
      "src/domains/config/models/a.ts": 'import { b } from "../../lifecycle";\nexport const a = b;\n',
      "src/domains/lifecycle/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("an upward import from knowledge fails the run", () => {
    const root = tree({
      "src/domains/knowledge/write/a.ts": 'import { b } from "../../lifecycle";\nexport const a = b;\n',
      "src/domains/lifecycle/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in the config index, process.env and a .guild path in config fail the run", () => {
    const root = tree({
      "src/domains/config/index.ts": 'export * from "./settings/a";\n',
      "src/domains/config/settings/a.ts": "export const a = process.env.X;\n",
      "src/domains/config/models/b.ts": 'export const b = ".guild/settings.json";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("export * in the knowledge index, process.env and a .guild path in knowledge fail the run", () => {
    const root = tree({
      "src/domains/knowledge/index.ts": 'export * from "./retrieval/a";\n',
      "src/domains/knowledge/retrieval/a.ts": "export const a = process.env.X;\n",
      "src/domains/knowledge/publish/b.ts": 'export const b = ".guild/indexes";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("an upward import from review fails the run", () => {
    const root = tree({
      "src/domains/review/receipts/a.ts": 'import { b } from "../../evolve";\nexport const a = b;\n',
      "src/domains/evolve/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in the review index, process.env and a .guild path in review fail the run", () => {
    const root = tree({
      "src/domains/review/index.ts": 'export * from "./receipts/a";\n',
      "src/domains/review/receipts/a.ts": "export const a = process.env.X;\n",
      "src/domains/review/quality/b.ts": 'export const b = ".guild/settings.json";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("an upward import from evolve fails the run", () => {
    const root = tree({
      "src/domains/evolve/pipeline/a.ts": 'import { b } from "../../distribution";\nexport const a = b;\n',
      "src/domains/distribution/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in the evolve index, process.env and a .guild path in evolve fail the run", () => {
    const root = tree({
      "src/domains/evolve/index.ts": 'export * from "./reflect/a";\n',
      "src/domains/evolve/reflect/a.ts": "export const a = process.env.X;\n",
      "src/domains/evolve/evals/b.ts": 'export const b = ".guild/evolve";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("an upward import from teams fails the run", () => {
    const root = tree({
      "src/domains/teams/compose/a.ts": 'import { b } from "../../dispatch";\nexport const a = b;\n',
      "src/domains/dispatch/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in the teams index, process.env and a .guild path in teams fail the run", () => {
    const root = tree({
      "src/domains/teams/index.ts": 'export * from "./roster/a";\n',
      "src/domains/teams/roster/a.ts": "export const a = process.env.X;\n",
      "src/domains/teams/compose/b.ts": 'export const b = ".guild/team/x.yaml";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("an upward import from dispatch fails the run", () => {
    const root = tree({
      "src/domains/dispatch/backends/a.ts": 'import { b } from "../../review";\nexport const a = b;\n',
      "src/domains/review/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in the dispatch index, process.env and a .guild path in dispatch fail the run", () => {
    const root = tree({
      "src/domains/dispatch/index.ts": 'export * from "./taskcell/a";\n',
      "src/domains/dispatch/taskcell/a.ts": "export const a = process.env.X;\n",
      "src/domains/dispatch/backends/b.ts": 'export const b = ".guild/runs/x/tasks/y.json";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("an upward import from lifecycle fails the run", () => {
    const root = tree({
      "src/domains/lifecycle/runs/record/a.ts": 'import { b } from "../../../teams";\nexport const a = b;\n',
      "src/domains/teams/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in the lifecycle index, process.env and a .guild path in lifecycle fail the run", () => {
    const root = tree({
      "src/domains/lifecycle/index.ts": 'export * from "./runs/record/a";\n',
      "src/domains/lifecycle/runs/record/a.ts": "export const a = process.env.X;\n",
      "src/domains/lifecycle/stack/b.ts": 'export const b = ".guild/runs/x/run.yaml";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("an upward import from distribution fails the run", () => {
    const root = tree({
      "src/domains/distribution/conformance/a.ts": 'import { b } from "../../../adapters";\nexport const a = b;\n',
      "src/adapters/index.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in the distribution index, process.env and a .guild path in distribution fail the run", () => {
    const root = tree({
      "src/domains/distribution/index.ts": 'export * from "./inventory/a";\n',
      "src/domains/distribution/package/a.ts": "export const a = process.env.X;\n",
      "src/domains/distribution/capability/b.ts": 'export const b = ".guild/adoption-manifest.json";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("an upward import from src/adapters into src/runtime fails the run", () => {
    const root = tree({
      "src/adapters/core/a.ts": 'import { b } from "../../runtime/cli/b";\nexport const a = b;\n',
      "src/runtime/cli/b.ts": "export const b = 1;\n",
    });
    expect(lint(root, "domain-import-direction").status).toBe(1);
  });

  test("export * in src/adapters/index.ts, process.env and a .guild path in src/adapters fail the run", () => {
    const root = tree({
      "src/adapters/index.ts": 'export * from "./core/a";\n',
      "src/adapters/core/a.ts": "export const a = process.env.X;\n",
      "src/adapters/claude/b.ts": 'export const b = ".guild/runs/x/review/y.md";\n',
    });
    expect(lint(root, "index-named-exports").status).toBe(1);
    expect(lint(root, "entry-code-in-runtime-only").status).toBe(1);
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("a .guild path in src/runtime fails the run", () => {
    const root = tree({ "src/runtime/cli/a.ts": 'export const a = ".guild/runs";\n' });
    expect(lint(root, "guild-paths-from-storage-only").status).toBe(1);
  });

  test("a cycle between two domain indexes fails the run: one of its edges points up the list", () => {
    const root = tree({
      "src/domains/state/index.ts": 'import { k } from "../kernel";\nexport const s = k;\n',
      "src/domains/kernel/index.ts": 'import { s } from "../state";\nexport const k = s;\n',
    });
    const r = lint(root, "domain-import-direction");
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("upward import: kernel imports state");
    expect(r.stdout).not.toContain("upward import: state imports kernel");
  });

  test("a file under scripts/lib or hooks/lib fails the run", () => {
    expect(lint(tree({ "scripts/lib/a.ts": "export const a = 1;\n" }), "no-legacy-code-homes").status).toBe(1);
    expect(lint(tree({ "hooks/lib/a.ts": "export const a = 1;\n" }), "no-legacy-code-homes").status).toBe(1);
    expect(lint(tree({ "src/domains/kernel/a.ts": "export const a = 1;\n" }), "no-legacy-code-homes").status).toBe(0);
  });
});
