/**
 * One host list. The host registry schema, the adapter lock and the installer
 * (the installer core's host table and the verify-installer expectations) must
 * name the same hosts: a host added to one and not the others fails here.
 */

import { describe, expect, it } from "bun:test";

import { HOST_IDS, HOST_REGISTRY_ROWS } from "../domains/config";
import { DOCUMENTED_HOSTS, INSTALLER_HOST_EXPECTATIONS, SLICE3_HOSTS } from "../../scripts/package/verify-installer";
import { INSTALLER_HOSTS, INSTALLER_HOST_IDS, REFUSED_SURFACES } from "../runtime/installer/hosts";
import { ADAPTER_LOCK, ADAPTER_MAPS } from "./maps";

const sorted = (xs: Iterable<string>): string[] => [...new Set(xs)].sort();
const ROWS = Object.values(HOST_REGISTRY_ROWS);
const REGISTRY = sorted(HOST_IDS);
const REFUSED = sorted(REFUSED_SURFACES);

/**
 * Installer identities that install into another registry host's surface. The
 * desktop app's Code tab reads the Claude Code CLI plugin registry, so it runs
 * on the claude-code-cli adapter and is not a registry host of its own.
 */
const SHARED_SURFACE: Readonly<Record<string, string>> = { "claude-code-desktop": "claude-code-cli" };
const adapterHost = (id: string): string => SHARED_SURFACE[id] ?? id;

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
  { name: "installer core INSTALLER_HOST_IDS", installable: INSTALLER_HOST_IDS.map(adapterHost), refused: REFUSED },
  { name: "verify-installer expectations", installable: INSTALLER_HOST_EXPECTATIONS.map((e) => adapterHost(e.host)), refused: REFUSED },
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

  it("Kiro, Qoder and Trae are the documented installer hosts, each on its own adapter with no hooks registered", () => {
    expect(sorted(DOCUMENTED_HOSTS)).toEqual(sorted(["kiro", "qoder", "trae"]));
    for (const host of DOCUMENTED_HOSTS) {
      const row = ROWS.find((r) => r.host_id === host)!;
      // Its own adapter map; a file surface still takes the AGENTS.md package at runtime.
      expect(row.family).not.toBe("agents");
      expect(row.adapter_binding).toBe(row.surface_kind === "file" ? "agents-file" : "self");
      expect(ADAPTER_MAPS[row.family]!.register).toBe("none");
      expect(ADAPTER_LOCK.families[row.family]!.evidence.every((e) => e.level !== "verified")).toBe(true);
    }
  });

  it("the eight hosts added in 3.4.0 are in the registry, the lock and the installer, each on its own adapter and package", () => {
    expect(sorted(SLICE3_HOSTS)).toEqual(sorted(["gemini-cli", "devin-desktop", "factory-droid", "qwen-code", "cline", "amp", "goose", "aider"]));
    for (const host of SLICE3_HOSTS) {
      const row = ROWS.find((r) => r.host_id === host)!;
      expect(row.family).not.toBe("agents");
      expect(ADAPTER_LOCK.families[row.family]!.host_ids).toContain(host);
      expect(INSTALLER_HOST_IDS).toContain(host);
      expect(INSTALLER_HOST_EXPECTATIONS.map((e) => e.host)).toContain(host);
      // Aider has no hooks; every other host registers Guild's hooks through its own mechanism.
      expect(ADAPTER_MAPS[row.family]!.register === "none").toBe(host === "aider");
      const dist = INSTALLER_HOSTS.find((h) => h.id === host)!.distDir;
      expect(host === "aider" ? dist === "agents" : ADAPTER_MAPS[row.family]!.package_trees.includes(dist)).toBe(true);
    }
  });

  it("the shared-surface installer identities install from the host they share", () => {
    for (const [id, host] of Object.entries(SHARED_SURFACE)) {
      expect(INSTALLER_HOST_IDS).toContain(id);
      expect(INSTALLER_HOSTS.find((h) => h.id === id)!.distDir).toBe(INSTALLER_HOSTS.find((h) => h.id === host)!.distDir);
    }
  });

  it("every documented and 3.4.0 CLI host is detected by its registry binary", () => {
    for (const host of [...DOCUMENTED_HOSTS, ...SLICE3_HOSTS]) {
      const bin = ROWS.find((r) => r.host_id === host)!.detection.bin;
      if (bin === null) continue;
      expect(INSTALLER_HOSTS.find((h) => h.id === host)!.detect.binaries).toContain(bin);
    }
  });
});
