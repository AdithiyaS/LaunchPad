import type { EvaluationError, GateResult, Proof } from './types.js';

/**
 * Plain-language explanations of a gate's result. The Readiness Board has a copy
 * (apps/readiness-board/src/explain.ts); keep the wording of both in step.
 */
const WHAT_CLEARS: Record<Proof, string> = {
  automated: 'Needs a passing pipeline run for the code being released.',
  approval: 'Needs sign-off on a merged pull request from an approver who did not write the change.',
  document: 'Needs a file in the repository, or a link to the document.',
};

const STATUS: Record<GateResult['status'], string> = {
  'not-started': 'Not started.',
  'in-progress': 'In progress.',
  blocked: 'Marked as blocked.',
  complete: 'Marked complete.',
  'n/a': 'Marked not applicable.',
};

/** A skipped gate is cleared by sign-off, whatever kind of proof it would otherwise need. */
export function whatClears(proof: Proof, status?: GateResult['status']): string {
  return WHAT_CLEARS[status === 'n/a' ? 'approval' : proof];
}

/** Why a gate blocks, most specific cause first. Returns undefined for a gate that does not block. */
export function whyBlocked(gate: GateResult, errors: EvaluationError[]): string | undefined {
  if (gate.outcome !== 'unsatisfied') return undefined;
  const error = errors.find((e) => e.gateId === gate.id);
  if (error) return error.message;
  if (gate.check && gate.check.state !== 'verified') return gate.check.detail;
  if (gate.check?.state === 'verified') return 'Proof was checked, but this kind of gate needs a different kind of proof.';
  return STATUS[gate.status];
}
