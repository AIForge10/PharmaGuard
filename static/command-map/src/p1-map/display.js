// Area: 3D map
// What the map prints for a projected hospital. Days are rounded to one decimal like the Rovo agent's answers, except when rounding
// would cross the threshold that decides the colour (2.975 d is red, but rounds to "3.0"): then round down, so the
// number on screen never contradicts its ring.
const floor1 = (n) => Math.floor(n * 10) / 10;

export function displayDays({ stockUnits, dailyUseUnits, daysOfSupply, status }, safetyStockDays) {
  if (!Number.isFinite(daysOfSupply) || !(dailyUseUnits > 0)) return daysOfSupply;
  const raw = stockUnits / dailyUseUnits;
  const crossesRed = status === 'red' && daysOfSupply >= safetyStockDays;
  const crossesAmber = status === 'amber' && daysOfSupply >= safetyStockDays * 2;
  return crossesRed || crossesAmber ? floor1(raw) : daysOfSupply;
}

// Short countdown under a ring: hours left while it matters (under 3 days), or "Out of stock".
// Hours come from unrounded stock ÷ daily use so they match the banner and the hospital cards.
export function ringCaption({ daysOfSupply, stockUnits, dailyUseUnits, stockedOut }) {
  if (stockedOut) return 'Out of stock';
  const days = dailyUseUnits > 0 && Number.isFinite(stockUnits) ? stockUnits / dailyUseUnits : daysOfSupply;
  if (!Number.isFinite(days) || days >= 3) return null;
  return `${Math.max(1, Math.round(days * 24))} h left`;
}
