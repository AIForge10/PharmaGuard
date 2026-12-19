// Owner: P1 · 3D map
// Opening shot: start high over the whole state, glide down to the network in ~2.5 s, then hand over to the orbit
// controls. Skipped (jumps straight to the end) when animations are paused.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';

export const FLY_SECONDS = 2.5;
export const easeOutCubic = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

export default function FlyIn({ from, to, target, paused = false, enabled = true }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const t = useRef(enabled && !paused ? 0 : 1);
  const start = useRef(new Vector3(...from));
  const end = useRef(new Vector3(...to));

  useEffect(() => {
    start.current.set(...from);
    end.current.set(...to);
    t.current = enabled && !paused ? 0 : 1;
    camera.position.copy(t.current < 1 ? start.current : end.current);
    camera.lookAt(...target);
  }, [camera, enabled, paused, from[0], from[1], from[2], to[0], to[1], to[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, delta) => {
    if (t.current >= 1) return;
    t.current = Math.min(1, t.current + delta / FLY_SECONDS);
    camera.position.lerpVectors(start.current, end.current, easeOutCubic(t.current));
    camera.lookAt(...target);
    if (controls) {
      controls.target.set(...target);
      controls.update();
    }
  });
  return null;
}
