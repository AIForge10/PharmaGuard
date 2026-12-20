// Owner: P1 · 3D map
// Everything that moves the camera, for the two places it rests: the demo region and the whole US. The US view is
// fitted to the canvas shape, so both coasts stay in frame with the side panel open.
import React, { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import CameraRig from './CameraRig.jsx';
import CameraFocus from './CameraFocus.jsx';
import FlyIn from '../fx/FlyIn.jsx';
import { boundsFor, cameraLimitsFor } from './layout.js';
import { usOutlinePoints } from '../geo/usa.js';

const US_BOUNDS = boundsFor(usOutlinePoints().map(([x, z]) => [x, 0, z]));
export const US_REFERENCE_ASPECT = 1.35; // canvas shapes narrower than this need the camera further back
export const US_MAX_FIT = 2; // on a phone-shaped canvas, stop here instead of shrinking the map to nothing

export function usViewFor(aspect) {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : US_REFERENCE_ASPECT;
  const widen = Math.min(US_MAX_FIT, Math.max(1, US_REFERENCE_ASPECT / a));
  return cameraLimitsFor({ ...US_BOUNDS, radius: US_BOUNDS.radius * widen });
}

export default function MapCamera({ network, bounds, focus = null, usView = false, resets = 0, paused = false, enabled = true, onBackToRegion, onLeaveUsView }) {
  const aspect = useThree((s) => Math.round((s.size.width / s.size.height) * 20) / 20);
  const us = useMemo(() => usViewFor(aspect), [aspect]);
  const region = useMemo(() => cameraLimitsFor(bounds), [bounds]);
  // Each region replays the fly-in; only a Reset view pressed during that shot cuts it short.
  const shotResets = useMemo(() => resets, [region.position.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <CameraRig network={network} bounds={bounds} maxDistance={us.fit * 1.1} />
      <CameraFocus
        focus={focus}
        home={region}
        wide={usView ? us : null}
        paused={paused}
        resetKey={resets}
        onZoomOut={onBackToRegion}
        onZoomIn={onLeaveUsView}
      />
      <FlyIn
        from={us.position}
        fromTarget={us.target}
        to={region.position}
        target={region.target}
        paused={paused}
        enabled={enabled}
        interrupted={Boolean(focus) || usView || resets > shotResets}
      />
    </>
  );
}
