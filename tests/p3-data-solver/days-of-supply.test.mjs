// Owner: P3 · data and solver
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { daysOfSupply, statusFor, perHospital } from '../../src/p3-data-solver/model/days-of-supply.js';

test('daysOfSupply divides stock by daily use', () => {
  assert.equal(daysOfSupply(120, 80), 1.5);
  assert.equal(daysOfSupply(0, 10), 0);
});

test('daysOfSupply rejects bad inputs', () => {
  assert.throws(() => daysOfSupply(10, 0));
  assert.throws(() => daysOfSupply(-1, 10));
});

test('statusFor thresholds match the plan', () => {
  assert.equal(statusFor(0, 3), 'red');
  assert.equal(statusFor(1.4, 3), 'amber');
  assert.equal(statusFor(3, 3), 'green');
  assert.equal(statusFor(5, 3), 'green');
});

test('perHospital emits rows with sources and correct statuses', () => {
  const network = {
    safetyStockDays: 3,
    hospitals: [
      { hospitalId: 'H1', hospitalName: 'Northside General' },
      { hospitalId: 'H3', hospitalName: 'Lakeview Community Hospital' },
    ],
  };
  const inventory = {
    drugId: 'iv-sodium-chloride-0-9-1000ml',
    rows: [
      { hospitalId: 'H1', hospitalName: 'Northside General', stockUnits: 120, dailyUseUnits: 80 },
      { hospitalId: 'H3', hospitalName: 'Lakeview Community Hospital', stockUnits: 900, dailyUseUnits: 70 },
    ],
  };
  const out = perHospital({ network, inventory });
  assert.equal(out.drugId, inventory.drugId);
  assert.equal(out.rows.length, 2);

  const h1 = out.rows.find((r) => r.hospitalId === 'H1');
  assert.equal(h1.days, 1.5);
  assert.equal(h1.status, 'amber');
  assert.equal(h1.source.id, 'dos:H1:iv-sodium-chloride-0-9-1000ml');

  const h3 = out.rows.find((r) => r.hospitalId === 'H3');
  assert.equal(h3.status, 'green');
});
