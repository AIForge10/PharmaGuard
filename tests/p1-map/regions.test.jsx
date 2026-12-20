// Owner: P1 · 3D map
// The map's transfer regions: the list matches the backend, switching loads that region only, and its hospitals are
// placed on their own cities.
import { describe, expect, it, vi } from 'vitest';
import { createMapStore } from '../../static/command-map/src/store/useMapStore.js';
import { createBridgeApi } from '../../static/command-map/src/shared/bridge-api.js';
import { DEFAULT_REGION, MAP_REGIONS, regionName } from '../../static/command-map/src/shared/regions.js';
import { placeOnArizona } from '../../static/command-map/src/p1-map/geo/arizona.js';
import { FLAT_SPOTS, heightAt } from '../../static/command-map/src/p1-map/geo/relief.js';
import { REGIONS } from '../../src/p2-rovo/network/regions.js';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';

describe('MAP_REGIONS', () => {
  it('matches the backend regions, Arizona first', () => {
    expect(MAP_REGIONS.map((r) => [r.id, r.state])).toEqual(REGIONS.map((r) => [r.id, r.state]));
    expect(DEFAULT_REGION).toBe('AZ');
  });
  it('names regions, falling back to Arizona', () => {
    expect(regionName('TX')).toBe('Texas');
    expect(regionName(undefined)).toBe('Arizona');
  });
});

describe('setRegion', () => {
  const api = createBridgeApi({ mode: 'mock' });

  it('loads the region and clears the view', async () => {
    const store = createMapStore();
    await store.getState().load(api);
    store.setState({ day: 4, selected: { kind: 'hospital', id: 'H1' }, focusedHospitalId: 'H1', usView: true });
    await store.getState().setRegion(api, 'TX');
    const s = store.getState();
    expect(s).toMatchObject({ region: 'TX', status: 'ready', day: 0, selected: null, focusedHospitalId: null, usView: false });
    expect(s.plan.planId).toBe(snapshot.regions.TX.plan.planId);
    expect(s.network.network.hospitals.map((h) => h.id)).toEqual(['TX1', 'TX2', 'TX3', 'TX4', 'TX5']);
    await store.getState().setRegion(api, 'AZ');
    expect(store.getState().plan.planId).toBe('TP-59b1babc');
  });

  it('passes the region to every read', async () => {
    const calls = [];
    const spy = Object.fromEntries(
      ['getNetwork', 'getSupply', 'getPlan', 'getPolicy'].map((m) => [m, vi.fn(async (opts) => (calls.push([m, opts?.region]), api[m](opts)))]),
    );
    const store = createMapStore();
    await store.getState().setRegion(spy, 'FL');
    expect(calls.map(([, r]) => r)).toEqual(['FL', 'FL', 'FL', 'FL']);
  });

  it('ignores an unknown region (back to Arizona) and a repeat pick', async () => {
    const store = createMapStore();
    const load = vi.fn(async () => {});
    store.setState({ load, region: 'NY' });
    await store.getState().setRegion(api, 'ZZ');
    expect(store.getState().region).toBe('AZ');
    await store.getState().setRegion(api, 'AZ');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('drops a slower load for a region the user already left', async () => {
    const store = createMapStore();
    let release;
    const slow = { ...api, getPlan: (opts) => new Promise((r) => (release = () => r(api.getPlan(opts)))) };
    const first = store.getState().setRegion(slow, 'TX');
    await store.getState().setRegion(api, 'CA');
    release();
    await first;
    expect(store.getState().plan.planId).toBe(snapshot.regions.CA.plan.planId);
  });
});

describe('flat ground under every region', () => {
  it.each(['TX', 'FL', 'NY', 'CA'])('%s: the centre is the middle of its hospitals, and none stands on a hill', (region) => {
    const hospitals = snapshot.regions[region].network.network.hospitals;
    const mean = (k) => hospitals.reduce((s, h) => s + h[k], 0) / hospitals.length;
    const { center } = MAP_REGIONS.find((r) => r.id === region);
    expect(center[0]).toBeCloseTo(mean('lon'), 1);
    expect(center[1]).toBeCloseTo(mean('lat'), 1);
    for (const h of placeOnArizona(snapshot.regions[region].network).network.hospitals) {
      // The supply ring and its label reach ~8 units out from the hospital.
      for (let a = 0; a < 7; a += 0.5) expect(heightAt(h.pos.x + Math.cos(a) * 8, h.pos.z + Math.sin(a) * 8)).toBe(0);
    }
    expect(FLAT_SPOTS.map((s) => s.id)).toContain(region);
  });
});

describe('placeOnArizona for other regions', () => {
  it.each(['TX', 'FL', 'NY', 'CA'])('places %s hospitals on their own cities, apart from each other', (region) => {
    const placed = placeOnArizona(snapshot.regions[region].network).network.hospitals;
    for (const h of placed) {
      expect(h.city).toBeTruthy();
      expect(Number.isFinite(h.pos.x) && Number.isFinite(h.pos.z)).toBe(true);
    }
    const keys = new Set(placed.map((h) => `${h.pos.x.toFixed(2)},${h.pos.z.toFixed(2)}`));
    expect(keys.size).toBe(placed.length);
  });
});
