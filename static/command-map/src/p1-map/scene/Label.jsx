// Owner: P1 · 3D map
// Camera-facing 3D label (drei Billboard + Text) in the bundled Inter font. Never fetches a font from another origin.
import { LABEL_FONT_URL } from './textConfig.js'; // side effect: configures troika before the first Text request
import React, { Suspense } from 'react';
import { Billboard, Text } from './textPrimitives.js';
import { labelText } from './labelText.js';

export const LABEL_COLOR = '#e2e8f0';
export const LABEL_OUTLINE = '#0b1220';

export default function Label({ text, position = [0, 0, 0], color = LABEL_COLOR, fontSize = 0.55, name = 'label' }) {
  const content = labelText(text);
  if (!content) return null;
  return (
    <Billboard position={position} name={name}>
      {/* drei Text suspends while the font loads; keep that local so the rest of the scene renders at once. */}
      <Suspense fallback={null}>
        <Text
          font={LABEL_FONT_URL}
          fontSize={fontSize}
          color={color}
          anchorX="center"
          anchorY="bottom"
          outlineWidth={fontSize * 0.08}
          outlineColor={LABEL_OUTLINE}
        >
          {content}
        </Text>
      </Suspense>
    </Billboard>
  );
}
