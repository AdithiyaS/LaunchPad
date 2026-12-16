import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { verifyFromCheckout } from '../src/evidence.js';
import { evaluate } from '../src/evaluate.js';
import { GitRepo, repositoryName } from '../src/git.js';
import type { GitHub, Job, PullCommit, PullRequest, Review, WorkflowRun } from '../src/github.js';
import { catalog } from '../src/manifest.js';
import type { Check, GateEntry, Manifest } from '../src/types.js';
import { verifyEvidence } from '../src/verify.js';

const REPO = 'acme/shop';
const LINK = `https://github.com/${REPO}`;
const CI = `${LINK}/actions/workflows/ci.yml`;

/** A real Git repository on disk, so freshness is tested against Git itself rather than a mock. */
class Sandbox {
  readonly dir = mkdtempSync(join(tmpdir(), 'launchpad-'));
  manifest: Manifest = {
    apiVersion: 'launchpad.dev/v1',
    kind: 'Application',
    metadata: { name: 'shop', owner: 'a', supportOwner: 'b', repository: LINK, dataClassification: 'internal' },
    spec: {
      runtime: { port: 8080, health: { liveness: '/l', readiness: '/r' } },
      build: { context: '.', dockerfile: 'Dockerfile', test: 'make test' },
      environments: ['testing', 'production'],
      exposure: 'public',
      areas: { code: ['src/**'], security: ['src/auth/**'], infrastructure: ['infra/**'] },
      approvers: ['Sam'],
    },
    gates: [],
  };

  constructor() {
    this.git('init', '-q', '-b', 'main');
    this.write('src/app.ts', 'app');
    this.write('src/auth/login.ts', 'login v1');
    this.write('infra/main.tf', 'infra');
    this.write('.github/workflows/ci.yml', 'ci');
    this.write('docs/RUNBOOK.md', 'runbook');
    this.write('docs/EMPTY.md', '');
    this.commit();
  }
  git(...args: string[]): string {
    const id = ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null'];
    return execFileSync('git', [...id, ...args], { cwd: this.dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  }
  write(path: string, text: string): void {
    mkdirSync(dirname(join(this.dir, path)), { recursive: true });
    writeFileSync(join(this.dir, path), text);
  }
  commit(): string {
    this.write('launchpad.yaml', stringify(this.manifest));
    this.git('add', '-A');
    this.git('commit', '-q', '--allow-empty', '-m', 'x');
    return this.git('rev-parse', 'HEAD');
  }
}

class FakeGitHub implements GitHub {
  runs: WorkflowRun[] = [];
  jobList: Job[] = [];
  pr: PullRequest = { merged: true, commits: 1, user: { login: 'alex' }, head: { sha: '' }, base: { sha: '' } };
  reviewList: Review[] = [];
  commits: PullCommit[] = [{ sha: 'c'.repeat(40), commit: { message: 'Mark the pen test done' }, author: { login: 'alex' }, committer: { login: 'web-flow' } }];
  run = async (_: string, id: number) => {
    const run = this.runs.find((r) => r.id === id);
    if (!run) throw new Error('GitHub could not find it (or the token may not read it)');
    return run;
  };
  workflowRuns = async () => this.runs;
  jobs = async () => this.jobList;
  pull = async () => this.pr;
  reviews = async () => this.reviewList;
  pullCommits = async () => this.commits;
}

let box: Sandbox;
let hub: FakeGitHub;
beforeEach(() => {
  box = new Sandbox();
  hub = new FakeGitHub();
});
afterEach(() => rmSync(box.dir, { recursive: true, force: true }));

const run = (sha: string, over: Partial<WorkflowRun> = {}): WorkflowRun => ({
  id: 1, name: 'ci', path: '.github/workflows/ci.yml', event: 'push', status: 'completed', conclusion: 'success', head_sha: sha,
  head_repository: { full_name: REPO }, ...over,
});
const approval = (sha: string, over: Partial<Review> = {}): Review => ({ state: 'APPROVED', commit_id: sha, user: { login: 'sam', type: 'User' }, ...over });

async function check(entry: Omit<GateEntry, 'status'> & { status?: GateEntry['status'] }): Promise<Check> {
  box.manifest.gates = [{ status: 'complete', ...entry }];
  box.commit();
  const repo = await GitRepo.open(box.dir);
  const [result] = await verifyEvidence({ catalog, manifest: box.manifest, manifestPath: 'launchpad.yaml', repository: REPO, repo, github: hub });
  if (!result) throw new Error('expected a check');
  return result;
}

describe('automated gates', () => {
  it('accept a passing run for the same code', async () => {
    hub.runs = [run(box.commit())];
    expect(await check({ id: 'functional', evidence: CI })).toMatchObject({ state: 'verified', detail: expect.stringMatching(/ci passed at/) });
    expect(await check({ id: 'functional', evidence: `${LINK}/actions/runs/1` })).toMatchObject({ state: 'verified' });
  });

  it.each(['failure', 'skipped', 'cancelled', 'neutral'])('refuse a run that finished as %s', async (conclusion) => {
    hub.runs = [run(box.commit(), { conclusion })];
    expect(await check({ id: 'functional', evidence: CI })).toMatchObject({ state: 'failed', detail: expect.stringContaining(conclusion) });
  });

  it('refuse links that are not a run in this repository', async () => {
    hub.runs = [run(box.commit())];
    for (const evidence of ['https://example.com/passed', 'https://github.com/someone/else/actions/runs/1', `${LINK}/blob/main/docs/RUNBOOK.md`, 'docs/RUNBOOK.md', `https://github.com.evil.test/${REPO}/actions/runs/1`]) {
      expect((await check({ id: 'functional', evidence })).state, evidence).toBe('failed');
    }
  });

  it('refuse runs from forks and pull request previews', async () => {
    const sha = box.commit();
    hub.runs = [run(sha, { head_repository: { full_name: 'mallory/shop' } })];
    expect((await check({ id: 'functional', evidence: `${LINK}/actions/runs/1` })).state).toBe('failed');
    hub.runs = [run(sha, { event: 'pull_request' })];
    expect((await check({ id: 'functional', evidence: CI })).state).toBe('failed');
  });

  it('never let an older pass hide a newer failure of the same code', async () => {
    const sha = box.commit();
    hub.runs = [run(sha, { id: 2, conclusion: 'failure' }), run(sha)];
    expect((await check({ id: 'functional', evidence: CI })).state).toBe('failed');
  });

  it('reopen when the code changes, and name the file', async () => {
    hub.runs = [run(box.commit())];
    box.write('src/app.ts', 'changed');
    expect(await check({ id: 'functional', evidence: CI })).toMatchObject({ state: 'reopened', detail: expect.stringContaining('src/app.ts changed') });
  });

  it('reopen when the workflow itself was edited', async () => {
    hub.runs = [run(box.commit())];
    box.write('.github/workflows/ci.yml', 'echo always green');
    expect((await check({ id: 'functional', evidence: CI })).state).toBe('reopened');
  });

  it('reopen when the test command in the manifest changes', async () => {
    hub.runs = [run(box.commit())];
    box.manifest.spec.build!.test = 'true';
    expect(await check({ id: 'functional', evidence: CI })).toMatchObject({ state: 'reopened', detail: expect.stringContaining('spec') });
  });

  it('check the named job, even while the rest of the run is going', async () => {
    hub.runs = [run(box.commit(), { status: 'in_progress', conclusion: null })];
    expect((await check({ id: 'functional', evidence: CI })).state).toBe('failed');
    hub.jobList = [{ name: 'Test', status: 'completed', conclusion: 'success' }];
    expect(await check({ id: 'functional', evidence: CI, job: 'Test' })).toMatchObject({ state: 'verified', detail: expect.stringContaining('Test') });
    hub.jobList = [{ name: 'Test', status: 'in_progress', conclusion: null }];
    expect((await check({ id: 'functional', evidence: CI, job: 'Test' })).state).toBe('failed');
  });

  it('refuse a job that failed or does not exist in a green run', async () => {
    hub.runs = [run(box.commit())];
    hub.jobList = [{ name: 'Test', status: 'completed', conclusion: 'skipped' }];
    expect((await check({ id: 'functional', evidence: CI, job: 'Test' })).state).toBe('failed');
    expect(await check({ id: 'functional', evidence: CI, job: 'Tset' })).toMatchObject({ state: 'failed', detail: expect.stringContaining('no job named') });
  });
});

describe('human gates', () => {
  const PR = `${LINK}/pull/7`;
  const pen = { id: 'pen-test', evidence: PR };
  const skipLoad = { id: 'load', status: 'n/a' as const, reason: 'low traffic', evidence: PR };
  let sha: string;
  beforeEach(() => {
    // Pull request #7 marks the pen test done and skips the load test; sam approved its final version.
    hub.pr.base.sha = box.commit();
    box.manifest.gates = [{ status: 'complete', ...pen }, skipLoad];
    sha = box.commit();
    hub.pr.head.sha = sha;
    hub.reviewList = [approval(sha)];
  });

  it('accept sign-off by a listed person who did not write the change', async () => {
    expect(await check(pen)).toMatchObject({ state: 'verified', detail: expect.stringMatching(/Approved by sam in #7/) });
  });

  it('stay closed when unrelated files change, and reopen when security code changes', async () => {
    box.write('src/app.ts', 'changed');
    expect((await check(pen)).state).toBe('verified');
    box.write('src/auth/login.ts', 'login v2');
    expect(await check(pen)).toMatchObject({ state: 'reopened', detail: expect.stringContaining('src/auth/login.ts changed') });
  });

  it('close again if the change is reverted', async () => {
    box.write('src/auth/login.ts', 'login v2');
    expect((await check(pen)).state).toBe('reopened');
    box.write('src/auth/login.ts', 'login v1');
    expect((await check(pen)).state).toBe('verified');
  });

  it('reopen when security code is deleted or renamed', async () => {
    box.write('src/auth/other.ts', 'x');
    const before = box.commit();
    hub.pr.head.sha = before;
    hub.reviewList = [approval(before)];
    box.git('mv', 'src/auth/login.ts', 'src/login.ts');
    expect((await check(pen)).state).toBe('reopened');
  });

  it('name both the old and the new file when security code is renamed within its area', async () => {
    box.git('mv', 'src/auth/login.ts', 'src/auth/session.ts');
    const result = await check(pen);
    expect(result.state).toBe('reopened');
    expect(result.detail).toMatch(/^src\/auth\/login\.ts and 1 more changed/);
  });

  it('refuse self-approval by the author or by anyone who pushed to it', async () => {
    hub.reviewList = [approval(sha, { user: { login: 'alex', type: 'User' } })];
    box.manifest.spec.approvers = ['alex'];
    expect((await check(pen)).detail).toMatch(/contributed to it/);
    hub.reviewList = [approval(sha)];
    box.manifest.spec.approvers = ['sam'];
    hub.commits.push({ sha: 'd'.repeat(40), commit: { message: 'x' }, author: { login: 'Sam' }, committer: null });
    expect((await check(pen)).detail).toMatch(/contributed to it/);
  });

  it('refuse a commit whose author is unknown', async () => {
    hub.commits = [{ sha: 'd'.repeat(40), commit: { message: 'x' }, author: null, committer: null }];
    expect((await check(pen)).detail).toMatch(/author is unknown/);
  });

  it('refuse unlisted people, bots, comments, withdrawn and outdated approvals', async () => {
    const cases: [Review[], RegExp][] = [
      [[approval(sha, { user: { login: 'pat', type: 'User' } })], /No listed approver/],
      [[approval(sha, { user: { login: 'sam', type: 'Bot' } })], /No listed approver/],
      [[approval(sha, { state: 'COMMENTED' })], /No listed approver/],
      [[approval(sha), approval(sha, { state: 'DISMISSED' })], /No listed approver/],
      [[approval(sha), approval(sha, { state: 'CHANGES_REQUESTED' })], /requested changes/],
      [[approval('e'.repeat(40))], /changed after it was approved/],
    ];
    for (const [reviews, message] of cases) {
      hub.reviewList = reviews;
      expect(await check(pen)).toMatchObject({ state: 'failed', detail: expect.stringMatching(message) });
    }
  });

  it('refuse unmerged pull requests, ordinary links and an empty approver list', async () => {
    hub.pr.merged = false;
    expect((await check(pen)).detail).toMatch(/not merged/);
    hub.pr.merged = true;
    expect((await check({ id: 'pen-test', evidence: 'https://example.com/report.pdf' })).state).toBe('failed');
    expect((await check({ id: 'pen-test', evidence: 'https://github.com/someone/else/pull/7' })).state).toBe('failed');
    box.manifest.spec.approvers = [];
    expect((await check(pen)).detail).toMatch(/No approvers/);
  });

  it('need the same sign-off to skip a gate as to complete it', async () => {
    expect((await check({ id: 'pen-test', status: 'n/a', reason: 'not needed' })).state).toBe('failed');
    expect(await check({ id: 'runbook', status: 'n/a', reason: 'nah' })).toMatchObject({ state: 'failed', detail: expect.stringContaining('needs sign-off') });
    expect((await check(skipLoad)).state).toBe('verified');
  });

  it('refuse an approval of a pull request that did not claim this gate', async () => {
    expect(await check({ id: 'release-approval', evidence: PR })).toMatchObject({ state: 'failed', detail: expect.stringContaining('does not mark "release-approval" as done') });
    hub.pr.base.sha = sha; // the claim was already there before #7, so #7 did not make it
    expect((await check(pen)).state).toBe('failed');
  });

  it('refuse a pull request that only touched the notes of a claimed gate', async () => {
    box.manifest.gates = [{ status: 'complete', ...pen }];
    hub.pr.base.sha = box.commit();
    box.manifest.gates = [{ status: 'complete', ...pen, notes: 'reworded' }];
    hub.pr.head.sha = box.commit();
    hub.reviewList = [approval(hub.pr.head.sha)];
    expect((await check(pen)).state).toBe('failed');
  });

  it('count co-authors as contributors, and refuse co-authors who cannot be identified', async () => {
    hub.commits[0]!.commit.message = 'Fix\n\nCo-authored-by: Sam Smith <12345+Sam@users.noreply.github.com>';
    expect((await check(pen)).detail).toMatch(/contributed to it/);
    hub.commits[0]!.commit.message = 'Fix\n\nco-authored-by: Someone <someone@example.com>';
    expect((await check(pen)).detail).toMatch(/co-author \(Someone\) who cannot be matched/);
    hub.commits[0]!.commit.message = 'Fix\n\nCo-authored-by: Pat <pat@users.noreply.github.com>';
    expect((await check(pen)).state).toBe('verified');
  });
});

describe('documents', () => {
  it('check files in the repository and say when a link cannot be checked', async () => {
    expect((await check({ id: 'runbook', evidence: 'docs/RUNBOOK.md' })).state).toBe('verified');
    expect((await check({ id: 'runbook', evidence: `${LINK}/blob/main/docs/RUNBOOK.md#top` })).state).toBe('verified');
    expect((await check({ id: 'runbook', evidence: 'docs/MISSING.md' })).state).toBe('failed');
    expect((await check({ id: 'runbook', evidence: 'docs/EMPTY.md' })).state).toBe('failed');
    expect((await check({ id: 'runbook', evidence: 'https://wiki.example.com/runbook' })).state).toBe('linked');
  });

  it('accept only a real file, never a folder, link or submodule', async () => {
    symlinkSync('RUNBOOK.md', join(box.dir, 'docs/LINK.md'));
    box.git('add', '-A');
    box.git('update-index', '--add', '--cacheinfo', `160000,${box.git('rev-parse', 'HEAD')},vendor/lib`);
    box.commit();
    expect((await check({ id: 'runbook', evidence: './docs/RUNBOOK.md' })).state).toBe('verified');
    for (const evidence of ['docs', 'docs/', 'src', '.', './', 'docs/RUNBOOK.md/', 'docs/LINK.md', 'vendor/lib', `${LINK}/tree/main/docs`, `${LINK}/blob/main/docs`, LINK, `${LINK}/`, `${LINK}/blob/main/docs/`, `${LINK}/blob/main/`]) {
      expect((await check({ id: 'runbook', evidence })).state, evidence).toBe('failed');
    }
  });
});

describe('failing closed', () => {
  it('blocks when GitHub cannot be asked', async () => {
    const result = await check({ id: 'functional', evidence: `${LINK}/actions/runs/99` });
    expect(result).toMatchObject({ state: 'unchecked', detail: expect.stringContaining('could not find it') });
    const evaluation = evaluate(catalog, { environments: ['production'], exposure: 'public', gates: box.manifest.gates, checks: [result] }, 'production');
    expect(evaluation.blocking).toContain('functional');
  });

  it('blocks when the proven commit cannot be fetched', async () => {
    hub.runs = [run('f'.repeat(40))];
    expect(await check({ id: 'functional', evidence: CI })).toMatchObject({ state: 'unchecked', detail: expect.stringContaining('not available') });
    hub.runs = [run('--output=/tmp/x')];
    expect((await check({ id: 'functional', evidence: CI })).state).toBe('unchecked');
  });

  it('watches the whole repository when an area is not described', async () => {
    delete box.manifest.spec.areas;
    hub.runs = [run(box.commit())];
    box.write('README.md', 'new');
    expect((await check({ id: 'functional', evidence: CI })).state).toBe('reopened');
  });

  it('refuses an area that matches no files', async () => {
    box.manifest.spec.areas = { code: ['scr/**'] };
    hub.runs = [run(box.commit())];
    expect(await check({ id: 'functional', evidence: CI })).toMatchObject({ state: 'failed', detail: expect.stringContaining('matches no files') });
  });
});

describe('verifyFromCheckout', () => {
  it('refuses a manifest that claims another repository', async () => {
    box.commit();
    await expect(verifyFromCheckout(box.manifest, join(box.dir, 'launchpad.yaml'), { GITHUB_REPOSITORY: 'acme/other' })).rejects.toThrow(/does not match/);
    await expect(verifyFromCheckout(box.manifest, join(box.dir, 'launchpad.yaml'), {})).rejects.toThrow(/no GitHub origin/);
  });

  it('finds the repository from the origin remote', async () => {
    box.git('remote', 'add', 'origin', `git@github.com:${REPO}.git`);
    box.manifest.gates = [{ id: 'runbook', status: 'complete', evidence: 'docs/RUNBOOK.md' }];
    box.commit();
    expect(await verifyFromCheckout(box.manifest, join(box.dir, 'launchpad.yaml'), {})).toMatchObject([{ state: 'verified' }]);
    expect(repositoryName('https://github.com.evil.test/acme/shop')).toBeUndefined();
  });
});
