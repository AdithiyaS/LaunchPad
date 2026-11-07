import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { evaluate } from '../src/evaluate.js';
import { catalog, parseManifest } from '../src/manifest.js';
import { esc, renderMarkdown, safeUrl } from '../src/report.js';

const manifest = parseManifest(readFileSync(new URL('./fixtures/valid.yaml', import.meta.url), 'utf8'));

describe('renderMarkdown', () => {
  it('shows the verdict and groups gates by category', () => {
    const result = evaluate(catalog, { ...manifest.spec, gates: manifest.gates }, 'testing');
    const md = renderMarkdown(manifest, result, catalog);
    expect(md).toContain('⛔ Not ready');
    expect(md).toContain('### Ownership');
    expect(md).toContain('[link](https://example.com/intake)');
  });

  it('lists manifest errors', () => {
    const result = evaluate(catalog, { ...manifest.spec, gates: [{ id: 'nope', status: 'complete', evidence: 'https://x' }] }, 'testing');
    expect(renderMarkdown(manifest, result, catalog)).toContain('`LP001`');
  });
});

describe('escaping', () => {
  it('neutralises table-breaking and markup characters', () => {
    expect(esc('a|b <script>`x`\nnext')).toBe('a\\|b \\<script\\>\\`x\\` next');
  });

  it('only renders http(s) links', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('#');
    expect(safeUrl('not a url')).toBe('#');
    expect(safeUrl('https://ci.example.com/run/(1)')).toBe('https://ci.example.com/run/(1%29');
  });
});
