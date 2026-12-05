/**
 * A small PostgreSQL client for the pgvector team store: the frontend/backend
 * protocol v3 over node:net (TLS on request), SCRAM-SHA-256, MD5, cleartext or
 * trust authentication, the extended query protocol with text parameters and
 * text results, and the simple protocol for multi-statement DDL.
 *
 * One statement is in flight at a time. Aborting the signal a connection was
 * opened with destroys the socket and fails every pending statement, which is
 * how the remote client's whole-query deadline stops a query.
 *
 * The client never decides where it connects: the caller passes the host,
 * port and database it already cleared with the knowledge egress gate.
 */

import * as crypto from "node:crypto";
import * as net from "node:net";
import * as tls from "node:tls";

export interface PgConnectOptions {
  host: string;
  port: number;
  database: string;
  user: string;
  password?: string;
  /**
   * Upgrade to TLS before the startup message; a server that declines is
   * refused, never used in clear. "require" encrypts without checking the
   * certificate (libpq's sslmode=require); "verify" also checks it and the host name.
   */
  ssl?: false | "require" | "verify";
  /** Extra trusted CA certificates (PEM) for "verify". */
  ca?: string;
  signal?: AbortSignal;
  /** Connect timeout (ms). */
  connectTimeoutMs?: number;
}

export class PgError extends Error {
  readonly code: string;
  constructor(fields: Record<string, string>) {
    super(fields["M"] ?? "postgres error");
    this.name = "PgError";
    this.code = fields["C"] ?? "";
  }
}

export class PgConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PgConnectionError";
  }
}

export type PgRow = Record<string, string | null>;

export interface PgResult {
  rows: PgRow[];
  command: string;
}

type Param = string | number | boolean | null;

function int32(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeInt32BE(n);
  return b;
}

function cstr(s: string): Buffer {
  return Buffer.concat([Buffer.from(s, "utf8"), Buffer.from([0])]);
}

function message(type: string, body: Buffer): Buffer {
  return Buffer.concat([Buffer.from(type, "latin1"), int32(body.length + 4), body]);
}

interface Pending {
  resolve: (r: PgResult[]) => void;
  reject: (e: Error) => void;
  results: PgResult[];
  current: { fields: string[]; rows: PgRow[] } | null;
  error: Error | null;
}

export class PgConnection {
  private socket: net.Socket;
  private buf: Buffer = Buffer.alloc(0);
  private queue: Pending[] = [];
  private chain: Promise<unknown> = Promise.resolve();
  private closed: Error | null = null;
  private onMessage: ((type: string, body: Buffer) => void) | null = null;

  private constructor(socket: net.Socket) {
    this.socket = socket;
  }

  static async connect(opts: PgConnectOptions): Promise<PgConnection> {
    if (opts.signal?.aborted) throw new PgConnectionError("aborted before connecting");
    let socket = await new Promise<net.Socket>((resolve, reject) => {
      const s = net.connect({ host: opts.host, port: opts.port });
      const t = setTimeout(() => (s.destroy(), reject(new PgConnectionError(`connect to ${opts.host}:${opts.port} timed out`))), opts.connectTimeoutMs ?? 10_000);
      s.once("connect", () => (clearTimeout(t), resolve(s)));
      s.once("error", (e) => (clearTimeout(t), reject(new PgConnectionError(`connect to ${opts.host}:${opts.port} failed: ${e.message}`))));
    });
    if (opts.ssl) {
      socket.write(Buffer.concat([int32(8), int32(80877103)]));
      const answer = await new Promise<string>((resolve, reject) => {
        socket.once("data", (d) => resolve(d.toString("latin1", 0, 1)));
        socket.once("error", (e) => reject(new PgConnectionError(`TLS request to ${opts.host}:${opts.port} failed: ${e.message}`)));
        socket.once("close", () => reject(new PgConnectionError(`connection to ${opts.host}:${opts.port} closed before answering the TLS request`)));
      });
      if (answer !== "S") {
        socket.destroy();
        throw new PgConnectionError("the server refused TLS");
      }
      // SNI carries a host name only; an IP address is checked against the certificate without it.
      socket = tls.connect({ socket, ...(net.isIP(opts.host) ? {} : { servername: opts.host }), host: opts.host, rejectUnauthorized: opts.ssl === "verify", ...(opts.ca ? { ca: opts.ca } : {}) });
      await new Promise<void>((resolve, reject) => {
        socket.once("secureConnect", () => resolve());
        socket.once("error", (e) => reject(new PgConnectionError(`TLS handshake with ${opts.host}:${opts.port} failed: ${e.message}`)));
      });
    }
    const conn = new PgConnection(socket);
    socket.on("data", (d) => conn.feed(d));
    socket.on("error", (e) => conn.fail(new PgConnectionError(e.message)));
    socket.on("close", () => conn.fail(new PgConnectionError("connection closed")));
    if (opts.signal) {
      const abort = (): void => conn.destroy(new PgConnectionError("aborted"));
      opts.signal.addEventListener("abort", abort, { once: true });
      socket.once("close", () => opts.signal!.removeEventListener("abort", abort));
    }
    await conn.startup(opts);
    return conn;
  }

  private feed(d: Buffer): void {
    this.buf = this.buf.length === 0 ? d : Buffer.concat([this.buf, d]);
    while (this.buf.length >= 5) {
      const len = this.buf.readInt32BE(1);
      if (this.buf.length < len + 1) return;
      const type = this.buf.toString("latin1", 0, 1);
      const body = this.buf.subarray(5, len + 1);
      this.buf = this.buf.subarray(len + 1);
      try {
        this.onMessage?.(type, body);
      } catch (e) {
        this.destroy(e as Error);
        return;
      }
    }
  }

  private fail(e: Error): void {
    if (this.closed) return;
    this.closed = e;
    for (const p of this.queue.splice(0)) p.reject(e);
    this.onMessage?.("!", Buffer.from(e.message));
  }

  destroy(e: Error = new PgConnectionError("closed")): void {
    this.fail(e);
    this.socket.destroy();
  }

  private startup(opts: PgConnectOptions): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let scram: { nonce: string; firstBare: string; serverSig?: Buffer } | null = null;
      const password = opts.password ?? "";
      this.onMessage = (type, body) => {
        if (type === "!") return reject(new PgConnectionError(body.toString()));
        if (type === "E") return reject(new PgError(parseFields(body)));
        if (type === "R") {
          const code = body.readInt32BE(0);
          if (code === 0) return;
          if (code === 3) return void this.socket.write(message("p", cstr(password)));
          if (code === 5) {
            const salt = body.subarray(4, 8);
            const inner = crypto.createHash("md5").update(password + opts.user).digest("hex");
            const outer = crypto.createHash("md5").update(Buffer.concat([Buffer.from(inner), salt])).digest("hex");
            return void this.socket.write(message("p", cstr(`md5${outer}`)));
          }
          if (code === 10) {
            const mechs = body.subarray(4).toString("utf8").split("\0");
            if (!mechs.includes("SCRAM-SHA-256")) return reject(new PgConnectionError(`unsupported SASL mechanisms ${mechs.join(",")}`));
            const nonce = crypto.randomBytes(18).toString("base64");
            const firstBare = `n=,r=${nonce}`;
            scram = { nonce, firstBare };
            const first = Buffer.from(`n,,${firstBare}`, "utf8");
            return void this.socket.write(message("p", Buffer.concat([cstr("SCRAM-SHA-256"), int32(first.length), first])));
          }
          if (code === 11 && scram) {
            const serverFirst = body.subarray(4).toString("utf8");
            const attrs = Object.fromEntries(serverFirst.split(",").map((kv) => [kv[0], kv.slice(2)]));
            const r = attrs["r"] ?? "";
            if (!r.startsWith(scram.nonce)) return reject(new PgConnectionError("SCRAM server nonce mismatch"));
            const salted = crypto.pbkdf2Sync(password.normalize("NFKC"), Buffer.from(attrs["s"] ?? "", "base64"), Number(attrs["i"]), 32, "sha256");
            const clientKey = crypto.createHmac("sha256", salted).update("Client Key").digest();
            const storedKey = crypto.createHash("sha256").update(clientKey).digest();
            const finalNoProof = `c=biws,r=${r}`;
            const auth = `${scram.firstBare},${serverFirst},${finalNoProof}`;
            const sig = crypto.createHmac("sha256", storedKey).update(auth).digest();
            const proof = Buffer.from(clientKey.map((b, i) => b ^ sig[i]!));
            scram.serverSig = crypto.createHmac("sha256", crypto.createHmac("sha256", salted).update("Server Key").digest()).update(auth).digest();
            return void this.socket.write(message("p", Buffer.from(`${finalNoProof},p=${proof.toString("base64")}`, "utf8")));
          }
          if (code === 12 && scram?.serverSig) {
            const v = /v=([^,]+)/.exec(body.subarray(4).toString("utf8"))?.[1] ?? "";
            if (!crypto.timingSafeEqual(Buffer.from(v, "base64"), scram.serverSig)) return reject(new PgConnectionError("SCRAM server signature mismatch"));
            return;
          }
          return reject(new PgConnectionError(`unsupported authentication request ${code}`));
        }
        if (type === "Z") {
          this.onMessage = (t, b) => this.dispatch(t, b);
          resolve();
        }
        // S (parameter status), K (backend key), N (notice): nothing to do.
      };
      const params = Buffer.concat([cstr("user"), cstr(opts.user), cstr("database"), cstr(opts.database), cstr("application_name"), cstr("guild-knowledge"), cstr("client_encoding"), cstr("UTF8"), Buffer.from([0])]);
      const body = Buffer.concat([int32(196608), params]);
      this.socket.write(Buffer.concat([int32(body.length + 4), body]));
    });
  }

  private dispatch(type: string, body: Buffer): void {
    const p = this.queue[0];
    if (!p) return;
    switch (type) {
      case "T": {
        const n = body.readInt16BE(0);
        const fields: string[] = [];
        let off = 2;
        for (let i = 0; i < n; i++) {
          const end = body.indexOf(0, off);
          fields.push(body.toString("utf8", off, end));
          off = end + 1 + 18;
        }
        p.current = { fields, rows: [] };
        return;
      }
      case "D": {
        const n = body.readInt16BE(0);
        const row: PgRow = {};
        let off = 2;
        for (let i = 0; i < n; i++) {
          const len = body.readInt32BE(off);
          off += 4;
          const name = p.current?.fields[i] ?? String(i);
          if (len < 0) row[name] = null;
          else {
            row[name] = body.toString("utf8", off, off + len);
            off += len;
          }
        }
        p.current?.rows.push(row);
        return;
      }
      case "C":
        p.results.push({ rows: p.current?.rows ?? [], command: body.toString("utf8", 0, body.length - 1) });
        p.current = null;
        return;
      case "I":
        p.results.push({ rows: [], command: "" });
        return;
      case "E":
        p.error ??= new PgError(parseFields(body));
        return;
      case "Z":
        this.queue.shift();
        if (p.error) p.reject(p.error);
        else p.resolve(p.results);
        return;
      default:
        // 1 parse, 2 bind, n no data, s suspended, N notice, S parameter status.
        return;
    }
  }

  private enqueue(bytes: Buffer): Promise<PgResult[]> {
    const run = (): Promise<PgResult[]> =>
      new Promise<PgResult[]>((resolve, reject) => {
        if (this.closed) return reject(this.closed);
        this.queue.push({ resolve, reject, results: [], current: null, error: null });
        this.socket.write(bytes);
      });
    const next = this.chain.then(run, run);
    this.chain = next.catch(() => undefined);
    return next;
  }

  /** One statement with `$n` parameters, sent as text. */
  async query(sql: string, params: readonly Param[] = []): Promise<PgResult> {
    const vals = params.map((v) => (v === null ? null : Buffer.from(typeof v === "boolean" ? (v ? "true" : "false") : String(v), "utf8")));
    const bind = Buffer.concat([
      cstr(""),
      cstr(""),
      Buffer.from([0, 0]),
      Buffer.from([(vals.length >> 8) & 0xff, vals.length & 0xff]),
      ...vals.map((v) => (v === null ? int32(-1) : Buffer.concat([int32(v.length), v]))),
      Buffer.from([0, 0]),
    ]);
    const bytes = Buffer.concat([
      message("P", Buffer.concat([cstr(""), cstr(sql), Buffer.from([0, 0])])),
      message("B", bind),
      message("D", Buffer.concat([Buffer.from("P", "latin1"), cstr("")])),
      message("E", Buffer.concat([cstr(""), int32(0)])),
      message("S", Buffer.alloc(0)),
    ]);
    const res = await this.enqueue(bytes);
    return res[res.length - 1] ?? { rows: [], command: "" };
  }

  /** Statements with no parameters, in one round trip (DDL). */
  async exec(sql: string): Promise<PgResult[]> {
    return this.enqueue(message("Q", cstr(sql)));
  }

  async close(): Promise<void> {
    if (this.closed) return;
    try {
      this.socket.write(message("X", Buffer.alloc(0)));
    } catch {
      /* already gone */
    }
    this.destroy(new PgConnectionError("closed"));
  }
}

function parseFields(body: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  let off = 0;
  while (off < body.length && body[off] !== 0) {
    const code = String.fromCharCode(body[off]!);
    const end = body.indexOf(0, off + 1);
    out[code] = body.toString("utf8", off + 1, end);
    off = end + 1;
  }
  return out;
}
