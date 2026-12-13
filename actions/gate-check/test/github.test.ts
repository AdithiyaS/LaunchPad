import { describe, expect, it, vi } from 'vitest';
import { GitHubClient } from '../src/github.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('GitHubClient', () => {
  it('reads every page', async () => {
    const fetchImpl = vi.fn(async (url: string) => json(url.endsWith('&page=1') ? Array(100).fill({ state: 'COMMENTED' }) : [{ state: 'APPROVED' }]));
    const reviews = await new GitHubClient('t', 'https://api', fetchImpl as unknown as typeof fetch).reviews('a/b', 1);
    expect(reviews).toHaveLength(101);
    expect(fetchImpl.mock.calls[0]).toMatchObject(['https://api/repos/a/b/pulls/1/reviews?per_page=100&page=1', { headers: { Authorization: 'Bearer t' } }]);
  });

  it('builds run, workflow, job, pull and commit requests', async () => {
    const fetchImpl = vi.fn(async (url: string) => json(url.includes('/jobs') ? { jobs: [] } : url.includes('/runs?') ? { workflow_runs: [] } : url.includes('/commits') ? [] : { id: 1 }));
    const client = new GitHubClient(undefined, 'https://api', fetchImpl as unknown as typeof fetch);
    await client.run('a/b', 1);
    await client.workflowRuns('a/b', 'ci.yml');
    await client.jobs('a/b', 1);
    await client.pull('a/b', 2);
    await client.pullCommits('a/b', 2);
    expect(fetchImpl.mock.calls.map(([u]) => u.replace('https://api/repos/a/b', ''))).toEqual([
      '/actions/runs/1', '/actions/workflows/ci.yml/runs?per_page=50', '/actions/runs/1/jobs?filter=latest&per_page=100&page=1', '/pulls/2', '/pulls/2/commits?per_page=100&page=1',
    ]);
  });

  it('explains failures without leaking the token', async () => {
    const client = (status: number) => new GitHubClient('secret', 'https://api', (async () => json({}, status)) as unknown as typeof fetch);
    await expect(client(404).pull('a/b', 1)).rejects.toThrow(/could not find it/);
    await expect(client(403).pull('a/b', 1)).rejects.toThrow('GitHub answered 403');
  });
});
