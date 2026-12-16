import { describe, expect, it } from 'vitest';
import { whatClears, whyBlocked } from '../src/explain.js';
import type { GateResult } from '../src/types.js';

const gate = (over: Partial<GateResult>): GateResult => ({
  id: 'g', title: 'G', category: 'c', status: 'not-started', outcome: 'unsatisfied', proof: 'document', ...over,
});

describe('whyBlocked', () => {
  it('says nothing for gates that do not block', () => {
    expect(whyBlocked(gate({ outcome: 'satisfied' }), [])).toBeUndefined();
    expect(whyBlocked(gate({ outcome: 'not-applicable' }), [])).toBeUndefined();
  });

  it('prefers a manifest error over everything else', () => {
    const g = gate({ status: 'complete', check: { state: 'failed', detail: 'Run failed.' } });
    expect(whyBlocked(g, [{ code: 'LP006', gateId: 'g', message: 'Bad evidence.' }, { code: 'LP001', gateId: 'other', message: 'x' }])).toBe('Bad evidence.');
  });

  it('then the evidence check, then the status', () => {
    expect(whyBlocked(gate({ status: 'complete', check: { state: 'reopened', detail: 'a.ts changed.' } }), [])).toBe('a.ts changed.');
    expect(whyBlocked(gate({ status: 'blocked' }), [])).toBe('Marked as blocked.');
    expect(whyBlocked(gate({ status: 'in-progress' }), [])).toBe('In progress.');
  });

  it('explains a verified check that still blocks', () => {
    expect(whyBlocked(gate({ status: 'complete', check: { state: 'verified', detail: 'ok' } }), [])).toMatch(/different kind of proof/);
  });
});

describe('whatClears', () => {
  it('names the proof each kind of gate needs', () => {
    expect(whatClears('automated')).toMatch(/pipeline run/);
    expect(whatClears('approval')).toMatch(/did not write the change/);
    expect(whatClears('document')).toMatch(/file in the repository/);
    expect(whatClears('document', 'n/a')).toMatch(/did not write the change/);
  });
});
