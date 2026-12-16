// Owner: P1 · 3D map
// Page shell: map canvas + panel slots for P3 (X-ray) and P4 (seed, tour, live feed, Teamwork Graph).
// Phase 0: renders the spike cube only, to prove WebGL runs inside jira:globalPage. The network scene replaces it.
import React from 'react';
import { Canvas } from '@react-three/fiber';
import SpikeCube from './p1-map/scene/SpikeCube.jsx';

export const SAFETY_NOTICE =
  'Synthetic hospital network. PharmaGuard supports operations only and never makes clinical decisions; a pharmacist approves every change.';

export default function App() {
  return (
    <div className="pg-app">
      <div className="pg-canvas">
        <Canvas camera={{ position: [3, 2.5, 4], fov: 45 }} dpr={[1, 2]}>
          <color attach="background" args={['#0b1220']} />
          <ambientLight intensity={0.5} />
          <directionalLight position={[5, 8, 5]} intensity={1.2} />
          <SpikeCube />
        </Canvas>
      </div>
      <footer className="pg-notice" role="note">
        {SAFETY_NOTICE}
      </footer>
    </div>
  );
}
