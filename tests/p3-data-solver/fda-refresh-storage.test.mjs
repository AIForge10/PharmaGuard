// Owner: P3 · data and solver
// Tests for the Forge KV writes of the hourly openFDA refresh (#96).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { compactStoredSnapshot, refreshFdaSnapshot } from '../../src/p3-data-solver/scout/fda-refresh.js';
import { CACHED_RESULTS } from '../../src/p3-data-solver/scout/cached-snapshot.js';
import { P3_KEYS } from '../../src/shared/storage-keys.js';

const fakeFetch = (results) => async () => ({
  ok: true,
  status: 200,
  json: async () => ({ meta: { total: results.length }, results }),
});

function memoryStorage() {
  const data = new Map();
  const writes = [];
  return {
    data,
    writes,
    async get(key) {
      return data.has(key) ? structuredClone(data.get(key)) : undefined;
    },
    async set(key, value) {
      writes.push({ key, bytes: Buffer.byteLength(JSON.stringify(value)) });
      data.set(key, structuredClone(value));
    },
  };
}

test('stored snapshot omits rawResults and skips rewriting unchanged content; only the tiny refresh key is written', async () => {
  const storage = memoryStorage();
  let tick = Date.parse('2026-12-20T10:00:00.000Z');
  const now = () => new Date((tick += 3600_000));
  const bigRecord = { generic_name: 'TEST', notes: 'x'.repeat(20_000) };
  const seen = [];

  const run = () =>
    refreshFdaSnapshot({
      storage,
      env: { OPENFDA_API_KEY: 'test-key' },
      fetchFn: fakeFetch([bigRecord]),
      now,
    });

  const first = await run();
  assert.equal(first.rawResults.length, 1, 'the caller still gets the full refresh result');
  assert.deepEqual(storage.writes.map((w) => w.key), [P3_KEYS.fdaSnapshot, P3_KEYS.fdaLastRefresh]);
  const stored = storage.data.get(P3_KEYS.fdaSnapshot);
  assert.equal(stored.rawResults, undefined, 'rawResults is not stored');
  assert.equal(stored.rawResultCount, 1);
  assert.match(stored.contentHash, /^[0-9a-f]{32}$/);
  assert.ok(storage.writes[0].bytes < 2_000, `snapshot write was ${storage.writes[0].bytes} bytes, not compact`);
  assert.equal(storage.data.get(P3_KEYS.fdaLastRefresh), first.asOf);

  storage.writes.length = 0;
  seen.push(first.asOf);
  const second = await run();
  seen.push(second.asOf);
  assert.notEqual(seen[0], seen[1]);
  assert.deepEqual(storage.writes.map((w) => w.key), [P3_KEYS.fdaLastRefresh]);
  assert.ok(storage.writes[0].bytes < 100, 'unchanged hourly refresh writes only the timestamp');
  assert.equal(storage.data.get(P3_KEYS.fdaSnapshot).asOf, first.asOf, 'stored content keeps its last-changed time');
  assert.equal(storage.data.get(P3_KEYS.fdaLastRefresh), second.asOf);
});

test('a cached fallback snapshot is written compactly once, not rewritten every hour', async () => {
  const storage = memoryStorage();
  let tick = Date.parse('2026-12-20T00:00:00.000Z');
  const now = () => new Date((tick += 3600_000));
  const run = () => refreshFdaSnapshot({ storage, env: {}, allowLive: false, now });

  const first = await run();
  const snapshotWrites = storage.writes.filter((w) => w.key === P3_KEYS.fdaSnapshot);
  assert.equal(snapshotWrites.length, 1);
  const stored = storage.data.get(P3_KEYS.fdaSnapshot);
  assert.equal(stored.rawResults, undefined);
  assert.equal(stored.rawResultCount, CACHED_RESULTS.length);
  assert.ok(snapshotWrites[0].bytes < Buffer.byteLength(JSON.stringify(first)), 'stored snapshot omits rawResults');

  storage.writes.length = 0;
  await run();
  assert.deepEqual(storage.writes.map((w) => w.key), [P3_KEYS.fdaLastRefresh]);
});

test('changed matches update the stored snapshot', async () => {
  const storage = memoryStorage();
  let results = [{ generic_name: 'TEST' }];
  const fetchFn = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ meta: { total: results.length }, results }),
  });
  const now = () => new Date('2026-12-20T10:00:00.000Z');
  const run = () => refreshFdaSnapshot({ storage, env: { OPENFDA_API_KEY: 'test-key' }, fetchFn, now });

  await run();
  assert.equal(storage.data.get(P3_KEYS.fdaSnapshot).matches.length, 0);

  results = [CACHED_RESULTS[0]];
  storage.writes.length = 0;
  const changed = await run();
  assert.deepEqual(storage.writes.map((w) => w.key), [P3_KEYS.fdaSnapshot, P3_KEYS.fdaLastRefresh]);
  assert.equal(storage.data.get(P3_KEYS.fdaSnapshot).matches.length, 1);
  assert.equal(storage.data.get(P3_KEYS.fdaSnapshot).contentHash, compactStoredSnapshot(changed).contentHash);
});

test('a snapshot written by the old code (no contentHash, with rawResults) is compacted on the next refresh', async () => {
  const storage = memoryStorage();
  const old = {
    asOf: '2026-12-19T00:00:00.000Z',
    sourceKind: 'openfda-live',
    error: null,
    genericNames: ['sodium chloride'],
    matchedDrugIds: [],
    rawResults: [{ generic_name: 'TEST' }],
    matches: [],
  };
  storage.data.set(P3_KEYS.fdaSnapshot, old);

  const snap = await refreshFdaSnapshot({
    storage,
    env: { OPENFDA_API_KEY: 'test-key' },
    fetchFn: fakeFetch([{ generic_name: 'TEST' }]),
    now: () => new Date('2026-12-20T10:00:00.000Z'),
  });
  assert.equal(storage.writes[0].key, P3_KEYS.fdaSnapshot);
  const stored = storage.data.get(P3_KEYS.fdaSnapshot);
  assert.equal(stored.rawResults, undefined);
  assert.equal(stored.contentHash, compactStoredSnapshot(snap).contentHash);
});
