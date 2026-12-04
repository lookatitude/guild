/**
 * One host list. The host registry schema, the adapter lock and the installer
 * (install.sh host dispatch and the verify-installer expectations) must name
 * the same hosts: a host added to one and not the others fails here.
 */

import { describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import { HOST_IDS, HOST_REGISTRY_ROWS } from "../domains/config";
import { DOCUMENTED_HOSTS, INSTALLER_FAKE_HOST_BINARIES, INSTALLER_HOST_EXPECTATIONS } from "../domains/distribution";
import { ADAPTER_LOCK, ADAPTER_MAPS } from "./maps";

const INSTALL_SH = fs.readFileSync(path.join(__dirname, "..", "..", "install.sh"), "utf8");

/** The body of one shell function in install.sh. */
function shellFunction(name: string): string {
  const start = INSTALL_SH.indexOf(`\n${name}() {`);
  if (start < 0) throw new Error(`install.sh has no ${name}()`);
  const end = INSTALL_SH.indexOf("\n}\n", start);
  return INSTALL_SH.slice(start, end);
}

/** Host ids a `case` arm names, before its `)`. */
function caseArmIds(body: string): string[] {
  const ids: string[] = [];
  for (const line of body.split("\n")) {
    const m = /^\s*([a-z][a-z0-9|-]*)\)/.exec(line);
    if (m) ids.push(...m[1]!.split("|"));
  }
  return ids;
}

const sorted = (xs: Iterable<string>): string[] => [...new Set(xs)].sort();
const ROWS = Object.values(HOST_REGISTRY_ROWS);
const REGISTRY = sorted(HOST_IDS);
const REFUSED = sorted(caseArmIds(shellFunction("is_refuse_host")));

/**
 * Every installer host list, each as installable and refused ids. Each one must
 * cover the registry exactly; an installer that keeps its own host table adds
 * an entry here.
 */
interface InstallerHostList {
  name: string;
  installable: readonly string[];
  refused: readonly string[];
}

const INSTALLER_HOST_LISTS: readonly InstallerHostList[] = [
  {
    // normalize_host resolves user tokens; refused surfaces pass through by name.
    name: "install.sh normalize_host",
    installable: [...shellFunction("normalize_host").matchAll(/printf '([a-z0-9-]+)'/g)].map((m) => m[1]!).filter((h) => !REFUSED.includes(h)),
    refused: caseArmIds(shellFunction("normalize_host")).filter((id) => REFUSED.includes(id)),
  },
  { name: "install.sh dispatch_host", installable: caseArmIds(shellFunction("dispatch_host")), refused: REFUSED },
  { name: "verify-installer expectations", installable: INSTALLER_HOST_EXPECTATIONS.map((e) => e.host), refused: REFUSED },
];

describe("host membership: registry, adapter lock and installer name the same hosts", () => {
  it("the adapter lock's families cover exactly the registry hosts, each once", () => {
    const lockHosts = Object.values(ADAPTER_LOCK.families).flatMap((f) => f.host_ids);
    expect(lockHosts.length).toBe(new Set(lockHosts).size);
    expect(sorted(lockHosts)).toEqual(REGISTRY);
  });

  it("every registry row sits in the lock family its row names, and that family has a map", () => {
    expect(sorted(ROWS.map((r) => r.host_id))).toEqual(REGISTRY);
    for (const row of ROWS) {
      expect(ADAPTER_LOCK.families[row.family]?.host_ids).toContain(row.host_id);
      expect(ADAPTER_MAPS[row.family]?.host_ids).toContain(row.host_id);
    }
  });

  for (const source of INSTALLER_HOST_LISTS) {
    it(`${source.name}: installable plus refused hosts are exactly the registry hosts`, () => {
      expect(source.installable.some((h) => source.refused.includes(h))).toBe(false);
      expect(sorted([...source.installable, ...source.refused])).toEqual(REGISTRY);
    });
  }

  it("every installer host list refuses the same surfaces", () => {
    for (const source of INSTALLER_HOST_LISTS) expect(sorted(source.refused)).toEqual(REFUSED);
  });

  it("the eight 3.4.0 hosts plus Kiro, Qoder and Trae are the documented installer hosts, each on its own adapter", () => {
    expect(sorted(DOCUMENTED_HOSTS)).toEqual(
      sorted(["kiro", "qoder", "trae", "gemini-cli", "devin-desktop", "factory-droid", "qwen-code", "cline", "amp", "goose", "aider"]),
    );
    for (const host of DOCUMENTED_HOSTS) {
      const row = ROWS.find((r) => r.host_id === host)!;
      // Its own adapter map; a file surface still takes the AGENTS.md package at runtime.
      expect(row.family).not.toBe("agents");
      expect(row.adapter_binding).toBe(row.surface_kind === "file" ? "agents-file" : "self");
      expect(ADAPTER_MAPS[row.family]!.register).toBe("none");
      const lock = ADAPTER_LOCK.families[row.family]!;
      expect(lock.evidence.every((e) => e.level !== "verified")).toBe(true);
    }
  });

  it("every registry detection bin is probed by install.sh and faked by the installer fixture rail", () => {
    for (const row of ROWS) {
      const bin = row.detection.bin;
      if (bin === null) continue;
      expect(INSTALL_SH).toContain(`command -v ${bin} `);
      expect(INSTALLER_FAKE_HOST_BINARIES as readonly string[]).toContain(bin);
    }
  });
});
