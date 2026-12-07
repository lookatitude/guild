#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/guild-gate.ts — `guild gate inputs <gate>`.
 *
 *   guild gate inputs <review|verify-done|product.qa> [--slug <plan-slug>] --session <token>
 *
 * Run by the skill that decides a gate, before it evaluates: writes the input
 * manifest for that gate instance into the session's run (the digest of every
 * input the gate's row declares, absent optional inputs recorded as absent,
 * and the current routing checkpoint) and prints the line the report must
 * carry: `Gate inputs: sha256:<hex>`. It only reads the inputs.
 *
 * Authority: the session token. The guild entry verifies it and hands this
 * command the run as GUILD_RUN_ID / GUILD_RUN_BINDING_REF / GUILD_RUN_ROOT.
 * Output is one JSON line.
 */

import {
  GATE_INPUT_ROWS,
  buildGateManifest,
  currentRoutingSeq,
  withRunWrite,
  writeGateManifest,
} from "../../domains/lifecycle";

export interface GateRunAuthority {
  readonly root: string;
  readonly run_id: string;
  readonly binding_ref: string;
}

export interface GateCmdResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

const USAGE = "usage: guild gate inputs <review|verify-done|product.qa> [--slug <plan-slug>] --session <token>\n";

function flag(argv: readonly string[], name: string): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === `--${name}`) return argv[i + 1];
    if (a.startsWith(`--${name}=`)) return a.slice(name.length + 3);
  }
  return undefined;
}

/** Write the gate's input manifest into the run and return its citation line. */
export function runGateCommand(argv: readonly string[], auth: GateRunAuthority | null): GateCmdResult {
  const [verb, gate] = argv;
  if (verb !== "inputs" || gate === undefined || gate.startsWith("--")) return { code: 2, stdout: "", stderr: USAGE };
  if (!Object.prototype.hasOwnProperty.call(GATE_INPUT_ROWS, gate)) {
    return { code: 2, stdout: "", stderr: `guild gate: ${gate} has no input manifest (one of ${Object.keys(GATE_INPUT_ROWS).join(", ")})\n` };
  }
  if (auth === null) return { code: 1, stdout: "", stderr: "guild gate: refused: needs the session's run (pass --session <token>)\n" };
  const slug = flag(argv, "slug");
  try {
    const written = withRunWrite(auth, (runDir) => {
      const manifest = buildGateManifest(auth.root, auth.run_id, gate, {
        ...(slug !== undefined ? { slug } : {}),
        checkpoint: currentRoutingSeq(runDir),
      });
      return { manifest, ...writeGateManifest(runDir, manifest) };
    });
    const withheld = written.manifest.inputs.filter((i) => i.withheld === true).map((i) => i.ref);
    return {
      code: 0,
      stdout: JSON.stringify({
        gate,
        run_id: auth.run_id,
        manifest: written.digest,
        cite: `Gate inputs: ${written.digest}`,
        checkpoint: written.manifest.checkpoint.routing_seq,
        inputs: written.manifest.inputs.length,
        withheld,
      }) + "\n",
      stderr: "",
    };
  } catch (err) {
    return { code: 1, stdout: "", stderr: `guild gate: refused: ${err instanceof Error ? err.message : String(err)}\n` };
  }
}

/** The run the guild entry admitted, from its hand-off variables. */
function authorityFromEnv(env: NodeJS.ProcessEnv): GateRunAuthority | null {
  const run_id = env["GUILD_RUN_ID"];
  const binding_ref = env["GUILD_RUN_BINDING_REF"];
  const root = env["GUILD_RUN_ROOT"];
  return run_id && binding_ref && root ? { root, run_id, binding_ref } : null;
}

if (require.main === module) {
  const r = runGateCommand(process.argv.slice(2), authorityFromEnv(process.env));
  process.stdout.write(r.stdout);
  process.stderr.write(r.stderr);
  process.exit(r.code);
}
