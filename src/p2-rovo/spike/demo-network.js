// Area: Rovo agents
// SPIKE-ONLY synthetic data so the first Rovo actions run before the records module's seed (data/seed/) and
// The data module's days-of-supply model exist. Delete this file once both land (target: Dec 16 gate).
// Synthetic: these hospitals are not real. Shaped so two hospitals run out within 48 h (plan, Data section).

export const SPIKE_SOURCE = "PharmaGuard's built-in synthetic demo network";

export const SAFETY_STOCK_DAYS = 3;

export const DEMO_DRUG = {
  id: 'iv-sodium-chloride-0-9-1000ml',
  name: 'Sodium chloride 0.9% injection, 1000 mL bag',
  temperatureClass: 'CRT', // controlled room temperature (PG-CC §2.1)
  controlled: false, // not a Schedule II–V drug (PG-CS)
};

export const DEMO_HOSPITALS = [
  { id: 'H1', name: 'Northside General', stockUnits: 120, dailyUseUnits: 80 },
  { id: 'H2', name: 'Riverside Medical Center', stockUnits: 90, dailyUseUnits: 60 },
  { id: 'H3', name: 'Lakeview Community Hospital', stockUnits: 900, dailyUseUnits: 70 },
  { id: 'H4', name: 'Hillcrest Regional', stockUnits: 1400, dailyUseUnits: 100 },
  { id: 'H5', name: 'Eastbrook Children\'s Hospital', stockUnits: 260, dailyUseUnits: 40 },
];

// Same routes, transit times and vehicles as PG-CC Appendix A (data/policies/02-cold-chain-limits.md);
// a test keeps them in step. bothWays = the route is listed with ↔.
export const DEMO_ROUTES = [
  { from: 'H3', to: 'H1', transitHours: 1.5, vehicle: 'tc-van', bothWays: false },
  { from: 'H3', to: 'H2', transitHours: 2.5, vehicle: 'tc-van', bothWays: false },
  { from: 'H4', to: 'H1', transitHours: 3.0, vehicle: 'tc-van', bothWays: false },
  { from: 'H4', to: 'H2', transitHours: 4.0, vehicle: 'standard-courier', bothWays: false },
  { from: 'H5', to: 'H1', transitHours: 1.0, vehicle: 'standard-courier', bothWays: false },
  { from: 'H5', to: 'H2', transitHours: 1.5, vehicle: 'standard-courier', bothWays: false },
  { from: 'H1', to: 'H2', transitHours: 1.0, vehicle: 'standard-courier', bothWays: true },
  { from: 'H3', to: 'H4', transitHours: 2.0, vehicle: 'tc-van', bothWays: true },
  { from: 'H3', to: 'H5', transitHours: 2.0, vehicle: 'standard-courier', bothWays: true },
  { from: 'H4', to: 'H5', transitHours: 3.5, vehicle: 'tc-van', bothWays: true },
];
