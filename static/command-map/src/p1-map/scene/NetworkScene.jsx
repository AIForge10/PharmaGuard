// Owner: P1 · 3D map
// Purpose: Low-poly hospitals, central depot, suppliers built from the seeded network. No walking characters.
// Lights + ground + nodes; rings and arcs come in as children from App. Put <CameraRig> next to it in the Canvas.
import React, { useMemo } from 'react';
import Ground from './Ground.jsx';
import HospitalNode from './HospitalNode.jsx';
import DepotNode from './DepotNode.jsx';
import SupplierNode from './SupplierNode.jsx';
import { boundsFor, emissiveFor, positionsFor, unwrapNetwork } from './layout.js';

export { default as CameraRig } from './CameraRig.jsx';

const listOf = (v) => (Array.isArray(v) ? v.filter((n) => n && n.id != null) : []);

// `network` may be the store's p4.network response ({ ok, network, inventory }) or the inner network object.
// `ground` is the dark grid under Arizona; the other regions stand on the US relief.
export default function NetworkScene({ network, onSelectHospital, focusedHospitalId = null, highlights = [], ground = true, children }) {
  const net = unwrapNetwork(network);
  const positions = useMemo(() => positionsFor(net), [net]);
  const bounds = useMemo(() => boundsFor(positions), [positions]);
  const glow = { focusedHospitalId, highlights };

  return (
    <group name="network-scene">
      <ambientLight intensity={0.55} />
      <directionalLight position={[12, 20, 10]} intensity={1.1} />
      {ground && <Ground radius={bounds.radius} center={bounds.center} />}
      {net && (
        <>
          {listOf(net.hospitals).map((h) => (
            <HospitalNode
              key={h.id}
              hospital={h}
              position={positions.get(h.id)}
              emissiveIntensity={emissiveFor(h.id, glow)}
              onSelect={onSelectHospital}
            />
          ))}
          {net.depot?.id != null && (
            <DepotNode depot={net.depot} position={positions.get(net.depot.id)} />
          )}
          {listOf(net.suppliers).map((s) => (
            <SupplierNode key={s.id} supplier={s} position={positions.get(s.id)} />
          ))}
          {children}
        </>
      )}
    </group>
  );
}
