// Area: data and solver
// Core solver test: run against the SAME inputs the Rovo spike greedy planner uses, prove it:
//   (a) produces whole-case legs, (b) respects donor floors, (c) never uses blocked moves,
//   (d) keeps every hospital at or above safety stock when feasible, (e) is deterministic.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEMO_HOSPITALS,
  DEMO_ROUTES,
  SAFETY_STOCK_DAYS,
  DEMO_DRUG,
} from '../../src/p2-rovo/spike/demo-network.js';
import { proposeTransfers, PLANNER_LABEL } from '../../src/p3-data-solver/solver/transfer-solver.js';

// Build a Verifier-like output matching blocked-move.schema.json
function verificationFor({ safetyStockDays = SAFETY_STOCK_DAYS, caseSize = 20, blocked = [], hospitals = DEMO_HOSPITALS } = {}) {
  const ev = (section) => ({
    ruleId: `R-${section}`, policyId: 'PG-TR', section, citation: `PG-TR §${section}`,
    quote: '', source: 'test',
  });
  const donorLimits = hospitals.map((h) => {
    const floor = Math.ceil(safetyStockDays * h.dailyUseUnits);
    const spare = Math.max(0, h.stockUnits - floor);
    const maxDonateUnits = Math.floor(spare / caseSize) * caseSize;
    return { ...ev('2.2'), hospitalId: h.id, hospitalName: h.name, stockUnits: h.stockUnits, floorUnits: floor, maxDonateUnits, caseSize };
  });
  return {
    drugId: DEMO_DRUG.id,
    parameters: {
      safetyStockDays: { ...ev('2.1'), value: safetyStockDays },
      caseSize:        { ...ev('2.4'), value: caseSize },
    },
    blockedMoves: blocked.map((b) => ({ ...ev('3.2'), ...b, drugId: DEMO_DRUG.id, reason: b.reason ?? 'blocked' })),
    donorLimits,
    allowances: [], requirements: [], guardrails: [], notChecked: [], problems: [], rulesChecked: [], policiesRead: [],
  };
}

function hospitalsForSolver() {
  return DEMO_HOSPITALS.map((h) => ({
    hospitalId: h.id, hospitalName: h.name, stockUnits: h.stockUnits, dailyUseUnits: h.dailyUseUnits,
  }));
}

test('solver returns the Rovo-compatible plan shape', () => {
  const plan = proposeTransfers({
    hospitals: hospitalsForSolver(),
    routes: DEMO_ROUTES,
    verification: verificationFor(),
  });
  assert.equal(plan.planner, PLANNER_LABEL);
  assert.equal(plan.caseSize, 20);
  assert.equal(plan.safetyStockDays, SAFETY_STOCK_DAYS);
  assert.ok(Array.isArray(plan.legs));
  assert.ok(Array.isArray(plan.outcome));
  assert.ok(plan.objective);
});

test('every leg is a whole number of cases, uses a known route and never a blocked one', () => {
  const blocked = [{ from: 'H4', to: 'H2', reason: 'Hillcrest→Riverside cold-chain (PG-CC §3.2)' }];
  const plan = proposeTransfers({
    hospitals: hospitalsForSolver(),
    routes: DEMO_ROUTES,
    verification: verificationFor({ blocked }),
  });
  for (const leg of plan.legs) {
    assert.equal(leg.units % 20, 0, `leg not whole cases: ${leg.from}->${leg.to} ${leg.units}`);
    assert.ok(leg.units > 0);
    assert.notEqual(`${leg.from}->${leg.to}`, 'H4->H2'); // blocked
  }
});

test('donors never give more than their spare capacity (floor preserved)', () => {
  const v = verificationFor();
  const plan = proposeTransfers({ hospitals: hospitalsForSolver(), routes: DEMO_ROUTES, verification: v });
  const given = new Map();
  for (const l of plan.legs) given.set(l.from, (given.get(l.from) ?? 0) + l.units);
  const limitsById = new Map(v.donorLimits.map((d) => [d.hospitalId, d.maxDonateUnits]));
  for (const h of DEMO_HOSPITALS) {
    const g = given.get(h.id) ?? 0;
    assert.ok(g <= (limitsById.get(h.id) ?? 0), `${h.id}: gave ${g} > cap ${limitsById.get(h.id)}`);
    // And explicitly: donor's post-plan stock stays above its own safety floor.
    const after = h.stockUnits - g;
    const floor = SAFETY_STOCK_DAYS * h.dailyUseUnits;
    assert.ok(g === 0 || after >= floor - 0.0001, `${h.id}: after ${after} < floor ${floor}`);
  }
});

test('recipients are brought to or above safety stock when feasible', () => {
  const v = verificationFor();
  const plan = proposeTransfers({ hospitals: hospitalsForSolver(), routes: DEMO_ROUTES, verification: v });
  const received = new Map();
  const given = new Map();
  for (const l of plan.legs) {
    received.set(l.to, (received.get(l.to) ?? 0) + l.units);
    given.set(l.from, (given.get(l.from) ?? 0) + l.units);
  }
  for (const h of DEMO_HOSPITALS) {
    const after = h.stockUnits + (received.get(h.id) ?? 0) - (given.get(h.id) ?? 0);
    const dos = after / h.dailyUseUnits;
    // Spike network has 2 hospitals start below safety (H1=1.5d, H2=1.5d).
    // Lakeview+Hillcrest+Eastbrook together have plenty of spare, so plan should clear them.
    assert.ok(dos >= SAFETY_STOCK_DAYS - 0.1, `${h.id} ended at ${dos.toFixed(2)} days`);
  }
});

test('same inputs give identical plans (determinism)', () => {
  const a = proposeTransfers({ hospitals: hospitalsForSolver(), routes: DEMO_ROUTES, verification: verificationFor() });
  const b = proposeTransfers({ hospitals: hospitalsForSolver(), routes: DEMO_ROUTES, verification: verificationFor() });
  assert.deepEqual(a.legs, b.legs);
  assert.deepEqual(a.outcome, b.outcome);
});

test('no safety stock in parameters → error, no legs', () => {
  const v = verificationFor();
  v.parameters.safetyStockDays = undefined;
  const plan = proposeTransfers({ hospitals: hospitalsForSolver(), routes: DEMO_ROUTES, verification: v });
  assert.deepEqual(plan.legs, []);
  assert.ok(plan.error);
});

// ---- never worse than doing nothing (the TP-4a34a76c bug: Eastbrook drained, Hillcrest unused) ----
import { compareToDoNothing } from '../../src/p2-rovo/verifier/do-nothing-check.js';
import { findTransfer } from '../../src/p2-rovo/actions/find-transfer.js';
import { HORIZON_DAYS } from '../../src/p3-data-solver/solver/transfer-solver.js';

test('seeded network: every hospital lasts the whole 7 days, the donor with the most spare gives most, donors stay well above their floor', async () => {
  const r = await findTransfer({}, undefined, { getApproval: async () => null });
  assert.deepEqual(
    r.legs.map((l) => `${l.from}->${l.to} ${l.units}`),
    ['H4->H1 444', 'H3->H2 276', 'H4->H2 60', 'H3->H5 24'],
    'Hillcrest → Northside, both donors → Riverside (Hillcrest by temperature-controlled van, PG-CC §3.2), Lakeview tops up Eastbrook',
  );
  const given = new Map();
  const received = new Map();
  for (const l of r.legs) {
    given.set(l.from, (given.get(l.from) ?? 0) + l.units);
    received.set(l.to, (received.get(l.to) ?? 0) + l.units);
  }
  for (const id of given.keys()) assert.ok(!received.has(id), `${id} gives or receives, never both`);
  assert.ok(given.get('H4') > given.get('H3'), 'Hillcrest (14 days) gives more than Lakeview (12.9 days)');
  assert.equal(given.get('H5') ?? 0, 0, "Eastbrook Children's (6.5 days) doesn't give");
  const days = new Map(r.outcome.map((o) => [o.hospitalId, o.daysOfSupplyWithPlan]));
  for (const o of r.outcome) assert.ok(o.daysOfSupplyWithPlan > HORIZON_DAYS, `${o.hospitalName} lasts the whole ${HORIZON_DAYS} days`);
  for (const donor of given.keys()) assert.ok(days.get(donor) >= HORIZON_DAYS + 1, `${donor} keeps more than a week, far above its 3-day floor`);
  for (const d of r.timeline.days) assert.equal(d.outWithPlan, 0, `no hospital out of stock on day ${d.day}`);
  assert.deepEqual(r.timeline.worseOn, []);
  assert.deepEqual(r.timeline.soonerWithPlan, []);
});

test('the donor with the most days of supply gives first, until it is down to the next donor', () => {
  const net = [
    { id: 'H1', name: 'Northside General', stockUnits: 120, dailyUseUnits: 80 },
    { id: 'H3', name: 'Lakeview Community Hospital', stockUnits: 900, dailyUseUnits: 70 },
    { id: 'H4', name: 'Hillcrest Regional', stockUnits: 1400, dailyUseUnits: 100 },
  ];
  const hospitals = net.map((h) => ({ hospitalId: h.id, hospitalName: h.name, stockUnits: h.stockUnits, dailyUseUnits: h.dailyUseUnits }));
  const plan = proposeTransfers({ hospitals, routes: DEMO_ROUTES, verification: verificationFor({ caseSize: 12, hospitals: net }) });
  const given = Object.fromEntries(plan.legs.map((l) => [l.from, l.units]));
  const days = Object.fromEntries(plan.outcome.map((o) => [o.hospitalId, o.daysOfSupplyWithPlan]));
  // Lakeview → Northside is the cheaper trip (1.5 h vs 3 h), but Hillcrest has more to spare, so it gives more and
  // both donors end within a day of each other instead of Lakeview being drained.
  assert.ok(given.H4 > given.H3, `Hillcrest ${given.H4} > Lakeview ${given.H3}`);
  assert.ok(Math.abs(days.H4 - days.H3) <= 1, `donors end level: ${days.H4} and ${days.H3} days`);
  assert.ok(days.H1 > HORIZON_DAYS);
  assert.equal(plan.objective.horizonDays, HORIZON_DAYS);
});

test('a donor keeps 7 days unless another hospital is below safety stock; then it gives only what safety stock needs', () => {
  const net = [
    { id: 'H1', name: 'Northside General', stockUnits: 120, dailyUseUnits: 80 },
    { id: 'H2', name: 'Riverside Medical Center', stockUnits: 300, dailyUseUnits: 60 },
    { id: 'H3', name: 'Lakeview Community Hospital', stockUnits: 600, dailyUseUnits: 70 },
  ];
  const hospitals = net.map((h) => ({ hospitalId: h.id, hospitalName: h.name, stockUnits: h.stockUnits, dailyUseUnits: h.dailyUseUnits }));
  const plan = proposeTransfers({ hospitals, routes: DEMO_ROUTES, verification: verificationFor({ caseSize: 12, hospitals: net }) });
  // Lakeview (8.6 days) spares 96 bags above a week; Northside (1.5 days) needs 120 to reach safety stock, so Lakeview
  // gives 120 (ending at 6.9 days), not the 252 that would level all three hospitals at about 5 days.
  assert.deepEqual(plan.legs.map((l) => `${l.from}->${l.to} ${l.units}`), ['H3->H1 120']);
  assert.deepEqual(plan.shortfalls, []);
  // Safety stock comes first, so Lakeview now runs out inside the week (day 6.9); the Rovo agent's Verifier says so in the answer.
  const check = compareToDoNothing({ hospitals, legs: plan.legs, horizonDays: HORIZON_DAYS });
  assert.deepEqual(check.worseOn.map((w) => [w.day, w.hospitals]), [[6.9, ['Lakeview Community Hospital']]]);

  // With a little more stock, Lakeview gives only what it has above a week.
  const more = net.map((h) => (h.id === 'H3' ? { ...h, stockUnits: 800 } : h));
  const h2 = more.map((h) => ({ hospitalId: h.id, hospitalName: h.name, stockUnits: h.stockUnits, dailyUseUnits: h.dailyUseUnits }));
  const p2 = proposeTransfers({ hospitals: h2, routes: DEMO_ROUTES, verification: verificationFor({ caseSize: 12, hospitals: more }) });
  assert.ok(p2.outcome.find((o) => o.hospitalId === 'H3').daysOfSupplyWithPlan >= HORIZON_DAYS, 'Lakeview keeps a week');
  assert.deepEqual(p2.shortfalls, []);
});

test('when no hospital lasts 7 days, safety stock still comes first: hospitals above it give, down to their floor', () => {
  const tight = [
    { id: 'H1', name: 'Northside General', stockUnits: 120, dailyUseUnits: 80 },
    { id: 'H2', name: 'Riverside Medical Center', stockUnits: 90, dailyUseUnits: 60 },
    { id: 'H3', name: 'Lakeview Community Hospital', stockUnits: 400, dailyUseUnits: 70 },
    { id: 'H4', name: 'Hillcrest Regional', stockUnits: 500, dailyUseUnits: 100 },
    { id: 'H5', name: "Eastbrook Children's Hospital", stockUnits: 200, dailyUseUnits: 40 },
  ];
  const hospitals = tight.map((h) => ({ hospitalId: h.id, hospitalName: h.name, stockUnits: h.stockUnits, dailyUseUnits: h.dailyUseUnits }));
  const verification = verificationFor({ caseSize: 12, hospitals: tight, blocked: [{ from: 'H4', to: 'H2' }] });
  const plan = proposeTransfers({ hospitals, routes: DEMO_ROUTES, verification });
  assert.deepEqual(plan.shortfalls, [], 'every hospital reaches safety stock');
  for (const o of plan.outcome) assert.ok(o.daysOfSupplyWithPlan >= SAFETY_STOCK_DAYS, o.hospitalName);
  // Here a donor has to run out sooner than it would doing nothing; the Rovo agent's check reports it instead of hiding it.
  const check = compareToDoNothing({ hospitals, legs: plan.legs, horizonDays: HORIZON_DAYS });
  assert.ok(check.soonerWithPlan.length > 0);
});
