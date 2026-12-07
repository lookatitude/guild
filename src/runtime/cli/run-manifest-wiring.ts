#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/run-manifest-wiring.ts — the run-manifest-wiring CLI entry.
 * The wiring lives in src/domains/lifecycle/runs/record/run-manifest-wiring.ts.
 */
import { envVar } from "../../domains/state";
import { wireRunManifest, type ProgramStatus, type WavePatch, type WaveStatus } from "../../domains/lifecycle";

export function runRunManifestWiringCli(args: string[] = process.argv.slice(2)): void {
  function getArg(flag: string): string | undefined {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  }

  const cwd = getArg("--cwd") ?? envVar("GUILD_CWD") ?? process.cwd();
  const slug = getArg("--slug");
  const now = getArg("--now") ?? new Date().toISOString();
  const title = getArg("--title");
  const waveIndexRaw = getArg("--wave");
  const waveStatus = getArg("--wave-status") as WaveStatus | undefined;
  const runId = getArg("--run-id");
  const handoffSummary = getArg("--handoff-summary");
  const programStatus = getArg("--status") as ProgramStatus | undefined;

  if (!slug) {
    process.stderr.write("[run-manifest-wiring] ERROR: --slug <slug> is required.\n");
    process.exit(1);
  }

  const wave: WavePatch | undefined =
    waveIndexRaw !== undefined
      ? {
          wave_index: parseInt(waveIndexRaw, 10),
          status: waveStatus,
          run_id: runId ?? null,
          handoff_summary: handoffSummary ?? null,
        }
      : undefined;

  try {
    const result = wireRunManifest({
      cwd,
      slug,
      title,
      now,
      wave,
      programStatus,
    });

    if (!result.validation.valid) {
      process.stderr.write(
        `[run-manifest-wiring] WARN: validation errors after write:\n` +
          result.validation.errors.map((e) => `  - ${e}`).join("\n") + "\n"
      );
    }

    process.stdout.write(result.manifestPath + "\n");
  } catch (e) {
    process.stderr.write(`[run-manifest-wiring] ERROR: ${(e as Error).message}\n`);
    process.exit(2);
  }
}

// esbuild inlines this entry into other bundles, where `require.main === module`
// holds for every inlined module: run only when invoked as run-manifest-wiring itself.
if (require.main === module && /^run-manifest-wiring\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runRunManifestWiringCli();
}
