import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nationalInventory, previewApi } from '../../src/p2-rovo/national/inventory.mjs';
import { SEED_NETWORK, SEED_INVENTORY } from '../../src/p4-records/seed/seed-data.generated.js';
import { PLACEMENTS } from '../../static/command-map/src/p1-map/geo/arizona.js';

test('national inventory covers all states and keeps the seeded shortage separate', () => {
  const rows = nationalInventory(SEED_NETWORK, SEED_INVENTORY, PLACEMENTS);
  assert.equal(rows.length, 54);
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length);
  assert.equal([...new Set(rows.map((r) => r.state))].sort().join(' '),
    'AK AL AR AZ CA CO CT DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY');
  assert.ok(rows.every((row) => Number.isFinite(row.days) && row.days > 0));
  assert.equal(rows.find((row) => row.id === 'H1').days, 1.5);
  assert.equal(SEED_NETWORK.hospitals.length, 5);
});

test('first load supplies the map geometry without claiming a seed or hiding an error', async () => {
  const load = (result) => previewApi({ getNetwork: async () => result }, SEED_NETWORK, SEED_INVENTORY).getNetwork();
  const preview = await load({ ok: true });
  assert.equal(preview.preview, true);
  assert.equal(preview.network.hospitals.length, 5);
  assert.equal(preview.seededAt, undefined);
  for (const response of [{ ok: false, error: 'offline' }, { ok: true, network: SEED_NETWORK }]) {
    assert.equal(await load(response), response);
  }
});
