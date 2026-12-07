import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { discoverSurfaces, PLUGIN_ROOT } from "..";

describe("inventory lists compiled CLIs under src/runtime/cli", () => {
  test("a src/runtime/cli entry with a compiled id appears under that id", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "inv-runtime-cli-"));
    try {
      fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
      fs.mkdirSync(path.join(root, "src", "runtime", "cli"), { recursive: true });
      fs.writeFileSync(
        path.join(root, "scripts", "compile.ts"),
        'const T = [\n  { id: "demo-run", entry: "src/runtime/cli/demo-run-cli.ts" },\n  { id: "gone", entry: "src/runtime/cli/gone.ts" },\n];\n',
      );
      fs.writeFileSync(path.join(root, "src", "runtime", "cli", "demo-run-cli.ts"), "export {};\n");
      const scripts = discoverSurfaces(root).scripts;
      expect(scripts).toContainEqual({ id: "demo-run", source_path: "src/runtime/cli/demo-run-cli.ts", kind: "cli" });
      expect(scripts.some((s) => s.id === "gone")).toBe(false);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("the plugin's moved CLIs keep their compiled names", () => {
    const ids = new Map(discoverSurfaces(PLUGIN_ROOT).scripts.map((s) => [s.id, s.source_path]));
    expect(ids.get("guild-run")).toBe("src/runtime/cli/guild-run.ts");
    expect(ids.get("task-cell-controller")).toBe("src/runtime/cli/task-cell-controller-cli.ts");
  });
});
