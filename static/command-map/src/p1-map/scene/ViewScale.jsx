// Owner: P1 · 3D map
// The map is read at two scales: the demo region (about 35 units away) and the whole US (about 800). This keeps the
// fog and the near plane in proportion (a near plane of 0.5 at 800 units leaves too little depth precision, and the
// US slab flickers through Arizona), and tells the page which scale is on screen, so ring and arc numbers hide when the whole region
// is a few pixels wide and they would pile up on each other.
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';

export const WIDE_DISTANCE = 130; // camera distance from the region past which the map reads as the US view
export const FOG = Object.freeze({ near: 90, far: 220 });

export const isWide = (distance) => distance > WIDE_DISTANCE;
export const fogFor = (distance) => ({ near: Math.max(FOG.near, distance * 1.6), far: Math.max(FOG.far, distance * 3.5) });

// Share of full US-view size that borders and city names are drawn at, so they look the same on screen at any zoom.
export const FULL_SIZE_DISTANCE = 700;
export const scaleFor = (distance) => Math.min(1, Math.max(0.02, distance / FULL_SIZE_DISTANCE));
export const viewScale = { value: 1 }; // shared with the border shader as its uniform

export const nearFor = (distance) => Math.max(0.5, distance * 0.05);
const ORIGIN = [0, 0, 0];

// `center` is the middle of the region on screen: the projection's origin for Arizona, elsewhere for the other regions.
export default function ViewScale({ onWide, center = ORIGIN }) {
  const last = useRef(null);
  useFrame(({ camera, scene, controls }) => {
    // Fog, depth, borders and city names follow how close the camera is to what it looks at, anywhere on the map;
    // the hospitals' numbers follow how far it is from the region.
    const d = controls?.target ? camera.position.distanceTo(controls.target) : camera.position.length();
    viewScale.value = scaleFor(d);
    if (scene.fog) Object.assign(scene.fog, fogFor(d));
    const near = nearFor(d);
    if (Math.abs(near - camera.near) > camera.near * 0.05) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    const wide = isWide(Math.hypot(camera.position.x - center[0], camera.position.y - center[1], camera.position.z - center[2]));
    if (wide !== last.current) {
      last.current = wide;
      const ground = scene.getObjectByName('ground'); // its grid is a small stray square at US scale
      if (ground) ground.visible = !wide;
      onWide?.(wide);
    }
  });
  return null;
}
