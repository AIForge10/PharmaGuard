// Owner: P1 · 3D map
// Scene layout: golden node positions from the seed network, scaling, deterministic fallback, framing, sizing, glow.
import { describe, expect, it } from 'vitest';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';
import {
  AUTO_ANGLE_STEPS,
  CAMERA_MAX_POLAR,
  CAMERA_MIN_DISTANCE,
  DEFAULT_BUILDING_HEIGHT,
  EMISSIVE,
  MAX_BUILDING_HEIGHT,
  MIN_NODE_DISTANCE,
  boundsFor,
  buildingHeight,
  cameraLimitsFor,
  emissiveFor,
  FOCUS_DISTANCE,
  FOCUS_MIN_ELEVATION,
  FOCUS_ZOOM,
  focusDistanceFor,
  focusViewFor,
  nodesOf,
  positionsFor,
  unwrapNetwork,
} from '../../static/command-map/src/p1-map/scene/layout.js';

const GOLDEN = {
  H1: [-6, 0, -4],
  H2: [6, 0, -5],
  H3: [-3, 0, 6],
  H4: [9, 0, 5],
  H5: [1, 0, -10],
  D1: [0, 0, 0],
  S1: [-14, 0, -12],
  S2: [14, 0, -12],
  S3: [0, 0, 15],
};

const dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

describe('unwrapNetwork / nodesOf', () => {
  it('accepts the store response wrapper and the inner network alike', () => {
    expect(unwrapNetwork(snapshot.network)).toBe(snapshot.network.network);
    expect(unwrapNetwork(snapshot.network.network)).toBe(snapshot.network.network);
  });

  it('returns null / [] for missing input', () => {
    for (const bad of [null, undefined, 0, 'x']) {
      expect(unwrapNetwork(bad)).toBeNull();
      expect(nodesOf(bad)).toEqual([]);
    }
  });

  it('lists hospitals, the depot and suppliers with their kind', () => {
    const nodes = nodesOf(snapshot.network);
    expect(nodes.map((n) => `${n.kind}:${n.id}`)).toEqual([
      'hospital:H1', 'hospital:H2', 'hospital:H3', 'hospital:H4', 'hospital:H5',
      'depot:D1', 'supplier:S1', 'supplier:S2', 'supplier:S3',
    ]);
  });

  it('skips nodes without an id and tolerates missing lists', () => {
    expect(nodesOf({ hospitals: [null, { name: 'x' }, { id: 'H9' }], depot: { name: 'no id' } })).toEqual([
      { id: 'H9', kind: 'hospital' },
    ]);
  });
});

describe('positionsFor', () => {
  it('places the nine seed nodes at the golden positions', () => {
    const pos = positionsFor(snapshot.network);
    expect(pos.size).toBe(9);
    for (const [id, p] of Object.entries(GOLDEN)) expect(pos.get(id), id).toEqual(p);
  });

  it('scales x/z and keeps y at 0', () => {
    const pos = positionsFor(snapshot.network, { scale: 0.5 });
    expect(pos.get('H1')).toEqual([-3, 0, -2]);
    expect(pos.get('S3')).toEqual([0, 0, 7.5]);
  });

  it('falls back to scale 1 for zero, negative or non-numeric scale', () => {
    for (const scale of [0, -2, NaN, 'big']) {
      expect(positionsFor(snapshot.network, { scale }).get('H4')).toEqual([9, 0, 5]);
    }
  });

  it('returns an empty map for null, empty or node-less networks', () => {
    expect(positionsFor(null).size).toBe(0);
    expect(positionsFor({}).size).toBe(0);
    expect(positionsFor({ hospitals: [], suppliers: [] }).size).toBe(0);
  });

  it('auto-places nodes without pos deterministically and never closer than MIN_NODE_DISTANCE', () => {
    const net = structuredClone(snapshot.network.network);
    net.hospitals.push({ id: 'H7', name: 'No pos 7' }, { id: 'H6', name: 'No pos 6', pos: { x: 'a', z: 1 } });
    net.suppliers.push({ id: 'S4', name: 'Supplier D', pos: null });
    const a = positionsFor(net);
    const b = positionsFor(structuredClone(net));
    expect([...a.entries()]).toEqual([...b.entries()]);
    expect(a.size).toBe(12);
    for (const id of ['H6', 'H7', 'S4']) expect(a.get(id)[1]).toBe(0);
    const all = [...a.values()];
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) {
        const placedPair = i < 9 && j < 9;
        if (!placedPair) expect(dist(all[i], all[j])).toBeGreaterThanOrEqual(MIN_NODE_DISTANCE - 1e-9);
      }
    }
    // Seeded nodes keep their positions.
    for (const [id, p] of Object.entries(GOLDEN)) expect(a.get(id)).toEqual(p);
  });

  it('does not depend on input order of pos-less nodes (sorted by id)', () => {
    const one = positionsFor({ hospitals: [{ id: 'B' }, { id: 'A' }] });
    const two = positionsFor({ hospitals: [{ id: 'A' }, { id: 'B' }] });
    expect(one.get('A')).toEqual(two.get('A'));
    expect(one.get('B')).toEqual(two.get('B'));
  });

  it('places an all-pos-less network on a ring around the centre, pairwise apart', () => {
    const hospitals = Array.from({ length: AUTO_ANGLE_STEPS + 3 }, (_, i) => ({ id: `X${String(i).padStart(2, '0')}` }));
    const pos = positionsFor({ hospitals });
    const all = [...pos.values()];
    expect(all).toHaveLength(hospitals.length);
    expect(pos.get('X00')).toEqual([MIN_NODE_DISTANCE, 0, 0]);
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) expect(dist(all[i], all[j])).toBeGreaterThanOrEqual(MIN_NODE_DISTANCE - 1e-9);
    }
  });

  it('keeps only the first node for a duplicated id', () => {
    const pos = positionsFor({ hospitals: [{ id: 'H1', pos: { x: 1, z: 2 } }, { id: 'H1', pos: { x: 5, z: 5 } }] });
    expect(pos.get('H1')).toEqual([1, 0, 2]);
  });
});

describe('boundsFor', () => {
  it('frames the seed network', () => {
    const { center, radius } = boundsFor(positionsFor(snapshot.network));
    expect(center).toEqual([0, 0, 1.5]); // x -14..14, z -12..15
    expect(radius).toBeCloseTo(Math.hypot(14, 13.5), 9); // the supplier corners
  });

  it('handles a single point, arrays and empty input', () => {
    expect(boundsFor(new Map([['a', [2, 0, 3]]]))).toEqual({ center: [2, 0, 3], radius: 0 });
    expect(boundsFor([[0, 0, 0], [4, 0, 0]])).toEqual({ center: [2, 0, 0], radius: 2 });
    expect(boundsFor(new Map())).toEqual({ center: [0, 0, 0], radius: 0 });
    expect(boundsFor(null)).toEqual({ center: [0, 0, 0], radius: 0 });
    expect(boundsFor([[NaN, 0, 1], 'junk'])).toEqual({ center: [0, 0, 0], radius: 0 });
  });
});

describe('cameraLimitsFor', () => {
  it('keeps the camera above the ground and outside the network', () => {
    const bounds = boundsFor(positionsFor(snapshot.network));
    const lim = cameraLimitsFor(bounds);
    expect(lim.target).toEqual([0, 0, 1.5]);
    expect(lim.maxPolarAngle).toBe(CAMERA_MAX_POLAR);
    expect(lim.maxPolarAngle).toBeLessThan(Math.PI / 2);
    expect(lim.minDistance).toBeGreaterThanOrEqual(CAMERA_MIN_DISTANCE);
    expect(lim.maxDistance).toBeGreaterThan(lim.minDistance);
    expect(lim.position[1]).toBeGreaterThan(0);
    const d = Math.hypot(lim.position[0] - lim.target[0], lim.position[1], lim.position[2] - lim.target[2]);
    expect(d).toBeGreaterThan(bounds.radius);
    expect(d).toBeLessThanOrEqual(lim.maxDistance);
    expect(d).toBeGreaterThanOrEqual(lim.minDistance);
  });

  it('has sane defaults for empty or missing bounds', () => {
    for (const b of [undefined, null, { center: [0, 0, 0], radius: 0 }, { radius: -5 }]) {
      const lim = cameraLimitsFor(b);
      expect(lim.target).toEqual([0, 0, 0]);
      expect(lim.minDistance).toBe(CAMERA_MIN_DISTANCE);
      expect(lim.position[1]).toBeGreaterThan(0);
    }
  });
});

describe('buildingHeight', () => {
  it('grows with beds inside the clamp', () => {
    expect(buildingHeight(420)).toBeCloseTo(3.1, 9);
    expect(buildingHeight(150)).toBeCloseTo(1.75, 9);
    expect(buildingHeight(5000)).toBe(MAX_BUILDING_HEIGHT);
    expect(buildingHeight(1)).toBeCloseTo(1.005, 9);
  });

  it('uses the default for missing, zero or negative beds', () => {
    for (const beds of [undefined, null, 0, -10, NaN, '300']) expect(buildingHeight(beds)).toBe(DEFAULT_BUILDING_HEIGHT);
  });
});

describe('emissiveFor', () => {
  it('ranks focus over highlight over base', () => {
    expect(emissiveFor('H1', { focusedHospitalId: 'H1', highlights: ['H1'] })).toBe(EMISSIVE.focused);
    expect(emissiveFor('H2', { focusedHospitalId: 'H1', highlights: ['H2'] })).toBe(EMISSIVE.highlighted);
    expect(emissiveFor('H3', { focusedHospitalId: 'H1', highlights: ['H2'] })).toBe(EMISSIVE.base);
    expect(EMISSIVE.focused).toBeGreaterThan(EMISSIVE.highlighted);
    expect(EMISSIVE.highlighted).toBeGreaterThan(EMISSIVE.base);
  });

  it('tolerates missing options, null ids and non-array highlights', () => {
    expect(emissiveFor('H1')).toBe(EMISSIVE.base);
    expect(emissiveFor(null, { focusedHospitalId: null, highlights: [null] })).toBe(EMISSIVE.base);
    expect(emissiveFor('H1', { highlights: 'H1' })).toBe(EMISSIVE.base);
  });
});

describe('focusViewFor: the camera flies to a focused hospital', () => {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  it('centres on the hospital at FOCUS_DISTANCE and keeps the viewing direction', () => {
    const v = focusViewFor([4, 0, 11], { position: [0, 20, 30], controlsTarget: [0, 0, 10] });
    expect(v.target).toEqual([4, 0, 11]);
    expect(dist(v.position, v.target)).toBeCloseTo(FOCUS_DISTANCE, 1);
    // Same heading (from the south, x unchanged) and elevation (45°) as before.
    expect(v.position[0]).toBeCloseTo(4, 2);
    expect(v.position[1]).toBeCloseTo(v.position[2] - 11, 1);
  });
  it('lifts a camera that looks from too low, so the ring is not seen edge-on', () => {
    const v = focusViewFor([0, 0, 0], { position: [0, 0.5, 20], controlsTarget: [0, 0, 0] });
    expect(Math.asin(v.position[1] / FOCUS_DISTANCE)).toBeCloseTo(FOCUS_MIN_ELEVATION, 2);
  });
  it('without a camera, looks from the south at the default angle', () => {
    const v = focusViewFor([1, 2, 3]);
    expect(v.target).toEqual([1, 0, 3]);
    expect(v.position[0]).toBeCloseTo(1, 2);
    expect(v.position[2]).toBeGreaterThan(3);
    expect(v.position[1]).toBeGreaterThan(0);
  });
});

describe('focusDistanceFor', () => {
  it('zooms in to a share of the overview distance, never nearer than FOCUS_DISTANCE', () => {
    expect(focusDistanceFor({ position: [0, 60, 80], target: [0, 0, 0] })).toBeCloseTo(100 * FOCUS_ZOOM, 6);
    expect(focusDistanceFor({ position: [0, 6, 8], target: [0, 0, 0] })).toBe(FOCUS_DISTANCE);
    expect(focusDistanceFor(undefined)).toBe(FOCUS_DISTANCE);
  });
});
