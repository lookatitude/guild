#!/usr/bin/env -S npx tsx
/**
 * Backward-compatible executable entrypoint.
 *
 * Workspace upstream promotion staging lives in src/modules/workspace so the
 * reorg can move internals without breaking existing script paths.
 */

import { runPromoteUpstreamCli } from "../../src/runtime/cli/workspace-promote-upstream";

export {
  validateRunId,
  collectUpstreamCandidates,
  type UpstreamCandidate,
  type CollectOptions,
} from "../../src/domains/state";
export { runPromoteUpstreamCli } from "../../src/runtime/cli/workspace-promote-upstream";

if (require.main === module) {
  runPromoteUpstreamCli();
}
