// Owner: P2 · Rovo agents
// Days of supply for the agent's answers, over a network object: the seeded one from network/network-source.js,
// or DEMO_NETWORK (the built-in demo copy) before the site is seeded. Every function defaults to DEMO_NETWORK.
import { DEMO_DRUG, DEMO_HOSPITALS, DEMO_ROUTES, SAFETY_STOCK_DAYS, SPIKE_SOURCE } from './demo-network.js';

export const DEMO_NETWORK = {
  drug: DEMO_DRUG,
  hospitals: DEMO_HOSPITALS,
  routes: DEMO_ROUTES,
  safetyStockDays: SAFETY_STOCK_DAYS,
  seeded: false,
  source: SPIKE_SOURCE,
  summary: "Stock and routes from PharmaGuard's built-in demo network.",
};

const round1 = (n) => Math.round(n * 10) / 10;

// green: at or above 2x safety stock · amber: at or above safety stock · red: below safety stock
export function supplyStatus(daysOfSupply, safetyDays = SAFETY_STOCK_DAYS) {
  if (daysOfSupply < safetyDays) return 'red';
  if (daysOfSupply < safetyDays * 2) return 'amber';
  return 'green';
}

export function daysOfSupplyFor(hospital, net = DEMO_NETWORK) {
  const days = hospital.dailyUseUnits > 0 ? hospital.stockUnits / hospital.dailyUseUnits : Infinity;
  return {
    hospitalId: hospital.id,
    hospitalName: hospital.name,
    drug: net.drug.name,
    stockUnits: hospital.stockUnits,
    dailyUseUnits: hospital.dailyUseUnits,
    daysOfSupply: round1(days),
    safetyStockDays: net.safetyStockDays,
    status: supplyStatus(days, net.safetyStockDays),
    source: net.source,
  };
}

export function networkSupply(net = DEMO_NETWORK) {
  return net.hospitals.map((h) => daysOfSupplyFor(h, net)).sort((a, b) => a.daysOfSupply - b.daysOfSupply);
}

export function findHospital(query, net = DEMO_NETWORK) {
  if (!query) return undefined;
  const q = String(query).trim().toLowerCase();
  return net.hospitals.find((h) => h.id.toLowerCase() === q || h.name.toLowerCase().includes(q));
}

// Everything the Policy Verifier and the transfer planner need about the network, in one object.
export function networkInput(net = DEMO_NETWORK) {
  return { drug: net.drug, hospitals: networkSupply(net), routes: net.routes };
}
