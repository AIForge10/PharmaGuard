// Owner: P1 · 3D map
// A soft coloured pool of light on the ground under a hospital, in its supply colour; red pools breathe.
// The radial gradient is drawn once into a canvas texture at runtime (no image files, nothing fetched).
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, CanvasTexture } from 'three';
import { RING_COLORS, pulseScale } from '../rings/ring-math.js';

let texture;
function glowTexture() {
  if (texture || typeof document === 'undefined') return texture ?? null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  texture = new CanvasTexture(canvas);
  return texture;
}

export const GLOW_SIZE = 5.5;

export default function StatusGlow({ position = [0, 0, 0], status = 'green', size = GLOW_SIZE }) {
  const map = useMemo(() => glowTexture(), []);
  const mesh = useRef();
  const elapsed = useRef(0);
  useFrame((_, delta) => {
    if (!mesh.current || status !== 'red') return;
    elapsed.current += delta;
    mesh.current.scale.setScalar(pulseScale(elapsed.current) * 1.05);
  });
  return (
    <mesh
      ref={mesh}
      name="status-glow"
      userData={{ status }}
      position={[position[0], 0.015, position[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
      raycast={() => null}
    >
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial
        color={RING_COLORS[status] ?? RING_COLORS.green}
        map={map}
        transparent
        opacity={status === 'green' ? 0.35 : 0.6}
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  );
}
