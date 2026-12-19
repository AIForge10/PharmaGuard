// Owner: P3 · data and solver
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { traceNumber } from '../../src/p3-data-solver/xray/xray-data.js';

const dos = {
  drugId: 'iv-sodium-chloride-0-9-1000ml',
  safetyStockDays: 3,
  asOf: '2024-09-21T00:00:00Z',
  rows: [
    {
      hospitalId: 'H1', hospitalName: 'Northside General',
      stockUnits: 120, dailyUseUnits: 80, days: 1.5, status: 'amber',
      source: { kind: 'solver-input', id: 'dos:H1:iv-sodium-chloride-0-9-1000ml', formula: 'stockUnits / dailyUseUnits' },
    },
  ],
};

const verification = {
  parameters: { caseSize: { value: 20, citation: 'PG-TR §2.4' }, safetyStockDays: { value: 3, citation: 'PG-TR §2.1' } },
  blockedMoves: [{ from: 'H4', to: 'H2', reason: 'cold-chain', citation: 'PG-CC §3.2', quote: 'Cold-chain forbids this route', policyId: 'PG-CC', section: '3.2', source: 'bundled' }],
  donorLimits: [{ hospitalId: 'H3', citation: 'PG-TR §2.2' }],
};

const plan = {
  planner: 'pharmaguard LP solver v1',
  caseSize: 20,
  safetyStockDays: 3,
  legs: [{ from: 'H3', to: 'H1', units: 120, cases: 6, transitHours: 1.5, vehicle: 'tc-van' }],
  objective: { total: 350, shortfall: 0, transport: 350, lambda: 1000 },
};

test('trace a DoS value', () => {
  const r = traceNumber({ kind: 'days-of-supply', hospitalId: 'H1' }, { dos });
  assert.ok(r.found);
  assert.equal(r.value, 1.5);
  assert.equal(r.source.id, 'dos:H1:iv-sodium-chloride-0-9-1000ml');
});

test('trace a transfer leg', () => {
  const r = traceNumber({ kind: 'transfer-leg', from: 'H3', to: 'H1' }, { plan, verification });
  assert.ok(r.found);
  assert.equal(r.value, 120);
  assert.equal(r.policyRules.safetyStockDays, 'PG-TR §2.1');
});

test('trace a blocked move', () => {
  const r = traceNumber({ kind: 'blocked-move', from: 'H4', to: 'H2' }, { verification });
  assert.ok(r.found);
  assert.equal(r.citation, 'PG-CC §3.2');
});

test('unknown ref returns not found, no throw', () => {
  const r = traceNumber({ kind: 'days-of-supply', hospitalId: 'HX' }, { dos });
  assert.equal(r.found, false);
});
