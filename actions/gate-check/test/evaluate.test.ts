import { describe, expect, it } from 'vitest';
import { evaluate } from '../src/evaluate.js';
import { catalog } from '../src/manifest.js';
import type { EvaluationInput } from '../src/types.js';

const base: EvaluationInput = { environments: ['testing', 'production'], exposure: 'public', gates: [] };

describe('evaluate', () => {
  it('treats a gate missing from the manifest as not-started', () => {
    const result = evaluate(catalog, base, 'testing');
    const scope = result.gates.find((g) => g.id === 'app-scope');
    expect(scope).toMatchObject({ status: 'not-started', outcome: 'unsatisfied' });
  });

  it('returns required gates in catalog order', () => {
    const ids = evaluate(catalog, base, 'production').gates.map((g) => g.id);
    const catalogOrder = catalog.gates.filter((g) => g.requiredFor.includes('production')).map((g) => g.id);
    expect(ids).toEqual(catalogOrder);
  });

  it('marks conditional gates not-applicable with an explanation for internal apps', () => {
    const result = evaluate(catalog, { ...base, exposure: 'internal' }, 'production');
    const pen = result.gates.find((g) => g.id === 'pen-test');
    expect(pen?.outcome).toBe('not-applicable');
    expect(pen?.reason).toMatch(/public/);
    expect(result.blocking).not.toContain('pen-test');
  });

  it('treats whitespace-only evidence and reasons as missing', () => {
    const result = evaluate(
      catalog,
      { ...base, gates: [{ id: 'app-scope', status: 'complete', evidence: '   ' }, { id: 'identity', status: 'n/a', reason: ' ' }] },
      'testing',
    );
    expect(result.errors.map((e) => e.code)).toEqual(['LP004', 'LP003']);
    expect(result.blocking).toEqual(expect.arrayContaining(['app-scope', 'identity']));
  });

  it('never requires the post-release gate before deploying', () => {
    for (const env of ['testing', 'production'] as const) {
      expect(evaluate(catalog, base, env).gates.map((g) => g.id)).not.toContain('post-release');
    }
  });

  it('carries owner and evidence through to the result', () => {
    const result = evaluate(
      catalog,
      { ...base, gates: [{ id: 'container', status: 'complete', owner: 'platform', evidence: 'https://ci/run/1' }], checks: [{ gateId: 'container', state: 'verified', detail: 'ok' }] },
      'testing',
    );
    expect(result.gates.find((g) => g.id === 'container')).toMatchObject({
      owner: 'platform',
      evidence: 'https://ci/run/1',
      outcome: 'satisfied',
    });
  });
});
