export type Environment = 'testing' | 'production';
export type Exposure = 'internal' | 'public';
export type GateStatus = 'not-started' | 'in-progress' | 'blocked' | 'complete' | 'n/a';

/** What it takes to clear a gate: a passing pipeline run, a person's sign-off, or a written record. */
export type Proof = 'automated' | 'approval' | 'document';
export type Area = 'code' | 'security' | 'infrastructure';

export interface CatalogGate {
  id: string;
  category: string;
  title: string;
  /** One plain sentence: what this gate means, for someone who has never seen it. */
  summary: string;
  requiredFor: Environment[];
  proof: Proof;
  reopensOn?: Area[];
  appliesWhen?: { exposure?: Exposure };
}

export interface Catalog {
  version: number;
  categories: { id: string; title: string }[];
  gates: CatalogGate[];
}

export interface GateEntry {
  id: string;
  status: GateStatus;
  owner?: string;
  evidence?: string;
  job?: string;
  reason?: string;
  notes?: string;
}

export interface Manifest {
  apiVersion: 'launchpad.dev/v1';
  kind: 'Application';
  metadata: {
    name: string;
    description?: string;
    owner: string;
    supportOwner: string;
    repository: string;
    dataClassification: 'public' | 'internal' | 'confidential' | 'restricted';
  };
  spec: {
    /** Used by the deploy kit only; the gate does not need them. */
    runtime?: { port: number; health: { liveness: string; readiness: string } };
    build?: { context: string; dockerfile: string; test: string };
    environments: Environment[];
    exposure: Exposure;
    areas?: Partial<Record<Area, string[]>>;
    approvers?: string[];
  };
  gates: GateEntry[];
}

/**
 * verified  the proof was checked and covers the code being released
 * linked    an external link that LaunchPad cannot check (documents only)
 * reopened  the proof was valid, but related files changed afterwards
 * failed    the proof was checked and does not hold
 * unchecked the proof could not be checked
 */
export type CheckState = 'verified' | 'linked' | 'reopened' | 'failed' | 'unchecked';

export interface Check {
  gateId: string;
  state: CheckState;
  detail: string;
}

/** The subset of a manifest the evaluator needs. Kept small so the rules stay pure and easy to test. */
export interface EvaluationInput {
  environments: Environment[];
  exposure: Exposure;
  gates: GateEntry[];
  checks?: Check[];
}

export type ErrorCode = 'LP001' | 'LP002' | 'LP003' | 'LP004' | 'LP005' | 'LP006';

export interface EvaluationError {
  code: ErrorCode;
  gateId?: string;
  message: string;
}

export type GateOutcome = 'satisfied' | 'not-applicable' | 'unsatisfied';

export interface GateResult {
  id: string;
  title: string;
  category: string;
  status: GateStatus;
  outcome: GateOutcome;
  owner?: string;
  evidence?: string;
  reason?: string;
  notes?: string;
  proof: Proof;
  check?: { state: CheckState; detail: string };
}

export interface EvaluationResult {
  environment: Environment;
  ready: boolean;
  blocking: string[];
  errors: EvaluationError[];
  gates: GateResult[];
}
