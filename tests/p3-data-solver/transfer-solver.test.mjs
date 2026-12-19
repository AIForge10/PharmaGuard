// Owner: P3 · data and solver
// Core solver test: run against the SAME inputs the P2 spike greedy planner uses, prove it:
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

test('solver returns the P2-compatible plan shape', () => {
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
import { KEEP_DAYS } from '../../src/p3-data-solver/solver/transfer-solver.js';

test('seeded network: donors with the most supply give, and no hospital runs out sooner than doing nothing', async () => {
  const r = await findTransfer({});
  const given = new Map();
  for (const l of r.legs) given.set(l.from, (given.get(l.from) ?? 0) + l.units);
  assert.equal(given.get('H5') ?? 0, 0, "Eastbrook Children's (6.5 days) keeps its stock");
  assert.ok((given.get('H4') ?? 0) > 0, 'Hillcrest (14 days) gives');
  const days = new Map(r.outcome.map((o) => [o.hospitalId, o.daysOfSupplyWithPlan]));
  assert.ok(days.get('H1') >= 2 * SAFETY_STOCK_DAYS && days.get('H2') >= 2 * SAFETY_STOCK_DAYS, 'recipients reach twice safety stock, not just the line');
  for (const donor of given.keys()) assert.ok(days.get(donor) >= KEEP_DAYS, `${donor} keeps a week of supply`);
  assert.deepEqual(r.timeline.worseOn, []);
  assert.deepEqual(r.timeline.soonerWithPlan, []);
  for (const d of r.timeline.days) assert.ok(d.outWithPlan <= d.outDoingNothing, `day ${d.day}`);
  assert.deepEqual(r.timeline.days.find((d) => d.day === 4), { day: 4, outWithPlan: 0, outDoingNothing: 2 });
});

test('when donors are short, safety stock still comes first: a donor may give below a week, down to its floor', () => {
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
  // Here a donor has to run out sooner than it would doing nothing; P2's check reports it instead of hiding it.
  const check = compareToDoNothing({ hospitals, legs: plan.legs, horizonDays: KEEP_DAYS });
  assert.ok(check.soonerWithPlan.length > 0);
});
