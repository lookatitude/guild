import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import {
  adapterDigest,
  adapterEvidenceProblems,
  canonicalJson,
  deliveryVerdict,
  effectiveLevel,
  pairLevel,
  versionInRange,
} from "./host-evidence";
import { ADAPTER_LOCK, ADAPTER_LOCK_SCHEMA, ADAPTER_MAPS, ADAPTER_MAP_SCHEMA, type PairEvidence } from "./maps";

const PLUGIN_ROOT = path.join(__dirname, "..", "..", "..");

const verified = (over: Partial<PairEvidence> = {}): PairEvidence => ({
  host_id: "codex-cli",
  pair: "PreToolUse:deny",
  level: "verified",
  proof: "p",
  host_version_range: ">=0.172.0 <0.173.0",
  surface: "cli",
  platform: "darwin-arm64",
  adapter_digest: "sha256:aa",
  ...over,
});

describe("adapter map v2 and lock v2", () => {
  test("the lock and every map are v2, and the self-check finds nothing", () => {
    expect(ADAPTER_LOCK.schema_version).toBe(ADAPTER_LOCK_SCHEMA);
    expect(ADAPTER_LOCK.revision).toBe(2);
    for (const map of Object.values(ADAPTER_MAPS)) expect(map.schema_version).toBe(ADAPTER_MAP_SCHEMA);
    expect(adapterEvidenceProblems()).toEqual([]);
  });

  test("every map states events, decode, encode and how Guild registers", () => {
    for (const [family, map] of Object.entries(ADAPTER_MAPS)) {
      expect(Object.keys(map.events).length, family).toBeGreaterThan(0);
      expect(Object.keys(map.decode).sort(), family).toEqual(["agent_id", "call_id", "cwd", "input", "result", "session_key", "tool"]);
      expect(["plugin-manifest", "json-hooks-file", "module-shim", "none"]).toContain(map.register);
      expect(typeof map.encode).toBe("object");
    }
  });

  test("the digest is taken over canonical JSON, so key order does not change it", () => {
    expect(canonicalJson({ b: 1, a: [{ d: 2, c: null }] })).toBe('{"a":[{"c":null,"d":2}],"b":1}');
    const map = ADAPTER_MAPS["codex"]!;
    const reordered = Object.fromEntries(Object.entries(map).reverse()) as unknown as typeof map;
    expect(adapterDigest(reordered)).toBe(adapterDigest(map));
    expect(adapterDigest({ ...map, codec: { id: "codex", revision: 2 } })).not.toBe(adapterDigest(map));
  });
});

describe("a verified proof is bound to host version, platform and adapter digest", () => {
  test("version ranges", () => {
    expect(versionInRange("0.172.0", "0.172.0")).toBe(true);
    expect(versionInRange("0.172.3", ">=0.172.0 <0.173.0")).toBe(true);
    expect(versionInRange("0.173.0", ">=0.172.0 <0.173.0")).toBe(false);
    expect(versionInRange("1.2", "1.2.0")).toBe(false);
    expect(versionInRange("1.2.0", "latest")).toBe(false);
  });

  test("any mismatch drops the pair to documented; a match keeps it verified", () => {
    const e = verified();
    expect(effectiveLevel(e, { host_version: "0.172.1", platform: "darwin-arm64", adapter_digest: "sha256:aa" })).toBe("verified");
    expect(effectiveLevel(e, { host_version: "0.180.0" })).toBe("documented");
    expect(effectiveLevel(e, { platform: "linux-x64" })).toBe("documented");
    expect(effectiveLevel(e, { adapter_digest: "sha256:bb" })).toBe("documented");
    expect(effectiveLevel(undefined)).toBe("declared");
    expect(effectiveLevel(verified({ level: "documented" }), {})).toBe("documented");
  });

  test("every verified pair in the lock is bound to the digest of the map in this build", () => {
    for (const [family, entry] of Object.entries(ADAPTER_LOCK.families)) {
      const digest = adapterDigest(ADAPTER_MAPS[family]!);
      for (const e of entry.evidence.filter((x) => x.level === "verified")) {
        expect(e.adapter_digest, `${family}/${e.pair}`).toBe(digest);
        expect(e.host_version_range).not.toBeNull();
        expect(e.platform).not.toBeNull();
      }
    }
  });

  test("the proof file a verified pair names exists, and its host version satisfies the bound range", () => {
    for (const entry of Object.values(ADAPTER_LOCK.families)) {
      for (const e of entry.evidence.filter((x) => x.level === "verified" && x.proof.startsWith("evidence/host-proofs/"))) {
        const file = path.join(PLUGIN_ROOT, /^evidence\/host-proofs\/[^\s:]+\.json/.exec(e.proof)![0]);
        const proof = JSON.parse(fs.readFileSync(file, "utf8")) as { schema_version: string; host_id: string; host_version: string; platform: string };
        expect(proof.schema_version).toBe("guild.host_proof.v1");
        expect(proof.host_id).toBe(e.host_id);
        expect(versionInRange(proof.host_version, e.host_version_range!)).toBe(true);
        expect(proof.platform).toBe(e.platform!);
      }
    }
  });
});

describe("Codex CLI evidence (live proof on 0.172.0)", () => {
  const proof = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, "evidence/host-proofs/codex/2026-12-04-darwin-arm64.json"), "utf8")) as {
    adapter_digest: string;
    pairs: Array<{ pair: string; level: string }>;
  };

  test("the lock marks verified exactly the pairs the proof observed", () => {
    const observed = proof.pairs.filter((p) => p.level === "verified").map((p) => p.pair).sort();
    const locked = ADAPTER_LOCK.families["codex"]!.evidence.filter((e) => e.host_id === "codex-cli" && e.level === "verified").map((e) => e.pair).sort();
    expect(locked).toEqual(observed);
    expect(proof.adapter_digest).toBe(adapterDigest(ADAPTER_MAPS["codex"]!));
  });

  test("the hooks rung is native and verified only because PreToolUse:deny is verified", () => {
    const hooks = (ADAPTER_LOCK.families["codex"]!.rungs as Record<string, { rung: string; evidence: string; verified_by: string }>)["hooks"]!;
    expect(hooks.rung).toBe("native");
    expect(hooks.evidence).toBe("verified");
    expect(hooks.verified_by).toContain("evidence/host-proofs/codex/");
    expect(pairLevel("codex-cli", "PreToolUse:deny")).toBe("verified");
    expect(pairLevel("codex-cli", "PreToolUse:deny", { host_version: "0.180.0" })).toBe("documented");
  });

  test("an answer using an unobserved pair is not delivered", () => {
    expect(deliveryVerdict("codex-cli", ["PreToolUse:deny"]).deliver).toBe(true);
    expect(deliveryVerdict("codex-cli", ["PreToolUse:deny", "PostToolUse:context"])).toEqual({
      deliver: false,
      levels: { "PreToolUse:deny": "verified", "PostToolUse:context": "documented" },
    });
    expect(deliveryVerdict("codex-app", ["PreToolUse:deny"]).deliver).toBe(false);
  });
});

describe("Copilot evidence migrated to v2", () => {
  test("its verified pairs keep their 1.0.120 darwin-arm64 binding and its hooks rung stays verified", () => {
    const entry = ADAPTER_LOCK.families["copilot"]!;
    const v = entry.evidence.filter((e) => e.level === "verified");
    expect(v.map((e) => e.pair).sort()).toEqual(["PostToolUse:observe", "PreToolUse:deny", "SessionStart:observe", "Stop:observe", "UserPromptSubmit:observe"]);
    for (const e of v) {
      expect(versionInRange("1.0.120", e.host_version_range!)).toBe(true);
      expect(e.platform).toBe("darwin-arm64");
    }
    expect((entry.rungs as Record<string, { evidence: string }>)["hooks"]!.evidence).toBe("verified");
  });
});

describe("the hosts added in 3.4.0 without a live proof claim nothing verified", () => {
  test("Kiro, Qoder, Trae, Devin Desktop, Factory Droid, Amp and Aider have no verified pair or rung", () => {
    for (const family of ["kiro", "qoder", "trae", "devin", "factory", "amp", "aider"]) {
      const entry = ADAPTER_LOCK.families[family]!;
      expect(entry.evidence.some((e) => e.level === "verified"), family).toBe(false);
      for (const rung of Object.values(entry.rungs as Record<string, { evidence: string }>)) expect(rung.evidence).not.toBe("verified");
    }
  });

  test("each registers at the level its docs support: hooks where the host has them, none for Aider, Kiro, Qoder and Trae", () => {
    expect(Object.fromEntries(["kiro", "qoder", "trae", "aider", "gemini", "qwen", "factory", "devin", "goose", "cline", "amp"].map((f) => [f, ADAPTER_MAPS[f]!.register]))).toEqual({
      kiro: "none",
      qoder: "none",
      trae: "none",
      aider: "none",
      gemini: "plugin-manifest",
      qwen: "plugin-manifest",
      factory: "plugin-manifest",
      devin: "json-hooks-file",
      goose: "json-hooks-file",
      cline: "module-shim",
      amp: "module-shim",
    });
    for (const e of [...ADAPTER_LOCK.families["devin"]!.evidence, ...ADAPTER_LOCK.families["factory"]!.evidence, ...ADAPTER_LOCK.families["amp"]!.evidence]) {
      expect(e.proof, e.pair).toMatch(/^https:\/\/|^Guild /);
    }
  });
});

describe("Gemini CLI, Qwen Code, Goose and Cline evidence (live proofs, 2026-12-05)", () => {
  const cases = [
    ["gemini", "gemini-cli", "evidence/host-proofs/gemini-cli/2026-12-05-darwin-arm64.json", "native", "0.71.1"],
    ["qwen", "qwen-code", "evidence/host-proofs/qwen-code/2026-12-05-darwin-arm64.json", "native", "0.29.4"],
    ["goose", "goose", "evidence/host-proofs/goose/2026-12-05-darwin-arm64.json", "native", "1.62.0"],
    ["cline", "cline", "evidence/host-proofs/cline/2026-12-05-darwin-arm64.json", "wrapped", "3.0.76"],
  ] as const;

  test("the lock marks verified exactly the pairs each proof observed, bound to the map's digest", () => {
    for (const [family, hostId, file] of cases) {
      const proof = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, file), "utf8")) as { adapter_digest: string; pairs: Array<{ pair: string; level: string }> };
      const observed = proof.pairs.filter((p) => p.level === "verified").map((p) => p.pair).sort();
      const locked = ADAPTER_LOCK.families[family]!.evidence.filter((e) => e.host_id === hostId && e.level === "verified").map((e) => e.pair).sort();
      expect(locked, family).toEqual(observed);
      expect(observed, family).toContain("PreToolUse:deny");
      expect(proof.adapter_digest, family).toBe(adapterDigest(ADAPTER_MAPS[family]!));
    }
  });

  test("each hooks rung is verified because PreToolUse:deny is; another version or platform drops it to documented", () => {
    for (const [family, hostId, file, rung, version] of cases) {
      const hooks = (ADAPTER_LOCK.families[family]!.rungs as Record<string, { rung: string; evidence: string; verified_by: string }>)["hooks"]!;
      expect([family, hooks.rung, hooks.evidence]).toEqual([family, rung, "verified"]);
      expect(hooks.verified_by).toContain(file);
      expect(pairLevel(hostId, "PreToolUse:deny", { host_version: version })).toBe("verified");
      expect(pairLevel(hostId, "PreToolUse:deny", { platform: "linux-x64" })).toBe("documented");
    }
  });

  test("Goose shows hook text without giving it to the model, so its context pairs are not claimed", () => {
    expect(deliveryVerdict("goose", ["SessionStart:context"]).deliver).toBe(false);
    expect(deliveryVerdict("gemini-cli", ["SessionStart:context"]).deliver).toBe(true);
    expect(deliveryVerdict("cline", ["UserPromptSubmit:context"]).deliver).toBe(false);
  });
});

describe("Antigravity evidence (live proof on agy 1.0.8)", () => {
  const proof = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, "evidence/host-proofs/antigravity/2026-12-04-darwin-arm64.json"), "utf8")) as {
    adapter_digest: string;
    pairs: Array<{ pair: string; level: string }>;
  };

  test("the lock marks verified exactly the pairs the proof observed, bound to this map's digest", () => {
    const observed = proof.pairs.filter((p) => p.level === "verified").map((p) => p.pair).sort();
    const locked = ADAPTER_LOCK.families["antigravity"]!.evidence.filter((e) => e.level === "verified").map((e) => e.pair).sort();
    expect(locked).toEqual(observed);
    expect(proof.adapter_digest).toBe(adapterDigest(ADAPTER_MAPS["antigravity"]!));
    const documented = ADAPTER_LOCK.families["antigravity"]!.evidence.filter((e) => e.level === "documented").map((e) => e.pair).sort();
    expect(documented).toEqual(proof.pairs.filter((p) => p.level === "documented").map((p) => p.pair).sort());
  });

  test("the hooks rung is verified because PreToolUse:deny is; an unobserved pair is withheld", () => {
    const hooks = (ADAPTER_LOCK.families["antigravity"]!.rungs as Record<string, { rung: string; evidence: string; verified_by: string }>)["hooks"]!;
    expect(hooks.evidence).toBe("verified");
    expect(hooks.verified_by).toContain("evidence/host-proofs/antigravity/");
    expect(pairLevel("antigravity-cli", "PreToolUse:deny")).toBe("verified");
    expect(pairLevel("antigravity-cli", "PreToolUse:deny", { host_version: "1.0.9" })).toBe("documented");
    expect(pairLevel("antigravity-cli", "PreToolUse:deny", { platform: "linux-x64" })).toBe("documented");
    expect(deliveryVerdict("antigravity-cli", ["SessionStart:context"]).deliver).toBe(true);
    expect(deliveryVerdict("antigravity-cli", ["PreToolUse:ask"]).deliver).toBe(false);
  });
});

describe("Kiro, Trae and Rovo Dev stay documented", () => {
  test("Kiro and Trae carry documented pairs with a vendor-docs proof; Rovo Dev maps no hook event", () => {
    for (const [family, doc] of [["kiro", "kiro.dev/docs/hooks"], ["trae", "docs.trae.cn/ide_hook-configuration-reference"]] as const) {
      const evidence = ADAPTER_LOCK.families[family]!.evidence;
      expect(evidence.length, family).toBeGreaterThan(0);
      for (const e of evidence) {
        expect(e.level).toBe("documented");
        expect(e.proof).toContain(doc);
      }
    }
    expect(Object.values(ADAPTER_MAPS["rovo"]!.events).every((e) => e === null)).toBe(true);
    expect(ADAPTER_LOCK.families["rovo"]!.evidence).toEqual([]);
  });
});
