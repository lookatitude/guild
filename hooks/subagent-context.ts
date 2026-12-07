#!/usr/bin/env -S npx tsx
/**
 * hooks/subagent-context.ts
 *
 * Event:   SubagentStart
 * Purpose: Deliver a lane's context to the worker the host is starting. A
 *          component step that dispatches a lane stages its context bundle
 *          under the run (`runs/<id>/deliveries/`, keyed by agent type); the
 *          first worker of that type to start takes it, exactly once.
 * Stdin:   JSON — the host's SubagentStart payload (`agent_type`, `cwd`).
 * Stdout:  The additionalContext envelope when a delivery is staged for this
 *          agent type; otherwise nothing.
 * Exit:    Always 0 — a missing context never blocks a worker from starting.
 */

import { defineHook, hookExit, kernelStdin } from "../src/runtime/hooks/hook-io.js";
import { resolveGuildRoot } from "../src/domains/state/index.js";
import { buildAdditionalContextEnvelope } from "../src/runtime/hooks/reanchor.js";
import { takeLaneDelivery } from "../src/domains/lifecycle";

async function readStdin(): Promise<string> {
  const fromKernel = kernelStdin();
  if (fromKernel !== null) return fromKernel;
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    process.stdin.on("data", (c: Buffer) => chunks.push(c));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    process.stdin.on("error", () => resolve(""));
  });
}

export async function main(): Promise<void> {
  let payload: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse((await readStdin()).trim() || "null");
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return;
    payload = parsed as Record<string, unknown>;
  } catch {
    return;
  }
  const agent = typeof payload["agent_type"] === "string" ? payload["agent_type"] : "";
  if (!agent) return;
  const cwd = process.env["GUILD_CWD"] ?? (typeof payload["cwd"] === "string" ? payload["cwd"] : process.cwd());
  const delivery = takeLaneDelivery(resolveGuildRoot(cwd), agent);
  if (delivery === null) return;
  process.stdout.write(buildAdditionalContextEnvelope("SubagentStart", delivery.text));
}

export const hook = defineHook({
  name: "subagent-context",
  main,
  fatal: (err: unknown) => {
    process.stderr.write(`[subagent-context] FATAL: ${err instanceof Error ? err.message : String(err)}\n`);
    hookExit(0);
  },
});
