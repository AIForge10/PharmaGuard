// Owner: P1 · 3D map
// The central pharmacy depot: a squat hexagonal prism with its name above.
import React from 'react';
import Label from './Label.jsx';

export const DEPOT_COLOR = '#1e3a5f';
export const DEPOT_HEIGHT = 0.9;

export default function DepotNode({ depot, position, emissiveIntensity = 0.15 }) {
  return (
    <group name={`depot-${depot.id}`} position={position} userData={{ id: depot.id, kind: 'depot', name: depot.name }}>
      <mesh name="body" position={[0, DEPOT_HEIGHT / 2, 0]}>
        <cylinderGeometry args={[1.3, 1.4, DEPOT_HEIGHT, 6]} />
        <meshStandardMaterial
          color={DEPOT_COLOR}
          emissive="#2dd4bf"
          emissiveIntensity={emissiveIntensity}
          roughness={0.6}
          flatShading
        />
      </mesh>
      <Label text={depot.name} position={[0, DEPOT_HEIGHT + 0.5, 0]} fontSize={0.5} />
    </group>
  );
}
