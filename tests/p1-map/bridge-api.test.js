// Owner: P1 · 3D map
// The bridge: exact resolver keys and payloads in live mode, the snapshot in mock mode, never a throw.
import { describe, expect, it, vi } from 'vitest';
import bridgeApi, {
  RESOLVER_KEYS,
  SEED_STEPS,
  createBridgeApi,
  detectMode,
} from '../../static/command-map/src/shared/bridge-api.js';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';
import { SEED_STEPS as P4_SEED_STEPS } from '../../src/p4-records/seed/seed-network.js';

vi.mock('@forge/bridge', () => ({
  invoke: vi.fn(async () => {
    throw new Error('@forge/bridge must not be called in this test');
  }),
}));

const METHODS = ['getNetwork', 'getSupply', 'getPlan', 'getPolicy', 'approvePlan', 'seedStatus', 'seedDemo', 'triggerShortage'];
const fakeInvoke = () => vi.fn(async (key, payload) => ({ ok: true, key, payload }));

describe('RESOLVER_KEYS', () => {
  it('uses the documented names', () => {
    expect(RESOLVER_KEYS).toEqual({
      network: 'p4.network',
      seedStatus: 'p4.seedStatus',
      seedDemo: 'p4.seedDemo',
      triggerShortage: 'p4.triggerShortage',
      supply: 'p2.daysOfSupply',
      plan: 'p2.findTransfer',
      policy: 'p2.checkPolicy',
      regionNetwork: 'p2.regionNetwork',
      approvePlan: 'approvePlan',
    });
  });
  it('is frozen', () => expect(Object.isFrozen(RESOLVER_KEYS)).toBe(true));
  it('SEED_STEPS mirrors P4', () => expect([...SEED_STEPS]).toEqual(P4_SEED_STEPS));
});

describe('createBridgeApi (live)', () => {
  it.each([
    ['getNetwork', [], 'p4.network', {}],
    ['getSupply', [], 'p2.daysOfSupply', {}],
    ['getPlan', [], 'p2.findTransfer', {}],
    ['getPolicy', [], 'p2.checkPolicy', {}],
    ['getNetwork', [{ region: 'AZ' }], 'p4.network', {}],
    ['getNetwork', [{ region: 'TX' }], 'p2.regionNetwork', { region: 'TX' }],
    ['getSupply', [{ region: 'FL' }], 'p2.daysOfSupply', { region: 'FL' }],
    ['getPlan', [{ region: 'NY' }], 'p2.findTransfer', { region: 'NY' }],
    ['getPolicy', [{ region: 'CA' }], 'p2.checkPolicy', { region: 'CA' }],
    ['getPlan', [{ region: 'AZ' }], 'p2.findTransfer', {}],
    ['approvePlan', ['TP-59b1babc'], 'approvePlan', { planId: 'TP-59b1babc' }],
    ['seedStatus', [], 'p4.seedStatus', {}],
    ['seedDemo', [], 'p4.seedDemo', {}],
    ['triggerShortage', [{ drugId: 'd1', source: 'fda' }], 'p4.triggerShortage', { drugId: 'd1', source: 'fda' }],
    ['triggerShortage', [], 'p4.triggerShortage', {}],
  ])('%s calls invoke(%s) with the exact payload', async (method, args, key, payload) => {
    const invoke = fakeInvoke();
    const api = createBridgeApi({ mode: 'live', invoke });
    const result = await api[method](...args);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith(key, payload);
    expect(result).toEqual({ ok: true, key, payload });
  });

  it('reports its mode and exposes every method', () => {
    const api = createBridgeApi({ mode: 'live', invoke: fakeInvoke() });
    expect(api.mode).toBe('live');
    for (const m of METHODS) expect(typeof api[m]).toBe('function');
  });

  it.each(METHODS)('%s turns an invoke rejection into { ok: false, error }', async (method) => {
    const api = createBridgeApi({ mode: 'live', invoke: vi.fn(async () => { throw new Error('Resolver timed out'); }) });
    await expect(api[method]('TP-00000000')).resolves.toEqual({ ok: false, error: 'Resolver timed out' });
  });

  it('handles a synchronous throw and non-Error rejections', async () => {
    const sync = createBridgeApi({ mode: 'live', invoke: () => { throw new Error('sync'); } });
    await expect(sync.getNetwork()).resolves.toEqual({ ok: false, error: 'sync' });
    const str = createBridgeApi({ mode: 'live', invoke: () => Promise.reject('plain') });
    await expect(str.getNetwork()).resolves.toEqual({ ok: false, error: 'plain' });
    const empty = createBridgeApi({ mode: 'live', invoke: () => Promise.reject(undefined) });
    await expect(empty.getNetwork()).resolves.toEqual({ ok: false, error: 'The resolver call failed.' });
  });

  it('without an invoke function resolves to an error', async () => {
    const api = createBridgeApi({ mode: 'live', invoke: null });
    const result = await api.getSupply();
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/invoke/);
  });

  it('passes backend { ok: false } results through unchanged', async () => {
    const api = createBridgeApi({ mode: 'live', invoke: async () => ({ ok: false, error: 'Not seeded' }) });
    await expect(api.getNetwork()).resolves.toEqual({ ok: false, error: 'Not seeded' });
  });
});

describe('createBridgeApi (mock)', () => {
  const api = createBridgeApi({ mode: 'mock', invoke: vi.fn() });

  it('defaults to mock with the committed snapshot', async () => {
    const def = createBridgeApi();
    expect(def.mode).toBe('mock');
    expect(await def.getPlan()).toEqual(snapshot.plan);
  });
  it('treats any mode other than live as mock', () => expect(createBridgeApi({ mode: 'weird' }).mode).toBe('mock'));

  it('returns the snapshot for every read', async () => {
    expect(await api.getNetwork()).toEqual(snapshot.network);
    expect(await api.getSupply()).toEqual(snapshot.supply);
    expect(await api.getPlan()).toEqual(snapshot.plan);
    expect(await api.getPolicy()).toEqual(snapshot.policy);
  });

  it('never calls invoke', async () => {
    const invoke = vi.fn();
    const m = createBridgeApi({ mode: 'mock', invoke });
    for (const method of METHODS) await m[method]('TP-59b1babc');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('returns deep clones callers cannot use to mutate the snapshot', async () => {
    const a = await api.getNetwork();
    a.network.hospitals[0].pos.x = 999;
    a.inventory.stock.length = 0;
    const b = await api.getNetwork();
    expect(b).toEqual(snapshot.network);
    expect(b).not.toBe(a);
    const plan = await api.getPlan();
    plan.legs[0].units = 1;
    expect((await api.getPlan()).legs[0].units).toBe(444);
    expect(snapshot.plan.legs[0].units).toBe(444);
  });

  it('uses fixtures passed in', async () => {
    const m = createBridgeApi({ mode: 'mock', fixtures: { supply: { hospitals: [] } } });
    expect(await m.getSupply()).toEqual({ hospitals: [] });
    expect(await m.getNetwork()).toBeUndefined();
    expect(await m.approvePlan('TP-59b1babc')).toMatchObject({ approved: false });
  });

  it('approvePlan approves the snapshot plan', async () => {
    const result = await api.approvePlan('TP-59b1babc');
    expect(result).toMatchObject({
      approved: true,
      planId: 'TP-59b1babc',
      legs: snapshot.plan.legs,
      records: { status: 'mock' },
    });
    expect(typeof result.answer).toBe('string');
    expect(result.answer).toContain('TP-59b1babc');
    expect(typeof result.records.message).toBe('string');
    result.legs[0].units = 0;
    expect(snapshot.plan.legs[0].units).toBe(444);
  });

  it.each(['TX', 'FL', 'NY', 'CA'])('serves the %s region from snapshot.regions and approves its plan', async (region) => {
    const r = snapshot.regions[region];
    expect(await api.getNetwork({ region })).toEqual(r.network);
    expect(await api.getSupply({ region })).toEqual(r.supply);
    expect(await api.getPlan({ region })).toEqual(r.plan);
    expect(await api.getPolicy({ region })).toEqual(r.policy);
    expect(r.network.network.hospitals.every((h) => h.id.startsWith(region))).toBe(true);
    expect(r.plan.planId).not.toBe(snapshot.plan.planId);
    expect(await api.approvePlan(r.plan.planId)).toMatchObject({ approved: true, planId: r.plan.planId, legs: r.plan.legs });
  });
  it('serves Arizona for region AZ', async () => expect(await api.getPlan({ region: 'AZ' })).toEqual(snapshot.plan));

  it.each(['TP-00000000', '', undefined, 'tp-575a6d66'])('approvePlan(%s) is refused with an error', async (id) => {
    const result = await api.approvePlan(id);
    expect(result.approved).toBe(false);
    expect(typeof result.error).toBe('string');
    expect(result.error.length).toBeGreaterThan(0);
  });

  it('seedStatus reports all five seed steps completed', async () => {
    const result = await api.seedStatus();
    expect(result.ok).toBe(true);
    expect(result.state.completed).toEqual(P4_SEED_STEPS);
    expect(result.state.completed).toHaveLength(5);
    expect(result.state.errors).toEqual([]);
  });

  it('seedDemo reports done', async () => {
    const result = await api.seedDemo();
    expect(result).toMatchObject({ ok: true, done: true, failed: false, progress: { completed: 5, total: 5 }, next: null });
  });

  it('triggerShortage opens the mock incident', async () => {
    const result = await api.triggerShortage();
    expect(result).toMatchObject({ ok: true, incident: { key: 'PGS-1', url: '#', created: true } });
    expect(result.incident.summary).toContain('IV saline');
    const withPayload = await api.triggerShortage({ drugId: 'iv-sodium-chloride-0-9-1000ml' });
    expect(withPayload.incident.key).toBe('PGS-1');
  });

  it('triggerShortage works without any fixtures', async () => {
    const result = await createBridgeApi({ mode: 'mock', fixtures: {} }).triggerShortage({ drugId: 'x' });
    expect(result).toMatchObject({ ok: true, incident: { key: 'PGS-1' } });
  });
});

describe('detectMode', () => {
  const framed = { top: {}, self: {} };
  const topLevel = (() => {
    const w = {};
    w.top = w;
    w.self = w;
    return w;
  })();

  it('is mock when VITE_PG_MOCK is 1, even inside an iframe', () => {
    expect(detectMode({ env: { VITE_PG_MOCK: '1' }, win: framed })).toBe('mock');
  });
  it('is mock outside an iframe', () => expect(detectMode({ env: {}, win: topLevel })).toBe('mock'));
  it('is mock without a window', () => {
    expect(detectMode({ env: {}, win: undefined })).toBe('mock');
    expect(detectMode({ env: {}, win: null })).toBe('mock');
  });
  it('is live inside an iframe', () => expect(detectMode({ env: {}, win: framed })).toBe('live'));
  it('is live inside an iframe when VITE_PG_MOCK is anything else', () => {
    expect(detectMode({ env: { VITE_PG_MOCK: '0' }, win: framed })).toBe('live');
  });
  it('is live when reading window.top throws (cross-origin parent)', () => {
    const win = { self: {} };
    Object.defineProperty(win, 'top', { get() { throw new Error('SecurityError'); } });
    expect(detectMode({ env: {}, win })).toBe('live');
  });
  it('tolerates a missing env', () => expect(detectMode({ env: undefined, win: framed })).toBe('live'));
  it('defaults to mock under node (no window)', () => expect(detectMode()).toBe('mock'));
});

describe('default bridgeApi', () => {
  it('is in mock mode under node and serves the snapshot', async () => {
    expect(bridgeApi.mode).toBe('mock');
    expect(await bridgeApi.getSupply()).toEqual(snapshot.supply);
  });
});
