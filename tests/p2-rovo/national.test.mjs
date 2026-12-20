import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nationalInventory, previewApi } from '../../src/p2-rovo/national/inventory.mjs';
import { SEED_NETWORK, SEED_INVENTORY, SEED_REGIONS } from '../../src/p4-records/seed/seed-data.generated.js';
import { PLACEMENTS } from '../../static/command-map/src/p1-map/geo/arizona.js';

test('national inventory covers all states and keeps the seeded shortage separate', () => {
  const rows = nationalInventory(SEED_NETWORK, SEED_INVENTORY, PLACEMENTS, SEED_REGIONS.regions);
  assert.equal(rows.length, 70);
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length);
  assert.equal([...new Set(rows.map((r) => r.state))].sort().join(' '),
    'AK AL AR AZ CA CO CT DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY');
  assert.ok(rows.every((row) => Number.isFinite(row.days) && row.days > 0));
  assert.equal(rows.find((row) => row.id === 'H1').days, 1.5);
  assert.equal(SEED_NETWORK.hospitals.length, 5);
});

test('every transfer region lists its five hospitals in place of that state\'s monitoring site', () => {
  const rows = nationalInventory(SEED_NETWORK, SEED_INVENTORY, PLACEMENTS, SEED_REGIONS.regions);
  const byRegion = Object.groupBy(rows.filter((r) => r.region), (r) => r.region);
  assert.deepEqual(Object.keys(byRegion).sort(), ['AZ', 'CA', 'FL', 'NY', 'TX']);
  for (const [region, hospitals] of Object.entries(byRegion)) {
    assert.equal(hospitals.length, 5, region);
    assert.ok(hospitals.every((h) => h.state === region && Number.isFinite(h.lon) && h.days > 0), region);
  }
  assert.equal(rows.filter((r) => !r.region).length, 45);
  for (const state of ['TX', 'FL', 'NY', 'CA']) assert.equal(rows.find((r) => r.id === state), undefined);
  assert.equal(rows.find((r) => r.id === 'TX1').name, 'Trinity General');
  // Without regions it is the old page: Arizona's five plus one monitoring site per other state.
  assert.equal(nationalInventory(SEED_NETWORK, SEED_INVENTORY, PLACEMENTS).length, 54);
});

test('preview passes the region through to the bridge', async () => {
  const seen = [];
  const api = previewApi({ getNetwork: async (opts) => (seen.push(opts), { ok: true, network: { hospitals: [] } }) }, SEED_NETWORK, SEED_INVENTORY);
  await api.getNetwork({ region: 'TX' });
  assert.deepEqual(seen, [{ region: 'TX' }]);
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
