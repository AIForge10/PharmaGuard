// Owner: P1 · 3D map
// An upstream supplier near the map edge: a small grey warehouse box, labelled with its name ("Supplier A").
import React from 'react';
import Label from './Label.jsx';

export const SUPPLIER_COLOR = '#475569';
export const SUPPLIER_HEIGHT = 0.7;

export default function SupplierNode({ supplier, position }) {
  return (
    <group
      name={`supplier-${supplier.id}`}
      position={position}
      userData={{ id: supplier.id, kind: 'supplier', name: supplier.name }}
    >
      <mesh name="body" position={[0, SUPPLIER_HEIGHT / 2, 0]}>
        <boxGeometry args={[1.2, SUPPLIER_HEIGHT, 0.9]} />
        <meshStandardMaterial color={SUPPLIER_COLOR} roughness={0.8} flatShading />
      </mesh>
      <Label text={supplier.name} position={[0, SUPPLIER_HEIGHT + 0.4, 0]} fontSize={0.45} color="#94a3b8" />
    </group>
  );
}
