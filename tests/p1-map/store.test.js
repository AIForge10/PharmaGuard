// Owner: P1 · 3D map
// Every store action, with the mock bridge and with failing bridges (load never throws).
import { beforeEach, describe, expect, it } from 'vitest';
import { createMapStore, initialState, useMapStore } from '../../static/command-map/src/store/useMapStore.js';
import { createBridgeApi } from '../../static/command-map/src/shared/bridge-api.js';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';

let store;
beforeEach(() => {
  store = createMapStore();
});
const state = () => store.getState();

const okApi = (overrides = {}) => ({
  getNetwork: async () => snapshot.network,
  getSupply: async () => snapshot.supply,
  getPlan: async () => snapshot.plan,
  getPolicy: async () => snapshot.policy,
  ...overrides,
});

describe('initial state', () => {
  it('matches initialState', () => {
    for (const [key, value] of Object.entries(initialState)) expect(state()[key]).toEqual(value);
  });
  it('starts idle on day 0 in do-nothing mode', () => {
    expect(state()).toMatchObject({ status: 'idle', error: null, day: 0, mode: 'doNothing', selected: null, highlights: [] });
  });
  it('createMapStore() makes isolated stores', () => {
    store.getState().setDay(3);
    expect(createMapStore().getState().day).toBe(0);
    expect(useMapStore.getState().day).toBe(0);
  });
});

describe('load', () => {
  it('loads the mock bridge snapshot and becomes ready', async () => {
    await state().load(createBridgeApi({ mode: 'mock' }));
    expect(state().status).toBe('ready');
    expect(state().error).toBeNull();
    expect(state().network).toEqual(snapshot.network);
    expect(state().supply).toEqual(snapshot.supply);
    expect(state().plan.planId).toBe('TP-4a34a76c');
    expect(state().policy).toEqual(snapshot.policy);
  });

  it('is loading while the calls are in flight', async () => {
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    const pending = state().load(okApi({ getNetwork: () => gate.then(() => snapshot.network) }));
    expect(state().status).toBe('loading');
    release();
    await pending;
    expect(state().status).toBe('ready');
  });

  it('a rejecting api sets status error with its message and does not throw', async () => {
    await expect(state().load(okApi({ getPlan: async () => Promise.reject(new Error('boom')) }))).resolves.toBeUndefined();
    expect(state()).toMatchObject({ status: 'error', error: 'boom' });
  });

  it('a rejection with a non-Error value is stringified', async () => {
    await state().load(okApi({ getSupply: () => Promise.reject('nope') }));
    expect(state()).toMatchObject({ status: 'error', error: 'nope' });
  });

  it('a method that throws synchronously is caught', async () => {
    await state().load(okApi({ getPolicy: () => { throw new Error('sync'); } }));
    expect(state()).toMatchObject({ status: 'error', error: 'sync' });
  });

  it('an api with missing methods is an error, not a throw', async () => {
    await expect(state().load({})).resolves.toBeUndefined();
    expect(state().status).toBe('error');
    await state().load(undefined);
    expect(state().status).toBe('error');
  });

  it('{ ok: false, error } sets status error with the backend message', async () => {
    await state().load(okApi({ getNetwork: async () => ({ ok: false, error: 'Run the seed first.' }) }));
    expect(state()).toMatchObject({ status: 'error', error: 'Run the seed first.' });
  });

  it('{ ok: false } without a message uses a default message', async () => {
    await state().load(okApi({ getSupply: async () => ({ ok: false }) }));
    expect(state()).toMatchObject({ status: 'error', error: 'The backend returned an error.' });
  });

  it('{ error } without ok sets status error', async () => {
    await state().load(okApi({ getPolicy: async () => ({ error: 'Policy pages missing.' }) }));
    expect(state()).toMatchObject({ status: 'error', error: 'Policy pages missing.' });
  });

  it('a live bridge whose invoke rejects ends in error', async () => {
    const api = createBridgeApi({ mode: 'live', invoke: async () => { throw new Error('offline'); } });
    await state().load(api);
    expect(state()).toMatchObject({ status: 'error', error: 'offline' });
  });

  it('a failed load keeps earlier data out of the error path and clears the error on retry', async () => {
    await state().load(okApi({ getPlan: async () => ({ ok: false, error: 'x' }) }));
    expect(state().plan).toBeNull();
    await state().load(okApi());
    expect(state()).toMatchObject({ status: 'ready', error: null });
  });
});

describe('refresh', () => {
  it('reloads through load()', async () => {
    let calls = 0;
    const api = okApi({ getNetwork: async () => { calls += 1; return snapshot.network; } });
    await state().load(api);
    await state().refresh(api);
    expect(calls).toBe(2);
    expect(state().status).toBe('ready');
  });
  it('returns a promise that resolves even on error', async () => {
    await expect(state().refresh({})).resolves.toBeUndefined();
    expect(state().status).toBe('error');
  });
});

describe('setDay', () => {
  it.each([
    [0, 0],
    [2.5, 2.5],
    [7, 7],
    [8, 7],
    [1000, 7],
    [-1, 0],
    ['3', 3],
    ['1.25', 1.25],
    ['abc', 0],
    [NaN, 0],
    [undefined, 0],
    [null, 0],
    [Infinity, 7],
  ])('setDay(%s) → %s', (input, expected) => {
    state().setDay(input);
    expect(state().day).toBe(expected);
  });
});

describe('setMode', () => {
  it('accepts plan and doNothing', () => {
    state().setMode('plan');
    expect(state().mode).toBe('plan');
    state().setMode('doNothing');
    expect(state().mode).toBe('doNothing');
  });
  it.each(['PLAN', 'other', '', undefined, null, 1])('falls back to doNothing for %s', (mode) => {
    state().setMode('plan');
    state().setMode(mode);
    expect(state().mode).toBe('doNothing');
  });
});

describe('selection, focus, highlights, reset', () => {
  const evidence = { kind: 'daysOfSupply', id: 'H1', value: 1.5, source: 'synthetic' };

  it('select stores the evidence and clearSelection removes it', () => {
    state().select(evidence);
    expect(state().selected).toEqual(evidence);
    state().clearSelection();
    expect(state().selected).toBeNull();
  });
  it('select(undefined) clears', () => {
    state().select(evidence);
    state().select(undefined);
    expect(state().selected).toBeNull();
  });
  it('focusHospital sets and clears the id', () => {
    state().focusHospital('H4');
    expect(state().focusedHospitalId).toBe('H4');
    state().focusHospital();
    expect(state().focusedHospitalId).toBeNull();
  });
  it('highlight accepts arrays only', () => {
    state().highlight(['H1', 'H2']);
    expect(state().highlights).toEqual(['H1', 'H2']);
    state().highlight('H1');
    expect(state().highlights).toEqual([]);
    state().highlight(null);
    expect(state().highlights).toEqual([]);
  });
  it('reset returns to the initial state', async () => {
    await state().load(createBridgeApi({ mode: 'mock' }));
    state().setDay(4);
    state().setMode('plan');
    state().select(evidence);
    state().focusHospital('H1');
    state().highlight(['H1']);
    state().reset();
    for (const [key, value] of Object.entries(initialState)) expect(state()[key]).toEqual(value);
  });
});
