import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ManifestError, parseManifest } from '../src/manifest.js';

const valid = readFileSync(new URL('./fixtures/valid.yaml', import.meta.url), 'utf8');

function errorOf(fn: () => unknown): ManifestError {
  try {
    fn();
  } catch (err) {
    if (err instanceof ManifestError) return err;
    throw err;
  }
  throw new Error('expected ManifestError');
}

describe('parseManifest', () => {
  it('accepts a valid manifest', () => {
    const m = parseManifest(valid);
    expect(m.metadata.name).toBe('sample-app');
    expect(m.gates).toHaveLength(1);
  });

  it('accepts a manifest without the deploy kit fields', () => {
    const bare = valid.replace(/  runtime:\n(.*\n){2}  build: .*\n/, '');
    expect(bare).not.toMatch(/runtime|dockerfile/);
    expect(parseManifest(bare).spec.runtime).toBeUndefined();
  });

  it('rejects invalid YAML with a clear message', () => {
    expect(errorOf(() => parseManifest('a: [unclosed', 'bad.yaml')).message).toMatch(/bad.yaml is not valid YAML/);
  });

  it('reports every schema problem at once', () => {
    const broken = valid
      .replace('name: sample-app', 'name: Sample_App')
      .replace('port: 8080', 'port: 80')
      .replace('status: complete', 'status: done');
    const err = errorOf(() => parseManifest(broken));
    expect(err.details.length).toBeGreaterThanOrEqual(3);
    expect(err.details.join('\n')).toMatch(/metadata\/name/);
    expect(err.details.join('\n')).toMatch(/runtime\/port/);
  });

  it('rejects unknown top-level fields to catch typos', () => {
    expect(() => parseManifest(`${valid}\ngatez: []\n`)).toThrow(ManifestError);
  });

  it('rejects a non-URI repository', () => {
    expect(() => parseManifest(valid.replace('https://github.com/example/sample-app', 'not a url'))).toThrow(ManifestError);
  });
});

describe('gate catalog', () => {
  it('explains every gate in one plain sentence', async () => {
    const { catalog } = await import('../src/manifest.js');
    for (const gate of catalog.gates) {
      expect(gate.summary, gate.id).toMatch(/^[A-Z].{20,160}\.$/);
    }
  });
});

describe('gate catalog file', () => {
  it('has no duplicate keys, which JSON parsers would silently drop', async () => {
    const { readFileSync } = await import('node:fs');
    const text = readFileSync(new URL('../../../spec/gate-catalog.json', import.meta.url), 'utf8');
    for (const object of text.match(/\{[^{}]*\}/g) ?? []) {
      const keys = [...object.matchAll(/"([^"]+)"\s*:/g)].map((m) => m[1]);
      expect(new Set(keys).size, object.slice(0, 80)).toBe(keys.length);
    }
  });
});
