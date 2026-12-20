// Owner: P2 · Rovo agents
// Days of supply for the agent's answers, over a network object: the seeded one from network/network-source.js,
// or DEMO_NETWORK (the built-in demo copy) before the site is seeded. Every function defaults to DEMO_NETWORK.
import { DEMO_DRUG, DEMO_HOSPITALS, DEMO_ROUTES, SAFETY_STOCK_DAYS, SPIKE_SOURCE } from './demo-network.js';
import { cityOfHospital } from '../network/regions.js';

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

const rawDays = (h) => (h.dailyUseUnits > 0 ? h.stockUnits / h.dailyUseUnits : Infinity);

export function networkSupply(net = DEMO_NETWORK) {
  // Rank by unrounded days so two hospitals that both display 1.5 d still have a true first-to-run-out.
  return net.hospitals.map((h) => daysOfSupplyFor(h, net)).sort((a, b) => rawDays(a) - rawDays(b) || a.daysOfSupply - b.daysOfSupply);
}

export function findHospital(query, net = DEMO_NETWORK) {
  if (!query) return undefined;
  const q = String(query).trim().toLowerCase();
  return net.hospitals.find((h) => {
    const city = String(h.city ?? cityOfHospital(h.id) ?? '').toLowerCase();
    return h.id.toLowerCase() === q || h.name.toLowerCase().includes(q) || city === q;
  });
}

// Everything the Policy Verifier and the transfer planner need about the network, in one object.
export function networkInput(net = DEMO_NETWORK) {
  return { drug: net.drug, hospitals: networkSupply(net), routes: net.routes };
}

// Signed-in Forge callers see full names. Keep the offline API's compact route IDs for existing consumers.
export function routeDescription(hospitals, context) {
  if (!context?.accountId && !context?.principal?.accountId) {
    return ({ from, to, citation }) => `${from} → ${to} (${citation})`;
  }
  const names = new Map(hospitals.map((h) => [h.hospitalId, h.hospitalName]));
  return ({ from, to, citation }) => `${names.get(from) ?? from} → ${names.get(to) ?? to} (${citation})`;
}
