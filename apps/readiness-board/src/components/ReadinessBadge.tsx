import type { ReadinessSummary } from '../types';

export function ReadinessBadge({ summary }: { summary: ReadinessSummary }) {
  const pct = summary.required === 0 ? 100 : Math.round((summary.satisfied / summary.required) * 100);
  const label = summary.ready ? 'Ready' : summary.errors > 0 ? 'Manifest errors' : `${summary.blocking} blocking`;
  return (
    <div className={`badge ${summary.ready ? 'badge--ready' : 'badge--blocked'}`}>
      <div className="badge__head">
        <span className="badge__env">{summary.environment}</span>
        <span className="badge__label">{label}</span>
      </div>
      <div
        className="meter"
        role="progressbar"
        aria-label={`${summary.environment} gates cleared`}
        aria-valuemin={0}
        aria-valuemax={summary.required}
        aria-valuenow={summary.satisfied}
      >
        <div className="meter__fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="badge__count">
        {summary.satisfied}/{summary.required} gates
      </span>
    </div>
  );
}
