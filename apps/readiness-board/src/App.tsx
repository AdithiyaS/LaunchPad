import { useEffect, useState } from 'react';
import { api } from './api';
import { AppDetailView } from './components/AppDetailView';
import { AppList } from './components/AppList';
import { useResource } from './useResource';

const REFRESH_MS = 30_000;

function appFromHash(): string | undefined {
  const match = /^#app=([^&]+)$/.exec(window.location.hash);
  if (!match) return undefined;
  try {
    return decodeURIComponent(match[1] as string);
  } catch {
    return undefined;
  }
}

export function App() {
  const [selected, setSelected] = useState<string | undefined>(appFromHash);
  const apps = useResource((s) => api.listApps(s), [], REFRESH_MS);
  const names = apps.resource.state === 'ready' ? apps.resource.data.map((a) => a.name) : undefined;

  // Open on an app: the one in the link if it exists, otherwise the first one.
  useEffect(() => {
    if (!names || names.length === 0) return;
    if (selected === undefined || !names.includes(selected)) setSelected(names[0]);
  }, [names?.join('\n'), selected]); // the list is compared by its names, not by identity, so a refresh does not re-run this

  const select = (name: string) => {
    setSelected(name);
    try {
      window.history.replaceState(null, '', `#app=${encodeURIComponent(name)}`);
    } catch {
      // Sandboxed frames may refuse; the selection still works.
    }
  };
  const catalog = useResource((s) => api.getCatalog(s), []);
  const detail = useResource(
    (s) => (selected ? api.getApp(selected, s) : Promise.resolve(undefined)),
    [selected],
    selected ? REFRESH_MS : undefined,
  );

  const readyCount =
    apps.resource.state === 'ready' ? apps.resource.data.filter((a) => a.readiness.every((r) => r.ready)).length : 0;

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1>Readiness Board</h1>
          <p className="topbar__sub">Production readiness as code · every gate, owner and piece of evidence in one place</p>
        </div>
        {apps.resource.state === 'ready' && (
          <p className="topbar__stat" aria-live="polite">
            {readyCount} of {apps.resource.data.length} apps ready everywhere
          </p>
        )}
      </header>

      <main className="layout">
        <section className="layout__list" aria-label="Applications">
          {apps.resource.state === 'loading' && <p className="status">Loading apps…</p>}
          {apps.resource.state === 'error' && (
            <div className="status status--error" role="alert">
              <p>Could not load apps: {apps.resource.message}</p>
              <button type="button" onClick={apps.reload}>Retry</button>
            </div>
          )}
          {apps.resource.state === 'ready' && (
            <AppList apps={apps.resource.data} selected={selected} onSelect={select} />
          )}
        </section>

        <section className="layout__detail" aria-label="Application detail">
          {!selected && <p className="status">Select an app to see its gates.</p>}
          {selected && detail.resource.state === 'loading' && <p className="status">Loading {selected}…</p>}
          {selected && detail.resource.state === 'error' && (
            <p className="status status--error" role="alert">Could not load {selected}: {detail.resource.message}</p>
          )}
          {selected && detail.resource.state === 'ready' && detail.resource.data && catalog.resource.state === 'ready' && (
            <AppDetailView key={selected} app={detail.resource.data} catalog={catalog.resource.data} />
          )}
        </section>
      </main>
    </div>
  );
}
