#!/usr/bin/env -S npx tsx
/**
 * Backward-compatible executable entrypoint.
 *
 * Run manifest writing lives in src/domains/lifecycle so the reorg can move
 * internals without breaking existing script paths.
 */
import * as fs from "fs";
import { initRunManifest, manifestPathFor, readRunManifest, setProgramStatus, upsertWave, type ProgramStatus, type RunManifest, type WaveStatus } from "../../domains/lifecycle";

export {
  manifestPathFor,
  readRunManifest,
  writeRunManifest,
  initRunManifest,
  upsertWave,
  setProgramStatus,
  type WaveStatus,
  type ProgramStatus,
  type Wave,
  type RunManifest,
  type WavePatch,
} from "../../domains/lifecycle";

// ── CLI ──────────────────────────────────────────────────────────────────────

const WAVE_STATUSES = new Set<WaveStatus>(["pending", "active", "completed", "failed"]);

const PROGRAM_STATUSES = new Set<ProgramStatus>(["active", "completed", "paused", "aborted"]);

interface CliArgs {
  cwd: string;
  slug: string | null;
  init: boolean;
  title?: string;
  /** Parsed from `--wave <n>`; stored as the `wave_index` value in the manifest. */
  wave?: number;
  waveName?: string;
  waveStatus?: WaveStatus;
  runId?: string;
  handoffSummary?: string;
  status?: ProgramStatus;
  show: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const out: CliArgs = {
    cwd: process.env["GUILD_CWD"] ?? process.cwd(),
    slug: null,
    init: false,
    show: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--cwd" && argv[i + 1]) out.cwd = argv[++i];
    else if (a === "--slug" && argv[i + 1]) out.slug = argv[++i];
    else if (a === "--init") out.init = true;
    else if (a === "--title" && argv[i + 1]) out.title = argv[++i];
    else if (a === "--wave" && argv[i + 1]) {
      const n = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(n)) out.wave = n;
    } else if (a === "--wave-name" && argv[i + 1]) out.waveName = argv[++i];
    else if (a === "--wave-status" && argv[i + 1]) {
      const v = argv[++i];
      if (WAVE_STATUSES.has(v as WaveStatus)) out.waveStatus = v as WaveStatus;
    } else if (a === "--run-id" && argv[i + 1]) out.runId = argv[++i];
    else if (a === "--handoff-summary" && argv[i + 1]) out.handoffSummary = argv[++i];
    else if (a === "--status" && argv[i + 1]) {
      const v = argv[++i];
      if (PROGRAM_STATUSES.has(v as ProgramStatus)) out.status = v as ProgramStatus;
    } else if (a === "--show") out.show = true;
  }
  return out;
}

export function runWriteRunManifestCli(argv: string[] = process.argv.slice(2)): void {
  const args = parseArgs(argv);

  if (!args.slug) {
    process.stderr.write("[write-run-manifest] ERROR: --slug <slug> is required.\n");
    process.exit(1);
  }
  if (!fs.existsSync(args.cwd) || !fs.statSync(args.cwd).isDirectory()) {
    process.stderr.write(`[write-run-manifest] ERROR: --cwd "${args.cwd}" is not a directory\n`);
    process.exit(1);
  }

  try {
    let manifest: RunManifest | null = null;

    if (args.init) {
      manifest = initRunManifest(args.cwd, args.slug, { title: args.title });
    }
    if (args.wave !== undefined) {
      manifest = upsertWave(args.cwd, args.slug, {
        wave_index: args.wave,
        name: args.waveName,
        status: args.waveStatus,
        run_id: args.runId,
        handoff_summary: args.handoffSummary,
      });
    }
    if (args.status !== undefined) {
      manifest = setProgramStatus(args.cwd, args.slug, args.status);
    }

    // No mutating op given → read (or treat --show alone as a read).
    if (!args.init && args.wave === undefined && args.status === undefined) {
      manifest = readRunManifest(args.cwd, args.slug);
      if (!manifest) {
        process.stderr.write(
          `[write-run-manifest] ERROR: no manifest for slug "${args.slug}" ` +
            `(pass --init to create one).\n`
        );
        process.exit(1);
      }
    }

    if (args.show) {
      process.stdout.write(JSON.stringify(manifest, null, 2) + "\n");
    } else {
      process.stdout.write(manifestPathFor(args.cwd, args.slug) + "\n");
    }
  } catch (e) {
    process.stderr.write(`[write-run-manifest] ERROR: ${(e as Error).message}\n`);
    process.exit(2);
  }
}

// esbuild inlines this entry into other bundles, where `require.main === module`
// holds for every inlined module: run only when invoked as write-run-manifest itself.
if (require.main === module && /^write-run-manifest\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runWriteRunManifestCli();
}
