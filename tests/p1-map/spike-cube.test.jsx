// Owner: P1 · 3D map
// Phase 0: the probe scene renders one cube and animates it frame by frame.
import React from 'react';
import { describe, expect, it } from 'vitest';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import SpikeCube, { SPIKE_SPEED } from '../../static/command-map/src/p1-map/scene/SpikeCube.jsx';

describe('SpikeCube', () => {
  it('renders exactly one mesh named spike-cube', async () => {
    const r = await ReactThreeTestRenderer.create(<SpikeCube />);
    const meshes = r.scene.findAll((n) => n.type === 'Mesh');
    expect(meshes).toHaveLength(1);
    expect(meshes[0].props.name).toBe('spike-cube');
    await r.unmount();
  });

  it('rotates by SPIKE_SPEED radians per second of frame time', async () => {
    const r = await ReactThreeTestRenderer.create(<SpikeCube />);
    const cube = r.scene.findByProps({ name: 'spike-cube' }).instance;
    await ReactThreeTestRenderer.act(async () => {
      await r.advanceFrames(10, 0.1); // 10 frames × 0.1 s = 1 s
    });
    expect(cube.rotation.y).toBeCloseTo(SPIKE_SPEED, 5);
    expect(cube.rotation.x).toBeCloseTo(SPIKE_SPEED, 5);
    await r.unmount();
  });
});
