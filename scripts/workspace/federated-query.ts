#!/usr/bin/env -S npx tsx
/**
 * Backward-compatible executable entrypoint.
 *
 * Federated workspace query planning lives in src/modules/workspace so the
 * reorg can move internals without breaking existing script paths.
 */

import { runFederatedQueryCli } from "../../src/runtime/cli/workspace-federated-query";

export { federatedQuery } from "../../src/domains/state";
export { runFederatedQueryCli } from "../../src/runtime/cli/workspace-federated-query";

if (require.main === module) {
  runFederatedQueryCli();
}
