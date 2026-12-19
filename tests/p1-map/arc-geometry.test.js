// Owner: P1 · 3D map
// Arc geometry helpers: curve shape, thickness, flow phase, evidence and plan/blocked arc lists on the demo snapshot.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';
import { BLOCKED_MOVE, BLOCKED_MOVES } from './blocked-move-fixture.js';
import {
  ARC_HEIGHT_RATIO, MIN_ARC_HEIGHT, MAX_ARC_HEIGHT, MIN_RADIUS, MAX_RADIUS, DEFAULT_FLOW_SPEED,
  toVec3, arcHeight, arcCurve, arcThickness, flowOffset, legEvidence, blockedEvidence, planArcs, blockedArcs, labelT, arcLabelTs, seenAt, VIEW_COT, NODE_NORTH, NODE_SOUTH,
} from '../../static/command-map/src/p1-map/arcs/arc-geometry.js';
import { placeOnArizona } from '../../static/command-map/src/p1-map/geo/arizona.js';
import { positionsFor } from '../../static/command-map/src/p1-map/scene/layout.js';

const net = snapshot.network.network;
const positions = Object.fromEntries(
  [...net.hospitals, net.depot, ...net.suppliers].map((n) => [n.id, [n.pos.x, 0, n.pos.z]]),
);
const apexY = (curve) => curve.getPoint(0.5).y;

describe('toVec3', () => {
  it('accepts arrays and {x,y,z} objects, rejects junk', () => {
    expect(toVec3([1, 2, 3])).toEqual([1, 2, 3]);
    expect(toVec3([1, 3])).toEqual([1, 0, 3]);
    expect(toVec3({ x: -6, z: -4 })).toEqual([-6, 0, -4]);
    expect(toVec3({ x: 1, y: 2, z: 3 })).toEqual([1, 2, 3]);
    expect(toVec3(null)).toBeNull();
    expect(toVec3([1, NaN, 2])).toBeNull();
    expect(toVec3({ x: 1 })).toBeNull();
    expect(toVec3('H1')).toBeNull();
  });
});

describe('arcHeight', () => {
  it('is ARC_HEIGHT_RATIO × distance inside the band', () => {
    expect(arcHeight(10)).toBeCloseTo(ARC_HEIGHT_RATIO * 10, 10);
  });
  it('clamps at both ends and handles bad input', () => {
    expect(arcHeight(0)).toBe(MIN_ARC_HEIGHT);
    expect(arcHeight(1)).toBe(MIN_ARC_HEIGHT);
    expect(arcHeight(1000)).toBe(MAX_ARC_HEIGHT);
    expect(arcHeight(-5)).toBe(MIN_ARC_HEIGHT);
    expect(arcHeight(NaN)).toBe(MIN_ARC_HEIGHT);
  });
});

describe('arcCurve', () => {
  it('returns a QuadraticBezierCurve3 with exact endpoints', () => {
    const c = arcCurve([9, 0, 5], [-6, 0, -4]);
    expect(c).toBeInstanceOf(THREE.QuadraticBezierCurve3);
    expect(c.getPoint(0).toArray()).toEqual([9, 0, 5]);
    expect(c.getPoint(1).toArray()).toEqual([-6, 0, -4]);
    expect(c.v0.toArray()).toEqual([9, 0, 5]);
    expect(c.v2.toArray()).toEqual([-6, 0, -4]);
  });

  it('puts the control point above the midpoint and the apex at the ratio height', () => {
    const c = arcCurve([-5, 0, 0], [5, 0, 0]); // distance 10 -> 3.5
    expect(c.v1.x).toBeCloseTo(0, 10);
    expect(c.v1.z).toBeCloseTo(0, 10);
    expect(apexY(c)).toBeCloseTo(3.5, 10);
    expect(c.v1.y).toBeCloseTo(7, 10);
    const mid = c.getPoint(0.5);
    expect(mid.x).toBeCloseTo(0, 10);
    expect(mid.z).toBeCloseTo(0, 10);
  });

  it('clamps the apex for very short and very long arcs', () => {
    expect(apexY(arcCurve([0, 0, 0], [1, 0, 0]))).toBeCloseTo(MIN_ARC_HEIGHT, 10);
    expect(apexY(arcCurve([0, 0, 0], [0, 0, 0]))).toBeCloseTo(MIN_ARC_HEIGHT, 10);
    expect(apexY(arcCurve([-100, 0, 0], [100, 0, 0]))).toBeCloseTo(MAX_ARC_HEIGHT, 10);
  });

  it('measures height from the endpoints midpoint and scales with lift', () => {
    expect(apexY(arcCurve([-5, 2, 0], [5, 2, 0]))).toBeCloseTo(2 + 3.5, 10);
    expect(apexY(arcCurve([-5, 0, 0], [5, 0, 0], { lift: 0.5 }))).toBeCloseTo(1.75, 10);
    expect(apexY(arcCurve([-5, 0, 0], [5, 0, 0], { lift: 0 }))).toBeCloseTo(0, 10);
    expect(apexY(arcCurve([-5, 0, 0], [5, 0, 0], { lift: NaN }))).toBeCloseTo(3.5, 10);
  });

  it('accepts {x,z} positions and survives missing ones', () => {
    expect(arcCurve({ x: -6, z: -4 }, { x: 6, z: -5 }).getPoint(1).toArray()).toEqual([6, 0, -5]);
    expect(arcCurve(undefined, null).getPoint(0).toArray()).toEqual([0, 0, 0]);
  });
});

describe('arcThickness', () => {
  it('is linear between MIN_RADIUS and MAX_RADIUS', () => {
    expect(arcThickness(120, 120)).toBeCloseTo(MAX_RADIUS, 10);
    expect(arcThickness(60, 120)).toBeCloseTo((MIN_RADIUS + MAX_RADIUS) / 2, 10);
    expect(arcThickness(96, 120)).toBeCloseTo(MIN_RADIUS + (MAX_RADIUS - MIN_RADIUS) * 0.8, 10);
    expect(arcThickness(96, 120)).toBeLessThan(arcThickness(120, 120));
  });
  it('clamps units above maxUnits', () => {
    expect(arcThickness(500, 120)).toBeCloseTo(MAX_RADIUS, 10);
  });
  it('returns MIN_RADIUS for zero, negative or missing units', () => {
    expect(arcThickness(0, 120)).toBe(MIN_RADIUS);
    expect(arcThickness(-10, 120)).toBe(MIN_RADIUS);
    expect(arcThickness(NaN, 120)).toBe(MIN_RADIUS);
    expect(arcThickness(undefined, 120)).toBe(MIN_RADIUS);
  });
  it('treats 0, negative, NaN or missing maxUnits as "this is the largest leg"', () => {
    for (const max of [0, -5, NaN, undefined, null]) {
      const r = arcThickness(50, max);
      expect(Number.isFinite(r)).toBe(true);
      expect(r).toBeCloseTo(MAX_RADIUS, 10);
    }
  });
});

describe('flowOffset', () => {
  it('stays in [0, 1)', () => {
    for (const t of [0, 0.3, 1, 3.999, 4, 17.2, -0.1, -4, 1e6]) {
      const p = flowOffset(t, 0.25);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
    }
  });
  it('advances with time and is periodic in 1 / speed', () => {
    expect(flowOffset(1, 0.25)).toBeCloseTo(0.25, 10);
    expect(flowOffset(2, 0.25)).toBeCloseTo(0.5, 10);
    expect(flowOffset(1.4, 0.5)).toBeCloseTo(flowOffset(3.4, 0.5), 10);
    expect(flowOffset(4, 0.25)).toBeCloseTo(0, 10);
    expect(flowOffset(-1, 0.25)).toBeCloseTo(0.75, 10);
  });
  it('defaults the speed and treats bad time as 0', () => {
    expect(flowOffset(1)).toBeCloseTo(DEFAULT_FLOW_SPEED, 10);
    expect(flowOffset(1, NaN)).toBeCloseTo(DEFAULT_FLOW_SPEED, 10);
    expect(flowOffset(NaN, 1)).toBe(0);
    expect(flowOffset(undefined)).toBe(0);
  });
});

describe('evidence', () => {
  it('legEvidence has the X-ray shape', () => {
    expect(legEvidence({ from: 'H4', to: 'H1', units: 120, source: 'plan TP-6a6acb7d' })).toEqual({
      kind: 'transferLeg', id: 'H4->H1', value: 120, source: 'plan TP-6a6acb7d',
    });
    expect(legEvidence({ from: 'H3', to: 'H2', units: 96 }).source).toBeNull();
  });
  it('blockedEvidence prefers the policy quote, then the source', () => {
    const move = BLOCKED_MOVE;
    expect(blockedEvidence(move)).toEqual({
      kind: 'blockedMove', id: 'H4->H2', value: 'PG-CC §3.2', source: move.quote,
    });
    expect(blockedEvidence({ from: 'H4', to: 'H2', citation: 'PG-CC §3.2', source: 'page' }).source).toBe('page');
    expect(blockedEvidence({ from: 'H4', to: 'H2' })).toEqual({
      kind: 'blockedMove', id: 'H4->H2', value: null, source: null,
    });
  });
});

describe('planArcs', () => {
  it('builds exactly the four snapshot plan arcs', () => {
    const arcs = planArcs({ legs: snapshot.plan.legs, positions });
    expect(arcs).toEqual([
      { key: 'H4->H1', from: 'H4', to: 'H1', units: 444, fromPos: [9, 0, 5], toPos: [-6, 0, -4] },
      { key: 'H3->H2', from: 'H3', to: 'H2', units: 276, fromPos: [-3, 0, 6], toPos: [6, 0, -5] },
      { key: 'H4->H2', from: 'H4', to: 'H2', units: 60, fromPos: [9, 0, 5], toPos: [6, 0, -5] },
      { key: 'H3->H5', from: 'H3', to: 'H5', units: 24, fromPos: [-3, 0, 6], toPos: positions.H5 },
    ]);
  });
  it('skips legs whose hospitals have no position, and accepts a Map', () => {
    const { H1, ...noH1 } = positions;
    expect(planArcs({ legs: snapshot.plan.legs, positions: noH1 }).map((a) => a.key)).toEqual(['H3->H2', 'H4->H2', 'H3->H5']);
    expect(planArcs({ legs: snapshot.plan.legs, positions: new Map(Object.entries(positions)) })).toHaveLength(4);
    expect(planArcs({ legs: snapshot.plan.legs, positions: {} })).toEqual([]);
  });
  it('handles missing input', () => {
    expect(planArcs()).toEqual([]);
    expect(planArcs({ legs: null, positions })).toEqual([]);
    expect(planArcs({ legs: snapshot.plan.legs })).toEqual([]);
  });
});

describe('blockedArcs', () => {
  // BLOCKED_MOVES is a hypothetical block on H4 → H2. In the seeded plan that route runs by temperature-controlled van
  // (PG-CC §3.2), so these tests drop the van leg where they need the block to be drawn.
  const legsWithoutVan = snapshot.plan.legs.filter((l) => !(l.from === 'H4' && l.to === 'H2'));
  it('builds exactly one H4->H2 arc from a blocked move', () => {
    const arcs = blockedArcs({ blockedMoves: BLOCKED_MOVES, positions, legs: legsWithoutVan });
    expect(arcs).toHaveLength(1);
    expect(arcs[0]).toMatchObject({
      key: 'H4->H2', from: 'H4', to: 'H2', citation: 'PG-CC §3.2', fromPos: [9, 0, 5], toPos: [6, 0, -5],
    });
    expect(arcs[0].quote).toMatch(/2 hours or less/);
  });
  it('never returns a move that is also a plan leg', () => {
    const dup = { from: 'H4', to: 'H1', citation: 'PG-XX §1' };
    const arcs = blockedArcs({
      blockedMoves: [dup, ...BLOCKED_MOVES], positions, legs: legsWithoutVan,
    });
    expect(arcs.map((a) => a.key)).toEqual(['H4->H2']);
    // With the real plan, H4 → H2 is a van leg, so no dashed arc is drawn over it.
    expect(blockedArcs({ blockedMoves: [dup, ...BLOCKED_MOVES], positions, legs: snapshot.plan.legs })).toEqual([]);
  });
  it('skips moves without positions and duplicate moves', () => {
    const { H2, ...noH2 } = positions;
    expect(blockedArcs({ blockedMoves: BLOCKED_MOVES, positions: noH2, legs: [] })).toEqual([]);
    const m = BLOCKED_MOVE;
    expect(blockedArcs({ blockedMoves: [m, m], positions })).toHaveLength(1);
  });
  it('handles missing input', () => {
    expect(blockedArcs()).toEqual([]);
    expect(blockedArcs({ blockedMoves: BLOCKED_MOVES, positions })).toHaveLength(1);
  });
});

describe('labelT / arcLabelTs: arc labels keep clear of hospitals, the depot and each other', () => {
  const az = placeOnArizona(snapshot.network);
  const at = positionsFor(az);
  const nodes = [...az.network.hospitals.map((h) => h.id), az.network.depot.id].map((id) => at.get(id));
  // On-screen clearance from a hospital's footprint: its name above (north) to its ring and badge below (south).
  const clearance = (seen, n) => {
    const dz = seen[2] < n[2] - NODE_NORTH ? n[2] - NODE_NORTH - seen[2] : seen[2] > n[2] + NODE_SOUTH ? seen[2] - n[2] - NODE_SOUTH : 0;
    return Math.hypot(seen[0] - n[0], dz);
  };

  it('without anything to avoid, keeps the preferred point', () => {
    const c = arcCurve([0, 0, 0], [10, 0, 0]);
    expect(labelT(c, [])).toBe(0.65);
    expect(labelT(null, nodes)).toBe(0.65);
  });

  it('moves the label away from a hospital that sits under the preferred point', () => {
    const c = arcCurve([0, 0, 0], [10, 0, 0]);
    const t = labelT(c, [[6.5, 0, 0]]);
    expect(Math.abs(t - 0.65)).toBeGreaterThan(0.1);
  });

  it('measures where the label shows on screen: a raised point shows further north', () => {
    expect(seenAt({ x: 1, y: 0, z: 5 })).toEqual([1, 0, 5]);
    expect(seenAt({ x: 1, y: 2, z: 5 })[2]).toBeCloseTo(5 - 2 * VIEW_COT, 6);
  });

  it('on the Arizona map, every plan label clears every hospital and the depot, and the other labels', () => {
    const arcs = planArcs({ legs: snapshot.plan.legs, positions: at });
    const ts = arcLabelTs(arcs, nodes);
    const seen = arcs.map((a) => seenAt(arcCurve(a.fromPos, a.toPos).getPoint(ts.get(a.key))));
    for (const [i, s] of seen.entries()) {
      for (const n of nodes) expect(clearance(s, n), `${arcs[i].key}`).toBeGreaterThan(1.2);
      for (const [j, o] of seen.entries()) if (j > i) expect(Math.hypot(s[0] - o[0], s[2] - o[2])).toBeGreaterThan(2.5);
    }
  });

  it('is deterministic', () => {
    const arcs = planArcs({ legs: snapshot.plan.legs, positions: at });
    expect([...arcLabelTs(arcs, nodes)]).toEqual([...arcLabelTs(arcs, nodes)]);
  });
});
