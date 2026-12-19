// Owner: P1 · 3D map
// Do-nothing slider: scrub 0..7 days ahead and compare "do nothing" with the proposed transfer plan.
// When each hospital runs out is listed per hospital in the Hospitals section (panel/HospitalList.jsx).
import React, { useMemo } from 'react';
import { MAX_DAY } from '../../shared/supply.js';
import { useMapStore } from '../../store/useMapStore.js';
import { selectPlanId, selectSummary } from '../../store/selectors.js';
import './slider.css';

export const DAY_STEP = 0.125; // 3 hours

const fmt1 = (n) => String(Math.round(n * 10) / 10);
const hoursOf = (day) => Math.round(day * 24 * 10) / 10;

export function dayLabel(day) {
  if (!(day > 0)) return 'Today';
  return `+${hoursOf(day)} h, day ${fmt1(day)}`;
}

export function dayValueText(day) {
  if (!(day > 0)) return 'Today';
  const h = hoursOf(day);
  return `Day ${fmt1(day)}, ${h} ${h === 1 ? 'hour' : 'hours'} from now`;
}

export default function DoNothingSlider({ store = useMapStore }) {
  const state = store((s) => s);
  const { day, mode, setDay, setMode } = state;
  const planId = selectPlanId(state);
  const summary = useMemo(() => selectSummary(state), [state]);

  const onKeyDown = (e) => {
    if (e.key === 'Home') {
      e.preventDefault();
      setDay(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setDay(MAX_DAY);
    }
  };

  return (
    <section className="pg-slider-panel" data-tour="do-nothing" aria-label="Do-nothing projection">
      <div className="pg-slider-head">
        <label className="pg-slider-title" htmlFor="pg-slider-input">
          Days from now
        </label>
        <span className="pg-slider-day" data-testid="pg-day-label">
          {dayLabel(day)}
        </span>
      </div>
      <input
        id="pg-slider-input"
        className="pg-slider-range"
        type="range"
        data-testid="pg-slider"
        min={0}
        max={MAX_DAY}
        step={DAY_STEP}
        value={day}
        aria-label="Days from now"
        aria-valuetext={dayValueText(day)}
        onChange={(e) => setDay(Number(e.target.value))}
        onKeyDown={onKeyDown}
      />
      <div className="pg-slider-modes" role="group" aria-label="Scenario">
        <button
          type="button"
          className="pg-mode-btn"
          data-testid="pg-mode-doNothing"
          aria-pressed={mode === 'doNothing'}
          onClick={() => setMode('doNothing')}
        >
          Do nothing
        </button>
        <button
          type="button"
          className="pg-mode-btn"
          data-testid="pg-mode-plan"
          aria-pressed={mode === 'plan'}
          disabled={!planId}
          onClick={() => setMode('plan')}
        >
          {planId ? `With plan ${planId}` : 'With plan (none yet)'}
        </button>
      </div>
      <p className="pg-slider-summary" data-testid="pg-summary" aria-live="polite">
        {summary.text}
      </p>
    </section>
  );
}
