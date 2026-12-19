// Owner: P1 · 3D map
// Ring math: colour and fill at every threshold boundary (golden demo values), pulse bounds, labels, evidence.
import { describe, expect, it } from 'vitest';
import {
  PULSE_AMPLITUDE,
  PULSE_HZ,
  RING_COLORS,
  evidenceFor,
  formatDays,
  pulseScale,
  ringVisual,
} from '../../static/command-map/src/p1-map/rings/ring-math.js';

const SAFETY = 3;
const TAU = 2 * Math.PI;

describe('RING_COLORS', () => {
  it('uses the shared palette', () => {
    expect(RING_COLORS).toEqual({ red: '#ef4444', amber: '#f59e0b', green: '#22c55e' });
  });
});

describe('ringVisual', () => {
  it.each([
    // label, days, status from backend, expected status, expected fill
    ['H1 day 0', 1.5, 'red', 'red', 0.25],
    ['H2 day 0', 1.5, 'red', 'red', 0.25],
    ['H5 day 0', 6.5, 'green', 'green', 1],
    ['H5 day 1 (do nothing)', 5.5, 'amber', 'amber', 0.9167],
    ['H5 day 4 (do nothing)', 2.5, 'red', 'red', 0.4167],
    ['stocked out', 0, 'red', 'red', 0],
    ['no daily use', Infinity, 'green', 'green', 1],
    ['H3 day 0', 12.9, 'green', 'green', 1],
  ])('%s: %s d → %s', (_, days, status, expectedStatus, fill) => {
    const v = ringVisual({ daysOfSupply: days, safetyStockDays: SAFETY, status });
    expect(v.status).toBe(expectedStatus);
    expect(v.color).toBe(RING_COLORS[expectedStatus]);
    expect(v.fill).toBeCloseTo(fill, 4);
    expect(v.arcRadians).toBeCloseTo(v.fill * TAU, 10);
    expect(v.arcRadians).toBeCloseTo(fill * TAU, 3);
    expect(v.pulse).toBe(expectedStatus === 'red');
  });

  it.each([
    [2.999, 'red'],
    [3, 'amber'],
    [5.999, 'amber'],
    [6, 'green'],
  ])('derives status at the boundary when the backend gives none: %s d → %s', (days, expected) => {
    const v = ringVisual({ daysOfSupply: days, safetyStockDays: SAFETY });
    expect(v.status).toBe(expected);
    expect(v.color).toBe(RING_COLORS[expected]);
  });

  it('fills exactly half at safety stock and fully at 2× safety stock', () => {
    expect(ringVisual({ daysOfSupply: 3, safetyStockDays: SAFETY }).fill).toBe(0.5);
    expect(ringVisual({ daysOfSupply: 6, safetyStockDays: SAFETY }).fill).toBe(1);
    expect(ringVisual({ daysOfSupply: 6, safetyStockDays: SAFETY }).arcRadians).toBeCloseTo(TAU, 10);
  });

  it('trusts the backend status over its own derivation', () => {
    const v = ringVisual({ daysOfSupply: 6.5, safetyStockDays: SAFETY, status: 'amber' });
    expect(v.status).toBe('amber');
    expect(v.pulse).toBe(false);
  });

  it('clamps negative days to an empty red ring', () => {
    const v = ringVisual({ daysOfSupply: -2, safetyStockDays: SAFETY });
    expect(v).toMatchObject({ status: 'red', fill: 0, arcRadians: 0, pulse: true });
  });

  it('treats missing data as an empty red ring, never a healthy one', () => {
    for (const days of [null, undefined, NaN]) {
      const v = ringVisual({ daysOfSupply: days, safetyStockDays: SAFETY });
      expect(v).toMatchObject({ status: 'red', fill: 0, pulse: true });
    }
  });

  it('gives an empty ring when safety stock is missing or zero', () => {
    expect(ringVisual({ daysOfSupply: 5, safetyStockDays: 0, status: 'green' }).fill).toBe(0);
    expect(ringVisual({ daysOfSupply: 5, status: 'green' }).fill).toBe(0);
  });

  it('ignores an unknown status string and derives one instead', () => {
    expect(ringVisual({ daysOfSupply: 1.5, safetyStockDays: SAFETY, status: 'purple' }).status).toBe('red');
  });
});

describe('pulseScale', () => {
  it('stays within [1, 1 + PULSE_AMPLITUDE] over many times', () => {
    for (let i = 0; i <= 2000; i += 1) {
      const s = pulseScale(i * 0.0137);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(1 + PULSE_AMPLITUDE + 1e-12);
    }
  });

  it('starts at rest, peaks half a period later and repeats', () => {
    const period = 1 / PULSE_HZ;
    expect(pulseScale(0)).toBe(1);
    expect(pulseScale(period / 2)).toBeCloseTo(1 + PULSE_AMPLITUDE, 10);
    expect(pulseScale(period)).toBeCloseTo(1, 10);
    expect(pulseScale(period * 3.25)).toBeCloseTo(pulseScale(period * 0.25), 10);
  });

  it('has a visible but modest amplitude', () => {
    expect(PULSE_AMPLITUDE).toBeGreaterThan(0);
    expect(PULSE_AMPLITUDE).toBeLessThan(0.5);
    expect(PULSE_HZ).toBeGreaterThan(0);
  });

  it('returns rest scale for non-finite or negative-safe input', () => {
    expect(pulseScale(NaN)).toBe(1);
    expect(pulseScale(undefined)).toBe(1);
    expect(pulseScale(Infinity)).toBe(1);
    const neg = pulseScale(-0.3);
    expect(neg).toBeGreaterThanOrEqual(1);
    expect(neg).toBeLessThanOrEqual(1 + PULSE_AMPLITUDE);
  });
});

describe('formatDays', () => {
  it.each([
    [1.5, '1.5 d'],
    [6.5, '6.5 d'],
    [12.9, '12.9 d'],
    [14, '14.0 d'],
    [3.04, '3.0 d'],
    [0, '0.0 d'],
    [-1, '0.0 d'],
    [Infinity, '∞'],
    [null, '—'],
    [undefined, '—'],
    [NaN, '—'],
  ])('%s → %s', (d, expected) => {
    expect(formatDays(d)).toBe(expected);
  });
});

describe('evidenceFor', () => {
  it('builds X-ray evidence for a days-of-supply value', () => {
    const source = { tool: 'daysOfSupply', hospitalId: 'H1' };
    expect(evidenceFor({ hospitalId: 'H1', daysOfSupply: 1.5, source })).toEqual({
      kind: 'daysOfSupply',
      id: 'H1',
      value: 1.5,
      source,
    });
  });

  it('passes missing values through rather than inventing them', () => {
    expect(evidenceFor({ hospitalId: 'H9' })).toEqual({
      kind: 'daysOfSupply',
      id: 'H9',
      value: undefined,
      source: undefined,
    });
  });
});
