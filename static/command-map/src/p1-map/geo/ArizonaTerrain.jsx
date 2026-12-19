// Owner: P1 · 3D map
// The stage: Arizona as a low slab of dusk-lit desert with a glowing border, faint interstates, and dimmed dots for
// other hospitals in the state (context only: no data behind them). Top face sits at y = 0 so the network stands on it.
import React, { useMemo } from 'react';
import { Shape } from 'three';
import { Line } from '@react-three/drei';
import Label from '../scene/Label.jsx';
import { contextDots, highwayPaths, outlinePoints, project } from './arizona.js';

export const TERRAIN_DEPTH = 0.6;
export const TERRAIN_TOP = '#4a3326'; // dusk sandstone
export const TERRAIN_SIDE = '#24170f';
export const BORDER_COLOR = '#f2a65a';
export const HIGHWAY_COLOR = '#94a3b8';
export const CONTEXT_COLOR = '#64748b';

export function terrainShape(points = outlinePoints()) {
  const shape = new Shape();
  points.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
  shape.closePath();
  return shape;
}

export default function ArizonaTerrain({ showContext = true }) {
  const shape = useMemo(() => terrainShape(), []);
  const border = useMemo(() => {
    const pts = outlinePoints().map(([x, z]) => [x, 0.03, z]);
    return [...pts, pts[0]];
  }, []);
  const highways = useMemo(() => highwayPaths().map((h) => ({ ...h, points: h.points.map(([x, z]) => [x, 0.02, z]) })), []);
  const dots = useMemo(() => contextDots(), []);
  const [labelX, labelZ] = project(-110.2, 36.5);

  return (
    <group name="arizona">
      <mesh name="arizona-terrain" rotation={[-Math.PI / 2, 0, 0]} position={[0, -TERRAIN_DEPTH, 0]} raycast={() => null}>
        <extrudeGeometry args={[shape, { depth: TERRAIN_DEPTH, bevelEnabled: false }]} />
        <meshStandardMaterial
          attach="material-0"
          color={TERRAIN_TOP}
          roughness={0.95}
          emissive="#1a0f08"
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
        <meshStandardMaterial attach="material-1" color={TERRAIN_SIDE} roughness={1} />
      </mesh>
      <Line name="arizona-border" points={border} color={BORDER_COLOR} lineWidth={2} transparent opacity={0.85} />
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
      <Label text="ARIZONA" position={[labelX, 0.2, labelZ]} fontSize={2.4} color="#6b5444" name="arizona-label" />
    </group>
  );
}
