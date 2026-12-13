export type Environment = 'testing' | 'production';
export type Exposure = 'internal' | 'public';
export type GateStatus = 'not-started' | 'in-progress' | 'blocked' | 'complete' | 'n/a';

export interface CatalogGate {
  id: string;
  category: string;
  title: string;
  requiredFor: Environment[];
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
    runtime: { port: number; health: { liveness: string; readiness: string } };
    build: { context: string; dockerfile: string; test: string };
    environments: Environment[];
    exposure: Exposure;
  };
  gates: GateEntry[];
}

/** The subset of a manifest the evaluator needs. Kept small so the rules stay pure and easy to test. */
export interface EvaluationInput {
  environments: Environment[];
  exposure: Exposure;
  gates: GateEntry[];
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
}

export interface EvaluationResult {
  environment: Environment;
  ready: boolean;
  blocking: string[];
  errors: EvaluationError[];
  gates: GateResult[];
}
