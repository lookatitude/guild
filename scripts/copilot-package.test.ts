import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { COPILOT_HOOK_EVENTS, renderCopilotHooks, writeCopilotFlatSkills, writeCopilotTree } from "./build-host-packages";
import { readScalarField, splitFrontmatter } from "../src/domains/state/index";
import type { GuildInventoryV1 } from "../src/domains/distribution";

const ROOT = path.resolve(__dirname, "..");

// dist/ is not committed: render the Copilot package into a temp dir once.
let pkg = "";
let distRoot = "";
beforeAll(() => {
  distRoot = fs.mkdtempSync(path.join(os.tmpdir(), "guild-copilot-pkg-"));
  const inv = JSON.parse(fs.readFileSync(path.join(ROOT, "guild.inventory.json"), "utf8")) as GuildInventoryV1;
  pkg = writeCopilotTree(ROOT, inv, distRoot, "2026-01-01T00:00:00.000Z");
});
afterAll(() => {
  if (distRoot) fs.rmSync(distRoot, { recursive: true, force: true });
});

describe("Copilot hooks file", () => {
  const hooks = renderCopilotHooks(JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8")));

  test("registers exactly the events Copilot was verified to fire, so none runs twice", () => {
    expect(Object.keys(hooks.hooks).sort()).toEqual([...COPILOT_HOOK_EVENTS].sort());
  });

  test("every launcher command names the Copilot host", () => {
    for (const groups of Object.values(hooks.hooks)) {
      for (const g of groups as Array<{ hooks: Array<{ command: string }> }>) {
        for (const h of g.hooks) expect(h.command.endsWith(" --host copilot")).toBe(true);
      }
    }
  });

  test("the rendered package carries the hooks file and points its manifest at it", () => {
    expect(JSON.parse(fs.readFileSync(path.join(pkg, "hooks", "copilot-hooks.json"), "utf8"))).toEqual(hooks);
    expect(JSON.parse(fs.readFileSync(path.join(pkg, "plugin.json"), "utf8")).hooks).toBe("hooks/copilot-hooks.json");
    expect(JSON.parse(fs.readFileSync(path.join(pkg, ".github", "plugin", "marketplace.json"), "utf8")).plugins[0].source).toBe("./");
  });

  test("a hooks.json missing a Copilot event is an error, not a silent gap", () => {
    expect(() => renderCopilotHooks({ hooks: {} })).toThrow(/SessionStart/);
  });
});

describe("Copilot flat skills", () => {
  function tree(): string {
    const dest = fs.mkdtempSync(path.join(os.tmpdir(), "guild-copilot-skills-"));
    const w = (rel: string, body: string): void => {
      fs.mkdirSync(path.dirname(path.join(dest, rel)), { recursive: true });
      fs.writeFileSync(path.join(dest, rel), body);
    };
    w("skills/meta/review/SKILL.md", [
      "---", "name: guild-review", "---",
      "See references/rubric.md, ../plan/SKILL.md and ../../quality/references/verify-done.md.",
      "Not a file: references/missing.md. A URL: https://x.dev/a/b.md",
    ].join("\n"));
    w("skills/meta/review/references/rubric.md", "r");
    w("skills/meta/plan/SKILL.md", "---\nname: guild-plan\n---\n");
    w("skills/quality/SKILL.md", "---\nname: guild-quality\n---\n");
    w("skills/quality/references/verify-done.md", "v");
    w("skills/meta/using-guild/SKILL.src.md", "composed at runtime");
    return dest;
  }

  test("nested assemblers get a flat folder; already-flat and runtime-composed ones do not", () => {
    const dest = tree();
    try {
      const written = writeCopilotFlatSkills(dest, ["./skills/meta/review/", "./skills/meta/plan/", "./skills/quality/", "./skills/meta/using-guild/"]);
      expect(written).toEqual(["guild-review", "guild-plan"]);
      expect(fs.existsSync(path.join(dest, "skills", "guild-quality"))).toBe(false);
    } finally {
      fs.rmSync(dest, { recursive: true, force: true });
    }
  });

  test("links that resolve to shipped files are re-pointed; others are left alone", () => {
    const dest = tree();
    try {
      writeCopilotFlatSkills(dest, ["./skills/meta/review/", "./skills/meta/plan/"]);
      const body = fs.readFileSync(path.join(dest, "skills", "guild-review", "SKILL.md"), "utf8");
      expect(body).toContain("See ../meta/review/references/rubric.md, ../meta/plan/SKILL.md and ../quality/references/verify-done.md.");
      expect(body).toContain("Not a file: references/missing.md.");
      expect(body).toContain("https://x.dev/a/b.md");
      // Every re-pointed link resolves from the flat folder.
      for (const rel of ["../meta/review/references/rubric.md", "../meta/plan/SKILL.md", "../quality/references/verify-done.md"]) {
        expect(fs.existsSync(path.resolve(dest, "skills", "guild-review", rel))).toBe(true);
      }
    } finally {
      fs.rmSync(dest, { recursive: true, force: true });
    }
  });

  test("a flat name that collides with an existing folder is an error", () => {
    const dest = tree();
    try {
      fs.mkdirSync(path.join(dest, "skills", "guild-plan"));
      expect(() => writeCopilotFlatSkills(dest, ["./skills/meta/plan/"])).toThrow(/collides/);
    } finally {
      fs.rmSync(dest, { recursive: true, force: true });
    }
  });

  test("the rendered package has a flat folder for every nested indexed assembler", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(pkg, "plugin.json"), "utf8")) as { skills: string[] };
    for (const rel of manifest.skills) {
      const file = path.join(pkg, rel, "SKILL.md");
      if (!fs.existsSync(file)) continue;
      const name = readScalarField(splitFrontmatter(fs.readFileSync(file, "utf8")).frontmatter ?? "", "name")!.trim();
      const depth = rel.replace(/^\.\/skills\//, "").replace(/\/$/, "").split("/").length;
      expect(fs.existsSync(path.join(pkg, "skills", depth === 1 ? rel.replace(/^\.\/skills\//, "") : name, "SKILL.md"))).toBe(true);
    }
  });
});
