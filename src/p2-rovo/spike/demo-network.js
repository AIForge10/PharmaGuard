// Owner: P2 · Rovo agents
// SPIKE-ONLY synthetic data so the first Rovo actions run before P4's seed (data/seed/) and
// P3's days-of-supply model exist. Delete this file once both land (target: Dec 16 gate).
// Synthetic: these hospitals are not real. Shaped so two hospitals run out within 48 h (plan, Data section).

export const SPIKE_SOURCE = 'synthetic spike fixture (src/p2-rovo/spike/demo-network.js)';

export const SAFETY_STOCK_DAYS = 3;

export const DEMO_DRUG = {
  id: 'iv-sodium-chloride-0-9-1000ml',
  name: 'Sodium chloride 0.9% injection, 1000 mL bag',
};

export const DEMO_HOSPITALS = [
  { id: 'H1', name: 'Northside General', stockUnits: 120, dailyUseUnits: 80 },
  { id: 'H2', name: 'Riverside Medical Center', stockUnits: 90, dailyUseUnits: 60 },
  { id: 'H3', name: 'Lakeview Community Hospital', stockUnits: 900, dailyUseUnits: 70 },
  { id: 'H4', name: 'Hillcrest Regional', stockUnits: 1400, dailyUseUnits: 100 },
  { id: 'H5', name: 'Eastbrook Children\'s Hospital', stockUnits: 260, dailyUseUnits: 40 },
];
