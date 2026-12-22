// Area: Rovo agents. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { planIdFor } from '../../src/p2-rovo/approval/plan-id.js';
import { findTransfer } from '../../src/index.js';
import { makeApproverCheck } from '../../src/p2-rovo/approval/approver-check.js';
import { makeRecordApprovedPlan } from '../../src/p4-records/record-approved-plan.js';
import { runSeed } from '../../src/p4-records/seed/seed-network.js';
import { fakeSite, memoryKv } from '../p4-records/fake-site.mjs';

// Behaves like @forge/kvs for the two calls approve-plan makes, including FAIL_IF_EXISTS.
function memoryStore() {
  const data = new Map();
  return {
    data,
    async get(key) {
      return data.has(key) ? structuredClone(data.get(key)) : undefined;
    },
    async set(key, value, options) {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && data.has(key)) throw new Error('key exists');
      data.set(key, structuredClone(value));
    },
  };
}

const NOW = () => '2026-12-16T10:00:00.000Z';
const current = async () => (await findTransfer({})).planId;

test('find-transfer returns a stable plan ID', async () => {
  const id = await current();
  assert.match(id, /^TP-[0-9a-f]{8}$/);
  assert.equal(await current(), id);
  assert.equal((await findTransfer({ hospital: 'Riverside' })).planId, id, 'focusing on one hospital keeps the whole-plan ID');
  const legs = [{ from: 'H4', to: 'H1', units: 120 }, { from: 'H3', to: 'H2', units: 96 }];
  assert.equal(planIdFor('iv-sodium-chloride-0-9-1000ml', legs), planIdFor('iv-sodium-chloride-0-9-1000ml', [...legs].reverse()));
  assert.notEqual(planIdFor('d', legs), planIdFor('d', [{ ...legs[0], units: 132 }, legs[1]]));
});

test('approving the current plan saves who, when, channel, legs and the policy citation', async () => {
  const store = memoryStore();
  const planId = await current();
  const r = await approvePlan({ planId, approverAccountId: 'acc-123', channel: 'rovo', store, now: NOW });
  assert.equal(r.approved, true);
  assert.match(r.answer, /PG-TR §5\.1/);
  assert.equal(r.records.status, 'waiting-for-p4');
  const saved = store.data.get(`approval:${planId}`);
  assert.equal(saved.approvedBy, 'acc-123');
  assert.equal(saved.approvedAt, NOW());
  assert.equal(saved.channel, 'rovo');
  assert.deepEqual(saved.legs.map((l) => `${l.from}->${l.to}:${l.units}`), ['H4->H1:444', 'H3->H2:276', 'H4->H2:60', 'H3->H5:24']);
  assert.deepEqual(saved.blockedMovesAvoided, []);
  assert.ok(saved.vehicleRules.every((v) => v.vehicleLabel === 'temperature-controlled van' && v.insteadLabel === 'standard courier'));
  assert.deepEqual(saved.vehicleRules.map((v) => `${v.from}->${v.to}:${v.vehicle}:${v.citation}`), ['H4->H2:tc-van:PG-CC §3.2']);
  assert.equal(saved.records.status, 'waiting-for-p4');
});

test("the approval answer and record use the approver's time zone from Jira", async () => {
  const store = memoryStore();
  const planId = await current();
  const timeZoneOf = async (accountId) => (accountId === 'acc-123' ? 'Asia/Kolkata' : null);
  const r = await approvePlan({ planId, approverAccountId: 'acc-123', channel: 'map', store, now: NOW, timeZoneOf });
  assert.match(r.answer, new RegExp(`^Approved ${planId} on 16 Dec 2026, 15:30 GMT\\+5:30: `));
  assert.match(r.answer, /444 units Hillcrest Regional → Northside General/);
  assert.equal(store.data.get(`approval:${planId}`).timeZone, 'Asia/Kolkata');
  const again = await approvePlan({ planId, approverAccountId: 'acc-9', channel: 'rovo', store, now: NOW, timeZoneOf });
  assert.match(again.answer, /already approved on 16 Dec 2026, 10:00 UTC\./, 'each reader sees their own zone');
  const failing = await approvePlan({ planId, approverAccountId: 'acc-123', channel: 'rovo', store: memoryStore(), now: NOW, timeZoneOf: async () => { throw new Error('Jira down'); } });
  assert.match(failing.answer, /on 16 Dec 2026, 10:00 UTC: /, 'no time zone: UTC, and the approval still goes through');
});

test('a plan is approved only once, even when two approvals race', async () => {
  const store = memoryStore();
  const planId = await current();
  const [a, b] = await Promise.all([
    approvePlan({ planId, approverAccountId: 'acc-1', channel: 'rovo', store, now: NOW }),
    approvePlan({ planId, approverAccountId: 'acc-2', channel: 'map', store, now: NOW }),
  ]);
  assert.equal([a, b].filter((r) => r.alreadyApproved).length, 1);
  assert.equal(store.data.size, 1);
  const again = await approvePlan({ planId, approverAccountId: 'acc-3', channel: 'map', store, now: NOW });
  assert.equal(again.alreadyApproved, true);
  assert.notEqual(store.data.get(`approval:${planId}`).approvedBy, 'acc-3');
});

test('refuses an unknown or stale plan ID, a missing ID and an unknown user, and saves nothing', async () => {
  const store = memoryStore();
  const stale = await approvePlan({ planId: 'TP-00000000', approverAccountId: 'acc', channel: 'rovo', store });
  assert.equal(stale.approved, false);
  assert.match(stale.error, /not the current plan/);
  assert.match((await approvePlan({ approverAccountId: 'acc', store })).error, /plan ID/);
  assert.match((await approvePlan({ planId: await current(), store })).error, /signed-in user/);
  assert.equal(store.data.size, 0);
});

test('when the record writers fail, the approval stays saved and the failure is reported', async () => {
  const store = memoryStore();
  const planId = await current();
  const writers = { recordApprovedPlan: async () => { throw new Error('JSM unavailable'); } };
  const r = await approvePlan({ planId, approverAccountId: 'acc', channel: 'rovo', store, writers, now: NOW });
  assert.equal(r.approved, true);
  assert.equal(r.records.status, 'failed');
  assert.match(store.data.get(`approval:${planId}`).records.message, /JSM unavailable/);
});

test("the records module's writers receive the saved approval and their result is stored", async () => {
  const store = memoryStore();
  const planId = await current();
  let received;
  const writers = {
    recordApprovedPlan: async (approval) => {
      received = approval;
      return { status: 'written', incident: { key: 'SHORT-1' }, tasks: [{ key: 'TR-1' }, { key: 'TR-2' }], message: 'Records written.' };
    },
  };
  await approvePlan({ planId, approverAccountId: 'acc', channel: 'map', store, writers, now: NOW });
  assert.equal(received.planId, planId);
  assert.equal(received.status, 'approved');
  assert.equal(store.data.get(`approval:${planId}`).records.incident.key, 'SHORT-1');
});

test('approving again after the records failed retries the writers and keeps the original approval', async () => {
  const store = memoryStore();
  const planId = await current();
  const received = [];
  let fail = true;
  const writers = {
    recordApprovedPlan: async (approval) => {
      received.push(structuredClone(approval));
      if (fail) throw new Error('This site has not been seeded yet.');
      return { status: 'written', incident: { key: 'PGS-1' }, message: 'Recorded on incident PGS-1.' };
    },
  };
  const approve = (approverAccountId, at) => approvePlan({ planId, approverAccountId, channel: 'map', store, writers, now: () => at });

  assert.equal((await approve('acc-1', '2026-12-16T10:00:00.000Z')).records.status, 'failed');
  const stillFailing = await approve('acc-2', '2026-12-16T10:00:05.000Z');
  assert.equal(stillFailing.records.status, 'failed');
  assert.match(stillFailing.answer, /not been seeded/, 'a failed retry is reported, not hidden');

  fail = false;
  const retried = await approve('acc-2', '2026-12-16T10:05:00.000Z');
  assert.equal(retried.alreadyApproved, true);
  assert.equal(retried.records.status, 'written');
  assert.match(retried.answer, /already approved on 16 Dec 2026, 10:00 UTC\. Recorded on incident PGS-1/);
  assert.equal(received[2].approvedBy, 'acc-1');
  assert.deepEqual(received[2].legs, received[0].legs);

  const saved = store.data.get(`approval:${planId}`);
  assert.equal(saved.records.incident.key, 'PGS-1');
  assert.equal(saved.approvedBy, 'acc-1');
  assert.equal(saved.approvedAt, '2026-12-16T10:00:00.000Z');

  await approve('acc-3', '2026-12-16T10:06:00.000Z');
  assert.equal(received.length, 3, 'records already written are not written again');
});

test("a plan approved before the records module's writers existed gets its records on the next approval", async () => {
  const store = memoryStore();
  const planId = await current();
  await approvePlan({ planId, approverAccountId: 'acc', channel: 'rovo', store, now: NOW });
  assert.equal(store.data.get(`approval:${planId}`).records.status, 'waiting-for-p4');
  const writers = { recordApprovedPlan: async () => ({ status: 'written', incident: { key: 'PGS-1' } }) };
  await approvePlan({ planId, approverAccountId: 'acc', channel: 'rovo', store, writers, now: NOW });
  assert.equal(store.data.get(`approval:${planId}`).records.status, 'written');
});

test('a second click waits while records are being written, but a write that was cut off is retried', async () => {
  const store = memoryStore();
  const planId = await current();
  let calls = 0;
  let finish;
  const slow = { recordApprovedPlan: () => { calls += 1; return new Promise((resolve) => { finish = resolve; }); } };
  const first = approvePlan({ planId, approverAccountId: 'acc', channel: 'map', store, writers: slow, now: NOW });
  while (!finish) await new Promise((resolve) => setImmediate(resolve));

  const second = await approvePlan({ planId, approverAccountId: 'acc', channel: 'map', store, writers: slow, now: () => '2026-12-16T10:00:10.000Z' });
  assert.equal(calls, 1);
  assert.equal(second.records.status, 'writing');
  assert.match(second.answer, /still being written/);

  // Same stored state, two minutes later: the first call never came back (function timeout).
  const writers = { recordApprovedPlan: async () => { calls += 1; return { status: 'written' }; } };
  const later = await approvePlan({ planId, approverAccountId: 'acc', channel: 'map', store, writers, now: () => '2026-12-16T10:02:00.000Z' });
  assert.equal(calls, 2);
  assert.equal(later.records.status, 'written');
  finish({ status: 'written' });
  await first;
});

// ---- Who may approve (the records module's real permission rule and writers, on the records module's fake site) ----
async function seededSite() {
  const { site, client } = fakeSite();
  const kv = memoryKv();
  const seed = await runSeed({ client, kv, accountId: 'acc-lead' });
  assert.equal(seed.done, true);
  const store = memoryStore();
  const planId = await current();
  const deps = { store, writers: { recordApprovedPlan: makeRecordApprovedPlan({ client, kv }) }, checkApprover: makeApproverCheck({ client, kv }) };
  const approve = (approverAccountId, now = NOW) => approvePlan({ planId, approverAccountId, channel: 'rovo', now, ...deps });
  return { site, store, key: `approval:${planId}`, approve };
}

test("someone without Jira access can't approve, and doesn't lock the plan for a pharmacist who can", async () => {
  const { site, store, key, approve } = await seededSite();

  const refused = await approve('acc-stranger');
  assert.equal(refused.approved, false);
  assert.match(refused.error, /^Nothing was approved\. .*CREATE_ISSUES.* in PGS/);
  assert.equal(store.data.size, 0, 'no approval saved');
  assert.equal(site.issues.length, 0, 'no Jira records written');

  const ok = await approve('acc-pharmacist');
  assert.equal(ok.approved, true);
  assert.equal(ok.alreadyApproved, undefined);
  assert.equal(ok.records.status, 'written');
  assert.equal(store.data.get(key).approvedBy, 'acc-pharmacist');
});

test('nothing is approved when Jira cannot answer the permission check or the site is not seeded', async () => {
  const { site, store, approve } = await seededSite();
  site.permissionCheckStatus = 401;
  const unanswered = await approve('acc-pharmacist');
  assert.equal(unanswered.approved, false);
  assert.match(unanswered.error, /Could not check Jira permissions/);
  assert.equal(store.data.size, 0);

  const { client } = fakeSite();
  const unseeded = await approvePlan({ planId: await current(), approverAccountId: 'acc-pharmacist', channel: 'map', store, checkApprover: makeApproverCheck({ client, kv: memoryKv() }) });
  assert.equal(unseeded.approved, false);
  assert.match(unseeded.error, /not been seeded/);
  assert.equal(store.data.size, 0);
});

test("someone without access can't retry failed records, but a pharmacist still can", async () => {
  const { site, store, key, approve } = await seededSite();
  site.issueCreateStatus = 403; // definite rejection; no issue may have been created
  assert.equal((await approve('acc-pharmacist')).records.status, 'failed');
  site.issueCreateStatus = null;

  const refused = await approve('acc-stranger');
  assert.match(refused.answer, /you can't retry them/);
  assert.equal(refused.records.status, 'failed');
  assert.equal(site.issues.length, 0);

  assert.equal((await approve('acc-lead')).records.status, 'written');
  assert.equal(store.data.get(key).approvedBy, 'acc-pharmacist', 'the original approval stands');
});

test('#64: the approval reads the network, the policies, the saved approval and the approver check at the same time', async () => {
  const { loadNetwork } = await import('../../src/p2-rovo/network/network-source.js');
  const { loadPolicies } = await import('../../src/p2-rovo/verifier/policy-source.js');
  const started = [];
  let finished = 0;
  const slow = (name, fn) => async (...args) => {
    started.push({ name, before: finished });
    await new Promise((r) => setTimeout(r, 10));
    finished += 1;
    return fn(...args);
  };
  const store = memoryStore();
  const r = await approvePlan({
    planId: await current(),
    approverAccountId: 'acc-pharmacist',
    channel: 'rovo',
    store: { ...store, get: slow('saved approval', store.get) },
    loadNet: slow('network', loadNetwork),
    load: slow('policies', loadPolicies),
    checkApprover: slow('approver', async () => {}),
    now: NOW,
  });
  assert.equal(r.approved, true, r.error);
  assert.deepEqual(started.map((s) => s.name).sort(), ['approver', 'network', 'policies', 'saved approval']);
  assert.ok(started.every((s) => s.before === 0), 'all four started before any finished');
});
