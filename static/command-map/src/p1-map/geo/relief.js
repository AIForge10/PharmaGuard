// Owner: P1 · 3D map
// The land as a raised-relief model: the lower 48, with southern Canada and northern Mexico fading out around it.
// Mountains follow the real ranges (ridge lines by hand from public geography) with noise for texture, and are drawn
// far taller than life, as relief maps do. Decorative: no elevation data, nothing fetched, no data behind it.
// Pure maths, no three.js, so the rules are unit-tested (tests/p1-map/us-map.test.jsx).
import { project, PROJECTION } from './arizona.js';
import { US_OUTLINE } from './usa.js';
import { MAP_REGIONS } from '../../shared/regions.js';

const from = (start, end) => {
  const i = US_OUTLINE.findIndex((p) => String(p) === String(start));
  const j = US_OUTLINE.findIndex((p) => String(p) === String(end));
  return US_OUTLINE.slice(i, j + 1);
};

// Canada north of the border and the Great Lakes, cut off at 56 N; Mexico with Baja, cut off at 18 N.
export const CANADA = Object.freeze([
  [-122.76, 49.0], [-123.3, 49.3], [-124.8, 50.0], [-127.5, 51.0], [-130.0, 54.5], [-130.0, 56.0], [-61.0, 56.0],
  [-57.5, 52.0], [-60.0, 50.2], [-66.5, 50.2], [-69.5, 48.2], [-71.0, 46.95], [-69.6, 47.6], [-67.0, 49.1],
  [-64.4, 48.8], [-65.0, 47.1], [-64.0, 46.1], [-61.0, 46.9], [-60.0, 46.0], [-64.0, 44.5], [-66.0, 43.6],
  [-65.2, 45.2], [-67.0, 44.8],
  ...from([-75.0, 45.0], [-67.8, 45.7]).reverse(),
  [-76.3, 44.3], [-77.5, 43.95], [-79.4, 43.65], [-79.75, 43.25], [-79.05, 43.2], [-79.0, 42.88], [-80.3, 42.75],
  [-81.5, 42.6], [-82.6, 42.0], [-83.0, 42.2], [-82.4, 42.95], [-81.7, 43.3], [-81.4, 45.0], [-80.0, 44.6],
  [-80.7, 45.9], [-82.5, 46.15], [-84.2, 46.5], [-84.7, 47.4], [-86.0, 48.7], [-88.3, 48.6],
  ...from([-110.0, 49.0], [-89.6, 48.0]).reverse(),
]);
export const MEXICO = Object.freeze([
  ...from([-97.2, 25.95], [-117.13, 32.53]),
  [-115.8, 30.3], [-114.8, 27.7], [-112.3, 26.0], [-112.1, 24.7], [-110.2, 22.9], [-109.5, 23.3], [-111.3, 26.0],
  [-112.8, 28.3], [-114.7, 30.6], [-114.75, 31.7], [-113.1, 31.2], [-112.7, 30.0], [-111.0, 27.9], [-109.3, 26.5],
  [-107.5, 24.5], [-105.5, 22.5], [-105.5, 20.3], [-103.0, 18.0], [-96.0, 18.0], [-96.0, 19.5], [-97.6, 22.3],
  [-97.7, 24.0],
]);

// Ridge lines (lon, lat), half-width in degrees, height in scene units.
export const RANGES = Object.freeze([
  { name: 'Cascades', width: 0.9, height: 13, line: [[-121.5, 49.2], [-121.8, 46.8], [-121.8, 45.3], [-122.1, 43.0], [-122.2, 41.2]] },
  { name: 'Sierra Nevada', width: 0.85, height: 16, line: [[-121.0, 40.2], [-119.5, 37.9], [-118.3, 36.4], [-118.4, 35.2]] },
  { name: 'Coast Ranges', width: 0.6, height: 5, line: [[-123.5, 47.8], [-123.5, 44.0], [-123.2, 40.5], [-121.2, 36.3], [-118.2, 34.4]] },
  { name: 'Northern Rockies', width: 1.5, height: 13, line: [[-117.5, 51.5], [-115.5, 49.0], [-114.4, 47.4], [-114.1, 45.6], [-113.5, 44.2]] },
  { name: 'Yellowstone and Wind River', width: 1.2, height: 15, line: [[-113.5, 44.2], [-110.3, 44.6], [-109.4, 43.0]] },
  { name: 'Bighorns', width: 0.6, height: 9, line: [[-107.4, 45.0], [-107.0, 43.9]] },
  { name: 'Wasatch', width: 0.8, height: 11, line: [[-111.6, 42.0], [-111.4, 39.9], [-112.2, 38.3]] },
  { name: 'Southern Rockies', width: 1.35, height: 19, line: [[-106.6, 41.4], [-105.9, 39.6], [-106.6, 38.2], [-105.5, 36.6], [-105.7, 35.6]] },
  { name: 'San Juans', width: 0.9, height: 14, line: [[-108.0, 37.8], [-106.8, 37.7]] },
  { name: 'Basin ranges west', width: 0.4, height: 6, line: [[-117.4, 41.2], [-117.2, 39.0]] },
  { name: 'Basin ranges east', width: 0.4, height: 6, line: [[-115.4, 41.2], [-115.2, 38.8]] },
  { name: 'Black Hills', width: 0.6, height: 6, line: [[-103.8, 44.3], [-103.7, 43.8]] },
  { name: 'Trans-Pecos', width: 0.7, height: 7, line: [[-105.0, 31.9], [-103.6, 30.2]] },
  { name: 'Ozarks', width: 1.3, height: 4.5, line: [[-94.0, 35.6], [-91.8, 36.9]] },
  { name: 'Appalachians', width: 1.1, height: 9, line: [[-84.4, 34.7], [-82.4, 35.8], [-80.4, 37.6], [-79.0, 39.0], [-77.2, 40.6], [-75.2, 41.8]] },
  { name: 'Adirondacks', width: 0.8, height: 7, line: [[-74.3, 44.2], [-73.9, 43.7]] },
  { name: 'New England', width: 0.7, height: 7, line: [[-72.9, 43.0], [-71.5, 44.2], [-69.2, 45.8]] },
  { name: 'Canadian Rockies and Coast', width: 1.6, height: 14, line: [[-127.0, 54.5], [-123.0, 50.6]] },
  { name: 'Sierra Madre Occidental', width: 1.5, height: 14, line: [[-108.6, 30.0], [-107.0, 26.5], [-104.5, 22.0]] },
  { name: 'Sierra Madre Oriental', width: 1.0, height: 11, line: [[-101.8, 27.0], [-100.2, 24.5], [-98.8, 20.5]] },
  { name: 'Baja', width: 0.5, height: 7, line: [[-116.0, 32.2], [-115.0, 30.5], [-112.8, 27.2]] },
]);

// Deterministic value noise, 0..1: the same map on every machine and in every screenshot.
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (t) => t * t * (3 - 2 * t);
export function noise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const top = hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u;
  const low = hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u;
  return top * (1 - v) + low * v;
}
const ridged = (x, y) => 1 - Math.abs(2 * noise(x, y) - 1);
const smoothstep = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));

const COS = Math.cos((PROJECTION.lat0 * Math.PI) / 180);
export const unproject = (x, z) => [x / (COS * PROJECTION.scale) + PROJECTION.lon0, PROJECTION.lat0 - z / PROJECTION.scale];

function segmentDistance(px, py, [ax, ay], [bx, by]) {
  const dx = (bx - ax) * COS;
  const dy = by - ay;
  const qx = (px - ax) * COS;
  const qy = py - ay;
  const t = Math.min(1, Math.max(0, (qx * dx + qy * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(qx - t * dx, qy - t * dy);
}

// Flat within REGION_FLAT units of the network, so no mountain ever stands between the camera and a hospital.
export const REGION_FLAT = 60;
export const REGION_FULL = 130;
// The other transfer regions are smaller (their hospitals sit within ~27 units of the centre), so their flat is too.
export const OTHER_REGION_FLAT = 40;
export const OTHER_REGION_FULL = 80;
export const FLAT_SPOTS = Object.freeze(
  MAP_REGIONS.filter((r) => r.center).map((r) => {
    const [x, z] = project(...r.center);
    return Object.freeze({ id: r.id, x, z });
  }),
);

// 0 on a region's flat ground, rising to 1 where the relief is at full height.
function relief(x, z) {
  let near = smoothstep(REGION_FLAT, REGION_FULL, Math.hypot(x, z));
  for (const s of FLAT_SPOTS) {
    if (near === 0) break;
    near = Math.min(near, smoothstep(OTHER_REGION_FLAT, OTHER_REGION_FULL, Math.hypot(x - s.x, z - s.z)));
  }
  return near;
}

export const EXAGGERATION = 1.35;

// 0 in the US, rising to 1 where the neighbouring countries have faded into the water.
export function beyond(lon, lat) {
  const north = smoothstep(50, 55, lat);
  const east = lat > 43 ? smoothstep(-67, -61.5, lon) : 0;
  const south = lon < -90 ? 1 - smoothstep(19.5, 25.9, lat) : 0;
  return Math.max(north, east, south);
}

export function heightAt(x, z) {
  const near = relief(x, z);
  if (near === 0) return 0;
  const [lon, lat] = unproject(x, z);
  let mountains = 0;
  for (const r of RANGES) {
    const reach = r.width * 2.2;
    let d = Infinity;
    for (let i = 1; i < r.line.length; i += 1) d = Math.min(d, segmentDistance(lon, lat, r.line[i - 1], r.line[i]));
    if (d < reach) mountains = Math.max(mountains, r.height * Math.exp(-((d / r.width) ** 2) * 1.6));
  }
  const crag = 0.3 + 0.55 * ridged(lon * 1.5, lat * 1.5) + 0.4 * ridged(lon * 3.7 + 9, lat * 3.7) + 0.15 * ridged(lon * 8, lat * 8);
  const hills = 3 * noise(lon * 0.9, lat * 0.9) * noise(lon * 2.6, lat * 2.6) + 0.6 * ridged(lon * 5, lat * 5);
  return near * (1 - beyond(lon, lat)) * (EXAGGERATION * mountains * crag + hills);
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const WATER = '#1d4d61';
export const PALETTE = Object.freeze({
  forest: rgb('#3c5a1e'),
  meadow: rgb('#6b7f33'),
  dry: rgb('#8f8148'),
  scrub: rgb('#6f7038'),
  rock: rgb('#7a6140'),
  snow: rgb('#eef1ee'),
  water: rgb(WATER),
});

// Low sun from the north-west, as relief maps are lit; 1 on flat ground. Baked in, so the land needs no lights.
const SUN = [-0.62, 0.5, -0.6];
const slope = 1.2;
export function shadeAt(x, z, height = heightAt) {
  const dx = (height(x + slope, z) - height(x - slope, z)) / (2 * slope);
  const dz = (height(x, z + slope) - height(x, z - slope)) / (2 * slope);
  const dot = (-dx * SUN[0] + SUN[1] - dz * SUN[2]) / Math.hypot(dx, 1, dz);
  return 0.38 + 0.62 * (Math.max(0, dot) / SUN[1]);
}

// Mossy green in the east and the Pacific north-west, dry in between; rock then snow with height. sRGB, 0..1.
export function landColor(x, z, h, shade = 1) {
  const [lon, lat] = unproject(x, z);
  const patch = 0.55 * noise(lon * 0.8 + 40, lat * 0.8) + 0.3 * noise(lon * 3.1, lat * 3.1) + 0.15 * noise(lon * 9, lat * 9);
  const humid = Math.max(smoothstep(-104, -94, lon), (1 - smoothstep(-122.8, -119.5, lon)) * smoothstep(35, 41, lat));
  const t = smoothstep(0.25, 0.75, patch);
  let c = mix(mix(PALETTE.dry, PALETTE.scrub, t), mix(PALETTE.meadow, PALETTE.forest, t), humid);
  c = mix(c, PALETTE.rock, smoothstep(6, 13, h + patch * 3));
  c = mix(c, PALETTE.snow, smoothstep(17, 23, h + patch * 4));
  const lit = c.map((v, i) => Math.min(1, v * (shade + (shade < 1 ? (1 - shade) * [0, 0.05, 0.16][i] : 0)))); // cool shadows
  return mix(lit, PALETTE.water, beyond(lon, lat));
}

// Even-odd test against every country's outline.
export function onLand(x, z, rings) {
  return rings.some((ring) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [xi, zi] = ring[i];
      const [xj, zj] = ring[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
    }
    return hit;
  });
}

const corners = [project(-131, 56.5), project(-57, 17.5)];
export const RELIEF_BOX = Object.freeze({ x0: corners[0][0], z0: corners[0][1], x1: corners[1][0], z1: corners[1][1] });
export const landOutlines = () => [US_OUTLINE, CANADA, MEXICO].map((ring) => ring.map(([lon, lat]) => project(lon, lat)));

// Lines laid over the relief: long pieces are cut up so they follow the ground instead of tunnelling through it.
export const BORDER_LIFT = 0.6;
export function drape(pairs, step = 3.5, tolerance = 0.45) {
  const out = [];
  for (let i = 0; i < pairs.length; i += 2) {
    const [a, b] = [pairs[i], pairs[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    const at = (k) => {
      const x = a[0] + ((b[0] - a[0]) * k) / n;
      const z = a[1] + ((b[1] - a[1]) * k) / n;
      const h = heightAt(x, z);
      return [x, h + Math.min(BORDER_LIFT, 0.05 + h), z];
    };
    // Over flat ground one long piece does; a new one starts only where the ground leaves the straight line.
    let start = at(0);
    let prev = start;
    let run = [];
    for (let k = 1; k <= n; k += 1) {
      const next = at(k);
      const bent = run.some((q, m) => Math.abs(start[1] + ((next[1] - start[1]) * (m + 1)) / (run.length + 1) - q[1]) > tolerance);
      if (bent) {
        out.push(start, prev);
        start = prev;
        run = [];
      }
      run.push(next);
      prev = next;
    }
    out.push(start, prev);
  }
  return out;
}
export const ringPairs = (ring) => ring.flatMap((p, i) => [p, ring[(i + 1) % ring.length]]);

// Arizona's top stays flat for the hospitals to stand on, so its relief is painted: warm desert, pine on the high
// Mogollon Rim. Kept darker than the land around it, for the white labels and the red, amber and green rings.
const REGION = { low: rgb('#47301f'), high: rgb('#553e27'), pine: rgb('#333b20') };
const rimAt = (lon, lat) => Math.exp(-((segmentDistance(lon, lat, [-112.6, 35.2], [-109.3, 33.7]) / 0.65) ** 2));
const paintedHeight = (x, z) => {
  const [lon, lat] = unproject(x, z);
  const rough = 0.5 + rimAt(lon, lat);
  return rough * (2.6 * ridged(lon * 1.7, lat * 1.7) + 1.3 * ridged(lon * 4.3 + 5, lat * 4.3) + 0.5 * ridged(lon * 10, lat * 10));
};
export function regionColor(x, z) {
  const [lon, lat] = unproject(x, z);
  const c = mix(mix(REGION.low, REGION.high, noise(lon * 2, lat * 2)), REGION.pine, 0.8 * rimAt(lon, lat));
  const shade = Math.min(1.25, 0.35 + 0.65 * shadeAt(x, z, paintedHeight)); // gentle, so it stays behind the labels
  return c.map((v) => Math.min(1, v * shade));
}
