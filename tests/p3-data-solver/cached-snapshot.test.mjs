// Owner: P3 · data and solver
// Tests for the cached-snapshot fallback on fda-refresh.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { refreshFdaSnapshot } from '../../src/p3-data-solver/scout/fda-refresh.js';

test('allowLive=false uses the bundled cached snapshot', async () => {
  const snap = await refreshFdaSnapshot({ allowLive: false, env: {} });
  assert.equal(snap.sourceKind, 'openfda-cached');
  assert.equal(snap.error, null);
  assert.ok(snap.rawResults.length > 0, 'expected cached results to be bundled');
  assert.ok(snap.cachedBundledAt, 'should expose bundledAt from the cached file');
});

test('live fetch failure falls back to cached snapshot and records the error', async () => {
  const brokenFetch = async () => { throw new Error('boom'); };
  const snap = await refreshFdaSnapshot({
    env: { OPENFDA_API_KEY: 'test-key' },
    fetchFn: brokenFetch,
  });
  assert.equal(snap.sourceKind, 'openfda-cached');
  assert.match(snap.error, /boom/);
  assert.ok(snap.rawResults.length > 0);
});

test('live fetch success keeps sourceKind=openfda-live', async () => {
  const fakeFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ meta: { total: 1 }, results: [{ generic_name: 'TEST' }] }),
  });
  const snap = await refreshFdaSnapshot({
    env: { OPENFDA_API_KEY: 'test-key' },
    fetchFn: fakeFetch,
  });
  assert.equal(snap.sourceKind, 'openfda-live');
  assert.equal(snap.error, null);
  assert.equal(snap.rawResults.length, 1);
  assert.equal(snap.cachedBundledAt, undefined);
});

test('a successful empty live result stays openfda-live with no matches (#75)', async () => {
  const emptyPage = async () => ({ ok: true, status: 200, json: async () => ({ meta: { total: 0 }, results: [] }) });
  const noRows = async () => ({ ok: false, status: 404, text: async () => '{"error":{"code":"NOT_FOUND"}}' });
  for (const fetchFn of [emptyPage, noRows]) {
    const snap = await refreshFdaSnapshot({ env: { OPENFDA_API_KEY: 'test-key' }, fetchFn });
    assert.equal(snap.sourceKind, 'openfda-live');
    assert.equal(snap.error, null);
    assert.deepEqual(snap.rawResults, []);
    assert.deepEqual(snap.matches, []);
    assert.deepEqual(snap.matchedDrugIds, []);
    assert.equal(snap.cachedBundledAt, undefined);
  }
});

test('no api key and no live call → cached fallback silently', async () => {
  const snap = await refreshFdaSnapshot({ env: {} });
  assert.equal(snap.sourceKind, 'openfda-cached');
  assert.ok(snap.rawResults.length > 0);
});
