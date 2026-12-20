// Owner: P1 · 3D map
// Orbit camera framed on the network. Zoom goes to the cursor, so any part of the map can be looked at up close; the
// camera cannot dip under the ground, enter a mountain or leave the map.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { boundsFor, cameraLimitsFor, positionsFor } from './layout.js';
import { REGION_FLAT, REGION_FULL, heightAt } from '../geo/relief.js';
import { usOutlinePoints } from '../geo/usa.js';

export const LAND_MIN_DISTANCE = 90; // away from the hospitals the land is the only thing to see: stop before it blurs
export const MOUNTAIN_CLEARANCE = 5;
const us = usOutlinePoints();
const [xs, zs] = [us.map((p) => p[0]), us.map((p) => p[1])];
export const MAP_BOX = Object.freeze({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });

// How close the camera may get to a spot: close around the network, further back elsewhere and over mountains.
export function minDistanceAt(x, z, regionMin) {
  const away = Math.min(1, Math.max(0, (Math.hypot(x, z) - REGION_FLAT) / (REGION_FULL - REGION_FLAT)));
  return regionMin + away * Math.max(0, LAND_MIN_DISTANCE - regionMin) + heightAt(x, z) * 1.5;
}

// Keeps the point looked at on the map (moving the camera with it) and the camera above the ground.
export function keepOnMap(camera, target) {
  const dx = Math.min(MAP_BOX.x1, Math.max(MAP_BOX.x0, target.x)) - target.x;
  const dz = Math.min(MAP_BOX.z1, Math.max(MAP_BOX.z0, target.z)) - target.z;
  target.x += dx;
  target.z += dz;
  camera.position.x += dx;
  camera.position.z += dz;
  const ground = heightAt(camera.position.x, camera.position.z);
  if (ground > 0) camera.position.y = Math.max(camera.position.y, ground + MOUNTAIN_CLEARANCE);
}

export default function CameraRig({ network, bounds: boundsProp, maxDistance }) {
  const camera = useThree((s) => s.camera);
  const controls = useRef();
  const bounds = useMemo(() => boundsProp ?? boundsFor(positionsFor(network)), [boundsProp, network]);
  // Keyed on the numbers: a quiet data refresh builds a new but equal network and must not move the user's camera.
  const limits = useMemo(() => cameraLimitsFor(bounds), [...bounds.center, bounds.radius]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-frame when the network (its bounds) changes; the user is free to orbit afterwards.
  useEffect(() => {
    camera.position.set(...limits.position);
    camera.lookAt(...limits.target);
    if (controls.current) {
      controls.current.target.set(...limits.target);
      controls.current.update();
    }
  }, [camera, limits]);

  // After OrbitControls' own update (drei runs it at priority -1).
  useFrame(() => {
    const c = controls.current;
    if (!c) return;
    c.minDistance = minDistanceAt(c.target.x, c.target.z, limits.minDistance);
    keepOnMap(camera, c.target);
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={limits.target}
      minDistance={limits.minDistance}
      maxDistance={maxDistance ?? limits.maxDistance}
      minPolarAngle={limits.minPolarAngle}
      maxPolarAngle={limits.maxPolarAngle}
      zoomToCursor
      enableDamping
      dampingFactor={0.08}
      screenSpacePanning={false}
    />
  );
}
