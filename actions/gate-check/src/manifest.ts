import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';
import schema from '../../../spec/launchpad.schema.json';
import catalogJson from '../../../spec/gate-catalog.json';
import type { Catalog, Manifest } from './types.js';

export const catalog = catalogJson as Catalog;

export class ManifestError extends Error {
  constructor(
    message: string,
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = 'ManifestError';
  }
}

const ajv = new Ajv2020({ allErrors: true, strict: true });
(addFormats as unknown as (a: Ajv2020) => void)(ajv);
const validate = ajv.compile<Manifest>(schema);

/** Parses YAML text and validates it against the LaunchPad schema. Throws ManifestError with every problem found. */
export function parseManifest(text: string, source = 'launchpad.yaml'): Manifest {
  let data: unknown;
  try {
    data = parse(text);
  } catch (err) {
    throw new ManifestError(`${source} is not valid YAML: ${(err as Error).message}`);
  }
  if (!validate(data)) {
    const details = (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'is invalid'}`);
    throw new ManifestError(`${source} does not match the LaunchPad schema.`, details);
  }
  return data;
}
