import type { AppSummary } from '../types';
import { ReadinessBadge } from './ReadinessBadge';

interface Props {
  apps: AppSummary[];
  selected?: string | undefined;
  onSelect: (name: string) => void;
}

export function AppList({ apps, selected, onSelect }: Props) {
  if (apps.length === 0) {
    return (
      <div className="empty">
        <h2>No apps onboarded yet</h2>
        <p>Add a launchpad.yaml to a repository and run the pipeline. The app appears here after its first gate check.</p>
      </div>
    );
  }
  return (
    <ul className="app-list" aria-label="Onboarded applications">
      {apps.map((app) => (
        <li key={app.name}>
          <button
            type="button"
            className={`app-card ${selected === app.name ? 'app-card--selected' : ''}`}
            aria-pressed={selected === app.name}
            onClick={() => onSelect(app.name)}
          >
            <div className="app-card__head">
              <h2 className="app-card__name">{app.name}</h2>
              <span className={`tag tag--${app.exposure}`}>{app.exposure}</span>
            </div>
            <p className="app-card__meta">
              Owner {app.owner} · Support {app.supportOwner}
            </p>
            <div className="app-card__badges">
              {app.readiness.map((r) => (
                <ReadinessBadge key={r.environment} summary={r} />
              ))}
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
