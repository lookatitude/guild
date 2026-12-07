#!/usr/bin/env -S npx tsx
/**
 * scripts/build-inventory.ts — writes or checks guild.inventory.json.
 *
 *   npx tsx scripts/build-inventory.ts [--out <path>] [--root <pluginRoot>] [--generated-at <iso>] [--check]
 *
 * Build tooling; it never ships. The scan lives in src/domains/distribution.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import {
  buildInventory,
  type GuildInventoryV1,
  PLUGIN_ROOT,
  serializeInventory,
  UNSTAMPED_GENERATED_AT,
} from "../src/domains/distribution";

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

interface BuildArgs {
  out?: string;
  root: string;
  generatedAt: string;
  check: boolean;
}

export function parseArgs(argv: string[]): BuildArgs | { error: string } {
  let out: string | undefined;
  let root = PLUGIN_ROOT;
  let generatedAt = process.env["GUILD_INVENTORY_GENERATED_AT"] || UNSTAMPED_GENERATED_AT;
  let check = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out" && argv[i + 1] !== undefined) out = argv[++i];
    else if (a.startsWith("--out=")) out = a.slice("--out=".length);
    else if (a === "--root" && argv[i + 1] !== undefined) root = path.resolve(argv[++i]);
    else if (a.startsWith("--root=")) root = path.resolve(a.slice("--root=".length));
    else if (a === "--generated-at" && argv[i + 1] !== undefined) generatedAt = argv[++i];
    else if (a.startsWith("--generated-at=")) generatedAt = a.slice("--generated-at=".length);
    else if (a === "--check") check = true;
    else return { error: `unknown argument: ${a}` };
  }
  return { out, root, generatedAt, check };
}

export function main(): number {
  const parsed = parseArgs(process.argv.slice(2));
  if ("error" in parsed) {
    process.stderr.write(
      parsed.error +
        "\nusage: build-inventory.ts [--out <path>] [--root <pluginRoot>] [--generated-at <iso>] [--check]\n"
    );
    return 1;
  }
  const outPath = parsed.out ?? path.join(parsed.root, "guild.inventory.json");

  let inventory: GuildInventoryV1;
  try {
    inventory = buildInventory(parsed.root, parsed.generatedAt);
  } catch (err) {
    process.stderr.write(String(err instanceof Error ? err.message : err) + "\n");
    return 2;
  }
  const serialized = serializeInventory(inventory);

  if (parsed.check) {
    let onDisk: string | null = null;
    try {
      onDisk = fs.readFileSync(outPath, "utf8");
    } catch {
      onDisk = null;
    }
    if (onDisk === null) {
      process.stderr.write(`build-inventory --check: ${outPath} does not exist (run without --check to generate)\n`);
      return 2;
    }
    if (onDisk !== serialized) {
      process.stderr.write(
        `build-inventory --check: ${outPath} is STALE — regenerate with \`npx tsx scripts/build-inventory.ts\`\n`
      );
      return 2;
    }
    process.stdout.write(`build-inventory: ${outPath} is up to date.\n`);
    return 0;
  }

  try {
    fs.writeFileSync(outPath, serialized);
  } catch (err) {
    process.stderr.write(`build-inventory: cannot write ${outPath}: ${String(err)}\n`);
    return 1;
  }
  process.stdout.write(
    `build-inventory: wrote ${outPath} (` +
      `${inventory.commands.length} commands, ${inventory.skills.length} skills, ` +
      `${inventory.agents.length} agents, ${inventory.hooks.length} hooks, ` +
      `${inventory.mcp_servers.length} mcp, ${inventory.scripts.length} scripts, ` +
      `${inventory.schemas.length} schemas, ${inventory.docs.length} docs)\n`
  );
  return 0;
}

if (require.main === module) {
  process.exit(main());
}
