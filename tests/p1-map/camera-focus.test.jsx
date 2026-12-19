// Owner: P1 · 3D map
// Clicking a hospital flies the camera there; clicking it again flies back to the overview; paused jumps at once.
import React from 'react';
import { describe, expect, it } from 'vitest';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import CameraFocus, { FOCUS_SECONDS } from '../../static/command-map/src/p1-map/scene/CameraFocus.jsx';
import { focusDistanceFor, focusViewFor } from '../../static/command-map/src/p1-map/scene/layout.js';

const home = { position: [0, 20, 30], target: [0, 0, 10] };
const H5 = [4, 0, 11];

async function scene(props) {
  let camera;
  const r = await ReactThreeTestRenderer.create(<CameraFocus home={home} {...props} />, {
    camera: { position: home.position },
    onCreated: (s) => { camera = s.camera; s.camera.lookAt(...home.target); },
  });
  return { r, camera: () => camera };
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
    await r.advanceFrames(Math.ceil(FOCUS_SECONDS / 0.1) + 2, 0.1);
    camera().position.toArray().forEach((v, i) => expect(v).toBeCloseTo(home.position[i], 3));
  });

  it('jumps straight there when animations are paused', async () => {
    const { r, camera } = await scene({ focus: null, paused: true });
    await r.update(<CameraFocus home={home} focus={H5} paused />);
    const p = camera().position.toArray();
    expect(Math.hypot(p[0] - H5[0], p[1] - H5[1], p[2] - H5[2])).toBeCloseTo(focusDistanceFor(home), 1);
  });
});
