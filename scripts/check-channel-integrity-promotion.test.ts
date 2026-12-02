/**
 * scripts/check-channel-integrity-promotion.test.ts
 *
 * Guards the `promotion` mode of `scripts/check-channel-integrity.ts`: the
 * direct `next -> main` invariant `branch-policy.yml` enforces on every PR into
 * `main`. A release promotes when the head is exact `next`, carries a bare
 * X.Y.Z strictly newer than stable, and the generated marketplace manifest
 * agrees. Tests and build are separate required workflows.
 */
import { describe, it, expect } from "bun:test";
import { checkStablePromotion, type PromotionGitOps } from "./check-channel-integrity";

const MANIFEST_PATH = ".claude-plugin/plugin.json";
const MARKETPLACE_PATH = ".claude-plugin/marketplace.json";
const HEAD_SHA = "1234567890abcdef1234567890abcdef12345678";
const STABLE_SHA = "abcdef1234567890abcdef1234567890abcdef12";

interface FakeRepo {
  refs: Record<string, string>;
  files: Map<string, Buffer>;
}

function fakeGit(repo: FakeRepo): PromotionGitOps {
  return {
    resolveCommit: (ref) => repo.refs[ref] ?? null,
    showBytes: (ref, filePath) => repo.files.get(`${ref}:${filePath}`) ?? null,
    isAncestor: () => false,
    changedPaths: () => [],
  };
}

function repo(opts: { version?: string; marketplaceVersion?: string; stableVersion?: string } = {}): FakeRepo {
  const version = opts.version ?? "2.2.0";
  const files = new Map<string, Buffer>();
  files.set(`${HEAD_SHA}:${MANIFEST_PATH}`, Buffer.from(JSON.stringify({ name: "guild", version })));
  files.set(
    `${HEAD_SHA}:${MARKETPLACE_PATH}`,
    Buffer.from(
      JSON.stringify({ name: "guild", plugins: [{ name: "guild", version: opts.marketplaceVersion ?? version }] })
    )
  );
  files.set(
    `${STABLE_SHA}:${MANIFEST_PATH}`,
    Buffer.from(JSON.stringify({ name: "guild", version: opts.stableVersion ?? "2.1.0" }))
  );
  return { refs: { HEAD: HEAD_SHA, "origin/main": STABLE_SHA }, files };
}

function check(r: FakeRepo, sourceBranch = "next") {
  return checkStablePromotion({ sourceBranch, headRef: "HEAD", stableRef: "origin/main" }, fakeGit(r));
}

describe("checkStablePromotion", () => {
  it("promotes a bare release that advances stable with consistent manifests", () => {
    const result = check(repo());
    expect(result.ok).toBe(true);
    expect(result.code).toBe("promotable");
  });

  it("needs no release evidence files", () => {
    const r = repo();
    expect([...r.files.keys()].some((k) => k.includes(".guild/artifacts/release/"))).toBe(false);
    expect(check(r).ok).toBe(true);
  });

  it("refuses every source branch except exact next", () => {
    expect(check(repo(), "release/v2.2.0").code).toBe("source_branch_not_next");
  });

  it("refuses an unresolvable head", () => {
    const r = repo();
    delete r.refs.HEAD;
    expect(check(r).code).toBe("head_unresolvable");
  });

  it("refuses a missing manifest at head", () => {
    const r = repo();
    r.files.delete(`${HEAD_SHA}:${MANIFEST_PATH}`);
    expect(check(r).code).toBe("manifest_missing");
  });

  it.each(["2.2.0-beta.20", "2.2.0-rc.1", "v2.2.0"])("refuses a non-bare head version: %s", (version) => {
    expect(check(repo({ version })).code).toBe("manifest_version_not_release");
  });

  it.each(["2.1.0", "2.0.9"])("refuses a version that does not advance stable %s", (version) => {
    expect(check(repo({ version, stableVersion: "2.1.0" })).code).toBe("stable_version_not_advanced");
  });

  it("refuses an unresolvable stable ref", () => {
    const r = repo();
    delete r.refs["origin/main"];
    expect(check(r).code).toBe("stable_ref_unresolvable");
  });

  it("refuses generated-marketplace drift from the canonical version field", () => {
    expect(check(repo({ marketplaceVersion: "2.1.0" })).code).toBe("marketplace_version_drift");
  });
});
