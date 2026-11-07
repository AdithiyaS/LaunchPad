import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { evaluate } from '../src/evaluate.js';
import { catalog } from '../src/manifest.js';
import type { Environment, EvaluationInput } from '../src/types.js';

interface VectorCase {
  name: string;
  environment: Environment;
  input: EvaluationInput;
  expect: { ready: boolean; blocking: string[]; errors: string[] };
}

const vectorsPath = fileURLToPath(new URL('../../../spec/test-vectors/evaluation.json', import.meta.url));
const { cases } = JSON.parse(readFileSync(vectorsPath, 'utf8')) as { cases: VectorCase[] };

describe('shared evaluation vectors (spec/test-vectors/evaluation.json)', () => {
  it('has cases to run', () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const result = evaluate(catalog, c.input, c.environment);
    expect(result.ready).toBe(c.expect.ready);
    expect(result.blocking).toEqual(c.expect.blocking);
    expect(result.errors.map((e) => e.code)).toEqual(c.expect.errors);
  });
});
