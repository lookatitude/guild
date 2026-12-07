/**
 * Start a real, marked run in a fixture root through the run lifecycle, so the
 * run view sees it as an active open run.
 */
import * as crypto from "node:crypto";
import * as path from "node:path";

import { createRealEnv, createRunLifecycle } from "../../src/domains/lifecycle";

export interface StartedRun {
  readonly runId: string;
  readonly bindingRef: string;
  readonly runDir: string;
}

export function startFixtureRun(root: string, opts: { label?: string; run_class?: "full" | "lightweight" } = {}): StartedRun {
  const runId = `run-20261205-000000-${opts.label ?? "fx"}-${crypto.randomBytes(4).toString("hex")}`;
  const bindingRef = `rb-${crypto.randomBytes(16).toString("hex")}`;
  const env = createRealEnv(root, ((requested: string) => ({ requested, resolved: "unknown" })) as never);
  createRunLifecycle({ ...env, reservedStart: { run_id: runId, binding_ref: bindingRef } }).startRun({
    command: "/guild:build", arguments: {}, cwd: root, root, target_kind: "existing_guild_project",
    workspace: { is_workspace: false, root }, project: "fx", host_requested: "auto", model_tier_policy: "n/a",
    ignore_policy: "n/a", scan_policy: "n/a", initiative: null, run_class: opts.run_class ?? "full",
  });
  return { runId, bindingRef, runDir: path.join(root, ".guild", "runs", runId) };
}
