import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { run, type RunPorts } from '../src/run.js';

const valid = readFileSync(new URL('./fixtures/valid.yaml', import.meta.url), 'utf8');

function ports(text = valid, overrides: Partial<RunPorts> = {}) {
  const p = {
    readText: vi.fn(async () => text),
    info: vi.fn(),
    warn: vi.fn(),
    fail: vi.fn(),
    setOutput: vi.fn(),
    writeSummary: vi.fn(async () => undefined),
    ...overrides,
  };
  return p;
}

describe('run', () => {
  it('rejects an unknown environment before reading anything', async () => {
    const p = ports();
    expect(await run({ manifestPath: 'x', environment: 'staging', failOnNotReady: true }, p)).toBeUndefined();
    expect(p.fail).toHaveBeenCalledWith(expect.stringMatching(/testing, production/));
    expect(p.readText).not.toHaveBeenCalled();
  });

  it('fails with schema details when the manifest is invalid', async () => {
    const p = ports('apiVersion: v0\n');
    await run({ manifestPath: 'launchpad.yaml', environment: 'testing', failOnNotReady: true }, p);
    expect(p.fail).toHaveBeenCalledWith(expect.stringMatching(/does not match the LaunchPad schema/));
  });

  it('fails when the file cannot be read', async () => {
    const p = ports(valid, { readText: vi.fn(async () => Promise.reject(new Error('ENOENT'))) });
    await run({ manifestPath: 'missing.yaml', environment: 'testing', failOnNotReady: true }, p);
    expect(p.fail).toHaveBeenCalledWith(expect.stringMatching(/Could not read missing.yaml: ENOENT/));
  });

  it('sets outputs, writes the summary and fails when not ready', async () => {
    const p = ports();
    const result = await run({ manifestPath: 'launchpad.yaml', environment: 'testing', failOnNotReady: true }, p);
    expect(result?.ready).toBe(false);
    expect(p.setOutput).toHaveBeenCalledWith('ready', 'false');
    expect(p.setOutput).toHaveBeenCalledWith('blocking', expect.stringContaining('repo-access'));
    expect(p.writeSummary).toHaveBeenCalledOnce();
    expect(p.fail).toHaveBeenCalledWith(expect.stringMatching(/NOT ready for testing/));
  });

  it('only warns in report-only mode', async () => {
    const p = ports();
    await run({ manifestPath: 'launchpad.yaml', environment: 'testing', failOnNotReady: false }, p);
    expect(p.fail).not.toHaveBeenCalled();
    expect(p.warn).toHaveBeenCalledWith(expect.stringMatching(/NOT ready/));
  });

  it('publishes to the Readiness API when configured', async () => {
    const publish = vi.fn(async () => undefined);
    const p = ports(valid, { publish });
    await run(
      { manifestPath: 'l.yaml', environment: 'testing', failOnNotReady: false, apiUrl: 'https://api', apiKey: 'k', commitSha: 'abc' },
      p,
    );
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ apiUrl: 'https://api', apiKey: 'k', commitSha: 'abc' }));
  });

  it('never lets a publish failure change the gate decision', async () => {
    const publish = vi.fn(async () => Promise.reject(new Error('503')));
    const p = ports(valid, { publish });
    const result = await run(
      { manifestPath: 'l.yaml', environment: 'testing', failOnNotReady: true, apiUrl: 'https://api', apiKey: 'k' },
      p,
    );
    expect(p.warn).toHaveBeenCalledWith(expect.stringMatching(/Could not publish.*503/));
    expect(result?.ready).toBe(false);
    expect(p.fail).toHaveBeenCalledOnce();
  });

  it('says why on every claimed gate when evidence cannot be checked at all', async () => {
    const verify = vi.fn(async () => Promise.reject(new Error('launchpad.yaml is not tracked by Git')));
    const p = ports(valid, { verify });
    const result = await run({ manifestPath: 'launchpad.yaml', environment: 'testing', failOnNotReady: false }, p);
    const claimed = result?.gates.filter((g) => g.check);
    expect(claimed?.length).toBeGreaterThan(0);
    for (const g of claimed ?? []) expect(g.check).toEqual({ state: 'unchecked', detail: 'Could not check: launchpad.yaml is not tracked by Git.' });
    expect(result?.gates.every((g) => g.outcome !== 'satisfied' || !g.check)).toBe(true);
    expect(p.warn).toHaveBeenCalledWith(expect.stringMatching(/not tracked by Git/));
  });
});
