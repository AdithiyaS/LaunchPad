import { useState } from 'react';
import { safeHref } from '../api';
import { LEGEND, resultLabel, whatClears, whyBlocked } from '../explain';
import type { AppDetail, Catalog, EvaluationResult, GateResult } from '../types';

interface Props {
  app: AppDetail;
  catalog: Catalog;
}

export function AppDetailView({ app, catalog }: Props) {
  const [envIndex, setEnvIndex] = useState(0);
  const evaluation = app.evaluations[envIndex] ?? app.evaluations[0];
  const runHref = safeHref(app.runUrl);
  const repoHref = safeHref(app.repository);
  const summaries = new Map((catalog.gates ?? []).map((g) => [g.id, g.summary]));

  return (
    <section className="detail" aria-labelledby="detail-title">
      <header className="detail__header">
        <h2 id="detail-title">{app.name}</h2>
        {app.description && <p className="detail__desc">{app.description}</p>}
        <dl className="facts">
          <div><dt>Owner</dt><dd>{app.owner}</dd></div>
          <div><dt>Support</dt><dd>{app.supportOwner}</dd></div>
          <div><dt>Data</dt><dd>{app.dataClassification}</dd></div>
          <div><dt>Exposure</dt><dd>{app.exposure}</dd></div>
          <div>
            <dt>Last check</dt>
            <dd>
              {new Date(app.updatedAt).toLocaleString()}
              {app.commitSha && <> · <code>{app.commitSha.slice(0, 7)}</code></>}
              {runHref && <> · <a href={runHref} target="_blank" rel="noreferrer">pipeline run</a></>}
            </dd>
          </div>
          {repoHref && <div><dt>Repo</dt><dd><a href={repoHref} target="_blank" rel="noreferrer">{app.repository}</a></dd></div>}
        </dl>
      </header>

      <div className="tabs" role="tablist" aria-label="Environments">
        {app.evaluations.map((e, i) => (
          <button
            key={e.environment}
            role="tab"
            type="button"
            aria-selected={i === envIndex}
            className={`tab ${i === envIndex ? 'tab--active' : ''}`}
            onClick={() => setEnvIndex(i)}
          >
            <span className="tab__env">{e.environment}</span> {e.ready ? '✓' : `· ${e.blocking.length} blocking`}
          </button>
        ))}
      </div>

      {evaluation && (
        <div role="tabpanel" aria-label={`${evaluation.environment} gates`}>
          <p className={`verdict ${evaluation.ready ? 'verdict--ready' : 'verdict--blocked'}`}>
            {evaluation.ready
              ? `Ready for ${evaluation.environment}.`
              : `Not ready for ${evaluation.environment}: deploys are blocked until every required gate is cleared.`}
          </p>

          {evaluation.errors.length > 0 && (
            <div className="errors" role="alert">
              <h3>Manifest errors</h3>
              <ul>
                {evaluation.errors.map((err, i) => (
                  <li key={`${err.code}-${i}`}>
                    <code>{err.code}</code> {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Blockers evaluation={evaluation} />
          <Legend />

          {catalog.categories.map((category) => {
            const gates = evaluation.gates.filter((g) => g.category === category.id);
            if (gates.length === 0) return null;
            return (
              <div key={category.id} className="category">
                <h3>{category.title}</h3>
                <table className="gates">
                  <colgroup>
                    <col className="gates__title" />
                    <col className="gates__result" />
                    <col className="gates__status" />
                    <col className="gates__owner" />
                    <col />
                  </colgroup>
                  <thead>
                    <tr><th scope="col">Gate</th><th scope="col">Result</th><th scope="col">Status</th><th scope="col">Owner</th><th scope="col">Proof and what was checked</th></tr>
                  </thead>
                  <tbody>
                    {gates.map((g) => (
                      <GateRow key={g.id} gate={g} summary={summaries.get(g.id)} />
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function GateRow({ gate, summary }: { gate: GateResult; summary: string | undefined }) {
  const href = safeHref(gate.evidence);
  const label = resultLabel(gate);
  return (
    <tr id={`gate-${gate.id}`} className={`gate gate--${gate.outcome}`}>
      <td>
        {gate.title}
        {summary && <div className="gate__summary">{summary}</div>}
      </td>
      <td><span className={`pill pill--${gate.outcome} pill--${label.toLowerCase().replace(/\s+/g, '-')}`}>{label}</span></td>
      <td>{gate.status}</td>
      <td>{gate.owner ?? '—'}</td>
      <td>
        {/* A checked file path is named in the check result; show it only once. */}
        {href ? <a href={href} target="_blank" rel="noreferrer">evidence</a> : gate.evidence && !gate.check && <code>{gate.evidence}</code>}
        {gate.reason && <div>{gate.reason}</div>}
        {gate.check && <div className="gate__check">{gate.check.detail}</div>}
        {gate.notes && <div className="gate__notes">Note: {gate.notes}</div>}
        {!gate.evidence && !gate.reason && !gate.check && !gate.notes && '—'}
      </td>
    </tr>
  );
}

function Blockers({ evaluation }: { evaluation: EvaluationResult }) {
  const blockers = evaluation.gates.filter((g) => g.outcome === 'unsatisfied');
  if (blockers.length === 0) return null;
  return (
    <section className="blockers" aria-labelledby="blockers-title">
      <h3 id="blockers-title">
        What blocks {evaluation.environment} ({blockers.length})
      </h3>
      <ol>
        {blockers.map((g) => (
          <li key={g.id}>
            <a href={`#gate-${g.id}`} className="blockers__title">{g.title}</a>
            {g.owner && <span className="blockers__owner"> · {g.owner}</span>}
            <div>{whyBlocked(g, evaluation.errors)}</div>
            {g.notes && <div className="gate__notes">Note: {g.notes}</div>}
            {whatClears(g.proof, g.status) && <div className="blockers__clears">{whatClears(g.proof, g.status)}</div>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Legend() {
  return (
    <details className="legend">
      <summary>How to read this</summary>
      <dl>
        {LEGEND.map(([term, meaning]) => (
          <div key={term}><dt>{term}</dt><dd>{meaning}</dd></div>
        ))}
      </dl>
    </details>
  );
}
