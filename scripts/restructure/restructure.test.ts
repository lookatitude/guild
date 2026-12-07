import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { editedContents, listFiles, loadMoveMap, planRestructure, upwardImports } from "./lib";
import { applyPlan } from "./restructure";

const roots: string[] = [];

function repo(files: Record<string, string>): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-restructure-")));
  roots.push(root);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  }
  const git = (...args: string[]) => {
    const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr);
  };
  git("init", "-q");
  git("add", "-A");
  git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "-m", "init");
  return root;
}

function snapshot(root: string): Record<string, string> {
  return Object.fromEntries(listFiles(root).map((f) => [f, fs.readFileSync(path.join(root, f), "utf8")]));
}

afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

const TREE = {
  "src/domains/kernel/index.ts": 'export { hash } from "./hash";\n',
  "src/domains/kernel/hash.ts": 'import { helper } from "./util/helper";\nexport const hash = (s: string) => helper(s);\n',
  "src/domains/kernel/util/helper.ts": "export const helper = (s: string) => s;\n",
  "src/domains/state/index.ts": 'export { open } from "./store";\n',
  "src/domains/state/store.ts": 'import { hash } from "../kernel";\nexport const open = () => hash("x");\n',
  "scripts/old-hash.ts": 'export * from "../src/domains/kernel/hash";\n',
  "scripts/use.ts": 'import { hash } from "./old-hash.js";\nconst lazy = () => require("../src/domains/kernel/hash");\nexport const v = [hash, lazy];\n',
  "scripts/compile.ts": 'export const TARGETS = ["src/domains/kernel/hash.ts"];\n',
};

const MAP = { domain: "kernel", moves: [{ from: "src/domains/kernel/hash.ts", to: "src/domains/kernel/crypto/hash.ts" }] };

describe("restructure", () => {
  test("the dry run reports moves, import edits, forwarders and path text, and changes nothing", () => {
    const root = repo(TREE);
    const before = snapshot(root);
    const files = listFiles(root);
    const plan = planRestructure(root, loadMoveMap(root, MAP, files), files);

    expect(plan.moves).toEqual(MAP.moves);
    expect(plan.forwarders).toEqual(["scripts/old-hash.ts"]);
    const edits = plan.edits.map((e) => `${e.file}:${e.line} ${e.before} -> ${e.after}`);
    expect(edits).toContain("src/domains/kernel/index.ts:1 ./hash -> ./crypto/hash");
    // The moved file's own relative import is rewritten from its new home.
    expect(edits).toContain("src/domains/kernel/hash.ts:1 ./util/helper -> ../util/helper");
    // An importer of a deleted forwarder is redirected, keeping its .js style.
    expect(edits).toContain("scripts/use.ts:1 ./old-hash.js -> ../src/domains/kernel/crypto/hash.js");
    expect(edits).toContain("scripts/use.ts:2 ../src/domains/kernel/hash -> ../src/domains/kernel/crypto/hash");
    // An import through the unmoved domain index needs no edit.
    expect(plan.edits.some((e) => e.file === "src/domains/state/store.ts")).toBe(false);
    expect(plan.pathReferences).toContainEqual({ file: "scripts/compile.ts", line: 1, text: "src/domains/kernel/hash.ts" });

    expect(snapshot(root)).toEqual(before);
  });

  test("apply moves with history, rewrites imports and deletes forwarders", () => {
    const root = repo(TREE);
    const files = listFiles(root);
    const plan = planRestructure(root, loadMoveMap(root, MAP, files), files);
    expect(editedContents(root, plan).get("src/domains/kernel/crypto/hash.ts")).toContain('"../util/helper"');
    applyPlan(root, plan);

    const after = snapshot(root);
    expect(after["src/domains/kernel/hash.ts"]).toBeUndefined();
    expect(after["scripts/old-hash.ts"]).toBeUndefined();
    expect(after["src/domains/kernel/crypto/hash.ts"]).toContain('from "../util/helper"');
    expect(after["src/domains/kernel/index.ts"]).toBe('export { hash } from "./crypto/hash";\n');
    expect(after["scripts/use.ts"]).toContain('from "../src/domains/kernel/crypto/hash.js"');
    expect(after["scripts/use.ts"]).toContain('require("../src/domains/kernel/crypto/hash")');
    const status = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).stdout;
    expect(status).toMatch(/^R. +src\/domains\/kernel\/hash\.ts -> src\/domains\/kernel\/crypto\/hash\.ts$/m);

    // A second plan over the moved tree has nothing left to do for these files.
    const again = listFiles(root);
    expect(() => loadMoveMap(root, MAP, again)).toThrow("from does not exist");
  });

  test("a bad move map is refused with every problem named", () => {
    const root = repo(TREE);
    const files = listFiles(root);
    const bad = {
      domain: "kernel",
      moves: [
        { from: "src/domains/kernel/missing.ts", to: "src/domains/kernel/a.ts" },
        { from: "src/domains/kernel/hash.ts", to: "src/domains/state/store.ts" },
        { from: "src/domains/kernel/index.ts", to: "../outside.ts" },
      ],
    };
    let message = "";
    try {
      loadMoveMap(root, bad, files);
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toContain("from does not exist: src/domains/kernel/missing.ts");
    expect(message).toContain("to already exists and is not itself moved: src/domains/state/store.ts");
    expect(message).toContain("path leaves the repo: ../outside.ts");
  });

  test("upward lists imports that point up the ordered domain list", () => {
    const root = repo({
      ...TREE,
      "src/domains/kernel/bad.ts": 'import { open } from "../state";\nexport const b = open;\n',
    });
    const files = listFiles(root);
    expect(upwardImports(root, files)).toEqual([
      { file: "src/domains/kernel/bad.ts", from: "kernel", to: "state", specifier: "../state" },
    ]);
    expect(upwardImports(root, files, "state")).toEqual([]);
  });

  test("listFiles scans src/runtime but skips the root runtime/ compile output", () => {
    const root = repo({
      "src/runtime/cli/a.ts": "export const a = 1;\n",
      "runtime/scripts/a.js": "module.exports = 1;\n",
    });
    const files = listFiles(root);
    expect(files).toContain("src/runtime/cli/a.ts");
    expect(files).not.toContain("runtime/scripts/a.js");
  });
});
