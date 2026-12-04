/**
 * The authorization table: who may do what to which kind of resource, as data,
 * and the one evaluator that reads it.
 *
 *   actor           lead (the T0 session), lane (a dispatched worker),
 *                   machinery (Guild's installed machinery agents)
 *   resource class  from the storage module: every storage area names one
 *   operation       read, write, call (run a project tool), approve (pin one)
 *
 * A cell is allow, ask or deny, or allow under named predicates that the caller
 * supplies. A predicate the caller did not supply is a deny: the table never
 * guesses. The evaluator returns the decision, the row it came from, and a
 * reason.
 *
 * This is a lexical check on what a tool call names. It stops mistakes by
 * cooperating agents; it is not a sandbox (SECURITY.md, "The authorization
 * table").
 */
import { RESOURCE_CLASSES, type ResourceClass } from "../state";

export const AUTHORIZATION_TABLE_SCHEMA = "guild.authorization_table.v1" as const;

export const ACTOR_KINDS = Object.freeze(["lead", "lane", "machinery"] as const);
export type ActorKind = (typeof ACTOR_KINDS)[number];

export const OPERATIONS = Object.freeze(["read", "write", "call", "approve"] as const);
export type Operation = (typeof OPERATIONS)[number];

/** The closed set of predicates a cell may name. */
export const PREDICATES = Object.freeze([
  "own_run",
  "own_lane_files",
  "machinery_contract",
  "context_manager_path",
  "not_tool_approval",
  "approval_pin_matches",
  "definition_lists_tool",
] as const);
export type Predicate = (typeof PREDICATES)[number];

/** Rows that ship before the behaviour they need, held off until it lands. */
export const AUTHORIZATION_SWITCHES = Object.freeze({
  /**
   * The lead writes the wiki only through harvest's journaled write. Off until
   * Knowledge core's journaled wiki writer lands; the gate migration turns it on.
   */
  lead_wiki_direct_write_deny: false,
});
export type AuthorizationSwitch = keyof typeof AUTHORIZATION_SWITCHES;

export type Cell =
  | { readonly effect: "allow" | "ask" | "deny"; readonly reason: string; readonly switch?: AuthorizationSwitch }
  | { readonly effect: "allow_if"; readonly predicates: readonly Predicate[]; readonly reason: string };

export interface AuthorizationRow {
  readonly id: string;
  readonly actor: ActorKind;
  readonly resource: ResourceClass;
  readonly operation: Operation;
  readonly cell: Cell;
}

const allow = (reason: string): Cell => Object.freeze({ effect: "allow", reason });
const ask = (reason: string): Cell => Object.freeze({ effect: "ask", reason });
const deny = (reason: string, sw?: AuthorizationSwitch): Cell =>
  Object.freeze({ effect: "deny", reason, ...(sw ? { switch: sw } : {}) });
const allowIf = (reason: string, ...predicates: Predicate[]): Cell =>
  Object.freeze({ effect: "allow_if", predicates: Object.freeze(predicates), reason });

/**
 * The table, one cell per (actor, resource class, operation). Read is allowed
 * everywhere: the table governs changes and execution.
 */
const WRITES: Readonly<Record<ActorKind, Readonly<Record<ResourceClass, Cell>>>> = {
  lead: {
    wiki: deny("the lead writes the wiki only through harvest's journaled write", "lead_wiki_direct_write_deny"),
    knowledge: allow("the lead writes candidates and memory"),
    definitions: allowIf("agents, skills and tools are written by the creation skills; a tool's approval is a person's step", "not_tool_approval"),
    run_record: allowIf("the lead writes its own run", "own_run"),
    run_artifact: allowIf("the lead writes its own run's evidence", "own_run"),
    config: ask("durable config changes are confirmed by the operator"),
    work_record: allow("the lead writes initiatives and analysis"),
    machine_local: allow("machine-local state is Guild's own"),
    project_tool: deny("a project tool is changed through its definition, not written directly"),
  },
  lane: {
    wiki: deny("a lane worker may not write the wiki; it stages a candidate for the lead to promote (KTD35)"),
    knowledge: allow("a lane worker stages candidates and memory"),
    definitions: deny("a lane worker does not write agents, skills or tools"),
    run_record: allowIf("a lane worker writes only its own lane's files", "own_lane_files"),
    run_artifact: allowIf("a lane worker writes only its own lane's files", "own_lane_files"),
    config: deny("a lane worker does not change durable config"),
    work_record: allow("a lane worker may record its work"),
    machine_local: allow("machine-local state is Guild's own"),
    project_tool: deny("a project tool is changed through its definition, not written directly"),
  },
  machinery: {
    wiki: deny("machinery agents never write the wiki"),
    knowledge: allowIf("machinery agents write knowledge only as their contract allows", "machinery_contract"),
    definitions: deny("machinery agents never write agents, skills or tools"),
    run_record: deny("machinery agents read the run record, never write it"),
    run_artifact: allowIf("machinery agents write run evidence only under context-manager's declared paths", "context_manager_path"),
    config: deny("machinery agents never change config"),
    work_record: allowIf("machinery agents write work records only as their contract allows", "machinery_contract"),
    machine_local: allow("machine-local state is Guild's own"),
    project_tool: deny("a project tool is changed through its definition, not written directly"),
  },
};

const CALLS: Readonly<Record<ActorKind, Cell>> = {
  lead: allowIf("the lead runs a project tool whose approval pin matches its definition", "approval_pin_matches"),
  lane: allowIf("a lane worker runs only pinned project tools its definition lists", "approval_pin_matches", "definition_lists_tool"),
  machinery: deny("machinery agents run no project tools"),
};

const APPROVE: Cell = deny("a tool's approval.json is written only by `guild tool approve`, run by a person at a terminal");

function buildTable(): readonly AuthorizationRow[] {
  const rows: AuthorizationRow[] = [];
  for (const actor of ACTOR_KINDS) {
    for (const resource of RESOURCE_CLASSES) {
      rows.push({ id: `${actor}.${resource}.read`, actor, resource, operation: "read", cell: allow("reads are not governed by the table") });
      rows.push({ id: `${actor}.${resource}.write`, actor, resource, operation: "write", cell: WRITES[actor][resource] });
      const isTool = resource === "project_tool";
      rows.push({
        id: `${actor}.${resource}.call`,
        actor,
        resource,
        operation: "call",
        cell: isTool ? CALLS[actor] : deny("only project tools are called"),
      });
      rows.push({
        id: `${actor}.${resource}.approve`,
        actor,
        resource,
        operation: "approve",
        cell: isTool ? APPROVE : deny("only project tools are approved"),
      });
    }
  }
  return Object.freeze(rows.map((r) => Object.freeze(r)));
}

export const AUTHORIZATION_TABLE: readonly AuthorizationRow[] = Object.freeze(buildTable());

const BY_KEY = new Map(AUTHORIZATION_TABLE.map((r) => [`${r.actor}|${r.resource}|${r.operation}`, r]));

/** Each predicate answers null when it holds, else why not. */
export type PredicateChecks = Partial<Readonly<Record<Predicate, () => string | null>>>;

export interface AuthorizationRequest {
  readonly actor: ActorKind;
  readonly resource: ResourceClass;
  readonly operation: Operation;
  readonly predicates?: PredicateChecks;
  /** What the call named, for the reason; a deny that has one reports it in place of the row's text. */
  readonly detail?: string;
  /** Override switches (tests, and the gate migration's rollout). */
  readonly switches?: Partial<Record<AuthorizationSwitch, boolean>>;
}

export interface AuthorizationDecision {
  readonly decision: "allow" | "ask" | "deny";
  readonly row: string;
  readonly reason: string;
}

/** The one evaluator. */
export function authorize(req: AuthorizationRequest): AuthorizationDecision {
  const row = BY_KEY.get(`${req.actor}|${req.resource}|${req.operation}`);
  if (row === undefined) {
    return { decision: "deny", row: "(none)", reason: `no row for ${req.actor} ${req.operation} ${req.resource}` };
  }
  const cell = row.cell;
  if (cell.effect === "allow_if") {
    for (const p of cell.predicates) {
      const check = req.predicates?.[p];
      if (check === undefined) return { decision: "deny", row: row.id, reason: `${cell.reason}: ${p} could not be checked` };
      const why = check();
      if (why !== null) return { decision: "deny", row: row.id, reason: why };
    }
    return { decision: "allow", row: row.id, reason: cell.reason };
  }
  if (cell.switch !== undefined) {
    const on = req.switches?.[cell.switch] ?? AUTHORIZATION_SWITCHES[cell.switch];
    if (!on) return { decision: "allow", row: row.id, reason: `${cell.switch} is switched off` };
  }
  return { decision: cell.effect, row: row.id, reason: cell.effect === "deny" && req.detail !== undefined ? req.detail : cell.reason };
}

// ── actor ──────────────────────────────────────────────────────────────────

/** The machinery agents the plugin ships (agents/*.md). */
export const MACHINERY_AGENTS = Object.freeze(["advisor", "context-manager", "developer", "team-lead"] as const);

/** The environment variables that mark a dispatched worker. */
const LANE_ENV_VARS = Object.freeze(["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"] as const);

export type ActorSource = "writer_grant" | "attempt_grant" | "session" | "lane_env" | "machinery_agent" | "no_session";

export interface Actor {
  readonly kind: ActorKind;
  readonly source: ActorSource;
  readonly run_id: string | null;
  readonly lane_id: string | null;
}

export interface ActorInputs {
  readonly env: Readonly<Record<string, string | undefined>>;
  /** On a logical run: the grant the caller presents (only its kind and scope are read). */
  readonly grant?: { readonly kind: "writer" | "attempt"; readonly run_id?: string | null; readonly execution_id?: string | null } | null;
  /** On a v1 run: the session path's authority for this process (Authority channel). */
  readonly session?: { readonly ok: true; readonly run_id: string } | { readonly ok: false } | null;
  /** The host's name for the agent making the call, when it reports one. */
  readonly agent_type?: string | null;
}

const set = (v: string | undefined): string | null => (typeof v === "string" && v.trim().length > 0 ? v : null);

/**
 * Who is making the call. A grant on a logical run decides first: the writer
 * grant is the lead's, an attempt grant a lane's. On a v1 run, a machinery
 * agent is named by the host; a process with a worker variable is a lane (the
 * environment is the lanes' fallback); otherwise the session path names the
 * lead and its run.
 */
export function resolveActor(inputs: ActorInputs): Actor {
  const env = inputs.env;
  if (inputs.grant?.kind === "writer") return { kind: "lead", source: "writer_grant", run_id: inputs.grant.run_id ?? null, lane_id: null };
  if (inputs.grant?.kind === "attempt") {
    return { kind: "lane", source: "attempt_grant", run_id: inputs.grant.run_id ?? null, lane_id: inputs.grant.execution_id ?? null };
  }
  const raw = inputs.agent_type ?? "";
  const agent = raw.startsWith("guild:") ? raw.slice("guild:".length) : raw;
  if ((MACHINERY_AGENTS as readonly string[]).includes(agent)) return { kind: "machinery", source: "machinery_agent", run_id: set(env["GUILD_RUN_ID"]), lane_id: null };
  if (LANE_ENV_VARS.some((k) => set(env[k]) !== null)) {
    return { kind: "lane", source: "lane_env", run_id: set(env["GUILD_RUN_ID"]), lane_id: set(env["GUILD_LANE_ID"]) ?? set(env["GUILD_TASK_ID"]) };
  }
  if (inputs.session?.ok === true) return { kind: "lead", source: "session", run_id: inputs.session.run_id, lane_id: null };
  return { kind: "lead", source: "no_session", run_id: null, lane_id: null };
}
