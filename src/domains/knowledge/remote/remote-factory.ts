/**
 * Build the configured team store. A policy that names no provider builds
 * nothing; an invalid one (including a retention period under ten times the
 * query deadline) is refused here, before any connection.
 */

import { validRemoteStorePolicy } from "../../config";
import { PgvectorRemoteStore } from "./remote-pgvector";
import { QdrantRemoteStore } from "./remote-qdrant";
import type { RemoteStore, RemoteStoreConnectOptions } from "./remote-store";

export function createRemoteStore(opts: RemoteStoreConnectOptions & { now?: () => number }): RemoteStore | null {
  const policy = validRemoteStorePolicy(opts.policy);
  if (policy.provider === "none") return null;
  if (policy.provider === "pgvector") return new PgvectorRemoteStore({ ...opts, policy });
  return new QdrantRemoteStore({ ...opts, policy });
}
