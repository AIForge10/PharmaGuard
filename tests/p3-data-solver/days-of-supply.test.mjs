// Area: data and solver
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

test('statusFor matches the rule used by Rovo and records (red < safety, amber < 2×, green ≥ 2×)', () => {
  // Riverside at 1.5 days with safety 3 → red (the point of the Dec 18 alignment)
  assert.equal(statusFor(1.5, 3), 'red');
  assert.equal(statusFor(0, 3), 'red');
  assert.equal(statusFor(2.99, 3), 'red');
  // Exactly at safety floor is amber (within one safety window of failing)
  assert.equal(statusFor(3, 3), 'amber');
  assert.equal(statusFor(4, 3), 'amber');
  assert.equal(statusFor(5.99, 3), 'amber');
  // 2× safety and above is green
  assert.equal(statusFor(6, 3), 'green');
  assert.equal(statusFor(14, 3), 'green');
});

test('perHospital accepts records seed shape (hospitals[].id + inventory.stock filtered by drugId)', () => {
  const network = {
    safetyStockDays: 3,
    hospitals: [
      { id: 'H1', name: 'Northside General', pos: { x: -6, z: -4 } },
      { id: 'H3', name: 'Lakeview Community Hospital', pos: { x: -3, z: 6 } },
    ],
  };
  const inventory = {
    drugId: 'iv-sodium-chloride-0-9-1000ml',
    stock: [
      { hospitalId: 'H1', drugId: 'iv-sodium-chloride-0-9-1000ml', stockUnits: 120, dailyUseUnits: 80 },
      { hospitalId: 'H1', drugId: 'other-drug', stockUnits: 999, dailyUseUnits: 1 },     // filtered out
      { hospitalId: 'H3', drugId: 'iv-sodium-chloride-0-9-1000ml', stockUnits: 900, dailyUseUnits: 70 },
    ],
  };
  const out = perHospital({ network, inventory });
  assert.equal(out.rows.length, 2);

  const h1 = out.rows.find((r) => r.hospitalId === 'H1');
  assert.equal(h1.hospitalName, 'Northside General');
  assert.equal(h1.days, 1.5);
  assert.equal(h1.status, 'red');                    // 1.5 < safety 3
  assert.equal(h1.source.id, 'dos:H1:iv-sodium-chloride-0-9-1000ml');
  assert.equal(h1.stockUnits, 120);                  // picked the right drug row

  const h3 = out.rows.find((r) => r.hospitalId === 'H3');
  assert.equal(h3.days, 12.9);
  assert.equal(h3.status, 'green');                  // 12.9 ≥ 2 × 3
});

test('perHospital still accepts data draft shape (hospitalId + inventory.rows)', () => {
  const network = {
    safetyStockDays: 3,
    hospitals: [
      { hospitalId: 'H1', hospitalName: 'Northside General' },
    ],
  };
  const inventory = {
    drugId: 'iv-sodium-chloride-0-9-1000ml',
    rows: [
      { hospitalId: 'H1', hospitalName: 'Northside General', stockUnits: 120, dailyUseUnits: 80 },
    ],
  };
  const out = perHospital({ network, inventory });
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].status, 'red');
});

test('perHospital accepts an explicit drugId to filter records seed inventory', () => {
  const network = { safetyStockDays: 3, hospitals: [{ id: 'H1', name: 'N' }] };
  const inventory = {
    stock: [
      { hospitalId: 'H1', drugId: 'drug-a', stockUnits: 60,  dailyUseUnits: 20 },  // 3 d
      { hospitalId: 'H1', drugId: 'drug-b', stockUnits: 600, dailyUseUnits: 20 },  // 30 d
    ],
  };
  const a = perHospital({ network, inventory, drugId: 'drug-a' });
  const b = perHospital({ network, inventory, drugId: 'drug-b' });
  assert.equal(a.rows[0].days, 3);
  assert.equal(a.rows[0].status, 'amber');
  assert.equal(b.rows[0].days, 30);
  assert.equal(b.rows[0].status, 'green');
});
