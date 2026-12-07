import * as fs from "node:fs";
import { type KBManifest, rollbackKB, snapshotKB, verifyAgainstSnapshot } from "../../domains/knowledge";
import { ensureStorageLayout } from "../../domains/state";

// ── CLI entry (uses Date.now() — only here, never in the lib exports) ────────
//
// Usage:
//   npx tsx src/runtime/cli/kb-snapshot.ts snapshot \
//     --wiki-dir <abs-path> [--dest-dir <abs-path>] [--id <snapshot-id>]
//   npx tsx src/runtime/cli/kb-snapshot.ts verify \
//     --manifest <path-to-manifest.json> [--wiki-dir <abs-path>]
//   npx tsx src/runtime/cli/kb-snapshot.ts rollback \
//     --manifest <path-to-manifest.json> [--wiki-dir <abs-path>]
//
// Prints JSON to stdout. Exits 0 on success, 1 on error.
export function runKbSnapshotCli(): void {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const argv = process.argv.slice(2);
  const subcommand = argv[0];

  let wikiDirArg: string | null = null;
  let destDirArg: string | null = null;
  let manifestArg: string | null = null;
  let idArg: string | null = null;

  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--wiki-dir" && argv[i + 1]) { wikiDirArg = argv[++i]!; }
    else if (arg.startsWith("--wiki-dir=")) { wikiDirArg = arg.slice("--wiki-dir=".length); }
    else if (arg === "--dest-dir" && argv[i + 1]) { destDirArg = argv[++i]!; }
    else if (arg.startsWith("--dest-dir=")) { destDirArg = arg.slice("--dest-dir=".length); }
    else if (arg === "--manifest" && argv[i + 1]) { manifestArg = argv[++i]!; }
    else if (arg.startsWith("--manifest=")) { manifestArg = arg.slice("--manifest=".length); }
    else if (arg === "--id" && argv[i + 1]) { idArg = argv[++i]!; }
    else if (arg.startsWith("--id=")) { idArg = arg.slice("--id=".length); }
  }

  if (subcommand === "snapshot") {
    if (!wikiDirArg) {
      process.stderr.write("[kb-snapshot] ERROR: --wiki-dir is required for 'snapshot'\n");
      process.exit(1);
    }
    const snapshotId = idArg ?? `kb-snap-${Date.now()}`;
    const snapshotAt = new Date().toISOString();
    const result = snapshotKB(wikiDirArg, destDirArg, snapshotAt, snapshotId);
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    process.exit(result.ok ? 0 : 1);

  } else if (subcommand === "verify" || subcommand === "rollback") {
    if (!manifestArg) {
      process.stderr.write(`[kb-snapshot] ERROR: --manifest is required for '${subcommand}'\n`);
      process.exit(1);
    }
    let manifest: KBManifest;
    try {
      manifest = JSON.parse(fs.readFileSync(manifestArg, "utf8")) as KBManifest;
    } catch (e) {
      process.stderr.write(`[kb-snapshot] ERROR: cannot read manifest '${manifestArg}': ${String(e)}\n`);
      process.exit(1);
    }
    if (subcommand === "verify") {
      const result = verifyAgainstSnapshot(manifest, wikiDirArg);
      process.stdout.write(JSON.stringify(result, null, 2) + "\n");
      process.exit(result.ok ? 0 : 1);
    } else {
      const result = rollbackKB(manifest, wikiDirArg);
      process.stdout.write(JSON.stringify(result, null, 2) + "\n");
      process.exit(result.ok ? 0 : 1);
    }

  } else {
    process.stderr.write(
      "[kb-snapshot] ERROR: subcommand must be 'snapshot', 'verify', or 'rollback'\n",
    );
    process.exit(1);
  }
}

if (require.main === module && /^kb-snapshot\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runKbSnapshotCli();
}
