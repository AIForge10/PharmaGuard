// Owner: P1 · 3D map
// Keeps 3D label text inside the glyphs of the bundled Inter latin font, so troika never asks its CDN for a fallback.
// SAFE_RANGES is the cmap of @fontsource/inter/files/inter-latin-600-normal.woff (checked glyph by glyph): printable
// ASCII, Latin-1 except the soft hyphen, Œœ, and the punctuation Inter actually ships (– — ‘ ’ ‚ “ ” „ • … ′ ″ ‹ › ⁄ € ™ −).
// The fontsource unicode-range (U+2000-206F) is wider than the glyphs, so it must not be used here.
// Anything else becomes LABEL_REPLACEMENT; whitespace and control characters become a plain space.

export const LABEL_REPLACEMENT = '?';
export const LABEL_MAX_LENGTH = 40;

const SAFE_RANGES = [
  [0x20, 0x7e],
  [0xa0, 0xac],
  [0xae, 0xff],
  [0x152, 0x153],
  [0x2013, 0x2014],
  [0x2018, 0x201a],
  [0x201c, 0x201e],
  [0x2022, 0x2022],
  [0x2026, 0x2026],
  [0x2032, 0x2033],
  [0x2039, 0x203a],
  [0x2044, 0x2044],
  [0x20ac, 0x20ac],
  [0x2122, 0x2122],
  [0x2212, 0x2212],
];

export const isLabelSafe = (codePoint) => SAFE_RANGES.some(([lo, hi]) => codePoint >= lo && codePoint <= hi);

// Text for a <Label>: string-coerced, whitespace collapsed, unsupported characters replaced, long names truncated.
export function labelText(value) {
  if (value == null) return '';
  let out = '';
  for (const ch of String(value)) {
    const cp = ch.codePointAt(0);
    if (/\s/u.test(ch) || cp < 0x20 || (cp >= 0x7f && cp < 0xa0)) out += ' ';
    else out += isLabelSafe(cp) ? ch : LABEL_REPLACEMENT;
  }
  out = out.replace(/ +/g, ' ').trim();
  const chars = [...out];
  return chars.length > LABEL_MAX_LENGTH ? `${chars.slice(0, LABEL_MAX_LENGTH - 1).join('').trimEnd()}…` : out;
}
