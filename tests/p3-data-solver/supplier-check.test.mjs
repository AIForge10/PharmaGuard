// Owner: P3 · data and solver
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { supplierCheck } from '../../src/p3-data-solver/scout/supplier-check.js';

test('winner: every presentation available, no allocation, nonempty', () => {
  const out = supplierCheck({
    drugId: 'd1',
    suppliers: [
      { company: 'Supplier A', presentation: 'NDC-1', availability: 'available', onAllocation: false },
      { company: 'Supplier A', presentation: 'NDC-2', availability: 'available', onAllocation: false },
    ],
  });
  assert.equal(out.winners.length, 1);
  assert.equal(out.winners[0].company, 'Supplier A');
  assert.equal(out.losers.length, 0);
});

test('loser: one presentation unavailable', () => {
  const out = supplierCheck({
    drugId: 'd1',
    suppliers: [
      { company: 'Supplier B', presentation: 'NDC-1', availability: 'available' },
      { company: 'Supplier B', presentation: 'NDC-2', availability: 'unavailable' },
    ],
  });
  assert.deepEqual(out.winners, []);
  assert.equal(out.losers[0].reason, 'not_all_presentations_available');
});

test('loser: on allocation disqualifies the whole company', () => {
  const out = supplierCheck({
    drugId: 'd1',
    suppliers: [
      { company: 'Supplier C', presentation: 'NDC-1', availability: 'available', onAllocation: true },
    ],
  });
  assert.equal(out.losers[0].reason, 'on_allocation');
});

test('loser: empty presentation disqualifies', () => {
  const out = supplierCheck({
    drugId: 'd1',
    suppliers: [
      { company: 'Supplier D', presentation: '', availability: 'available' },
    ],
  });
  assert.equal(out.losers[0].reason, 'empty_presentation_listed');
});

test('ignores rows with no company', () => {
  const out = supplierCheck({
    drugId: 'd1',
    suppliers: [
      { company: '', presentation: 'NDC-X', availability: 'available' },
    ],
  });
  assert.deepEqual(out.winners, []);
  assert.deepEqual(out.losers, []);
});

test('deterministic: same inputs, same outputs', () => {
  const inputs = {
    drugId: 'd1',
    asOf: '2024-09-21',
    suppliers: [
      { company: 'A', presentation: 'p1', availability: 'available' },
      { company: 'B', presentation: 'p1', availability: 'available' },
      { company: 'B', presentation: 'p2', availability: 'disrupted' },
    ],
  };
  const a = supplierCheck(inputs);
  const b = supplierCheck(inputs);
  assert.deepEqual(a, b);
});
