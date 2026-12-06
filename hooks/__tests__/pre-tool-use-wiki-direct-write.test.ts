/**
 * hooks/__tests__/pre-tool-use-wiki-direct-write.test.ts
 *
 * Layout 3 authorization row: a direct write to the wiki is denied for every
 * caller, the lead included; the journaled wiki write operation is the only path.
 *
 *   [x] a lead's Write / Edit / MultiEdit / NotebookEdit / apply_patch under the wiki → DENY
 *   [x] the workspace wiki, from the workspace root                                   → DENY
 *   [x] a Bash command that writes into the wiki (redirect, tee, cp/mv, sed -i, ...)  → DENY
 *   [x] a Bash command that only reads the wiki, or writes elsewhere                  → no opinion
 *   [x] a write outside the wiki, or a read of it                                     → no opinion
 *   [x] an unreleased build or a layout 2 root: the lead's row still denies          → DENY
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import * as fs from "fs";
import * as path from "path";

import { wikiDirectWriteDenial } from "../pre-tool-use";
import { buildLayout3Fixture, RELEASED, UNRELEASED, type Layout3Fixture } from "../../tests/fixtures/layout-3-capabilities";

let fx: Layout3Fixture;
const LANE_KEYS = ["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"];
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  fx = buildLayout3Fixture();
  // The caller is the lead: no lane identity at all.
  for (const k of LANE_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const k of LANE_KEYS) if (saved[k] !== undefined) process.env[k] = saved[k];
  fx.cleanup();
});

describe("a direct wiki write is denied on a layout 3 root", () => {
  it("denies the lead's file-writing tools under the project wiki", () => {
    const page = path.join(fx.project, ".guild", "wiki", "standards", "naming.md");
    for (const [tool, input] of [
      ["Write", { file_path: page, content: "x" }],
      ["Edit", { file_path: page, old_string: "a", new_string: "b" }],
      ["MultiEdit", { file_path: ".guild/wiki/standards/naming.md", edits: [] }],
      ["NotebookEdit", { notebook_path: page }],
      ["apply_patch", { patch: `*** Begin Patch\n*** Add File: ${page}\n+x\n*** End Patch\n` }],
    ] as const) {
      const reason = wikiDirectWriteDenial(tool, input, fx.project, RELEASED);
      expect(reason, tool).toContain("a direct write to the wiki is denied");
      expect(reason).toContain("wiki-write");
    }
  });

  it("denies a write to the workspace wiki from the workspace root", () => {
    const page = path.join(fx.workspace, ".guild", "wiki", "index.md");
    expect(wikiDirectWriteDenial("Write", { file_path: page, content: "x" }, fx.workspace, RELEASED)).not.toBeNull();
  });

  it("has no opinion on a write elsewhere or on a read", () => {
    const page = path.join(fx.project, ".guild", "wiki", "standards", "naming.md");
    expect(wikiDirectWriteDenial("Write", { file_path: path.join(fx.project, "src", "a.ts"), content: "x" }, fx.project, RELEASED)).toBeNull();
    expect(wikiDirectWriteDenial("Write", { file_path: path.join(fx.project, ".guild", "knowledge", "candidates", "c.md") }, fx.project, RELEASED)).toBeNull();
    expect(wikiDirectWriteDenial("Read", { file_path: page }, fx.project, RELEASED)).toBeNull();
  });

  it("denies the lead on an unreleased build and a layout 2 root through its table row", () => {
    const page = path.join(fx.project, ".guild", "wiki", "a.md");
    expect(wikiDirectWriteDenial("Write", { file_path: page }, fx.project, UNRELEASED)).toContain("commitWikiPage");
    fs.writeFileSync(path.join(fx.project, ".guild", "storage-layout.json"), JSON.stringify({ storage_layout_version: 2 }));
    expect(wikiDirectWriteDenial("Write", { file_path: page }, fx.project, RELEASED)).toContain("commitWikiPage");
    expect(wikiDirectWriteDenial("Write", { file_path: path.join(fx.project, "src", "a.ts") }, fx.project)).toBeNull();
  });
});

describe("a Bash command that writes into the wiki is denied on a layout 3 root", () => {
  const bash = (command: string, cwd = fx.project) => wikiDirectWriteDenial("Bash", { command }, cwd, RELEASED);

  it("denies redirects, tee, copies, moves, in-place edits and the other writer verbs", () => {
    const abs = path.join(fx.project, ".guild", "wiki", "decisions", "x.md");
    for (const command of [
      "echo hi > .guild/wiki/decisions/x.md",
      "echo hi >> .guild/wiki/decisions/x.md",
      `printf '%s' hi >| ${abs}`,
      "cat draft.md &> .guild/wiki/decisions/x.md",
      "cat > .guild/wiki/decisions/x.md <<'EOF'\nbody\nEOF",
      "echo hi | tee -a .guild/wiki/decisions/x.md >/dev/null",
      "cp /tmp/draft.md .guild/wiki/decisions/x.md",
      "cp -t .guild/wiki/decisions /tmp/draft.md",
      "mv .guild/wiki/decisions/x.md /tmp/",
      "install -m 644 draft.md .guild/wiki/decisions/x.md",
      "rsync -a /tmp/pages/ .guild/wiki/",
      "ln -sf /tmp/draft.md .guild/wiki/decisions/x.md",
      "sed -i '' 's/a/b/' .guild/wiki/decisions/x.md",
      "perl -pi -e 's/a/b/' .guild/wiki/decisions/x.md",
      "rm -f .guild/wiki/decisions/x.md",
      "touch .guild/wiki/decisions/new.md",
      "mkdir -p .guild/wiki/new-category",
      "dd if=/tmp/d of=.guild/wiki/decisions/x.md",
      "curl -s -o .guild/wiki/decisions/x.md https://example.invalid/x",
      "tar -xf pages.tar -C .guild/wiki",
      "git checkout -- .guild/wiki/decisions/x.md",
      `python3 -c "open('${abs}', 'w').write('x')"`,
      "node -e \"require('fs').writeFileSync('.guild/wiki/decisions/x.md', 'x')\"",
      "bash -c 'echo hi > .guild/wiki/decisions/x.md'",
      "sudo -u me tee .guild/wiki/decisions/x.md < /tmp/d",
      "FOO=1 cp /tmp/d .guild/wiki/decisions/x.md",
      "cd .guild/wiki && echo hi > decisions/x.md",
      "true; echo $(echo hi > .guild/wiki/decisions/x.md)",
      `echo "quoted path" > "${abs}"`,
    ]) {
      const reason = bash(command);
      expect(reason, command).toContain("a direct write to the wiki is denied");
    }
  });

  it("denies a write into the workspace wiki from the workspace root", () => {
    expect(bash("echo hi > .guild/wiki/index.md", fx.workspace)).not.toBeNull();
  });

  it("controls: reads of the wiki and writes elsewhere have no opinion", () => {
    for (const command of [
      "cat .guild/wiki/decisions/x.md",
      "grep -rn sqlite .guild/wiki",
      "ls .guild/wiki > /tmp/list.txt",
      "cp .guild/wiki/decisions/x.md /tmp/x.md",
      "sed -n 1,20p .guild/wiki/decisions/x.md",
      "git diff -- .guild/wiki",
      "git log --oneline -- .guild/wiki",
      "wc -l .guild/wiki/decisions/x.md 2>&1 >/tmp/count",
      "head .guild/wiki/decisions/x.md >&2",
      "echo hi > src/a.ts",
      "cp /tmp/c.md .guild/knowledge/candidates/c.md",
      "python3 -c 'print(1)'",
      "node runtime/scripts/wiki-write.js /tmp/draft.md --category decisions --path decisions/x.md --approved-by me --reason r",
      "cd .guild/wiki && cat decisions/x.md > /tmp/x.md",
    ]) {
      expect(bash(command), command).toBeNull();
    }
  });

  it("denies the lead's Bash write on an unreleased build through its table row", () => {
    expect(wikiDirectWriteDenial("Bash", { command: "echo hi > .guild/wiki/a.md" }, fx.project, UNRELEASED)).toContain("wiki-write");
    expect(wikiDirectWriteDenial("Bash", { command: "cat .guild/wiki/a.md" }, fx.project, UNRELEASED)).toBeNull();
  });
});
