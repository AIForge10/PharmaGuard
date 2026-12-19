// @vitest-environment jsdom
// Owner: P1 · 3D map
// #81: the map says why each hospital receives stock, and that red hospitals late in the 7-day plan mean the network
// needs resupply, not that the plan failed.
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';
import { createMapStore } from '../../static/command-map/src/store/useMapStore.js';
import { legReason, selectNetworkDays, selectResupply, selectSummary } from '../../static/command-map/src/store/selectors.js';
import PlanTable from '../../static/command-map/src/p1-map/panel/PlanTable.jsx';
import Overlays from '../../static/command-map/src/p1-map/panel/Overlays.jsx';

afterEach(cleanup);

const loadedStore = (extra = {}) => {
  const store = createMapStore();
  const { network, supply, plan, policy } = snapshot;
  store.setState({ status: 'ready', network, supply, plan, policy, ...extra });
  return store;
};
const leg = (from, to) => snapshot.plan.legs.find((l) => l.from === from && l.to === to);
const RESUPPLY = "The network needs resupply from day 4.1: the plan shares out the network's 7.9 days of stock and cannot add more";

describe('why each transfer', () => {
  it('a hospital already green is topped up to last the 7-day plan', () => {
    expect(legReason(leg('H3', 'H5'), loadedStore().getState())).toBe(
      'Tops up Eastbrook: 6.5 days is enough today but short of the 7-day plan; the plan brings it to 7.1 days.',
    );
  });

  it('a hospital below safety stock says so', () => {
    expect(legReason(leg('H4', 'H1'), loadedStore().getState())).toBe(
      'Northside has 1.5 days of supply, below safety stock (3 days); the plan brings it to 7.1 days.',
    );
  });

  it('no reason without the plan outcome', () => {
    const state = loadedStore({ plan: { ...snapshot.plan, outcome: undefined } }).getState();
    expect(legReason(leg('H3', 'H5'), state)).toBeNull();
  });

  it('every transfer row shows its reason', () => {
    render(<PlanTable store={loadedStore()} />);
    for (const l of snapshot.plan.legs) expect(screen.getByTestId(`pg-plan-why-${l.from}-${l.to}`).textContent).toMatch(/7\.1 days\.$/);
  });
});

describe('network resupply note', () => {
  it('the network holds 7.9 days of stock in total', () => {
    expect(selectNetworkDays(loadedStore().getState())).toBe(7.9);
  });

  it('with the plan at day 7, the summary says the network needs resupply', () => {
    expect(selectSummary(loadedStore({ mode: 'plan', day: 7 }).getState()).text).toBe(
      `Day 7, with plan TP-59b1babc: 0 hospitals out of stock, 5 below safety stock. ${RESUPPLY}`,
    );
  });

  it('no note before hospitals drop below safety stock again, before the transfers arrive, or when doing nothing', () => {
    expect(selectResupply(loadedStore({ mode: 'plan', day: 3 }).getState())).toBeNull();
    expect(selectResupply(loadedStore({ mode: 'plan', day: 0 }).getState())).toBeNull();
    expect(selectResupply(loadedStore({ mode: 'doNothing', day: 7 }).getState())).toBeNull();
    expect(selectSummary(loadedStore({ mode: 'doNothing', day: 7 }).getState()).text).toBe(
      'Day 7, do nothing: 3 hospitals out of stock, 0 below safety stock',
    );
  });

  it('the banner carries the note, expanded and collapsed', () => {
    render(<Overlays state={loadedStore({ mode: 'plan', day: 7 }).getState()} />);
    expect(screen.getByTestId('pg-banner-resupply').textContent).toBe(`${RESUPPLY}.`);
    fireEvent.click(screen.getByTestId('pg-banner-toggle'));
    expect(screen.getByTestId('pg-banner-summary').textContent).toBe('5 of 5 below safety stock, network needs resupply');
  });

  it('no banner note when doing nothing', () => {
    render(<Overlays state={loadedStore({ mode: 'doNothing', day: 7 }).getState()} />);
    expect(screen.queryByTestId('pg-banner-resupply')).toBeNull();
  });
});
