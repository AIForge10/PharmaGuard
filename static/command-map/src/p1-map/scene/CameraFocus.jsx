// Owner: P1 · 3D map
// Clicking a hospital (on the map or its card in the panel) flies the camera to it in ~1.2 s, keeping the current
// viewing angle; clearing the focus (click it again, Reset view, or zooming well out) flies back to the overview.
// `wide` (the US view, or null) is the third place it flies to; zooming in from there stays wherever the user zoomed to.
// Jumps straight there when animations are paused. Runs only when the focus or `resetKey` changes, so the opening
// FlyIn and the user's orbiting are left alone.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { easeInOut, easeOutCubic, zoomProgress } from '../fx/FlyIn.jsx';
import { focusDistanceFor, focusViewFor, zoomOutDistanceFor } from './layout.js';

export const FOCUS_SECONDS = 1.2;
export const WIDE_SECONDS = 2.2; // to and from the US view
export const ZOOM_IN_RATIO = 0.9; // zooming in past this share of the US view's distance leaves the US view

const distanceOf = (view) => Math.hypot(...view.position.map((p, i) => p - view.target[i]));

export default function CameraFocus({ focus = null, home, wide = null, paused = false, resetKey = 0, onZoomOut, onZoomIn }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const invalidate = useThree((s) => s.invalidate);
  const anim = useRef(null);
  const started = useRef(false);
  const released = useRef(false); // the user zoomed in from the US view: leave the camera with them

  const step = (progress) => {
    const a = anim.current;
    const k = zoomProgress(a.fromPos.distanceTo(a.fromTarget), a.toPos.distanceTo(a.toTarget), progress);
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
      if (!focus && !wide) return; // nothing focused yet: keep the opening shot
    }
    if (released.current) {
      released.current = false;
      if (!focus && !wide) return;
    }
    const fromTarget = controls ? controls.target.toArray() : home.target;
    const view = focus
      ? focusViewFor(focus, { position: camera.position.toArray(), controlsTarget: fromTarget }, focusDistanceFor(home))
      : wide ?? home;
    const far = Math.max(camera.position.distanceTo(new Vector3(...fromTarget)), distanceOf(view));
    anim.current = {
      t: 0,
      seconds: far > distanceOf(home) * 2 ? WIDE_SECONDS : FOCUS_SECONDS,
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
  }, [focus?.[0], focus?.[1], focus?.[2], wide?.position[1], resetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // While a hospital is focused, the user zooming out well past it means "back to the network".
  useEffect(() => {
    if (!controls || !focus || !onZoomOut) return undefined;
    const limit = zoomOutDistanceFor(home);
    const onChange = () => {
      if (anim.current && anim.current.t < 1) return; // our own flight, not the user
      if (camera.position.distanceTo(controls.target) > limit) onZoomOut();
    };
    controls.addEventListener('change', onChange);
    return () => controls.removeEventListener('change', onChange);
  }, [controls, camera, home, onZoomOut, focus?.[0], focus?.[1], focus?.[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  // Zooming in from the US view goes where the user points; the US view is over, so its button is ready to go back out.
  useEffect(() => {
    if (!controls || focus || !wide || !onZoomIn) return undefined;
    const limit = distanceOf(wide) * ZOOM_IN_RATIO;
    const onChange = () => {
      if (anim.current && anim.current.t < 1) return;
      if (camera.position.distanceTo(controls.target) < limit) {
        released.current = true;
        onZoomIn();
      }
    };
    controls.addEventListener('change', onChange);
    return () => controls.removeEventListener('change', onChange);
  }, [controls, camera, wide, onZoomIn, Boolean(focus)]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, delta) => {
    const a = anim.current;
    if (!a || a.t >= 1) return;
    a.t = Math.min(1, a.t + delta / a.seconds);
    step(a.seconds === WIDE_SECONDS ? easeInOut(a.t) : easeOutCubic(a.t));
  });
  return null;
}
