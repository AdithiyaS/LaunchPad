import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseManifest } from '../src/manifest.js';
import { publishManifest } from '../src/publish.js';

const manifest = parseManifest(readFileSync(new URL('./fixtures/valid.yaml', import.meta.url), 'utf8'));

describe('publishManifest', () => {
  it('PUTs the manifest with the API key header', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
    await publishManifest({ apiUrl: 'https://api.example.com/', apiKey: 'secret', manifest, checks: [], commitSha: 'abc', fetchImpl });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/apps/sample-app/manifest');
    expect(init.method).toBe('PUT');
    expect((init.headers as Record<string, string>)['X-Api-Key']).toBe('secret');
    expect(JSON.parse(init.body as string)).toMatchObject({ commitSha: 'abc', manifest: { metadata: { name: 'sample-app' } } });
  });

  it('throws on a non-2xx response', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 401 }));
    await expect(publishManifest({ apiUrl: 'https://api', apiKey: 'bad', manifest, checks: [], fetchImpl })).rejects.toThrow(/401/);
  });
});
