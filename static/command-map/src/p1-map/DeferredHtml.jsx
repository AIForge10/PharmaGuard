// Owner: P1 · 3D map
// drei <Html>, mounted one tick after its parent. In the first commit of the Canvas, drei 10 + R3F 9 drop the DOM
// node of the first <Html> created (the H1 ring label went missing); mounting after the parent's effect avoids it.
// drei stacks these labels up to z-index 16,777,271 by default, which put ring and arc numbers on top of the guided
// tour, the banner and the panel. Keep them in 0..40 so every overlay (banner 50+, tour 1000) draws above them.
export const LABEL_Z_RANGE = [40, 0];
import React, { useEffect, useState } from 'react';
import { Html } from '@react-three/drei';

export default function DeferredHtml(props) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? <Html zIndexRange={LABEL_Z_RANGE} {...props} /> : null;
}
