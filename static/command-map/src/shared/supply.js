// Area: 3D map
// Pure supply math for the map. No React, no Forge, no rounding surprises: every value here is display-only and is
// derived from the backend's own numbers (stock, daily use, plan legs), never invented.
//
// supplyStatus mirrors the Rovo agent's rule in src/p2-rovo/spike/supply-view.js exactly (a test keeps them identical):
//   red below safety stock · amber below 2× safety stock · green otherwise.

export const MAX_DAY = 7;
const HOURS_PER_DAY = 24;
const round1 = (n) => Math.round(n * 10) / 10;

export function supplyStatus(daysOfSupply, safetyDays) {
  if (daysOfSupply < safetyDays) return 'red';
  if (daysOfSupply < safetyDays * 2) return 'amber';
  return 'green';
}

export function daysOf(stockUnits, dailyUseUnits) {
  if (dailyUseUnits > 0) return stockUnits / dailyUseUnits;
  return stockUnits > 0 ? Infinity : 0;
}

// Ring fill in [0, 1]: full at 2× safety stock (the green threshold).
export function ringFill(daysOfSupply, safetyDays) {
  if (!(safetyDays > 0)) return 0;
  return Math.max(0, Math.min(1, daysOfSupply / (2 * safetyDays)));
}

// Stock-change events for one hospital: donors give when the leg departs (t = 0), recipients receive on arrival.
function eventsFor(hospitalId, legs) {
  const events = [];
  for (const l of legs) {
    if (l.from === hospitalId) events.push({ t: 0, delta: -l.units });
    if (l.to === hospitalId) events.push({ t: (l.transitHours ?? 0) / HOURS_PER_DAY, delta: l.units });
  }
  return events.sort((a, b) => a.t - b.t);
}

// Stock at `day` days from now. Use is continuous and stock never goes below zero (a stock-out loses that demand).
export function stockAt({ stockUnits, dailyUseUnits }, day, events = []) {
  let t = 0;
  let stock = stockUnits;
  for (const e of events) {
    if (e.t > day) break;
    stock = Math.max(0, stock - dailyUseUnits * (e.t - t)) + e.delta;
    t = e.t;
  }
  return Math.max(0, stock - dailyUseUnits * (day - t));
}

// Every hospital's projected supply at `day` under a scenario.
//   hospitals: [{ hospitalId, hospitalName, stockUnits, dailyUseUnits }]
//   legs:      plan legs [{ from, to, units, transitHours }] (ignored when mode is 'doNothing')
export function projectSupply({ hospitals, legs = [], day = 0, mode = 'doNothing', safetyStockDays }) {
  const d = Math.max(0, Math.min(MAX_DAY, day));
  return hospitals.map((h) => {
    const events = mode === 'plan' ? eventsFor(h.hospitalId, legs) : [];
    const stock = stockAt(h, d, events);
    const days = daysOf(stock, h.dailyUseUnits);
    return {
      hospitalId: h.hospitalId,
      hospitalName: h.hospitalName,
      stockUnits: round1(stock),
      dailyUseUnits: h.dailyUseUnits,
      daysOfSupply: Number.isFinite(days) ? round1(days) : days,
      status: supplyStatus(days, safetyStockDays),
      stockedOut: stock <= 0 && h.dailyUseUnits > 0,
    };
  });
}

// First day (within MAX_DAY) a hospital runs out under a scenario, or null. Unrounded, so hours on the
// banner, rings and cards all come from the same stock ÷ daily use (Brazos 100/70 is 34 h, not 36 h).
export function stockOutDay(hospital, legs = [], mode = 'doNothing') {
  if (!(hospital.dailyUseUnits > 0)) return null;
  if (hospital.stockUnits <= 0) return 0;
  if (mode !== 'plan') {
    const day = hospital.stockUnits / hospital.dailyUseUnits;
    return day <= MAX_DAY ? day : null;
  }
  const events = eventsFor(hospital.hospitalId, legs);
  for (let step = 0; step <= MAX_DAY * HOURS_PER_DAY; step += 1) {
    const day = step / HOURS_PER_DAY;
    if (stockAt(hospital, day, events) <= 0) return day;
  }
  return null;
}
