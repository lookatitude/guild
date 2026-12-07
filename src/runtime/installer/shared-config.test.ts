/**
 * Shared-config writes: the order of strategies, and the case 3 in-place edit
 * rules (containment, symlinks, parse, ownership, lock, backup, editor race).
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { chooseWriteStrategy, INSTALLER_HOSTS } from "./hosts";
import { acquireLock, assertContained, inPlaceJsonEdit, lockPath, SharedConfigError, valueHash, writeOwnedFile } from "./shared-config";

let root = "";
let file = "";

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-shared-config-")));
  file = path.join(root, ".trae", "mcp.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

const GUILD = { command: "node", args: ["guild-mcp.js", "wiki"] };
const KEY = ["mcpServers", "guild-memory"];
const leftovers = () => fs.readdirSync(path.dirname(file)).filter((n) => n !== "mcp.json");

describe("write strategy order: host command, then a Guild-owned file, then in place", () => {
  it("prefers the add command, then the hook folder, then the shared file", () => {
    const shared = { rel: "x.json", keyPath: ["a"] };
    expect(chooseWriteStrategy({ id: "a", kind: "mcp", scope: "user", addCommand: ["mcp", "add"], hookFolder: "h", sharedFile: shared })).toBe("host-command");
    expect(chooseWriteStrategy({ id: "a", kind: "hook", scope: "user", hookFolder: "h", sharedFile: shared })).toBe("owned-file");
    expect(chooseWriteStrategy({ id: "a", kind: "mcp", scope: "user", sharedFile: shared })).toBe("in-place");
    expect(() => chooseWriteStrategy({ id: "a", kind: "mcp", scope: "user" })).toThrow();
  });

  it("no host registration with an add command or a hook folder resolves to an in-place edit", () => {
    let inPlace = 0;
    for (const h of INSTALLER_HOSTS) {
      for (const r of h.registrations) {
        const s = chooseWriteStrategy(r);
        if (r.addCommand?.length || r.hookFolder) expect(s).not.toBe("in-place");
        if (s === "in-place") inPlace++;
      }
    }
    // Trae's project .trae/mcp.json, Rovo Dev's ~/.rovodev/mcp.json and Devin Desktop's user
    // ~/.config/devin/config.json#hooks (Devin has no add command and no user hook folder).
    expect(inPlace).toBe(5);
  });
});

describe("containment", () => {
  it("refuses a target outside the config root, and a `..` spelling", () => {
    expect(() => assertContained(root, path.join(path.dirname(root), "elsewhere.json"))).toThrow(/outside-root/);
    expect(() => assertContained(root, `${root}/.trae/../../elsewhere.json`)).toThrow(SharedConfigError);
  });

  // Windows runners cannot create symlinks without developer mode.
  it.skipIf(process.platform === "win32")("refuses a path through a symlinked folder", () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "guild-outside-"));
    fs.symlinkSync(outside, path.join(root, "link"));
    expect(() => inPlaceJsonEdit({ configRoot: root, file: path.join(root, "link", "mcp.json"), edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }] })).toThrow(/outside-root/);
    expect(fs.readdirSync(outside)).toEqual([]);
    // A link that stays inside the root is refused too: no write goes through a symlink.
    fs.mkdirSync(path.join(root, "real"));
    fs.symlinkSync(path.join(root, "real"), path.join(root, "inner"));
    expect(() => inPlaceJsonEdit({ configRoot: root, file: path.join(root, "inner", "mcp.json"), edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }] })).toThrow(/physical-symlink/);
    expect(fs.readdirSync(path.join(root, "real"))).toEqual([]);
    fs.rmSync(outside, { recursive: true, force: true });
  });

  it.skipIf(process.platform === "win32")("refuses a symlinked file", () => {
    const real = path.join(root, "real.json");
    fs.writeFileSync(real, "{}\n");
    fs.symlinkSync(real, file);
    expect(() => inPlaceJsonEdit({ configRoot: root, file, edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }] })).toThrow(/symlink/);
    expect(fs.readFileSync(real, "utf8")).toBe("{}\n");
  });
});

describe("ownership and parse", () => {
  it("refuses a file that does not parse, and leaves it byte-identical", () => {
    fs.writeFileSync(file, "{ not json");
    expect(() => inPlaceJsonEdit({ configRoot: root, file, edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }] })).toThrow(/does not parse/);
    expect(fs.readFileSync(file, "utf8")).toBe("{ not json");
    expect(leftovers()).toEqual([]);
  });

  it("refuses a Guild key that Guild did not write", () => {
    fs.writeFileSync(file, JSON.stringify({ mcpServers: { "guild-memory": { command: "mine" } } }));
    expect(() => inPlaceJsonEdit({ configRoot: root, file, edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }] })).toThrow(/did not write/);
    expect(() =>
      inPlaceJsonEdit({ configRoot: root, file, edits: [{ keyPath: KEY, value: GUILD, ownedHash: valueHash({ command: "other" }) }] }),
    ).toThrow(/did not write/);
  });

  it("replaces its own key, keeps the user's keys, and leaves no backup or temp file", () => {
    fs.writeFileSync(file, JSON.stringify({ theme: "dark", mcpServers: { mine: { command: "x" } } }));
    const first = inPlaceJsonEdit({ configRoot: root, file, edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }] });
    expect(first.edits[0]).toMatchObject({ applied: true, before: undefined });
    const next = { ...GUILD, args: [...GUILD.args, "--v2"] };
    inPlaceJsonEdit({ configRoot: root, file, edits: [{ keyPath: KEY, value: next, ownedHash: valueHash(GUILD) }] });
    const doc = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(doc).toEqual({ theme: "dark", mcpServers: { mine: { command: "x" }, "guild-memory": next } });
    expect(leftovers()).toEqual([]);
  });

  it("removal takes Guild's key and leaves a user-edited one in place", () => {
    fs.writeFileSync(file, JSON.stringify({ mcpServers: { "guild-memory": GUILD, "guild-telemetry": { command: "edited" } } }));
    const r = inPlaceJsonEdit({
      configRoot: root,
      file,
      edits: [
        { keyPath: KEY, value: undefined, ownedHash: valueHash(GUILD) },
        { keyPath: ["mcpServers", "guild-telemetry"], value: undefined, ownedHash: valueHash({ command: "original" }) },
      ],
    });
    expect(r.edits.map((e) => e.applied)).toEqual([true, false]);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({ mcpServers: { "guild-telemetry": { command: "edited" } } });
  });

  it("a Guild-owned file is written, replaced only when its hash matches, never over a user file", () => {
    const owned = path.join(root, "hooks", "guild.json");
    const a = writeOwnedFile({ root, file: owned, content: "a\n", ownedHash: null });
    writeOwnedFile({ root, file: owned, content: "b\n", ownedHash: a.after });
    expect(fs.readFileSync(owned, "utf8")).toBe("b\n");
    fs.writeFileSync(owned, "user\n");
    expect(() => writeOwnedFile({ root, file: owned, content: "c\n", ownedHash: a.after })).toThrow(/not written by Guild/);
    expect(fs.readFileSync(owned, "utf8")).toBe("user\n");
  });
});

describe("writer lock", () => {
  it("waits on a live lock and then refuses", () => {
    fs.writeFileSync(file, "{}\n");
    const release = acquireLock(file);
    try {
      expect(() => acquireLock(file, 100)).toThrow(/held by running installer/);
    } finally {
      release();
    }
    expect(fs.existsSync(lockPath(file))).toBe(false);
  });

  it("reports a stale lock and never breaks it", () => {
    fs.writeFileSync(file, "{}\n");
    const dead = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
    const pid = Number(dead.stdout);
    fs.writeFileSync(lockPath(file), JSON.stringify({ pid, at: "then" }));
    expect(() => inPlaceJsonEdit({ configRoot: root, file, edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }] })).toThrow(/no longer running/);
    expect(JSON.parse(fs.readFileSync(lockPath(file), "utf8")).pid).toBe(pid);
    expect(fs.readFileSync(file, "utf8")).toBe("{}\n");
  });
});

describe("an editor racing the write", () => {
  it("an in-place editor's bytes are preserved: merged into the result and kept in a 0600 backup", () => {
    fs.writeFileSync(file, JSON.stringify({ mcpServers: { mine: { command: "x" } } }));
    const editor = JSON.stringify({ mcpServers: { mine: { command: "x" } }, editorKey: "typed during install" });
    const r = inPlaceJsonEdit({
      configRoot: root,
      file,
      edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }],
      hooks: {
        beforeRename: (f, attempt) => {
          // Write through the same inode, as an editor saving in place does.
          if (attempt === 1) fs.writeFileSync(f, editor);
        },
      },
    });
    const doc = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(doc.editorKey).toBe("typed during install");
    expect(doc.mcpServers["guild-memory"]).toEqual(GUILD);
    expect(doc.mcpServers.mine).toEqual({ command: "x" });
    expect(r.racedBackup).not.toBeNull();
    expect(fs.readFileSync(r.racedBackup!, "utf8")).toBe(editor);
    if (process.platform !== "win32") expect(fs.statSync(r.racedBackup!).mode & 0o777).toBe(0o600);
  });

  it("documented limit: an editor that replaces the file by rename in that window loses its version", () => {
    fs.writeFileSync(file, "{}\n");
    const r = inPlaceJsonEdit({
      configRoot: root,
      file,
      edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }],
      hooks: {
        beforeRename: (f) => {
          const tmp = `${f}.editor-tmp`;
          fs.writeFileSync(tmp, JSON.stringify({ editorKey: "lost" }));
          fs.renameSync(tmp, f);
        },
      },
    });
    const doc = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(doc.editorKey).toBeUndefined();
    expect(doc.mcpServers["guild-memory"]).toEqual(GUILD);
    expect(r.racedBackup).toBeNull();
  });

  it("an editor that changes the file before the backup link is re-read, not overwritten", () => {
    fs.writeFileSync(file, "{}\n");
    let wrote = false;
    const r = inPlaceJsonEdit({
      configRoot: root,
      file,
      edits: [{ keyPath: KEY, value: GUILD, ownedHash: null }],
      hooks: {
        beforeRename: (f, attempt) => {
          if (attempt === 1 && !wrote) {
            wrote = true;
            fs.writeFileSync(f, JSON.stringify({ a: 1 }));
          }
        },
      },
    });
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({ a: 1, mcpServers: { "guild-memory": GUILD } });
    expect(r.edits[0].applied).toBe(true);
  });
});
