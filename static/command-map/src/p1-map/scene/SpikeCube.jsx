// Owner: P1 · 3D map
// Phase 0 go/no-go probe: one rotating cube. If it renders smoothly inside jira:globalPage, the 3D path is confirmed.
// Delete once NetworkScene lands.
import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';

export const SPIKE_SPEED = 0.6; // radians per second

export default function SpikeCube() {
  const mesh = useRef();
  useFrame((_, delta) => {
    mesh.current.rotation.x += delta * SPIKE_SPEED;
    mesh.current.rotation.y += delta * SPIKE_SPEED;
  });
  return (
    <mesh ref={mesh} name="spike-cube">
      <boxGeometry args={[1.4, 1.4, 1.4]} />
      <meshStandardMaterial color="#2dd4bf" emissive="#0f766e" emissiveIntensity={0.4} />
    </mesh>
  );
}
