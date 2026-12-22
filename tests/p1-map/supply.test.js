// Area: 3D map
// Supply math against the golden demo values, plus parity with the Rovo agent's supplyStatus.
import { describe, expect, it } from 'vitest';
import {
  MAX_DAY,
  daysOf,
  projectSupply,
  ringFill,
  stockAt,
  stockOutDay,
  supplyStatus,
} from '../../static/command-map/src/shared/supply.js';
import { supplyStatus as p2SupplyStatus } from '../../src/p2-rovo/spike/supply-view.js';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';

const SAFETY = 3;
const hospitals = snapshot.supply.hospitals.map(({ hospitalId, hospitalName, stockUnits, dailyUseUnits }) => ({
  hospitalId,
  hospitalName,
  stockUnits,
  dailyUseUnits,
}));
const legs = snapshot.plan.legs;
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.hospitalId, r]));
const project = (day, mode = 'doNothing') => byId(projectSupply({ hospitals, legs, day, mode, safetyStockDays: SAFETY }));
const hospital = (id) => hospitals.find((h) => h.hospitalId === id);

describe('MAX_DAY', () => {
  it('is 7', () => expect(MAX_DAY).toBe(7));
});

describe('supplyStatus', () => {
  it.each([
    [0, 'red'],
    [1.5, 'red'],
    [2.99, 'red'],
    [3, 'amber'],
    [5.99, 'amber'],
    [6, 'green'],
    [14, 'green'],
    [Infinity, 'green'],
    [-1, 'red'],
  ])('%s days → %s', (days, status) => expect(supplyStatus(days, SAFETY)).toBe(status));

  it('scales with the safety stock', () => {
    expect(supplyStatus(4, 5)).toBe('red');
    expect(supplyStatus(5, 5)).toBe('amber');
    expect(supplyStatus(10, 5)).toBe('green');
  });

  it('matches Rovo supplyStatus for every day 0..20 in 0.1 steps (parity)', () => {
    for (let i = 0; i <= 200; i += 1) {
      const d = i / 10;
      expect(supplyStatus(d, 3), `day ${d}`).toBe(p2SupplyStatus(d, 3));
    }
  });
});

describe('daysOf', () => {
  it('divides stock by daily use (golden day-0 values)', () => {
    expect(daysOf(120, 80)).toBe(1.5);
    expect(daysOf(90, 60)).toBe(1.5);
    expect(daysOf(260, 40)).toBe(6.5);
    expect(daysOf(900, 70)).toBeCloseTo(12.857, 3);
    expect(daysOf(1400, 100)).toBe(14);
  });
  it('is Infinity with stock but zero daily use', () => expect(daysOf(50, 0)).toBe(Infinity));
  it('is 0 with no stock and zero daily use', () => expect(daysOf(0, 0)).toBe(0));
  it('is 0 with negative stock and zero daily use', () => expect(daysOf(-5, 0)).toBe(0));
  it('is Infinity-safe for negative daily use (treated as no use)', () => expect(daysOf(10, -1)).toBe(Infinity));
  it('is 0 with zero stock', () => expect(daysOf(0, 40)).toBe(0));
});

describe('ringFill', () => {
  it('is full at 2× safety stock and above', () => {
    expect(ringFill(6, SAFETY)).toBe(1);
    expect(ringFill(14, SAFETY)).toBe(1);
    expect(ringFill(Infinity, SAFETY)).toBe(1);
  });
  it('is proportional below the green threshold', () => {
    expect(ringFill(1.5, SAFETY)).toBe(0.25);
    expect(ringFill(3, SAFETY)).toBe(0.5);
  });
  it('is never below 0', () => {
    expect(ringFill(0, SAFETY)).toBe(0);
    expect(ringFill(-4, SAFETY)).toBe(0);
  });
  it('is 0 for a missing, zero or negative safety stock', () => {
    expect(ringFill(5, 0)).toBe(0);
    expect(ringFill(5, -3)).toBe(0);
    expect(ringFill(5, undefined)).toBe(0);
    expect(ringFill(5, NaN)).toBe(0);
  });
});

describe('stockAt', () => {
  const h1 = { stockUnits: 120, dailyUseUnits: 80 };
  it('uses stock continuously', () => {
    expect(stockAt(h1, 0)).toBe(120);
    expect(stockAt(h1, 1)).toBe(40);
  });
  it('never goes below zero', () => {
    expect(stockAt(h1, 2)).toBe(0);
    expect(stockAt(h1, 7)).toBe(0);
  });
  it('starts from zero when stock is negative', () => expect(stockAt({ stockUnits: -10, dailyUseUnits: 5 }, 1)).toBe(0));
  it('keeps stock with zero daily use', () => expect(stockAt({ stockUnits: 30, dailyUseUnits: 0 }, 5)).toBe(30));
  it('applies events at their time and ignores later events', () => {
    const events = [{ t: 0.5, delta: 100 }, { t: 3, delta: 1000 }];
    expect(stockAt(h1, 1, events)).toBe(120 - 40 + 100 - 40);
  });
  it('loses demand during a stock-out before a delivery arrives', () => {
    expect(stockAt(h1, 2, [{ t: 2, delta: 50 }])).toBe(50);
  });
});

describe('projectSupply (do nothing)', () => {
  it('day 0 matches the golden values', () => {
    const p = project(0);
    expect(p.H1).toMatchObject({ stockUnits: 120, daysOfSupply: 1.5, status: 'red', stockedOut: false });
    expect(p.H2).toMatchObject({ stockUnits: 90, daysOfSupply: 1.5, status: 'red' });
    expect(p.H5).toMatchObject({ stockUnits: 260, daysOfSupply: 6.5, status: 'green' });
    expect(p.H3).toMatchObject({ stockUnits: 900, daysOfSupply: 12.9, status: 'green' });
    expect(p.H4).toMatchObject({ stockUnits: 1400, daysOfSupply: 14, status: 'green' });
  });
  it('day 0 agrees with Rovo daysOfSupply for every hospital', () => {
    const p = project(0);
    for (const row of snapshot.supply.hospitals) {
      expect(p[row.hospitalId].daysOfSupply).toBe(row.daysOfSupply);
      expect(p[row.hospitalId].status).toBe(row.status);
    }
  });
  it('day 1 matches the golden values', () => {
    const p = project(1);
    expect(p.H1).toMatchObject({ daysOfSupply: 0.5, status: 'red' });
    expect(p.H2).toMatchObject({ daysOfSupply: 0.5, status: 'red' });
    expect(p.H5).toMatchObject({ daysOfSupply: 5.5, status: 'amber' });
    expect(p.H3).toMatchObject({ daysOfSupply: 11.9, status: 'green' });
    expect(p.H4).toMatchObject({ daysOfSupply: 13, status: 'green' });
  });
  it('day 2 matches the golden values (H1, H2 stocked out)', () => {
    const p = project(2);
    expect(p.H1).toMatchObject({ stockUnits: 0, daysOfSupply: 0, status: 'red', stockedOut: true });
    expect(p.H2).toMatchObject({ stockUnits: 0, daysOfSupply: 0, status: 'red', stockedOut: true });
    expect(p.H5).toMatchObject({ daysOfSupply: 4.5, status: 'amber' });
  });
  it('day 4: H5 goes red at 2.5 days', () => expect(project(4).H5).toMatchObject({ daysOfSupply: 2.5, status: 'red' }));
  it('ignores plan legs in do-nothing mode', () => expect(project(0.5).H1.daysOfSupply).toBe(1));
  it('keeps the input order and names', () => {
    const rows = projectSupply({ hospitals, day: 0, safetyStockDays: SAFETY });
    expect(rows.map((r) => r.hospitalId)).toEqual(hospitals.map((h) => h.hospitalId));
    expect(rows[0].hospitalName).toBe('Northside General');
  });
});

describe('projectSupply (plan)', () => {
  it('day 0: donors give at departure, recipients still in transit', () => {
    const p = project(0, 'plan');
    // Plan TP-59b1babc: H4 → H1 444, H3 → H2 276, H4 → H2 60 by van, H3 → H5 24 (the data module's LP solver). All still on the way.
    expect(p.H3).toMatchObject({ stockUnits: 600, daysOfSupply: 8.6, status: 'green' });
    expect(p.H4).toMatchObject({ stockUnits: 896, daysOfSupply: 9, status: 'green' });
    expect(p.H5).toMatchObject({ stockUnits: 260, daysOfSupply: 6.5, status: 'green' });
    expect(p.H1).toMatchObject({ daysOfSupply: 1.5, status: 'red' });
    expect(p.H2).toMatchObject({ daysOfSupply: 1.5, status: 'red' });
  });
  it('day 0 donors match Rovo outcome daysOfSupplyWithPlan', () => {
    const p = project(0, 'plan');
    const outcome = byId(snapshot.plan.outcome);
    expect(p.H3.daysOfSupply).toBe(outcome.H3.daysOfSupplyWithPlan);
    expect(p.H4.daysOfSupply).toBe(outcome.H4.daysOfSupplyWithPlan);
  });
  it('day 0.125 (3 h): the 2 h, 2.5 h and 3 h deliveries have arrived, the 4 h van to Riverside has not', () => {
    const p = project(0.125, 'plan');
    expect(p.H1).toMatchObject({ stockUnits: 554, daysOfSupply: 6.9, status: 'green' });
    expect(p.H2).toMatchObject({ stockUnits: 358.5, daysOfSupply: 6, status: 'amber' });
    expect(p.H5).toMatchObject({ stockUnits: 279, daysOfSupply: 7 });
    expect(project(4 / 24, 'plan').H2).toMatchObject({ stockUnits: 416, daysOfSupply: 6.9, status: 'green' });
  });
  it('day 1 matches the golden values', () => {
    const p = project(1, 'plan');
    expect(p.H1.daysOfSupply).toBe(6.1);
    expect(p.H2.daysOfSupply).toBe(6.1);
    expect(p.H5.daysOfSupply).toBe(6.1);
  });
  it('day 7: every hospital still has stock with the plan', () => {
    const p = project(7, 'plan');
    for (const id of ['H1', 'H2', 'H3', 'H4', 'H5']) expect(p[id].stockUnits, id).toBeGreaterThan(0);
  });
  it('treats a leg without transitHours as arriving immediately', () => {
    const [row] = projectSupply({
      hospitals: [{ hospitalId: 'X', stockUnits: 0, dailyUseUnits: 10 }],
      legs: [{ from: 'Y', to: 'X', units: 30 }],
      mode: 'plan',
      safetyStockDays: SAFETY,
    });
    expect(row).toMatchObject({ stockUnits: 30, daysOfSupply: 3, status: 'amber' });
  });
});

describe('projectSupply edge cases', () => {
  it.each([
    [-3, 0],
    [0, 0],
    [7, 7],
    [99, 7],
  ])('clamps day %s to %s', (day, clamped) => {
    const [row] = projectSupply({ hospitals: [hospital('H4')], day, safetyStockDays: SAFETY });
    expect(row.stockUnits).toBe(1400 - 100 * clamped);
  });
  it('never reports negative stock', () => {
    for (const day of [0, 1, 2, 3.5, 7]) {
      for (const row of projectSupply({ hospitals, legs, day, mode: 'plan', safetyStockDays: SAFETY })) {
        expect(row.stockUnits).toBeGreaterThanOrEqual(0);
        expect(row.daysOfSupply).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it('zero daily use with stock is Infinity days, green, not stocked out', () => {
    const [row] = projectSupply({ hospitals: [{ hospitalId: 'Z', stockUnits: 10, dailyUseUnits: 0 }], safetyStockDays: SAFETY });
    expect(row).toMatchObject({ daysOfSupply: Infinity, status: 'green', stockedOut: false });
  });
  it('zero daily use and zero stock is 0 days, red, not stocked out', () => {
    const [row] = projectSupply({ hospitals: [{ hospitalId: 'Z', stockUnits: 0, dailyUseUnits: 0 }], safetyStockDays: SAFETY });
    expect(row).toMatchObject({ daysOfSupply: 0, status: 'red', stockedOut: false });
  });
  it('negative stock is shown as 0 and stocked out', () => {
    const [row] = projectSupply({ hospitals: [{ hospitalId: 'Z', stockUnits: -20, dailyUseUnits: 5 }], safetyStockDays: SAFETY });
    expect(row).toMatchObject({ stockUnits: 0, daysOfSupply: 0, status: 'red', stockedOut: true });
  });
  it('defaults to day 0 and do-nothing', () => {
    const rows = projectSupply({ hospitals, legs, safetyStockDays: SAFETY });
    expect(byId(rows).H3.stockUnits).toBe(900);
  });
  it('returns an empty list for no hospitals', () => expect(projectSupply({ hospitals: [], safetyStockDays: SAFETY })).toEqual([]));
});

describe('stockOutDay', () => {
  it.each([
    ['H1', 1.5, null],
    ['H2', 1.5, null],
    ['H5', 6.5, null],
    ['H3', null, null],
    ['H4', null, null],
  ])('%s: do nothing %s, with plan %s', (id, doNothing, withPlan) => {
    expect(stockOutDay(hospital(id), legs, 'doNothing')).toBe(doNothing);
    expect(stockOutDay(hospital(id), legs, 'plan')).toBe(withPlan);
  });
  it('defaults to do nothing with no legs', () => expect(stockOutDay(hospital('H1'))).toBe(1.5));
  it('is day 0 when there is no stock', () => expect(stockOutDay({ hospitalId: 'Z', stockUnits: 0, dailyUseUnits: 5 })).toBe(0));
  it('is day 0 for negative stock', () => expect(stockOutDay({ hospitalId: 'Z', stockUnits: -5, dailyUseUnits: 5 })).toBe(0));
  it('is null with zero daily use, even with no stock', () => {
    expect(stockOutDay({ hospitalId: 'Z', stockUnits: 0, dailyUseUnits: 0 })).toBeNull();
    expect(stockOutDay({ hospitalId: 'Z', stockUnits: 10, dailyUseUnits: 0 })).toBeNull();
  });
  it('is null when stock lasts exactly past MAX_DAY', () => {
    expect(stockOutDay({ hospitalId: 'Z', stockUnits: 7, dailyUseUnits: 1 })).toBe(7);
    expect(stockOutDay({ hospitalId: 'Z', stockUnits: 7.5, dailyUseUnits: 1 })).toBeNull();
  });
  it('keeps the unrounded stock-out day so hours match stock ÷ daily use', () => {
    expect(stockOutDay({ hospitalId: 'TX2', stockUnits: 100, dailyUseUnits: 70 })).toBeCloseTo(100 / 70);
    expect(Math.round(stockOutDay({ hospitalId: 'TX2', stockUnits: 100, dailyUseUnits: 70 }) * 24)).toBe(34);
  });
});
