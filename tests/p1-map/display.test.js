// Owner: P1 · 3D map
// The number printed on a ring never contradicts its colour.
import { describe, expect, it } from 'vitest';
import { displayDays } from '../../static/command-map/src/p1-map/display.js';

const S = 3;

describe('displayDays', () => {
  it('keeps P2 rounding for ordinary values', () => {
    expect(displayDays({ stockUnits: 120, dailyUseUnits: 80, daysOfSupply: 1.5, status: 'red' }, S)).toBe(1.5);
    expect(displayDays({ stockUnits: 900, dailyUseUnits: 70, daysOfSupply: 12.9, status: 'green' }, S)).toBe(12.9);
  });

  it('rounds down when rounding would cross the red line (H2 at +3 h with plan: 178.5 / 60 = 2.975)', () => {
    expect(displayDays({ stockUnits: 178.5, dailyUseUnits: 60, daysOfSupply: 3, status: 'red' }, S)).toBe(2.9);
  });

  it('rounds down when rounding would cross the amber/green line', () => {
    expect(displayDays({ stockUnits: 359.7, dailyUseUnits: 60, daysOfSupply: 6, status: 'amber' }, S)).toBe(5.9);
  });

  it('passes through zero use, Infinity and missing values', () => {
    expect(displayDays({ stockUnits: 10, dailyUseUnits: 0, daysOfSupply: Infinity, status: 'green' }, S)).toBe(Infinity);
    expect(displayDays({ stockUnits: 0, dailyUseUnits: 0, daysOfSupply: 0, status: 'red' }, S)).toBe(0);
    expect(displayDays({ daysOfSupply: null }, S)).toBe(null);
  });
});
