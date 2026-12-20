// Owner: P2 · Rovo agents. Run: npm test
// find-transfer reads the plan's saved approval, so the map and Rovo say "approved" as soon as they ask, not only
// after someone clicks Approve again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findTransfer } from '../../src/p2-rovo/actions/find-transfer.js';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { AGENT_EVENTS } from '../../src/p4-records/realtime/agent-events.js';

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

const written = {
  async recordApprovedPlan(approval) {
    return {
      status: 'written',
      incident: { key: 'PGS-1', url: 'https://demo.atlassian.net/browse/PGS-1' },
      tasks: approval.legs.map((l, i) => ({ key: `PGS-${i + 5}`, url: `https://demo.atlassian.net/browse/PGS-${i + 5}`, from: l.from, to: l.to })),
      brief: { id: '123', url: 'https://demo.atlassian.net/wiki/x' },
      message: 'Recorded on incident PGS-1.',
    };
  },
};

const NOW = () => '2026-12-19T09:30:00.000Z';
const lookIn = (store) => ({ getApproval: (planId) => store.get(`approval:${planId}`) });

test('before anyone approves, the plan is proposed and "not yet approved"', async () => {
  const r = await findTransfer({}, undefined, lookIn(memoryStore()));
  assert.equal(r.status, 'proposed');
  assert.equal(r.approval, null);
  assert.match(r.answer, /^Proposed plan TP-[0-9a-f]{8}, not yet approved: /);
});

test('once approved, find-transfer says so with when, channel and the Jira records, and never who', async () => {
  const store = memoryStore();
  const { planId } = await findTransfer({}, undefined, lookIn(store));
  const ok = await approvePlan({ planId, approverAccountId: 'acc-secret', channel: 'map', store, writers: written, now: NOW });
  assert.equal(ok.approved, true);

  const r = await findTransfer({}, undefined, lookIn(store));
  assert.equal(r.status, 'approved');
  assert.equal(r.planId, planId);
  assert.equal(r.approval.approvedAt, NOW());
  const local = await findTransfer({}, { accountId: 'reader' }, {
    ...lookIn(store), timeZoneOf: async (id) => id === 'reader' ? 'America/New_York' : null,
  });
  assert.match(local.answer, /19 Dec 2026, 04:30 GMT-5/);
  assert.equal(local.approval.approvedAtLocal, '19 Dec 2026, 04:30 GMT-5');
  assert.equal(local.approval.approvedAt, NOW());
  assert.equal(r.approval.channel, 'map');
  assert.equal(r.approval.records.status, 'written');
  assert.deepEqual(r.approval.records.tasks.map((t) => t.key), ['PGS-5', 'PGS-6', 'PGS-7', 'PGS-8']);
  assert.match(r.answer, new RegExp(`^Plan ${planId}: .* It is already approved \\(19 Dec 2026, 09:30 UTC via the PharmaGuard map\\)\\. The receiving pharmacists confirm on the Jira tasks PGS-5, PGS-6, PGS-7, PGS-8 \\(incident PGS-1\\)`));
  assert.doesNotMatch(r.answer, /Proposed|not yet approved|must approve/);
  assert.doesNotMatch(JSON.stringify(r), /acc-secret/, 'the approver account ID is personal data and stays in storage');

  // Focusing on one hospital keeps the whole plan's status.
  const focused = await findTransfer({ hospital: 'Riverside' }, undefined, lookIn(store));
  assert.equal(focused.status, 'approved');
});

test("an approval whose records weren't written says so and that approving again finishes them", async () => {
  const store = memoryStore();
  const { planId } = await findTransfer({}, undefined, lookIn(store));
  const failing = { recordApprovedPlan: async () => { throw new Error('Jira is down'); } };
  await approvePlan({ planId, approverAccountId: 'acc-1', channel: 'rovo', store, writers: failing, now: NOW });
  const r = await findTransfer({}, undefined, lookIn(store));
  assert.equal(r.status, 'approved');
  assert.equal(r.approval.records.status, 'failed');
  assert.match(r.answer, /already approved \(19 Dec 2026, 09:30 UTC via Rovo\), but its Jira records are not written yet .*Approving it again finishes them\./);
});

test("when storage can't be read, the plan is shown as proposed without claiming it isn't approved", async () => {
  const r = await findTransfer({}, undefined, { getApproval: async () => { throw new Error('storage down'); } });
  assert.equal(r.status, 'proposed');
  assert.match(r.answer, /could not check whether it is already approved/);
  assert.doesNotMatch(r.answer, /not yet approved/);
});

test('a superseded plan is reported as superseded, not as waiting for a pharmacist', async () => {
  const store = memoryStore();
  const { planId } = await findTransfer({}, undefined, lookIn(store));
  await store.set(`approval:${planId}`, { planId, status: 'superseded', approvedAt: NOW(), channel: 'rovo', supersededBy: 'TP-00000001', records: { status: 'written' } });
  const r = await findTransfer({}, undefined, lookIn(store));
  assert.equal(r.status, 'superseded');
  assert.match(r.answer, /superseded by TP-00000001, so it can't be approved again/);
});

test('the live feed does not call an already approved plan "proposed"', async () => {
  const store = memoryStore();
  const proposed = await findTransfer({}, undefined, lookIn(store));
  assert.equal(AGENT_EVENTS.findTransfer(proposed)[0].kind, 'plan.proposed');
  await approvePlan({ planId: proposed.planId, approverAccountId: 'acc-1', channel: 'map', store, writers: written, now: NOW });
  const [e] = AGENT_EVENTS.findTransfer(await findTransfer({}, undefined, lookIn(store)));
  assert.equal(e.kind, 'info');
  assert.match(e.subject, new RegExp(`^${proposed.planId} is already approved: 4 transfers, 804 units\\.$`));
  assert.doesNotMatch(e.subject, /Waiting for a pharmacist/);
});
