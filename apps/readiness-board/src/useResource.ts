import { useCallback, useEffect, useRef, useState } from 'react';

export type Resource<T> =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; data: T };

/**
 * Loads data, optionally refreshing on an interval. Stale requests are aborted so a slow
 * response can never overwrite a newer one. Background refreshes keep showing the last data.
 */
export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  deps: readonly unknown[],
  refreshMs?: number,
): { resource: Resource<T>; reload: () => void } {
  const [resource, setResource] = useState<Resource<T>>({ state: 'loading' });
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const depsKey = JSON.stringify(deps);
  const lastDepsKey = useRef(depsKey);

  useEffect(() => {
    // New inputs (e.g. a different app selected): drop the old data so it can't mask a failure for the new one.
    if (lastDepsKey.current !== depsKey) {
      lastDepsKey.current = depsKey;
      setResource({ state: 'loading' });
    }
    const controller = new AbortController();
    loadRef
      .current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResource({ state: 'ready', data });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : String(err);
        // A failed background refresh keeps the last good data on screen.
        setResource((prev) => (prev.state === 'ready' ? prev : { state: 'error', message }));
      });
    return () => controller.abort();
  }, [depsKey, tick]);

  useEffect(() => {
    if (!refreshMs) return undefined;
    const id = setInterval(reload, refreshMs);
    return () => clearInterval(id);
  }, [refreshMs, reload]);

  return { resource, reload };
}
