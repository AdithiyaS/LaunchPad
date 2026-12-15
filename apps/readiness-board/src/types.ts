/** Response shapes of the Readiness API (apps/readiness-api). */
export type Environment = 'testing' | 'production';
export type GateStatus = 'not-started' | 'in-progress' | 'blocked' | 'complete' | 'n/a';
export type GateOutcome = 'satisfied' | 'not-applicable' | 'unsatisfied';

export interface ReadinessSummary {
  environment: Environment;
  ready: boolean;
  satisfied: number;
  required: number;
  blocking: number;
  errors: number;
}

export interface AppSummary {
  name: string;
  owner: string;
  supportOwner: string;
  exposure: 'internal' | 'public';
  dataClassification: string;
  updatedAt: string;
  readiness: ReadinessSummary[];
}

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
  proof?: 'automated' | 'approval' | 'document';
  check?: { state: 'verified' | 'linked' | 'reopened' | 'failed' | 'unchecked'; detail: string };
}

export interface EvaluationError {
  code: string;
  gateId?: string;
  message: string;
}

export interface EvaluationResult {
  environment: Environment;
  ready: boolean;
  blocking: string[];
  errors: EvaluationError[];
  gates: GateResult[];
}

export interface AppDetail {
  name: string;
  description?: string;
  owner: string;
  supportOwner: string;
  repository: string;
  dataClassification: string;
  exposure: 'internal' | 'public';
  environments: Environment[];
  commitSha?: string;
  runUrl?: string;
  updatedAt: string;
  evaluations: EvaluationResult[];
}

export interface Catalog {
  version: number;
  categories: { id: string; title: string }[];
  /** Older API versions did not send gates. */
  gates?: { id: string; summary?: string }[];
}
