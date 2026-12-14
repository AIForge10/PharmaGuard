// Owner: P2 · Rovo agents. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whoRunsOutNext, daysOfSupply } from '../../src/index.js';

test('who-runs-out-next ranks lowest days of supply first and flags two hospitals below safety stock', async () => {
  const r = await whoRunsOutNext({});
  const days = r.ranking.map((h) => h.daysOfSupply);
  assert.deepEqual(days, [...days].sort((a, b) => a - b));
  assert.equal(r.hospitalsBelowSafetyStock, 2);
  assert.ok(r.ranking.slice(0, 2).every((h) => h.daysOfSupply * 24 <= 48), 'two hospitals run out within 48 h');
  assert.match(r.answer, /runs out first/);
  assert.match(r.notice, /Synthetic/);
});

test('every number carries a source for the X-ray', async () => {
  const r = await whoRunsOutNext({});
  assert.ok(r.ranking.every((h) => typeof h.source === 'string' && h.source.length > 0));
});

test('days-of-supply finds a hospital by ID or name', async () => {
  const byId = await daysOfSupply({ hospital: 'H4' });
  const byName = await daysOfSupply({ hospital: 'hillcrest' });
  assert.equal(byId.hospitalId, 'H4');
  assert.equal(byName.hospitalId, 'H4');
  assert.equal(byId.daysOfSupply, 14);
  assert.equal(byId.status, 'green');
});

test('days-of-supply returns the whole network with no input, and a clear error for an unknown hospital', async () => {
  assert.equal((await daysOfSupply({})).hospitals.length, 5);
  const miss = await daysOfSupply({ hospital: 'Nowhere General' });
  assert.match(miss.error, /No hospital matches/);
});
