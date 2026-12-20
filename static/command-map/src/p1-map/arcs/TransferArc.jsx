// Owner: P1 · 3D map
// One plan leg as a teal tube arc with glowing particles flowing donor -> recipient; click opens the X-ray.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import Html from '../DeferredHtml.jsx';
import { arcCurve, arcThickness, flowOffset, legEvidence, DEFAULT_FLOW_SPEED } from './arc-geometry.js';
import './arcs.css';

export const ARC_COLOR = '#2dd4bf';
export const PARTICLE_COUNT = 4;
export const TUBE_SEGMENTS = 48;
// Where along the arc the "N units" label sits (0 = donor, 1 = recipient) when there is nothing to avoid. Past the
// middle, so on short arcs it clears the donor's day badge, which sits just below the donor hospital. The map passes
// `labelAtT` from arcLabelTs, which keeps every label clear of the hospitals, the depot and the other labels.
export const LABEL_T = 0.65;

export default function TransferArc({
  from, to, fromPos, toPos, units, maxUnits, approved = false, source, onSelect, showLabel = true, labelAtT = LABEL_T,
}) {
  const curve = useMemo(() => arcCurve(fromPos, toPos), [fromPos, toPos]);
  const radius = arcThickness(units, maxUnits);
  const labelAt = useMemo(() => curve.getPoint(labelAtT), [curve, labelAtT]);
  const particles = useRef([]);
  const elapsed = useRef(0);

  useFrame((_, delta) => {
    elapsed.current += delta;
    const phase = flowOffset(elapsed.current, approved ? DEFAULT_FLOW_SPEED * 1.6 : DEFAULT_FLOW_SPEED);
    particles.current.forEach((mesh, i) => {
      if (mesh) mesh.position.copy(curve.getPointAt((phase + i / PARTICLE_COUNT) % 1));
    });
  });

  const handleClick = (e) => {
    e?.stopPropagation?.();
    onSelect?.(legEvidence({ from, to, units, source }));
  };

  return (
    <group name={`pg-arc-group-${from}-${to}`}>
      <mesh name={`arc-${from}-${to}`} userData={{ from, to, units, approved }} onClick={handleClick}>
        <tubeGeometry args={[curve, TUBE_SEGMENTS, radius, 8, false]} />
        <meshStandardMaterial
          color={ARC_COLOR}
          emissive={ARC_COLOR}
          emissiveIntensity={approved ? 0.9 : 0.35}
          transparent={!approved}
          opacity={approved ? 1 : 0.55}
        />
      </mesh>
      {Array.from({ length: PARTICLE_COUNT }, (_, i) => (
        <mesh
          key={i}
          name={`pg-arc-particle-${from}-${to}-${i}`}
          ref={(m) => { particles.current[i] = m; }}
          position={curve.getPointAt(i / PARTICLE_COUNT).toArray()}
          raycast={() => null}
        >
          <sphereGeometry args={[radius * 1.6, 8, 8]} />
          <meshBasicMaterial color="#ccfbf1" toneMapped={false} />
        </mesh>
      ))}
      {showLabel && Number.isFinite(units) && (
        <Html position={[labelAt.x, labelAt.y + 0.4, labelAt.z]} center className="pg-arc-label-anchor">
          <button
            type="button"
            className="pg-arc-label"
            data-testid={`pg-arc-label-${from}-${to}`}
            aria-label={`Transfer ${from} to ${to}: ${units} units. Show where this number comes from`}
            onClick={handleClick}
          >
            {units} units
          </button>
        </Html>
      )}
    </group>
  );
}
