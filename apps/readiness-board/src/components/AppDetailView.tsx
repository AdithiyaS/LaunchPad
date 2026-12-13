import { useState } from 'react';
import { safeHref } from '../api';
import type { AppDetail, Catalog, GateResult } from '../types';

const OUTCOME_LABEL: Record<GateResult['outcome'], string> = {
  satisfied: 'Cleared',
  'not-applicable': 'Not applicable',
  unsatisfied: 'Blocking',
};

interface Props {
  app: AppDetail;
  catalog: Catalog;
}

export function AppDetailView({ app, catalog }: Props) {
  const [envIndex, setEnvIndex] = useState(0);
  const evaluation = app.evaluations[envIndex] ?? app.evaluations[0];
  const runHref = safeHref(app.runUrl);
  const repoHref = safeHref(app.repository);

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
                    <tr><th scope="col">Gate</th><th scope="col">Result</th><th scope="col">Status</th><th scope="col">Owner</th><th scope="col">Evidence</th></tr>
                  </thead>
                  <tbody>
                    {gates.map((g) => (
                      <GateRow key={g.id} gate={g} />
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

function GateRow({ gate }: { gate: GateResult }) {
  const href = safeHref(gate.evidence);
  return (
    <tr className={`gate gate--${gate.outcome}`}>
      <td>{gate.title}</td>
      <td><span className={`pill pill--${gate.outcome}`}>{gate.check?.state === 'reopened' ? 'Reopened' : OUTCOME_LABEL[gate.outcome]}</span></td>
      <td>{gate.status}</td>
      <td>{gate.owner ?? '—'}</td>
      <td>
        {href ? <a href={href} target="_blank" rel="noreferrer">evidence</a> : gate.evidence && <code>{gate.evidence}</code>}
        {gate.reason && <div>{gate.reason}</div>}
        {gate.check && <div>{gate.check.detail}</div>}
        {!gate.evidence && !gate.reason && !gate.check && '—'}
      </td>
    </tr>
  );
}
