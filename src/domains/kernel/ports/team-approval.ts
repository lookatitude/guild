/**
 * The team-approval port (KTD27).
 *
 * Teams owns the guild.team_proposal.v2 / guild.team_decision.v1 validators and
 * the dispatch gate over them. Lifecycle evaluates a phase's team approval and
 * admits a composed phase on that gate, and lifecycle sits below teams. So the
 * two calls lifecycle makes, and the proposal fields it reads after validation,
 * live here; teams provides the implementation when its decision module loads.
 */

/** The dispatch gate's verdict over one proposal and its latest decision. */
export interface TeamGateVerdict {
  allowed: boolean;
  reason: string;
}

/** A proposal validation verdict; `reasons` is empty when valid. */
export interface TeamProposalVerdict {
  valid: boolean;
  reasons: string[];
}

/** The guild.team_proposal.v2 fields lifecycle reads once the proposal validates. */
export interface TeamProposalView {
  run_id: string;
  phase: string;
  proposal_version: number;
  plan_ref?: { path: string; sha256: string };
  provenance?: string;
  participants: ReadonlyArray<{ participant_id: string; role_ref: string; capability_scope: string[] | null }>;
}

/** The two team-approval calls lifecycle makes. */
export interface TeamApprovalPort {
  validateProposal(obj: unknown): TeamProposalVerdict;
  dispatchGate(proposal: object, decision: object | null | undefined): TeamGateVerdict;
}

let provided: TeamApprovalPort | null = null;

/** Teams provides the implementation when its decision module loads. */
export function provideTeamApprovalPort(port: TeamApprovalPort): void {
  provided = port;
}

/**
 * The provided team-approval calls. Throws when teams is not loaded in this
 * process: no proposal can be validated, so no phase is admitted (fails closed).
 */
export function teamApprovalPort(): TeamApprovalPort {
  if (provided === null) {
    throw new Error("guild: the team-approval port is not provided (teams is not loaded) — refusing to admit the phase");
  }
  return provided;
}
