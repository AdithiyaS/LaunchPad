import { parse } from 'yaml';
import { isEvidenceReference, needsCheck } from './evaluate.js';
import type { Repo } from './git.js';
import type { GitHub, WorkflowRun } from './github.js';
import type { Catalog, CatalogGate, Check, CheckState, GateEntry, Manifest } from './types.js';

export interface VerifyContext {
  catalog: Catalog;
  manifest: Manifest;
  /** Manifest path from the repository root. */
  manifestPath: string;
  /** "owner/name" the release comes from. Evidence from any other repository is refused. */
  repository: string;
  repo: Repo;
  github: GitHub;
}

type Outcome = { state: CheckState; detail: string };

/** Runs started by maintainers' pushes and schedules. Pull request runs test a merge preview, not a real commit. */
const TRUSTED_EVENTS = new Set(['push', 'schedule', 'workflow_dispatch', 'merge_group']);
const EVERYTHING = ['**'];
const WORKFLOWS = '.github/workflows/**';

const verified = (detail: string): Outcome => ({ state: 'verified', detail });
const failed = (detail: string): Outcome => ({ state: 'failed', detail });

/**
 * Checks the proof behind every gate that claims to be done.
 * Fails closed: anything that cannot be checked is reported as unchecked, which blocks.
 */
export async function verifyEvidence(ctx: VerifyContext): Promise<Check[]> {
  const gates = new Map(ctx.catalog.gates.map((g) => [g.id, g]));
  const checks: Check[] = [];
  for (const entry of ctx.manifest.gates) {
    const gate = gates.get(entry.id);
    if (!gate || !needsCheck(gate, entry) || checks.some((c) => c.gateId === entry.id)) continue;
    let outcome: Outcome;
    try {
      outcome = await verifyGate(ctx, gate, entry);
    } catch (err) {
      outcome = { state: 'unchecked', detail: `Could not check: ${(err as Error).message}.` };
    }
    checks.push({ gateId: entry.id, state: outcome.state, detail: outcome.detail.slice(0, 1000) });
  }
  return checks;
}

async function verifyGate(ctx: VerifyContext, gate: CatalogGate, entry: GateEntry): Promise<Outcome> {
  if (entry.status === 'n/a') {
    if (!entry.evidence) return failed('Skipping this gate needs sign-off: link a pull request approved by a listed approver.');
    return verifyApproval(ctx, gate, entry.evidence);
  }
  if (!entry.evidence || !isEvidenceReference(entry.evidence)) return failed('No usable evidence.');
  switch (gate.proof) {
    case 'automated':
      return verifyRun(ctx, gate, entry.evidence, entry.job);
    case 'approval':
      return verifyApproval(ctx, gate, entry.evidence);
    case 'document':
      return verifyDocument(ctx, entry.evidence);
  }
}

// --- Documents -------------------------------------------------------------

async function verifyDocument(ctx: VerifyContext, evidence: string): Promise<Outcome> {
  if (!evidence.startsWith('https://')) {
    return (await ctx.repo.hasFile(evidence)) ? verified(`${evidence} exists in this release.`) : failed(`${evidence} is missing or empty in this release.`);
  }
  const link = githubPath(evidence, ctx.repository);
  if (link !== undefined) {
    // A link into this repository can be checked, so it must point at a file: a folder or the home page proves nothing.
    const file = /^blob\/[^/]+\/([^?#]+)/.exec(link)?.[1];
    return file ? verifyDocument(ctx, decodeURIComponent(file)) : failed(`Link to a file in ${ctx.repository} (a …/blob/… link), not a folder or page.`);
  }
  return { state: 'linked', detail: `Link to ${new URL(evidence).hostname}. LaunchPad cannot check what is behind it.` };
}

// --- Automated checks ------------------------------------------------------

async function verifyRun(ctx: VerifyContext, gate: CatalogGate, evidence: string, job: string | undefined): Promise<Outcome> {
  const link = githubPath(evidence, ctx.repository);
  const runId = link && /^actions\/runs\/(\d+)(?:\/|$)/.exec(link)?.[1];
  const workflow = link && /^actions\/workflows\/([\w.-]+\.ya?ml)$/.exec(link)?.[1];

  if (runId) {
    const run = await ctx.github.run(ctx.repository, Number(runId));
    if (!isTrusted(ctx, run)) return failed('That run was not started from this repository by a push, schedule or manual trigger.');
    const stale = await reopened(ctx, gate, run.head_sha, [WORKFLOWS]);
    return stale ?? (await runResult(ctx, run, job)) ?? failed('That run has not finished.');
  }
  if (workflow) {
    let latestStale: Outcome | undefined;
    for (const run of await ctx.github.workflowRuns(ctx.repository, workflow)) {
      if (!isTrusted(ctx, run)) continue;
      const stale = await reopened(ctx, gate, run.head_sha, [WORKFLOWS]);
      if (stale) {
        latestStale ??= stale;
        continue;
      }
      // The newest finished run for this exact code decides. An older pass never hides a newer failure.
      const result = await runResult(ctx, run, job);
      if (result) return result;
    }
    return latestStale ?? failed(`${workflow} has no finished run for this code.`);
  }
  return failed(`This gate needs a GitHub Actions run or workflow link from ${ctx.repository}.`);
}

const isTrusted = (ctx: VerifyContext, run: WorkflowRun): boolean =>
  TRUSTED_EVENTS.has(run.event) && sameRepo(run.head_repository?.full_name, ctx.repository);

/** Undefined while the run or job is still going. Only "success" counts: skipped and cancelled do not. */
async function runResult(ctx: VerifyContext, run: WorkflowRun, jobName: string | undefined): Promise<Outcome | undefined> {
  const at = `at ${run.head_sha.slice(0, 7)}`;
  const label = run.name ?? run.path;
  if (!jobName) {
    if (run.status !== 'completed') return undefined;
    return run.conclusion === 'success' ? verified(`${label} passed ${at}.`) : failed(`${label} finished as "${run.conclusion}" ${at}.`);
  }
  const jobs = (await ctx.github.jobs(ctx.repository, run.id)).filter((j) => j.name === jobName);
  if (jobs.length === 0) {
    return run.status === 'completed' ? failed(`${label} has no job named "${jobName}" ${at}.`) : undefined;
  }
  if (jobs.some((j) => j.status !== 'completed')) return undefined;
  const bad = jobs.find((j) => j.conclusion !== 'success');
  return bad ? failed(`${label} · ${jobName} finished as "${bad.conclusion}" ${at}.`) : verified(`${label} · ${jobName} passed ${at}.`);
}

// --- Human sign-off --------------------------------------------------------

async function verifyApproval(ctx: VerifyContext, gate: CatalogGate, evidence: string): Promise<Outcome> {
  const link = githubPath(evidence, ctx.repository);
  const number = Number(link && /^pull\/(\d+)(?:\/|$)/.exec(link)?.[1]);
  if (!number) return failed(`This gate needs a person's sign-off: link an approved pull request in ${ctx.repository}.`);

  const approvers = new Set((ctx.manifest.spec.approvers ?? []).map((a) => a.toLowerCase()));
  if (approvers.size === 0) return failed('No approvers are listed in spec.approvers.');

  const pr = await ctx.github.pull(ctx.repository, number);
  if (!pr.merged) return failed(`Pull request #${number} is not merged.`);

  // The approver must have seen the claim: the pull request itself marks this gate as done (or skipped).
  if (!(await claimsGate(ctx, gate.id, pr.base.sha, pr.head.sha))) {
    return failed(`#${number} does not mark "${gate.id}" as done in ${ctx.manifestPath}, so approving it did not approve this gate.`);
  }

  const commits = await ctx.github.pullCommits(ctx.repository, number);
  if (commits.length < pr.commits) return failed(`Pull request #${number} is too large to check who wrote it.`);
  const contributors = new Set<string>();
  if (pr.user) contributors.add(pr.user.login.toLowerCase());
  for (const c of commits) {
    if (!c.author) return failed(`Commit ${c.sha.slice(0, 7)} in #${number} is not linked to a GitHub account, so its author is unknown.`);
    contributors.add(c.author.login.toLowerCase());
    if (c.committer) contributors.add(c.committer.login.toLowerCase());
    for (const coAuthor of coAuthors(c.commit?.message ?? '')) {
      if (!coAuthor.login) return failed(`Commit ${c.sha.slice(0, 7)} in #${number} credits a co-author (${coAuthor.name}) who cannot be matched to a GitHub account.`);
      contributors.add(coAuthor.login.toLowerCase());
    }
  }

  // A person's latest decision wins; plain comments do not change it.
  const decisions = new Map<string, { login: string; state: string; commit: string | null }>();
  for (const r of await ctx.github.reviews(ctx.repository, number)) {
    if (!r.user || r.user.type === 'Bot' || !['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.state)) continue;
    decisions.set(r.user.login.toLowerCase(), { login: r.user.login, state: r.state, commit: r.commit_id });
  }
  const listed = [...decisions].filter(([id]) => approvers.has(id));
  const objection = listed.find(([, d]) => d.state === 'CHANGES_REQUESTED');
  if (objection) return failed(`${objection[1].login} requested changes on #${number}.`);
  const approved = listed.filter(([, d]) => d.state === 'APPROVED');
  if (approved.length === 0) return failed(`No listed approver has approved #${number}.`);
  const independent = approved.filter(([id]) => !contributors.has(id));
  if (independent.length === 0) return failed(`#${number} was only approved by someone who contributed to it.`);
  const current = independent.find(([, d]) => d.commit === pr.head.sha);
  if (!current) return failed(`#${number} changed after it was approved.`);

  const by = current[1].login;
  return (await reopened(ctx, gate, pr.head.sha, [])) ?? verified(`Approved by ${by} in #${number}, at ${pr.head.sha.slice(0, 7)}.`);
}

/** GitHub's private addresses contain the account name: 123+name@users.noreply.github.com. */
const NOREPLY = /^(?:\d+\+)?([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)@users\.noreply\.github\.com$/i;

function coAuthors(message: string): { name: string; login: string | undefined }[] {
  return [...message.matchAll(/^co-authored-by:\s*(.*?)\s*<([^>]*)>\s*$/gim)].map(([, name, email]) => ({
    name: (name ?? '').slice(0, 80),
    login: NOREPLY.exec((email ?? '').trim())?.[1],
  }));
}

/** True when the gate's entry changed between the two commits and is claimed (complete or n/a) at the second. */
async function claimsGate(ctx: VerifyContext, id: string, base: string, head: string): Promise<boolean> {
  const entryAt = async (sha: string) => {
    const text = await ctx.repo.readAt(sha, ctx.manifestPath);
    const gates = text === undefined ? [] : ((parse(text) as Manifest | null)?.gates ?? []);
    const entry = Array.isArray(gates) ? gates.find((g) => g?.id === id) : undefined;
    return entry ? { status: entry.status, evidence: entry.evidence, reason: entry.reason } : undefined;
  };
  const after = await entryAt(head);
  if (!after || (after.status !== 'complete' && after.status !== 'n/a')) return false;
  return JSON.stringify(await entryAt(base)) !== JSON.stringify(after);
}

// --- Is the proof about this code? -----------------------------------------

/**
 * Returns an outcome when files this gate depends on differ between the proven commit and the release.
 * Changes to gate statuses alone do not count, otherwise recording evidence would invalidate it.
 */
async function reopened(ctx: VerifyContext, gate: CatalogGate, sha: string, alsoWatch: string[]): Promise<Outcome | undefined> {
  const at = sha.slice(0, 7);
  const globs = [...alsoWatch];
  for (const area of gate.reopensOn ?? []) {
    const areaGlobs = ctx.manifest.spec.areas?.[area] ?? EVERYTHING;
    for (const glob of areaGlobs) {
      if (!(await ctx.repo.matchesAny([glob], ctx.manifestPath))) return failed(`spec.areas.${area}: "${glob}" matches no files.`);
    }
    globs.push(...areaGlobs);
  }

  const changed = await ctx.repo.changedSince(sha, globs, ctx.manifestPath);
  if (changed.length > 0) {
    const more = changed.length > 1 ? ` and ${changed.length - 1} more` : '';
    return { state: 'reopened', detail: `${changed[0]}${more} changed since this was proven at ${at}.` };
  }
  const before = await ctx.repo.readAt(sha, ctx.manifestPath);
  if (before === undefined) return { state: 'reopened', detail: `${ctx.manifestPath} did not exist when this was proven at ${at}.` };
  if (contract(parse(before) as Manifest) !== contract(ctx.manifest)) {
    return { state: 'reopened', detail: `The app's spec in ${ctx.manifestPath} changed since this was proven at ${at}.` };
  }
  return undefined;
}

/** The parts of a manifest that change what a proof means, such as the test command or public exposure. */
const contract = (m: Manifest): string => JSON.stringify(sortKeys({ spec: m?.spec, repository: m?.metadata?.repository }));

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sortKeys(v)]));
}

/** The part of a github.com link after "owner/name/", or undefined when it points anywhere else. */
function githubPath(link: string, repository: string): string | undefined {
  if (!link.startsWith('https://')) return undefined;
  const url = new URL(link);
  const [owner, name, ...rest] = url.pathname.slice(1).split('/');
  if (url.hostname !== 'github.com' || !sameRepo(`${owner}/${name}`, repository)) return undefined;
  return rest.join('/');
}

const sameRepo = (a: string | undefined, b: string): boolean => a?.toLowerCase() === b.toLowerCase();

