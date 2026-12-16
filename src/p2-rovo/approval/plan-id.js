// Owner: P2 · Rovo agents
// A short, deterministic ID for a transfer plan ("TP-1a2b3c4d"), built from the drug and the legs. find-transfer
// returns it; approve-plan recomputes the current plan and only approves when the IDs match, so nobody approves a
// plan that changed after the pharmacist reviewed it.

function fnv1a(text, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function planIdFor(drugId, legs) {
  const canonical = [drugId, ...legs.map((l) => `${l.from}>${l.to}:${l.units}`).sort()].join('|');
  return `TP-${fnv1a(canonical, 0x811c9dc5)}`;
}
