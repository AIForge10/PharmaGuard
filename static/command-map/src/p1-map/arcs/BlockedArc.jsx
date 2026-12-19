// Owner: P1 · 3D map
// A move the hospital's policy blocks: red dashed arc with an X at the apex; hover shows the citation, click opens the X-ray.
// Handlers sit on the contract-named group, so events on the line or the X bubble up to it.
import React, { useMemo, useState } from 'react';
import { Line } from '@react-three/drei';
import Html from '../DeferredHtml.jsx';
import { arcCurve, blockedEvidence } from './arc-geometry.js';
import './arcs.css';

export const BLOCKED_COLOR = '#ef4444';
export const BLOCKED_POINTS = 40;
const X_SIZE = 0.6;

export default function BlockedArc({ from, to, fromPos, toPos, citation, reason, quote, source, onSelect }) {
  const curve = useMemo(() => arcCurve(fromPos, toPos), [fromPos, toPos]);
  const points = useMemo(() => curve.getPoints(BLOCKED_POINTS).map((p) => p.toArray()), [curve]);
  const apex = useMemo(() => curve.getPoint(0.5).toArray(), [curve]);
  const [hovered, setHovered] = useState(false);

  const handleClick = (e) => {
    e?.stopPropagation?.();
    onSelect?.(blockedEvidence({ from, to, citation, quote, source }));
  };
  const over = (e) => { e?.stopPropagation?.(); setHovered(true); };
  const out = () => setHovered(false);

  return (
    <group
      name={`blocked-${from}-${to}`}
      userData={{ from, to, citation, reason }}
      onClick={handleClick}
      onPointerOver={over}
      onPointerOut={out}
    >
      <Line
        name={`pg-blocked-line-${from}-${to}`}
        points={points}
        color={BLOCKED_COLOR}
        lineWidth={2}
        dashed
        dashSize={0.4}
        gapSize={0.3}
        transparent
        opacity={0.85}
      />
      <group name={`pg-blocked-x-${from}-${to}`} position={apex}>
        {[Math.PI / 4, -Math.PI / 4].map((rot) => (
          <mesh key={rot} rotation={[0, 0, rot]}>
            <boxGeometry args={[X_SIZE, X_SIZE * 0.18, X_SIZE * 0.18]} />
            <meshBasicMaterial color={BLOCKED_COLOR} toneMapped={false} />
          </mesh>
        ))}
        {hovered && (
          <Html position={[0, X_SIZE, 0]} center className="pg-arc-tooltip-anchor">
            <span className="pg-arc-tooltip" role="tooltip">Blocked by {citation}</span>
          </Html>
        )}
      </group>
    </group>
  );
}
