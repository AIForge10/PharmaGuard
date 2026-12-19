// Owner: P1 · 3D map
// TransferArc and BlockedArc in the R3F test renderer: names, userData, thickness, particle motion, click evidence.
// drei <Html> needs a real DOM (react-dom portal), so it is mocked to a plain group; its children are kept so the
// label and tooltip text can still be asserted. drei <Line> is mocked to a named group that records its props.
// The mock is keyed by the package path because bare '@react-three/drei' does not resolve from tests/ (no node_modules
// there), while the components resolve it from static/command-map/node_modules.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';
import { BLOCKED_MOVE, BLOCKED_MOVES } from './blocked-move-fixture.js';

vi.mock('../../static/command-map/node_modules/@react-three/drei', () => ({
  Html: ({ children, className }) => <group name="mock-html" userData={{ className, text: textOf(children) }} />,
  Line: ({ name, points, color, dashed }) => <group name={name} userData={{ points, color, dashed }} />,
}));

function textOf(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return textOf(node.props?.children);
}

const { default: TransferArc } = await import('../../static/command-map/src/p1-map/arcs/TransferArc.jsx');
const { default: BlockedArc, BLOCKED_COLOR } = await import('../../static/command-map/src/p1-map/arcs/BlockedArc.jsx');
const { MAX_RADIUS, MIN_RADIUS } = await import('../../static/command-map/src/p1-map/arcs/arc-geometry.js');

const H4 = [9, 0, 5];
const H1 = [-6, 0, -4];
const H2 = [6, 0, -5];
const move = BLOCKED_MOVE;

const leg = (props = {}) => (
  <TransferArc from="H4" to="H1" fromPos={H4} toPos={H1} units={120} maxUnits={120} source="plan TP-6a6acb7d" {...props} />
);
const blocked = (props = {}) => (
  <BlockedArc from="H4" to="H2" fromPos={H4} toPos={H2} citation={move.citation} reason={move.reason}
    quote={move.quote} source={move.source} {...props} />
);

describe('TransferArc', () => {
  it('renders a named tube with leg facts in userData', async () => {
    const r = await ReactThreeTestRenderer.create(leg({ approved: true }));
    const tube = r.scene.findByProps({ name: 'arc-H4-H1' }).instance;
    expect(tube.type).toBe('Mesh');
    expect(tube.geometry.type).toBe('TubeGeometry');
    expect(tube.userData).toEqual({ from: 'H4', to: 'H1', units: 120, approved: true });
    const path = tube.geometry.parameters.path;
    expect(path.getPoint(0).toArray()).toEqual(H4);
    expect(path.getPoint(1).toArray()).toEqual(H1);
    await r.unmount();
  });

  it('is brighter and solid when approved', async () => {
    const a = await ReactThreeTestRenderer.create(leg({ approved: false }));
    const b = await ReactThreeTestRenderer.create(leg({ approved: true }));
    const ma = a.scene.findByProps({ name: 'arc-H4-H1' }).instance.material;
    const mb = b.scene.findByProps({ name: 'arc-H4-H1' }).instance.material;
    expect(mb.emissiveIntensity).toBeGreaterThan(ma.emissiveIntensity);
    expect(mb.opacity).toBe(1);
    expect(ma.opacity).toBeLessThan(1);
    expect(`#${mb.color.getHexString()}`).toBe('#2dd4bf');
    await a.unmount();
    await b.unmount();
  });

  it('tube radius follows units', async () => {
    const big = await ReactThreeTestRenderer.create(leg());
    const small = await ReactThreeTestRenderer.create(leg({ from: 'H3', to: 'H2', units: 96 }));
    const rBig = big.scene.findByProps({ name: 'arc-H4-H1' }).instance.geometry.parameters.radius;
    const rSmall = small.scene.findByProps({ name: 'arc-H3-H2' }).instance.geometry.parameters.radius;
    expect(rBig).toBeCloseTo(MAX_RADIUS, 10);
    expect(rSmall).toBeLessThan(rBig);
    expect(rSmall).toBeGreaterThan(MIN_RADIUS);
    await big.unmount();
    await small.unmount();
  });

  it('only the tube uses the arc- contract prefix', async () => {
    const r = await ReactThreeTestRenderer.create(leg());
    const named = r.scene.findAll((n) => /^arc-/.test(n.props.name ?? ''));
    expect(named.map((n) => n.props.name)).toEqual(['arc-H4-H1']);
    await r.unmount();
  });

  it('has 3-5 particles that move along the curve each frame', async () => {
    const r = await ReactThreeTestRenderer.create(leg());
    const particles = r.scene.findAll((n) => /^pg-arc-particle-H4-H1-\d$/.test(n.props.name ?? ''));
    expect(particles.length).toBeGreaterThanOrEqual(3);
    expect(particles.length).toBeLessThanOrEqual(5);
    const p0 = particles[0].instance;
    const before = p0.position.clone();
    await ReactThreeTestRenderer.act(async () => {
      await r.advanceFrames(5, 0.1);
    });
    expect(p0.position.distanceTo(before)).toBeGreaterThan(0.1);
    const path = r.scene.findByProps({ name: 'arc-H4-H1' }).instance.geometry.parameters.path;
    const onCurve = path.getPoints(400).some((pt) => pt.distanceTo(p0.position) < 0.1);
    expect(onCurve).toBe(true);
    await r.unmount();
  });

  it('click sends transferLeg evidence', async () => {
    const onSelect = vi.fn();
    const r = await ReactThreeTestRenderer.create(leg({ onSelect }));
    await r.fireEvent(r.scene.findByProps({ name: 'arc-H4-H1' }), 'onClick');
    expect(onSelect).toHaveBeenCalledWith({
      kind: 'transferLeg', id: 'H4->H1', value: 120, source: 'plan TP-6a6acb7d',
    });
    await r.unmount();
  });

  it('labels the arc with the units, and can hide the label', async () => {
    const r = await ReactThreeTestRenderer.create(leg());
    const label = r.scene.findByProps({ name: 'mock-html' }).instance;
    expect(label.userData).toEqual({ className: 'pg-arc-label-anchor', text: '120 units' });
    await r.unmount();
    const r2 = await ReactThreeTestRenderer.create(leg({ showLabel: false }));
    expect(r2.scene.findAll((n) => n.props.name === 'mock-html')).toHaveLength(0);
    await r2.unmount();
  });

  it('click without onSelect does not throw', async () => {
    const r = await ReactThreeTestRenderer.create(leg());
    await expect(r.fireEvent(r.scene.findByProps({ name: 'arc-H4-H1' }), 'onClick')).resolves.not.toThrow();
    await r.unmount();
  });
});

describe('BlockedArc', () => {
  it('renders a named group with the citation, a red dashed line and an X', async () => {
    const r = await ReactThreeTestRenderer.create(blocked());
    const g = r.scene.findByProps({ name: 'blocked-H4-H2' }).instance;
    expect(g.userData).toMatchObject({ from: 'H4', to: 'H2', citation: 'PG-CC §3.2' });
    const line = r.scene.findByProps({ name: 'pg-blocked-line-H4-H2' }).instance;
    expect(line.userData.dashed).toBe(true);
    expect(line.userData.color).toBe(BLOCKED_COLOR);
    expect(line.userData.points[0]).toEqual(H4);
    expect(line.userData.points.at(-1)).toEqual(H2);
    const x = r.scene.findByProps({ name: 'pg-blocked-x-H4-H2' }).instance;
    expect(x.children.filter((c) => c.type === 'Mesh')).toHaveLength(2);
    expect(x.position.y).toBeGreaterThan(0);
    expect(r.scene.findAll((n) => /^blocked-/.test(n.props.name ?? ''))).toHaveLength(1);
    await r.unmount();
  });

  it('hover shows the citation tooltip, pointer out hides it', async () => {
    const r = await ReactThreeTestRenderer.create(blocked());
    const x = r.scene.findByProps({ name: 'blocked-H4-H2' });
    expect(r.scene.findAll((n) => n.props.name === 'mock-html')).toHaveLength(0);
    await r.fireEvent(x, 'onPointerOver');
    const tip = r.scene.findByProps({ name: 'mock-html' }).instance;
    expect(tip.userData.text).toBe('Blocked by PG-CC §3.2');
    await r.fireEvent(x, 'onPointerOut');
    expect(r.scene.findAll((n) => n.props.name === 'mock-html')).toHaveLength(0);
    await r.unmount();
  });

  it('click sends blockedMove evidence with the policy quote', async () => {
    const onSelect = vi.fn();
    const r = await ReactThreeTestRenderer.create(blocked({ onSelect }));
    await r.fireEvent(r.scene.findByProps({ name: 'blocked-H4-H2' }), 'onClick');
    expect(onSelect).toHaveBeenCalledWith({
      kind: 'blockedMove', id: 'H4->H2', value: 'PG-CC §3.2', source: move.quote,
    });
    await r.unmount();
  });
});
