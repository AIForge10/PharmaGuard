// Owner: P1 · 3D map
// Arizona stage: projection, placements inside the state, no overlaps, input never mutated, context data sane.
import { describe, expect, it } from 'vitest';
import {
  ARIZONA_OUTLINE,
  CONTEXT_CITIES,
  PLACEMENTS,
  contextDots,
  highwayPaths,
  outlinePoints,
  placeOnArizona,
  project,
} from '../../static/command-map/src/p1-map/geo/arizona.js';
import { ringCaption } from '../../static/command-map/src/p1-map/display.js';
import { easeOutCubic } from '../../static/command-map/src/p1-map/fx/FlyIn.jsx';
import { bannerFacts } from '../../static/command-map/src/p1-map/panel/Overlays.jsx';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';

// Ray casting point-in-polygon on projected scene coordinates.
function inside([x, z], poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

const placed = placeOnArizona(snapshot.network);
const net = placed.network;
const poly = outlinePoints();
const at = (node) => [node.pos.x, node.pos.z];

describe('project', () => {
  it('maps the projection origin to (0, 0), east to +x and north to -z', () => {
    expect(project(-111.9, 34.2)).toEqual([0, 0]);
    expect(project(-110.9, 34.2)[0]).toBeGreaterThan(0);
    expect(project(-111.9, 35.2)[1]).toBeLessThan(0);
  });
});

describe('placeOnArizona', () => {
  it('places all five hospitals and the depot in their cities, inside Arizona', () => {
    const cities = Object.fromEntries([...net.hospitals, net.depot].map((n) => [n.id, n.city]));
    expect(cities).toEqual({ H1: 'Phoenix', H2: 'Casa Grande', H3: 'Prescott', H4: 'Flagstaff', H5: 'Apache Junction', D1: 'Buckeye' });
    for (const n of [...net.hospitals, net.depot]) expect(inside(at(n), poly), n.id).toBe(true);
  });

  it("keeps the depot and its label well clear of Eastbrook's ring (it covered it in Chandler)", () => {
    const h5 = net.hospitals.find((h) => h.id === 'H5');
    expect(Math.hypot(net.depot.pos.x - h5.pos.x, net.depot.pos.z - h5.pos.z)).toBeGreaterThan(8);
    for (const h of net.hospitals) {
      expect(Math.hypot(net.depot.pos.x - h.pos.x, net.depot.pos.z - h.pos.z), h.id).toBeGreaterThan(4);
    }
  });

  it('puts the suppliers outside the state (supply comes from out of state)', () => {
    expect(net.suppliers).toHaveLength(3);
    for (const s of net.suppliers) expect(inside(at(s), poly), s.id).toBe(false);
  });

  it('keeps active nodes far enough apart that rings (radius 1.4) never overlap', () => {
    const hs = net.hospitals;
    for (let i = 0; i < hs.length; i++) {
      for (let j = i + 1; j < hs.length; j++) {
        const d = Math.hypot(hs[i].pos.x - hs[j].pos.x, hs[i].pos.z - hs[j].pos.z);
        expect(d, `${hs[i].id}-${hs[j].id}`).toBeGreaterThan(2.8);
      }
    }
  });

  it('keeps names, ids and stock untouched and never mutates the input', () => {
    const before = JSON.stringify(snapshot.network);
    const again = placeOnArizona(snapshot.network);
    expect(JSON.stringify(snapshot.network)).toBe(before);
    expect(again.network.hospitals.map((h) => [h.id, h.name])).toEqual(snapshot.network.network.hospitals.map((h) => [h.id, h.name]));
    expect(again.inventory).toBe(snapshot.network.inventory);
  });

  it('leaves unknown nodes at their seed position and passes null through', () => {
    const r = placeOnArizona({ network: { hospitals: [{ id: 'H9', name: 'New', pos: { x: 1, z: 2 } }] } });
    expect(r.network.hospitals[0]).toEqual({ id: 'H9', name: 'New', pos: { x: 1, z: 2 } });
    expect(placeOnArizona(null)).toBe(null);
    expect(placeOnArizona({ ok: false })).toEqual({ ok: false });
  });

  it('has a placement for every node in the seed network', () => {
    const ids = [...snapshot.network.network.hospitals, snapshot.network.network.depot, ...snapshot.network.network.suppliers].map((n) => n.id);
    for (const id of ids) expect(PLACEMENTS[id], id).toBeTruthy();
  });
});

describe('context and outline', () => {
  it('outline is a valid ring of at least 20 points spanning the state', () => {
    expect(ARIZONA_OUTLINE.length).toBeGreaterThanOrEqual(20);
    const xs = poly.map((p) => p[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(30);
  });

  it('context cities are unique, inside the state, and not the active network cities', () => {
    const names = CONTEXT_CITIES.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    const active = new Set([...net.hospitals, net.depot].map((n) => n.city));
    for (const c of contextDots()) {
      expect(inside(c.pos, poly), c.name).toBe(true);
      expect(active.has(c.name), c.name).toBe(false);
    }
  });

  it('highways have at least two projected points each', () => {
    for (const h of highwayPaths()) expect(h.points.length, h.name).toBeGreaterThanOrEqual(2);
  });
});

describe('ringCaption', () => {
  it('shows hours left only under 3 days, and "Out of stock" at zero', () => {
    expect(ringCaption({ daysOfSupply: 1.5 })).toBe('36 h left');
    expect(ringCaption({ daysOfSupply: 1.4, stockUnits: 100, dailyUseUnits: 70 })).toBe('34 h left');
    expect(ringCaption({ daysOfSupply: 0.02 })).toBe('1 h left');
    expect(ringCaption({ daysOfSupply: 0, stockedOut: true })).toBe('Out of stock');
    expect(ringCaption({ daysOfSupply: 3 })).toBe(null);
    expect(ringCaption({ daysOfSupply: Infinity })).toBe(null);
  });
});

describe('easeOutCubic', () => {
  it('starts at 0, ends at 1, clamps outside [0, 1] and never overshoots', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
    for (let t = 0; t <= 1; t += 0.05) expect(easeOutCubic(t)).toBeLessThanOrEqual(1);
  });
});

describe('bannerFacts', () => {
  const state = (day) => ({ status: 'ready', day, mode: 'doNothing', network: snapshot.network, supply: snapshot.supply, plan: snapshot.plan, policy: snapshot.policy });
  it('names the drug and counts hospitals at risk today', () => {
    expect(bannerFacts(state(0))).toMatchObject({ drug: 'IV saline 0.9% 1 L', atRisk: 2, out: 0, total: 5, source: null });
  });
  it('counts stock-outs as the slider moves (day 2: two out of stock)', () => {
    expect(bannerFacts(state(2))).toMatchObject({ out: 2, atRisk: 2 });
  });
  it('names the first hospital to run out if nobody acts, in hours, and the plan waiting for approval', () => {
    const f = bannerFacts(state(0));
    expect(f.firstOut).toMatchObject({ name: 'Northside General', hours: 36 });
    expect(f.plan).toEqual({ id: 'TP-59b1babc', transfers: 4, approved: false });
    expect(bannerFacts({ ...state(0), plan: null }).plan).toBeNull();
  });
});
