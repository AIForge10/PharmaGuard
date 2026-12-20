// Owner: P1 · 3D map
// Opening shot: hold on the whole US for a moment, then glide down to the demo region and hand over to the orbit
// controls. Skipped (jumps straight to the end) when animations are paused; `interrupted` (the user picked another
// view during the shot) ends it where it is, so two flights never fight over the camera.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';

export const HOLD_SECONDS = 0.8;
export const FLY_SECONDS = 3;
const MAX_STEP = 0.2; // a slow first frame (shaders compiling) must not skip the shot
export const easeOutCubic = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
export const easeInOut = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

// How far along a straight flight the camera is at progress k, so that it zooms at an even rate: covering 800 → 35
// units linearly would spend the whole flight far away and then slam in. Equal distances give plain k.
export function zoomProgress(fromDistance, toDistance, k) {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  if (!(fromDistance > 0) || !(toDistance > 0) || Math.abs(fromDistance / toDistance - 1) < 0.01) return k;
  return (fromDistance * (toDistance / fromDistance) ** k - fromDistance) / (toDistance - fromDistance);
}

export default function FlyIn({ from, to, target, fromTarget = target, paused = false, enabled = true, interrupted = false }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const time = useRef(0);
  const done = useRef(!enabled || paused);

  const place = (k) => {
    const start = new Vector3(...from);
    const end = new Vector3(...to);
    const startTarget = new Vector3(...fromTarget);
    const endTarget = new Vector3(...target);
    const w = zoomProgress(start.distanceTo(startTarget), end.distanceTo(endTarget), k);
    camera.position.lerpVectors(start, end, w);
    const look = startTarget.lerp(endTarget, w);
    camera.lookAt(look);
    if (controls) {
      controls.target.copy(look);
      controls.update();
    }
  };

  // Not keyed on `from`: resizing the canvas refits the US view and must not replay the shot.
  useEffect(() => {
    time.current = 0;
    done.current = !enabled || paused;
    place(done.current ? 1 : 0);
  }, [camera, enabled, paused, ...to]); // eslint-disable-line react-hooks/exhaustive-deps

  // The user scrolls or drags during the shot: it is theirs from here.
  useEffect(() => {
    if (!controls?.addEventListener) return undefined;
    const stop = () => {
      done.current = true;
    };
    controls.addEventListener('start', stop);
    return () => controls.removeEventListener('start', stop);
  }, [controls]);

  useFrame((_, delta) => {
    if (done.current) return;
    if (interrupted) {
      done.current = true;
      return;
    }
    time.current += Math.min(delta, MAX_STEP);
    const t = (time.current - HOLD_SECONDS) / FLY_SECONDS;
    place(easeInOut(t));
    if (t >= 1) done.current = true;
  });
  return null;
}
