// Owner: P3 · data and solver
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getShortageOnDate, datesFor, _resetCache } from '../../src/p3-data-solver/archive/archive-store.js';

const DRUG = 'iv-sodium-chloride-0-9-1000ml';

test('archive has the Helene preset for sodium chloride', async () => {
  _resetCache();
  const idx = await datesFor(DRUG);
  assert.equal(idx.drugId, DRUG);
  assert.ok(idx.dates.length >= 10, `expected many capture dates, got ${idx.dates.length}`);
  const helene = idx.presets.find((p) => p.key === 'helene-2024');
  assert.ok(helene, 'helene-2024 preset missing');
  assert.equal(helene.date, '2024-09-21');
});

test('getShortageOnDate returns the capture nearest-earlier the requested date', async () => {
  _resetCache();
  const exact = await getShortageOnDate(DRUG, '2024-09-21');
  assert.equal(exact.asOf, '2024-09-21');
  assert.equal(exact.source.kind, 'backfill-archive');
  assert.ok(exact.suppliers.length > 0);

  const after = await getShortageOnDate(DRUG, '2024-11-01'); // no capture after 09-21; should fall back to 09-21
  assert.equal(after.asOf, '2024-09-21');
});
