import type { EvaluationError, GateResult } from './types';

/**
 * Plain-language explanations of a gate's result. Copy of actions/gate-check/src/explain.ts
 * plus board-only labels; keep the shared wording in step.
 */
type Proof = NonNullable<GateResult['proof']>;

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
export function whatClears(proof: GateResult['proof'], status?: GateResult['status']): string | undefined {
  return proof ? WHAT_CLEARS[status === 'n/a' ? 'approval' : proof] : undefined;
}

export function whyBlocked(gate: GateResult, errors: EvaluationError[]): string | undefined {
  if (gate.outcome !== 'unsatisfied') return undefined;
  const error = errors.find((e) => e.gateId === gate.id);
  if (error) return error.message;
  if (gate.check && gate.check.state !== 'verified') return gate.check.detail;
  if (gate.check?.state === 'verified') return 'Proof was checked, but this kind of gate needs a different kind of proof.';
  return STATUS[gate.status];
}

/** One or two words for the result column. Says how we know, not only whether it passed. */
export function resultLabel(gate: GateResult): string {
  if (gate.outcome === 'not-applicable') return 'Not applicable';
  const state = gate.check?.state;
  if (gate.outcome === 'satisfied') {
    if (state === 'verified') return 'Verified';
    if (state === 'linked') return 'Linked';
    return 'Not applicable';
  }
  switch (state) {
    case 'reopened': return 'Reopened';
    case 'failed': return 'Failed';
    case 'unchecked': return 'Not checked';
    case 'linked': return 'Not checkable';
    default: return 'Open';
  }
}

export const LEGEND: [string, string][] = [
  ['Verified', 'LaunchPad checked the proof, and it holds for the code being released.'],
  ['Linked', 'A link to a document outside the repository. Accepted for documents, but LaunchPad cannot check it.'],
  ['Reopened', 'The proof was valid, but files it depends on changed afterwards.'],
  ['Failed', 'LaunchPad checked the proof, and it does not hold.'],
  ['Not checked', 'The proof could not be checked, so it does not count.'],
  ['Open', 'Nobody has claimed this gate is done yet.'],
];
