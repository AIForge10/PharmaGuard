// Owner: P1 · 3D map
// NetworkScene in the R3F test renderer: node counts, golden positions, click → onSelectHospital, glow, labels, text setup.
// drei <Text> needs a real font load + WebGL, so textPrimitives.js is mocked: Text becomes a stub group that records
// its props; Billboard, groups and meshes are real. (Mocking '@react-three/drei' directly does not work: in node it
// resolves to its CJS build, which vitest externalises.)
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';

vi.mock('../../static/command-map/src/p1-map/scene/textPrimitives.js', async () => {
  const R = await import('react');
  const { Billboard } = await import('@react-three/drei');
  return {
    Billboard,
    Text: ({ children, font, fontSize, color }) =>
      R.createElement('group', { name: 'text-stub', userData: { text: children, font, fontSize, color } }),
  };
});

const { default: NetworkScene, CameraRig } = await import('../../static/command-map/src/p1-map/scene/NetworkScene.jsx');
const { default: Label } = await import('../../static/command-map/src/p1-map/scene/Label.jsx');
const { LABEL_FONT_URL, LABEL_TEXT_CONFIG, configureLabelText } = await import('../../static/command-map/src/p1-map/scene/textConfig.js');
const { labelText, isLabelSafe, LABEL_MAX_LENGTH, LABEL_REPLACEMENT } = await import(
  '../../static/command-map/src/p1-map/scene/labelText.js'
);
const { groundSize, MIN_GROUND_SIZE } = await import('../../static/command-map/src/p1-map/scene/Ground.jsx');
const { EMISSIVE, positionsFor } = await import('../../static/command-map/src/p1-map/scene/layout.js');

const byPrefix = (r, prefix) => r.scene.findAll((n) => typeof n.props.name === 'string' && n.props.name.startsWith(prefix));
const bodyOf = (r, name) => r.scene.findByProps({ name }).children.find((c) => c.props.name === 'body');
const render = (props = {}) => ReactThreeTestRenderer.create(<NetworkScene network={snapshot.network} {...props} />);

describe('NetworkScene', () => {
  it('renders 5 hospitals, depot D1 and 3 suppliers at the golden positions', async () => {
    const r = await render();
    const hospitals = byPrefix(r, 'hospital-');
    const depots = byPrefix(r, 'depot-');
    const suppliers = byPrefix(r, 'supplier-');
    expect(hospitals.map((n) => n.props.name).sort()).toEqual(['hospital-H1', 'hospital-H2', 'hospital-H3', 'hospital-H4', 'hospital-H5']);
    expect(depots.map((n) => n.props.name)).toEqual(['depot-D1']);
    expect(suppliers.map((n) => n.props.name)).toEqual(['supplier-S1', 'supplier-S2', 'supplier-S3']);
    const golden = { H1: [-6, -4], H2: [6, -5], H3: [-3, 6], H4: [9, 5], H5: [1, -10], D1: [0, 0], S1: [-14, -12], S2: [14, -12], S3: [0, 15] };
    for (const node of [...hospitals, ...depots, ...suppliers]) {
      const { id } = node.instance.userData;
      expect([node.instance.position.x, node.instance.position.y, node.instance.position.z], id).toEqual([golden[id][0], 0, golden[id][1]]);
    }
    await r.unmount();
  });

  it('puts id, kind and name in userData', async () => {
    const r = await render();
    expect(r.scene.findByProps({ name: 'hospital-H1' }).instance.userData).toMatchObject({ id: 'H1', kind: 'hospital', name: 'Northside General', beds: 420 });
    expect(r.scene.findByProps({ name: 'depot-D1' }).instance.userData).toEqual({ id: 'D1', kind: 'depot', name: 'Central Pharmacy Depot' });
    expect(r.scene.findByProps({ name: 'supplier-S2' }).instance.userData).toEqual({ id: 'S2', kind: 'supplier', name: 'Supplier B' });
    await r.unmount();
  });

  it('accepts the inner network object as well as the store response', async () => {
    const r = await ReactThreeTestRenderer.create(<NetworkScene network={snapshot.network.network} />);
    expect(byPrefix(r, 'hospital-')).toHaveLength(5);
    await r.unmount();
  });

  it('renders only the ground (no nodes, no children) when network is null', async () => {
    const r = await ReactThreeTestRenderer.create(
      <NetworkScene network={null}>
        <mesh name="ring-H1-track" />
      </NetworkScene>,
    );
    expect(byPrefix(r, 'hospital-')).toHaveLength(0);
    expect(byPrefix(r, 'depot-')).toHaveLength(0);
    expect(byPrefix(r, 'supplier-')).toHaveLength(0);
    expect(byPrefix(r, 'ring-')).toHaveLength(0);
    expect(r.scene.findAll((n) => n.props.name === 'ground-plane')).toHaveLength(1);
    await r.unmount();
  });

  it('renders children (rings/arcs from the integrator) when there is a network', async () => {
    const r = await ReactThreeTestRenderer.create(
      <NetworkScene network={snapshot.network}>
        <mesh name="ring-H1-track" />
      </NetworkScene>,
    );
    expect(byPrefix(r, 'ring-H1-track')).toHaveLength(1);
    await r.unmount();
  });

  it('calls onSelectHospital with the id when a hospital is clicked (body or roof marker)', async () => {
    const onSelectHospital = vi.fn();
    const r = await render({ onSelectHospital });
    await r.fireEvent(bodyOf(r, 'hospital-H1'), 'click');
    expect(onSelectHospital).toHaveBeenCalledWith('H1');
    await r.fireEvent(r.scene.findByProps({ name: 'hospital-H4' }).findByProps({ name: 'marker-bar-x' }), 'click');
    expect(onSelectHospital).toHaveBeenLastCalledWith('H4');
    expect(onSelectHospital).toHaveBeenCalledTimes(2);
    await r.unmount();
  });

  it('does not throw on click without a handler', async () => {
    const r = await render();
    await expect(r.fireEvent(bodyOf(r, 'hospital-H2'), 'click')).resolves.not.toThrow();
    await r.unmount();
  });

  it('boosts emissive intensity for highlighted and focused hospitals', async () => {
    const r = await render({ highlights: ['H2'], focusedHospitalId: 'H1' });
    const glow = (id) => bodyOf(r, `hospital-${id}`).instance.material.emissiveIntensity;
    expect(glow('H1')).toBe(EMISSIVE.focused);
    expect(glow('H2')).toBe(EMISSIVE.highlighted);
    expect(glow('H3')).toBe(EMISSIVE.base);
    expect(glow('H2')).toBeGreaterThan(glow('H3'));
    expect(glow('H1')).toBeGreaterThan(glow('H2'));
    await r.unmount();
  });

  it('makes taller buildings for more beds', async () => {
    const r = await render();
    const height = (id) => bodyOf(r, `hospital-${id}`).instance.geometry.parameters.height;
    expect(height('H1')).toBeGreaterThan(height('H5')); // 420 beds vs 150
    await r.unmount();
  });

  it('labels every node with its name in the bundled font, facing the camera', async () => {
    const r = await render();
    const texts = r.scene.findAll((n) => n.props.name === 'text-stub').map((n) => n.instance.userData);
    expect(texts.map((t) => t.text).sort()).toEqual([
      'Central Pharmacy Depot', "Eastbrook Children's Hospital", 'Hillcrest Regional', 'Lakeview Community Hospital',
      'Northside General', 'Riverside Medical Center', 'Supplier A', 'Supplier B', 'Supplier C',
    ]);
    for (const t of texts) expect(t.font).toBe(LABEL_FONT_URL);
    const billboards = r.scene.findAll((n) => n.props.name === 'label');
    expect(billboards).toHaveLength(9);
    await r.unmount();
  });

  // OrbitControls needs a real DOM element (the test renderer's mock canvas has no event API), so CameraRig is not
  // rendered here; its limits are covered through cameraLimitsFor in layout.test.js.
  it('exports a CameraRig component', () => {
    expect(typeof CameraRig).toBe('function');
  });
});

describe('Label', () => {
  it('renders nothing for empty text', async () => {
    const r = await ReactThreeTestRenderer.create(<Label text="  " />);
    expect(r.scene.findAll((n) => n.props.name === 'label')).toHaveLength(0);
    await r.unmount();
  });

  it('sanitises text before handing it to Text', async () => {
    const r = await ReactThreeTestRenderer.create(<Label text="Zürich 病院" position={[1, 2, 3]} />);
    const label = r.scene.findByProps({ name: 'label' });
    expect(label.instance.position.toArray()).toEqual([1, 2, 3]);
    expect(r.scene.findByProps({ name: 'text-stub' }).instance.userData.text).toBe('Zürich ??');
    await r.unmount();
  });
});

describe('textConfig', () => {
  it('configures troika with the bundled font as default and no worker', () => {
    expect(LABEL_TEXT_CONFIG).toEqual({ defaultFontURL: LABEL_FONT_URL, useWorker: false });
    const configure = vi.fn();
    configureLabelText(configure);
    expect(configure).toHaveBeenCalledTimes(1);
    expect(configure).toHaveBeenCalledWith({ defaultFontURL: LABEL_FONT_URL, useWorker: false });
  });

  it('points at the local Inter latin 600 woff, never a remote origin', () => {
    expect(LABEL_FONT_URL).toMatch(/inter-latin-600-normal\.woff/);
    expect(LABEL_FONT_URL).not.toMatch(/^(https?:)?\/\//);
  });
});

describe('labelText', () => {
  it('keeps Latin-1 names as they are', () => {
    expect(labelText("Eastbrook Children's Hospital")).toBe("Eastbrook Children's Hospital");
    expect(labelText('Hôpital Saint-Éloi – Nord')).toBe('Hôpital Saint-Éloi – Nord');
  });

  it('replaces characters outside Inter latin so troika never needs its CDN fallback', () => {
    expect(labelText('Łódź')).toBe(`${LABEL_REPLACEMENT}ód${LABEL_REPLACEMENT}`);
    expect(labelText('病院 🏥')).toBe('?? ?');
    expect(isLabelSafe('é'.codePointAt(0))).toBe(true);
    expect(isLabelSafe('ł'.codePointAt(0))).toBe(false);
    expect(isLabelSafe(0x7f)).toBe(false);
    // In fontsource's declared U+2000-206F range but not in the woff: must be replaced too.
    expect(labelText('a\u2010b\u203Dc\u00ADd')).toBe('a?b?c?d');
    expect(labelText('“Quoted” • it’s… ‹x› €5 ™ −1')).toBe('“Quoted” • it’s… ‹x› €5 ™ −1');
  });

  it('collapses whitespace and control characters, handles null and numbers', () => {
    expect(labelText('  North\n\tside\u0000 General  ')).toBe('North side General');
    expect(labelText(null)).toBe('');
    expect(labelText(undefined)).toBe('');
    expect(labelText(42)).toBe('42');
  });

  it('truncates long names with an ellipsis', () => {
    const out = labelText('A'.repeat(100));
    expect([...out]).toHaveLength(LABEL_MAX_LENGTH);
    expect(out.endsWith('…')).toBe(true);
    expect(labelText('B'.repeat(LABEL_MAX_LENGTH))).toBe('B'.repeat(LABEL_MAX_LENGTH));
  });
});

describe('groundSize', () => {
  it('covers the network with a margin and never drops below the minimum', () => {
    expect(groundSize(0)).toBe(MIN_GROUND_SIZE);
    expect(groundSize(-3)).toBe(MIN_GROUND_SIZE);
    expect(groundSize(NaN)).toBe(MIN_GROUND_SIZE);
    expect(groundSize(30)).toBe(76);
    expect(groundSize(30.5) % 2).toBe(0);
    const seedRadius = Math.hypot(14, 13.5);
    expect(groundSize(seedRadius)).toBeGreaterThan(2 * seedRadius);
    expect(positionsFor(snapshot.network).size).toBe(9);
  });
});
