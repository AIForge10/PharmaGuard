// Area: 3D map
// Policy checks section: the routes policy blocked (the Rovo agent's check-policy reason + citation), routes that must use a
// temperature-controlled van instead of the courier (check-policy `vehicleChanges`), the rules the plan follows
// (the Rovo agent's find-transfer `rules` citations), and where the policies and network were read from. Display only.
import React from 'react';
import { useMapStore } from '../../store/useMapStore.js';
import { selectBlockedMoves, selectSafetyStockDays, selectVehicleRules } from '../../store/selectors.js';
import { blockedEvidence, vehicleEvidence } from '../arcs/arc-geometry.js';
import { hospitalNames, shortName } from './PlanTable.jsx';

// What each rule in find-transfer's `rules` means, in words. The citation comes from the Rovo agent's result.
export function ruleRows(rules, safetyStockDays) {
  if (!rules || typeof rules !== 'object') return [];
  const text = {
    safetyStockDays: `Hospitals below safety stock are brought back up to ${safetyStockDays} days of supply`,
    donorFloor: 'Donor hospitals never go below their own safety stock',
    caseSize: 'Stock moves in whole cases only',
  };
  return Object.entries(rules)
    .filter(([key, citation]) => text[key] && citation)
    .map(([key, citation]) => ({ key, text: text[key], citation }));
}

export default function PolicyChecks({ store = useMapStore }) {
  const state = store((s) => s);
  const blocked = selectBlockedMoves(state);
  const vans = selectVehicleRules(state);
  const rules = ruleRows(state.plan?.rules, selectSafetyStockDays(state));
  const policySource = state.plan?.policySources?.summary ?? state.policy?.policySources?.summary;
  const networkSource = state.plan?.networkSource;
  if (blocked.length === 0 && vans.length === 0 && rules.length === 0 && !policySource) return null;
  const names = hospitalNames(state);
  const nameOf = (id) => shortName(names.get(id) ?? id);

  return (
    <div className="pg-policy" data-testid="pg-policy-checks">
      {blocked.length > 0 && (
        <ul className="pg-plan-blocked" aria-label="Routes blocked by policy">
          {blocked.map((m) => (
            <li key={`${m.from}->${m.to}`}>
              <button
                type="button"
                className="pg-plan-row"
                data-testid={`pg-plan-blocked-${m.from}-${m.to}`}
                onClick={() => state.select(blockedEvidence(m))}
                onMouseEnter={() => state.highlight([m.from, m.to])}
                onMouseLeave={() => state.highlight([])}
                onFocus={() => state.highlight([m.from, m.to])}
                onBlur={() => state.highlight([])}
              >
                <span className="pg-plan-blocked-route">
                  <span aria-hidden="true">✕ </span>
                  {nameOf(m.from)} <span aria-label="to">→</span> {nameOf(m.to)} is blocked
                </span>
                {m.reason && <span className="pg-plan-blocked-reason">{m.reason}</span>}
                {m.citation && <cite className="pg-cite">{m.citation}</cite>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {vans.length > 0 && (
        <ul className="pg-plan-blocked pg-plan-vehicle" aria-label="Routes that must use a temperature-controlled van">
          {vans.map((v) => (
            <li key={`${v.from}->${v.to}`}>
              <button
                type="button"
                className="pg-plan-row"
                data-testid={`pg-plan-vehicle-${v.from}-${v.to}`}
                onClick={() => state.select(vehicleEvidence(v))}
                onMouseEnter={() => state.highlight([v.from, v.to])}
                onMouseLeave={() => state.highlight([])}
                onFocus={() => state.highlight([v.from, v.to])}
                onBlur={() => state.highlight([])}
              >
                <span className="pg-plan-vehicle-route">
                  {nameOf(v.from)} <span aria-label="to">→</span> {nameOf(v.to)}: temperature-controlled van only
                </span>
                {v.reason && <span className="pg-plan-blocked-reason">{v.reason}</span>}
                {v.citation && <cite className="pg-cite">{v.citation}</cite>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {rules.length > 0 && (
        <ul className="pg-rules" aria-label="Rules the plan follows">
          {rules.map((r) => (
            <li key={r.key} data-testid={`pg-rule-${r.key}`}>
              <span className="pg-rule-check" aria-hidden="true">✓</span>
              <span>{r.text}</span>
              <cite className="pg-cite">{r.citation}</cite>
            </li>
          ))}
        </ul>
      )}
      {(policySource || networkSource) && (
        <dl className="pg-sources">
          {policySource && (
            <div>
              <dt>Policies</dt>
              <dd>{policySource}</dd>
            </div>
          )}
          {networkSource && (
            <div>
              <dt>Stock and routes</dt>
              <dd>{networkSource}</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}
