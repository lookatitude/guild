/**
 * Field names the v2 execution-identity contracts (R01, contract bundle
 * guild.stack.contract_bundle.v2) own: every top-level property of the six
 * identity records plus the lineage keys. A v1 record that carries one was
 * written for a package v1 cannot represent, so v1 readers refuse it rather
 * than drop the field. Each reader passes the fields its own v1 schema
 * already owns (`legacyFields`) so a shared name is never refused by mistake.
 * execution-identity.test.ts derives this set independently from the frozen
 * contracts and fails on drift.
 */

export const RESERVED_IDENTITY_FIELDS = Object.freeze([
  // logical-run
  "source_id", "run_id", "initiative_id", "parent_run", "created_at", "phase", "initial_command", "initial_prompt_ref",
  "controller", "workflow_hash", "settings_hash", "execution_refs", "goal_refs", "state",
  // execution-segment
  "lineage", "original_host_id", "host_session_id", "issued_controller_epoch", "adapter_capability_hash", "pins",
  "admission", "interval", "observation_manifest", "seal_evidence",
  // task-assignment v3
  "assignment_hash", "result_scope_hash", "grant_id", "goal_contributions", "input_refs",
  // stack task-attempt
  "assignment_ref", "ordinal", "result_refs", "acceptance_subject_hash", "accepted_by_controller_epoch",
  "receipt_loss_reconciled", "uncertain_effects",
  // run-binding v2
  "controller_source_id", "controller_host_id", "controller_epoch", "writer_grant_id", "writer_scope_hash",
  "logical_run_manifest_hash",
  // execution-lineage receipt
  "run_schema", "requested_host", "observed_host", "requested_model", "observed_identity", "authority",
  "attempt_grant_ref", "handoffs", "evidence",
  // lineage keys
  "execution_id", "goal_id", "logical_task_id", "attempt_id", "agent_instance_id", "request_id",
] as const);

export function reservedIdentityFieldsIn(record: unknown, legacyFields: readonly string[]): string[] {
  if (record === null || typeof record !== "object" || Array.isArray(record)) return [];
  return RESERVED_IDENTITY_FIELDS.filter((f) => !legacyFields.includes(f) && Object.prototype.hasOwnProperty.call(record, f));
}
