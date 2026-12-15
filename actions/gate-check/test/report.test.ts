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

describe('what blocks this release', () => {
  const gates = [
    { id: 'container', status: 'complete' as const, evidence: 'https://github.com/o/r/actions/runs/1' },
    { id: 'repo-access', status: 'in-progress' as const, owner: 'platform-team', notes: 'Branch protection | is off.' },
    { id: 'identity', status: 'complete' as const, evidence: 'lol trust me' },
  ];
  const checks = [{ gateId: 'container', state: 'reopened' as const, detail: 'src/app.ts changed since this was proven at abc1234.' }];
  const result = evaluate(catalog, { ...manifest.spec, gates, checks }, 'testing');
  const md = renderMarkdown(manifest, result, catalog);
  const section = md.slice(md.indexOf('### What blocks this release'), md.indexOf('### Manifest errors'));

  it('comes before the tables and lists every blocking gate once', () => {
    expect(md.indexOf('### What blocks this release')).toBeLessThan(md.indexOf('### Ownership'));
    expect(section.match(/^1\. /gm)).toHaveLength(result.blocking.length);
  });

  it('gives the most specific reason and what would clear it', () => {
    expect(section).toContain('**Reproducible, hardened container**: src/app.ts changed since this was proven at abc1234. _Needs a passing pipeline run');
    expect(section).toContain('(platform-team): In progress. Note: Branch protection \\| is off.');
    expect(section).toContain('must be an https link or a file path in the repository.');
    expect(section).toContain('Not started. _Needs a file in the repository');
  });

  it('is left out when nothing blocks', () => {
    const ready = { ...result, ready: true, blocking: [], errors: [], gates: result.gates.map((g) => ({ ...g, outcome: 'satisfied' as const })) };
    expect(renderMarkdown(manifest, ready, catalog)).not.toContain('What blocks');
  });
});
