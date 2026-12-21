// Owner: P2 · Rovo agents. Run: npm test
// Transfer regions: Arizona (the seeded demo network) plus four bundled sample regions. Stock moves only within a
// region, Arizona stays the default (same plan as before), and approving one region's plan never touches another's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { makeApproverCheck } from '../../src/p2-rovo/approval/approver-check.js';
import { findTransfer } from '../../src/p2-rovo/actions/find-transfer.js';
import { checkPolicy } from '../../src/p2-rovo/actions/check-policy.js';
import { daysOfSupply } from '../../src/p2-rovo/actions/days-of-supply.js';
import { whoRunsOutNext } from '../../src/p2-rovo/actions/who-runs-out-next.js';
import { loadNetwork } from '../../src/p2-rovo/network/network-source.js';
import { REGIONS, regionHospitalIds, regionSeed, resolveRegion } from '../../src/p2-rovo/network/regions.js';
import { makeRecordApprovedPlan } from '../../src/p4-records/record-approved-plan.js';
import { findEarlierPlans, hospitalsOfTask } from '../../src/p4-records/jira/earlier-plans.js';
import { runSeed } from '../../src/p4-records/seed/seed-network.js';
import { fakeSite, memoryKv } from '../p4-records/fake-site.mjs';

const quiet = { log() {}, warn() {} };
const noJira = { getApproval: async () => null, fromJira: async () => null, earlierFromJira: async () => null };
// As on a seeded site: Arizona from the seed record, the other regions from the bundled sample data.
const loadNet = ({ region } = {}) => loadNetwork({ region, get: async () => null, siteSeeded: async () => true });
const plan = (region) => findTransfer(region ? { region } : {}, undefined, { loadNet, ...noJira });

function memoryStore() {
  const data = new Map();
  return {
    data,
    async get(key) {
      return data.has(key) ? structuredClone(data.get(key)) : undefined;
    },
    async set(key, value) {
      data.set(key, structuredClone(value));
    },
  };
}

test('five transfer regions, Arizona first; names, IDs and hospitals resolve to their region', () => {
  assert.deepEqual(REGIONS.map((r) => r.id), ['AZ', 'TX', 'FL', 'NY', 'CA']);
  assert.equal(resolveRegion(''), 'AZ');
  assert.equal(resolveRegion('texas'), 'TX');
  assert.equal(resolveRegion('FL'), 'FL');
  assert.equal(resolveRegion('New York'), 'NY');
  assert.equal(resolveRegion('Trinity General'), 'TX');
  assert.equal(resolveRegion('ca3'), 'CA');
  assert.equal(resolveRegion('H4'), 'AZ');
  assert.equal(resolveRegion('Phoenix'), 'AZ');
  assert.equal(resolveRegion('Dallas'), 'TX');
  assert.equal(resolveRegion('Waco'), 'TX');
  assert.equal(resolveRegion('Atlantis'), null);
  const ids = REGIONS.flatMap((r) => r.hospitalIds);
  assert.equal(new Set(ids).size, ids.length, 'hospital IDs are unique across regions');
});

test('every sample region is a complete network: stock for each hospital, routes only inside the region', () => {
  for (const r of REGIONS.filter((x) => x.id !== 'AZ')) {
    const { network, inventory } = regionSeed(r.id);
    assert.equal(network.hospitals.length, 5, r.id);
    for (const h of network.hospitals) {
      assert.ok(inventory.stock.some((s) => s.hospitalId === h.id && s.drugId === inventory.drugs[0].id), `${h.id} has stock`);
      assert.ok(Number.isFinite(h.lon) && Number.isFinite(h.lat) && h.city, `${h.id} sits in a real city`);
    }
    for (const route of network.routes) {
      assert.ok(r.hospitalIds.includes(route.from) && r.hospitalIds.includes(route.to), `${route.from}->${route.to} stays in ${r.id}`);
    }
  }
});

test('Arizona stays the default with the same plan as before', async () => {
  const az = await plan();
  assert.equal(az.planId, 'TP-59b1babc');
  assert.deepEqual(az.region, { id: 'AZ', state: 'Arizona' });
  assert.equal((await plan('Arizona')).planId, 'TP-59b1babc');
});

test('each sample region gets its own plan: both short hospitals reach safety stock, one route needs the van', async () => {
  const ids = new Set();
  for (const r of REGIONS.filter((x) => x.id !== 'AZ')) {
    const p = await plan(r.id);
    assert.equal(p.status, 'proposed', r.id);
    assert.deepEqual(p.region.id, r.id);
    ids.add(p.planId);
    assert.ok(p.legs.length >= 2, `${r.id} moves stock`);
    assert.ok(p.legs.every((l) => r.hospitalIds.includes(l.from) && r.hospitalIds.includes(l.to)), `${r.id} legs stay in the region`);
    assert.deepEqual(p.shortfalls, [], `${r.id} has no shortfall`);
    assert.ok(p.outcome.every((o) => o.daysOfSupplyWithPlan >= 3), `${r.id} ends above safety stock`);
    assert.equal(p.vehicleRules.length, 1, `${r.id} has one van rule`);
    assert.equal(p.vehicleRules[0].citation, 'PG-CC §3.2');
    assert.match(p.networkSource, new RegExp(`sample ${r.state} network`));
  }
  assert.equal(ids.size, 4, 'every region has a different plan ID');
});

test('the read actions take a region, or find it from a hospital name, and reject an unknown one', async () => {
  const tx = await whoRunsOutNext({ region: 'Texas' }, undefined, { loadNet });
  assert.equal(tx.region, 'TX');
  assert.equal(tx.hospitalsBelowSafetyStock, 2);
  assert.match(tx.answer, /^Brazos Valley Medical Center runs out first/);

  const dos = await daysOfSupply({ hospital: 'Lakeshore General' }, undefined, { loadNet });
  assert.equal(dos.region, 'FL');
  assert.equal(dos.hospitalName, 'Lakeshore General');
  assert.equal(dos.source, "PharmaGuard's sample Florida network");

  const azSource = await daysOfSupply({ hospital: 'Northside General' }, undefined, { loadNet });
  assert.equal(azSource.source, "PharmaGuard's sample Arizona network");
  const caSource = await daysOfSupply({ hospital: 'Capitol General' }, undefined, { loadNet });
  assert.equal(caSource.source, "PharmaGuard's sample California network");

  const phoenix = await daysOfSupply({ hospital: 'Phoenix' }, undefined, { loadNet });
  assert.equal(phoenix.region, 'AZ');
  assert.equal(phoenix.hospitalName, 'Northside General');

  const dallas = await daysOfSupply({ hospital: 'Dallas' }, undefined, { loadNet });
  assert.equal(dallas.region, 'TX');
  assert.equal(dallas.hospitalName, 'Trinity General');

  const fl = await whoRunsOutNext({ region: 'Florida' }, undefined, { loadNet });
  assert.match(fl.answer, /^Bayside Medical Center runs out first/);
  const ca = await whoRunsOutNext({ region: 'California' }, undefined, { loadNet });
  assert.match(ca.answer, /^Delta Medical Center runs out first/);
  const ny = await whoRunsOutNext({ region: 'New York' }, undefined, { loadNet });
  assert.match(ny.answer, /^Hudson Medical Center runs out first/);

  const bad = await findTransfer({ region: 'Atlantis' }, undefined, { loadNet, ...noJira });
  assert.match(bad.error, /No transfer region matches "Atlantis"\. PharmaGuard's regions are Arizona \(AZ\), Texas \(TX\)/);
});

test('check-policy answers moves inside a region and refuses moves between regions', async () => {
  const van = await checkPolicy({ from: 'Hill Country Regional', to: 'Trinity General' }, undefined, { loadNet });
  assert.equal(van.region, 'TX');
  assert.equal(van.allowed, true);
  assert.equal(van.vehicleRequired.citation, 'PG-CC §3.2');
  assert.equal(van.route.vehicleLabel, 'temperature-controlled van');

  const across = await checkPolicy({ from: 'Hillcrest Regional', to: 'Trinity General' }, undefined, { loadNet });
  assert.equal(across.allowed, false);
  assert.match(across.answer, /\(Arizona\) → Trinity General \(Texas\) is not a transfer route: PharmaGuard moves stock only between hospitals in the same region/);
  assert.doesNotMatch(across.answer, /PG-CC §3\.2/);

  const cities = await checkPolicy({ from: 'Phoenix', to: 'Dallas' }, undefined, { loadNet });
  assert.equal(cities.allowed, false);
  assert.match(cities.answer, /Phoenix \(Arizona\) → Dallas \(Texas\) is not a transfer route/);
});

test('approve finds the region from the plan ID and saves it', async () => {
  const tx = await plan('TX');
  const store = memoryStore();
  const r = await approvePlan({ planId: tx.planId, approverAccountId: 'acc-pharmacist', channel: 'map', store, loadNet, now: () => '2026-12-20T09:00:00.000Z' });
  assert.equal(r.approved, true, r.error);
  const saved = await store.get(`approval:${tx.planId}`);
  assert.equal(saved.region, 'TX');
  assert.deepEqual(saved.legs.map((l) => l.from + l.to), tx.legs.map((l) => l.from + l.to));
  assert.match(r.answer, /sample Texas network/);

  const stale = await approvePlan({ planId: 'TP-00000000', approverAccountId: 'acc-pharmacist', channel: 'map', store, loadNet });
  assert.match(stale.error, /TP-00000000 is not the current plan/);
});

test("approving one region's plan never supersedes or blocks another region's open plan", async () => {
  const { site, client } = fakeSite();
  const kv = memoryKv();
  assert.equal((await runSeed({ client, kv, accountId: 'acc-lead' })).done, true);
  const record = makeRecordApprovedPlan({ client, kv, log: quiet, sleep: async () => {} });
  const writers = {
    recordApprovedPlan: record,
    checkEarlierPlans: ({ drugId, planId, hospitalIds }) => findEarlierPlans({ client, kv, drugId, planId, hospitalIds }),
  };
  const store = memoryStore();
  const approve = (planId) =>
    approvePlan({ planId, approverAccountId: 'acc-pharmacist', channel: 'map', store, writers, loadNet, checkApprover: makeApproverCheck({ client, kv }), now: () => '2026-12-20T09:00:00.000Z' });

  const azPlan = await plan();
  const az = await approve(azPlan.planId);
  assert.equal(az.approved, true, az.error);
  const azTasks = az.records.tasks.map((t) => t.key);
  const first = site.issues.find((i) => i.key === azTasks[0]);
  assert.deepEqual(hospitalsOfTask({ description: first.fields?.description ?? first.description }), [azPlan.legs[0].from, azPlan.legs[0].to]);

  const tx = await approve((await plan('TX')).planId);
  assert.equal(tx.approved, true, tx.error);
  assert.equal(tx.records.superseded, null, 'the Arizona plan is not superseded');
  for (const key of azTasks) assert.notEqual(site.issues.find((i) => i.key === key).status, 'done', `${key} stays open`);
  assert.equal(tx.records.incident.key, az.records.incident.key, 'one shortage incident per drug carries both regions');

  // Within a region the rule still holds: Arizona's open plan is what a new Arizona plan would replace.
  const drugId = (await store.get(`approval:${azPlan.planId}`)).drugId;
  const scoped = await findEarlierPlans({ client, kv, drugId, planId: 'TP-00000000', hospitalIds: regionHospitalIds(azPlan.legs) });
  assert.deepEqual(scoped.supersede.planIds, [azPlan.planId]);
});

test('Ohio has an explicit synthetic source and all available regions', async () => {
  const { unknownRegion } = await import('../../src/p2-rovo/network/regions.js');
  const r = unknownRegion('Ohio');
  assert.match(r.error, /Ohio.*Source: PharmaGuard synthetic hospital network/);
  assert.match(r.notice, /Synthetic/);
  assert.equal(r.regions.length, 5);
});

test('an unsupported state named as a hospital or move lists the five regions', async () => {
  const { findTransfer } = await import('../../src/p2-rovo/actions/find-transfer.js');
  const { checkPolicy } = await import('../../src/p2-rovo/actions/check-policy.js');
  for (const r of [
    await daysOfSupply({ hospital: 'Ohio' }, undefined, { loadNet }),
    await findTransfer({ hospital: 'Ohio' }),
    await checkPolicy({ from: 'Ohio', to: 'Northside General' }),
    await checkPolicy({ from: 'Northside General', to: 'Ohio' }),
  ]) {
    assert.match(r.error, /No transfer region matches "Ohio"/);
    assert.match(r.error, /Arizona \(AZ\).*Texas \(TX\).*Florida \(FL\).*New York \(NY\).*California \(CA\)/);
    assert.equal(r.regions.length, 5);
  }
  assert.match((await daysOfSupply({ hospital: 'Nowhere' }, undefined, { loadNet })).error, /No hospital matches/);
  assert.equal((await daysOfSupply({ hospital: 'Riverside' }, undefined, { loadNet })).hospitalName, 'Riverside Medical Center');
});
