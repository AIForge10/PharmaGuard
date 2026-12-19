// Owner: P1 · 3D map
// Pure layout helpers for the network scene: node positions, framing bounds, camera limits, building sizes, glow.
// No React or three.js here so every rule is unit-tested (tests/p1-map/layout.test.js).

// Smallest gap (world units) between an auto-placed node and any other node.
export const MIN_NODE_DISTANCE = 3;
// Candidate angles tried per ring when auto-placing a node without pos.
export const AUTO_ANGLE_STEPS = 24;

// The store keeps the whole p4.network response ({ ok, network: {...}, inventory }); callers may also pass the
// inner network object. Returns the inner object, or null.
export function unwrapNetwork(input) {
  if (!input || typeof input !== 'object') return null;
  const inner = input.network;
  if (inner && typeof inner === 'object' && (inner.hospitals || inner.depot || inner.suppliers)) return inner;
  return input;
}

const listOf = (value) => (Array.isArray(value) ? value.filter((n) => n && n.id != null) : []);

// Every node in draw order: hospitals, then the depot, then suppliers.
export function nodesOf(network) {
  const net = unwrapNetwork(network);
  if (!net) return [];
  const depot = net.depot && net.depot.id != null ? [{ ...net.depot, kind: 'depot' }] : [];
  return [
    ...listOf(net.hospitals).map((h) => ({ ...h, kind: 'hospital' })),
    ...depot,
    ...listOf(net.suppliers).map((s) => ({ ...s, kind: 'supplier' })),
  ];
}

const hasPos = (node) => Number.isFinite(node?.pos?.x) && Number.isFinite(node?.pos?.z);
const dist2d = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const round = (n) => Math.round(n * 1e6) / 1e6;

// Map id → [x, 0, z]. Nodes with pos use it (times scale). Nodes without pos go, sorted by id, onto a ring outside
// every placed node, at the first angle that keeps MIN_NODE_DISTANCE from all others; deterministic for equal input.
export function positionsFor(network, { scale = 1 } = {}) {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const positions = new Map();
  const nodes = nodesOf(network);
  const missing = [];
  for (const node of nodes) {
    if (positions.has(node.id)) continue;
    if (hasPos(node)) positions.set(node.id, [node.pos.x * s, 0, node.pos.z * s]);
    else missing.push(node);
  }
  if (!missing.length) return positions;

  missing.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const placedRadius = Math.max(0, ...[...positions.values()].map((p) => Math.hypot(p[0], p[2])));
  let radius = placedRadius + MIN_NODE_DISTANCE;
  for (const node of missing) {
    if (positions.has(node.id)) continue;
    let spot = null;
    while (!spot) {
      for (let k = 0; k < AUTO_ANGLE_STEPS && !spot; k += 1) {
        const angle = (k / AUTO_ANGLE_STEPS) * Math.PI * 2;
        const candidate = [round(radius * Math.cos(angle)), 0, round(radius * Math.sin(angle))];
        const clear = [...positions.values()].every((p) => dist2d(p, candidate) >= MIN_NODE_DISTANCE);
        if (clear) spot = candidate;
      }
      if (!spot) radius += MIN_NODE_DISTANCE;
    }
    positions.set(node.id, spot);
  }
  return positions;
}

// Framing circle on the ground: centre of the x/z bounding box and the farthest node from it.
export function boundsFor(positions) {
  const points = positions instanceof Map ? [...positions.values()] : Array.isArray(positions) ? positions : [];
  const valid = points.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[2]));
  if (!valid.length) return { center: [0, 0, 0], radius: 0 };
  const xs = valid.map((p) => p[0]);
  const zs = valid.map((p) => p[2]);
  const center = [(Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2];
  const radius = Math.max(...valid.map((p) => dist2d(p, center)));
  return { center, radius };
}

export const CAMERA_MIN_DISTANCE = 6;
export const CAMERA_MAX_DISTANCE = 30;
export const CAMERA_MAX_POLAR = Math.PI / 2 - 0.12; // never level with or below the ground

// OrbitControls limits and a starting camera position that frames the whole network from above at an angle.
export function cameraLimitsFor(bounds) {
  const radius = Number.isFinite(bounds?.radius) && bounds.radius > 0 ? bounds.radius : 0;
  const center = Array.isArray(bounds?.center) ? bounds.center : [0, 0, 0];
  const fit = Math.max(radius * 1.9, CAMERA_MIN_DISTANCE * 2);
  const minDistance = Math.max(CAMERA_MIN_DISTANCE, radius * 0.4);
  const maxDistance = Math.max(CAMERA_MAX_DISTANCE, radius * 3.5);
  const elevation = 0.85; // ~49° above the horizon
  return {
    target: [center[0], 0, center[2]],
    position: [center[0], round(fit * Math.sin(elevation)), round(center[2] + fit * Math.cos(elevation))],
    minDistance,
    maxDistance,
    minPolarAngle: 0.1,
    maxPolarAngle: CAMERA_MAX_POLAR,
  };
}

export const MIN_BUILDING_HEIGHT = 1;
export const MAX_BUILDING_HEIGHT = 3.5;
export const DEFAULT_BUILDING_HEIGHT = 1.6;

// Hospital height grows with beds (1 unit per 200 beds over a 1-unit base), clamped; unknown beds → default.
export function buildingHeight(beds) {
  if (!Number.isFinite(beds) || beds <= 0) return DEFAULT_BUILDING_HEIGHT;
  return Math.min(MAX_BUILDING_HEIGHT, Math.max(MIN_BUILDING_HEIGHT, 1 + beds / 200));
}

export const EMISSIVE = { base: 0.08, highlighted: 0.55, focused: 0.9 };

// Emissive intensity for a node: focus beats highlight beats nothing.
export function emissiveFor(id, { focusedHospitalId, highlights } = {}) {
  if (id != null && id === focusedHospitalId) return EMISSIVE.focused;
  if (id != null && Array.isArray(highlights) && highlights.includes(id)) return EMISSIVE.highlighted;
  return EMISSIVE.base;
}
