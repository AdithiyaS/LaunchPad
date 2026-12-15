export interface WorkflowRun {
  id: number;
  name: string | null;
  path: string;
  event: string;
  status: string | null;
  conclusion: string | null;
  head_sha: string;
  head_repository: { full_name: string } | null;
}

export interface Job {
  name: string;
  status: string;
  conclusion: string | null;
}

export interface PullRequest {
  merged: boolean;
  commits: number;
  user: { login: string } | null;
  head: { sha: string };
  base: { sha: string };
}

export interface Review {
  state: string;
  commit_id: string | null;
  user: { login: string; type: string } | null;
}

export interface PullCommit {
  sha: string;
  commit: { message: string };
  author: { login: string } | null;
  committer: { login: string } | null;
}

export interface GitHub {
  run(repo: string, id: number): Promise<WorkflowRun>;
  workflowRuns(repo: string, workflow: string): Promise<WorkflowRun[]>;
  jobs(repo: string, runId: number): Promise<Job[]>;
  pull(repo: string, number: number): Promise<PullRequest>;
  reviews(repo: string, number: number): Promise<Review[]>;
  pullCommits(repo: string, number: number): Promise<PullCommit[]>;
}

const MAX_PAGES = 10;

/** Minimal read-only client. Works without a token on public repositories. */
export class GitHubClient implements GitHub {
  constructor(
    private readonly token?: string,
    private readonly baseUrl = 'https://api.github.com',
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  run = (repo: string, id: number) => this.get<WorkflowRun>(`/repos/${repo}/actions/runs/${id}`);

  /** Most recent first. */
  workflowRuns = async (repo: string, workflow: string) =>
    (await this.get<{ workflow_runs: WorkflowRun[] }>(`/repos/${repo}/actions/workflows/${encodeURIComponent(workflow)}/runs?per_page=50`))
      .workflow_runs;

  jobs = (repo: string, runId: number) =>
    this.all(`/repos/${repo}/actions/runs/${runId}/jobs?filter=latest`, (b: { jobs: Job[] }) => b.jobs);

  pull = (repo: string, number: number) => this.get<PullRequest>(`/repos/${repo}/pulls/${number}`);
  reviews = (repo: string, number: number) => this.all(`/repos/${repo}/pulls/${number}/reviews?`, (b: Review[]) => b);
  pullCommits = (repo: string, number: number) => this.all(`/repos/${repo}/pulls/${number}/commits?`, (b: PullCommit[]) => b);

  private async all<B, T>(path: string, items: (body: B) => T[]): Promise<T[]> {
    const result: T[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const batch = items(await this.get<B>(`${path}${path.endsWith('?') ? '' : '&'}per_page=100&page=${page}`));
      result.push(...batch);
      if (batch.length < 100) return result;
    }
    throw new Error('GitHub returned more results than LaunchPad can check');
  }

  private async get<T>(path: string): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, { headers, signal: AbortSignal.timeout(15_000) });
    if (res.ok) return (await res.json()) as T;
    if (res.status === 404) throw new Error('GitHub could not find it (or the token may not read it)');
    throw new Error(`GitHub answered ${res.status}`);
  }
}
