/**
 * The run-binding port (guild.session_context.v1 §5).
 *
 * Lifecycle owns the binding: it mints, verifies and closes it. Config writes
 * inspection and independence records and gates model routing on that binding,
 * and config sits below lifecycle. So the record shape and the two calls config
 * makes live here, and lifecycle's run-binding module implements them.
 */

export interface RunBindingRecord {
  schema_version: "guild.run_binding.v1";
  run_id: string;
  /** Unforgeable nonce reference minted at run start (§5). */
  binding_ref: string;
  state: "open" | "closed";
}

/** Tri-state read used by the verifier: absent vs malformed vs a valid record. */
export type RunBindingReadResult =
  | { status: "absent" }
  | { status: "malformed" }
  | { status: "ok"; record: RunBindingRecord };

/** The two run-binding calls a domain below lifecycle makes. */
export interface RunBindingPort {
  readRunBindingRecord(opts: { root: string; run_id: string }): RunBindingReadResult;
  assertWritableBinding(input: { run_id?: string; binding_ref?: string; root?: string }): RunBindingRecord;
}
