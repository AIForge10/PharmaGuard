// Owner: P1 · 3D map
// Clicking a hospital flies the camera there; clicking it again flies back to the overview; paused jumps at once.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { EventDispatcher, Vector3 } from 'three';
import CameraFocus, { FOCUS_SECONDS } from '../../static/command-map/src/p1-map/scene/CameraFocus.jsx';
import { focusDistanceFor, focusViewFor, zoomOutDistanceFor } from '../../static/command-map/src/p1-map/scene/layout.js';

const home = { position: [0, 20, 30], target: [0, 0, 10] };
const H5 = [4, 0, 11];
const FLIGHT_FRAMES = Math.ceil(FOCUS_SECONDS / 0.1) + 2;

// A stand-in for OrbitControls: a target and 'change' events, as CameraFocus uses them.
function fakeControls() {
  const controls = new EventDispatcher();
  controls.target = new Vector3(...home.target);
  controls.update = () => {};
  return controls;
}

async function scene(props, controls = null) {
  let camera;
  const r = await ReactThreeTestRenderer.create(<CameraFocus home={home} {...props} />, {
    camera: { position: home.position },
    onCreated: (s) => {
      camera = s.camera;
      s.camera.lookAt(...home.target);
      if (controls) s.set({ controls });
    },
  });
  return { r, camera: () => camera, controls };
}

describe('CameraFocus', () => {
  it('leaves the opening shot alone while nothing is focused', async () => {
    const { r, camera } = await scene({ focus: null });
    await r.advanceFrames(10, 0.1);
    expect(camera().position.toArray()).toEqual(home.position);
  });

  it('flies to the focused hospital in about FOCUS_SECONDS, then back to the overview', async () => {
    const { r, camera } = await scene({ focus: null });
    await r.update(<CameraFocus home={home} focus={H5} />);
    await r.advanceFrames(2, 0.1);
    const mid = camera().position.toArray();
    expect(mid).not.toEqual(home.position);
    await r.advanceFrames(Math.ceil(FOCUS_SECONDS / 0.1) + 2, 0.1);
    const expected = focusViewFor(H5, { position: home.position, controlsTarget: home.target }, focusDistanceFor(home));
    camera().position.toArray().forEach((v, i) => expect(v).toBeCloseTo(expected.position[i], 3));
    await r.update(<CameraFocus home={home} focus={null} />);
    await r.advanceFrames(FLIGHT_FRAMES, 0.1);
    camera().position.toArray().forEach((v, i) => expect(v).toBeCloseTo(home.position[i], 3));
  });

  it('jumps straight there when animations are paused', async () => {
    const { r, camera } = await scene({ focus: null, paused: true });
    await r.update(<CameraFocus home={home} focus={H5} paused />);
    const p = camera().position.toArray();
    expect(Math.hypot(p[0] - H5[0], p[1] - H5[1], p[2] - H5[2])).toBeCloseTo(focusDistanceFor(home), 1);
  });

  // #86: a way back to the overview.
  it('Reset view flies home after the user orbited away with nothing focused', async () => {
    const { r, camera, controls } = await scene({ focus: null, resetKey: 0 }, fakeControls());
    camera().position.set(30, 8, -20);
    controls.target.set(12, 0, -5);
    await r.update(<CameraFocus home={home} focus={null} resetKey={1} />);
    await r.advanceFrames(FLIGHT_FRAMES, 0.1);
    camera().position.toArray().forEach((v, i) => expect(v).toBeCloseTo(home.position[i], 3));
    controls.target.toArray().forEach((v, i) => expect(v).toBeCloseTo(home.target[i], 3));
  });

  it('zooming well out from a focused hospital returns to the overview, but not during the flight there', async () => {
    const onZoomOut = vi.fn();
    const { r, camera, controls } = await scene({ focus: null, onZoomOut }, fakeControls());
    await r.update(<CameraFocus home={home} focus={H5} onZoomOut={onZoomOut} />);
    await r.advanceFrames(2, 0.1);
    controls.dispatchEvent({ type: 'change' });
    expect(onZoomOut).not.toHaveBeenCalled();
    await r.advanceFrames(FLIGHT_FRAMES, 0.1);

    const away = camera().position.clone().sub(controls.target).normalize();
    camera().position.copy(controls.target).addScaledVector(away, focusDistanceFor(home) * 1.1);
    controls.dispatchEvent({ type: 'change' });
    expect(onZoomOut).not.toHaveBeenCalled(); // a little zoom out still looks at the hospital

    camera().position.copy(controls.target).addScaledVector(away, zoomOutDistanceFor(home) + 1);
    controls.dispatchEvent({ type: 'change' });
    expect(onZoomOut).toHaveBeenCalledTimes(1);
  });

  it('zooming out with nothing focused does nothing', async () => {
    const onZoomOut = vi.fn();
    const { camera, controls } = await scene({ focus: null, onZoomOut }, fakeControls());
    camera().position.set(0, 80, 90);
    controls.dispatchEvent({ type: 'change' });
    expect(onZoomOut).not.toHaveBeenCalled();
  });

  it('the zoom-out distance lies between the focused view and the overview', () => {
    const wide = { position: [0, 35, 36], target: [0, 0, 5] };
    expect(zoomOutDistanceFor(wide)).toBeGreaterThan(focusDistanceFor(wide));
    expect(zoomOutDistanceFor(wide)).toBeLessThan(Math.hypot(35, 31));
    expect(zoomOutDistanceFor(home)).toBeGreaterThan(focusDistanceFor(home));
  });
});
