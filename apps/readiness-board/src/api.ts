import type { AppDetail, AppSummary, Catalog } from './types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const init: RequestInit = { headers: { Accept: 'application/json' } };
  if (signal) init.signal = signal;
  const res = await fetch(path, init);
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // Non-JSON error body: keep the generic message.
    }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

export const api = {
  listApps: (signal?: AbortSignal) => getJson<AppSummary[]>('/api/v1/apps', signal),
  getApp: (name: string, signal?: AbortSignal) => getJson<AppDetail>(`/api/v1/apps/${encodeURIComponent(name)}`, signal),
  getCatalog: (signal?: AbortSignal) => getJson<Catalog>('/api/v1/catalog', signal),
};

/** Evidence links come from manifests: only render http(s) URLs. */
export function safeHref(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}
