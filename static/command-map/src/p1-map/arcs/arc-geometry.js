// Owner: P1 · 3D map
// Pure helpers for transfer arcs: curve shape, tube thickness, flow phase, X-ray evidence and plan/blocked arc lists.
import * as THREE from 'three';

export const ARC_HEIGHT_RATIO = 0.35; // apex height as a share of the ground distance
export const MIN_ARC_HEIGHT = 1.5; // short hops still lift clear of the hospital markers
export const MAX_ARC_HEIGHT = 6; // long hops stay inside the camera frame
export const MIN_RADIUS = 0.06; // tube radius for the smallest leg
export const MAX_RADIUS = 0.22; // tube radius for the largest leg
export const DEFAULT_FLOW_SPEED = 0.25; // particle laps per second

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Accepts [x, y, z], [x, z] or { x, y?, z }; returns [x, y, z] or null when unusable.
export function toVec3(p) {
  if (Array.isArray(p)) {
    const v = p.length === 2 ? [p[0], 0, p[1]] : p.slice(0, 3);
    return v.length === 3 && v.every(isNum) ? v : null;
  }
  if (p && typeof p === 'object') {
    const v = [p.x, p.y ?? 0, p.z];
    return v.every(isNum) ? v : null;
  }
  return null;
}

function positionOf(positions, id) {
  if (!positions || id == null) return null;
  const raw = typeof positions.get === 'function' ? positions.get(id) : positions[id];
  return toVec3(raw);
}

// Height of the arc apex above the endpoints' midpoint, for a given ground distance.
export function arcHeight(distance) {
  const d = isNum(distance) ? Math.max(0, distance) : 0;
  return clamp(ARC_HEIGHT_RATIO * d, MIN_ARC_HEIGHT, MAX_ARC_HEIGHT);
}

// Quadratic Bezier from `from` to `to`. The visible apex (t = 0.5) sits arcHeight(distance) × lift above the
// midpoint, so the control point is placed at twice that height (B(0.5) = P0/4 + C/2 + P1/4).
export function arcCurve(from, to, { lift = 1 } = {}) {
  const a = new THREE.Vector3(...(toVec3(from) ?? [0, 0, 0]));
  const b = new THREE.Vector3(...(toVec3(to) ?? [0, 0, 0]));
  const scale = isNum(lift) ? Math.max(0, lift) : 1;
  const apex = arcHeight(a.distanceTo(b)) * scale;
  const control = a.clone().add(b).multiplyScalar(0.5);
  control.y += 2 * apex;
  return new THREE.QuadraticBezierCurve3(a, control, b);
}

// Tube radius, linear in units / maxUnits. Missing or non-positive maxUnits means "this leg is the largest".
export function arcThickness(units, maxUnits) {
  if (!isNum(units) || units <= 0) return MIN_RADIUS;
  const ratio = isNum(maxUnits) && maxUnits > 0 ? clamp(units / maxUnits, 0, 1) : 1;
  return MIN_RADIUS + (MAX_RADIUS - MIN_RADIUS) * ratio;
}

// Phase in [0, 1) for dashes or particles; one lap every 1 / speed seconds.
export function flowOffset(timeSeconds, speed = DEFAULT_FLOW_SPEED) {
  const v = (isNum(timeSeconds) ? timeSeconds : 0) * (isNum(speed) ? speed : DEFAULT_FLOW_SPEED);
  const phase = ((v % 1) + 1) % 1;
  return phase >= 1 ? 0 : phase; // guards -1e-17 rounding up to 1
}

const legId = (m) => `${m?.from}->${m?.to}`;

export function legEvidence(leg) {
  return { kind: 'transferLeg', id: legId(leg), value: leg?.units ?? null, source: leg?.source ?? null };
}

// X-ray evidence for a route policy allows only with another vehicle.
export function vehicleEvidence(rule) {
  return {
    kind: 'vehicleRule',
    id: legId(rule),
    value: rule?.citation ?? null,
    source: rule?.quote ?? rule?.source ?? null,
  };
}

// Where along an arc its "N units" label goes. Labels float above the arc, and the camera looks north and down at
// about 49°, so a point at height y shows on screen where the ground point y·cot(49°) further north would: `seenAt`.
// A hospital (or the depot) covers the screen from its name above the building (north) to its ring and day badge
// (south), so it is a north-south segment. The label goes to the point in [from, to] whose seen position is farthest
// from every such segment and from the labels already placed; ties keep the point nearest `prefer`. Deterministic.
export const VIEW_COT = 1 / Math.tan(0.85);
export const NODE_NORTH = 2.6; // name label above the building, as seen on screen
export const NODE_SOUTH = 2.3; // ring (radius 1.4) and the day badge below it
export const seenAt = (p) => [p.x, 0, p.z - p.y * VIEW_COT];

function clearanceTo([x, , z], node) {
  const dz = z < node[2] - NODE_NORTH ? node[2] - NODE_NORTH - z : z > node[2] + NODE_SOUTH ? z - node[2] - NODE_SOUTH : 0;
  return Math.hypot(x - node[0], dz);
}

export function labelT(curve, avoid = [], { from = 0.2, to = 0.85, steps = 26, prefer = 0.65, labels = [] } = {}) {
  const nodes = [...avoid].filter((p) => Array.isArray(p) && p.length >= 3);
  if (!curve || (nodes.length === 0 && labels.length === 0)) return prefer;
  let best = prefer;
  let bestScore = -Infinity;
  for (let i = 0; i <= steps; i += 1) {
    const t = from + ((to - from) * i) / steps;
    const seen = seenAt(curve.getPoint(t));
    const clearance = Math.min(
      ...nodes.map((n) => clearanceTo(seen, n)),
      ...labels.map((l) => Math.hypot(seen[0] - l[0], seen[2] - l[2]) / 1.5), // a label is wider than it is tall
    );
    const score = Math.round(clearance * 100) / 100;
    if (score > bestScore || (score === bestScore && Math.abs(t - prefer) < Math.abs(best - prefer))) {
      best = t;
      bestScore = score;
    }
  }
  return Math.round(best * 1000) / 1000;
}

// Label positions for all plan arcs, placed one after another so later labels also avoid earlier ones.
export function arcLabelTs(arcs = [], nodes = []) {
  const placed = [];
  const out = new Map();
  for (const a of arcs) {
    const curve = arcCurve(a.fromPos, a.toPos);
    const t = labelT(curve, nodes, { labels: placed });
    out.set(a.key, t);
    placed.push(seenAt(curve.getPoint(t)));
  }
  return out;
}

export function blockedEvidence(move) {
  return {
    kind: 'blockedMove',
    id: legId(move),
    value: move?.citation ?? null,
    source: move?.quote ?? move?.source ?? null,
  };
}

// One arc per plan leg whose two hospitals both have a position on the map.
export function planArcs({ legs, positions } = {}) {
  if (!Array.isArray(legs)) return [];
  return legs.flatMap((leg) => {
    const fromPos = positionOf(positions, leg?.from);
    const toPos = positionOf(positions, leg?.to);
    if (!fromPos || !toPos) return [];
    return [{ key: legId(leg), from: leg.from, to: leg.to, units: leg.units, fromPos, toPos }];
  });
}

// Blocked moves with positions. A move that is also a plan leg is dropped: the map must never show a planned
// transfer as blocked (or vice versa) even if upstream data disagrees.
export function blockedArcs({ blockedMoves, positions, legs } = {}) {
  if (!Array.isArray(blockedMoves)) return [];
  const planned = new Set((Array.isArray(legs) ? legs : []).map(legId));
  const seen = new Set();
  return blockedMoves.flatMap((move) => {
    const key = legId(move);
    if (planned.has(key) || seen.has(key)) return [];
    const fromPos = positionOf(positions, move?.from);
    const toPos = positionOf(positions, move?.to);
    if (!fromPos || !toPos) return [];
    seen.add(key);
    return [{
      key,
      from: move.from,
      to: move.to,
      citation: move.citation,
      reason: move.reason,
      quote: move.quote,
      source: move.source,
      fromPos,
      toPos,
    }];
  });
}
