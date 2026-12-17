// Owner: P3 · data and solver
// Tests for the dev webtrigger. We fake Forge storage + openFDA; no network, no @forge/api.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { p3DevWebtrigger } from '../../src/p3-data-solver/scout/dev-webtrigger.js';

function makeRequest(action, extra = {}) {
  const qp = { action: [action] };
  for (const [k, v] of Object.entries(extra)) qp[k] = [String(v)];
  return { queryParameters: qp };
}

test('unknown action returns 400 with the action list', async () => {
  const res = await p3DevWebtrigger(makeRequest('bogus'));
  assert.equal(res.statusCode, 400);
  const body = JSON.parse(res.body);
  assert.equal(body.ok, false);
  assert.ok(body.actions.includes('refresh'));
});

test('archive-dates returns dates for a real drug (no Forge needed)', async () => {
  const res = await p3DevWebtrigger(makeRequest('archive-dates', { drug: 'iv-sodium-chloride-0-9-1000ml', limit: 5 }));
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.ok, true);
  assert.equal(body.drugId, 'iv-sodium-chloride-0-9-1000ml');
  assert.ok(body.totalDates > 10);
  assert.equal(body.dates.length, 5);
  assert.ok(body.presets.find((p) => p.key === 'helene-2024'));
});

test('archive returns the Helene preset snapshot', async () => {
  const res = await p3DevWebtrigger(makeRequest('archive', { drug: 'iv-sodium-chloride-0-9-1000ml', date: '2024-09-21' }));
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.ok, true);
  assert.equal(body.asOf, '2024-09-21');
  assert.ok(body.supplierCount > 0);
});

test('archive-dates rejects missing drug param', async () => {
  const res = await p3DevWebtrigger(makeRequest('archive-dates'));
  assert.equal(res.statusCode, 400);
  const body = JSON.parse(res.body);
  assert.match(body.error, /drug/);
});

test('snapshot and refresh return storage-unavailable when @forge/api is absent (test env)', async () => {
  // In Node test runner @forge/api is not installed as a runtime resolvable package,
  // so the webtrigger should degrade gracefully with 500, not crash.
  const res = await p3DevWebtrigger(makeRequest('snapshot'));
  assert.equal(res.statusCode, 500);
  const body = JSON.parse(res.body);
  assert.equal(body.ok, false);
});
