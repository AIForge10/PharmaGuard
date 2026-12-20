// Owner: P1 · 3D map
// SupplyRing in the R3F test renderer: track + fill meshes, arc length, colour, red pulse, prop updates.
// drei <Html> needs a real DOM (document) that the node test renderer lacks, so it is mocked here as a plain group
// that keeps its children. The label button is tested below with react-dom/server markup and a direct onClick call
// (no DOM needed); supply-ring-label.test.jsx repeats the click with @testing-library/react under jsdom.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { renderToStaticMarkup } from 'react-dom/server';

// Mocked under both ids: drei is not in vite.config's alias list, so from tests/ (outside the Vite root) the bare id
// does not match the file SupplyRing resolves to; the resolved CommonJS entry is mocked as well.
const { mockDrei } = vi.hoisted(() => ({
  mockDrei: async (importOriginal) => ({
    ...(await importOriginal()),
    Html: ({ children, position }) => <group name="ring-html" position={position} userData={{ children }} />,
  }),
}));
vi.mock('@react-three/drei', mockDrei);
vi.mock('../../static/command-map/node_modules/@react-three/drei/index.cjs.js', mockDrei);

const { default: SupplyRing, RING_SEGMENTS, RingLabel } = await import(
  '../../static/command-map/src/p1-map/rings/SupplyRing.jsx'
);
const { PULSE_AMPLITUDE, RING_COLORS } = await import(
  '../../static/command-map/src/p1-map/rings/ring-math.js'
);

const TAU = 2 * Math.PI;
const base = { hospitalId: 'H1', position: [-6, 0, -4], safetyStockDays: 3 };

async function render(props) {
  return ReactThreeTestRenderer.create(<SupplyRing {...base} {...props} />);
}
const mesh = (r, name) => r.scene.findByProps({ name }).instance;
// What the ring puts inside its label, unwrapped from DeferredHtml's LabelClicks.
const labelKids = (html) => {
  const c = html.userData.children;
  return [].concat(c?.type?.name === 'LabelClicks' ? c.props.children : c).filter(Boolean);
};

describe('SupplyRing', () => {
  it('renders a track and a fill mesh with the contract names and userData', async () => {
    const r = await render({ daysOfSupply: 1.5, status: 'red' });
    const track = mesh(r, 'ring-H1-track');
    const fill = mesh(r, 'ring-H1-fill');
    expect(track.type).toBe('Mesh');
    expect(fill.type).toBe('Mesh');
    expect(fill.userData).toEqual({ id: 'H1', status: 'red', fill: 0.25 });
    expect(track.geometry.parameters.thetaLength).toBeCloseTo(TAU, 10);
    expect(track.geometry.parameters.thetaSegments).toBe(RING_SEGMENTS);
    await r.unmount();
  });

  it('places the ring at the hospital and lays it flat', async () => {
    const r = await render({ daysOfSupply: 1.5, status: 'red' });
    const group = mesh(r, 'ring-H1');
    expect(group.position.toArray()).toEqual([-6, 0, -4]);
    expect(mesh(r, 'ring-H1-fill').parent.rotation.x).toBeCloseTo(-Math.PI / 2, 10);
    await r.unmount();
  });

  it.each([
    [1.5, 'red', 0.25],
    [5.5, 'amber', 5.5 / 6],
    [6.5, 'green', 1],
    [Infinity, 'green', 1],
  ])('%s d (%s): arc length matches fill and colour matches status', async (days, status, fill) => {
    const r = await render({ daysOfSupply: days, status });
    const m = mesh(r, 'ring-H1-fill');
    expect(m.geometry.parameters.thetaLength).toBeCloseTo(fill * TAU, 6);
    expect(`#${m.material.color.getHexString()}`).toBe(RING_COLORS[status]);
    expect(m.visible).toBe(true);
    await r.unmount();
  });

  it('hides the fill arc when stocked out (0 d)', async () => {
    const r = await render({ daysOfSupply: 0, status: 'red' });
    const m = mesh(r, 'ring-H1-fill');
    expect(m.userData.fill).toBe(0);
    expect(m.geometry.parameters.thetaLength).toBe(0);
    expect(m.visible).toBe(false);
    await r.unmount();
  });

  it('pulses the fill only when red', async () => {
    const red = await render({ daysOfSupply: 1.5, status: 'red' });
    const redFill = mesh(red, 'ring-H1-fill');
    expect(redFill.scale.x).toBe(1);
    const seen = [];
    for (let i = 0; i < 12; i += 1) {
      await ReactThreeTestRenderer.act(async () => red.advanceFrames(1, 0.1));
      seen.push(redFill.scale.x);
    }
    expect(Math.max(...seen)).toBeGreaterThan(1.01);
    for (const s of seen) {
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(1 + PULSE_AMPLITUDE + 1e-9);
    }
    expect(redFill.scale.z).toBe(redFill.scale.x); // uniform scale
    expect(mesh(red, 'ring-H1-track').scale.x).toBe(1); // the track never pulses
    await red.unmount();

    for (const [days, status] of [[5.5, 'amber'], [6.5, 'green']]) {
      const r = await render({ daysOfSupply: days, status });
      await ReactThreeTestRenderer.act(async () => r.advanceFrames(12, 0.1));
      expect(mesh(r, 'ring-H1-fill').scale.toArray()).toEqual([1, 1, 1]);
      await r.unmount();
    }
  });

  it('updates userData, geometry and colour when daysOfSupply changes, and stops pulsing', async () => {
    const r = await render({ daysOfSupply: 1.5, status: 'red' });
    await ReactThreeTestRenderer.act(async () => r.advanceFrames(3, 0.1));
    expect(mesh(r, 'ring-H1-fill').scale.x).toBeGreaterThan(1);

    await r.update(<SupplyRing {...base} daysOfSupply={6.5} status="green" />);
    let m = mesh(r, 'ring-H1-fill');
    expect(m.userData).toEqual({ id: 'H1', status: 'green', fill: 1 });
    expect(m.geometry.parameters.thetaLength).toBeCloseTo(TAU, 6);
    expect(`#${m.material.color.getHexString()}`).toBe(RING_COLORS.green);
    await ReactThreeTestRenderer.act(async () => r.advanceFrames(1, 0.1));
    expect(m.scale.x).toBe(1);

    await r.update(<SupplyRing {...base} daysOfSupply={5.5} status="amber" />);
    m = mesh(r, 'ring-H1-fill');
    expect(m.userData.fill).toBeCloseTo(0.9167, 4);
    expect(m.geometry.parameters.thetaLength).toBeCloseTo((5.5 / 6) * TAU, 6);
    await r.unmount();
  });

  it('keeps the same geometry when unrelated props change (memoised on fill)', async () => {
    const r = await render({ daysOfSupply: 1.5, status: 'red' });
    const before = mesh(r, 'ring-H1-fill').geometry;
    await r.update(<SupplyRing {...base} daysOfSupply={1.5} status="red" source={{ tool: 'daysOfSupply' }} />);
    expect(mesh(r, 'ring-H1-fill').geometry).toBe(before);
    await r.unmount();
  });

  it('passes the label the value, status and an onSelect that emits evidence', async () => {
    const onSelect = vi.fn();
    const source = { tool: 'daysOfSupply', hospitalId: 'H1' };
    const r = await render({ daysOfSupply: 1.5, status: 'red', source, onSelect });
    const html = mesh(r, 'ring-html');
    expect(html.position.y).toBeGreaterThan(0);
    // children: the RingLabel button, then the optional caption ("36 h left")
    const label = labelKids(html).find((c) => c?.props?.hospitalId);
    expect(label.props).toMatchObject({ hospitalId: 'H1', daysOfSupply: 1.5, status: 'red', source });
    label.props.onSelect({ kind: 'daysOfSupply', id: 'H1', value: 1.5, source });
    expect(onSelect).toHaveBeenCalledWith({ kind: 'daysOfSupply', id: 'H1', value: 1.5, source });
    await r.unmount();
  });

  it('shows a caption under the value only when one is given', async () => {
    const withCaption = await render({ daysOfSupply: 1.5, status: 'red', caption: '36 h left' });
    const kids = labelKids(mesh(withCaption, 'ring-html'));
    expect(kids.some((c) => c?.props?.children === '36 h left')).toBe(true);
    await withCaption.unmount();
    const without = await render({ daysOfSupply: 12.9, status: 'green' });
    expect(labelKids(mesh(without, 'ring-html'))).toHaveLength(1);
    await without.unmount();
  });
});

describe('RingLabel', () => {
  it('renders formatted days in a button with the contract test id, a status class and no inline style', () => {
    const html = renderToStaticMarkup(<RingLabel hospitalId="H1" daysOfSupply={1.5} status="red" />);
    expect(html).toMatch(/^<button /);
    expect(html).toContain('type="button"');
    expect(html).toContain('data-testid="pg-ring-value-H1"');
    expect(html).toContain('class="pg-ring-value pg-ring-value--red"');
    expect(html).toContain('aria-label="H1 days of supply: 1.5 d"');
    expect(html).toContain('>1.5 d</button>');
    expect(html).not.toContain('style=');
  });

  it.each([
    [Infinity, '∞'],
    [0, '0.0 d'],
    [null, '—'],
  ])('renders %s as %s', (d, text) => {
    const html = renderToStaticMarkup(<RingLabel hospitalId="H3" daysOfSupply={d} status="green" />);
    expect(html).toContain(`>${text}</button>`);
  });

  it('calls onSelect with daysOfSupply evidence when clicked', () => {
    const onSelect = vi.fn();
    const source = { tool: 'daysOfSupply', hospitalId: 'H5' };
    RingLabel({ hospitalId: 'H5', daysOfSupply: 6.5, status: 'green', source, onSelect }).props.onClick();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith({ kind: 'daysOfSupply', id: 'H5', value: 6.5, source });
  });

  it('does not throw when clicked without an onSelect handler', () => {
    const button = RingLabel({ hospitalId: 'H2', daysOfSupply: 1.5, status: 'red' });
    expect(() => button.props.onClick()).not.toThrow();
  });
});
