// Owner: P1 · 3D map
// The stage: Arizona as a low slab of painted desert relief with a glowing border, faint interstates, and dimmed dots for
// other hospitals in the state (context only: no data behind them). Top face sits at y = 0 so the network stands on it.
import React, { useEffect, useMemo } from 'react';
import { CanvasTexture, Shape, SRGBColorSpace } from 'three';
import { Line } from '@react-three/drei';
import Label from '../scene/Label.jsx';
import { contextDots, highwayPaths, outlinePoints, project } from './arizona.js';
import { regionColor } from './relief.js';

export const TERRAIN_DEPTH = 0.6;
export const TERRAIN_TOP = '#4a3326'; // dusk sandstone
export const TERRAIN_SIDE = '#24170f';
export const BORDER_COLOR = '#f2a65a';
export const HIGHWAY_COLOR = '#94a3b8';
export const CONTEXT_COLOR = '#a8b3c4';

export function terrainShape(points = outlinePoints()) {
  const shape = new Shape();
  points.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
  shape.closePath();
  return shape;
}

// Painted relief for the flat top. The extruded shape's UVs are its own x and -z, so the texture is scaled to them.
function regionTexture(points = outlinePoints(), width = 420) {
  if (typeof document === 'undefined') return null;
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((width * (z1 - z0)) / (x1 - x0));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let j = 0, k = 0; j < canvas.height; j += 1) {
    for (let i = 0; i < canvas.width; i += 1, k += 4) {
      const c = regionColor(x0 + ((x1 - x0) * i) / canvas.width, z0 + ((z1 - z0) * j) / canvas.height);
      image.data.set([c[0] * 255, c[1] * 255, c[2] * 255, 255], k);
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.repeat.set(1 / (x1 - x0), 1 / (z1 - z0));
  texture.offset.set(-x0 / (x1 - x0), z1 / (z1 - z0));
  texture.anisotropy = 4;
  return texture;
}

export default function ArizonaTerrain({ showContext = true, wide = false }) {
  const shape = useMemo(() => terrainShape(), []);
  const border = useMemo(() => {
    const pts = outlinePoints().map(([x, z]) => [x, 0.03, z]);
    return [...pts, pts[0]];
  }, []);
  const highways = useMemo(() => highwayPaths().map((h) => ({ ...h, points: h.points.map(([x, z]) => [x, 0.02, z]) })), []);
  const dots = useMemo(() => contextDots(), []);
  const texture = useMemo(() => regionTexture(), []);
  useEffect(() => () => texture?.dispose(), [texture]);
  const [labelX, labelZ] = project(-110.2, 36.5);

  return (
    <group name="arizona">
      <mesh name="arizona-terrain" rotation={[-Math.PI / 2, 0, 0]} position={[0, -TERRAIN_DEPTH, 0]} raycast={() => null}>
        <extrudeGeometry args={[shape, { depth: TERRAIN_DEPTH, bevelEnabled: false }]} />
        <meshBasicMaterial
          attach="material-0"
          map={texture}
          color={texture ? '#ffffff' : TERRAIN_TOP}
          toneMapped={false}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
        <meshStandardMaterial attach="material-1" color={TERRAIN_SIDE} roughness={1} />
      </mesh>
      <Line name="arizona-border" points={border} color={BORDER_COLOR} lineWidth={2} transparent opacity={0.85} />
      {/* Roads, towns and the state name are unreadable specks in the US view. */}
      <group name="arizona-details" visible={!wide}>
        {highways.map((h) => (
          <Line key={h.name} name={`highway-${h.name}`} points={h.points} color={HIGHWAY_COLOR} lineWidth={1} transparent opacity={0.28} />
        ))}
        {showContext &&
          dots.map((c) => (
            <group key={c.name} name={`context-${c.name}`} position={[c.pos[0], 0, c.pos[1]]}>
              <mesh raycast={() => null}>
                <cylinderGeometry args={[0.22, 0.22, 0.12, 12]} />
                <meshBasicMaterial color={CONTEXT_COLOR} transparent opacity={0.7} />
              </mesh>
              {c.label && <Label text={c.name} position={[0, 0.25, 0]} fontSize={0.6} color={CONTEXT_COLOR} name={`context-label-${c.name}`} />}
            </group>
          ))}
        <Label text="ARIZONA" position={[labelX, 0.2, labelZ]} fontSize={2.4} color="#c9a17c" name="arizona-label" />
      </group>
    </group>
  );
}
