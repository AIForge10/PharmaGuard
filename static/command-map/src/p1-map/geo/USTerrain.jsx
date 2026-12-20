// Owner: P1 · 3D map
// The raised-relief US around the network's region: land cut from a height grid, white state borders laid over it,
// and a dark cut edge down to the water (the scene's background). Built at load from relief.js; no images, nothing
// fetched. Light is baked into the colours and the land is split into tiles, so up close only a few are drawn.
// City names and borders keep their size on screen at any zoom; the region's label shows only from afar (`wide`).
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, SRGBColorSpace } from 'three';
import Label from '../scene/Label.jsx';
import { viewScale } from '../scene/ViewScale.jsx';
import { RELIEF_BOX, beyond, drape, heightAt, landColor, landOutlines, onLand, ringPairs, shadeAt, unproject, WATER } from './relief.js';
import { stateBorderSegments, usCityDots, usOutlinePoints } from './usa.js';

export const US_TOP_Y = -0.3; // the flat land around the region: below Arizona's top (0), above the grid (-0.65)
export const EDGE_DEPTH = 9;
export const CELL = 3.5; // scene units per grid cell
export const TILE = 24; // grid cells per tile side
export const EDGE = '#10202a';
export const BORDER = '#dfe6dc';
export const REGION_LABEL = 'Arizona';
const MASK_WIDTH = 2048;

const linear = (c) => new Color().setRGB(...c, SRGBColorSpace).toArray();

function buffer(position, color, uv, index) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('color', new Float32BufferAttribute(color, 3));
  if (uv) g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

// The land as tiles; cells with no land near them are left out.
export function reliefTiles(outlines, cell = CELL) {
  const { x0, z0, x1, z1 } = RELIEF_BOX;
  const nx = Math.ceil((x1 - x0) / cell);
  const nz = Math.ceil((z1 - z0) / cell);
  const at = (i, j) => [x0 + ((x1 - x0) * i) / nx, z0 + ((z1 - z0) * j) / nz];
  const row = nx + 1;
  const land = new Uint8Array(row * (nz + 1));
  const coast = new Uint8Array(land.length); // points a coastline passes next to, so slivers between points survive
  for (const ring of outlines) {
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % ring.length];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cell / 2));
      for (let s = 0; s <= n; s += 1) {
        const i = Math.floor(((a[0] + ((b[0] - a[0]) * s) / n - x0) / (x1 - x0)) * nx);
        const j = Math.floor(((a[1] + ((b[1] - a[1]) * s) / n - z0) / (z1 - z0)) * nz);
        coast[j * row + i] = 1;
      }
    });
  }
  for (let j = 0; j <= nz; j += 1) for (let i = 0; i <= nx; i += 1) land[j * row + i] = onLand(...at(i, j), outlines) ? 1 : 0;

  const tiles = [];
  for (let tj = 0; tj < nz; tj += TILE) {
    for (let ti = 0; ti < nx; ti += TILE) {
      const position = [];
      const color = [];
      const uv = [];
      const index = [];
      const seen = new Map();
      let cut = false;
      const vertex = (i, j) => {
        const key = j * row + i;
        if (!seen.has(key)) {
          seen.set(key, seen.size);
          const [x, z] = at(i, j);
          const h = heightAt(x, z);
          position.push(x, h, z);
          color.push(...linear(landColor(x, z, h, shadeAt(x, z))));
          uv.push(i / nx, 1 - j / nz);
        }
        return seen.get(key);
      };
      for (let j = tj; j < Math.min(nz, tj + TILE); j += 1) {
        for (let i = ti; i < Math.min(nx, ti + TILE); i += 1) {
          const k = j * row + i;
          if (!(land[k] || land[k + 1] || land[k + row] || land[k + row + 1] || coast[k])) continue;
          if (coast[k] || !(land[k] && land[k + 1] && land[k + row] && land[k + row + 1])) cut = true;
          const [a, b, c, d] = [vertex(i, j), vertex(i, j + 1), vertex(i + 1, j), vertex(i + 1, j + 1)];
          index.push(a, b, c, c, b, d);
        }
      }
      if (!index.length) continue;
      const g = buffer(position, color, uv, index);
      g.userData.coast = cut; // only tiles on a coast need the mask
      tiles.push(g);
    }
  }
  return tiles;
}

// The cut edge: a wall from the coast down to the water, fading where the neighbours do.
export function edgeGeometry(outlines) {
  const position = [];
  const color = [];
  const index = [];
  const dark = new Color(EDGE).toArray();
  const water = new Color(WATER).toArray();
  for (const ring of outlines) {
    const pairs = drape(ringPairs(ring), CELL, 0.1);
    for (let i = 0; i < pairs.length; i += 2) {
      const base = position.length / 3;
      for (const [x, , z] of [pairs[i], pairs[i + 1]]) {
        const fade = beyond(...unproject(x, z));
        const c = dark.map((v, k) => v + (water[k] - v) * fade);
        position.push(x, heightAt(x, z), z, x, -EDGE_DEPTH, z);
        color.push(...c, ...c);
      }
      index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  return buffer(position, color, null, index);
}

// Borders as one mesh of thin strips painted on the land: far cheaper than screen-space lines, which cost more than the
// land itself on a slow machine.
// `side` is each corner's offset from the line; the shader scales it, so borders keep their width on screen at any zoom.
export function stripGeometry(segments, width) {
  const position = [];
  const side = [];
  const index = [];
  for (let i = 0; i < segments.length; i += 2) {
    const [[ax, ay, az], [bx, by, bz]] = [segments[i], segments[i + 1]];
    const length = Math.hypot(bx - ax, bz - az);
    if (!length) continue;
    const ux = ((bx - ax) / length) * (width / 2);
    const uz = ((bz - az) / length) * (width / 2);
    const k = position.length / 3;
    // Half a width longer at both ends, so corners close.
    position.push(ax, ay, az, ax, ay, az, bx, by, bz, bx, by, bz);
    side.push(-ux - uz, 0, -uz + ux, -ux + uz, 0, -uz - ux, ux - uz, 0, uz + ux, ux + uz, 0, uz - ux);
    index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('side', new Float32BufferAttribute(side, 3));
  g.setIndex(index);
  return g;
}

function scaleStrips(shader) {
  shader.uniforms.viewScale = viewScale;
  shader.vertexShader = `attribute vec3 side;\nuniform float viewScale;\n${shader.vertexShader}`.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\n  transformed += side * viewScale;',
  );
}

// White where there is land: cuts the grid along the coast far more finely than its cells.
function landMask(outlines) {
  if (typeof document === 'undefined') return null;
  const { x0, z0, x1, z1 } = RELIEF_BOX;
  const canvas = document.createElement('canvas');
  canvas.width = MASK_WIDTH;
  canvas.height = Math.round((MASK_WIDTH * (z1 - z0)) / (x1 - x0));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5; // closes the hairline between two countries
  for (const ring of outlines) {
    ctx.beginPath();
    ring.forEach(([x, z], i) =>
      ctx[i ? 'lineTo' : 'moveTo'](((x - x0) / (x1 - x0)) * canvas.width, ((z - z0) / (z1 - z0)) * canvas.height),
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  return new CanvasTexture(canvas);
}

export default function USTerrain({ wide = false }) {
  const outlines = useMemo(() => landOutlines(), []);
  const tiles = useMemo(() => reliefTiles(outlines), [outlines]);
  const edge = useMemo(() => edgeGeometry(outlines), [outlines]);
  const mask = useMemo(() => landMask(outlines), [outlines]);
  const borders = useMemo(
    () => [
      { name: 'usa-border', geometry: stripGeometry(drape(ringPairs(usOutlinePoints()), 1.75, 0.1), 1.7) },
      { name: 'state-borders', geometry: stripGeometry(drape(stateBorderSegments(), 1.75, 0.1), 1.1) },
    ],
    [],
  );
  const cities = useMemo(() => usCityDots().map((c) => ({ ...c, y: heightAt(...c.pos) })), []);
  const scaled = useRef([]);
  useFrame(() => scaled.current.forEach((g) => g?.scale.setScalar(viewScale.value)));
  useEffect(
    () => () => {
      tiles.forEach((t) => t.dispose());
      edge.dispose();
      borders.forEach((b) => b.geometry.dispose());
      mask?.dispose();
    },
    [tiles, edge, borders, mask],
  );

  return (
    <group name="usa">
      <group position={[0, US_TOP_Y, 0]}>
        {/* Arizona's top is pushed back by 1 for its border line; push this further, or it wins from far away. */}
        {tiles.map((g, i) => (
          <mesh key={i} name="usa-land" geometry={g} raycast={() => null}>
            <meshBasicMaterial vertexColors toneMapped={false} alphaMap={g.userData.coast ? mask : null} alphaTest={g.userData.coast && mask ? 0.5 : 0} polygonOffset polygonOffsetFactor={4} polygonOffsetUnits={4} />
          </mesh>
        ))}
        <mesh name="usa-edge" geometry={edge} raycast={() => null}>
          <meshBasicMaterial vertexColors toneMapped={false} side={DoubleSide} polygonOffset polygonOffsetFactor={4} polygonOffsetUnits={4} />
        </mesh>
        {borders.map((b) => (
          <mesh key={b.name} name={b.name} geometry={b.geometry} raycast={() => null}>
            <meshBasicMaterial color={BORDER} toneMapped={false} side={DoubleSide} onBeforeCompile={scaleStrips} />
          </mesh>
        ))}
      </group>
      <group name="usa-labels">
        {cities.map((c, i) => (
          <group key={c.name} ref={(g) => (scaled.current[i] = g)} name={`us-city-${c.name}`} position={[c.pos[0], c.y, c.pos[1]]}>
            <mesh raycast={() => null}>
              <cylinderGeometry args={[2, 2, 0.8, 16]} />
              <meshBasicMaterial color={BORDER} />
            </mesh>
            <Label text={c.name} position={[0, 9, 0]} fontSize={11} color="#e2e8f0" name={`us-city-label-${c.name}`} />
          </group>
        ))}
        <group visible={wide} ref={(g) => (scaled.current[cities.length] = g)}>
          <Label text={REGION_LABEL} position={[0, 14, 8]} fontSize={15} color="#ffc98a" name="region-label" />
        </group>
      </group>
    </group>
  );
}
