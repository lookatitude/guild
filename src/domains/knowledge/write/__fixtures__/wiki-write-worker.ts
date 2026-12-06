/**
 * Test worker: runs one journaled wiki write and exits the process at the named
 * point, as a kill would. argv: <json { root, external, runDir, runId, rel, body, expected, killAt }>.
 */

import * as path from "node:path";

import { createGuildStorage } from "../../../state";
import { writeWikiPage, type WikiWriteFaults } from "../wiki-write";

const a = JSON.parse(process.argv[2] ?? "{}") as {
  root: string;
  external: string;
  runDir: string;
  runId: string;
  rel: string;
  body: string;
  expected: string | null;
  killAt: keyof WikiWriteFaults;
  opId: string;
};
const storage = createGuildStorage(a.root, {
  activeRoot: a.root,
  profile: "standalone",
  env: {
    GUILD_STATE_HOME: path.join(a.external, "state"),
    GUILD_CACHE_HOME: path.join(a.external, "cache"),
    GUILD_WORKTREE_HOME: path.join(a.external, "worktrees"),
    GUILD_TEMP_HOME: path.join(a.external, "temp"),
  } as NodeJS.ProcessEnv,
});
const die = (): never => process.exit(9);
writeWikiPage({
  storage,
  run_id: a.runId,
  runDir: a.runDir,
  category: "standards",
  rel: a.rel,
  frontmatter: { type: "standard", title: "Naming" },
  body: a.body,
  expected_sha256: a.expected,
  approval: { by: "operator", reason: "kill test" },
  op_id: a.opId,
  faults: { [a.killAt]: die },
});
process.exit(0);
