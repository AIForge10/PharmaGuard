// Area: Rovo agents. Run: npm test
// The agent reads the network the records module's seed saved in Forge storage, and falls back to the built-in demo copy until then.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadNetwork, networkFromSeed } from '../../src/p2-rovo/network/network-source.js';
import { DEMO_NETWORK } from '../../src/p2-rovo/spike/supply-view.js';
import { whoRunsOutNext } from '../../src/p2-rovo/actions/who-runs-out-next.js';
import { daysOfSupply } from '../../src/p2-rovo/actions/days-of-supply.js';
import { checkPolicy } from '../../src/p2-rovo/actions/check-policy.js';
import { findTransfer } from '../../src/p2-rovo/actions/find-transfer.js';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { runSeed } from '../../src/p4-records/seed/seed-network.js';
import { SEED_INVENTORY, SEED_NETWORK } from '../../src/p4-records/seed/seed-data.generated.js';
import { P4_KEYS } from '../../src/shared/storage-keys.js';
import { fakeSite, memoryKv } from '../p4-records/fake-site.mjs';

const seedRecord = (stockChange = {}) => ({
  network: structuredClone(SEED_NETWORK),
  inventory: {
    ...structuredClone(SEED_INVENTORY),
    stock: SEED_INVENTORY.stock.map((s) => ({ ...s, ...(stockChange[s.hospitalId] ?? {}) })),
  },
  seededAt: '2026-12-17T09:00:00.000Z',
});
const seededWith = (stockChange) => async () => networkFromSeed(seedRecord(stockChange));

function memoryStore() {
  const data = new Map();
  return {
    data,
    get: async (k) => (data.has(k) ? structuredClone(data.get(k)) : undefined),
    set: async (k, v, o) => {
      if (o?.keyPolicy === 'FAIL_IF_EXISTS' && data.has(k)) throw new Error('key exists');
      data.set(k, structuredClone(v));
    },
  };
}

test("the records module's real seed is read back as the same network the agent used before", async () => {
  const { client } = fakeSite();
  const kv = memoryKv();
  await runSeed({ client, kv, accountId: 'acc-lead' });
  const net = await loadNetwork({ get: (k) => kv.get(k) });
  assert.equal(net.seeded, true, net.note);
  assert.match(net.summary, /this site's seeded network/);
  assert.equal(net.drug.id, DEMO_NETWORK.drug.id);
  assert.equal(net.drug.temperatureClass, 'CRT');
  assert.deepEqual(net.hospitals, DEMO_NETWORK.hospitals.map(({ id, name, stockUnits, dailyUseUnits }) => ({ id, name, stockUnits, dailyUseUnits })));
  assert.deepEqual(net.routes, DEMO_NETWORK.routes);
  assert.equal(net.safetyStockDays, DEMO_NETWORK.safetyStockDays);
});

test('before seeding, or when storage fails or the seed is broken, it uses the built-in demo network and says why', async () => {
  const unseeded = await loadNetwork({ get: async () => undefined });
  assert.equal(unseeded.seeded, false);
  assert.match(unseeded.summary, /built-in demo network, because this site has not been seeded yet/);
  assert.match(unseeded.summary, /Seed demo hospital network/);
  assert.deepEqual(unseeded.hospitals, DEMO_NETWORK.hospitals);

  const down = await loadNetwork({ get: async () => { throw new Error('HTTP 500'); } });
  assert.match(down.summary, /Forge storage could not be read \(HTTP 500\)/);

  const broken = await loadNetwork({ get: async () => seedRecord({ H2: { dailyUseUnits: 0 } }) });
  assert.equal(broken.seeded, false);
  assert.match(broken.summary, /could not be used: the stock for Riverside Medical Center is not a usable number/);

  const noRoutes = seedRecord();
  delete noRoutes.network.routes;
  assert.match((await loadNetwork({ get: async () => noRoutes })).summary, /no hospitals or routes/);
});

test('only the seed key is read', async () => {
  const keys = [];
  await loadNetwork({ get: async (k) => { keys.push(k); return undefined; } });
  assert.deepEqual(keys, [P4_KEYS.network]);
});

test('every action answers from the seeded numbers, not the built-in copy', async () => {
  // Riverside (H2) restocked to 10 days in the seeded data: only Northside is still short.
  const loadNet = seededWith({ H2: { stockUnits: 600 } });

  const next = await whoRunsOutNext({}, undefined, { loadNet });
  assert.equal(next.hospitalsBelowSafetyStock, 1);
  assert.match(next.answer, /^Northside General runs out first/);
  assert.match(next.networkSource, /seeded network, seeded 2026-12-17/);

  const one = await daysOfSupply({ hospital: 'Riverside' }, undefined, { loadNet });
  assert.equal(one.daysOfSupply, 10);
  assert.equal(one.source, "PharmaGuard's sample Arizona network");

  const policy = await checkPolicy({ from: 'Riverside', to: 'Northside' }, undefined, { loadNet });
  assert.equal(policy.allowed, true, policy.answer);
  assert.match(policy.networkSource, /seeded network/);

  const plan = await findTransfer({}, undefined, { loadNet });
  assert.equal(plan.status, 'proposed', plan.error);
  assert.ok(plan.legs.length > 0 && plan.legs.every((l) => l.to !== 'H2'), 'nothing is sent to the restocked hospital');
  assert.ok(plan.outcome.every((h) => h.daysOfSupplyWithPlan >= 3));
  assert.match(plan.source, /PharmaGuard's sample Arizona network/);

  const demoPlan = await findTransfer({}, undefined, { loadNet: async () => DEMO_NETWORK });
  assert.notEqual(plan.planId, demoPlan.planId, 'different stock gives a different plan ID');
});

test('approve-plan checks the plan against the same seeded network, and refuses it once the stock changes', async () => {
  const loadNet = seededWith({ H2: { stockUnits: 600 } });
  const { planId } = await findTransfer({}, undefined, { loadNet });
  const store = memoryStore();
  const ok = await approvePlan({ planId, approverAccountId: 'acc-1', channel: 'rovo', store, loadNet });
  assert.equal(ok.approved, true, ok.error);

  const changed = await approvePlan({ planId, approverAccountId: 'acc-1', channel: 'rovo', store: memoryStore(), loadNet: seededWith({ H2: { stockUnits: 30 } }) });
  assert.equal(changed.approved, false);
  assert.match(changed.error, /is not the current plan/);
});

test('missing stock for one hospital falls back to the entire demo network', async () => {
  const record = seedRecord();
  record.inventory.stock = record.inventory.stock.filter((row) => row.hospitalId !== 'H1');
  const net = await loadNetwork({ get: async () => record });
  assert.equal(net.seeded, false);
  assert.match(net.summary, /no stock row for Northside/);
  assert.deepEqual(net.hospitals, DEMO_NETWORK.hospitals);
});

test('a null route falls back with a reason', async () => {
  const record = seedRecord();
  record.network.routes.push(null);
  const net = await loadNetwork({ get: async () => record });
  assert.equal(net.seeded, false);
  assert.match(net.summary, /route has invalid/);
  assert.deepEqual(net.routes, DEMO_NETWORK.routes);
});

test('approval saves and reports its original network source when the installation is later seeded', async () => {
  const loadNet = () => loadNetwork({ get: async () => undefined });
  const { planId, networkSource } = await findTransfer({}, undefined, { loadNet });
  const store = memoryStore();
  const args = { planId, approverAccountId: 'acc-1', channel: 'rovo', store };
  const first = await approvePlan({ ...args, loadNet });
  assert.equal(first.networkSource, networkSource);
  assert.match(first.answer, /built-in demo network/);

  const again = await approvePlan({ ...args, loadNet: seededWith({}) });
  assert.equal(again.alreadyApproved, true);
  assert.equal(again.approval.networkSource, networkSource);
  assert.match(again.answer, /built-in demo network/);
});
