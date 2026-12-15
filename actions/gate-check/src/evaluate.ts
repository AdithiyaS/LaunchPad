import type {
  Catalog,
  CatalogGate,
  Check,
  CheckState,
  Environment,
  EvaluationError,
  EvaluationInput,
  EvaluationResult,
  GateEntry,
  GateResult,
} from './types.js';

/**
 * Evaluates whether an application may be deployed to an environment.
 * Pure function: same input, same output. Rules are specified in spec/README.md
 * and pinned by spec/test-vectors/evaluation.json.
 */
export function evaluate(catalog: Catalog, input: EvaluationInput, environment: Environment): EvaluationResult {
  const errors: EvaluationError[] = [];
  const known = new Map(catalog.gates.map((g) => [g.id, g]));
  const entries = new Map<string, GateEntry>();
  const checks = new Map<string, Check>();
  for (const c of input.checks ?? []) {
    // Two reports about one gate cannot both be right: neither is trusted.
    checks.set(c.gateId, checks.has(c.gateId) ? { gateId: c.gateId, state: 'unchecked', detail: CONFLICTING } : c);
  }

  for (const entry of input.gates) {
    if (!known.has(entry.id)) {
      errors.push({ code: 'LP001', gateId: entry.id, message: `Unknown gate "${entry.id}" is not in the catalog.` });
      continue;
    }
    if (entries.has(entry.id)) {
      errors.push({ code: 'LP002', gateId: entry.id, message: `Gate "${entry.id}" is listed more than once.` });
      continue;
    }
    if (entry.status === 'n/a' && isBlank(entry.reason)) {
      errors.push({ code: 'LP003', gateId: entry.id, message: `Gate "${entry.id}" is n/a but gives no reason.` });
    }
    if (entry.status === 'complete' && isBlank(entry.evidence)) {
      errors.push({ code: 'LP004', gateId: entry.id, message: `Gate "${entry.id}" is complete but links no evidence.` });
    }
    if (!isBlank(entry.evidence) && !isEvidenceReference(entry.evidence)) {
      errors.push({
        code: 'LP006',
        gateId: entry.id,
        message: `Evidence for gate "${entry.id}" must be an https link or a file path in the repository.`,
      });
    }
    entries.set(entry.id, entry);
  }

  if (!input.environments.includes(environment)) {
    errors.push({
      code: 'LP005',
      message: `Environment "${environment}" is not declared in spec.environments (${input.environments.join(', ')}).`,
    });
  }

  const gates: GateResult[] = catalog.gates
    .filter((g) => g.requiredFor.includes(environment))
    .map((g) => toResult(g, entries.get(g.id), input, checks.get(g.id)));

  const blocking = gates.filter((g) => g.outcome === 'unsatisfied').map((g) => g.id);

  return { environment, ready: errors.length === 0 && blocking.length === 0, blocking, errors, gates };
}

function toResult(gate: CatalogGate, entry: GateEntry | undefined, input: EvaluationInput, check: Check | undefined): GateResult {
  const base: GateResult = {
    id: gate.id,
    title: gate.title,
    category: gate.category,
    status: entry?.status ?? 'not-started',
    outcome: 'unsatisfied',
    proof: gate.proof,
  };
  if (entry?.owner) base.owner = entry.owner;
  if (entry?.evidence) base.evidence = entry.evidence;
  if (entry?.reason) base.reason = entry.reason;
  if (entry?.notes) base.notes = entry.notes;

  if (!applies(gate, input)) {
    return { ...base, outcome: 'not-applicable', reason: base.reason ?? describeCondition(gate) };
  }
  if (needsCheck(gate, entry)) {
    base.check = check ? { state: check.state, detail: check.detail } : UNCHECKED;
  }
  return { ...base, outcome: isSatisfied(gate, entry, base.check?.state) ? 'satisfied' : 'unsatisfied' };
}

function applies(gate: CatalogGate, input: EvaluationInput): boolean {
  const when = gate.appliesWhen;
  if (!when) return true;
  return when.exposure === undefined || when.exposure === input.exposure;
}

const UNCHECKED = { state: 'unchecked', detail: 'The pipeline has not checked this evidence yet.' } as const;
const CONFLICTING = 'Conflicting checks were reported for this gate, so none of them counts.';

/** Every claim of "done" is checked. Skipping a test or a sign-off is also a claim, so it needs sign-off too. */
export function needsCheck(gate: CatalogGate, entry: GateEntry | undefined): boolean {
  if (entry?.status === 'complete') return true;
  return entry?.status === 'n/a' && gate.proof !== 'document';
}

function isSatisfied(gate: CatalogGate, entry: GateEntry | undefined, state: CheckState | undefined): boolean {
  if (!entry) return false;
  if (entry.status === 'n/a') {
    return !isBlank(entry.reason) && (gate.proof === 'document' || (isEvidenceReference(entry.evidence) && state === 'verified'));
  }
  if (entry.status !== 'complete' || !isEvidenceReference(entry.evidence)) return false;
  return state === 'verified' || (state === 'linked' && gate.proof === 'document');
}

function describeCondition(gate: CatalogGate): string {
  return gate.appliesWhen?.exposure ? `Applies only to ${gate.appliesWhen.exposure} apps.` : 'Not applicable.';
}

const HTTPS_LINK = /^https:\/\/[A-Za-z0-9][A-Za-z0-9.-]*(:[0-9]+)?([/?#][!-~]*)?$/;
const REPO_PATH = /^(?!.*\.\.)[A-Za-z0-9._][A-Za-z0-9._/-]*$/;

/** Free text such as "done" with spaces is not evidence. Whether the target is real is checked separately. */
export function isEvidenceReference(value: string | undefined): boolean {
  return value !== undefined && (HTTPS_LINK.test(value) || REPO_PATH.test(value));
}

function isBlank(value: string | undefined): boolean {
  return value === undefined || value.trim() === '';
}
