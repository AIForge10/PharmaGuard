// Owner: P1 · 3D map
// Orbit camera framed on the network: cannot dip under the ground, zoom limited by the network's size.
import React, { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { boundsFor, cameraLimitsFor, positionsFor } from './layout.js';

export default function CameraRig({ network, bounds: boundsProp }) {
  const camera = useThree((s) => s.camera);
  const controls = useRef();
  const bounds = useMemo(() => boundsProp ?? boundsFor(positionsFor(network)), [boundsProp, network]);
  const limits = useMemo(() => cameraLimitsFor(bounds), [bounds]);

  // Re-frame when the network (its bounds) changes; the user is free to orbit afterwards.
  useEffect(() => {
    camera.position.set(...limits.position);
    camera.lookAt(...limits.target);
    if (controls.current) {
      controls.current.target.set(...limits.target);
      controls.current.update();
    }
  }, [camera, limits]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={limits.target}
      minDistance={limits.minDistance}
      maxDistance={limits.maxDistance}
      minPolarAngle={limits.minPolarAngle}
      maxPolarAngle={limits.maxPolarAngle}
      enableDamping
      dampingFactor={0.08}
      screenSpacePanning={false}
    />
  );
}
