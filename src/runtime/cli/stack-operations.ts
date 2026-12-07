#!/usr/bin/env node
/** Packaged Guild Stack facade. Usage: node runtime/scripts/stack-operations.js --cwd /absolute/guild-root */
import * as path from "node:path";
import { StackFacade } from "../../domains/lifecycle";
import { createStackContractReader, stackRefusal } from "../../domains/lifecycle/stack/stack-contract-reader";
import { loadManagedClaudeRuntime } from "../../adapters";
import { StackError } from "../../domains/lifecycle";
import { stackValidator } from "../../domains/lifecycle/stack/stack-contract-validator";
import { stackReaderValidator } from "../../domains/lifecycle/stack/stack-contract-reader-validator";
import { openProjectSnapshot, projectQuery, readMetricDrilldown, readMetricSeries, readRequest } from "../../domains/telemetry/dashboard/project-read-v2";
import { SeriesRefusal, refusal, validateReadRequestV2, type GroupBy, type ReadRequestV2 } from "../../domains/telemetry/dashboard/metric-series-v2";

const READER_FIELDS: Record<string, string[]> = { negotiate: ["action", "request_id", "client_supported"], read_contract: ["action", "request_id", "accept", "document"] };
/** A04 reader-only actions: pure over the request, no session, no writes. Null = not a reader action. */
export function readContractAction(input: any, validate: (schema: string, value: unknown) => void): unknown {
  if (input === null || typeof input !== "object" || Array.isArray(input) || typeof input.action !== "string" || !Object.hasOwn(READER_FIELDS, input.action)) return null;
  const fields = READER_FIELDS[input.action];
  if (Object.keys(input).some((k) => !fields.includes(k)))
    return stackRefusal(typeof input.request_id === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(input.request_id) ? input.request_id : "invalid-request", "invalid_request", "Unknown " + input.action + " field");
  const reader = createStackContractReader({ check: validate });
  return input.action === "negotiate" ? reader.negotiate(input) : reader.read(input);
}

const PROJECT_READ_FIELDS: Record<string, string[]> = {
  project_query: ["action", "request_id", "session_id", "source_ids", "operation", "metric_id", "underlying_metric_id", "grain", "filters", "window", "limit", "accept"],
  metric_series: ["action", "request", "group_by", "accept"],
  metric_drilldown: ["action", "request", "point_key", "group_by", "accept"],
};
const GROUP_BY = new Set<string>(["all", "source", "run", "cohort", "task", "observed_model"]);
const RID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
interface ProjectReadScope { projectReadScope(sessionId: unknown, sourceIds: unknown): { sources: { source_id: string; root: string; unavailable_reason: string | null }[]; cursor_key: Buffer; as_of: string } }
/** Session/scope failures answer in the v2 refusal contract; anything else stays a producer failure. */
const AUTHORITY = new Set(["unknown_source", "session_expired", "scope_changed", "not_found"]);

/**
 * T04 complete project read (C9 metric series + drilldown) on the installed entry.
 * `accept` carries the versions the client negotiated; every produced document passes the
 * installed A04 reader, so an un-negotiated or invalid document is a refusal, never output.
 * Null = not a project read action.
 */
export function projectReadAction(input: any, scope: () => ProjectReadScope, validate: (schema: string, value: unknown) => void): unknown {
  if (input === null || typeof input !== "object" || Array.isArray(input) || typeof input.action !== "string" || !Object.hasOwn(PROJECT_READ_FIELDS, input.action)) return null;
  const req = input.action === "project_query" ? input : input.request;
  const rid = typeof req?.request_id === "string" && RID.test(req.request_id) ? req.request_id : "invalid-request";
  if (Object.keys(input).some((k) => !PROJECT_READ_FIELDS[input.action].includes(k))) return stackRefusal(rid, "invalid_request", "Unknown " + input.action + " field");
  const accept = input.accept;
  if (!Array.isArray(accept) || accept.length < 1 || accept.length > 100 || accept.some((x: unknown) => typeof x !== "string"))
    return stackRefusal(rid, "invalid_request", input.action + " needs the negotiated accept list");
  const reader = createStackContractReader({ check: validate });
  const out = (doc: unknown) => (doc as any)?.schema_version === "guild.stack.refusal.v2" ? doc : reader.read({ request_id: rid, accept, document: doc });
  try {
    if (input.action === "project_query") {
      if (input.operation !== "metric_series" && input.operation !== "metric_drilldown") return stackRefusal(rid, "invalid_request", "operation must be metric_series or metric_drilldown");
      if (typeof input.metric_id !== "string") return stackRefusal(rid, "invalid_request", "metric_id is required");
      const s = scope().projectReadScope(input.session_id, input.source_ids);
      const snap = openProjectSnapshot(s.sources, { as_of: s.as_of, cursor_key: s.cursor_key });
      const q = projectQuery(snap, { metric_id: input.metric_id, underlying_metric_id: input.underlying_metric_id ?? null, grain: input.grain, filters: input.filters, window: input.window });
      const doc = readRequest(q, input.operation, { request_id: rid, session_id: input.session_id, limit: input.limit });
      const v = validateReadRequestV2(doc);
      if (!v.ok) return refusal(rid, "invalid_request", v.errors.join("; "), false);
      return out(doc);
    }
    const v = validateReadRequestV2(req);
    if (!v.ok) return refusal(rid, v.errors.includes("query hash or requested schema unsupported") ? "unsupported_schema" : "invalid_request", v.errors.join("; "), false);
    if (input.group_by !== undefined && !GROUP_BY.has(input.group_by)) return stackRefusal(rid, "invalid_request", "group_by is not a series grouping");
    if (input.point_key !== undefined && typeof input.point_key !== "string") return stackRefusal(rid, "invalid_request", "point_key must be a string");
    const r = req as ReadRequestV2;
    const s = scope().projectReadScope(r.session_id, r.query.snapshot.source_ids);
    // Reopen at the request's own as_of: unchanged sources reproduce its snapshot; changed ones refuse as stale.
    let snap: ReturnType<typeof openProjectSnapshot>;
    try { snap = openProjectSnapshot(s.sources, { as_of: r.query.snapshot.as_of, cursor_key: s.cursor_key }); } catch (err) {
      // A record appended after the request's as_of: a later page is a stale cursor, a first read a stale source.
      if (err instanceof SeriesRefusal && err.code === "stale_source") return refusal(rid, r.cursor === null ? "stale_source" : "stale_cursor", err.message, true);
      throw err;
    }
    const opts = { group_by: input.group_by as GroupBy | undefined };
    return out(input.action === "metric_series" ? readMetricSeries(snap, r, opts) : readMetricDrilldown(snap, r, { ...opts, point_key: input.point_key }));
  } catch (err) {
    if (err instanceof SeriesRefusal) return refusal(rid, err.code, err.message, err.retryable);
    if (err instanceof StackError) {
      if (AUTHORITY.has(err.code)) return refusal(rid, "authority_conflict", err.code + ": " + err.message, err.code === "session_expired" || err.code === "scope_changed");
      if (err.code === "invalid_request" || err.code === "invalid_id") return refusal(rid, "invalid_request", err.message, false);
      throw err;
    }
    // Anything else is a producer failure; main reports it without the raw message (no state paths).
    throw err;
  }
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  try {
    if (argv.length !== 2 || argv[0] !== "--cwd" || !path.isAbsolute(argv[1]))
      throw new StackError(
        "invalid_arguments",
        "Expected --cwd and one absolute Guild root",
      );
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      if (size > 65536)
        throw new StackError(
          "request_too_large",
          "Request exceeds 65536 bytes",
          413,
        );
      chunks.push(bytes);
    }
    let input: unknown;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new StackError("invalid_json", "Expected one JSON request");
    }
    const contract = readContractAction(input, stackReaderValidator());
    if (contract !== null) {
      process.stdout.write(JSON.stringify(contract) + "\n");
      return 0;
    }
    const facade = () => new StackFacade({
      root: argv[1],
      managed: loadManagedClaudeRuntime(argv[1],path.resolve(__dirname, "../.."),stackValidator()),
      packageRoot: path.resolve(__dirname, "../.."),
      validate: stackValidator(),
    });
    const read = projectReadAction(input, facade, stackReaderValidator());
    const output = JSON.stringify(read !== null ? read : facade().dispatch(input));
    if (Buffer.byteLength(output) > 1048576)
      throw new StackError(
        "response_too_large",
        "Response requires a narrower projection",
        413,
      );
    process.stdout.write(output + "\n");
    return 0;
  } catch (error) {
    const known = error instanceof StackError;
    process.stdout.write(
      JSON.stringify({
        error: {
          code: known ? error.code : "producer_failed",
          message: known ? error.message : "Packaged operation failed",
          retryable: false,
        },
      }) + "\n",
    );
    return 1;
  }
}
if (require.main === module)
  main().then((code) => {
    process.exitCode = code;
  });
