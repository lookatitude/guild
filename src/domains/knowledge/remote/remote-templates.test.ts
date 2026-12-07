/**
 * Remote stores: the self-host container definition, the publish workflow
 * template that serializes publishers, and the CI job that runs the team-store
 * tests against containers of the same images.
 */

import { describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

import * as yaml from "js-yaml";

const ROOT = path.join(import.meta.dir, "..", "..", "..", "..");
const load = (rel: string): Record<string, any> => yaml.load(fs.readFileSync(path.join(ROOT, rel), "utf8")) as Record<string, any>;

describe("team store definitions", () => {
  const compose = load("templates/remote-store/compose.yaml");
  const ci = load(".github/workflows/compile-gates.yml");
  const publish = load("templates/remote-store/publish-workflow.yml");

  it("the self-host container definition runs pgvector and qdrant with a read-only qdrant key", () => {
    expect(compose["services"]["pgvector"]["image"]).toBe("pgvector/pgvector:pg17");
    expect(compose["services"]["qdrant"]["image"]).toBe("qdrant/qdrant:v1.15.1");
    expect(Object.keys(compose["services"]["qdrant"]["environment"])).toEqual(expect.arrayContaining(["QDRANT__SERVICE__API_KEY", "QDRANT__SERVICE__READ_ONLY_API_KEY"]));
    expect(compose["services"]["pgvector"]["volumes"]).toHaveLength(1);
  });

  it("CI runs the team-store tests against containers of the same images and fails when one is missing", () => {
    const job = ci["jobs"]["team-store"];
    expect(job["services"]["pgvector"]["image"]).toBe(compose["services"]["pgvector"]["image"]);
    expect(job["services"]["qdrant"]["image"]).toBe(compose["services"]["qdrant"]["image"]);
    const run = job["steps"].find((s: Record<string, unknown>) => String(s["run"] ?? "").includes("remote-stores.test.ts"));
    expect(run["env"]["GUILD_REQUIRE_TEAM_STORES"]).toBe("1");
    // The TLS pgvector instance: started by the suite with a generated certificate.
    expect(run["env"]["GUILD_TEST_PGVECTOR_TLS"]).toBe("docker");
    expect(String(run["run"])).toContain("remote-pg-tls.test.ts");
    expect(job["steps"].some((s: Record<string, unknown>) => String(s["run"] ?? "").includes(`docker pull -q ${compose["services"]["pgvector"]["image"]}`))).toBe(true);
    expect(String(run["env"]["GUILD_TEST_PGVECTOR_URL"]).startsWith("postgres://")).toBe(true);
    expect(String(run["env"]["GUILD_TEST_QDRANT_URL"]).startsWith("http://")).toBe(true);
  });

  it("the publish workflow runs one job per repo at a time on the default branch with full history", () => {
    expect(publish["concurrency"]["group"]).toContain("${{ github.repository }}");
    expect(publish["concurrency"]["cancel-in-progress"]).toBe(false);
    expect(publish["on"]["push"]["branches"]).toEqual(["main"]);
    const steps = publish["jobs"]["publish"]["steps"] as Array<Record<string, any>>;
    expect(steps.find((s) => String(s["uses"] ?? "").startsWith("actions/checkout"))!["with"]["fetch-depth"]).toBe(0);
    expect(steps.some((s) => String(s["run"] ?? "").startsWith("guild knowledge publish"))).toBe(true);
  });
});
