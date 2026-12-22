// Area: 3D map
// Hospitals section: every hospital at the slider's day and scenario, with labelled fields (on shelf, daily use, days
// left) and when it runs out with and without the plan. Stock and daily use are the Rovo agent's days-of-supply output; the day
// projection is shared/supply.js (same rule as Rovo/data/records). Clicking a hospital flies the camera to it.
import React, { useMemo } from 'react';
import { useMapStore } from '../../store/useMapStore.js';
import { selectProjection, selectSafetyStockDays, selectStockOutComparison } from '../../store/selectors.js';
import { ringFill } from '../../shared/supply.js';
import { displayDays } from '../display.js';

export const STATUS_LABELS = Object.freeze({
  red: 'Below safety stock',
  amber: 'Under 6 days',
  green: 'Enough stock',
});

// "in 36 h" / "day 3.2" / "not within 7 days": stock-out day from shared/supply.js stockOutDay.
export function runsOutText(day) {
  if (day == null) return 'Not within 7 days';
  if (day < 2) return `In ${Math.round(day * 24)} h`;
  return `Day ${(Math.round(day * 10) / 10).toFixed(1)}`;
}

export function hospitalRows(state) {
  const safety = selectSafetyStockDays(state);
  const outs = new Map(selectStockOutComparison(state).map((r) => [r.hospitalId, r]));
  const daily = new Map((state?.supply?.hospitals ?? []).map((h) => [h.hospitalId, h.dailyUseUnits]));
  return selectProjection(state)
    .map((h) => ({
      id: h.hospitalId,
      name: h.hospitalName ?? h.hospitalId,
      status: h.status,
      stockedOut: h.stockedOut,
      stockUnits: Math.round(h.stockUnits),
      dailyUseUnits: daily.get(h.hospitalId),
      days: displayDays(h, safety),
      fill: ringFill(h.daysOfSupply, safety),
      runsOut: outs.get(h.hospitalId)?.doNothing ?? null,
      runsOutWithPlan: outs.get(h.hospitalId)?.withPlan ?? null,
      rawDays: daily.get(h.hospitalId) > 0 ? h.stockUnits / daily.get(h.hospitalId) : h.daysOfSupply,
    }))
    .sort((a, b) => a.rawDays - b.rawDays || a.days - b.days);
}

export default function HospitalList({ store = useMapStore }) {
  const state = store((s) => s);
  const rows = useMemo(() => hospitalRows(state), [state]);
  if (rows.length === 0) return null;
  const hasPlan = Boolean(state.plan?.planId);

  return (
    <ul className="pg-hospitals" data-testid="pg-hospitals" aria-label="Hospitals">
      {rows.map((h) => (
        <li key={h.id}>
          <button
            type="button"
            className={`pg-hospital pg-hospital--${h.status}`}
            data-testid={`pg-hospital-${h.id}`}
            aria-pressed={state.focusedHospitalId === h.id}
            onClick={() => state.toggleHospitalFocus(h.id)}
          >
            <span className="pg-hospital-head">
              <span className="pg-hospital-name">{h.name}</span>
              <span className={`pg-chip pg-chip--${h.status}`}>{h.stockedOut ? 'Out of stock' : STATUS_LABELS[h.status]}</span>
            </span>
            <span className="pg-meter" aria-hidden="true">
              <span className={`pg-meter-fill pg-meter-fill--${h.status}`} style={{ width: `${Math.round(h.fill * 100)}%` }} />
            </span>
            <span className="pg-fields">
              <span className="pg-field">
                <span className="pg-field-label">Days left</span>
                <span className="pg-field-value">{h.days.toFixed(1)} d</span>
              </span>
              <span className="pg-field">
                <span className="pg-field-label">On shelf</span>
                <span className="pg-field-value">{h.stockUnits} bags</span>
              </span>
              <span className="pg-field">
                <span className="pg-field-label">Daily use</span>
                <span className="pg-field-value">{h.dailyUseUnits ?? '—'} a day</span>
              </span>
            </span>
            <span className="pg-fields pg-fields--runsout">
              <span className="pg-field">
                <span className="pg-field-label">Runs out, do nothing</span>
                <span className="pg-field-value">{runsOutText(h.runsOut)}</span>
              </span>
              {hasPlan && (
                <span className="pg-field">
                  <span className="pg-field-label">Runs out, with plan</span>
                  <span className="pg-field-value">{runsOutText(h.runsOutWithPlan)}</span>
                </span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
