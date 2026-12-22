// Area: 3D map
// Pure selectors over the map store state (no React). Every selector returns a safe empty value while the store is
// still loading (network / supply / plan / policy are null), so panels can render before data arrives.
import { MAX_DAY, projectSupply, stockOutDay } from '../shared/supply.js';

const DEFAULT_SAFETY_STOCK_DAYS = 3;
const EMPTY = Object.freeze([]);

const fmt1 = (n) => String(Math.round(n * 10) / 10);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function selectSafetyStockDays(state) {
  const fromNetwork = state?.network?.network?.safetyStockDays;
  if (Number.isFinite(fromNetwork) && fromNetwork > 0) return fromNetwork;
  const fromSupply = state?.supply?.hospitals?.[0]?.safetyStockDays;
  if (Number.isFinite(fromSupply) && fromSupply > 0) return fromSupply;
  return DEFAULT_SAFETY_STOCK_DAYS;
}

// Supply rows in the network's hospital order; hospitals the network does not list keep their supply order at the end.
export function selectHospitalsInput(state) {
  const rows = state?.supply?.hospitals;
  if (!Array.isArray(rows) || rows.length === 0) return EMPTY;
  const order = (state?.network?.network?.hospitals ?? []).map((h) => h.id);
  const rank = (id) => {
    const i = order.indexOf(id);
    return i === -1 ? order.length : i;
  };
  return rows
    .map((h, i) => ({ h, i }))
    .sort((a, b) => rank(a.h.hospitalId) - rank(b.h.hospitalId) || a.i - b.i)
    .map(({ h }) => ({
      hospitalId: h.hospitalId,
      hospitalName: h.hospitalName ?? h.hospitalId,
      stockUnits: Number(h.stockUnits) || 0,
      dailyUseUnits: Number(h.dailyUseUnits) || 0,
      source: h.source ?? null,
    }));
}

export function selectPlanId(state) {
  return state?.plan?.planId ?? null;
}

function allLegs(state) {
  const legs = state?.plan?.legs;
  return Array.isArray(legs) ? legs : EMPTY;
}

// Legs drawn on the map: only in plan mode.
export function selectPlanLegs(state) {
  return state?.mode === 'plan' ? allLegs(state) : EMPTY;
}

// Blocked moves are shown in both modes (they explain why the plan avoids a route).
export function selectBlockedMoves(state) {
  const blocked = state?.policy?.blockedMoves;
  return Array.isArray(blocked) ? blocked : EMPTY;
}

// Routes policy allows only with another vehicle (the Rovo agent's check-policy `vehicleChanges`, PG-CC §3.2).
export function selectVehicleRules(state) {
  const rules = state?.policy?.vehicleChanges;
  return Array.isArray(rules) ? rules : EMPTY;
}

export function selectProjection(state) {
  const hospitals = selectHospitalsInput(state);
  if (hospitals.length === 0) return EMPTY;
  return projectSupply({
    hospitals,
    legs: allLegs(state),
    day: state?.day ?? 0,
    mode: state?.mode === 'plan' ? 'plan' : 'doNothing',
    safetyStockDays: selectSafetyStockDays(state),
  });
}

// "Today · do nothing: 0 hospitals out of stock, 2 below safety stock". belowSafety counts hospitals that still have
// stock but are under safety stock (status red); out-of-stock hospitals are counted only once, as out of stock.
export function selectSummary(state) {
  const projection = selectProjection(state);
  const total = projection.length;
  const outOfStock = projection.filter((h) => h.stockedOut).length;
  const belowSafety = projection.filter((h) => !h.stockedOut && h.status === 'red').length;
  if (total === 0) return { outOfStock: 0, belowSafety: 0, total: 0, text: 'No supply data yet.' };
  const day = state?.day ?? 0;
  const when = day > 0 ? `Day ${fmt1(day)}` : 'Today';
  const planId = selectPlanId(state);
  const scenario = state?.mode === 'plan' && planId ? `with plan ${planId}` : 'do nothing';
  const resupply = selectResupply(state);
  const text =
    `${when}, ${scenario}: ${plural(outOfStock, 'hospital', 'hospitals')} out of stock, ` +
    `${belowSafety} below safety stock` +
    (resupply ? `. ${resupply.text}` : '');
  return { outOfStock, belowSafety, total, text };
}

// Days the whole network's stock lasts at its total daily use. A plan only moves stock, so no plan lasts longer.
export function selectNetworkDays(state) {
  const hospitals = selectHospitalsInput(state);
  const stock = hospitals.reduce((n, h) => n + h.stockUnits, 0);
  const use = hospitals.reduce((n, h) => n + h.dailyUseUnits, 0);
  return use > 0 ? Math.round((stock / use) * 10) / 10 : null;
}

// With the plan, once every transfer has arrived, the first day a hospital is below safety stock: from then on the
// network needs resupply, which no transfer plan can fix. Null in do-nothing mode, before that day, or if it never
// happens within MAX_DAY.
export function selectResupply(state) {
  if (state?.mode !== 'plan' || !state?.plan?.planId) return null;
  const hospitals = selectHospitalsInput(state);
  const legs = allLegs(state);
  if (hospitals.length === 0) return null;
  const safetyStockDays = selectSafetyStockDays(state);
  const arrived = Math.max(0, ...legs.map((l) => (Number(l.transitHours) || 0) / 24));
  let from = null;
  for (let hour = Math.ceil(arrived * 24); hour <= MAX_DAY * 24 && from === null; hour += 1) {
    const projection = projectSupply({ hospitals, legs, day: hour / 24, mode: 'plan', safetyStockDays });
    if (projection.some((h) => h.status === 'red')) from = hour / 24;
  }
  if (from === null || (state.day ?? 0) < from) return null;
  const networkDays = selectNetworkDays(state);
  return {
    day: Math.round(from * 10) / 10,
    networkDays,
    text:
      `The network needs resupply from day ${fmt1(from)}: the plan shares out the network's ` +
      `${fmt1(networkDays)} days of stock and cannot add more`,
  };
}

// Why a transfer goes to its hospital, in one line from the plan's own outcome (days of supply without and with the
// plan). A hospital already green ("Enough stock") still receives stock when it would not last the plan's horizon.
export function legReason(leg, state) {
  const outcome = state?.plan?.outcome;
  const row = Array.isArray(outcome) ? outcome.find((r) => r.hospitalId === leg?.to) : null;
  const before = Number(row?.daysOfSupplyDoNothing);
  const after = Number(row?.daysOfSupplyWithPlan);
  if (!Number.isFinite(before) || !Number.isFinite(after) || after <= before) return null;
  const name = String(row.hospitalName ?? leg.toName ?? leg.to).split(' ')[0];
  const horizon = state.plan.timeline?.horizonDays ?? MAX_DAY;
  const safety = selectSafetyStockDays(state);
  const brings = `the plan brings it to ${fmt1(after)} days`;
  if (before < safety) return `${name} has ${fmt1(before)} days of supply, below safety stock (${safety} days); ${brings}.`;
  if (before < horizon) {
    const today = before >= safety * 2 ? 'enough today but ' : '';
    return `Tops up ${name}: ${fmt1(before)} days is ${today}short of the ${horizon}-day plan; ${brings}.`;
  }
  return null;
}

// When each hospital runs out, with and without the plan (null = not within MAX_DAY, or no plan to compare).
export function selectStockOutComparison(state) {
  const hospitals = selectHospitalsInput(state);
  if (hospitals.length === 0) return EMPTY;
  const legs = allLegs(state);
  const hasPlan = Boolean(state?.plan);
  return hospitals.map((h) => ({
    hospitalId: h.hospitalId,
    hospitalName: h.hospitalName,
    doNothing: stockOutDay(h, legs, 'doNothing'),
    withPlan: hasPlan ? stockOutDay(h, legs, 'plan') : null,
  }));
}
