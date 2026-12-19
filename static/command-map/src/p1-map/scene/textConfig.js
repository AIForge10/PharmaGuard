// Owner: P1 · 3D map
// One-time troika text setup for 3D labels: bundled Inter font, typesetting on the main thread, no CDN fonts.
// Import this module (for its side effect) before the first <Text> renders; Label.jsx does so.
//
// What troika-three-text 0.52.5 does (dist/troika-three-text.esm.js):
// - CONFIG.defaultFontURL is null and CONFIG.unicodeFontsURL is null. When a character is not covered by any
//   configured font (or no font is configured at all), troika's unicode-font-resolver fetches codepoint data and a
//   fallback .woff from its hard-coded default `https://cdn.jsdelivr.net/gh/lojjic/unicode-font-resolver@v1.0.1/...`.
// - Pointing unicodeFontsURL elsewhere does not disable this: if the custom URL fails, the resolver logs
//   "trying default CDN" and retries jsdelivr. There is no config switch to turn the fallback off.
// - So the guarantee is that the fallback never runs: (1) defaultFontURL and every <Text font> are the bundled Inter
//   latin woff, so the font list is never empty; (2) labelText() keeps label text inside Inter latin's glyph range.
// - The fontsource unicode-range for "latin" (U+2000-206F etc.) is wider than the glyphs in the woff; labelText.js
//   uses the woff's real cmap.
// - useWorker: false typesets on the main thread, so troika does not build a blob: worker for it (Forge's CSP may not
//   allow worker-src blob:). Other troika worker modules (font resolver, JS SDF fallback when WebGL SDF fails) go
//   through troika-worker-utils, which probes blob: worker support first and falls back to the main thread.
// The jsdelivr string literal still ships inside the bundled troika code; with (1) and (2) it is never requested.
import { configureTextBuilder } from 'troika-three-text';
import interLatin600 from '@fontsource/inter/files/inter-latin-600-normal.woff?url';

export const LABEL_FONT_URL = interLatin600;

export const LABEL_TEXT_CONFIG = Object.freeze({ defaultFontURL: LABEL_FONT_URL, useWorker: false });

// Exported for tests; runs once at import. troika ignores (with a warning) any call after its first font request.
export function configureLabelText(configure = configureTextBuilder) {
  configure({ ...LABEL_TEXT_CONFIG });
}

configureLabelText();
