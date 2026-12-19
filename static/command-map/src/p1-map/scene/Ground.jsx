// Owner: P1 · 3D map
// Dark ground plane with a subtle grid under the network. Not clickable.
import React from 'react';

export const GROUND_COLOR = '#0f1a2e';
export const GRID_COLOR_MAJOR = '#1e2b44';
export const GRID_COLOR_MINOR = '#152036';
export const MIN_GROUND_SIZE = 40;

// Square side that covers the network with a margin, rounded up to an even number of grid cells.
export function groundSize(radius) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : 0;
  return Math.max(MIN_GROUND_SIZE, Math.ceil((r * 2 + 16) / 2) * 2);
}

export default function Ground({ radius = 0, center = [0, 0, 0] }) {
  const size = groundSize(radius);
  return (
    <group name="ground" position={[center[0], 0, center[2]]}>
      <mesh name="ground-plane" rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.66, 0]} raycast={() => null}>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color={GROUND_COLOR} roughness={1} metalness={0} />
      </mesh>
      <gridHelper name="ground-grid" position={[0, -0.65, 0]} args={[size, size / 2, GRID_COLOR_MAJOR, GRID_COLOR_MINOR]} raycast={() => null} />
    </group>
  );
}
