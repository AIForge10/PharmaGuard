// Area: 3D map
// Transfers section: every leg of the proposed plan with labelled fields (bags, cases, travel time, vehicle) and why
// its hospital receives stock.
// Display only: every value is the Rovo agent's find-transfer output as returned. Clicking a transfer sends it to the evidence
// panel (same evidence as clicking its arc); hovering highlights both hospitals. Blocked routes: PolicyChecks.jsx.
import React from 'react';
import { useMapStore } from '../../store/useMapStore.js';
import { legReason } from '../../store/selectors.js';
import { legEvidence } from '../arcs/arc-geometry.js';
import './plan-table.css';

// Vehicle ids from the Rovo agent's network, in words.
export const VEHICLE_LABELS = Object.freeze({
  'tc-van': 'Temperature-controlled van',
  'standard-courier': 'Standard courier',
});

export const vehicleLabel = (vehicle) => VEHICLE_LABELS[vehicle] ?? vehicle ?? '';

export function hoursText(hours) {
  if (!Number.isFinite(hours)) return '';
  return `${Math.round(hours * 10) / 10} h`;
}

// Hospital id → name, from the network, the supply rows and the legs (whichever has it).
export function hospitalNames(state) {
  const names = new Map();
  for (const h of state?.network?.network?.hospitals ?? []) if (h?.id && h.name) names.set(h.id, h.name);
  for (const h of state?.supply?.hospitals ?? []) if (h?.hospitalId && h.hospitalName) names.set(h.hospitalId, h.hospitalName);
  for (const l of state?.plan?.legs ?? []) {
    if (l?.fromName) names.set(l.from, l.fromName);
    if (l?.toName) names.set(l.to, l.toName);
  }
  return names;
}

// Short names keep rows narrow: "Northside General" → "Northside".
export const shortName = (name) => String(name ?? '').split(' ')[0];

// The labelled fields of one transfer, only those Rovo returned.
export function legFields(leg) {
  return [
    Number.isFinite(leg?.units) && { label: 'Bags', value: String(leg.units) },
    Number.isFinite(leg?.cases) && { label: 'Cases', value: String(leg.cases) },
    Number.isFinite(leg?.transitHours) && { label: 'Travel', value: hoursText(leg.transitHours) },
    leg?.vehicle && { label: 'Vehicle', value: vehicleLabel(leg.vehicle) },
  ].filter(Boolean);
}

export default function PlanTable({ store = useMapStore }) {
  const state = store((s) => s);
  const plan = state.plan;
  const legs = Array.isArray(plan?.legs) ? plan.legs : [];
  if (!plan?.planId || legs.length === 0) return null;
  const names = hospitalNames(state);
  const nameOf = (id) => shortName(names.get(id) ?? id);

  return (
    <ul className="pg-plan-legs" data-testid="pg-plan-table" aria-label={`Transfers in plan ${plan.planId}`}>
      {legs.map((leg) => ({ leg, why: legReason(leg, state) })).map(({ leg, why }) => (
        <li key={`${leg.from}->${leg.to}`}>
          <button
            type="button"
            className="pg-plan-row"
            data-testid={`pg-plan-leg-${leg.from}-${leg.to}`}
            onClick={() => state.select(legEvidence({ ...leg, source: plan.source }))}
            onMouseEnter={() => state.highlight([leg.from, leg.to])}
            onMouseLeave={() => state.highlight([])}
            onFocus={() => state.highlight([leg.from, leg.to])}
            onBlur={() => state.highlight([])}
          >
            <span className="pg-plan-route">
              {nameOf(leg.from)} <span aria-label="to">→</span> {nameOf(leg.to)}
            </span>
            <span className="pg-fields pg-fields--leg">
              {legFields(leg).map((f) => (
                <span key={f.label} className={`pg-field pg-field--${f.label.toLowerCase()}`}>
                  <span className="pg-field-label">{f.label}</span>
                  <span className="pg-field-value">{f.value}</span>
                </span>
              ))}
            </span>
            {why && (
              <span className="pg-plan-why" data-testid={`pg-plan-why-${leg.from}-${leg.to}`}>
                {why}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
