// Owner: P1 · 3D map
// HTML over the canvas: what is happening (shortage banner) and how to read the map (legend).
// The shortage source is labelled "Demo scenario" until P3's FDA Scout supplies a real record.
import React from 'react';
import { selectProjection, selectStockOutComparison } from '../../store/selectors.js';

// Hours shown on the banner: whole hours, as the rings do ("36 h left").
const hoursOf = (days) => Math.round(days * 24);

export function bannerFacts(state) {
  const drug = state.network?.inventory?.drugs?.find((d) => d.demoShortage) ?? state.network?.inventory?.drugs?.[0];
  const projection = selectProjection(state);
  const atRisk = projection.filter((h) => h.status === 'red').length;
  const out = projection.filter((h) => h.stockedOut).length;
  // First hospital to run out if nobody acts (P2's stock and daily use, projected by shared/supply.js).
  const first = selectStockOutComparison(state)
    .filter((r) => r.doNothing != null)
    .sort((x, y) => x.doNothing - y.doNothing)[0];
  const legs = Array.isArray(state.plan?.legs) ? state.plan.legs : [];
  return {
    drug: drug?.shortName ?? state.plan?.drug ?? 'Shortage drug',
    drugName: drug?.name ?? state.plan?.drug ?? null,
    atRisk,
    out,
    total: projection.length,
    firstOut: first ? { name: first.hospitalName, hours: hoursOf(first.doNothing), days: first.doNothing } : null,
    plan: state.plan?.planId
      ? { id: state.plan.planId, transfers: legs.length, approved: state.plan.status === 'approved' }
      : null,
    source: state.shortage?.source ?? 'Demo scenario',
  };
}

export default function Overlays({ state }) {
  if (state.status !== 'ready') return null;
  const f = bannerFacts(state);
  const firstShort = f.firstOut?.name?.split(' ')[0];
  return (
    <>
      <section className="pg-banner" data-testid="pg-banner" role="status" aria-label="Shortage alert">
        <header className="pg-banner-head">
          <span className="pg-banner-tag">
            <i className="pg-banner-pulse" aria-hidden="true" />
            Shortage
          </span>
          <strong className="pg-banner-drug">{f.drug}</strong>
          {f.drugName && f.drugName !== f.drug && <span className="pg-banner-drugname">{f.drugName}</span>}
        </header>
        <dl className="pg-banner-stats">
          <div className="pg-stat pg-stat--red" data-testid="pg-banner-risk">
            <dt>Below safety stock</dt>
            <dd>
              <b>{f.atRisk}</b> of {f.total} hospitals
              {f.out > 0 && <span className="pg-stat-sub">{f.out} already out of stock</span>}
            </dd>
          </div>
          {f.firstOut && (
            <div className="pg-stat pg-stat--amber" data-testid="pg-banner-first">
              <dt>First to run out</dt>
              <dd>
                <b>{f.firstOut.hours} h</b> {firstShort}
                <span className="pg-stat-sub">if nobody acts</span>
              </dd>
            </div>
          )}
          {f.plan && (
            <div className="pg-stat pg-stat--plan" data-testid="pg-banner-plan">
              <dt>{f.plan.approved ? 'Plan approved' : 'Plan ready'}</dt>
              <dd>
                <b>{f.plan.transfers}</b> {f.plan.transfers === 1 ? 'transfer' : 'transfers'}
                <span className="pg-stat-sub">{f.plan.approved ? f.plan.id : `${f.plan.id}, needs a pharmacist`}</span>
              </dd>
            </div>
          )}
        </dl>
        <p className="pg-banner-source">{f.source}, synthetic Arizona network</p>
      </section>
      <ul className="pg-legend" aria-label="Legend">
        <li><i className="pg-dot pg-dot--red" /> below safety stock (&lt; 3 days)</li>
        <li><i className="pg-dot pg-dot--amber" /> under 6 days</li>
        <li><i className="pg-dot pg-dot--green" /> 6+ days</li>
        <li><i className="pg-line pg-line--plan" /> proposed transfer</li>
        <li><i className="pg-line pg-line--blocked" /> blocked by policy</li>
        <li><i className="pg-dot pg-dot--context" /> other Arizona hospitals (not in demo)</li>
      </ul>
    </>
  );
}
