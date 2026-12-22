// Area: 3D map
// HTML over the canvas: what is happening (shortage banner) and how to read the map (legend).
// The shortage source is named only when there is a real record; "synthetic" always stays on screen (safety rule).
// The banner can be collapsed to one line (tag, drug, "2 of 5 below safety stock"); on a narrow screen it starts that way
// so it doesn't cover the map.
import React, { useState } from 'react';
import { selectProjection, selectResupply, selectStockOutComparison } from '../../store/selectors.js';
import { regionName } from '../../shared/regions.js';

// Hours shown on the banner: whole hours, as the rings do ("36 h left").
const hoursOf = (days) => Math.round(days * 24);

export function bannerFacts(state) {
  const drug = state.network?.inventory?.drugs?.find((d) => d.demoShortage) ?? state.network?.inventory?.drugs?.[0];
  const projection = selectProjection(state);
  const atRisk = projection.filter((h) => h.status === 'red').length;
  const out = projection.filter((h) => h.stockedOut).length;
  // First hospital to run out if nobody acts (the Rovo agent's stock and daily use, projected by shared/supply.js).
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
    source: state.shortage?.source ?? null,
    resupply: selectResupply(state),
  };
}

// Below this width the banner starts collapsed (same breakpoint as the stacked layout in styles.css).
export const NARROW_SCREEN = '(max-width: 800px)';
export function startsCollapsed(win = typeof window !== 'undefined' ? window : undefined) {
  return Boolean(win?.matchMedia?.(NARROW_SCREEN)?.matches);
}

export default function Overlays({ state }) {
  const [collapsed, setCollapsed] = useState(() => startsCollapsed());
  if (state.status !== 'ready') return null;
  const f = bannerFacts(state);
  const firstShort = f.firstOut?.name?.split(' ')[0];
  return (
    <>
      <section
        className={`pg-banner${collapsed ? ' pg-banner--collapsed' : ''}`}
        data-testid="pg-banner"
        role="status"
        aria-label="Shortage alert"
      >
        <header className="pg-banner-head">
          <span className="pg-banner-tag">
            <i className="pg-banner-pulse" aria-hidden="true" />
            Simulated shortage
          </span>
          <strong className="pg-banner-drug">{f.drug}</strong>
          {!collapsed && f.drugName && f.drugName !== f.drug && <span className="pg-banner-drugname">{f.drugName}</span>}
          {collapsed && (
            <span className="pg-banner-summary" data-testid="pg-banner-summary">
              {f.atRisk} of {f.total} below safety stock{f.resupply && ', network needs resupply'}
            </span>
          )}
          <button
            type="button"
            className="pg-banner-toggle"
            data-testid="pg-banner-toggle"
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Show shortage details' : 'Hide shortage details'}
            onClick={() => setCollapsed((c) => !c)}
          >
            {collapsed ? 'Details' : 'Hide'}
          </button>
        </header>
        {!collapsed && (
        <>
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
        {f.resupply && (
          <p className="pg-banner-note" data-testid="pg-banner-resupply">
            {f.resupply.text}.
          </p>
        )}
        <p className="pg-banner-source">Simulated scenario, {f.source ? `${f.source}, synthetic` : 'synthetic'} network, {regionName(state.region)} region</p>
        </>
        )}
      </section>
      <ul className="pg-legend" aria-label="Legend">
        <li><i className="pg-dot pg-dot--red" /> below safety stock (&lt; 3 days)</li>
        <li><i className="pg-dot pg-dot--amber" /> under 6 days</li>
        <li><i className="pg-dot pg-dot--green" /> 6+ days</li>
        <li><i className="pg-line pg-line--plan" /> proposed transfer</li>
        <li><i className="pg-line pg-line--blocked" /> blocked by policy</li>
        {(state.region ?? 'AZ') === 'AZ' && <li><i className="pg-dot pg-dot--context" /> other hospitals in the region (no data)</li>}
      </ul>
    </>
  );
}
