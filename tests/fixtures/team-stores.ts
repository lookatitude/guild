/**
 * Team-store test instances: a Postgres with pgvector and a Qdrant, run as
 * containers. CI starts them as service containers (.github/workflows/team-store.yml)
 * and passes their addresses here; locally, start the same images and export:
 *
 *   docker run -d --rm -e POSTGRES_PASSWORD=guild -e POSTGRES_DB=guild -p 127.0.0.1:55432:5432 pgvector/pgvector:pg17
 *   docker run -d --rm -e QDRANT__SERVICE__API_KEY=admin-key -e QDRANT__SERVICE__READ_ONLY_API_KEY=read-key \
 *     -p 127.0.0.1:56333:6333 qdrant/qdrant:v1.15.1
 *   GUILD_TEST_PGVECTOR_URL=postgres://127.0.0.1:55432/guild GUILD_TEST_PGVECTOR_ADMIN_PASSWORD=guild \
 *   GUILD_TEST_QDRANT_URL=http://127.0.0.1:56333 GUILD_TEST_QDRANT_API_KEY=admin-key GUILD_TEST_QDRANT_READ_KEY=read-key
 *
 * With GUILD_REQUIRE_TEAM_STORES=1 a missing instance fails the suite instead of skipping it.
 */

import * as crypto from "node:crypto";
import * as net from "node:net";

import { DEFAULT_REMOTE_STORE_POLICY, type RemoteStorePolicy } from "../../src/domains/config";
import { PgConnection } from "../../src/domains/knowledge/remote-pg-wire";
import { createRemoteStore } from "../../src/domains/knowledge/remote-factory";
import type { RemoteStore } from "../../src/domains/knowledge/remote-store";

export type TeamStoreProvider = "pgvector" | "qdrant";

export interface TeamStoreTarget {
  provider: TeamStoreProvider;
  url: string;
  /** Write access: the publisher role. */
  publisher: { user: string; credential: string };
  /** Read-only access: what a developer session uses. */
  reader: { user: string; credential: string };
  admin: { user: string; credential: string };
}

const env = process.env;

export function teamStoreTarget(provider: TeamStoreProvider): TeamStoreTarget | null {
  if (provider === "pgvector") {
    const url = env["GUILD_TEST_PGVECTOR_URL"];
    if (!url) return null;
    return {
      provider,
      url,
      admin: { user: env["GUILD_TEST_PGVECTOR_ADMIN_USER"] ?? "postgres", credential: env["GUILD_TEST_PGVECTOR_ADMIN_PASSWORD"] ?? "guild" },
      publisher: { user: "guild_test_publisher", credential: "publisher-pw" },
      reader: { user: "guild_test_reader", credential: "reader-pw" },
    };
  }
  const url = env["GUILD_TEST_QDRANT_URL"];
  if (!url) return null;
  const admin = env["GUILD_TEST_QDRANT_API_KEY"] ?? "";
  return { provider, url, admin: { user: "", credential: admin }, publisher: { user: "", credential: admin }, reader: { user: "", credential: env["GUILD_TEST_QDRANT_READ_KEY"] ?? "" } };
}

export function requireTeamStores(): boolean {
  return env["GUILD_REQUIRE_TEAM_STORES"] === "1";
}

export function policyFor(t: TeamStoreTarget, over: Partial<RemoteStorePolicy> = {}): RemoteStorePolicy {
  return {
    ...DEFAULT_REMOTE_STORE_POLICY,
    provider: t.provider,
    url: t.url,
    namespace: `t${crypto.randomBytes(5).toString("hex")}`,
    repo_id: "app",
    user: t.reader.user,
    consented_destinations: [t.url],
    query_deadline_ms: 5000,
    retention_seconds: 3600,
    ...over,
  };
}

export function storeAs(t: TeamStoreTarget, policy: RemoteStorePolicy, who: "publisher" | "reader" | "admin"): RemoteStore {
  return createRemoteStore({ policy, user: t[who].user, credential: t[who].credential })!;
}

let prepared = false;

/** Apply the service schema and create the login roles the tests use. */
export async function prepareTeamStore(t: TeamStoreTarget): Promise<void> {
  if (t.provider !== "pgvector" || prepared) return;
  const policy = policyFor(t);
  await storeAs(t, policy, "admin").ensureSchema();
  const u = new URL(t.url);
  const c = await PgConnection.connect({ host: u.hostname, port: Number(u.port || 5432), database: u.pathname.slice(1), user: t.admin.user, password: t.admin.credential });
  try {
    await c.exec(`
      SELECT pg_advisory_lock(hashtext('guild-test-roles'));
      DO $$ BEGIN CREATE ROLE guild_test_publisher LOGIN PASSWORD 'publisher-pw'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN CREATE ROLE guild_test_reader LOGIN PASSWORD 'reader-pw'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      GRANT guild_publisher TO guild_test_publisher;
      GRANT guild_reader TO guild_test_reader;
      SELECT pg_advisory_unlock(hashtext('guild-test-roles'));`);
  } finally {
    await c.close();
  }
  prepared = true;
}

/** Run SQL as the administrator (tests that remove rows behind a reader's back). */
export async function adminSql(t: TeamStoreTarget, sql: string, params: Array<string | number> = []): Promise<void> {
  const u = new URL(t.url);
  const c = await PgConnection.connect({ host: u.hostname, port: Number(u.port || 5432), database: u.pathname.slice(1), user: t.admin.user, password: t.admin.credential });
  try {
    await c.query(sql, params);
  } finally {
    await c.close();
  }
}

/** A TCP forwarder in front of a store, counting the connections made through it. */
export async function countingProxy(target: string): Promise<{ url: string; connections: () => number; close: () => Promise<void> }> {
  const u = new URL(target);
  const port = Number(u.port || (u.protocol.startsWith("postgres") ? 5432 : 80));
  let count = 0;
  const sockets = new Set<net.Socket>();
  const server = net.createServer((client) => {
    count++;
    const upstream = net.connect({ host: u.hostname, port });
    sockets.add(client);
    sockets.add(upstream);
    client.pipe(upstream).pipe(client);
    const end = (): void => {
      client.destroy();
      upstream.destroy();
    };
    client.on("error", end);
    upstream.on("error", end);
    client.on("close", end);
    upstream.on("close", end);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const p = (server.address() as net.AddressInfo).port;
  // "localhost" names the same instance under a different destination.
  const url = `${u.protocol}//localhost:${p}${u.pathname === "/" ? "" : u.pathname}`;
  return {
    url,
    connections: () => count,
    close: () =>
      new Promise<void>((r) => {
        for (const s of sockets) s.destroy();
        server.close(() => r());
      }),
  };
}

/** A port nothing listens on. */
export async function closedPort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const port = (server.address() as net.AddressInfo).port;
  await new Promise<void>((r) => server.close(() => r()));
  return port;
}
