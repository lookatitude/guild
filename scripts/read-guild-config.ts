#!/usr/bin/env -S npx tsx
/**
 * Old-path entry for `read-guild-config`. The CLI lives in
 * src/runtime/cli/read-guild-config.ts; the schema and validators in
 * src/domains/config/settings/config-cli.ts.
 */
import { runReadGuildConfigCli } from "../src/runtime/cli/read-guild-config";

if (require.main === module && /^read-guild-config\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runReadGuildConfigCli();
}
