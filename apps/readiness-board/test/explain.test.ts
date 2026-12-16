import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resultLabel, whatClears, whyBlocked } from '../src/explain';
import type { GateResult } from '../src/types';

const gate = (over: Partial<GateResult>): GateResult => ({
  id: 'g', title: 'G', category: 'c', status: 'complete', outcome: 'unsatisfied', ...over,
});
const check = (state: NonNullable<GateResult['check']>['state']) => ({ state, detail: `${state} detail` });

describe('resultLabel', () => {
  it.each([
    [gate({ outcome: 'satisfied', check: check('verified') }), 'Verified'],
    [gate({ outcome: 'satisfied', check: check('linked') }), 'Linked'],
    [gate({ outcome: 'satisfied', status: 'n/a' }), 'Not applicable'],
    [gate({ outcome: 'not-applicable' }), 'Not applicable'],
    [gate({ check: check('reopened') }), 'Reopened'],
    [gate({ check: check('failed') }), 'Failed'],
    [gate({ check: check('unchecked') }), 'Not checked'],
    [gate({ check: check('linked') }), 'Not checkable'],
    [gate({ status: 'in-progress' }), 'Open'],
  ])('%#: %s', (g, label) => {
    expect(resultLabel(g)).toBe(label);
  });
});

describe('whyBlocked', () => {
  it('matches the gate report wording', () => {
    expect(whyBlocked(gate({ outcome: 'satisfied' }), [])).toBeUndefined();
    expect(whyBlocked(gate({ check: check('failed') }), [{ code: 'LP004', gateId: 'g', message: 'No evidence.' }])).toBe('No evidence.');
    expect(whyBlocked(gate({ check: check('failed') }), [])).toBe('failed detail');
    expect(whyBlocked(gate({ check: check('verified') }), [])).toMatch(/different kind of proof/);
    expect(whyBlocked(gate({ status: 'not-started' }), [])).toBe('Not started.');
  });
});

describe('whatClears', () => {
  it('is empty when an older API sends no proof', () => {
    expect(whatClears(undefined)).toBeUndefined();
    expect(whatClears('automated')).toMatch(/pipeline run/);
    expect(whatClears('document', 'n/a')).toMatch(/sign-off/);
  });
});

describe('shared wording', () => {
  // Paths are relative to apps/readiness-board, where the tests run.
  it('matches the gate-check Action, so the board and the job summary say the same thing', () => {
    const boardSource = readFileSync('src/explain.ts', 'utf8');
    const actionSource = readFileSync('../../actions/gate-check/src/explain.ts', 'utf8');
    const block = (text: string) =>
      ['WHAT_CLEARS', 'STATUS'].map((name) => text.slice(text.indexOf(`const ${name}`), text.indexOf('};', text.indexOf(`const ${name}`))));
    expect(block(boardSource)).toEqual(block(actionSource));
    expect(block(boardSource)[0]).toContain('pipeline run');
  });
});
