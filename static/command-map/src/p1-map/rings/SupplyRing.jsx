// Owner: P1 · 3D map
// Days-of-supply ring per hospital: a flat track plus a coloured arc (green / amber / red) that pulses when red.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import Html from '../DeferredHtml.jsx';
import { evidenceFor, formatDays, pulseScale, ringVisual } from './ring-math.js';
import './ring.css';

export const RING_WIDTH = 0.28;
export const RING_SEGMENTS = 64;
export const TRACK_COLOR = '#1e293b';
const LABEL_HEIGHT = 0.3; // value sits in front of the ring, below the building's name
const THETA_START = Math.PI / 2; // arc starts at 12 o'clock when seen from above

// The value button inside the <Html> overlay; exported so it can be tested in a plain DOM.
export function RingLabel({ hospitalId, daysOfSupply, status, source, onSelect }) {
  return (
    <button
      type="button"
      className={`pg-ring-value pg-ring-value--${status}`}
      data-testid={`pg-ring-value-${hospitalId}`}
      aria-label={`${hospitalId} days of supply: ${formatDays(daysOfSupply)}`}
      onClick={() => onSelect?.(evidenceFor({ hospitalId, daysOfSupply, source }))}
    >
      {formatDays(daysOfSupply)}
    </button>
  );
}

export default function SupplyRing({
  hospitalId,
  position = [0, 0, 0],
  daysOfSupply,
  safetyStockDays,
  status,
  source,
  onSelect,
  radius = 1.4,
  caption,
}) {
  const visual = useMemo(
    () => ringVisual({ daysOfSupply, safetyStockDays, status }),
    [daysOfSupply, safetyStockDays, status],
  );
  const fillRef = useRef();
  const elapsed = useRef(0);
  const inner = radius - RING_WIDTH / 2;
  const outer = radius + RING_WIDTH / 2;
  const userData = useMemo(
    () => ({ id: hospitalId, status: visual.status, fill: visual.fill }),
    [hospitalId, visual.status, visual.fill],
  );

  // Accumulate frame deltas (not the wall clock) so the pulse is deterministic under advanceFrames.
  useFrame((_, delta) => {
    const mesh = fillRef.current;
    if (!mesh) return;
    if (!visual.pulse) {
      elapsed.current = 0;
      if (mesh.scale.x !== 1) mesh.scale.setScalar(1);
      return;
    }
    elapsed.current += delta;
    mesh.scale.setScalar(pulseScale(elapsed.current));
  });

  return (
    <group position={position} name={`ring-${hospitalId}`}>
      <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <mesh name={`ring-${hospitalId}-track`} userData={{ id: hospitalId }}>
          <ringGeometry args={[inner, outer, RING_SEGMENTS]} />
          <meshBasicMaterial color={TRACK_COLOR} transparent opacity={0.6} side={2} />
        </mesh>
        <mesh
          ref={fillRef}
          name={`ring-${hospitalId}-fill`}
          userData={userData}
          visible={visual.fill > 0}
          position={[0, 0, 0.01]}
        >
          <ringGeometry args={[inner, outer, RING_SEGMENTS, 1, THETA_START, visual.arcRadians]} />
          <meshBasicMaterial color={visual.color} side={2} toneMapped={false} />
        </mesh>
      </group>
      <Html position={[0, LABEL_HEIGHT, radius + 0.7]} center className="pg-ring-label">
        <RingLabel
          hospitalId={hospitalId}
          daysOfSupply={daysOfSupply}
          status={visual.status}
          source={source}
          onSelect={onSelect}
        />
        {caption && <span className={`pg-ring-caption pg-ring-caption--${visual.status}`}>{caption}</span>}
      </Html>
    </group>
  );
}
