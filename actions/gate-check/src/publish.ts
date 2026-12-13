import type { Check, Manifest } from './types.js';

export interface PublishOptions {
  apiUrl: string;
  apiKey: string;
  manifest: Manifest;
  checks: Check[];
  commitSha?: string;
  runUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Sends the manifest to the Readiness API so the board reflects the latest gate state.
 * The API re-evaluates on its side; this call never decides whether a deploy may proceed.
 */
export async function publishManifest(opts: PublishOptions): Promise<void> {
  const doFetch = opts.fetchImpl ?? fetch;
  const url = `${opts.apiUrl.replace(/\/+$/, '')}/api/v1/apps/${encodeURIComponent(opts.manifest.metadata.name)}/manifest`;
  const body: Record<string, unknown> = { manifest: opts.manifest, checks: opts.checks };
  if (opts.commitSha) body.commitSha = opts.commitSha;
  if (opts.runUrl) body.runUrl = opts.runUrl;

  const res = await doFetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': opts.apiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
  });
  if (!res.ok) {
    throw new Error(`Readiness API returned ${res.status} for ${url}`);
  }
}
