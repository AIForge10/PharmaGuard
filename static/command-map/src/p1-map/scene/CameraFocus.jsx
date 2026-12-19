// Owner: P1 · 3D map
// Clicking a hospital (on the map or its card in the panel) flies the camera to it in ~1.2 s, keeping the current
// viewing angle; clearing the focus (click it again) flies back to the overview. Jumps straight there when
// animations are paused. Runs only when the focus changes, so the opening FlyIn and the user's orbiting are left alone.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { easeOutCubic } from '../fx/FlyIn.jsx';
import { focusDistanceFor, focusViewFor } from './layout.js';

export const FOCUS_SECONDS = 1.2;

export default function CameraFocus({ focus = null, home, paused = false }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const invalidate = useThree((s) => s.invalidate);
  const anim = useRef(null);
  const started = useRef(false);

  const step = (k) => {
    const a = anim.current;
    camera.position.lerpVectors(a.fromPos, a.toPos, k);
    const target = new Vector3().lerpVectors(a.fromTarget, a.toTarget, k);
    camera.lookAt(target);
    if (controls) {
      controls.target.copy(target);
      controls.update();
    }
  };

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      if (!focus) return; // nothing focused yet: keep the opening shot
    }
    const fromTarget = controls ? controls.target.toArray() : home.target;
    const view = focus
      ? focusViewFor(focus, { position: camera.position.toArray(), controlsTarget: fromTarget }, focusDistanceFor(home))
      : { position: home.position, target: home.target };
    anim.current = {
      t: 0,
      fromPos: camera.position.clone(),
      toPos: new Vector3(...view.position),
      fromTarget: new Vector3(...fromTarget),
      toTarget: new Vector3(...view.target),
    };
    if (paused) {
      anim.current.t = 1;
      step(1);
      invalidate?.();
    }
  }, [focus?.[0], focus?.[1], focus?.[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, delta) => {
    const a = anim.current;
    if (!a || a.t >= 1) return;
    a.t = Math.min(1, a.t + delta / FOCUS_SECONDS);
    step(easeOutCubic(a.t));
  });
  return null;
}
