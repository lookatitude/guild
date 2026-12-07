#!/usr/bin/env -S npx tsx
/**
 * scripts/skill-source-transform.ts — render the neutral skill registry to a STAGING
 * path only (never the live surface). Build tooling; it never ships.
 *
 *   npx tsx scripts/skill-source-transform.ts --staging <temp root> [--registry <path>] [--skills a,b,c]
 */

import {
  loadSkillRegistry,
  parseSkillSourceCliArgs as parseCliArgs,
  renderSkillToStaging,
  type SkillSrcRegistryV1,
} from "../src/domains/distribution";
import { ensureStorageLayout } from "./lib/state/ensure-storage-layout";

export function main(): number {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const parsed = parseCliArgs(process.argv.slice(2));
  if ("error" in parsed) {
    process.stderr.write(
      parsed.error +
        "\nusage: skill-source-transform.ts --staging <temp root> [--registry <path>] [--skills a,b,c]\n" +
        "Renders the neutral registry to a STAGING path only (never the live surface).\n",
    );
    return 1;
  }
  let registry: SkillSrcRegistryV1;
  try {
    registry = loadSkillRegistry(parsed.registryPath);
  } catch (err) {
    process.stderr.write(`skill-source-transform: ${String(err instanceof Error ? err.message : err)}\n`);
    return 2;
  }
  for (const skillId of parsed.skills) {
    try {
      const { outPath } = renderSkillToStaging(registry, skillId, parsed.stagingRoot);
      process.stdout.write(`rendered ${skillId} → ${outPath}\n`);
    } catch (err) {
      process.stderr.write(
        `skill-source-transform: ${skillId}: ${String(err instanceof Error ? err.message : err)}\n`,
      );
      return 2;
    }
  }
  return 0;
}

if (require.main === module) {
  process.exit(main());
}
