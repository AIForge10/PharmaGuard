// Owner: P1 · 3D map
// Store selectors against the real backend snapshot: golden projection values, summaries, comparisons, null safety.
import { describe, expect, it } from 'vitest';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';
import { BLOCKED_MOVE, BLOCKED_MOVES } from './blocked-move-fixture.js';
import { createMapStore } from '../../static/command-map/src/store/useMapStore.js';
import {
  selectBlockedMoves,
  selectHospitalsInput,
  selectPlanId,
  selectPlanLegs,
  selectProjection,
  selectSafetyStockDays,
  selectStockOutComparison,
  selectSummary,
} from '../../static/command-map/src/store/selectors.js';

const loaded = (extra = {}) => {
  const store = createMapStore();
  const { network, supply, plan, policy } = snapshot;
  store.setState({ status: 'ready', network, supply, plan, policy, ...extra });
  return store.getState();
};

const byId = (rows) => Object.fromEntries(rows.map((r) => [r.hospitalId, r]));
const days = (state) => {
  const p = byId(selectProjection(state));
  return Object.fromEntries(Object.entries(p).map(([id, r]) => [id, r.daysOfSupply]));
};
const statuses = (state) => {
  const p = byId(selectProjection(state));
  return Object.fromEntries(Object.entries(p).map(([id, r]) => [id, r.status]));
};

describe('selectSafetyStockDays', () => {
  it('reads the network value (3)', () => {
    expect(selectSafetyStockDays(loaded())).toBe(3);
  });
  it('falls back to the first supply row, then to 3', () => {
    expect(selectSafetyStockDays({ supply: { hospitals: [{ safetyStockDays: 4 }] } })).toBe(4);
    expect(selectSafetyStockDays({ network: { network: { safetyStockDays: 0 } } })).toBe(3);
    expect(selectSafetyStockDays({})).toBe(3);
    expect(selectSafetyStockDays(undefined)).toBe(3);
  });
});

describe('selectHospitalsInput', () => {
  it('orders supply rows as the network lists hospitals', () => {
    const rows = selectHospitalsInput(loaded());
    expect(rows.map((r) => r.hospitalId)).toEqual(['H1', 'H2', 'H3', 'H4', 'H5']);
    expect(rows[0]).toEqual({
      hospitalId: 'H1',
      hospitalName: 'Northside General',
      stockUnits: 120,
      dailyUseUnits: 80,
      source: snapshot.supply.hospitals[0].source,
    });
  });
  it('keeps supply order without a network and appends unknown hospitals', () => {
    const supply = { hospitals: [{ hospitalId: 'X9', stockUnits: 1, dailyUseUnits: 1 }, ...snapshot.supply.hospitals] };
    expect(selectHospitalsInput({ supply }).map((r) => r.hospitalId)).toEqual(['X9', 'H1', 'H2', 'H5', 'H3', 'H4']);
    expect(selectHospitalsInput({ supply, network: snapshot.network }).map((r) => r.hospitalId)).toEqual([
      'H1', 'H2', 'H3', 'H4', 'H5', 'X9',
    ]);
  });
  it('coerces missing numbers to 0 and names to the id', () => {
    const [row] = selectHospitalsInput({ supply: { hospitals: [{ hospitalId: 'Z' }] } });
    expect(row).toEqual({ hospitalId: 'Z', hospitalName: 'Z', stockUnits: 0, dailyUseUnits: 0, source: null });
  });
});

describe('selectProjection: do nothing', () => {
  it('day 0', () => {
    expect(days(loaded())).toEqual({ H1: 1.5, H2: 1.5, H3: 12.9, H4: 14, H5: 6.5 });
    expect(statuses(loaded())).toEqual({ H1: 'red', H2: 'red', H3: 'green', H4: 'green', H5: 'green' });
  });
  it('day 1', () => {
    expect(days(loaded({ day: 1 }))).toEqual({ H1: 0.5, H2: 0.5, H3: 11.9, H4: 13, H5: 5.5 });
    expect(statuses(loaded({ day: 1 })).H5).toBe('amber');
  });
  it('day 2', () => {
    const d = days(loaded({ day: 2 }));
    expect(d).toMatchObject({ H1: 0, H2: 0, H5: 4.5 });
    const p = byId(selectProjection(loaded({ day: 2 })));
    expect(p.H1.stockedOut).toBe(true);
    expect(p.H5.status).toBe('amber');
  });
  it('day 4', () => {
    expect(days(loaded({ day: 4 })).H5).toBe(2.5);
    expect(statuses(loaded({ day: 4 })).H5).toBe('red');
  });
});

describe('selectProjection: with plan', () => {
  it('day 0: donors give at departure, recipients still in transit', () => {
    expect(days(loaded({ mode: 'plan' }))).toEqual({ H1: 1.5, H2: 1.5, H3: 8.6, H4: 9, H5: 6.5 });
  });
  it('day 0.125 (3 h): Northside\'s and Eastbrook\'s deliveries have arrived; Riverside\'s 4 h van has not', () => {
    const s = loaded({ mode: 'plan', day: 0.125 });
    expect(days(s)).toMatchObject({ H1: 6.9, H2: 6, H5: 7 });
    expect(statuses(s)).toMatchObject({ H1: 'green', H2: 'amber', H5: 'green' });
    expect(byId(selectProjection(s)).H2.stockUnits).toBe(358.5);
    expect(days(loaded({ mode: 'plan', day: 4 / 24 }))).toMatchObject({ H2: 6.9 });
  });
  it('day 1', () => {
    expect(days(loaded({ mode: 'plan', day: 1 }))).toMatchObject({ H1: 6.1, H2: 6.1, H5: 6.1 });
  });
  it('day 2, day 4 and day 7: nobody runs out within the week', () => {
    expect(days(loaded({ mode: 'plan', day: 2 }))).toMatchObject({ H1: 5.1, H2: 5.1, H5: 5.1 });
    expect(days(loaded({ mode: 'plan', day: 4 }))).toMatchObject({ H1: 3.1, H2: 3.1, H5: 3.1 });
    expect(selectSummary(loaded({ mode: 'plan', day: 7 })).outOfStock).toBe(0);
  });
});

describe('selectSummary', () => {
  it('day 0 do nothing: 0 out of stock, 2 below safety', () => {
    const s = selectSummary(loaded());
    expect(s).toEqual({
      outOfStock: 0,
      belowSafety: 2,
      total: 5,
      text: 'Today, do nothing: 0 hospitals out of stock, 2 below safety stock',
    });
  });
  it('day 2 do nothing: 2 out of stock', () => {
    const s = selectSummary(loaded({ day: 2 }));
    expect(s.outOfStock).toBe(2);
    expect(s.belowSafety).toBe(0);
    expect(s.text).toBe('Day 2, do nothing: 2 hospitals out of stock, 0 below safety stock');
  });
  it('day 2 with plan: nobody out and nobody below safety (Lakeview and Hillcrest gave, Eastbrook kept its stock)', () => {
    const s = selectSummary(loaded({ day: 2, mode: 'plan' }));
    expect(s.text).toBe('Day 2, with plan TP-59b1babc: 0 hospitals out of stock, 0 below safety stock');
  });
  it('day 4 with plan: nobody out of stock, against 2 doing nothing', () => {
    expect(selectSummary(loaded({ day: 4, mode: 'plan' })).outOfStock).toBe(0);
    expect(selectSummary(loaded({ day: 4 })).outOfStock).toBe(2);
  });
  it('day 4 do nothing uses the singular and decimals', () => {
    expect(selectSummary(loaded({ day: 4 })).text).toBe(
      'Day 4, do nothing: 2 hospitals out of stock, 1 below safety stock',
    );
    expect(selectSummary(loaded({ day: 1.5 })).text).toMatch(/^Day 1\.5, do nothing: 2 hospitals out of stock/);
    const one = { supply: { hospitals: [{ hospitalId: 'A', stockUnits: 0, dailyUseUnits: 5 }] } };
    expect(selectSummary(one).text).toBe('Today, do nothing: 1 hospital out of stock, 0 below safety stock');
  });
  it('plan mode without a plan reads as do nothing', () => {
    expect(selectSummary(loaded({ plan: null, mode: 'plan' })).text).toMatch(/^Today, do nothing:/);
  });
});

describe('selectStockOutComparison', () => {
  it('golden stock-out days', () => {
    expect(selectStockOutComparison(loaded())).toEqual([
      { hospitalId: 'H1', hospitalName: 'Northside General', doNothing: 1.5, withPlan: null },
      { hospitalId: 'H2', hospitalName: 'Riverside Medical Center', doNothing: 1.5, withPlan: null },
      { hospitalId: 'H3', hospitalName: 'Lakeview Community Hospital', doNothing: null, withPlan: null },
      { hospitalId: 'H4', hospitalName: 'Hillcrest Regional', doNothing: null, withPlan: null },
      { hospitalId: 'H5', hospitalName: "Eastbrook Children's Hospital", doNothing: 6.5, withPlan: null },
    ]);
  });
  it('does not depend on the current mode or day', () => {
    expect(selectStockOutComparison(loaded({ mode: 'plan', day: 5 }))).toEqual(selectStockOutComparison(loaded()));
  });
  it('withPlan is null when there is no plan', () => {
    const rows = selectStockOutComparison(loaded({ plan: null }));
    expect(rows.find((r) => r.hospitalId === 'H1')).toMatchObject({ doNothing: 1.5, withPlan: null });
  });
});

describe('plan legs, blocked moves, plan id', () => {
  it('legs are empty in do-nothing mode and 4 in plan mode', () => {
    expect(selectPlanLegs(loaded())).toEqual([]);
    const legs = selectPlanLegs(loaded({ mode: 'plan' }));
    expect(legs).toHaveLength(4);
    expect(legs.map((l) => `${l.from}->${l.to}:${l.units}`)).toEqual(['H4->H1:444', 'H3->H2:276', 'H4->H2:60', 'H3->H5:24']);
  });
  it('blocked moves are available in both modes', () => {
    for (const mode of ['doNothing', 'plan']) {
      const blocked = selectBlockedMoves(loaded({ mode, policy: { ...snapshot.policy, blockedMoves: BLOCKED_MOVES } }));
      expect(blocked).toHaveLength(1);
      expect(blocked[0]).toMatchObject({ from: 'H4', to: 'H2', citation: 'PG-CC §3.2' });
    }
  });
  it('plan id', () => {
    expect(selectPlanId(loaded())).toBe('TP-59b1babc');
  });
});

describe('loading / null state', () => {
  const states = [createMapStore().getState(), {}, null, undefined];
  it.each(states.map((s, i) => [i, s]))('state #%i returns safe empty values', (_i, s) => {
    expect(selectSafetyStockDays(s)).toBe(3);
    expect(selectHospitalsInput(s)).toEqual([]);
    expect(selectProjection(s)).toEqual([]);
    expect(selectSummary(s)).toEqual({ outOfStock: 0, belowSafety: 0, total: 0, text: 'No supply data yet.' });
    expect(selectStockOutComparison(s)).toEqual([]);
    expect(selectPlanLegs(s)).toEqual([]);
    expect(selectPlanLegs({ ...(s ?? {}), mode: 'plan' })).toEqual([]);
    expect(selectBlockedMoves(s)).toEqual([]);
    expect(selectPlanId(s)).toBeNull();
  });
  it('malformed legs / blockedMoves are ignored', () => {
    const s = { ...loaded({ mode: 'plan' }), plan: { planId: 'P', legs: 'nope' }, policy: { blockedMoves: {} } };
    expect(selectPlanLegs(s)).toEqual([]);
    expect(selectBlockedMoves(s)).toEqual([]);
    expect(days(s).H1).toBe(1.5);
  });
});
