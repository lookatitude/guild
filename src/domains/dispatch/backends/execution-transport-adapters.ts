/**
 * src/domains/dispatch/backends/execution-transport-adapters.ts
 *
 * MH-04 — the BOUNDED adapters that carry the shipped substrates onto
 * `guild.execution.transports.v1`, plus the injected `HostRuntime` execution
 * dependency that selects between them.
 *
 * Each class here is a thin wrapper over an already-shipped seam:
 *
 *   PaneExecutionTransport      → any `PaneAdapter` (bespoke claude/codex/…
 *                                 AND the generic wrapped-CLI adapter)
 *   InProcessExecutionTransport → `InProcessTeamBackend` AND `SerialBackend`
 *   TmuxExecutionTransport      → tmux session mechanics
 *   RemoteExecutionTransport    → any `RemoteTransport` (mock / ssh)
 *
 * "Bounded adapter, not a duplicated host branch" is the load-bearing property:
 * ONE pane class serves every registered host kind, and ONE in-process class
 * serves both the Agent-tool backend and the serial floor. Adding a host adds a
 * registry row and an adapter — it never adds a branch here.
 *
 * Nothing in this file decides lifecycle state, gate outcomes, or policy (BR-04);
 * every method returns a closed `ExecutionOutcome` and never throws.
 */

import { types as nodeTypes } from "node:util";
import { EXECUTION_TRANSPORT_CONTRACT_VERSION, EXECUTION_TRANSPORT_SCHEMA_VERSION, executionOutcome, failedExecutionOutcome, isExecutionContractCompatible, isExecutionTransportId, isTeamDispatchScope, isTeamLaunchRequestLike, portHonoredInjection, redactExecutionDetail, resolveInjectionSupport, selectExecutionSubstrate, unsupportedExecutionOutcome, type ExecutionCapabilityProbe, type ExecutionHandle, type ExecutionObservationSink, type ExecutionOperation, type ExecutionOutcome, type ExecutionSpawnRequest, type ExecutionSubstrateRequest, type ExecutionSubstrateSelection, type ExecutionTransportId, type ExecutionTransportPort, type HostExecutionRuntime, type DefinitionRefLike, type TeamBackendLike, type TeamDispatchCollision, type TeamDispatchLaunch, type TeamDispatchPort, type TeamDispatchPreflight, type TeamDispatchPreflightFailure, type TeamDispatchSession, type TeamDispatchTarget, type TeamLaunchRequestLike, type TeamLaunchResultLike } from "./execution-transport-ports";
import { GUILD_DIR_NAME } from "../../state";

import { type ObservationGate, type TeamSessionCommandLike, type DefinitionLaneIdentityLike, NOOP_SINK, deliverObservation, BaseExecutionTransport, shellQuoteForDefinitionEvidence, carriesPreSpawnDefinitionProof, tmuxSpecialistPayload } from "./execution-transport-support";
export { type PaneExecutionTransportOpts, type InProcessExecutionTransportOpts, type TmuxExecutionTransportOpts, type TmuxAgentPaneProfile, type RemoteExecutionTransportOpts, type TeamSessionCommandLike, recordingObservationSink, PaneExecutionTransport, InProcessExecutionTransport, TMUX_AGENT_PANE_PROFILES, TmuxExecutionTransport, RemoteExecutionTransport } from "./execution-transport-support";

function generatedPrefixCarriesLaneIdentity(
  prefix: string,
  spec: DefinitionLaneIdentityLike,
  runId: string,
): boolean {
  const hasExport = (key: string): boolean => prefix.includes(`export ${key}=`);
  const hasExactExport = (key: string, value: string): boolean =>
    prefix.includes(`export ${key}=${shellQuoteForDefinitionEvidence(value)}; `);
  if (!hasExactExport("GUILD_RUN_ID", runId)) return false;
  if (!hasExactExport("GUILD_SPECIALIST", spec.name)) return false;
  if (spec.taskId !== undefined && spec.taskId.length > 0) {
    if (!hasExactExport("GUILD_TASK_ID", spec.taskId)) return false;
  } else if (hasExport("GUILD_TASK_ID")) {
    return false;
  }
  const assignment =
    spec.task_cell_assignment_path ?? `${GUILD_DIR_NAME}/runs/${runId}/tasks/${spec.name}.json`;
  if (!hasExactExport("GUILD_TASK_ASSIGNMENT", assignment)) return false;
  if (spec.task_cell_instance_id !== undefined && spec.task_cell_instance_id.length > 0) {
    if (!hasExactExport("GUILD_TASK_CELL_INSTANCE_ID", spec.task_cell_instance_id)) return false;
  } else if (hasExport("GUILD_TASK_CELL_INSTANCE_ID")) {
    return false;
  }
  return true;
}

function commandCarriesAndConsumesDefinitionRef(
  command: TeamSessionCommandLike | undefined,
  ref: DefinitionRefLike,
  spec: DefinitionLaneIdentityLike,
  runId: string,
): boolean {
  if (command?.argv === undefined) return false;
  try {
    const payload = tmuxSpecialistPayload(command.argv);
    if (payload === null) return false;
    const quoted = shellQuoteForDefinitionEvidence(JSON.stringify(ref));
    const exported = `export GUILD_DEFINITION_REF=${quoted};`;
    const consumed = `test "$GUILD_DEFINITION_REF" = ${quoted} ||`;
    return carriesPreSpawnDefinitionProof(
      payload,
      exported,
      consumed,
      (prefix) => generatedPrefixCarriesLaneIdentity(prefix, spec, runId),
    );
  } catch {
    return false;
  }
}

/**
 * Fix A (run-identity-and-dispatch): the session path's per-specialist
 * definition-forwarding proof, derived from the COMPOSED PLAN rather than
 * echoed from the request.
 *
 * A specialist's `definition_ref` appears on its plan entry ONLY when its own
 * pane command (the command immediately preceding that lane's
 * `select-pane -T <dispatch-key>` title) demonstrably carries the ref bytes —
 * the GUILD_DEFINITION_REF export including the exact `content_hash`. This is
 * what `reportLaunch`'s `portHonoredInjection` loop verifies on a DECLARING
 * port: a session backend that drops the ref yields an entry without it, and
 * the launch fails `invalid_request` instead of silently stripping the lane.
 */
interface TeamLaunchSpecialistLike {
  readonly name: string;
  readonly dispatch_key?: string;
  readonly taskId?: string;
  readonly task_cell_assignment_path?: string;
  readonly task_cell_instance_id?: string;
  readonly definition_ref?: DefinitionRefLike;
}

function isTeamLaunchSpecialistLike(value: unknown): value is TeamLaunchSpecialistLike {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as Record<string, unknown>)["name"] === "string"
  );
}

interface TeamLaunchSpecialistValidation {
  readonly specialists: readonly TeamLaunchSpecialistLike[];
  readonly request: TeamLaunchRequestLike | null;
  readonly error: string | null;
}

const DEFINITION_REF_KEYS = Object.freeze([
  "schema_version", "project_id", "layer", "kind", "id", "relative_path",
  "content_hash", "source_commit", "specialist_profile_hash",
  "specialist_type_hash", "skills",
] as const);
const PINNED_SKILL_KEYS = Object.freeze(["id", "relative_path", "content_hash"] as const);
const DEFINITION_LAYERS = new Set([
  "plugin-shipped", "dot-claude-agents", "project-guild", "umbrella-guild",
]);
const DEFINITION_KINDS = new Set(["agent", "skill"]);
const IDENTITY_TOKEN_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const CONTENT_HASH_RE = /^sha256:[0-9a-f]{64}$/;
const SOURCE_COMMIT_RE = /^[0-9a-f]{7,64}$/;
const IDENTITY_HASH_RE = /^[0-9a-f]{64}$/;
// eslint-disable-next-line no-control-regex
const DEFINITION_CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

function isPlainDefinitionData(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  if (nodeTypes.isProxy(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function exactDataRecord(
  value: unknown,
  keys: readonly string[],
): Record<string, unknown> | null {
  if (!isPlainDefinitionData(value)) return null;
  if (Object.getOwnPropertySymbols(value).length > 0) return null;
  const names = Object.getOwnPropertyNames(value);
  if (names.length !== keys.length || keys.some((key) => !names.includes(key))) return null;
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor)) return null;
    out[key] = descriptor.value;
  }
  return out;
}

function boundedDefinitionScalar(value: unknown, maxBytes: number): value is string {
  return typeof value === "string" && value.length > 0 &&
    !DEFINITION_CONTROL_RE.test(value) && Buffer.byteLength(value, "utf8") <= maxBytes;
}

function definitionIdentity(value: unknown, maxBytes = 128): value is string {
  return boundedDefinitionScalar(value, maxBytes) && IDENTITY_TOKEN_RE.test(value);
}

function definitionRelativePath(value: unknown): value is string {
  if (!boundedDefinitionScalar(value, 1024)) return false;
  if (value.includes("\\") || value.startsWith("/") || /^[A-Za-z]:/.test(value) || value.endsWith("/")) {
    return false;
  }
  return value.split("/").every((segment) => segment.length > 0 && segment !== "." && segment !== "..");
}

function layerMatchesDefinitionPath(layer: string, relativePath: string): boolean {
  const segments = relativePath.split("/");
  const hasClaude = segments.includes(".claude");
  const hasGuild = segments.includes(GUILD_DIR_NAME);
  if (hasClaude && hasGuild) return false;
  if (hasClaude) return layer === "dot-claude-agents";
  if (hasGuild) return layer === "project-guild" || layer === "umbrella-guild";
  return true;
}

function snapshotPinnedSkill(value: unknown): DefinitionRefLike["skills"][number] | null {
  const skill = exactDataRecord(value, PINNED_SKILL_KEYS);
  if (skill === null || !definitionIdentity(skill["id"]) ||
      !definitionRelativePath(skill["relative_path"]) ||
      typeof skill["content_hash"] !== "string" || !CONTENT_HASH_RE.test(skill["content_hash"])) {
    return null;
  }
  const segments = skill["relative_path"].split("/");
  const end = segments.length - 1;
  const underProjectSkills = segments[0] === GUILD_DIR_NAME && segments[1] === "skills";
  const underPluginSkills = segments[0] === "skills";
  if (end < 1 || segments[end] !== "SKILL.md" || segments[end - 1] !== skill["id"] ||
      (!underProjectSkills && !underPluginSkills)) return null;
  return Object.freeze({
    id: skill["id"],
    relative_path: skill["relative_path"],
    content_hash: skill["content_hash"],
  });
}

function snapshotPinnedSkills(value: unknown): readonly DefinitionRefLike["skills"][number][] | null {
  if (!Array.isArray(value) || nodeTypes.isProxy(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    return null;
  }
  const lengthDescriptor = Object.getOwnPropertyDescriptor(value, "length");
  if (lengthDescriptor === undefined || !("value" in lengthDescriptor) ||
      typeof lengthDescriptor.value !== "number" || !Number.isInteger(lengthDescriptor.value) ||
      lengthDescriptor.value < 0 || lengthDescriptor.value > 256) return null;
  if (Object.getOwnPropertySymbols(value).length > 0) return null;
  const names = Object.getOwnPropertyNames(value);
  if (names.length !== lengthDescriptor.value + 1) return null;
  const skills: DefinitionRefLike["skills"][number][] = [];
  const ids = new Set<string>();
  for (let index = 0; index < lengthDescriptor.value; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, index);
    if (descriptor === undefined || !("value" in descriptor)) return null;
    const skill = snapshotPinnedSkill(descriptor.value);
    if (skill === null || ids.has(skill.id)) return null;
    ids.add(skill.id);
    skills.push(skill);
  }
  return Object.freeze(skills);
}

/** Canonical-equivalent, fresh validation at the untrusted transport boundary. */
function snapshotDefinitionRef(value: unknown): DefinitionRefLike | null {
  try {
    const ref = exactDataRecord(value, DEFINITION_REF_KEYS);
    if (ref === null || ref["schema_version"] !== "guild.project_definition_ref.v1") return null;
    if (!definitionIdentity(ref["project_id"]) || !definitionIdentity(ref["id"]) ||
        typeof ref["layer"] !== "string" || !DEFINITION_LAYERS.has(ref["layer"]) ||
        typeof ref["kind"] !== "string" || !DEFINITION_KINDS.has(ref["kind"]) ||
        !definitionRelativePath(ref["relative_path"]) ||
        typeof ref["content_hash"] !== "string" || !CONTENT_HASH_RE.test(ref["content_hash"])) {
      return null;
    }
    if (ref["source_commit"] !== null &&
        (typeof ref["source_commit"] !== "string" || !SOURCE_COMMIT_RE.test(ref["source_commit"]))) {
      return null;
    }
    if (ref["kind"] === "agent") {
      if (typeof ref["specialist_profile_hash"] !== "string" ||
          !IDENTITY_HASH_RE.test(ref["specialist_profile_hash"]) ||
          typeof ref["specialist_type_hash"] !== "string" ||
          !IDENTITY_HASH_RE.test(ref["specialist_type_hash"])) return null;
    } else if (ref["specialist_profile_hash"] !== null || ref["specialist_type_hash"] !== null) {
      return null;
    }
    if (!layerMatchesDefinitionPath(ref["layer"], ref["relative_path"])) return null;
    const skills = snapshotPinnedSkills(ref["skills"]);
    if (skills === null) return null;
    return Object.freeze({
      schema_version: ref["schema_version"],
      project_id: ref["project_id"],
      layer: ref["layer"],
      kind: ref["kind"],
      id: ref["id"],
      relative_path: ref["relative_path"],
      content_hash: ref["content_hash"],
      source_commit: ref["source_commit"] as string | null,
      specialist_profile_hash: ref["specialist_profile_hash"] as string | null,
      specialist_type_hash: ref["specialist_type_hash"] as string | null,
      skills,
    });
  } catch {
    return null;
  }
}

function snapshotTeamLaunchRequest(value: unknown): TeamLaunchRequestLike | null {
  try {
    if (value === null || typeof value !== "object" || nodeTypes.isProxy(value)) return null;
    if (Object.getOwnPropertySymbols(value).length > 0) return null;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const names = Object.getOwnPropertyNames(value);
    if (names.some((name) => !("value" in descriptors[name]))) return null;
    const data = Object.fromEntries(
      names.map((name) => [name, (descriptors[name] as PropertyDescriptor & { value: unknown }).value]),
    ) as Record<string, unknown>;
    if (
      typeof data["slug"] !== "string" ||
      typeof data["runId"] !== "string" ||
      typeof data["cwd"] !== "string" ||
      typeof data["targetName"] !== "string" ||
      typeof data["mode"] !== "string" ||
      typeof data["dryRun"] !== "boolean" ||
      !Array.isArray(data["specialists"]) ||
      nodeTypes.isProxy(data["specialists"])
    ) return null;
    const list = data["specialists"];
    if (Object.getPrototypeOf(list) !== Array.prototype || Object.getOwnPropertySymbols(list).length > 0) {
      return null;
    }
    const lengthDescriptor = Object.getOwnPropertyDescriptor(list, "length");
    if (lengthDescriptor === undefined || !("value" in lengthDescriptor) ||
        typeof lengthDescriptor.value !== "number" || !Number.isInteger(lengthDescriptor.value) ||
        lengthDescriptor.value < 0) return null;
    const specialists: unknown[] = [];
    for (let index = 0; index < lengthDescriptor.value; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(list, index);
      if (descriptor === undefined || !("value" in descriptor)) return null;
      specialists.push(descriptor.value);
    }
    return Object.freeze({
      ...data,
      specialists: Object.freeze(specialists),
    }) as TeamLaunchRequestLike;
  } catch {
    return null;
  }
}

function validateTeamLaunchSpecialists(
  request: TeamLaunchRequestLike,
): TeamLaunchSpecialistValidation {
  try {
    const specialists: TeamLaunchSpecialistLike[] = [];
    const launchSpecialists: unknown[] = [];
    const seen = new Set<string>();
    for (const candidate of request.specialists) {
      if (candidate === null || typeof candidate !== "object") {
        launchSpecialists.push(candidate);
        continue;
      }
      if (nodeTypes.isProxy(candidate)) {
        return {
          specialists: [],
          request: null,
          error: "a specialist proxy cannot cross the dispatch boundary",
        };
      }
      const candidatePrototype = Object.getPrototypeOf(candidate);
      if (candidatePrototype !== Object.prototype && candidatePrototype !== null) {
        return {
          specialists: [],
          request: null,
          error: "a specialist object requires a plain data prototype",
        };
      }
      const descriptors = Object.getOwnPropertyDescriptors(candidate);
      const names = Object.getOwnPropertyNames(candidate);
      if (Object.getOwnPropertySymbols(candidate).length > 0 ||
          names.some((name) => !("value" in descriptors[name]))) {
        return {
          specialists: [],
          request: null,
          error: "a specialist requires own data properties, not accessors or symbols",
        };
      }
      const data = Object.fromEntries(
        names.map((name) => [name, (descriptors[name] as PropertyDescriptor & { value: unknown }).value]),
      ) as Record<string, unknown>;
      if (typeof data["name"] !== "string") {
        if (data["definition_ref"] !== undefined) {
          return {
            specialists: [],
            request: null,
            error: "a definition-bearing specialist requires a string name",
          };
        }
        launchSpecialists.push(candidate);
        continue;
      }
      const name = data["name"];
      const dispatchKeyValue = data["dispatch_key"];
      if (name.length === 0) {
        return { specialists: [], request: null, error: "a named specialist requires a non-empty name" };
      }
      if (
        dispatchKeyValue !== undefined &&
        (typeof dispatchKeyValue !== "string" || dispatchKeyValue.length === 0)
      ) {
        return {
          specialists: [],
          request: null,
          error: `specialist ${name} has an invalid dispatch_key`,
        };
      }
      const key = dispatchKeyValue === undefined ? name : dispatchKeyValue as string;
      if (seen.has(key)) {
        return {
          specialists: [],
          request: null,
          error: `duplicate specialist dispatch identity ${key}`,
        };
      }
      seen.add(key);
      const rawDefinitionRef = data["definition_ref"];
      const definitionRef = rawDefinitionRef === undefined
        ? undefined
        : snapshotDefinitionRef(rawDefinitionRef);
      if (rawDefinitionRef !== undefined && definitionRef === null) {
        return {
          specialists: [],
          request: null,
          error: `specialist ${name} has an invalid definition_ref`,
        };
      }
      const snapshot = Object.freeze({
        ...data,
        name,
        ...(dispatchKeyValue === undefined ? {} : { dispatch_key: dispatchKeyValue }),
        ...(data["taskId"] === undefined ? {} : { taskId: data["taskId"] }),
        ...(data["task_cell_assignment_path"] === undefined
          ? {}
          : { task_cell_assignment_path: data["task_cell_assignment_path"] }),
        ...(data["task_cell_instance_id"] === undefined
          ? {}
          : { task_cell_instance_id: data["task_cell_instance_id"] }),
        ...(definitionRef === undefined ? {} : { definition_ref: definitionRef }),
      }) as TeamLaunchSpecialistLike;
      specialists.push(snapshot);
      launchSpecialists.push(snapshot);
    }
    const launchRequest = Object.freeze({
      ...request,
      specialists: Object.freeze(launchSpecialists),
    }) as TeamLaunchRequestLike;
    return { specialists: Object.freeze(specialists), request: launchRequest, error: null };
  } catch {
    return {
      specialists: [],
      request: null,
      error: "the team launch request could not be snapshotted safely",
    };
  }
}

function teamSpecialistDispatchKey(specialist: TeamLaunchSpecialistLike): string {
  return specialist.dispatch_key === undefined ? specialist.name : specialist.dispatch_key;
}

function uniqueDispatchPlanEntry(
  plan: readonly unknown[] | null,
  dispatchKey: string,
): Record<string, unknown> | undefined {
  try {
    if (plan === null || nodeTypes.isProxy(plan)) return undefined;
    const lengthDescriptor = Object.getOwnPropertyDescriptor(plan, "length");
    if (lengthDescriptor === undefined || !("value" in lengthDescriptor) ||
        typeof lengthDescriptor.value !== "number" || !Number.isInteger(lengthDescriptor.value) ||
        lengthDescriptor.value < 0) return undefined;
    let match: Record<string, unknown> | undefined;
    for (let index = 0; index < lengthDescriptor.value; index += 1) {
      const itemDescriptor = Object.getOwnPropertyDescriptor(plan, index);
      if (itemDescriptor === undefined || !("value" in itemDescriptor)) return undefined;
      const entry = itemDescriptor.value;
      if (entry === null || typeof entry !== "object") continue;
      if (nodeTypes.isProxy(entry) || Object.getOwnPropertySymbols(entry).length > 0) return undefined;
      const descriptors = Object.getOwnPropertyDescriptors(entry);
      const names = Object.getOwnPropertyNames(entry);
      if (names.some((name) => !("value" in descriptors[name]))) return undefined;
      const data = Object.fromEntries(
        names.map((name) => [name, (descriptors[name] as PropertyDescriptor & { value: unknown }).value]),
      ) as Record<string, unknown>;
      if (data["name"] !== dispatchKey) continue;
      if (match !== undefined) return undefined;
      match = data;
    }
    return match;
  } catch {
    return undefined;
  }
}

function sessionDefinitionPlan(
  specialists: readonly unknown[],
  commands: readonly TeamSessionCommandLike[],
  runId: string,
): readonly unknown[] {
  return specialists.filter(isTeamLaunchSpecialistLike).map((s) => {
    const key = teamSpecialistDispatchKey(s);
    const titleLikeIndexes: number[] = [];
    const titleIndexes: number[] = [];
    for (let i = 0; i < commands.length; i++) {
      const argv = commands[i]?.argv;
      if (
        argv !== undefined &&
        argv.length >= 4 &&
        argv[0] === "tmux" &&
        argv[1] === "select-pane" &&
        argv[2] === "-T" &&
        argv[3] === key
      ) {
        titleLikeIndexes.push(i);
        if (argv.length === 4) titleIndexes.push(i);
      }
    }
    const titleIndex =
      titleLikeIndexes.length === 1 && titleIndexes.length === 1
        ? titleIndexes[0]
        : -1;
    const paneCommand = titleIndex > 0 ? commands[titleIndex - 1] : undefined;
    const carried =
      s.definition_ref !== undefined &&
      commandCarriesAndConsumesDefinitionRef(paneCommand, s.definition_ref, s, runId);
    return {
      name: key,
      ...(carried ? { definition_ref: s.definition_ref } : {}),
    };
  });
}

export interface TeamSessionPlanLike {
  readonly mode: string;
  readonly targetName: string;
  readonly commands: readonly TeamSessionCommandLike[];
}

function snapshotSessionPlan(value: unknown): TeamSessionPlanLike | null {
  try {
    if (!isPlainDefinitionData(value)) return null;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const names = Object.getOwnPropertyNames(value);
    if (Object.getOwnPropertySymbols(value).length > 0 ||
        names.some((name) => !("value" in descriptors[name]))) return null;
    const data = Object.fromEntries(
      names.map((name) => [name, (descriptors[name] as PropertyDescriptor & { value: unknown }).value]),
    ) as Record<string, unknown>;
    if (typeof data["mode"] !== "string" || typeof data["targetName"] !== "string" ||
        !Array.isArray(data["commands"]) || nodeTypes.isProxy(data["commands"]) ||
        Object.getPrototypeOf(data["commands"]) !== Array.prototype) return null;
    const commandsValue = data["commands"];
    const lengthDescriptor = Object.getOwnPropertyDescriptor(commandsValue, "length");
    if (lengthDescriptor === undefined || !("value" in lengthDescriptor) ||
        typeof lengthDescriptor.value !== "number" || !Number.isInteger(lengthDescriptor.value) ||
        lengthDescriptor.value < 0) return null;
    const commands: TeamSessionCommandLike[] = [];
    for (let index = 0; index < lengthDescriptor.value; index += 1) {
      const itemDescriptor = Object.getOwnPropertyDescriptor(commandsValue, index);
      if (itemDescriptor === undefined || !("value" in itemDescriptor) ||
          !isPlainDefinitionData(itemDescriptor.value)) return null;
      const commandDescriptors = Object.getOwnPropertyDescriptors(itemDescriptor.value);
      const commandNames = Object.getOwnPropertyNames(itemDescriptor.value);
      if (Object.getOwnPropertySymbols(itemDescriptor.value).length > 0 ||
          commandNames.some((name) => !("value" in commandDescriptors[name]))) return null;
      const command = Object.fromEntries(
        commandNames.map((name) => [
          name,
          (commandDescriptors[name] as PropertyDescriptor & { value: unknown }).value,
        ]),
      ) as Record<string, unknown>;
      if (typeof command["display"] !== "string") return null;
      let argv: readonly string[] | undefined;
      if (command["argv"] !== undefined) {
        if (!Array.isArray(command["argv"]) || nodeTypes.isProxy(command["argv"]) ||
            Object.getPrototypeOf(command["argv"]) !== Array.prototype) return null;
        const argvValue = command["argv"];
        const argvLength = Object.getOwnPropertyDescriptor(argvValue, "length");
        if (argvLength === undefined || !("value" in argvLength) ||
            typeof argvLength.value !== "number" || !Number.isInteger(argvLength.value) ||
            argvLength.value < 0) return null;
        const copiedArgv: string[] = [];
        for (let argIndex = 0; argIndex < argvLength.value; argIndex += 1) {
          const argDescriptor = Object.getOwnPropertyDescriptor(argvValue, argIndex);
          if (argDescriptor === undefined || !("value" in argDescriptor) ||
              typeof argDescriptor.value !== "string") return null;
          copiedArgv.push(argDescriptor.value);
        }
        argv = Object.freeze(copiedArgv);
      }
      commands.push(Object.freeze({
        ...command,
        ...(argv === undefined ? {} : { argv }),
        display: command["display"],
      }) as TeamSessionCommandLike);
    }
    return Object.freeze({
      ...data,
      mode: data["mode"],
      targetName: data["targetName"],
      commands: Object.freeze(commands),
    }) as TeamSessionPlanLike;
  } catch {
    return null;
  }
}

export interface TeamSessionSpawnOutcomeLike {
  readonly ok: boolean;
  readonly failedCommand: TeamSessionCommandLike | null;
  readonly stderr: string;
  readonly orchestratorPaneId: string;
  readonly teammatePaneIds: Record<string, string>;
}

export interface TeamSessionPreflightLike {
  readonly ok: boolean;
  readonly failures: ReadonlyArray<{
    specialist: string;
    hostKind: string;
    message: string;
  }>;
}

/**
 * The OPTIONAL session half of a team backend: a substrate that owns an
 * addressable session namespace (availability, target collision, per-host
 * preflight, current session identity, and a plan/spawn split that keeps the
 * exact failed command). `TmuxTeamBackend` satisfies it structurally; the
 * in-process and remote backends do NOT, and their dispatch ports answer those
 * operations `unsupported` rather than faking a session they do not own.
 */
export interface TeamSessionSeamLike {
  sessionExists(name: string): boolean;
  windowExists(name: string): boolean;
  currentSessionName(): string | null;
  preflight(
    specialists: readonly unknown[],
    orchestratorHostKind?: string
  ): TeamSessionPreflightLike;
  plan(request: TeamLaunchRequestLike): TeamSessionPlanLike;
  spawn(plan: TeamSessionPlanLike): TeamSessionSpawnOutcomeLike;
}

export interface TeamDispatchExecutionTransportOpts {
  readonly backend: TeamBackendLike;
  readonly transport_id: Extract<
    ExecutionTransportId,
    "in-process" | "serial" | "tmux" | "cmux" | "remote"
  >;
  /** Present only for substrates that own an addressable session (tmux). */
  readonly session?: TeamSessionSeamLike;
  readonly sink?: ExecutionObservationSink;
  /** Opt-in only after this substrate demonstrably carries the exact ref. */
  readonly supports_definition_injection?: boolean;
}

/**
 * The RUN-SCOPED dispatch seam — one bounded adapter for every team substrate.
 *
 * This is what the production launcher resolves through `transportFor()`: the
 * in-process rung, the remote rung and the tmux rung are the SAME class over
 * three injected backends, not three branches. The tmux rung additionally
 * receives the session seam, which is the only difference between them.
 *
 * It stays a transport (BR-04): it reports availability, collision, preflight
 * facts, session identity and what a launch DID. It never decides whether a
 * collision should abort a run, whether a preflight failure is acceptable, or
 * what any of it means for a lifecycle, a gate, a receipt or a support claim.
 */
export class TeamDispatchExecutionTransport
  extends BaseExecutionTransport
  implements TeamDispatchPort
{
  readonly transport_id: ExecutionTransportId;
  readonly dispatch_kind: string;
  override readonly supports_definition_injection: true | undefined = undefined;
  /**
   * The seven generic operations this substrate performs. The dispatch surface
   * below reports under the SAME closed vocabulary — a read is a `probe`, the
   * launch is a `spawn` — because a port may not invent an eighth operation.
   */
  protected readonly supported: ReadonlySet<ExecutionOperation> = new Set<ExecutionOperation>([
    "spawn",
  ]);
  protected readonly unsupportedDetail =
    "a dispatch transport performs run-scoped launches; it holds no per-lane channel";
  private readonly backend: TeamBackendLike;
  private readonly session: TeamSessionSeamLike | null;

  constructor(opts: TeamDispatchExecutionTransportOpts) {
    super(opts.sink);
    this.backend = opts.backend;
    this.transport_id = opts.transport_id;
    this.supports_definition_injection = opts.supports_definition_injection === true ? true : undefined;
    this.session = opts.session === undefined ? null : opts.session;
    let kind: unknown;
    try {
      kind = opts.backend.kind;
    } catch {
      kind = undefined;
    }
    this.dispatch_kind = typeof kind === "string" ? kind : opts.transport_id;
  }

  private unsupportedRead<T>(detail: string): ExecutionOutcome<T> {
    return this.observed(unsupportedExecutionOutcome<T>(this.transport_id, "probe", detail));
  }

  available(): ExecutionOutcome<undefined> {
    let ok: unknown;
    try {
      ok = this.backend.isAvailable();
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<undefined>(
          this.transport_id,
          "probe",
          err,
          "transport_unavailable",
          { dispatch_kind: this.dispatch_kind }
        )
      );
    }
    if (ok !== true) {
      return this.observed(
        executionOutcome<undefined>({
          operation: "probe",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "transport_unavailable",
          detail: `backend ${this.dispatch_kind} reports itself unavailable`,
          facts: { dispatch_kind: this.dispatch_kind, available: false },
        })
      );
    }
    return this.observed(
      executionOutcome<undefined>({
        operation: "probe",
        transport_id: this.transport_id,
        status: "succeeded",
        facts: { dispatch_kind: this.dispatch_kind, available: true },
      })
    );
  }

  collision(target: TeamDispatchTarget): ExecutionOutcome<TeamDispatchCollision> {
    const session = this.session;
    if (session === null) {
      return this.unsupportedRead<TeamDispatchCollision>(
        `the ${this.dispatch_kind} substrate owns no addressable session namespace`
      );
    }
    if (
      target === null ||
      typeof target !== "object" ||
      typeof target.target_name !== "string" ||
      !isTeamDispatchScope(target.scope)
    ) {
      return this.observed(
        executionOutcome<TeamDispatchCollision>({
          operation: "probe",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: "a collision probe requires a target name and a session|window scope",
        })
      );
    }
    let exists: unknown;
    try {
      exists =
        target.scope === "window"
          ? session.windowExists(target.target_name)
          : session.sessionExists(target.target_name);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchCollision>(
          this.transport_id,
          "probe",
          err,
          "transport_unavailable",
          { dispatch_kind: this.dispatch_kind, target_scope: target.scope }
        )
      );
    }
    const value: TeamDispatchCollision = {
      target_name: target.target_name,
      scope: target.scope,
      exists: exists === true,
    };
    return this.observed(
      executionOutcome<TeamDispatchCollision>({
        operation: "probe",
        transport_id: this.transport_id,
        status: "succeeded",
        value,
        facts: {
          dispatch_kind: this.dispatch_kind,
          target_name: value.target_name,
          target_scope: value.scope,
          target_exists: value.exists,
        },
      })
    );
  }

  preflight(request: TeamLaunchRequestLike): ExecutionOutcome<TeamDispatchPreflight> {
    const session = this.session;
    if (session === null) {
      return this.unsupportedRead<TeamDispatchPreflight>(
        `the ${this.dispatch_kind} substrate opens no host panes to preflight`
      );
    }
    if (!isTeamLaunchRequestLike(request)) {
      return this.observed(
        executionOutcome<TeamDispatchPreflight>({
          operation: "probe",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: "a preflight probe requires a team launch request",
        })
      );
    }
    let raw: unknown;
    try {
      raw = session.preflight(request.specialists, request.orchestratorHostKind);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchPreflight>(
          this.transport_id,
          "probe",
          err,
          "transport_unavailable",
          { dispatch_kind: this.dispatch_kind }
        )
      );
    }
    const failures: TeamDispatchPreflightFailure[] = [];
    let reportedOk = false;
    try {
      const record = (raw ?? {}) as { ok?: unknown; failures?: unknown };
      reportedOk = record.ok === true;
      const list = Array.isArray(record.failures) ? record.failures : [];
      for (const entry of list) {
        const failure = (entry ?? {}) as {
          specialist?: unknown;
          hostKind?: unknown;
          message?: unknown;
        };
        failures.push({
          specialist:
            typeof failure.specialist === "string" ? failure.specialist : "(unknown specialist)",
          host_kind: typeof failure.hostKind === "string" ? failure.hostKind : "(unknown host)",
          message: typeof failure.message === "string" ? failure.message : "(no message)",
        });
      }
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchPreflight>(
          this.transport_id,
          "probe",
          err,
          "invalid_request",
          { dispatch_kind: this.dispatch_kind }
        )
      );
    }
    // The PROBE succeeded even when the host dependencies did not: what an unmet
    // dependency means for the run is the caller's decision, never a transport's.
    const ok = reportedOk && failures.length === 0;
    return this.observed(
      executionOutcome<TeamDispatchPreflight>({
        operation: "probe",
        transport_id: this.transport_id,
        status: "succeeded",
        value: { ok, failures },
        facts: {
          dispatch_kind: this.dispatch_kind,
          preflight_ok: ok,
          preflight_failure_count: failures.length,
        },
      })
    );
  }

  sessionIdentity(): ExecutionOutcome<TeamDispatchSession> {
    const session = this.session;
    if (session === null) {
      return this.unsupportedRead<TeamDispatchSession>(
        `the ${this.dispatch_kind} substrate has no current session identity`
      );
    }
    let name: unknown;
    try {
      name = session.currentSessionName();
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchSession>(
          this.transport_id,
          "probe",
          err,
          "transport_unavailable",
          { dispatch_kind: this.dispatch_kind }
        )
      );
    }
    const session_name = typeof name === "string" && name.length > 0 ? name : null;
    return this.observed(
      executionOutcome<TeamDispatchSession>({
        operation: "probe",
        transport_id: this.transport_id,
        status: "succeeded",
        value: { session_name },
        facts: { dispatch_kind: this.dispatch_kind, session_name },
      })
    );
  }

  launch(request: TeamLaunchRequestLike): ExecutionOutcome<TeamDispatchLaunch> {
    const requestSnapshot = snapshotTeamLaunchRequest(request);
    if (requestSnapshot === null) {
      return this.observed(
        executionOutcome<TeamDispatchLaunch>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: "a run-scoped dispatch requires a team launch request",
        })
      );
    }
    const specialistValidation = validateTeamLaunchSpecialists(requestSnapshot);
    if (specialistValidation.error !== null || specialistValidation.request === null) {
      return this.observed(
        executionOutcome<TeamDispatchLaunch>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: specialistValidation.error ?? "the team launch request could not be snapshotted safely",
          facts: { dispatch_kind: this.dispatch_kind, substrate_spawned: false },
        })
      );
    }
    for (const specialist of specialistValidation.specialists) {
      if (specialist.definition_ref === undefined) continue;
      const verdict = resolveInjectionSupport(
        { definition_ref: specialist.definition_ref },
        this
      );
      if (verdict.kind === "refuse") {
        return this.observed(
          executionOutcome<TeamDispatchLaunch>({
            operation: "spawn",
            transport_id: this.transport_id,
            status: verdict.status,
            reason_code: verdict.reason_code,
            detail: `transport ${this.transport_id} does not declare definition injection for ${specialist.name}`,
            facts: { dispatch_kind: this.dispatch_kind, specialist: specialist.name },
          })
        );
      }
    }
    // Deliberately NO implicit availability probe: a dry run must never touch the
    // substrate, and the caller owns when — and whether — availability is probed.
    if (this.session !== null && requestSnapshot.dryRun !== true) {
      return this.launchThroughSession(
        this.session,
        specialistValidation.request,
        specialistValidation.specialists,
      );
    }
    return this.launchThroughBackend(
      specialistValidation.request,
      specialistValidation.specialists,
    );
  }

  /** The generic path: the backend performs the whole run-scoped launch. */
  private launchThroughBackend(
    request: TeamLaunchRequestLike,
    specialists: readonly TeamLaunchSpecialistLike[],
  ): ExecutionOutcome<TeamDispatchLaunch> {
    let result: TeamLaunchResultLike;
    try {
      result = this.backend.launch(request);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchLaunch>(
          this.transport_id,
          "spawn",
          err,
          "spawn_failed",
          { dispatch_kind: this.dispatch_kind }
        )
      );
    }
    let value: TeamDispatchLaunch;
    try {
      value = this.normalizeLaunchResult(result, null, null);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchLaunch>(
          this.transport_id,
          "spawn",
          err,
          "invalid_request",
          { dispatch_kind: this.dispatch_kind }
        )
      );
    }
    return this.reportLaunch(value, request, specialists);
  }

  /**
   * The session path: `plan()` then `spawn(plan)` — the same two calls the
   * shipped backend's own `launch()` makes, kept SPLIT so the exact failed
   * command and its stderr survive as typed fields instead of being folded into
   * prose the caller would have to parse back out.
   */
  private launchThroughSession(
    session: TeamSessionSeamLike,
    request: TeamLaunchRequestLike,
    specialists: readonly TeamLaunchSpecialistLike[],
  ): ExecutionOutcome<TeamDispatchLaunch> {
    let rawPlan: TeamSessionPlanLike;
    try {
      rawPlan = session.plan(request);
    } catch (err) {
      // plan() only composes commands; spawn() has not been called.
      return this.observed(
        failedExecutionOutcome<TeamDispatchLaunch>(
          this.transport_id,
          "spawn",
          err,
          "spawn_failed",
          { dispatch_kind: this.dispatch_kind, substrate_spawned: false }
        )
      );
    }
    const plan = snapshotSessionPlan(rawPlan);
    if (plan === null) {
      return this.observed(
        executionOutcome<TeamDispatchLaunch>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "invalid_request",
          detail: "the session plan could not be snapshotted safely",
          facts: { dispatch_kind: this.dispatch_kind, substrate_spawned: false },
        })
      );
    }
    const planned: string[] = [];
    try {
      const commands = plan === null || plan === undefined ? null : plan.commands;
      if (Array.isArray(commands)) {
        for (const command of commands) {
          if (command !== null && command !== undefined && typeof command.display === "string") {
            planned.push(command.display);
          }
        }
      }
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchLaunch>(
          this.transport_id,
          "spawn",
          err,
          "invalid_request",
          { dispatch_kind: this.dispatch_kind }
        )
      );
    }

    let definitionPlan: readonly unknown[];
    try {
      definitionPlan = sessionDefinitionPlan(specialists, plan.commands, request.runId);
      if (this.supports_definition_injection === true) {
        for (const specialist of specialists) {
          if (specialist.definition_ref === undefined) continue;
          const dispatchKey = teamSpecialistDispatchKey(specialist);
          const forwarded = uniqueDispatchPlanEntry(definitionPlan, dispatchKey);
          if (!portHonoredInjection(
            { definition_ref: specialist.definition_ref },
            forwarded === undefined
              ? undefined
              : { definition_ref: forwarded["definition_ref"] as typeof specialist.definition_ref }
          )) {
            return this.observed(
              executionOutcome<TeamDispatchLaunch>({
                operation: "spawn",
                transport_id: this.transport_id,
                status: "failed",
                reason_code: "invalid_request",
                detail: `declaring transport would drop or change definition_ref for ${dispatchKey}`,
                facts: {
                  dispatch_kind: this.dispatch_kind,
                  planned_command_count: planned.length,
                  substrate_spawned: false,
                },
              })
            );
          }
        }
      }
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchLaunch>(
          this.transport_id,
          "spawn",
          err,
          "invalid_request",
          { dispatch_kind: this.dispatch_kind, substrate_spawned: false }
        )
      );
    }

    let outcome: TeamSessionSpawnOutcomeLike;
    try {
      outcome = session.spawn(plan);
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchLaunch>(
          this.transport_id,
          "spawn",
          err,
          "spawn_failed",
          { dispatch_kind: this.dispatch_kind, planned_command_count: planned.length }
        )
      );
    }

    let value: TeamDispatchLaunch;
    try {
      const ok = outcome !== null && outcome !== undefined && outcome.ok === true;
      const failedCommand =
        outcome !== null &&
        outcome !== undefined &&
        outcome.failedCommand !== null &&
        outcome.failedCommand !== undefined &&
        typeof outcome.failedCommand.display === "string"
          ? outcome.failedCommand.display
          : null;
      const stderr =
        outcome !== null && outcome !== undefined && typeof outcome.stderr === "string"
          ? outcome.stderr
          : "";
      // Redacted but NOT truncated: this is the operator-facing stderr, and a
      // bounded `detail` already carries the boundary's own summary.
      const failureDetail = ok ? null : redactExecutionDetail(stderr);
      const paneIds: Record<string, string> = {};
      const rawPanes =
        outcome === null || outcome === undefined ? null : outcome.teammatePaneIds;
      if (rawPanes !== null && rawPanes !== undefined && typeof rawPanes === "object") {
        for (const key of Object.keys(rawPanes as Record<string, unknown>)) {
          const paneId = (rawPanes as Record<string, unknown>)[key];
          if (typeof paneId === "string") paneIds[key] = paneId;
        }
      }
      value = {
        kind: this.dispatch_kind,
        ok,
        planned_commands: planned,
        orchestrator_pane_id:
          outcome !== null &&
          outcome !== undefined &&
          typeof outcome.orchestratorPaneId === "string"
            ? outcome.orchestratorPaneId
            : null,
        teammate_pane_ids: paneIds,
        notes: ok
          ? []
          : [`tmux command failed: ${failedCommand ?? "(unknown)"}`, stderr].filter(
              (note) => note.length > 0
            ),
        // Fix A: the forwarding proof for declaring ports (see
        // sessionDefinitionPlan) — previously null, which made definition
        // carriage unverifiable (and hence undeclarable) on this substrate.
        dispatch_plan: definitionPlan,
        parallelism: null,
        failed_command: failedCommand,
        failure_detail: failureDetail,
      };
    } catch (err) {
      return this.observed(
        failedExecutionOutcome<TeamDispatchLaunch>(
          this.transport_id,
          "spawn",
          err,
          "invalid_request",
          { dispatch_kind: this.dispatch_kind }
        )
      );
    }
    return this.reportLaunch(value, request, specialists);
  }

  /** Map an already-normalized launch onto the closed outcome vocabulary. */
  private reportLaunch(
    value: TeamDispatchLaunch,
    request: TeamLaunchRequestLike,
    specialists: readonly TeamLaunchSpecialistLike[],
  ): ExecutionOutcome<TeamDispatchLaunch> {
    const facts = {
      dispatch_kind: this.dispatch_kind,
      launch_ok: value.ok,
      dry_run: request.dryRun === true,
      planned_command_count: value.planned_commands.length,
      dispatch_plan_size: value.dispatch_plan === null ? 0 : value.dispatch_plan.length,
      teammate_pane_count: Object.keys(value.teammate_pane_ids).length,
    };
    if (!value.ok) {
      return this.observed(
        executionOutcome<TeamDispatchLaunch>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: "failed",
          reason_code: "spawn_failed",
          detail:
            value.failure_detail !== null && value.failure_detail.length > 0
              ? value.failure_detail
              : value.notes.join(" | "),
          value,
          facts,
        })
      );
    }
    if (this.supports_definition_injection === true) {
      for (const specialist of specialists) {
        if (specialist.definition_ref === undefined) continue;
        const dispatchKey = teamSpecialistDispatchKey(specialist);
        const forwarded = uniqueDispatchPlanEntry(value.dispatch_plan, dispatchKey);
        if (!portHonoredInjection(
          { definition_ref: specialist.definition_ref },
          forwarded === undefined ? undefined : { definition_ref: forwarded["definition_ref"] as typeof specialist.definition_ref }
        )) {
          return this.observed(
            executionOutcome<TeamDispatchLaunch>({
              operation: "spawn",
              transport_id: this.transport_id,
              status: "failed",
              reason_code: "invalid_request",
              detail: `declaring transport dropped or changed definition_ref for ${dispatchKey}`,
              value,
              facts,
            })
          );
        }
      }
    }
    return this.observed(
      executionOutcome<TeamDispatchLaunch>({
        operation: "spawn",
        transport_id: this.transport_id,
        status: "succeeded",
        value,
        facts,
      })
    );
  }

  /** Defensive projection of an untrusted backend launch result. */
  private normalizeLaunchResult(
    result: TeamLaunchResultLike,
    failedCommand: string | null,
    failureDetail: string | null
  ): TeamDispatchLaunch {
    const record = (result ?? {}) as unknown as Record<string, unknown>;
    const planned: string[] = [];
    const rawPlanned = record["plannedCommands"];
    if (Array.isArray(rawPlanned)) {
      for (const command of rawPlanned) if (typeof command === "string") planned.push(command);
    }
    const notes: string[] = [];
    const rawNotes = record["notes"];
    if (Array.isArray(rawNotes)) {
      for (const note of rawNotes) if (typeof note === "string") notes.push(note);
    }
    const paneIds: Record<string, string> = {};
    const rawPanes = record["teammatePaneIds"];
    if (rawPanes !== null && rawPanes !== undefined && typeof rawPanes === "object") {
      for (const key of Object.keys(rawPanes as Record<string, unknown>)) {
        const paneId = (rawPanes as Record<string, unknown>)[key];
        if (typeof paneId === "string") paneIds[key] = paneId;
      }
    }
    const orchestrator = record["orchestratorPaneId"];
    const dispatchPlan = record["dispatchPlan"];
    const parallelism = record["parallelism"];
    const kind = record["kind"];
    return {
      kind: typeof kind === "string" ? kind : this.dispatch_kind,
      ok: record["ok"] === true,
      planned_commands: planned,
      orchestrator_pane_id: typeof orchestrator === "string" ? orchestrator : null,
      teammate_pane_ids: paneIds,
      notes,
      dispatch_plan: Array.isArray(dispatchPlan) ? (dispatchPlan as readonly unknown[]) : null,
      parallelism: typeof parallelism === "number" ? parallelism : null,
      failed_command: failedCommand,
      failure_detail: failureDetail,
    };
  }

  /**
   * The generic seven-operation `spawn`: the SAME run-scoped launch, reported as
   * a handle. There is one launch implementation, reached two ways.
   */
  protected override spawnGuarded(request: ExecutionSpawnRequest): ExecutionOutcome<ExecutionHandle> {
    const launched = this.launch(request.payload as TeamLaunchRequestLike);
    if (launched.status !== "succeeded") {
      return this.observed(
        executionOutcome<ExecutionHandle>({
          operation: "spawn",
          transport_id: this.transport_id,
          status: launched.status,
          reason_code: launched.reason_code,
          detail: launched.detail,
          facts: { dispatch_kind: this.dispatch_kind },
        })
      );
    }
    const handle: ExecutionHandle = {
      transport_id: this.transport_id,
      handle_id: request.handle_id,
      host_id: request.host_id === undefined ? null : request.host_id,
      host_kind: request.host_kind === undefined ? null : request.host_kind,
      invocation: null,
    };
    return this.observed(
      executionOutcome<ExecutionHandle>({
        operation: "spawn",
        transport_id: this.transport_id,
        status: "succeeded",
        value: handle,
        facts: {
          dispatch_kind: this.dispatch_kind,
          planned_command_count:
            launched.value === null ? 0 : launched.value.planned_commands.length,
        },
      })
    );
  }
}

// ── The injected HostRuntime execution dependency ────────────────────────────

export interface HostExecutionRuntimeOpts {
  readonly transports: Partial<Record<ExecutionTransportId, ExecutionTransportPort>>;
  readonly sink?: ExecutionObservationSink;
}

/**
 * Build the execution slice of the `HostRuntime` facade.
 *
 * A caller receives this and asks it for a transport; it never constructs one by
 * branching on a host kind. An unregistered transport and a transport pinned to a
 * foreign contract major are both refused with an explicit `unsupported` outcome —
 * neither silently resolves to "whatever else is available".
 */
export function createHostExecutionRuntime(
  opts: HostExecutionRuntimeOpts
): HostExecutionRuntime {
  const sink = opts.sink ?? NOOP_SINK;
  const transports = { ...opts.transports };
  const ids = Object.keys(transports).filter(isExecutionTransportId) as ExecutionTransportId[];

  // The runtime-local observer is total for exactly the same reason a transport's
  // is: a broken sink may not turn `transportFor()` or `selectSubstrate()` into a
  // thrown host error, and a sink that calls back into this runtime may not
  // recurse. The gate is per-runtime, so it cannot gag a transport's own sink.
  const gate: ObservationGate = { delivering: false };
  const observed = <T>(outcome: ExecutionOutcome<T>): ExecutionOutcome<T> => {
    deliverObservation(sink, outcome as ExecutionOutcome<unknown>, gate);
    return outcome;
  };

  return {
    schema_version: EXECUTION_TRANSPORT_SCHEMA_VERSION,
    contract_version: EXECUTION_TRANSPORT_CONTRACT_VERSION,
    transport_ids: ids,

    selectSubstrate(
      request: ExecutionSubstrateRequest,
      probe: ExecutionCapabilityProbe
    ): ExecutionOutcome<ExecutionSubstrateSelection> {
      const chosen = selectExecutionSubstrate(request, probe);
      return observed(
        executionOutcome<ExecutionSubstrateSelection>({
          // Selection READS capability facts; it decides no lifecycle state.
          operation: "probe",
          transport_id: "runtime",
          status: "succeeded",
          value: chosen,
          facts: {
            dispatch_mode: chosen.dispatch_mode,
            selected_transport: chosen.transport_id,
            degraded_from: chosen.degraded_from,
            selection_reason: chosen.reason,
          },
        })
      );
    },

    transportFor(transport_id: string): ExecutionOutcome<ExecutionTransportPort> {
      const known = isExecutionTransportId(transport_id);
      const reportedId: ExecutionTransportId = known ? transport_id : "runtime";
      const port = known ? transports[transport_id] : undefined;
      if (!port) {
        return observed(
          executionOutcome<ExecutionTransportPort>({
            operation: "connect",
            transport_id: reportedId,
            status: "unsupported",
            reason_code: "operation_unsupported",
            detail: `no transport registered for ${JSON.stringify(transport_id)}`,
            facts: { requested_transport: transport_id, registered: ids.join(",") },
            assertions: ["the requested transport is not registered", "no fallback is implied"],
          })
        );
      }
      if (!isExecutionContractCompatible(port.contract_version)) {
        return observed(
          executionOutcome<ExecutionTransportPort>({
            operation: "connect",
            transport_id: reportedId,
            status: "unsupported",
            reason_code: "contract_version_unsupported",
            detail:
              `transport ${transport_id} declares contract major ` +
              `${String(port.contract_version)}; this runtime speaks ` +
              `${EXECUTION_TRANSPORT_CONTRACT_VERSION}`,
            facts: { requested_transport: transport_id },
            assertions: ["a foreign contract major is refused, never downgraded"],
          })
        );
      }
      return observed(
        executionOutcome<ExecutionTransportPort>({
          operation: "connect",
          transport_id: reportedId,
          status: "succeeded",
          value: port,
          facts: { requested_transport: transport_id },
        })
      );
    },
  };
}
