import type { AppDetail, AppSummary, Catalog } from '../src/types';

export const summaries: AppSummary[] = [
  {
    name: 'readiness-api',
    owner: 'platform-team',
    supportOwner: 'platform-oncall',
    exposure: 'internal',
    dataClassification: 'internal',
    updatedAt: '2026-11-07T20:00:00Z',
    readiness: [
      { environment: 'testing', ready: true, satisfied: 10, required: 10, blocking: 0, errors: 0 },
      { environment: 'production', ready: false, satisfied: 15, required: 22, blocking: 7, errors: 0 },
    ],
  },
  {
    name: 'readiness-board',
    owner: 'platform-team',
    supportOwner: 'platform-oncall',
    exposure: 'public',
    dataClassification: 'internal',
    updatedAt: '2026-11-07T20:00:00Z',
    readiness: [
      { environment: 'testing', ready: true, satisfied: 10, required: 10, blocking: 0, errors: 0 },
      { environment: 'production', ready: true, satisfied: 22, required: 22, blocking: 0, errors: 0 },
    ],
  },
];

export const catalog: Catalog = {
  version: 1,
  categories: [
    { id: 'ownership', title: 'Ownership' },
    { id: 'security', title: 'Security' },
  ],
  gates: [
    { id: 'app-scope', summary: 'Someone has written down what the app does.' },
    { id: 'pen-test', summary: 'A security tester tried to break in.' },
  ],
};

export const detail: AppDetail = {
  name: 'readiness-api',
  description: 'Stores manifests and evaluates gates.',
  owner: 'platform-team',
  supportOwner: 'platform-oncall',
  repository: 'https://github.com/example/launchpad',
  dataClassification: 'internal',
  exposure: 'internal',
  environments: ['testing', 'production'],
  commitSha: '0123abcdef',
  runUrl: 'https://github.com/example/launchpad/actions/runs/1',
  updatedAt: '2026-11-07T20:00:00Z',
  evaluations: [
    {
      environment: 'testing',
      ready: true,
      blocking: [],
      errors: [],
      gates: [
        { id: 'app-scope', title: 'Scope and ownership recorded', category: 'ownership', status: 'complete', outcome: 'satisfied', owner: 'platform-team', evidence: 'https://example.com/intake', proof: 'document', check: { state: 'verified', detail: 'apps/x exists in this release.' } },
      ],
    },
    {
      environment: 'production',
      ready: false,
      blocking: ['pen-test'],
      errors: [{ code: 'LP004', gateId: 'load', message: 'Gate "load" is complete but links no evidence.' }],
      gates: [
        { id: 'app-scope', title: 'Scope and ownership recorded', category: 'ownership', status: 'complete', outcome: 'satisfied', owner: 'platform-team', evidence: 'javascript:alert(1)' },
        { id: 'pen-test', title: 'Penetration test complete', category: 'security', status: 'complete', outcome: 'unsatisfied', proof: 'approval', owner: 'security-team', notes: 'Retest booked for Friday.', check: { state: 'reopened', detail: 'src/auth/login.ts changed since this was proven at abc1234.' } },
        { id: 'repo-access', title: 'Repository protections and CODEOWNERS', category: 'ownership', status: 'complete', outcome: 'unsatisfied', proof: 'document', check: { state: 'unchecked', detail: 'Could not check: GitHub could not be reached.' } },
        { id: 'exposure-review', title: 'External exposure approved', category: 'security', status: 'not-started', outcome: 'not-applicable', reason: 'Applies only to public apps.' },
      ],
    },
  ],
};

/** Routes fetch calls to canned responses by URL. */
export function mockFetch(routes: Record<string, unknown | (() => Response)>) {
  return (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const route = routes[url];
    if (route === undefined) return Promise.resolve(new Response('not found', { status: 404 }));
    if (typeof route === 'function') return Promise.resolve((route as () => Response)());
    return Promise.resolve(new Response(JSON.stringify(route), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  };
}
