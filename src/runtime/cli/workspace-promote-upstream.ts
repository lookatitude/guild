/**
 * workspace-promote-upstream — the CLI entry that stages upstream promotion candidates (state/workspace).
 * Run directly or through scripts/workspace/promote-upstream.ts.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { isRefused, isWithin, prepareContainedWrite } from "../../domains/kernel";
import {
  atomicWrite,
  collectUpstreamCandidates,
  durableGuildDir,
  readUpstreamSubGuilds,
  validateRunId,
  type UpstreamCandidatesManifest,
} from "../../domains/state";

// ── CLI ───────────────────────────────────────────────────────────────────────

function parseArgs(argv: string[]): {
  workspaceRoot?: string;
  child?: string;
  runId?: string;
} {
  let workspaceRoot: string | undefined;
  let child: string | undefined;
  let runId: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--workspace-root" && argv[i + 1]) {
      workspaceRoot = argv[++i];
    } else if (arg === "--child" && argv[i + 1]) {
      child = argv[++i];
    } else if (arg === "--run-id" && argv[i + 1]) {
      runId = argv[++i];
    } else if (arg.startsWith("--workspace-root=")) {
      workspaceRoot = arg.slice("--workspace-root=".length);
    } else if (arg.startsWith("--child=")) {
      child = arg.slice("--child=".length);
    } else if (arg.startsWith("--run-id=")) {
      runId = arg.slice("--run-id=".length);
    }
  }

  return { workspaceRoot, child, runId };
}

export function runPromoteUpstreamCli(argv: string[] = process.argv.slice(2)): void {
  const { workspaceRoot: rootArg, child, runId: runIdArg } = parseArgs(argv);
  const workspaceRoot = rootArg ?? process.env["GUILD_CWD"] ?? process.cwd();

  if (!fs.existsSync(workspaceRoot) || !fs.statSync(workspaceRoot).isDirectory()) {
    process.stderr.write(
      `[promote-upstream] ERROR: --workspace-root "${workspaceRoot}" is not a directory\n`,
    );
    process.exit(1);
  }

  // Default run-id
  const runId = runIdArg ?? `upstream-${child ?? "all"}`;

  // Finding #2: validate run-id before any path join
  if (!validateRunId(runId)) {
    process.stderr.write(
      `[promote-upstream] ERROR: invalid run-id "${runId}" — path traversal or separator detected\n`,
    );
    process.exit(1);
  }

  try {
    const candidates = collectUpstreamCandidates({ workspaceRoot, child });

    const runsBase = path.resolve(durableGuildDir(workspaceRoot), "runs");
    const runsDir = path.join(runsBase, runId);
    const manifestPath = path.join(runsDir, "upstream-candidates.json");

    // THE STRICT-SUBDIRECTORY RULE RUNS FIRST, AND THE ORDER IS THE WHOLE POINT.
    //
    // I had this second, after `prepareContainedWrite`, and that reintroduced
    // VARIANT 2(a) — mkdir before the check — inside the migration whose entire
    // purpose is that ordering. Reproduced: a run-id of `../evil` that slipped
    // `validateRunId` collapses at `path.join` to `<workspaceRoot>/.guild/evil`,
    // which IS inside the workspace root, so the primitive accepted it and created
    // the directory; only then did this rule refuse. The old lexical code refused
    // before any mkdir. A migration that fixes symlink escapes must not pay for it
    // with a side effect the predecessor did not have.
    //
    // It belongs first on its own merits too: it is PURE (no I/O), so there is no
    // reason to do filesystem work before asking it. Containment permits equality;
    // requiring the run dir to sit STRICTLY below the base is this command's rule,
    // not the primitive's, and it catches a run-id that collapses onto the base
    // (".", "", trailing-dot forms) even if `validateRunId` misses it.
    const resolvedRunsDir = path.resolve(runsDir);
    if (!isWithin(resolvedRunsDir, runsBase) || resolvedRunsDir === runsBase) {
      process.stderr.write(
        `[promote-upstream] ERROR: resolved run dir "${resolvedRunsDir}" is not a ` +
          `strict subdirectory of the runs base\n`,
      );
      process.exit(1);
    }

    // MIGRATED to the shared path-containment primitive — THE ELEVENTH HOME of one
    // shape, and the one `run-lifecycle.ts` was pointing at all along ("mirrors the
    // containment assertion in promote-upstream.ts").
    //
    // What was here was PURELY LEXICAL: `path.resolve` plus
    // `startsWith(runsBase + path.sep)`, which is string algebra and knows nothing
    // about symlinks — so a symlinked `.guild/runs` walked straight through it into
    // the `mkdirSync` on the next line. Worse than the tenth home in one respect:
    // the check was INLINE rather than factored into a named helper, which is why
    // the rail that caught the tenth could not see this one. Factoring a check out
    // is what someone does once they have thought about it; the unfactored copies
    // are the likelier ones, and were the invisible ones.
    //
    // `policy: "physical"` for the same reason as the other run-tree writers: a run
    // tree whose realpath is load-bearing provenance must be physically real.
    //
    // This also replaces the bare `mkdirSync`. The real write target is the manifest,
    // so bounding it bounds the directory creation too — pre-check, mkdir, post-check
    // in one call, instead of a check and a mkdir that merely sit next to each other.
    const prepared = prepareContainedWrite(workspaceRoot, manifestPath, {
      policy: "physical",
    });
    if (isRefused(prepared)) {
      process.stderr.write(
        `[promote-upstream] ERROR: resolved run dir "${resolvedRunsDir}" escapes ` +
          `runs base [${prepared.code}] — ${prepared.detail}\n`,
      );
      process.exit(1);
    }


    // Determine scanned children for manifest
    const subGuilds = child
      ? [{ name: child, path: child }]
      : readUpstreamSubGuilds(workspaceRoot);
    const childrenScanned = subGuilds.map((sg) => sg.name);

    const manifest: UpstreamCandidatesManifest = {
      schema_version: "guild.upstream_candidates.v1",
      generated_at: new Date().toISOString(),
      workspace_root: workspaceRoot,
      children_scanned: childrenScanned,
      candidates,
    };

    // EXDEV fix: atomicWrite writes its temp file in the SAME directory as
    // `manifestPath` (never os.tmpdir()), so the rename is always same-filesystem.
    atomicWrite(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

    // Human summary
    const byRepo = new Map<string, number>();
    for (const c of candidates) {
      byRepo.set(c.source_repo, (byRepo.get(c.source_repo) ?? 0) + 1);
    }

    process.stdout.write(`[promote-upstream] Scanned: ${childrenScanned.join(", ") || "(none)"}\n`);
    process.stdout.write(`[promote-upstream] Staged candidates: ${candidates.length}\n`);
    for (const [repo, count] of byRepo) {
      process.stdout.write(`  ${repo}: ${count}\n`);
    }
    process.stdout.write(
      `[promote-upstream] GATE REMINDER: Promotion to docs/knowledge/ happens ONLY via guild:wiki-ingest (human gate). This manifest is by-reference only.\n`,
    );
    process.stdout.write(`[promote-upstream] Manifest: ${manifestPath}\n`);
  } catch (e) {
    process.stderr.write(`[promote-upstream] ERROR: ${(e as Error).message}\n`);
    process.exit(2);
  }
}

if (require.main === module && /^workspace-promote-upstream\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runPromoteUpstreamCli();
}
