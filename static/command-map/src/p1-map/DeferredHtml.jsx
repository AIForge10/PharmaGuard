// Owner: P1 · 3D map
// drei <Html>, mounted one tick after its parent. In the first commit of the Canvas, drei 10 + R3F 9 drop the DOM
// node of the first <Html> created (the H1 ring label went missing); mounting after the parent's effect avoids it.
// drei stacks these labels up to z-index 16,777,271 by default, which put ring and arc numbers on top of the guided
// tour, the banner and the panel. Keep them in 0..40 so every overlay (banner 50+, tour 1000) draws above them.
// drei mounts the labels inside the element R3F listens on, so a click on a label would also reach the map as a click
// on whatever 3D object is behind it on screen (a click on Eastbrook's ring number focused Lakeview, #86). Clicks stop
// at the label; wheel and move events still pass, so zooming and hovering over a label work as before.
export const LABEL_Z_RANGE = [40, 0];
import React, { useEffect, useState } from 'react';
import { Html } from '@react-three/drei';

const stop = (e) => e.stopPropagation();
export const CLICK_EVENTS = Object.freeze({
  onPointerDown: stop,
  onPointerUp: stop,
  onClick: stop,
  onDoubleClick: stop,
  onContextMenu: stop,
});

/** Keeps clicks inside a label from reaching the 3D map underneath. */
export function LabelClicks({ children }) {
  return (
    <div className="pg-html-clicks" style={{ display: 'contents' }} {...CLICK_EVENTS}>
      {children}
    </div>
  );
}

export default function DeferredHtml({ children, ...props }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? (
    <Html zIndexRange={LABEL_Z_RANGE} {...props}>
      <LabelClicks>{children}</LabelClicks>
    </Html>
  ) : null;
}
