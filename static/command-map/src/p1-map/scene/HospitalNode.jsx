// Owner: P1 · 3D map
// One hospital: low-poly building (height from beds), a teal plus marker on the roof, and its name above.
// No red cross (protected emblem); the plus is the accent colour.
import React from 'react';
import Label from './Label.jsx';
import { buildingHeight } from './layout.js';

export const HOSPITAL_COLOR = '#334155';
export const ACCENT = '#2dd4bf';
const WIDTH = 1.8;

const setCursor = (value) => {
  if (typeof document !== 'undefined' && document.body) document.body.style.cursor = value;
};

export default function HospitalNode({ hospital, position, emissiveIntensity, onSelect }) {
  const h = buildingHeight(hospital.beds);
  const handleClick = (e) => {
    e?.stopPropagation?.();
    onSelect?.(hospital.id);
  };
  const pointer = onSelect
    ? { onPointerOver: () => setCursor('pointer'), onPointerOut: () => setCursor('auto') }
    : {};
  return (
    <group
      name={`hospital-${hospital.id}`}
      position={position}
      userData={{ id: hospital.id, kind: 'hospital', name: hospital.name, beds: hospital.beds ?? null }}
    >
      <mesh name="body" position={[0, h / 2, 0]} onClick={handleClick} {...pointer}>
        <boxGeometry args={[WIDTH, h, WIDTH]} />
        <meshStandardMaterial
          color={HOSPITAL_COLOR}
          emissive={ACCENT}
          emissiveIntensity={emissiveIntensity}
          roughness={0.7}
          flatShading
        />
      </mesh>
      <group name="marker" position={[0, h + 0.12, 0]}>
        <mesh name="marker-bar-x" onClick={handleClick}>
          <boxGeometry args={[0.9, 0.2, 0.28]} />
          <meshStandardMaterial color={ACCENT} emissive={ACCENT} emissiveIntensity={0.6} />
        </mesh>
        <mesh name="marker-bar-z" onClick={handleClick}>
          <boxGeometry args={[0.28, 0.2, 0.9]} />
          <meshStandardMaterial color={ACCENT} emissive={ACCENT} emissiveIntensity={0.6} />
        </mesh>
      </group>
      <Label text={hospital.name} position={[0, h + (hospital.city ? 1.05 : 0.6), 0]} />
      {hospital.city && <Label text={hospital.city} position={[0, h + 0.55, 0]} fontSize={0.38} color="#94a3b8" name="city-label" />}
    </group>
  );
}
