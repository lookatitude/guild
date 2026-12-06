/**
 * Remote stores: the pgvector client's TLS path, against a pgvector container
 * started with ssl=on and a self-signed certificate generated here, and
 * against the plain (non-TLS) team-store instance.
 */

import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { policyFor, requireTeamStores, startTlsPgvector, teamStoreTarget, tlsPgvectorRequested, type TlsPgvector } from "../../../../tests/fixtures/team-stores";
import { PgConnection } from "./remote-pg-wire";
import { createRemoteStore } from "./remote-factory";
import type { RemoteStorePolicy } from "../../config";

const plain = teamStoreTarget("pgvector");
const runTls = tlsPgvectorRequested();
if (requireTeamStores() && (!runTls || !plain)) {
  describe("pgvector TLS", () => {
    it("has its test instances", () => {
      throw new Error("GUILD_REQUIRE_TEAM_STORES=1 needs GUILD_TEST_PGVECTOR_TLS=docker and GUILD_TEST_PGVECTOR_URL (see tests/fixtures/team-stores.ts)");
    });
  });
}

describe.skipIf(!runTls || !plain)("pgvector TLS", () => {
  let tls: TlsPgvector;
  beforeAll(async () => {
    tls = await startTlsPgvector();
  }, 120_000);
  afterAll(() => tls?.stop());

  const withUrl = (url: string): RemoteStorePolicy => ({ ...policyFor({ ...plain!, url }), user: "postgres" });

  it(
    "sslmode=require connects over TLS and runs a query",
    async () => {
      const url = `${tls.url}?sslmode=require`;
      const store = createRemoteStore({ policy: withUrl(url), credential: tls.admin.credential })!;
      await store.ensureSchema();
      expect(await store.heads()).toEqual([]);
      const u = new URL(tls.url);
      const c = await PgConnection.connect({ host: u.hostname, port: Number(u.port), database: "guild", user: "postgres", password: "guild", ssl: "require" });
      try {
        const r = await c.query("SELECT ssl, version FROM pg_stat_ssl WHERE pid = pg_backend_pid()");
        expect(r.rows[0]?.["ssl"]).toBe("t");
        expect(r.rows[0]?.["version"]).toMatch(/^TLSv1\.[23]$/);
      } finally {
        await c.close();
      }
    },
    60_000,
  );

  it(
    "sslmode=verify-full refuses a certificate it cannot verify, and accepts it with the CA",
    async () => {
      const u = new URL(tls.url);
      const base = { host: u.hostname, port: Number(u.port), database: "guild", user: "postgres", password: "guild" } as const;
      await expect(PgConnection.connect({ ...base, ssl: "verify" })).rejects.toThrow(/TLS handshake .* failed/);
      const c = await PgConnection.connect({ ...base, ssl: "verify", ca: tls.cert });
      expect((await c.query("SELECT 1 AS one")).rows[0]?.["one"]).toBe("1");
      await c.close();
    },
    60_000,
  );

  it(
    "sslmode=require against a server without TLS fails closed",
    async () => {
      const u = new URL(plain!.url);
      await expect(
        PgConnection.connect({ host: u.hostname, port: Number(u.port), database: u.pathname.slice(1), user: plain!.admin.user, password: plain!.admin.credential, ssl: "require" }),
      ).rejects.toThrow(/refused TLS/);
      const url = `${plain!.url}?sslmode=require`;
      const store = createRemoteStore({ policy: withUrl(url), credential: plain!.admin.credential })!;
      await expect(store.heads()).rejects.toThrow(/refused TLS/);
      await expect(store.search({ text: "anything", vector: null, embed_model: null, limit: 5 })).rejects.toThrow(/refused TLS/);
    },
    60_000,
  );
});
