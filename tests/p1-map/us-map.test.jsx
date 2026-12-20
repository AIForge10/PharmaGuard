// Owner: P1 · 3D map
// The US around the demo region: geography joins up, the opening shot and the US view frame it, and there is always a
// way back down to the region.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { EventDispatcher, Vector3 } from 'three';
import { ARIZONA_OUTLINE, outlinePoints, project } from '../../static/command-map/src/p1-map/geo/arizona.js';
import {
  STATE_BORDERS,
  US_CITIES,
  US_OUTLINE,
  stateBorderSegments,
  usCityDots,
  usOutlinePoints,
} from '../../static/command-map/src/p1-map/geo/usa.js';
import {
  PALETTE,
  REGION_FLAT,
  beyond,
  drape,
  heightAt,
  landColor,
  landOutlines,
  noise,
  onLand,
  shadeAt,
  unproject,
} from '../../static/command-map/src/p1-map/geo/relief.js';
import { edgeGeometry, reliefTiles, stripGeometry } from '../../static/command-map/src/p1-map/geo/USTerrain.jsx';
import FlyIn, { FLY_SECONDS, HOLD_SECONDS, zoomProgress } from '../../static/command-map/src/p1-map/fx/FlyIn.jsx';
import CameraFocus, { WIDE_SECONDS, ZOOM_IN_RATIO } from '../../static/command-map/src/p1-map/scene/CameraFocus.jsx';
import { FULL_SIZE_DISTANCE, fogFor, isWide, nearFor, scaleFor } from '../../static/command-map/src/p1-map/scene/ViewScale.jsx';
import { LAND_MIN_DISTANCE, MAP_BOX, MOUNTAIN_CLEARANCE, keepOnMap, minDistanceAt } from '../../static/command-map/src/p1-map/scene/CameraRig.jsx';
import { US_MAX_FIT, usViewFor } from '../../static/command-map/src/p1-map/scene/MapCamera.jsx';
import { createMapStore } from '../../static/command-map/src/store/useMapStore.js';

const home = { position: [0, 20, 30], target: [0, 0, 10] };
const close = (actual, expected) => actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 2));

function inside([x, z], poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

// Distance in degrees from a point to the nearest piece of a polyline.
function distanceTo([px, py], line) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const len2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / len2)) : 0;
    best = Math.min(best, Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay)));
  }
  return best;
}
const ring = (pts) => [...pts, pts[0]];

describe('US geography', () => {
  it('holds the middle of Arizona and every labelled city', () => {
    const poly = usOutlinePoints();
    expect(inside([0, 0], poly)).toBe(true);
    for (const c of usCityDots()) expect(inside(c.pos, poly), c.name).toBe(true);
    expect(US_CITIES.map((c) => c.name)).not.toContain('Phoenix');
  });

  it("shares Arizona's border with Mexico, so the region fits its place exactly", () => {
    const us = US_OUTLINE.map(String);
    for (const p of ARIZONA_OUTLINE.filter(([, lat]) => lat < 32.73)) expect(us).toContain(String(p));
  });

  it('every state border ends on the coast, the national border, Arizona or another state border', () => {
    for (const b of STATE_BORDERS) {
      const others = [ring(US_OUTLINE), ring(ARIZONA_OUTLINE), ...STATE_BORDERS.filter((o) => o !== b).map((o) => o.points)];
      for (const end of [b.points[0], b.points.at(-1)]) {
        expect(Math.min(...others.map((o) => distanceTo(end, o))), `${b.name} at ${end}`).toBeLessThan(0.12);
      }
    }
  });

  it('draws the borders as point pairs', () => {
    const pieces = STATE_BORDERS.reduce((n, b) => n + b.points.length - 1, 0);
    expect(stateBorderSegments()).toHaveLength(pieces * 2);
  });
});

describe('relief', () => {
  it('is flat under and around the network, so no mountain hides a hospital', () => {
    for (let a = 0; a < 7; a += 0.5) expect(heightAt(Math.cos(a) * REGION_FLAT * 0.99, Math.sin(a) * REGION_FLAT * 0.99)).toBe(0);
  });

  it('puts mountains where they are: Colorado Rockies over Kansas, Appalachians over Florida', () => {
    const peak = (lon, lat) => {
      let m = 0;
      for (let i = -1; i <= 1; i += 0.2) for (let j = -1; j <= 1; j += 0.2) m = Math.max(m, heightAt(...project(lon + i, lat + j)));
      return m;
    };
    expect(peak(-105.9, 39.6)).toBeGreaterThan(peak(-98, 38.5) * 3);
    expect(peak(-80.4, 37.6)).toBeGreaterThan(peak(-81.5, 28) * 2);
  });

  it('is the same on every machine, and lit from the north-west', () => {
    expect(noise(3.2, 7.7)).toBe(noise(3.2, 7.7));
    expect(shadeAt(0, 0)).toBeCloseTo(1, 5);
    expect(shadeAt(0, 0, (x) => x)).toBeGreaterThan(1); // faces west
    expect(shadeAt(0, 0, (x) => -x)).toBeLessThan(1); // faces east
  });

  it('never fades the US itself, and fades the neighbours into the water', () => {
    for (const [lon, lat] of US_OUTLINE) expect(beyond(lon, lat), `${lon}, ${lat}`).toBeLessThan(0.02);
    expect(beyond(-100, 55.5)).toBe(1);
    expect(beyond(-100, 19)).toBe(1);
    landColor(...project(-100, 55.5), 0).forEach((v, i) => expect(v).toBeCloseTo(PALETTE.water[i], 5));
    const [lon, lat] = unproject(...project(-90, 40));
    expect(lon).toBeCloseTo(-90, 2);
    expect(lat).toBeCloseTo(40, 2);
  });

  it('leaves the Great Lakes and the oceans as water', () => {
    const rings = landOutlines();
    for (const p of [[-87.2, 43.5], [-82.2, 44.5], [-70, 35], [-90, 27], [-113.5, 29.2]]) expect(onLand(...project(...p), rings), String(p)).toBe(false);
    for (const p of [[-100, 40], [-100, 52], [-103, 24]]) expect(onLand(...project(...p), rings), String(p)).toBe(true);
  });

  it('lays borders on the ground and builds finite geometry', () => {
    const line = drape([project(-109, 39), project(-102, 39)]);
    expect(line.length).toBeGreaterThan(20);
    for (const [x, y, z] of line) expect(y).toBeGreaterThan(heightAt(x, z));
    const rings = landOutlines();
    const geometries = [...reliefTiles(rings, 12), edgeGeometry(rings), stripGeometry(drape(stateBorderSegments()), 1)];
    for (const g of geometries) expect([...g.attributes.position.array, ...(g.attributes.color?.array ?? [])].every(Number.isFinite)).toBe(true);
  });
});

describe('wording', () => {
  it("the map's own files never say demo on screen", async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const src = resolve(process.cwd(), 'src');
    const files = [resolve(src, 'App.jsx'), ...['geo', 'panel', 'scene', 'fx', 'layers'].flatMap((d) => {
      try {
        return readdirSync(resolve(src, 'p1-map', d)).filter((f) => /jsx?$/.test(f)).map((f) => resolve(src, 'p1-map', d, f));
      } catch {
        return [];
      }
    })];
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/\bdemo\b/i);
    }
  });
});

describe('scale', () => {
  it('keeps the region view as it was and scales fog and depth for the US view', () => {
    expect(fogFor(40)).toEqual({ near: 90, far: 220 });
    expect(nearFor(5)).toBe(0.5);
    const us = usViewFor(1.5);
    const d = Math.hypot(...us.position);
    expect(isWide(40)).toBe(false);
    expect(isWide(d)).toBe(true);
    const farthest = Math.max(...usOutlinePoints().map(([x, z]) => Math.hypot(x - us.position[0], us.position[1], z - us.position[2])));
    expect(fogFor(d).near).toBeGreaterThan(farthest * 0.9);
  });

  it('moves back on narrow canvases, up to a limit', () => {
    expect(usViewFor(0.9).fit).toBeGreaterThan(usViewFor(1.5).fit);
    expect(usViewFor(0.1).fit).toBeCloseTo(usViewFor(1.5).fit * US_MAX_FIT, 3);
  });

  it('frames all of Arizona inside the US view', () => {
    const poly = usOutlinePoints();
    expect(Math.min(...outlinePoints().map((p) => p[0]))).toBeGreaterThan(Math.min(...poly.map((p) => p[0])));
  });
});

describe('zooming in anywhere', () => {
  it('gets close around the hospitals and stops further out over land and mountains', () => {
    expect(minDistanceAt(0, 0, 10)).toBe(10);
    const kansas = minDistanceAt(...project(-98, 38.5), 10);
    expect(kansas).toBeGreaterThanOrEqual(LAND_MIN_DISTANCE);
    expect(kansas).toBeLessThan(usViewFor(1.5).fit / 4);
    expect(minDistanceAt(...project(-114.1, 45.6), 10)).toBeGreaterThan(kansas);
  });

  it('never leaves the map or enters a mountain', () => {
    const target = new Vector3(MAP_BOX.x1 + 500, 0, 0);
    const camera = { position: new Vector3(MAP_BOX.x1 + 500, 60, 40) };
    keepOnMap(camera, target);
    expect(target.x).toBeCloseTo(MAP_BOX.x1);
    close(camera.position.toArray(), [MAP_BOX.x1, 60, 40]); // same angle and distance
    const [x, z] = project(-105.9, 39.6);
    const low = { position: new Vector3(x, 1, z) };
    keepOnMap(low, new Vector3(x, 0, z - 20));
    expect(low.position.y).toBeCloseTo(heightAt(x, z) + MOUNTAIN_CLEARANCE);
  });

  it('keeps borders and city names the same size on screen', () => {
    expect(scaleFor(FULL_SIZE_DISTANCE)).toBe(1);
    expect(scaleFor(FULL_SIZE_DISTANCE / 4)).toBe(0.25);
  });

  it('leaving the US view is not a reset: nothing asks the camera to fly home', () => {
    const s = createMapStore();
    s.getState().toggleUsView();
    s.getState().leaveUsView();
    expect(s.getState()).toMatchObject({ usView: false, viewResets: 0 });
  });
});

describe('zoomProgress', () => {
  it('runs 0 to 1, is plain for equal distances and halves the distance evenly', () => {
    expect(zoomProgress(800, 50, 0)).toBe(0);
    expect(zoomProgress(800, 50, 1)).toBe(1);
    expect(zoomProgress(40, 40, 0.3)).toBe(0.3);
    const at = (k) => 800 + (50 - 800) * zoomProgress(800, 50, k);
    expect(at(0.5)).toBeCloseTo(200, 6); // geometric middle of 800 and 50
  });
});

describe('opening shot', () => {
  const us = usViewFor(1.5);
  const shot = (props = {}) => <FlyIn from={us.position} fromTarget={us.target} to={home.position} target={home.target} {...props} />;
  const render = async (props) => {
    let camera;
    const r = await ReactThreeTestRenderer.create(shot(props), { onCreated: (s) => (camera = s.camera) });
    return { r, at: () => camera.position.toArray() };
  };

  it('holds on the US, then lands on the region', async () => {
    const { r, at } = await render();
    await r.advanceFrames(Math.floor(HOLD_SECONDS / 0.1) - 1, 0.1);
    close(at(), us.position);
    await r.advanceFrames(Math.ceil(FLY_SECONDS / 0.1) + 3, 0.1);
    close(at(), home.position);
  });

  it('starts on the region when paused, and stops when the user picks another view', async () => {
    close((await render({ paused: true })).at(), home.position);
    const { r, at } = await render();
    await r.advanceFrames(15, 0.1);
    const stopped = at();
    await r.update(shot({ interrupted: true }));
    await r.advanceFrames(20, 0.1);
    close(at(), stopped);
  });

  it('does not replay when the canvas is resized', async () => {
    const { r, at } = await render();
    await r.advanceFrames(50, 0.1);
    await r.update(shot({ from: usViewFor(0.9).position }));
    await r.advanceFrames(2, 0.1);
    close(at(), home.position);
  });
});

describe('US view', () => {
  it('flies out, and zooming in from it leaves the camera with the user until Reset view', async () => {
    const us = usViewFor(1.5);
    const controls = new EventDispatcher();
    controls.target = new Vector3(...home.target);
    controls.update = () => {};
    const onZoomIn = vi.fn();
    let camera;
    const view = (wide) => <CameraFocus home={home} wide={wide} onZoomIn={onZoomIn} />;
    const r = await ReactThreeTestRenderer.create(view(null), {
      camera: { position: home.position },
      onCreated: (s) => {
        camera = s.camera;
        s.set({ controls });
      },
    });
    const frames = Math.ceil(WIDE_SECONDS / 0.1) + 2;
    await r.update(view(us));
    await r.advanceFrames(3, 0.1);
    controls.dispatchEvent({ type: 'change' });
    expect(onZoomIn).not.toHaveBeenCalled(); // our own flight
    await r.advanceFrames(frames, 0.1);
    close(camera.position.toArray(), us.position);

    const away = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(away, us.fit * ZOOM_IN_RATIO * 0.98);
    controls.dispatchEvent({ type: 'change' });
    expect(onZoomIn).toHaveBeenCalledTimes(1);
    const there = camera.position.toArray();
    await r.update(view(null));
    await r.advanceFrames(frames, 0.1);
    close(camera.position.toArray(), there);
    await r.update(<CameraFocus home={home} wide={null} onZoomIn={onZoomIn} resetKey={1} />);
    await r.advanceFrames(frames, 0.1);
    close(camera.position.toArray(), home.position);
  });

  it('the store leaves the US view on reset, on a second click and when a hospital is picked', () => {
    const s = createMapStore();
    const toggle = () => s.getState().toggleUsView();
    s.getState().focusHospital('H1');
    toggle();
    expect(s.getState()).toMatchObject({ usView: true, focusedHospitalId: null });
    toggle();
    expect(s.getState().usView).toBe(false);
    for (const leave of [() => s.getState().resetView(), () => s.getState().focusHospital('H2'), () => s.getState().toggleHospitalFocus('H3')]) {
      s.setState({ usView: true });
      leave();
      expect(s.getState().usView).toBe(false);
    }
  });
});
