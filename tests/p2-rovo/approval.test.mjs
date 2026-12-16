// Owner: P2 · Rovo agents. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { planIdFor } from '../../src/p2-rovo/approval/plan-id.js';
import { findTransfer } from '../../src/index.js';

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
  assert.deepEqual(saved.legs.map((l) => `${l.from}->${l.to}:${l.units}`), ['H4->H1:120', 'H3->H2:96']);
  assert.deepEqual(saved.blockedMovesAvoided.map((b) => b.citation), ['PG-CC §3.2']);
  assert.equal(saved.records.status, 'waiting-for-p4');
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

test("P4's writers receive the saved approval and their result is stored", async () => {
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
