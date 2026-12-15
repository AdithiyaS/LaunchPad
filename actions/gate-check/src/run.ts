import { readFile } from 'node:fs/promises';
import { evaluate, needsCheck } from './evaluate.js';
import { catalog, ManifestError, parseManifest } from './manifest.js';
import { publishManifest } from './publish.js';
import { renderMarkdown } from './report.js';
import type { Check, Environment, EvaluationResult, Manifest } from './types.js';

export interface RunInputs {
  manifestPath: string;
  environment: string;
  failOnNotReady: boolean;
  apiUrl?: string;
  apiKey?: string;
  commitSha?: string;
  runUrl?: string;
}

/** Side effects are injected so the orchestration can be unit tested without GitHub. */
export interface RunPorts {
  readText(path: string): Promise<string>;
  info(message: string): void;
  warn(message: string): void;
  fail(message: string): void;
  setOutput(name: string, value: string): void;
  writeSummary(markdown: string): Promise<void>;
  publish?: typeof publishManifest;
  /** Checks the evidence. Without it every claim stays unchecked, which blocks. */
  verify?(manifest: Manifest, manifestPath: string): Promise<Check[]>;
}

const ENVIRONMENTS: readonly Environment[] = ['testing', 'production'];

export async function run(inputs: RunInputs, ports: RunPorts): Promise<EvaluationResult | undefined> {
  if (!ENVIRONMENTS.includes(inputs.environment as Environment)) {
    ports.fail(`Input "environment" must be one of: ${ENVIRONMENTS.join(', ')}. Got "${inputs.environment}".`);
    return undefined;
  }
  const environment = inputs.environment as Environment;

  let manifest;
  try {
    manifest = parseManifest(await ports.readText(inputs.manifestPath), inputs.manifestPath);
  } catch (err) {
    if (err instanceof ManifestError) {
      ports.fail([err.message, ...err.details.map((d) => `  - ${d}`)].join('\n'));
      return undefined;
    }
    ports.fail(`Could not read ${inputs.manifestPath}: ${(err as Error).message}`);
    return undefined;
  }

  let checks: Check[] = [];
  try {
    checks = (await ports.verify?.(manifest, inputs.manifestPath)) ?? [];
  } catch (err) {
    const why = `Could not check: ${(err as Error).message}.`;
    ports.warn(`Evidence could not be checked: ${(err as Error).message}`);
    // Every claim stays closed, and says why, so the report and the board do not just say "not checked yet".
    const gates = new Map(catalog.gates.map((g) => [g.id, g]));
    const claimed = manifest.gates.filter((e) => gates.has(e.id) && needsCheck(gates.get(e.id)!, e)).map((e) => e.id);
    checks = [...new Set(claimed)].map((gateId) => ({ gateId, state: 'unchecked', detail: why }));
  }

  const result = evaluate(
    catalog,
    { environments: manifest.spec.environments, exposure: manifest.spec.exposure, gates: manifest.gates, checks },
    environment,
  );

  ports.setOutput('ready', String(result.ready));
  ports.setOutput('blocking', result.blocking.join(','));
  await ports.writeSummary(renderMarkdown(manifest, result, catalog));

  if (inputs.apiUrl && inputs.apiKey) {
    try {
      const publish = ports.publish ?? publishManifest;
      const opts: Parameters<typeof publishManifest>[0] = { apiUrl: inputs.apiUrl, apiKey: inputs.apiKey, manifest, checks };
      if (inputs.commitSha) opts.commitSha = inputs.commitSha;
      if (inputs.runUrl) opts.runUrl = inputs.runUrl;
      await publish(opts);
      ports.info('Published manifest to the Readiness API.');
    } catch (err) {
      // Reporting must never decide a deploy: warn and carry on with the gate decision.
      ports.warn(`Could not publish to the Readiness API: ${(err as Error).message}`);
    }
  }

  if (result.ready) {
    ports.info(`${manifest.metadata.name} is ready for ${environment}.`);
  } else {
    const reasons = [
      ...result.errors.map((e) => `${e.code}: ${e.message}`),
      ...(result.blocking.length ? [`Blocking gates: ${result.blocking.join(', ')}`] : []),
      ...result.gates.filter((g) => g.outcome === 'unsatisfied' && g.check).map((g) => `  ${g.id} (${g.check?.state}): ${g.check?.detail}`),
    ];
    const message = `${manifest.metadata.name} is NOT ready for ${environment}.\n${reasons.join('\n')}`;
    if (inputs.failOnNotReady) ports.fail(message);
    else ports.warn(message);
  }
  return result;
}

export const fsReadText = (path: string): Promise<string> => readFile(path, 'utf8');
