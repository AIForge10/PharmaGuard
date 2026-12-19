// Owner: P3 · data and solver · X-ray
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildSolverInputs } from '../../src/p3-data-solver/xray/solver-inputs.js';
import { traceNumber } from '../../src/p3-data-solver/xray/xray-data.js';

const now = () => new Date('2026-12-18T12:00:00Z');

function fixtures() {
  const plan = {
    planId: 'TP-abcd1234',
    drugId: 'iv-sodium-chloride-0-9-1000ml',
    planner: 'pharmaguard LP solver v1',
    safetyStockDays: 3,
    caseSize: 12,
    legs: [{ from: 'H3', to: 'H1', units: 84, cases: 7, transitHours: 1.5, vehicle: 'tc-van' }],
    shortfalls: [],
    outcome: [
      { hospitalId: 'H1', hospitalName: 'Northside General', daysOfSupplyDoNothing: 1.5, daysOfSupplyWithPlan: 2.6 },
    ],
    objective: { total: 350, shortfall: 0, transport: 350, lambda: 1000 },
  };
  const verification = {
    parameters: {
      safetyStockDays: { value: 3, citation: 'PG-TR §2.1', quote: 'Keep ≥3 days.', source: 'bundled' },
      caseSize:        { value: 12, citation: 'PG-TR §2.4', quote: 'Transfer in whole cases.', source: 'bundled' },
    },
    donorLimits: [
      { hospitalId: 'H3', hospitalName: 'Lakeview', stockUnits: 900, floorUnits: 210, maxDonateUnits: 684, citation: 'PG-TR §2.2', source: 'bundled' },
    ],
    blockedMoves: [
      { from: 'H4', to: 'H2', reason: 'cold-chain', citation: 'PG-CC §3.2', quote: 'Route forbids cold-chain product.', source: 'bundled', policyId: 'PG-CC', section: '3.2' },
    ],
  };
  const input = {
    drug: { id: 'iv-sodium-chloride-0-9-1000ml', name: 'Sodium chloride 0.9% injection, 1000 mL bag' },
    hospitals: [
      { id: 'H1', name: 'Northside General',    stockUnits: 120, dailyUseUnits: 80 },
      { id: 'H3', name: 'Lakeview Community',   stockUnits: 900, dailyUseUnits: 70 },
    ],
    routes: [{ from: 'H3', to: 'H1', transitHours: 1.5, vehicle: 'tc-van', bothWays: false }],
  };
  return { plan, verification, input };
}

test('buildSolverInputs captures everything the X-ray needs', () => {
  const { plan, verification, input } = fixtures();
  const si = buildSolverInputs({ planId: plan.planId, plan, verification, input, net: { summary: 'test net' }, now });

  assert.equal(si.version, 1);
  assert.equal(si.planId, 'TP-abcd1234');
  assert.equal(si.drugId, 'iv-sodium-chloride-0-9-1000ml');
  assert.equal(si.safetyStockDays, 3);
  assert.equal(si.caseSize, 12);

  // Hospitals carry days-of-supply so the panel can show it alongside the leg
  const h1 = si.hospitals.find((h) => h.hospitalId === 'H1');
  assert.equal(h1.daysOfSupply, 1.5);
  assert.equal(h1.hospitalName, 'Northside General');

  // Citations are preserved, not flattened to strings
  assert.equal(si.parameters.safetyStockDays.citation, 'PG-TR §2.1');
  assert.equal(si.donorLimits[0].citation, 'PG-TR §2.2');
  assert.equal(si.blockedMoves[0].citation, 'PG-CC §3.2');
  assert.equal(si.plan.legs[0].units, 84);
});

test('buildSolverInputs rejects missing planId or plan', () => {
  assert.throws(() => buildSolverInputs({ plan: {}, verification: {}, input: {} }));
  assert.throws(() => buildSolverInputs({ planId: 'TP-00000000', verification: {}, input: {} }));
});

test('traceNumber works against a stored solverInputs blob (no live plan)', () => {
  const { plan, verification, input } = fixtures();
  const solverInputs = buildSolverInputs({ planId: plan.planId, plan, verification, input, now });

  // DoS trace off the frozen snapshot
  const dos = traceNumber({ kind: 'days-of-supply', hospitalId: 'H1' }, { solverInputs });
  assert.ok(dos.found);
  assert.equal(dos.value, 1.5);
  assert.equal(dos.source.id, 'dos:H1:iv-sodium-chloride-0-9-1000ml');

  // Transfer-leg trace off the frozen snapshot
  const leg = traceNumber({ kind: 'transfer-leg', from: 'H3', to: 'H1' }, { solverInputs });
  assert.ok(leg.found);
  assert.equal(leg.value, 84);
  assert.equal(leg.policyRules.safetyStockDays, 'PG-TR §2.1');

  // Blocked move trace off the frozen snapshot
  const blocked = traceNumber({ kind: 'blocked-move', from: 'H4', to: 'H2' }, { solverInputs });
  assert.ok(blocked.found);
  assert.equal(blocked.citation, 'PG-CC §3.2');

  // Objective trace off the frozen snapshot
  const obj = traceNumber({ kind: 'objective' }, { solverInputs });
  assert.ok(obj.found);
  assert.equal(obj.value, 350);
});
