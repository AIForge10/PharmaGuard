// Owner: P2 · Rovo agents
// SPIKE-ONLY: temporary days-of-supply view used by the first actions.
// Replace with P3's model (src/p3-data-solver/model/days-of-supply.js) once it exists.
import { DEMO_DRUG, DEMO_HOSPITALS, DEMO_ROUTES, SAFETY_STOCK_DAYS, SPIKE_SOURCE } from './demo-network.js';

const round1 = (n) => Math.round(n * 10) / 10;

// green: at or above 2x safety stock · amber: at or above safety stock · red: below safety stock
export function supplyStatus(daysOfSupply, safetyDays = SAFETY_STOCK_DAYS) {
  if (daysOfSupply < safetyDays) return 'red';
  if (daysOfSupply < safetyDays * 2) return 'amber';
  return 'green';
}

export function daysOfSupplyFor(hospital) {
  const days = hospital.dailyUseUnits > 0 ? hospital.stockUnits / hospital.dailyUseUnits : Infinity;
  return {
    hospitalId: hospital.id,
    hospitalName: hospital.name,
    drug: DEMO_DRUG.name,
    stockUnits: hospital.stockUnits,
    dailyUseUnits: hospital.dailyUseUnits,
    daysOfSupply: round1(days),
    safetyStockDays: SAFETY_STOCK_DAYS,
    status: supplyStatus(days),
    source: SPIKE_SOURCE,
  };
}

export function networkSupply() {
  return DEMO_HOSPITALS.map(daysOfSupplyFor).sort((a, b) => a.daysOfSupply - b.daysOfSupply);
}

export function findHospital(query) {
  if (!query) return undefined;
  const q = String(query).trim().toLowerCase();
  return DEMO_HOSPITALS.find((h) => h.id.toLowerCase() === q || h.name.toLowerCase().includes(q));
}

// Everything the Policy Verifier and the transfer planner need about the network, in one object.
export function networkInput() {
  return { drug: DEMO_DRUG, hospitals: networkSupply(), routes: DEMO_ROUTES };
}
